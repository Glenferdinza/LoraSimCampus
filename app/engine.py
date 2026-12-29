"""Mesin simulasi: n node LoRaWAN ke satu gateway.

Turunan LoRaSim 0.2.1 (Bor, Roedig, Voigt, Alonso, MSWiM 2016, CC BY 4.0).
Bagian dari LoRaSim: rumus airtime, tabel sensitivitas terukur, path loss log-distance,
urutan cek tabrakan (frekuensi, SF, preamble, capture).
Rumus path loss lain ada di propagasi.py.
Tambahan: posisi node tetap, trafik periodik LMIC, kanal AS923, uplink confirmed dengan
gateway half-duplex, shadowing per paket, dan model "kampus" berbasis data ukur (campus.py).
"""

import copy
import csv
import datetime as dt
import json
import math
import multiprocessing as mp
import os
import random
import statistics

import simpy

from . import campus, propagasi
from .propagasi import fspl_db

# --------------------------------------------------------------------------
# Tabel
# --------------------------------------------------------------------------
# LoRaSim (paper Tabel 3): SF -> (BW125, BW250, BW500) dBm
SENSI_LORASIM = {
    7: (-126.5, -124.25, -120.75),
    8: (-127.25, -126.75, -124.0),
    9: (-131.25, -128.25, -127.5),
    10: (-132.75, -130.25, -128.75),
    11: (-134.5, -132.75, -128.75),
    12: (-133.25, -132.25, -132.25),
}
# Datasheet Semtech SX1276 (Tabel 10)
SENSI_SX1276 = {
    7: (-123.0, -120.0, -116.0),
    8: (-126.0, -123.0, -119.0),
    9: (-129.0, -125.0, -122.0),
    10: (-132.0, -128.0, -125.0),
    11: (-134.5, -130.0, -128.0),
    12: (-137.0, -133.0, -130.0),
}
BW_INDEX = {125: 0, 250: 1, 500: 2}

# Rencana kanal uplink (MHz). AS923-2 = AS923-1 digeser -1,8 MHz.
RENCANA_KANAL = {
    "AS923-1 (2 kanal join)": [923.2, 923.4],
    "AS923-1 (8 kanal)": [923.2, 923.4, 922.2, 922.4, 922.6, 922.8, 923.0, 922.0],
    "AS923-2 (2 kanal join)": [921.4, 921.6],
    "AS923-2 (8 kanal)": [921.4, 921.6, 920.4, 920.6, 920.8, 921.0, 921.2, 920.2],
    "1 kanal tetap (J4)": [921.4],
    "Drive test (915 MHz)": [915.0],
}


def tx_current_ma(dbm):
    """Sama persis dengan getTxCurrent_mA() di firmware node."""
    if dbm >= 20:
        return 120.0
    if dbm >= 17:
        return 90.0
    if dbm >= 14:
        return 60.0
    if dbm >= 11:
        return 40.0
    if dbm >= 7:
        return 25.0
    if dbm >= 2:
        return 18.0
    return 15.0


# loraDir.py (TX, V): arus SX1272/76 untuk -2 sampai 20 dBm, catu 3,0 V
ARUS_LORASIM = (22, 22, 22, 23, 24, 24, 24, 25, 25, 25, 25, 26, 31, 32, 34, 35, 44, 82, 85, 90, 105, 115, 125)
V_LORASIM = 3.0


def airtime_ms(sf, cr, pl, bw_khz, n_pream=8, crc=True):
    """Rumus airtime LoRaSim (= estimateAirtime() di firmware), hasil ms."""
    h = 1 if sf == 6 else 0
    de = 1 if (bw_khz == 125 and sf in (11, 12)) else 0
    tsym = (2.0 ** sf) / bw_khz
    tpream = (n_pream + 4.25) * tsym
    nsym = 8 + max(math.ceil((8.0 * pl - 4.0 * sf + 28 + (16 if crc else 0) - 20 * h)
                             / (4.0 * (sf - 2 * de))) * (cr + 4), 0)
    return tpream + nsym * tsym


def kanal_dari_cfg(cfg):
    r = cfg["radio"]
    rk = r.get("rencana_kanal")
    if rk and rk in RENCANA_KANAL:
        return list(RENCANA_KANAL[rk])
    return [float(f) for f in r["kanal_mhz"]]


