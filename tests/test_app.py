import csv
import json
import math
import os
import time

import pytest

from app import compare, scenario
from app.api import Api
from app.scenario import Salah


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("LORACAMPUS_HOME", str(tmp_path))
    return Api()


def kecil(**ubah):
    c = scenario.bawaan()
    c["simulasi"].update(jumlah_run=2, jam_selesai="08:20")
    c.update(ubah)
    return c


def tunggu(api):
    for _ in range(600):
        s = api.status()["data"]
        if s["fase"] != "jalan":
            return s
        time.sleep(0.05)
    raise AssertionError("tidak selesai")


def test_simulasi_lewat_api(api, tmp_path):
    assert api.jalankan(kecil())["ok"]
    s = tunggu(api)
    assert s["fase"] == "selesai", s
    h = s["hasil"]
    json.dumps(h, allow_nan=False)
    assert len(h["ringkasan"]) == 8 and h["grafik"]["rssi_jarak"]["kurva"]
    assert {"ringkasan.csv", "transmisi_sim.csv", "config_dipakai.json"} <= set(os.listdir(h["folder"]))
    assert h["folder"].startswith(str(tmp_path))


def test_kampus_lewat_api(api):
    c = kecil(model="kampus")
    assert api.jalankan(c)["kode"] == "jarak_kampus"      # 4 m di luar rentang data
    for n, d in zip(c["nodes"], (30, 60, 120, 250)):
        n["jarak_m"] = d
    assert api.jalankan(c)["ok"]
    h = tunggu(api)["hasil"]
    json.dumps(h, allow_nan=False)
    assert h["config"]["radio"]["tx_power_dbm"] == 17
    assert [g["sf"] for g in h["grafik"]["pdr_jarak"]] == [7, 10]
    # sweep ikut memakai node nonaktif, jadi jaraknya tetap harus sah
    c["nodes"][3].update(aktif=False, jarak_m=5)
    assert api.jalankan(c, True)["kode"] == "jarak_kampus"


def test_sweep_dan_stop(api):
    c = kecil()
    c["simulasi"].update(sf_list=[7])
    assert api.jalankan(c, True)["ok"]
    assert len(tunggu(api)["hasil"]["ringkasan"]) == 8
    c["simulasi"].update(jam_selesai="17:00", jumlah_run=20)
    assert api.jalankan(c)["ok"]
    assert api.jalankan(c)["kode"] == "masih_berjalan"
    api.hentikan()
    assert tunggu(api)["fase"] == "berhenti"


@pytest.mark.parametrize("kode, ubah", [
    ("pilih_sf", lambda c: c["simulasi"].update(sf_list=[])),
    ("format_waktu", lambda c: c["simulasi"].update(jam_selesai="25:99")),
    ("bukan_angka", lambda c: c["propagasi"].update(gamma="abc")),
    ("bukan_angka", lambda c: c["simulasi"].update(jumlah_run=2.5)),
    ("di_luar_batas", lambda c: c["nodes"][0].update(interval_s=0)),
    ("nama_node", lambda c: c["nodes"][0].update(id="Node 2")),
    ("aktifkan_node", lambda c: [n.update(aktif=False) for n in c["nodes"]]),
    ("bukan_skenario", lambda c: c.pop("nodes")),
])
def test_validasi(kode, ubah):
    c = kecil()
    ubah(c)
    with pytest.raises(Salah) as e:
        scenario.periksa(c)
    assert e.value.kode == kode


def test_koma_desimal_dan_batas_beban():
    c = kecil()
    c["propagasi"]["gamma"] = "2,9"
    c = scenario.periksa(c)
    assert c["propagasi"]["gamma"] == 2.9
    c["simulasi"].update(jumlah_run=200, jam_selesai="07:59")
    with pytest.raises(Salah, match="terlalu_besar"):
        scenario.periksa_beban(c, True)


