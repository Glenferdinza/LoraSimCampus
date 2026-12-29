"""Cocokkan mesin dengan kode LoRaSim 0.2.1 yang sebenarnya (tests/lorasim_asli/loraDir.py).

loraDir.py adalah program, bukan modul, jadi fungsinya diambil dari berkas itu tanpa diubah.
Berkas itu versi Python 3: bedanya dengan aslinya hanya print.
"""
import ast
import json
import math
import os
import types

import pytest

from app import engine, rekomendasi, scenario

BERKAS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lorasim_asli", "loraDir.py")
POHON = ast.parse(open(BERKAS, encoding="utf-8").read())


def muat():
    ns = {"math": math, "print": lambda *a, **k: None, "np": types.SimpleNamespace(array=list),
          "full_collision": True, "packetsAtBS": [], "maxBSReceives": 8, "env": types.SimpleNamespace(now=0.0)}
    ambil = [n for n in POHON.body if isinstance(n, ast.FunctionDef) and n.name != "transmit"
             or isinstance(n, ast.Assign) and n.targets[0].id in {"sf%d" % i for i in range(7, 13)} | {"TX", "V", "Ptx", "gamma", "d0", "Lpld0"}]
    exec(compile(ast.Module(ambil, []), BERKAS, "exec"), ns)
    return ns


ASLI = muat()


def test_airtime_sama_persis():
    n = 0
    for sf in range(7, 13):
        for bw in (125, 250, 500):
            for cr in range(1, 5):
                for pl in range(1, 243):
                    assert engine.airtime_ms(sf, cr, pl, bw) == ASLI["airtime"](sf, cr, pl, bw)
                    n += 1
    assert n == 17424


def test_sensitivitas_dan_arus_sama():
    assert {sf: tuple(ASLI["sf%d" % sf][1:]) for sf in range(7, 13)} == engine.SENSI_LORASIM
    assert tuple(ASLI["TX"]) == engine.ARUS_LORASIM and ASLI["V"] == engine.V_LORASIM


def cfg(**radio):
    c = scenario.bawaan()
    c["simulasi"].update(jam_selesai=None, durasi_s=3600, jumlah_run=1)
    c["radio"].update(radio)
    return c


@pytest.mark.parametrize("sf", [7, 10, 12])
@pytest.mark.parametrize("lengkap", [True, False])
@pytest.mark.parametrize("trafik", ["periodik", "eksponensial"])
def test_setiap_tabrakan_sama(sf, lengkap, trafik):
    """Putar ulang setiap paket lewat checkcollision() asli, lalu bandingkan status tabrakannya."""
    c = cfg()
    c["simulasi"]["full_collision"] = lengkap
    c["trafik"]["model"] = trafik
    c["nodes"] = [dict(c["nodes"][0], id="N%d" % i, jarak_m=d, interval_s=2 + i / 7)
                  for i, d in enumerate((5, 8, 15, 30, 60, 120, 250, 500))]
    sim = engine.SimulasiP2M(c, sf, 1)
    paket, cek = [], sim.cek_tabrakan
    sim.cek_tabrakan = lambda p: (paket.append(p), cek(p))
    sim.jalankan(3600e3)
    ns = ASLI
    ns["full_collision"], ns["packetsAtBS"][:] = lengkap, []
    tiruan = []
    for p in paket:
        q = types.SimpleNamespace(nodeid=p.node.id, sf=p.sf, bw=p.bw, freq=p.freq * 1e6, rssi=p.rssi, rectime=p.durasi,
                                  processed=0, collided=0)
        simpul = types.SimpleNamespace(nodeid=p.node.id, packet=q)
        ns["packetsAtBS"][:] = [o for o in ns["packetsAtBS"] if o.packet.addTime + o.packet.rectime > p.t_mulai]
        ns["env"].now = p.t_mulai
        q.collided = 1 if ns["checkcollision"](simpul.packet) == 1 else 0
        q.addTime = p.t_mulai
        ns["packetsAtBS"].append(simpul)
        tiruan.append(q)
    assert len(paket) > 2000
    assert 50 < sum(q.collided for q in tiruan) < len(paket)
    assert [bool(q.collided) for q in tiruan] == [p.collided for p in paket]


def test_path_loss_dan_energi_sama():
    c = cfg(tx_power_dbm=14, gain_antena_tx_dbi=0)
    c["propagasi"].update(model="log_distance", d0_m=ASLI["d0"], pl_d0_db=ASLI["Lpld0"], gamma=ASLI["gamma"], sigma_shadowing_db=0)
    c["energi"]["tabel_arus"] = "lorasim"
    sim = engine.SimulasiP2M(c, 9, 1)
    for d in (40, 77, 300, 1000):
        sim.nodes[0].jarak = d
        assert sim.rssi(sim.nodes[0]) == ASLI["Ptx"] - (ASLI["Lpld0"] + 10 * ASLI["gamma"] * math.log10(d / ASLI["d0"]))
    # loraDir: rectime * TX[txpow + 2] * V / 1e6 dalam joule
    assert sim.e_pkt_mj == pytest.approx(ASLI["airtime"](9, 1, 23, 125) * ASLI["TX"][14 + 2] * ASLI["V"] / 1e6 * 1e3, rel=1e-12)


def test_rekomendasi_sama_dengan_experiment_3():
    """Tanpa shadowing: SF dengan airtime terpendek yang sensitivitasnya masih di bawah Prx."""
    c = cfg()
    c["gateway"]["tabel_sensitivitas"] = "lorasim"
    c["propagasi"].update(model="log_distance", gamma=2.08, pl_d0_db=94.09, sigma_shadowing_db=0)
    n = rekomendasi.Penilai(c)
    dipakai = set()
    for i in range(400):
        d = 10 * 1.012 ** i
        prx = 14 - (94.09 + 20.8 * math.log10(d))
        calon = [(ASLI["airtime"](sf, 1, 23, 125), sf) for sf in range(7, 13) if ASLI["sf%d" % sf][1] < prx]
        h = n.pilih(d, 0.9)
        assert h["cukup"] == bool(calon)
        if calon:
            assert h["sf"] == min(calon)[1]
            dipakai.add(h["sf"])
    assert dipakai == {7, 8, 9, 10, 11}      # SF12 di tabel LoRaSim kalah peka dari SF11


@pytest.mark.parametrize("model", ["teori", "kampus"])
def test_banyak_proses_hasil_sama(model):
    c = scenario.bawaan() if model == "teori" else scenario.bawaan_kampus()
    c["simulasi"].update(jam_selesai="08:20", jumlah_run=3, sf_list=[7, 9])
    maju = []
    a = engine.jalankan(c)
    b = engine.jalankan(c, proses=3, progres=lambda p, sf, run: maju.append(p))
    assert json.dumps(a) == json.dumps(b)
    assert maju == sorted(maju) and maju[-1] == pytest.approx(1)
    assert engine.jalankan(c, proses=3, berhenti=lambda: True) is None
