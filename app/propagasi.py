"""Rumus path loss yang bisa dipilih di mode Teori.

Dipilih dari perbandingan 14 rumus terbitan dengan data drive test kampus (lihat README).
Semua rumus selain log-distance bisa digeser dengan koreksi lokasi (dB): selisih rata-rata
antara pengukuran dan rumus, termasuk rugi antena dan alat yang tidak ada di rumus.
"""
import json
import math
import os

MODEL = ("log_distance", "ruang_bebas", "weissberger", "itu_vegetasi", "hata_kota", "hata_suburban",
         "p1411_los", "p1411_perumahan", "p1411_gedung", "dua_sinar")
# ITU-R P.1411-10 Tabel 4 (di bawah atap): alpha, beta, gamma
P1411 = {"p1411_los": (2.12, 29.2, 2.11), "p1411_perumahan": (3.01, 18.8, 2.07), "p1411_gedung": (4.00, 10.2, 2.36)}
PERMITIVITAS = 15.0      # tanah, untuk pantulan di rumus dua sinar

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "medan.json"), encoding="utf-8") as _f:
    MEDAN = json.load(_f)


def fspl_db(d_m, f_mhz):
    return 20 * math.log10(d_m / 1000.0) + 20 * math.log10(f_mhz) + 32.44


def _hata(d, f, hb, hm, suburban):
    """Okumura-Hata kota kecil/sedang. Berlaku 1 sampai 10 km dan antena 30 sampai 200 m;
    di jarak dekat hasilnya bisa di bawah ruang bebas, jadi dibatasi ke ruang bebas."""
    lf, lh = math.log10(f), math.log10(hb)
    pl = (69.55 + 26.16 * lf - 13.82 * lh - ((1.1 * lf - 0.7) * hm - (1.56 * lf - 0.8))
          + (44.9 - 6.55 * lh) * math.log10(d / 1000.0))
    if suburban:
        x = math.log10(f / 28.0)
        pl = pl - 2 * (x * x) - 5.4
    return max(pl, fspl_db(d, f))


def _dua_sinar(d, f, ht, hr):
    """Sinar langsung ditambah pantulan tanah, polarisasi vertikal."""
    lam = 299.792458 / f
    a, b = ht - hr, ht + hr
    dl, dr = math.sqrt(d * d + a * a), math.sqrt(d * d + b * b)
    s, c = b / dr, d / dr
    z = math.sqrt(PERMITIVITAS - c * c) / PERMITIVITAS
    g = (s - z) / (s + z)
    kuat = 1 / (dl * dl) + g * g / (dr * dr) + 2 * g * math.cos(2 * math.pi / lam * (dr - dl)) / (dl * dr)
    return -20 * math.log10(lam / 4 / math.pi) - 10 * math.log10(max(kuat, 1e-30))


def rumus_db(model, d, f_mhz, h_tx=1.5, h_rx=1.5):
    """Path loss rata-rata (dB) tanpa koreksi lokasi. d dalam meter."""
    if model in P1411:
        a, b, g = P1411[model]
        return 10 * a * math.log10(d) + b + 10 * g * math.log10(f_mhz / 1000.0)
    if model == "hata_kota" or model == "hata_suburban":
        return _hata(d, f_mhz, max(h_tx, h_rx), min(h_tx, h_rx), model == "hata_suburban")
    if model == "dua_sinar":
        return _dua_sinar(d, f_mhz, h_tx, h_rx)
    pl = fspl_db(d, f_mhz)
    if model == "weissberger":      # seluruh lintasan dianggap lewat vegetasi, paling dalam 400 m
        k = (f_mhz / 1000.0) ** 0.284
        pl += 0.45 * k * d if d <= 14 else 1.33 * k * min(d, 400.0) ** 0.588
    elif model == "itu_vegetasi":
        pl += 0.2 * f_mhz ** 0.3 * min(d, 400.0) ** 0.6
    return pl


def peluang_sampai(sisa_db, sigma):
    """Peluang sinyal di atas sensitivitas kalau rata-ratanya sisa_db di atas batas itu."""
    if sigma == 0:
        return float(sisa_db >= 0)
    return 0.5 * math.erfc(-sisa_db / (sigma * math.sqrt(2)))