# --------------------------------------------------------------------------
# Objek
# --------------------------------------------------------------------------
class Paket:
    __slots__ = ("node", "sf", "bw", "freq", "rssi", "t_mulai", "durasi",
                 "collided", "lost", "processed", "hilang_ack")

    def __init__(self, node, sf, bw, freq, rssi, t_mulai, durasi):
        self.node, self.sf, self.bw, self.freq = node, sf, bw, freq
        self.rssi, self.t_mulai, self.durasi = rssi, t_mulai, durasi
        self.collided = False
        self.lost = False
        self.processed = True
        self.hilang_ack = False

    @property
    def t_selesai(self):
        return self.t_mulai + self.durasi


class Node:
    def __init__(self, c, idx):
        self.id = c["id"]
        self.idx = idx
        self.jarak = float(c["jarak_m"])
        self.interval_ms = float(c["interval_s"]) * 1000.0
        self.pkt = 0
        self.e_tx_mj = 0.0
        self.e_rx_mj = 0.0
        self.link = None


class SimulasiP2M:
    def __init__(self, cfg, sf, seed):
        self.cfg = cfg
        self.sf = sf
        self.rng = random.Random(seed)
        self.env = simpy.Environment()
        self.di_gateway = []   # uplink yang sedang diterima gateway
        self.gw_tx = []        # interval (mulai, selesai) gateway mengirim downlink
        self.log = []          # satu baris per transmisi (termasuk retransmisi)
        self.pesan = []        # satu baris per pesan (fCnt)
        self.kampus = cfg.get("model") == "kampus"
        self.diterima_lns = set()

        r = cfg["radio"]
        self.bw = int(r["bw_khz"])
        self.cr = int(r["cr"])
        self.ptx = float(r["tx_power_dbm"])
        self.frame = int(r["payload_app_byte"]) + int(r["lorawan_overhead_byte"])
        self.mentah = int(r["lorawan_overhead_byte"]) == 0   # LoRa tanpa LoRaWAN: tidak ada RX window
        self.npream = int(r["preamble_simbol"])
        self.kanal = kanal_dari_cfg(cfg)
        self.gain = (float(r["gain_antena_tx_dbi"]) + float(r["gain_antena_rx_dbi"])
                     - float(r["rugi_kabel_db"]))

        g = cfg["gateway"]
        tabel = SENSI_SX1276 if g["tabel_sensitivitas"] == "sx1276" else SENSI_LORASIM
        self.sensi = tabel[sf][BW_INDEX[self.bw]]
        self.max_paralel = int(g["maks_paket_paralel"])
        self.noise_floor = -174 + 10 * math.log10(self.bw * 1e3) + float(g["noise_figure_db"])
        self.snr_maks = float(g["snr_maks_db"])
        self.capture_db = float(g.get("ambang_capture_db", 6.0))

        p = cfg["propagasi"]
        self.d0 = float(p["d0_m"])
        f_ref = self.f_ref = sum(self.kanal) / len(self.kanal)
        self.model_pl = p.get("model", "log_distance")
        self.koreksi = float(p.get("koreksi_db", 0))
        self.h_tx, self.h_rx = float(p.get("h_tx_m", 1.5)), float(p.get("h_rx_m", 1.5))
        self.pl_d0 = float(p["pl_d0_db"]) if p.get("pl_d0_db") not in (None, "") else fspl_db(self.d0, f_ref)
        self.gamma = float(p["gamma"])
        self.sigma = float(p["sigma_shadowing_db"])

        t = cfg["trafik"]
        self.model_trafik = t["model"]
        self.jeda_rx_ms = float(t["jeda_rx_window_s"]) * 1000.0
        self.jitter_ms = float(t["jitter_s"]) * 1000.0

        k = cfg.get("lorawan", {})
        self.confirmed = k.get("mode", "unconfirmed") == "confirmed"
        self.maks_percobaan = int(k.get("maks_percobaan_confirmed", 8))
        self.rx1_ms = float(k.get("rx1_delay_s", 1.0)) * 1000.0
        self.ack_byte = int(k.get("ack_byte", 12))
        self.backoff = [float(x) * 1000.0 for x in k.get("backoff_retransmisi_s", [1.0, 3.0])]
        self.rx_window_ms = float(k.get("durasi_rx_window_kosong_ms", 30.0))

        self.full_collision = bool(cfg["simulasi"]["full_collision"])
        e = cfg["energi"]
        self.v = float(e["v_supply"])
        self.i_rx = float(e.get("i_rx_ma", 11.0))
        self.airtime = airtime_ms(sf, self.cr, self.frame, self.bw, self.npream)
        self.airtime_ack = airtime_ms(sf, self.cr, self.ack_byte, self.bw, self.npream, crc=False)
        if e.get("tabel_arus") == "lorasim":
            self.v = V_LORASIM
            arus = ARUS_LORASIM[max(0, min(int(self.ptx) + 2, len(ARUS_LORASIM) - 1))]
        elif e.get("tabel_arus") == "manual":
            arus = float(e["i_tx_ma"])
        else:
            arus = tx_current_ma(self.ptx)
        self.e_pkt_mj = self.v * arus * self.airtime * 1e-3
        # dua RX window kosong hanya ada di LoRaWAN
        self.e_rx_kosong_mj = 2 * self.v * self.i_rx * self.rx_window_ms * 1e-3
        self.e_pesan_mj = self.e_pkt_mj + (0 if self.mentah else self.e_rx_kosong_mj)

        self.nodes = [Node(n, i) for i, n in enumerate(cfg["nodes"]) if n.get("aktif", True)]
        if self.kampus:
            # Tiap run, tiap node meniru satu link terukur yang jaraknya berdekatan.
            # Variasi antar-run berasal dari variasi antar-lokasi di lapangan.
            for n in self.nodes:
                n.link = campus.pilih_link(n.jarak, self.sf, self.rng)

    # ---- propagasi --------------------------------------------------------
    def path_loss_mean(self, d):
        if self.model_pl != "log_distance":
            return propagasi.rumus_db(self.model_pl, d, self.f_ref, self.h_tx, self.h_rx) + self.koreksi
        return self.pl_d0 + 10 * self.gamma * math.log10(max(d, self.d0 * 0.1) / self.d0)

    def rssi(self, node):
        x = self.rng.gauss(0, self.sigma) if self.sigma > 0 else 0.0
        return self.ptx + self.gain - self.path_loss_mean(node.jarak) - x

    # ---- tabrakan (logika LoRaSim) ---------------------------------------
    @staticmethod
    def tabrakan_frekuensi(p1, p2):
        df_khz = abs(p1.freq - p2.freq) * 1000.0
        if (p1.bw == 500 or p2.bw == 500) and df_khz <= 120:
            return True
        if (p1.bw == 250 or p2.bw == 250) and df_khz <= 60:
            return True
        return df_khz <= 30

    def tabrakan_timing(self, p1, p2):
        tpreamb = 2 ** p1.sf / (1.0 * p1.bw) * (self.npream - 5)
        return (p1.t_mulai + tpreamb) < p2.t_selesai

    def tabrakan_daya(self, p1, p2):
        th = self.capture_db
        if abs(p1.rssi - p2.rssi) < th:
            return (p1, p2)
        if p1.rssi - p2.rssi < th:
            return (p1,)
        return (p2,)

    def cek_tabrakan(self, paket):
        aktif = sum(1 for o in self.di_gateway if o.processed)
        paket.processed = aktif < self.max_paralel
        for other in self.di_gateway:
            if other.node is paket.node:
                continue
            if not (self.tabrakan_frekuensi(paket, other) and paket.sf == other.sf):
                continue
            if self.full_collision:
                if self.tabrakan_timing(paket, other):
                    for p in self.tabrakan_daya(paket, other):
                        p.collided = True
            else:
                paket.collided = True
                other.collided = True

    # ---- half-duplex gateway ---------------------------------------------
    def gw_sibuk(self, a, b):
        return any(s < b and a < e for s, e in self.gw_tx)

    def jadwalkan_ack(self, t_mulai):
        """Gateway mengirim ACK di RX1. Gagal kalau gateway sudah sibuk mengirim."""
        t_selesai = t_mulai + self.airtime_ack
        if self.gw_sibuk(t_mulai, t_selesai):
            return False
        self.gw_tx.append((t_mulai, t_selesai))
        # uplink yang sedang diterima dan masih berlangsung saat ACK dikirim -> hilang
        for p in self.di_gateway:
            if p.t_selesai > t_mulai:
                p.hilang_ack = True
        self.gw_tx = [iv for iv in self.gw_tx if iv[1] > self.env.now - 60000]
        return True

    # ---- satu transmisi ---------------------------------------------------
    def kirim(self, node, fcnt, percobaan):
        env = self.env
        freq = self.rng.choice(self.kanal)
        if self.kampus:
            lk = node.link
            rssi = self.rng.gauss(lk["rssi"], lk["rssi_sd"])
            snr = min(self.rng.gauss(lk["snr"], lk["snr_sd"]), self.snr_maks)
            hilang = self.rng.random() >= lk["pdr"]
        else:
            rssi = self.rssi(node)
            snr = min(rssi - self.noise_floor, self.snr_maks)
            hilang = rssi < self.sensi
        p = Paket(node, self.sf, self.bw, freq, rssi, env.now, self.airtime)
        node.e_tx_mj += self.e_pkt_mj
        if hilang:
            p.lost = True
        else:
            if self.gw_sibuk(p.t_mulai, p.t_selesai):
                p.hilang_ack = True
            self.cek_tabrakan(p)
            self.di_gateway.append(p)
        yield env.timeout(self.airtime)
        if p in self.di_gateway:
            self.di_gateway.remove(p)

        if p.lost:
            status = "HILANG_DI_LINK" if self.kampus else "DI_BAWAH_SENSITIVITAS"
        elif p.hilang_ack:
            status = "HILANG_SAAT_GW_KIRIM_ACK"
        elif p.collided:
            status = "TABRAKAN"
        elif not p.processed:
            status = "GATEWAY_PENUH"
        else:
            status = "OK"
        duplikat = status == "OK" and (node.id, fcnt) in self.diterima_lns
        if status == "OK":
            self.diterima_lns.add((node.id, fcnt))
        self.log.append({
            "t_ms": round(p.t_mulai, 3), "node": node.id, "jarak_m": node.jarak,
            "pkt": fcnt, "percobaan": percobaan, "sf": self.sf, "bw": self.bw, "cr": self.cr,
            "freq_mhz": freq, "rssi": round(rssi, 2), "snr": round(snr, 2),
            "pathLoss_abs": round(self.ptx + self.gain - rssi, 2),
            "airtime": round(self.airtime, 2), "Epkt": round(self.e_pkt_mj, 3),
            "Etot_node": round(node.e_tx_mj, 3), "status": status, "duplikat": int(duplikat),
        })
        return status == "OK"

    # ---- proses tiap node -------------------------------------------------
    def proses_node(self, node):
        env = self.env
        yield env.timeout(self.rng.uniform(0, node.interval_ms))
        while True:
            fcnt = node.pkt
            node.pkt += 1
            t0 = env.now
            ack = False
            percobaan = 0
            while True:
                percobaan += 1
                ok = yield env.process(self.kirim(node, fcnt, percobaan))
                if not self.confirmed:
                    if self.mentah:
                        break
                    # RX1 & RX2 dibuka tetapi kosong
                    node.e_rx_mj += self.e_rx_kosong_mj
                    yield env.timeout(self.jeda_rx_ms)
                    break
                ack = ok and self.jadwalkan_ack(env.now + self.rx1_ms)
                if ack:
                    yield env.timeout(self.rx1_ms + self.airtime_ack)
                    node.e_rx_mj += self.v * self.i_rx * self.airtime_ack * 1e-3
                    break
                node.e_rx_mj += self.e_rx_kosong_mj
                yield env.timeout(self.jeda_rx_ms)
                if percobaan >= self.maks_percobaan:
                    break
                yield env.timeout(self.rng.uniform(*self.backoff))
            self.pesan.append({
                "node": node.id, "pkt": fcnt, "t_ms": round(t0, 3), "percobaan": percobaan,
                "diterima_lns": int((node.id, fcnt) in self.diterima_lns),
                "ack": int(ack), "latensi_ms": round(env.now - t0, 1) if ack else "",
            })
            if self.model_trafik == "eksponensial":
                yield env.timeout(self.rng.expovariate(1.0 / node.interval_ms))
            else:
                jitter = self.rng.gauss(0, self.jitter_ms) if self.jitter_ms > 0 else 0
                yield env.timeout(max(0.0, node.interval_ms + jitter))

    def jalankan(self, durasi_ms, progres=None, berhenti=None, langkah=20):
        """Kembalikan False kalau dihentikan di tengah jalan."""
        for n in self.nodes:
            self.env.process(self.proses_node(n))
        for i in range(1, langkah + 1):
            if berhenti is not None and berhenti():
                return False
            self.env.run(until=durasi_ms * i / langkah)
            if progres:
                progres(i / langkah)
        self.log.sort(key=lambda r: r["t_ms"])
        return True


