"""Mesin versi HP (android/www/mesin.js) harus memberi angka yang sama dengan mesin Python, sampai baris CSV-nya."""
import copy
import json
import math
import os
import random
import shutil
import subprocess
import sys

import pytest

from app import compare, engine, propagasi, rekomendasi, scenario
from app.api import data_grafik

DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(DIR, "..", "tools"))
import build_mobile  # noqa: E402

pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="butuh Node.js")


def di_hp(kasus, tmp):
    (tmp / "data.js").write_text(build_mobile.data_js(), encoding="utf-8")
    (tmp / "kasus.json").write_text(json.dumps(kasus), encoding="utf-8")
    r = subprocess.run(["node", os.path.join(DIR, "mesin_hp.js"), str(tmp / "data.js"), str(tmp / "kasus.json")],
                       capture_output=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def acak(g, model):
    """Skenario acak yang menyentuh semua pilihan di aplikasi."""
    c = scenario.bawaan() if model == "teori" else scenario.bawaan_kampus()
    h, m = g.randrange(24), g.randrange(60)
    akhir = h * 60 + m + 40
    c["simulasi"].update(waktu_mulai="2026-12-12 %02d:%02d:00" % (h, m), jam_selesai="%02d:%02d" % (akhir // 60 % 24, akhir % 60), jumlah_run=2,
                         seed_awal=g.choice([1, 77, 10**9]), sf_list=sorted(g.sample(range(7, 13), 2)), full_collision=g.random() < 0.75)
    c["lorawan"].update(mode=g.choice(["unconfirmed", "confirmed"]), maks_percobaan_confirmed=g.choice([1, 3, 8]))
    c["trafik"]["model"] = g.choice(["periodik", "eksponensial"])
    c["energi"].update(tabel_arus=g.choice(["lorasim", "firmware", "manual"]), v_supply=g.choice([3.3, 3.7]), i_tx_ma=g.choice([28.5, 118]), i_rx_ma=g.choice([0, 11.5]))
    c["radio"].update(rencana_kanal=g.choice(list(engine.RENCANA_KANAL)), payload_app_byte=g.randrange(0, 60), lorawan_overhead_byte=g.choice([0, 13]),
                      tx_power_dbm=g.choice([2, 7, 11, 14, 14.5, 20]), gain_antena_tx_dbi=g.choice([0, 2.15]))
    c["propagasi"].update(model=g.choice(propagasi.MODEL + ("log_distance",) * 3), koreksi_db=g.choice([0, 20.5, 38.4]), h_tx_m=g.choice([1.5, 0.5]), h_rx_m=g.choice([1.5, 30]),
                          gamma=round(g.uniform(2, 4), 2), sigma_shadowing_db=g.choice([0, 3, 7.5]), pl_d0_db=g.choice([None, 40, 63.7]))
    c["gateway"].update(tabel_sensitivitas=g.choice(["lorasim", "sx1276"]), ambang_capture_db=g.choice([6, 1.5]), maks_paket_paralel=g.choice([8, 2]))
    c["nodes"] = [{"id": g.choice(["Node %d", 'A,"%d"', "é %d"]) % i, "aktif": i == 0 or g.random() < 0.9, "sudut_deg": 10 * i,
                   "interval_s": g.choice([2, 5, 10.5]), "rssi_ref": None,
                   "jarak_m": round(g.uniform(25, 280), 1) if model == "kampus" else round(10 ** g.uniform(0, 3.6), 1)}
                  for i in range(g.randint(1, 8))]
    return c


def teks_csv(rows, tmp):
    engine.tulis_csv(tmp / "x.csv", rows)
    if not rows:
        return ""
    with open(tmp / "x.csv", encoding="utf-8", newline="") as f:
        return f.read()


def dekat(a, b, jalur=""):
    if isinstance(a, dict):
        assert isinstance(b, dict) and set(a) == set(b), (jalur, a, b)
        for k in a:
            dekat(a[k], b[k], jalur + "/" + k)
    elif isinstance(a, list):
        assert len(a) == len(b), jalur
        for i, (x, y) in enumerate(zip(a, b)):
            dekat(x, y, "%s[%d]" % (jalur, i))
    elif isinstance(a, float) and isinstance(b, (int, float)):
        assert math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9), (jalur, a, b)
    else:
        assert a == b, (jalur, a, b)


def polos(x):
    return json.loads(json.dumps(x))


@pytest.mark.parametrize("model", ["teori", "kampus"])
def test_simulasi_sama_persis(model, tmp_path):
    g = random.Random(5 if model == "teori" else 6)
    cfgs = [scenario.periksa(acak(g, model)) for _ in range(24)]
    ukur = []
    for i, c in enumerate(cfgs):          # data "pengukuran" = simulasi Python dengan seed lain
        d = copy.deepcopy(c)
        d["simulasi"].update(seed_awal=4242 + i, jumlah_run=1)
        ukur.append(teks_csv(engine.jalankan(d)["sheet"], tmp_path))
    n, status = 0, set()
    for c, u, hp in zip(cfgs, ukur, di_hp([{"jenis": "sim", "sweep": False, "cfg": c, "csv": u} for c, u in zip(cfgs, ukur)], tmp_path)):
        h = engine.jalankan(c)
        n += len(h["transmisi"])
        status |= {r["status"] for r in h["transmisi"]}
        for nama, k in (("transmisi_sim", "transmisi"), ("pesan_sim", "pesan"), ("sheet_sim", "sheet"), ("per_run", "per_run"), ("ringkasan", "ringkasan")):
            py = teks_csv(h[k], tmp_path)
            if py != hp[nama]:
                a, b = next((x, y) for x, y in zip(py.splitlines() + [""], hp[nama].splitlines() + [""]) if x != y)
                pytest.fail("%s\nPython %s\nHP     %s" % (nama, a, b))
        dekat(polos(h["info"]), hp["info"])
        dekat(polos(data_grafik(h, c)), hp["grafik"])
        if u:
            (tmp_path / "u.csv").write_bytes(u.encode())
            try:
                b = compare.banding(h, compare.baca_csv(tmp_path / "u.csv")[0])
            except scenario.Salah as e:
                b = {"kode": e.kode, "param": e.param}
            dekat(polos(b), hp["banding"])
    assert n > 20000 and len(status) == 5, (n, status)       # semua nasib paket yang mungkin ikut teruji


def test_jumlah_node_sama(tmp_path):
    c = scenario.bawaan()
    c["simulasi"].update(jam_selesai="08:20", jumlah_run=2)
    c["nodes"][2]["jarak_m"] = 900
    hp, = di_hp([{"jenis": "sim", "sweep": True, "cfg": c}], tmp_path)
    assert teks_csv(engine.sweep(scenario.periksa(c)), tmp_path) == hp["ringkasan"]


def test_rekomendasi_dan_kalibrasi_sama(tmp_path):
    g, kasus, py = random.Random(9), [], []
    for i in range(40):
        c = acak(g, ("teori", "kampus")[i % 2])
        d = {"target": g.choice([50, 90, "99,5", 100])}
        kasus.append({"jenis": "rekomendasi", "cfg": c, "target": d["target"]})
        scenario._angka(d, "target", "target", 1, 100)
        py.append(rekomendasi.hitung(scenario.periksa(c), d["target"]))
    for jarak in ((3, 7, 11, 15), (40, 90, 160, 250), (60, 60, 200, 200)):      # yang terakhir hanya dua jarak
        for m in ("weissberger", "log_distance", "dua_sinar"):
            c = scenario.bawaan()
            for n, d in zip(c["nodes"], jarak):
                n["jarak_m"] = d
            c["propagasi"].update(model=m)
            c["simulasi"].update(jam_selesai="08:30", jumlah_run=1)
            u = teks_csv(engine.jalankan(c)["sheet"], tmp_path)
            (tmp_path / "u.csv").write_bytes(u.encode())
            kasus.append({"jenis": "kalibrasi", "cfg": c, "csv": u})
            try:
                py.append(compare.kalibrasi(compare.baca_csv(tmp_path / "u.csv")[0], c))
            except scenario.Salah as e:
                py.append({"kode": e.kode, "param": e.param})
    dekat(polos(py), di_hp(kasus, tmp_path))


UBAH = [
    ("simulasi", {"jumlah_run": "0"}), ("simulasi", {"jumlah_run": "2,5"}), ("simulasi", {"sf_list": []}), ("simulasi", {"sf_list": [6]}),
    ("simulasi", {"jam_selesai": ""}), ("simulasi", {"waktu_mulai": "2026-02-30 08:00:00"}), ("simulasi", {"jumlah_run": 200, "sf_list": [7, 8, 9, 10, 11, 12]}),
    ("radio", {"payload_app_byte": "abc"}), ("radio", {"payload_app_byte": ""}), ("radio", {"tx_power_dbm": "14,5"}), ("radio", {"tx_power_dbm": 23}),
    ("propagasi", {"pl_d0_db": "", "gamma": "3,1"}), ("energi", {"tabel_arus": "?"}), ("energi", {"v_supply": "0"}), ("energi", {"i_tx_ma": ""}), ("energi", {"tabel_arus": "manual", "i_rx_ma": "9,5"}),
    ("propagasi", {"model": "x"}), ("propagasi", {"koreksi_db": "200"}), ("propagasi", {"h_rx_m": 0}), ("radio", {"rencana_kanal": "Drive test lama"}), ("gateway", {"snr_maks_db": "inf"}), ("trafik", {"model": "x"}),
]


def test_pemeriksaan_sama(tmp_path):
    fungsi = [lambda c: None] + [lambda c, k=k, v=v: c[k].update(v) for k, v in UBAH] + [
        lambda c: c["nodes"][0].update(jarak_m="0"), lambda c: c["nodes"][0].update(jarak_m="1e3"), lambda c: c["nodes"][1].update(id=" Node 1 "),
        lambda c: [n.update(aktif=False) for n in c["nodes"]], lambda c: c.update(nodes=[]), lambda c: c.pop("radio"), lambda c: c.update(model="x"),
        lambda c: c.update(energi=[]), lambda c: c.pop("energi"), lambda c: c["nodes"][0].pop("sudut_deg")]
    kasus, py = [], []
    for awal in (scenario.bawaan, scenario.bawaan_kampus):
        for f in fungsi:
            for sweep in (False, True):
                c = awal()
                f(c)
                kasus.append({"jenis": "periksa", "cfg": c, "sweep": sweep})
                try:
                    x = scenario.periksa(c)
                    scenario.periksa_beban(x, sweep)
                except scenario.Salah as e:
                    x = {"kode": e.kode, "param": e.param}
                py.append(polos(x))
    dekat(py, di_hp(kasus, tmp_path))
