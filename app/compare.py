"""Bandingkan simulasi dengan CSV pengukuran, dan kalibrasi path loss dari CSV itu."""

import csv
import datetime as dt
import math
import statistics as st

from .scenario import Salah

WAJIB = ("node", "pkt", "sf", "rssi", "snr")
METRIK = ("drop", "rssi", "snr", "pathloss", "airtime")


def _f(x):
    try:
        v = float(str(x).strip().replace(",", "."))
        return v if math.isfinite(v) else None
    except ValueError:
        return None


def _waktu(x):
    try:
        return dt.datetime.strptime(str(x).strip().replace("T", " ")[:19], "%Y-%m-%d %H:%M:%S")
    except ValueError:
        return None


def baca_csv(path):
    """Baris valid dari CSV. Diurutkan hanya kalau semua Timestamp berformat ISO;
    format lain ambigu (hari/bulan), jadi urutan baris di file yang dipakai."""
    try:
        with open(path, encoding="utf-8-sig", newline="") as f:
            kepala = f.readline()
            f.seek(0)
            pemisah = ";" if kepala.count(";") > kepala.count(",") else ","
            rd = csv.DictReader(f, delimiter=pemisah)
            kolom = rd.fieldnames or []
            hilang = [k for k in WAJIB if k not in kolom]
            if hilang:
                raise Salah("kolom_csv", kolom=", ".join(hilang))
            rows, lewat = [], 0
            for r in rd:
                b = {k: _f(r.get(k)) for k in ("pkt", "sf", "rssi", "snr", "pathLoss", "airtime")}
                b["node"] = (r.get("node") or "").strip()
                b["t"] = _waktu(r.get("Timestamp"))
                if not b["node"] or None in (b["pkt"], b["sf"], b["rssi"], b["snr"]):
                    lewat += 1
                    continue
                rows.append(b)
    except (UnicodeDecodeError, csv.Error, OSError):
        raise Salah("csv_rusak") from None
    if not rows:
        raise Salah("csv_kosong")
    if all(r["t"] for r in rows):
        rows.sort(key=lambda r: r["t"])
    return rows, lewat


def _mean(v):
    v = [x for x in v if x is not None]
    return st.fmean(v) if v else None


def _sd(v):
    v = [x for x in v if x is not None]
    return st.stdev(v) if len(v) > 1 else 0.0


def _grup(rows):
    g = {}
    for r in rows:
        g.setdefault((r["node"], int(r["sf"])), []).append(r)
    return g


def _sinyal(g):
    out = {"airtime": _mean([r["airtime"] for r in g])}
    for nama, k in (("rssi", "rssi"), ("snr", "snr"), ("pathloss", "pathLoss")):
        v = [r[k] for r in g]
        out[nama], out[nama + "_sd"] = _mean(v), _sd(v)
    return out


def statistik_fisik(rows):
    """Metrik per (node, SF). Nomor paket yang turun menandai node restart (sesi baru)."""
    out = {}
    for kunci, g in _grup(rows).items():
        sesi, sebelum = [set()], None
        for r in g:
            if sebelum is not None and r["pkt"] < sebelum:
                sesi.append(set())
            sesi[-1].add(int(r["pkt"]))
            sebelum = r["pkt"]
        terima = sum(len(s) for s in sesi)
        hilang = sum(max(s) - min(s) + 1 - len(s) for s in sesi)
        out[kunci] = {"n": terima, "drop": 100 * hilang / (terima + hilang), **_sinyal(g)}
    return out


def statistik_sim(hasil):
    drop, out = {}, {}
    for r in hasil["per_run"]:
        drop.setdefault((r["node"], r["sf"]), []).append(r["dropRate_persen"])
    for kunci, g in _grup(hasil["sheet"]).items():
        out[kunci] = {"n": len(g), "drop": _mean(drop[kunci]), "drop_sd": _sd(drop[kunci]), **_sinyal(g)}
    return out


def banding(hasil, rows):
    sim, fis = statistik_sim(hasil), statistik_fisik(rows)
    sama = sorted(set(sim) & set(fis), key=lambda k: (k[1], k[0]))
    if not sama:
        raise Salah("tanpa_pasangan", node=", ".join(sorted({k[0] for k in fis})),
                    sf=", ".join(str(x) for x in sorted({k[1] for k in fis})))
    baris = [{"node": n, "sf": sf, "sim": sim[(n, sf)], "fisik": fis[(n, sf)]} for n, sf in sama]
    galat = []
    for sf in sorted({b["sf"] for b in baris}):
        for m in METRIK:
            d = [b["sim"][m] - b["fisik"][m] for b in baris
                 if b["sf"] == sf and b["sim"][m] is not None and b["fisik"][m] is not None]
            if d:
                galat.append({"sf": sf, "metrik": m, "mae": st.fmean(abs(x) for x in d),
                              "rmse": math.sqrt(st.fmean(x * x for x in d)), "bias": st.fmean(d)})
    return {"baris": baris, "galat": galat}


def kalibrasi(rows, cfg):
    """Regresi PL(d) = PL(d0) + 10 gamma log10(d/d0) dari rata-rata RSSI tiap (node, SF)."""
    r, p = cfg["radio"], cfg["propagasi"]
    gain = r["gain_antena_tx_dbi"] + r["gain_antena_rx_dbi"] - r["rugi_kabel_db"]
    jarak = {n["id"]: n["jarak_m"] for n in cfg["nodes"]}
    titik = [(10 * math.log10(jarak[n] / p["d0_m"]), r["tx_power_dbm"] + gain - s["rssi"], s["rssi_sd"])
             for (n, _), s in statistik_fisik(rows).items() if n in jarak]
    if len({round(x, 6) for x, _, _ in titik}) < 2:
        raise Salah("kalibrasi_jarak")
    fit = st.linear_regression([x for x, _, _ in titik], [y for _, y, _ in titik])
    sisa = [(y - (fit.intercept + fit.slope * x)) ** 2 + sd ** 2 for x, y, sd in titik]
    return {"pl_d0_db": round(fit.intercept, 2), "gamma": round(fit.slope, 3),
            "sigma_shadowing_db": round(math.sqrt(st.fmean(sisa)), 2), "titik": len(titik)}