def test_banding_dengan_sheet_sendiri(api, monkeypatch):
    """Hasil 1 run yang dibaca ulang sebagai data ukur: selisih RSSI dan SNR harus nol."""
    c = kecil()
    c["simulasi"]["jumlah_run"] = 1
    assert api.bandingkan()["kode"] == "belum_ada_hasil"
    api.jalankan(c)
    h = tunggu(api)["hasil"]
    monkeypatch.setattr(api, "_dialog", lambda *a, **k: os.path.join(h["folder"], "sheet_sim.csv"))
    r = api.bandingkan()
    assert r["ok"], r
    for g in r["data"]["galat"]:
        assert g["mae"] == pytest.approx(0, abs=1.0 if g["metrik"] == "drop" else 1e-6)


def _csv(p, rows, pemisah=","):
    with open(p, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, delimiter=pemisah)
        w.writerow(["Timestamp", "node", "pkt", "sf", "rssi", "snr", "pathLoss", "airtime"])
        w.writerows(rows)
    return str(p)


def test_drop_dan_restart(tmp_path):
    p = _csv(tmp_path / "a.csv", [["x", "A", k, 7, "-90,5", 5, 1, 60] for k in (1, 2, 5, 0, 1)], ";")
    s = compare.statistik_fisik(compare.baca_csv(p)[0])[("A", 7)]
    assert s["drop"] == pytest.approx(100 * 2 / 7) and s["rssi"] == -90.5


def test_kalibrasi_menemukan_parameter_asal(tmp_path):
    c = scenario.periksa(kecil())
    rows = []
    for n, d in zip(c["nodes"], (2, 5, 10, 40)):
        n["jarak_m"] = d
        rows += [["x", n["id"], k, 7, 14 - (35 + 30 * math.log10(d)), 5, 1, 60] for k in range(5)]
    data = compare.baca_csv(_csv(tmp_path / "k.csv", rows))[0]
    h = compare.kalibrasi(data, c)
    assert h["uji"] and (h["titik"], h["jarak"]) == (4, 4)
    b = h["daftar"][0]
    assert (b["model"], b["pl_d0_db"], b["gamma"], b["sigma_shadowing_db"], b["mae_pdr"], b["rmse_pl"]) == ("log_distance", 35, 3, 0, 0, 0)
    assert [x["rmse_pl"] for x in h["daftar"] if round(x["mae_pdr"]) == 0] == sorted(x["rmse_pl"] for x in h["daftar"] if round(x["mae_pdr"]) == 0)
    for n in c["nodes"]:
        n["jarak_m"] = 4
    with pytest.raises(Salah, match="kalibrasi_jarak"):
        compare.kalibrasi(data, c)


def test_kalibrasi_memilih_rumus_asal(tmp_path):
    """Data dibuat dari satu rumus dengan koreksi 25 dB: rumus itu dan koreksinya harus ditemukan lagi."""
    from app import propagasi
    for m in propagasi.MODEL:
        if m in ("log_distance", "hata_suburban"):      # suburban hanya bergeser dari kota, jadi setara
            continue
        c = scenario.periksa(kecil())
        c["propagasi"].update(h_tx_m=3.0, h_rx_m=12.0)
        f = sum(c["radio"]["kanal_mhz"]) / len(c["radio"]["kanal_mhz"])
        rows = []
        for n, d in zip(c["nodes"], (40, 90, 170, 420)):
            n["jarak_m"] = d
            rows += [["x", n["id"], k, 7, 14 - 25 - propagasi.rumus_db(m, d, f, 3.0, 12.0), 5, 1, 60] for k in range(5)]
        h = {x["model"]: x for x in compare.kalibrasi(compare.baca_csv(_csv(tmp_path / "k.csv", rows))[0], c)["daftar"]}
        assert (h[m]["koreksi_db"], h[m]["rmse_pl"]) == (25, 0)
        # ruang bebas dan P.1411 berbentuk garis lurus terhadap log jarak, jadi log-distance ikut cocok
        assert {k for k, x in h.items() if x["rmse_pl"] == 0} - {m, "log_distance"} <= ({"hata_suburban"} if m == "hata_kota" else set())


