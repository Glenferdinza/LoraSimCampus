import copy
import json
import os

import pytest

from app import campus, engine

DEF = os.path.join(os.path.dirname(engine.__file__), "data", "default_config.json")


def cfg(**sim):
    c = json.load(open(DEF, encoding="utf-8"))
    c["simulasi"].update(jumlah_run=2, jam_selesai=None, durasi_s=1800, **sim)
    return c


def test_airtime_nilai_acuan():
    assert engine.airtime_ms(7, 1, 23, 125) == pytest.approx(61.696, abs=1e-3)
    assert engine.airtime_ms(10, 1, 23, 125) == pytest.approx(370.688, abs=1e-3)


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
