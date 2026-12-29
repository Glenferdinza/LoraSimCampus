"""Baca dan periksa skenario. Kesalahan dikembalikan sebagai kode, teksnya ada di ui/i18n.js."""

import copy
import datetime as dt
import json
import math

from . import campus, engine, propagasi
from .paths import DEFAULT_CONFIG, KAMPUS_CONFIG

MAKS_NODE = 8
MAKS_TRANSMISI = 2_000_000   # batas wajar supaya memori laptop aman


class Salah(Exception):
    def __init__(self, kode, **param):
        super().__init__(kode)
        self.kode, self.param = kode, param


def bawaan():
    with open(DEFAULT_CONFIG, encoding="utf-8") as f:
        return json.load(f)


def bawaan_kampus():
    """Setelan firmware drive test di atas nilai bawaan umum."""
    with open(KAMPUS_CONFIG, encoding="utf-8") as f:
        return lengkapi({"radio": {}, **json.load(f)})


def lengkapi(cfg):
    """Isi kunci yang tidak ada dengan nilai bawaan, supaya config versi lama tetap bisa dibuka."""
    if not isinstance(cfg, dict) or not isinstance(cfg.get("nodes"), list) or not isinstance(cfg.get("radio"), dict):
        raise Salah("bukan_skenario")
    out = bawaan()
    for k, v in cfg.items():
        if k.startswith("_"):
            continue
        if isinstance(out.get(k), dict):
            if not isinstance(v, dict):
                raise Salah("bukan_skenario")
            out[k].update({a: b for a, b in v.items() if not a.startswith("_")})
        else:
            out[k] = v
    p = cfg.get("propagasi")
    if isinstance(p, dict) and "gamma" in p and "model" not in p:      # skenario lama sebelum rumus bisa dipilih
        out["propagasi"]["model"] = "log_distance"
    if str(out["radio"].get("rencana_kanal")).startswith("Drive test"):
        out["radio"]["rencana_kanal"] = "Drive test (915 MHz)"      # namanya berbeda di versi lama
    return out


def _angka(d, kunci, label, lo, hi, bulat=False):
    v = d.get(kunci)
    try:
        if isinstance(v, bool):
            raise ValueError
        v = float(str(v).replace(",", "."))
        if not math.isfinite(v) or (bulat and v != int(v)):
            raise ValueError
    except (TypeError, ValueError):
        raise Salah("bukan_angka", field=label) from None
    if not lo <= v <= hi:
        raise Salah("di_luar_batas", field=label, lo=lo, hi=hi)
    d[kunci] = int(v) if bulat else v