# --------------------------------------------------------------------------
# Statistik
# --------------------------------------------------------------------------
def baris_sheet(log, cfg, t0):
    """Paket unik yang diterima LNS, dengan kolom & rumus seperti sheet 'P2M'."""
    ref_default = float(cfg["rssi_ref_default"])
    ref_node = {n["id"]: (n["rssi_ref"] if n.get("rssi_ref") not in (None, "") else ref_default)
                for n in cfg["nodes"]}
    st, out = {}, []
    for r in log:
        if r["status"] != "OK" or r["duplikat"]:
            continue
        s = st.get(r["node"])
        if s is None:
            s = st[r["node"]] = {"expected": r["pkt"] + 1, "rx": 1, "drop": 0, "etot": r["Epkt"]}
        elif r["pkt"] >= s["expected"]:
            s["drop"] += r["pkt"] - s["expected"]
            s["expected"] = r["pkt"] + 1
            s["rx"] += 1
            s["etot"] += r["Epkt"]
        else:
            continue
        total = s["rx"] + s["drop"]
        waktu = t0 + dt.timedelta(milliseconds=r["t_ms"])
        out.append({
            "Timestamp": waktu.strftime("%Y-%m-%d %H:%M:%S"),
            "node": r["node"], "pkt": r["pkt"], "sf": r["sf"], "bw": r["bw"],
            "cr": r["cr"], "rssi": r["rssi"], "snr": r["snr"],
            "pathLoss": round(max(ref_node[r["node"]] - r["rssi"], 0.0), 2),
            "dropRate": round(s["drop"] / total * 100, 2) if total else 0,
            "rxCount": s["rx"], "dropCount": s["drop"],
            "airtime": r["airtime"], "Epkt": r["Epkt"], "Etot": round(s["etot"], 3),
            "jarak_m": r["jarak_m"], "pathLoss_abs": r["pathLoss_abs"],
        })
    return out


