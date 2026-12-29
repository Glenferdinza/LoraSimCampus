"""Bandingkan simulasi dengan CSV pengukuran, dan kalibrasi path loss dari CSV itu."""

import csv
import datetime as dt
import math
import statistics as st

from . import engine, propagasi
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


def _cocokkan(model, titik, f, p):
    """Parameter satu rumus dari titik (jarak, path loss, sd, ...). None kalau hasilnya tidak masuk akal."""
    if model == "log_distance":
        fit = st.linear_regression([10 * math.log10(t[0] / p["d0_m"]) for t in titik], [t[1] for t in titik])
        if not 0.5 <= fit.slope <= 8:
            return None
        par = {"pl_d0_db": fit.intercept, "gamma": fit.slope}
    else:
        par = {"koreksi_db": st.fmean([t[1] - propagasi.rumus_db(model, t[0], f, p["h_tx_m"], p["h_rx_m"]) for t in titik])}
    sisa = [(t[1] - _tebak(model, par, t[0], f, p)) ** 2 + t[2] ** 2 for t in titik]
    return {**par, "sigma_shadowing_db": math.sqrt(st.fmean(sisa))}


def _tebak(model, par, d, f, p):
    if model == "log_distance":
        return par["pl_d0_db"] + 10 * par["gamma"] * math.log10(d / p["d0_m"])
    return propagasi.rumus_db(model, d, f, p["h_tx_m"], p["h_rx_m"]) + par["koreksi_db"]


def kalibrasi(rows, cfg):
    """Cocokkan semua rumus ke pengukuran, lalu urutkan menurut galat PDR.

    Dengan tiga jarak atau lebih, tiap jarak ditebak dari jarak lain, jadi galatnya berlaku untuk
    tempat yang belum diukur. Dengan dua jarak, galat dihitung pada data yang sama."""
    r, p = cfg["radio"], cfg["propagasi"]
    daya = r["tx_power_dbm"] + r["gain_antena_tx_dbi"] + r["gain_antena_rx_dbi"] - r["rugi_kabel_db"]
    kanal = engine.kanal_dari_cfg(cfg)
    f = sum(kanal) / len(kanal)
    tabel = engine.SENSI_SX1276 if cfg["gateway"]["tabel_sensitivitas"] == "sx1276" else engine.SENSI_LORASIM
    bw = engine.BW_INDEX[int(r["bw_khz"])]
    jarak = {n["id"]: n["jarak_m"] for n in cfg["nodes"]}
    titik = [(jarak[n], daya - s["rssi"], s["rssi_sd"], 1 - s["drop"] / 100, tabel[sf][bw])
             for (n, sf), s in statistik_fisik(rows).items() if n in jarak and sf in tabel]
    semua = sorted({t[0] for t in titik})
    if len(semua) < 2:
        raise Salah("kalibrasi_jarak")
    uji = len(semua) >= 3
    daftar = []
    for m in propagasi.MODEL:
        par = _cocokkan(m, titik, f, p)
        if par is None:
            continue
        galat, sisa = [], []
        for d in semua if uji else [None]:
            q = _cocokkan(m, [t for t in titik if t[0] != d], f, p)
            if q is None:
                break
            for t in titik:
                if d is None or t[0] == d:
                    pl = _tebak(m, q, t[0], f, p)
                    sisa.append((t[1] - pl) ** 2)
                    galat.append(abs(propagasi.peluang_sampai(daya - pl - t[4], q["sigma_shadowing_db"]) - t[3]))
        else:
            daftar.append({"model": m, **{k: round(v, 3 if k == "gamma" else 2) for k, v in par.items()},
                           "mae_pdr": round(100 * st.fmean(galat), 2), "rmse_pl": round(math.sqrt(st.fmean(sisa)), 2)})
    # Galat PDR yang setara (misalnya semua paket sampai) dipisahkan oleh galat path loss.
    daftar.sort(key=lambda x: (round(x["mae_pdr"]), x["rmse_pl"]))
    return {"daftar": daftar, "titik": len(titik), "jarak": len(semua), "uji": uji}