def periksa(cfg):
    c = lengkapi(copy.deepcopy(cfg))
    s, r, g, p, k, t = (c[x] for x in ("simulasi", "radio", "gateway", "propagasi", "lorawan", "trafik"))
    if c["model"] not in ("teori", "kampus"):
        raise Salah("bukan_skenario")
    _angka(s, "jumlah_run", "runs", 1, 200, True)
    _angka(s, "seed_awal", "seed", 0, 10**9, True)
    try:
        s["sf_list"] = sorted({int(x) for x in s["sf_list"]})
    except (TypeError, ValueError):
        raise Salah("bukan_skenario") from None
    if not s["sf_list"] or not set(s["sf_list"]) <= set(range(7, 13)):
        raise Salah("pilih_sf")
    if s.get("jam_selesai") == "":      # kosong di tampilan, bukan config lama yang memakai durasi_s
        raise Salah("format_waktu")
    try:
        dt.datetime.strptime(s["waktu_mulai"], "%Y-%m-%d %H:%M:%S")
        durasi = engine.durasi_ms_dari_cfg(c)
    except (TypeError, ValueError, KeyError, AttributeError):
        raise Salah("format_waktu") from None
    if not durasi > 0:
        raise Salah("format_waktu")
    if k["mode"] not in ("unconfirmed", "confirmed") or t["model"] not in ("periodik", "eksponensial"):
        raise Salah("bukan_skenario")
    _angka(k, "maks_percobaan_confirmed", "maxTries", 1, 15, True)
    if r.get("rencana_kanal") in engine.RENCANA_KANAL:
        r["kanal_mhz"] = list(engine.RENCANA_KANAL[r["rencana_kanal"]])
    if c["model"] == "kampus":
        r["tx_power_dbm"] = campus.data()["setelan"]["tx_dbm"]
    _angka(r, "tx_power_dbm", "txPower", 0, 22)
    _angka(r, "payload_app_byte", "payload", 0, 242, True)
    e = c["energi"]
    if e["tabel_arus"] not in ("firmware", "lorasim", "manual"):
        raise Salah("bukan_skenario")
    _angka(e, "v_supply", "vSupply", 0.5, 50)
    _angka(e, "i_tx_ma", "iTx", 0.1, 5000)
    _angka(e, "i_rx_ma", "iRx", 0, 5000)
    _angka(r, "lorawan_overhead_byte", "overhead", 0, 64, True)
    for a in ("gain_antena_tx_dbi", "gain_antena_rx_dbi", "rugi_kabel_db"):
        _angka(r, a, "gain", -30, 30)
    if p["model"] not in propagasi.MODEL:
        raise Salah("bukan_skenario")
    _angka(p, "koreksi_db", "koreksi", -100, 150)
    _angka(p, "h_tx_m", "hTx", 0.1, 200)
    _angka(p, "h_rx_m", "hRx", 0.1, 200)
    _angka(p, "gamma", "gamma", 0.5, 8)
    _angka(p, "sigma_shadowing_db", "sigma", 0, 30)
    if p.get("pl_d0_db") in (None, ""):
        p["pl_d0_db"] = None
    else:
        _angka(p, "pl_d0_db", "pl0", 0, 200)
    if g["tabel_sensitivitas"] not in ("lorasim", "sx1276"):
        raise Salah("bukan_skenario")
    _angka(g, "ambang_capture_db", "capture", 0, 30)
    _angka(g, "snr_maks_db", "snrMax", -20, 40)
    _angka(c, "rssi_ref_default", "rssiRef", -150, 30)
    if not 1 <= len(c["nodes"]) <= MAKS_NODE:
        raise Salah("jumlah_node", hi=MAKS_NODE)
    lo, hi = campus.rentang()
    id_dipakai = set()
    for i, n in enumerate(c["nodes"]):
        if not isinstance(n, dict):
            raise Salah("bukan_skenario")
        n["id"] = str(n.get("id") or "").strip()[:24]
        if not n["id"] or n["id"] in id_dipakai:
            raise Salah("nama_node", node=i + 1)
        id_dipakai.add(n["id"])
        n["aktif"] = bool(n.get("aktif", True))
        n.setdefault("sudut_deg", 45 + 90 * i)
        _angka(n, "sudut_deg", "angle", -36000, 36000)
        _angka(n, "jarak_m", "distance", 0.1, 50000)
        _angka(n, "interval_s", "interval", 1, 86400)
        n.setdefault("rssi_ref", None)
        if c["model"] == "kampus" and n["aktif"] and not lo <= n["jarak_m"] <= hi:
            raise Salah("jarak_kampus", node=n["id"], lo=lo, hi=hi)
    if not any(n["aktif"] for n in c["nodes"]):
        raise Salah("aktifkan_node")
    return c


def periksa_beban(c, sweep):
    """Sweep memakai semua node, termasuk yang tidak aktif, jadi jaraknya ikut diperiksa.

    Mengembalikan perkiraan jumlah transmisi."""
    if sweep and c["model"] == "kampus":
        lo, hi = campus.rentang()
        for n in c["nodes"]:
            if not lo <= n["jarak_m"] <= hi:
                raise Salah("jarak_kampus", node=n["id"], lo=lo, hi=hi)
    durasi = engine.durasi_ms_dari_cfg(c) / 1000
    aktif = [n for n in c["nodes"] if sweep or n["aktif"]]
    n = sum(durasi / n["interval_s"] for n in aktif) * c["simulasi"]["jumlah_run"] * len(c["simulasi"]["sf_list"])
    if sweep:
        n *= len(c["nodes"]) + 1
    if n > MAKS_TRANSMISI:
        raise Salah("terlalu_besar", n=round(n), hi=MAKS_TRANSMISI)
    return n