def ringkas(sim, run):
    hasil = []
    for node in sim.nodes:
        tx = [r for r in sim.log if r["node"] == node.id]
        ps = [m for m in sim.pesan if m["node"] == node.id]
        ok = [r for r in tx if r["status"] == "OK"]
        n_pesan = len(ps)
        unik = sum(m["diterima_lns"] for m in ps)
        lat = [m["latensi_ms"] for m in ps if m["latensi_ms"] != ""]
        e_tot = node.e_tx_mj + node.e_rx_mj
        hasil.append({
            "run": run, "sf": sim.sf, "mode": "confirmed" if sim.confirmed else "unconfirmed",
            "n_node_aktif": len(sim.nodes), "node": node.id, "jarak_m": node.jarak,
            "pesan": n_pesan, "transmisi": len(tx), "diterima": unik,
            "tabrakan": sum(r["status"] == "TABRAKAN" for r in tx),
            "di_bawah_sensitivitas": sum(r["status"] == "DI_BAWAH_SENSITIVITAS" for r in tx),
            "hilang_di_link": sum(r["status"] == "HILANG_DI_LINK" for r in tx),
            "gateway_penuh": sum(r["status"] == "GATEWAY_PENUH" for r in tx),
            "hilang_saat_ack": sum(r["status"] == "HILANG_SAAT_GW_KIRIM_ACK" for r in tx),
            "pdr_persen": round(unik / n_pesan * 100, 3) if n_pesan else 0,
            "dropRate_persen": round((n_pesan - unik) / n_pesan * 100, 3) if n_pesan else 0,
            "rasio_ack_persen": round(sum(m["ack"] for m in ps) / n_pesan * 100, 3) if (n_pesan and sim.confirmed) else "",
            "retransmisi_per_pesan": round(sum(r["percobaan"] > 1 for r in tx) / n_pesan, 4) if n_pesan else 0,
            "latensi_ms_mean": round(float(statistics.fmean(lat)), 1) if lat else "",
            "rssi_mean": round(float(statistics.fmean([r["rssi"] for r in ok])), 2) if ok else "",
            "rssi_std": round(float(statistics.pstdev([r["rssi"] for r in ok])), 2) if ok else "",
            "snr_mean": round(float(statistics.fmean([r["snr"] for r in ok])), 2) if ok else "",
            "pathLoss_abs_mean": round(float(statistics.fmean([r["pathLoss_abs"] for r in ok])), 2) if ok else "",
            "airtime_ms": round(sim.airtime, 2), "Epkt_mJ": round(sim.e_pkt_mj, 3),
            "Etot_node_mJ": round(e_tot, 3),
            "E_per_paket_berhasil_mJ": round(e_tot / unik, 3) if unik else "",
        })
    return hasil


