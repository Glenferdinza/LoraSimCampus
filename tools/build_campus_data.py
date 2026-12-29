"""Ringkas paket drive test menjadi app/data/campus_links.json (tanpa nama lokasi dan koordinat).

python tools/build_campus_data.py <master_packets_cleaned.csv> <zone_summary.csv>
"""
import csv
import json
import math
import os
import statistics as st
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from app import campus, engine, propagasi  # noqa: E402

OUT = campus.PATH


def robust(v):
    """Median dan IQR/1,349: tahan terhadap beberapa nilai RSSI rusak di log."""
    q = st.quantiles(v, n=4)
    return round(st.median(v), 2), round(max((q[2] - q[0]) / 1.349, 0.5), 2)


def main(paket_csv, zona_csv):
    paket = {}
    with open(paket_csv, encoding="utf-8-sig") as f:
        rd = csv.DictReader(f)
        for r in rd:
            if r["is_stationary"] != "True":   # operator masih berjalan, jaraknya bukan jarak link
                continue
            paket.setdefault((r["Lokasi"], int(float(r["SF"]))), []).append((float(r["rssi_dbm"]), float(r["snr_db"])))
    links = []
    with open(zona_csv, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            p = paket[(r["Lokasi"], int(r["SF"]))]
            rm, rs = robust([a for a, _ in p])
            sm, ss = robust([b for _, b in p])
            links.append({"jarak_m": round(float(r["distance_m"]), 1), "sf": int(r["SF"]),
                          "paket": int(float(r["total_tx"])), "pdr": round(float(r["pdr_zone"]), 4),
                          "rssi": rm, "rssi_sd": rs, "snr": sm, "snr_sd": ss})
    # Buang kombinasi yang RSSI mediannya >25 dB di atas SF lain pada jarak yang sama:
    # tanda fase berjalan mendominasi rekaman, jadi jaraknya tidak bisa dipercaya.
    def janggal(r):
        return r["rssi"] - st.median(o["rssi"] for o in links if o["jarak_m"] == r["jarak_m"]) > 25

    buang = [r for r in links if janggal(r)]
    links = [r for r in links if r not in buang]
    print("dibuang:", [(r["jarak_m"], r["sf"], r["rssi"]) for r in buang])
    # Sebaran RSSI >15 dB berarti fase jalan masih tercampur (penanda fase diam gagal di sesi itu).
    # PDR tetap dipakai, tetapi RSSI dan SNR diganti median SF lain pada jarak yang sama.
    lebar = [r for r in links if r["rssi_sd"] > 15]
    for r in lebar:
        acuan = [o for o in links if o["jarak_m"] == r["jarak_m"] and o not in lebar]
        for k in ("rssi", "rssi_sd", "snr", "snr_sd"):
            r[k] = round(st.median(o[k] for o in acuan), 2)
    print("RSSI diganti:", [(r["jarak_m"], r["sf"], r["rssi"], r["rssi_sd"]) for r in lebar])
    links.sort(key=lambda r: (r["jarak_m"], r["sf"]))

    def mae_lolo(h):
        """Buang satu link, tebak PDR-nya dari link lain dengan SF sama."""
        e = [abs(campus.pdr_harapan(r["jarak_m"], r["sf"],
                                    [o for o in links if o["sf"] == r["sf"] and o is not r], h) - r["pdr"])
             for r in links]
        return 100 * st.fmean(e)

    kandidat = {h: round(mae_lolo(h), 2) for h in (0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5)}
    h = min(kandidat, key=kandidat.get)
    # Log-distance tanpa kalibrasi (free space 1 m, gamma 2,7, sigma 3, 17 dBm) praktis 100% di seluruh rentang ini.
    polos = round(100 * st.fmean(1 - r["pdr"] for r in links), 2)

    def rumus(data):
        """Koreksi lokasi dan sigma rumus bawaan mode Teori (Weissberger), sensitivitas datasheet."""
        s = [17 - r["rssi"] - propagasi.rumus_db("weissberger", r["jarak_m"], 915.0) for r in data]
        return st.fmean(s), math.sqrt(st.pvariance(s) + st.fmean(r["rssi_sd"] ** 2 for r in data))

    def galat_rumus(r, k, s):
        pl = propagasi.rumus_db("weissberger", r["jarak_m"], 915.0) + k
        return abs(propagasi.peluang_sampai(17 - pl - engine.SENSI_SX1276[r["sf"]][0], s) - r["pdr"])

    # Semua SF di satu jarak disembunyikan sekaligus
    teori = round(100 * st.fmean(galat_rumus(r, *rumus([o for o in links if o["jarak_m"] != r["jarak_m"]])) for r in links), 2)
    print("rumus bawaan: koreksi %.2f dB, sigma %.2f dB (isi app/data/medan.json)" % rumus(links))
    # Pembanding naif: rata-rata semua link lain dengan SF sama, tanpa melihat jarak.
    naif = round(mae_lolo(1e6), 2)
    json.dump({"sumber": "Drive test LoRa sebuah kampus 2026, ringkasan per link",
               "setelan": {"tx_dbm": 17, "bw_khz": 125, "cr": "4/5", "frekuensi_mhz": 915},
               "bandwidth": h, "mae_pdr_lolo": kandidat[h], "mae_pdr_teori": teori, "mae_pdr_log_distance": polos, "mae_pdr_rata": naif,
               "links": links}, open(OUT, "w", encoding="utf-8"), indent=1)
    print(len(links), "baris;", len({r["jarak_m"] for r in links}), "jarak")
    print("MAE PDR leave-one-link-out per bandwidth:", kandidat)
    print("dipakai", h, "| teori", teori, "| log-distance tanpa kalibrasi", polos, "| rata-rata tanpa jarak", naif)
    print("sd rssi maks", max(r["rssi_sd"] for r in links))


if __name__ == "__main__":
    main(*sys.argv[1:3])