def test_energi_isi_sendiri():
    from app import engine
    c = kecil()
    c["energi"].update(tabel_arus="manual", v_supply="3,7", i_tx_ma="118", i_rx_ma=10)
    c["radio"]["lorawan_overhead_byte"] = 13
    s = engine.SimulasiP2M(scenario.periksa(c), 9, 1)
    assert s.e_pkt_mj == pytest.approx(3.7 * 118 * s.airtime * 1e-3)
    assert s.e_rx_kosong_mj == pytest.approx(2 * 3.7 * 10 * 30e-3)
    for k, v in (("v_supply", 0), ("i_tx_ma", ""), ("i_rx_ma", -1)):
        d = json.loads(json.dumps(c))
        d["energi"][k] = v
        with pytest.raises(Salah):
            scenario.periksa(d)


def test_skenario_lama_tetap_log_distance():
    """File dari versi 1.0 harus memberi hasil yang sama: rumus dan kanalnya tidak berubah."""
    c = scenario.bawaan()
    c["propagasi"] = {"model": "log_distance", "d0_m": 1.0, "pl_d0_db": None, "gamma": 2.7, "sigma_shadowing_db": 3.0}
    c["radio"].update(rencana_kanal="Drive test lama (915 MHz)", kanal_mhz=[915.0])
    p = scenario.periksa(c)
    assert (p["propagasi"]["model"], p["radio"]["rencana_kanal"], p["radio"]["kanal_mhz"]) == ("log_distance", "Drive test (915 MHz)", [915.0])
    del c["propagasi"]["model"]
    assert scenario.periksa(c)["propagasi"]["model"] == "log_distance"


def test_csv_salah_kolom(tmp_path):
    (tmp_path / "b.csv").write_text("a,b\n1,2\n")
    with pytest.raises(Salah, match="kolom_csv"):
        compare.baca_csv(str(tmp_path / "b.csv"))


def test_bawaan_kampus_sama_dengan_firmware():
    from app import engine
    c = scenario.periksa(scenario.bawaan_kampus())
    c["simulasi"].update(jumlah_run=1, sf_list=[7])
    h = engine.jalankan(c)
    r = c["radio"]
    assert (r["kanal_mhz"], r["tx_power_dbm"], r["bw_khz"], r["cr"]) == ([915.0], 17, 125, 1)
    assert abs(engine.airtime_ms(7, 1, 32, 125) - h["transmisi"][0]["airtime"]) < 0.01
    # satu node, jeda 5 detik setelah tiap paket: 3600 / (5 + airtime)
    assert abs(len(h["transmisi"]) - 3600 / (5 + engine.airtime_ms(7, 1, 32, 125) / 1000)) < 3
    assert h["ringkasan"][0]["Etot_node_mJ_mean"] == pytest.approx(len(h["transmisi"]) * h["ringkasan"][0]["Epkt_mJ"], rel=1e-3)


def test_energi_bawaan_lorasim():
    assert scenario.bawaan()["energi"]["tabel_arus"] == "lorasim"
    assert scenario.bawaan_kampus()["energi"]["tabel_arus"] == "firmware"      # 3,3 V dan 90 mA, seperti alat saat pengukuran


def test_buku_panduan_sesuai_word():
    """Gagal kalau file Word diedit tanpa menjalankan tools/build_handbook.py."""
    docx = pytest.importorskip("docx")
    akar = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    js = open(os.path.join(akar, "app", "ui", "panduan.js"), encoding="utf-8").read()
    for nama in ("Buku Panduan LoRa Campus Simulator.docx", "LoRa Campus Simulator Handbook.docx"):
        d = docx.Document(os.path.join(akar, "docs", nama))
        i = next(i for i, p in enumerate(d.paragraphs) if p.style.name == "Heading 1")
        potong = [r.text for p in d.paragraphs[i:] for r in p.runs] + [c.text for t in d.tables for r in t.rows for c in r.cells]
        for x in potong:
            assert json.dumps(x, ensure_ascii=False)[1:-1] in js, x