AGG_KOLOM = ("pesan", "transmisi", "diterima", "tabrakan", "di_bawah_sensitivitas",
             "hilang_di_link", "gateway_penuh",
             "hilang_saat_ack", "pdr_persen", "dropRate_persen", "rasio_ack_persen",
             "retransmisi_per_pesan", "latensi_ms_mean", "rssi_mean", "snr_mean",
             "pathLoss_abs_mean", "Etot_node_mJ", "E_per_paket_berhasil_mJ")


def agregasi(ring, kunci=("mode", "n_node_aktif", "sf", "node")):
    grup = {}
    for r in ring:
        grup.setdefault(tuple(r[k] for k in kunci), []).append(r)
    out = []
    for key, rs in grup.items():
        row = dict(zip(kunci, key))
        row["jarak_m"] = rs[0]["jarak_m"]
        row["jumlah_run"] = len(rs)
        for k in AGG_KOLOM:
            v = [r[k] for r in rs if r[k] != ""]
            row[k + "_mean"] = round(float(statistics.fmean(v)), 3) if v else ""
            row[k + "_std"] = round(float(statistics.pstdev(v)), 3) if v else ""
        row["airtime_ms"] = rs[0]["airtime_ms"]
        row["Epkt_mJ"] = rs[0]["Epkt_mJ"]
        out.append(row)
    return out


