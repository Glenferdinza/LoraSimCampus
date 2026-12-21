"""Rekomendasi SF per jarak: energi per paket sampai yang paling kecil dengan PDR di atas target.

Hanya menghitung peluang sinyal sampai. Tabrakan dan kirim ulang tidak ikut, itu tugas simulasi.
Dengan shadowing 0, hasil mode Teori sama dengan pilihan SF di LoRaSim (experiment 3, BW 125).
"""
import copy
import math

from . import campus, engine

SEMUA_SF = range(7, 13)


class Penilai:
    def __init__(self, cfg):
        c = copy.deepcopy(cfg)
        c["nodes"] = []
        self.kampus = c["model"] == "kampus"
        self.sim = {sf: engine.SimulasiP2M(c, sf, 0) for sf in SEMUA_SF}

    def pdr(self, d, sf):
        if self.kampus:
            return campus.pdr_harapan(d, sf)
        s = self.sim[sf]
        sisa = s.ptx + s.gain - s.path_loss_mean(d) - s.sensi
        if s.sigma == 0:
            return float(sisa >= 0)
        return 0.5 * math.erfc(-sisa / (s.sigma * math.sqrt(2)))

    def pilih(self, d, target):
        calon = [(sf, self.pdr(d, sf)) for sf in SEMUA_SF]
        cukup = [(self.sim[sf].e_pesan_mj / p, sf, p) for sf, p in calon if p >= target and p > 0]
        if cukup:
            e, sf, p = min(cukup)
            return {"sf": sf, "pdr": round(100 * p, 1), "e": round(e, 2), "cukup": True}
        sf, p = max(calon, key=lambda x: x[1])
        return {"sf": sf, "pdr": round(100 * p, 1), "e": round(self.sim[sf].e_pesan_mj / p, 2) if p > 1e-6 else None,
                "cukup": False}


def hitung(cfg, target_persen):
    n, t = Penilai(cfg), target_persen / 100
    lo, hi = campus.rentang() if n.kampus else (1.0, 50000.0)
    node = [{"id": x["id"], "jarak_m": x["jarak_m"],
             **(n.pilih(x["jarak_m"], t) if not n.kampus or lo <= x["jarak_m"] <= hi else {"sf": None})}
            for x in cfg["nodes"]]
    titik = [lo * (hi / lo) ** (i / 240) for i in range(241)]
    hasil = [n.pilih(d, t) for d in titik]
    if not n.kampus:      # potong skala sedikit setelah jangkauan terjauh
        akhir = max([i for i, h in enumerate(hasil) if h["cukup"]], default=0)
        jauh = max(x["jarak_m"] for x in cfg["nodes"])
        n_titik = min(241, max(akhir + 12, next((i for i, d in enumerate(titik) if d >= jauh), 240) + 2))
        titik, hasil = titik[:n_titik], hasil[:n_titik]
    pita = []
    for d, h in zip(titik, hasil):
        sf = h["sf"] if h["cukup"] else None
        if pita and pita[-1]["sf"] == sf:
            pita[-1]["b"] = d
        else:
            if pita:
                pita[-1]["b"] = d
            pita.append({"sf": sf, "a": d, "b": d})
    return {"node": node, "pita": pita, "target": target_persen}
