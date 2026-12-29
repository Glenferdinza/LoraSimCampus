import copy
import json
import os

import pytest

from app import campus, engine, propagasi, scenario

DEF = os.path.join(os.path.dirname(engine.__file__), "data", "default_config.json")


def cfg(**sim):
    c = json.load(open(DEF, encoding="utf-8"))
    c["simulasi"].update(jumlah_run=2, jam_selesai=None, durasi_s=1800, **sim)
    return c


def test_airtime_nilai_acuan():
    assert engine.airtime_ms(7, 1, 23, 125) == pytest.approx(61.696, abs=1e-3)
    assert engine.airtime_ms(10, 1, 23, 125) == pytest.approx(370.688, abs=1e-3)


@pytest.mark.parametrize("model,d,nilai", [      # dihitung terpisah dari rumus di sumbernya, 915 MHz, antena 1,5 dan 2 m
    ("ruang_bebas", 100, 71.668), ("weissberger", 100, 91.111), ("weissberger", 10, 56.056), ("itu_vegetasi", 100, 96.182),
    ("p1411_los", 100, 70.786), ("p1411_perumahan", 100, 78.202), ("p1411_gedung", 100, 89.289),
    ("hata_kota", 100, 99.916), ("hata_suburban", 100, 89.930)])
def test_rumus_nilai_acuan(model, d, nilai):
    assert propagasi.rumus_db(model, d, 915.0, 1.5, 2.0) == pytest.approx(nilai, abs=0.02)


def test_dua_sinar_jarak_jauh():
    """Jauh dari titik patah, pantulan membuat path loss naik 40 dB per dekade."""
    a, b = (propagasi.rumus_db("dua_sinar", d, 915.0, 1.5, 1.5) for d in (5000, 50000))
    assert b - a == pytest.approx(40, abs=0.5)


def test_medan_dan_bawaan():
    pakai = {k: v for k, v in propagasi.MEDAN[0].items() if k != "id"}
    assert pakai.items() <= scenario.bawaan()["propagasi"].items()
    for m in propagasi.MEDAN:
        c = scenario.bawaan()
        c["propagasi"].update({k: v for k, v in m.items() if k != "id"})
        assert scenario.periksa(c)["propagasi"]["model"] in propagasi.MODEL


def test_rumus_bawaan_mendekati_data_kampus():
    """Rumus bawaan pada setelan alat pengukuran: galat PDR di bawah 10,5 poin, log-distance lama 18."""
    from app import rekomendasi
    c = scenario.bawaan_kampus()
    c["model"] = "teori"
    galat = {}
    for nama, p in (("bawaan", {}), ("lama", {"model": "log_distance", "gamma": 2.7, "sigma_shadowing_db": 3.0})):
        c["propagasi"].update(p)
        n = rekomendasi.Penilai(scenario.periksa(c))
        v = [abs(n.pdr(r["jarak_m"], r["sf"]) - r["pdr"]) for r in campus.data()["links"]]
        galat[nama] = 100 * sum(v) / len(v)
    assert galat["bawaan"] < 10.5 and galat["lama"] > 18


def test_seed_sama_hasil_sama():
    assert engine.jalankan(cfg())["ringkasan"] == engine.jalankan(cfg())["ringkasan"]


@pytest.mark.parametrize("model", ["teori", "kampus"])
@pytest.mark.parametrize("mode", ["unconfirmed", "confirmed"])
def test_jumlah_status_cocok(model, mode):
    c = cfg()
    c["model"], c["lorawan"]["mode"] = model, mode
    for n, d in zip(c["nodes"], (30, 60, 120, 250)):
        n["jarak_m"] = d
    h = engine.jalankan(c)
    for r in h["per_run"]:
        gagal = sum(r[k] for k in ("tabrakan", "di_bawah_sensitivitas", "hilang_di_link",
                                   "gateway_penuh", "hilang_saat_ack"))
        ok = sum(t["status"] == "OK" for t in h["transmisi"]
                 if (t["run"], t["sf"], t["node"]) == (r["run"], r["sf"], r["node"]))
        assert r["transmisi"] == gagal + ok
        assert 0 <= r["pdr_persen"] <= 100


def test_kampus_mengikuti_pdr_terukur():
    """Satu node tanpa lawan tabrakan: PDR simulasi harus mendekati harapan data ukur."""
    for d in (30, 100, 280):
        c = cfg()
        c["model"] = "kampus"
        c["simulasi"].update(sf_list=[7], jumlah_run=150, durasi_s=900)
        c["nodes"] = c["nodes"][:1]
        c["nodes"][0]["jarak_m"] = d
        r = engine.jalankan(c)["ringkasan"][0]
        assert r["pdr_persen_mean"] == pytest.approx(100 * campus.pdr_harapan(d, 7), abs=6)
        assert r["tabrakan_mean"] == 0


def test_berhenti():
    assert engine.jalankan(cfg(), berhenti=lambda: True) is None


def test_sweep():
    c = cfg(sf_list=[7])
    p = []
    rows = engine.sweep(c, progres=lambda f, sf, run: p.append(f))
    assert len(rows) == 8
    assert p == sorted(p) and p[-1] == pytest.approx(1)


def test_data_kampus_tanpa_lokasi():
    for r in campus.data()["links"]:
        assert set(r) == {"jarak_m", "sf", "paket", "pdr", "rssi", "rssi_sd", "snr", "snr_sd"}


def test_unconfirmed_tidak_kirim_ulang():
    assert all(r["retransmisi_per_pesan"] == 0 for r in engine.jalankan(cfg())["per_run"])


def test_csv_sama_dengan_dictwriter(tmp_path):
    import csv
    for i, rows in enumerate(([{"a": 1, "b": "x,y"}, {"a": 2.5, "b": ""}], [{"a": 1}, {"b": 2, "a": 3}])):
        kolom = ["a", "b"]
        with open(tmp_path / "acuan.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=kolom)
            w.writeheader()
            w.writerows(rows)
        engine.tulis_csv(tmp_path / "hasil.csv", rows)
        assert (tmp_path / "hasil.csv").read_bytes() == (tmp_path / "acuan.csv").read_bytes()