def tulis_csv(path, rows):
    if not rows:
        return
    susunan = dict.fromkeys(map(tuple, rows))          # susunan kolom yang muncul, biasanya hanya satu
    kolom = list(dict.fromkeys(k for s in susunan for k in s))
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(kolom)
        w.writerows((r.values() for r in rows) if len(susunan) == 1 else ([r.get(k, "") for k in kolom] for r in rows))


def durasi_ms_dari_cfg(cfg):
    s = cfg["simulasi"]
    if s.get("jam_selesai"):
        a = dt.datetime.strptime(s["waktu_mulai"], "%Y-%m-%d %H:%M:%S")
        h, m = [int(x) for x in s["jam_selesai"].split(":")]
        b = a.replace(hour=h, minute=m, second=0)
        if b <= a:
            b += dt.timedelta(days=1)
        return (b - a).total_seconds() * 1000.0
    return float(s["durasi_s"]) * 1000.0


def _satu_run(cfg, sf, run, penuh=True, progres=None, berhenti=None):
    """Satu SF, satu run. penuh=False hanya mengembalikan ringkasan (untuk sweep)."""
    s = cfg["simulasi"]
    sim = SimulasiP2M(cfg, sf, seed=int(s["seed_awal"]) + run * 1000 + sf)
    if not sim.jalankan(durasi_ms_dari_cfg(cfg), progres, berhenti):
        return None
    h = {"per_run": ringkas(sim, run)}
    if penuh:
        for r in sim.log:
            r["run"] = run
        for m in sim.pesan:
            m["run"] = run
            m["sf"] = sf
        sheet = baris_sheet(sim.log, cfg, dt.datetime.strptime(s["waktu_mulai"], "%Y-%m-%d %H:%M:%S"))
        for r in sheet:
            r["run"] = run
        h.update(transmisi=sim.log, pesan=sim.pesan, sheet=sheet, info={
            "sf": sf, "airtime_ms": sim.airtime, "airtime_ack_ms": sim.airtime_ack,
            "Epkt_mJ": sim.e_pkt_mj, "sensitivitas_dBm": sim.sensi,
            "noise_floor_dBm": sim.noise_floor, "pl_d0_dB": sim.path_loss_mean(sim.d0), "kanal_mhz": sim.kanal})
    return h


_maju = None      # hanya terisi di proses pekerja


def _awal_pekerja(arr):
    global _maju
    _maju = arr


def _pekerja(a):
    i, cfg, sf, run, penuh = a

    def progres(f):
        _maju[i] = f
    return i, _satu_run(cfg, sf, run, penuh, progres)


def _semua_run(tugas, bobot, progres, berhenti, proses):
    """Kerjakan daftar (cfg, sf, run, penuh). Tiap run punya seed sendiri dan hasil disusun menurut
    urutan tugas, jadi jumlah proses tidak mengubah angka. None kalau dihentikan."""
    n, total = len(tugas), sum(bobot)
    if proses <= 1 or n < 2:
        hasil = []
        for i, (cfg, sf, run, penuh) in enumerate(tugas):
            dasar = sum(bobot[:i])
            pr = (lambda f, d=dasar, b=bobot[i], sf=sf, run=run: progres((d + f * b) / total, sf, run + 1)) if progres else None
            h = _satu_run(cfg, sf, run, penuh, pr, berhenti)
            if h is None:
                return None
            hasil.append(h)
        return hasil
    ctx = mp.get_context("spawn")
    maju, hasil, sisa = ctx.Array("d", n, lock=False), [None] * n, n
    with ctx.Pool(min(proses, n), _awal_pekerja, (maju,)) as pool:      # keluar dari with = pekerja dimatikan
        antre = pool.imap_unordered(_pekerja, [(i, *t) for i, t in enumerate(tugas)])
        while sisa:
            if berhenti is not None and berhenti():
                return None
            try:
                i, h = antre.next(timeout=0.1)
                hasil[i] = h
                sisa -= 1
            except mp.TimeoutError:
                pass
            if progres:
                k = next((j for j in range(n) if hasil[j] is None), n - 1)
                progres(sum(b * f for b, f in zip(bobot, maju)) / total, tugas[k][1], tugas[k][2] + 1)
    return hasil


def jalankan(cfg, out=None, progres=None, berhenti=None, proses=1):
    """Jalankan semua SF x run. None kalau dihentikan. CSV ditulis bila out diberikan.

    progres(pecahan_0_sampai_1, sf, run)
    """
    sf_list, n_run = cfg["simulasi"]["sf_list"], int(cfg["simulasi"]["jumlah_run"])
    tugas = [(cfg, sf, run, True) for sf in sf_list for run in range(n_run)]
    hs = _semua_run(tugas, [1] * len(tugas), progres, berhenti, proses)
    if hs is None:
        return None
    gabung = {k: [r for h in hs for r in h[k]] for k in ("transmisi", "sheet", "per_run", "pesan")}
    agregat = agregasi(gabung["per_run"])
    if out:
        os.makedirs(out, exist_ok=True)
        tulis_csv(os.path.join(out, "transmisi_sim.csv"), gabung["transmisi"])
        tulis_csv(os.path.join(out, "pesan_sim.csv"), gabung["pesan"])
        tulis_csv(os.path.join(out, "sheet_sim.csv"), gabung["sheet"])
        tulis_csv(os.path.join(out, "ringkasan_per_run.csv"), gabung["per_run"])
        tulis_csv(os.path.join(out, "ringkasan.csv"), agregat)
        tulis_config(os.path.join(out, "config_dipakai.json"), cfg)
    return {**gabung, "ringkasan": agregat, "info": [h["info"] for h in hs[n_run - 1::n_run]],
            "durasi_ms": durasi_ms_dari_cfg(cfg)}


def sweep(cfg, out=None, progres=None, berhenti=None, proses=1):
    """Mode uplink (2) x jumlah node aktif (1..n) x SF. None kalau dihentikan."""
    tugas, bobot = [], []
    for mode in ("unconfirmed", "confirmed"):
        for n in range(1, len(cfg["nodes"]) + 1):
            c = copy.deepcopy(cfg)
            c.setdefault("lorawan", {})["mode"] = mode
            for j, node in enumerate(c["nodes"]):
                node["aktif"] = j < n
            for sf in cfg["simulasi"]["sf_list"]:
                for run in range(int(cfg["simulasi"]["jumlah_run"])):
                    tugas.append((c, sf, run, False))
                    bobot.append(n)      # waktu hitung kira-kira sebanding jumlah node
    hs = _semua_run(tugas, bobot, progres, berhenti, proses)
    if hs is None:
        return None
    semua = [r for h in hs for r in h["per_run"]]
    per_skenario = agregasi(semua, kunci=("mode", "n_node_aktif", "sf"))
    if out:
        os.makedirs(out, exist_ok=True)
        tulis_csv(os.path.join(out, "sweep_per_run.csv"), semua)
        tulis_csv(os.path.join(out, "sweep.csv"), per_skenario)
        tulis_config(os.path.join(out, "config_dipakai.json"), cfg)
    return per_skenario


def tulis_config(path, cfg):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)
