"""Jembatan antara tampilan (ui/) dan mesin simulasi. Semua metode publik dipanggil dari JavaScript."""

import base64
import pathlib
import functools
import json
import math
import os
import re
import shutil
import statistics as st
import subprocess
import sys
import tempfile
import threading
import traceback

from . import campus, compare, engine, propagasi, rekomendasi, scenario
from .paths import APP, PANDUAN, VERSI, file_setelan, folder_hasil_baru, folder_kerja
from .scenario import Salah


def aman(fn):
    """Kesalahan yang dikenal dikirim sebagai kode. Yang lain dikirim apa adanya supaya bisa dilaporkan."""
    @functools.wraps(fn)
    def bungkus(self, *a):
        try:
            return {"ok": True, "data": fn(self, *a)}
        except Salah as e:
            return {"ok": False, "kode": e.kode, "param": e.param}
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            return {"ok": False, "kode": "tak_terduga", "param": {"pesan": "%s: %s" % (type(e).__name__, e)}}
    return bungkus


def _kuantil(v):
    v = sorted(v)

    def q(p):
        i = p * (len(v) - 1)
        a = math.floor(i)
        return v[a] + (v[min(a + 1, len(v) - 1)] - v[a]) * (i - a)
    return [round(q(p), 2) for p in (0.05, 0.25, 0.5, 0.75, 0.95)]


def data_grafik(h, cfg):
    """Ringkas hasil mentah (bisa ratusan ribu baris) menjadi titik yang digambar."""
    nodes = [n for n in cfg["nodes"] if n["aktif"]]
    lebar = max(h["durasi_ms"] / 96, 1)
    ember, energi, snr = {}, {}, {}
    for r in h["transmisi"]:
        k = (r["sf"], r["node"])
        if r["run"] == 0:
            energi.setdefault(k, {})[int(r["t_ms"] // lebar)] = r["Etot_node"] / 1000
        if r["status"] == "OK":
            snr.setdefault(k, []).append(r["snr"])
            if r["run"] == 0:
                ember.setdefault(k, {}).setdefault(int(r["t_ms"] // lebar), []).append(r["rssi"])

    def seri(d, f):
        return [{"sf": sf, "node": n["id"], "titik": [[round((i + 0.5) * lebar / 1000, 1), round(f(v), 3)]
                                                      for i, v in sorted(d.get((sf, n["id"]), {}).items())]}
                for sf in cfg["simulasi"]["sf_list"] for n in nodes]

    out = {"rssi_waktu": seri(ember, st.fmean), "energi_waktu": seri(energi, float),
           "snr": [{"sf": sf, "node": n["id"], "q": _kuantil(snr[(sf, n["id"])])}
                   for sf in cfg["simulasi"]["sf_list"] for n in nodes if snr.get((sf, n["id"]))]}
    if cfg["model"] == "teori":
        p, r = cfg["propagasi"], cfg["radio"]
        gain = r["gain_antena_tx_dbi"] + r["gain_antena_rx_dbi"] - r["rugi_kabel_db"]
        jd = [n["jarak_m"] for n in nodes]
        a, b = min(p["d0_m"], min(jd)), max(jd) * 2.5
        d = [a + (b - a) * i / 120 for i in range(121)]
        pl = engine.SimulasiP2M({**cfg, "nodes": []}, 7, 0).path_loss_mean
        out["rssi_jarak"] = {"sigma": p["sigma_shadowing_db"], "kurva": [
            [round(x, 2), round(r["tx_power_dbm"] + gain - pl(x), 2)]
            for x in d]}
    else:
        lo, hi = campus.rentang()
        d = [lo * (hi / lo) ** (i / 60) for i in range(61)]
        out["pdr_jarak"] = [{"sf": sf,
                             "kurva": [[round(x, 1), round(100 * campus.pdr_harapan(x, sf), 1)] for x in d],
                             "ukur": [[r["jarak_m"], round(100 * r["pdr"], 1)] for r in campus.links_sf(sf)]}
                            for sf in cfg["simulasi"]["sf_list"]]
    return out


def _ke_pdf(html):
    edge = next((p for p in (os.path.join(os.environ.get(v, ""), r"Microsoft\Edge\Application\msedge.exe")
                             for v in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")) if os.path.isfile(p)), None)
    if not edge:
        return None
    pdf = html[:-5] + ".pdf"
    try:
        if os.path.exists(pdf):
            os.remove(pdf)
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            subprocess.run([edge, "--headless", "--disable-gpu", "--no-first-run", "--no-pdf-header-footer",
                            "--user-data-dir=" + tmp, "--print-to-pdf=" + pdf, pathlib.Path(html).as_uri()],
                           timeout=60, capture_output=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, subprocess.SubprocessError):
        return None
    return pdf if os.path.isfile(pdf) and os.path.getsize(pdf) > 1000 else None


class Api:
    # Atribut berawalan garis bawah tidak diekspos pywebview ke JavaScript.
    def __init__(self):
        self._window = None
        self._thread = None
        self._stop = threading.Event()
        self._kunci = threading.Lock()
        self._status = {"fase": "siap"}
        self._hasil = None        # hasil simulasi terakhir, untuk perbandingan
        self._folder = None
        self._berkas = None       # PDF terakhir yang disimpan, untuk tombol Buka

    @aman
    def mulai_app(self):
        d = campus.data()
        lo, hi = campus.rentang()
        return {"app": APP, "versi": VERSI, "bahasa": self._bahasa(), "tema": self._tema(), "config": scenario.bawaan(), "config_kampus": scenario.bawaan_kampus(),
                "kanal": list(engine.RENCANA_KANAL), "medan": propagasi.MEDAN, "maks_node": scenario.MAKS_NODE, "folder": folder_kerja(),
                "kampus": {"lo": lo, "hi": hi, "tx": d["setelan"]["tx_dbm"], "mae": d["mae_pdr_lolo"],
                           "mae_teori": d["mae_pdr_teori"], "jarak": len({r["jarak_m"] for r in d["links"]}),
                           "baris": len(d["links"]), "paket": sum(r["paket"] for r in d["links"])}}

    @staticmethod
    def _setelan():
        try:
            with open(file_setelan(), encoding="utf-8") as f:
                d = json.load(f)
            return d if isinstance(d, dict) else {}
        except (OSError, ValueError):
            return {}

    def _ubah_setelan(self, **isi):
        os.makedirs(os.path.dirname(file_setelan()), exist_ok=True)
        d = {**self._setelan(), **isi}
        with open(file_setelan(), "w", encoding="utf-8") as f:
            json.dump(d, f)
        return True

    def _bahasa(self):
        return "en" if self._setelan().get("bahasa") == "en" else "id"

    def _tema(self):
        v = self._setelan().get("tema")
        return v if v in ("terang", "gelap") else "sistem"

    @aman
    def simpan_bahasa(self, b):
        return self._ubah_setelan(bahasa="en" if b == "en" else "id")

    @aman
    def simpan_tema(self, v):
        return self._ubah_setelan(tema=v if v in ("terang", "gelap") else "sistem")

    # ---- simulasi
    @aman
    def jalankan(self, cfg, sweep=False):
        c = scenario.periksa(cfg)
        beban = scenario.periksa_beban(c, sweep)
        # Simulasi kecil lebih cepat tanpa menyalakan proses tambahan
        proses = min(6, max(1, (os.cpu_count() or 1) // 2)) if beban > 25000 else 1
        with self._kunci:
            if self._thread and self._thread.is_alive():
                raise Salah("masih_berjalan")
            self._stop.clear()
            self._status = {"fase": "jalan", "p": 0}
            self._thread = threading.Thread(target=self._kerja, args=(c, bool(sweep), proses), daemon=True)
            self._thread.start()
        return True

    def _kerja(self, c, sweep, proses):
        def progres(p, sf, run):
            self._status = {"fase": "jalan", "p": min(p, 1), "sf": sf, "run": run}

        try:
            fn = engine.sweep if sweep else engine.jalankan
            h = fn(c, progres=progres, berhenti=self._stop.is_set, proses=proses)
            if h is None:
                self._status = {"fase": "berhenti"}
                return
            self._status = {"fase": "jalan", "p": 1, "simpan": True}
            folder = folder_hasil_baru("sweep" if sweep else "simulasi")
            if sweep:
                engine.tulis_csv(os.path.join(folder, "sweep.csv"), h)
                data = {"jenis": "sweep", "ringkasan": h}
            else:
                for nama, k in (("transmisi_sim", "transmisi"), ("pesan_sim", "pesan"), ("sheet_sim", "sheet"),
                                ("ringkasan_per_run", "per_run"), ("ringkasan", "ringkasan")):
                    engine.tulis_csv(os.path.join(folder, nama + ".csv"), h[k])
                data = {"jenis": "simulasi", "ringkasan": h["ringkasan"], "info": h["info"],
                        "grafik": data_grafik(h, c)}
                self._hasil = {"sheet": h["sheet"], "per_run": h["per_run"]}
            engine.tulis_config(os.path.join(folder, "config_dipakai.json"), c)
            self._folder = folder
            data.update(config=c, folder=folder)
            self._status = {"fase": "selesai", "hasil": data}
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            self._status = {"fase": "gagal", "kode": "tak_terduga",
                            "param": {"pesan": "%s: %s" % (type(e).__name__, e)}}

    @aman
    def status(self):
        s = self._status
        if s["fase"] in ("selesai", "berhenti", "gagal"):
            self._status = {"fase": "siap"}
        return s

    @aman
    def hentikan(self):
        self._stop.set()
        return True

    @aman
    def rekomendasi(self, cfg, target):
        d = {"target": target}
        scenario._angka(d, "target", "target", 1, 100)
        return rekomendasi.hitung(scenario.periksa(cfg), d["target"])

    # ---- file
    @aman
    def buat_laporan(self, html):
        """Tulis laporan ke folder hasil. PDF lewat Edge, atau tetap HTML kalau Edge tidak ada."""
        folder = self._folder or folder_kerja()
        os.makedirs(folder, exist_ok=True)
        p = os.path.join(folder, "laporan.html")
        with open(p, "w", encoding="utf-8") as f:
            f.write(html)
        self._berkas = _ke_pdf(p) or p
        return self._berkas

    @aman
    def simpan_panduan(self, bahasa):
        b = "en" if bahasa == "en" else "id"
        nama = "LoRa Campus Simulator Handbook.pdf" if b == "en" else "Buku Panduan LoRa Campus Simulator.pdf"
        p = self._dialog(True, nama, ("PDF (*.pdf)",))
        if not p:
            return None
        try:
            shutil.copyfile(PANDUAN[b], p)
        except PermissionError:
            raise Salah("file_terkunci") from None
        self._berkas = p
        return p

    @aman
    def buka_berkas(self):
        if self._berkas and sys.platform == "win32":
            os.startfile(self._berkas)
        return True

    def _dialog(self, simpan, nama="", jenis=()):
        import webview
        mode = webview.FileDialog.SAVE if simpan else webview.FileDialog.OPEN
        r = self._window.create_file_dialog(mode, save_filename=nama, file_types=jenis)
        if not r:
            return None
        return r if isinstance(r, str) else r[0]

    @aman
    def simpan_skenario(self, cfg):
        c = scenario.periksa(cfg)
        p = self._dialog(True, "skenario.json", ("JSON (*.json)",))
        if p:
            engine.tulis_config(p, c)
        return p

    @aman
    def buka_skenario(self):
        p = self._dialog(False, jenis=("JSON (*.json)",))
        if not p:
            return None
        try:
            with open(p, encoding="utf-8-sig") as f:
                isi = json.load(f)
        except (ValueError, OSError):
            raise Salah("bukan_skenario") from None
        return {"config": scenario.periksa(isi), "nama": os.path.basename(p)}

    @aman
    def bandingkan(self):
        if not self._hasil:
            raise Salah("belum_ada_hasil")
        p = self._dialog(False, jenis=("CSV (*.csv)",))
        if not p:
            return None
        rows, lewat = compare.baca_csv(p)
        h = compare.banding(self._hasil, rows)
        folder = folder_hasil_baru("banding")
        datar = []
        for b in h["baris"]:
            x = {"node": b["node"], "sf": b["sf"]}
            for m in compare.METRIK:
                x[m + "_sim"], x[m + "_fisik"] = b["sim"][m], b["fisik"][m]
            datar.append(x)
        engine.tulis_csv(os.path.join(folder, "perbandingan.csv"), datar)
        engine.tulis_csv(os.path.join(folder, "galat.csv"), h["galat"])
        self._folder = folder
        h.update(folder=folder, file=os.path.basename(p), dilewati=lewat, n=len(rows))
        return h

    @aman
    def kalibrasi(self, cfg):
        c = scenario.periksa(cfg)
        p = self._dialog(False, jenis=("CSV (*.csv)",))
        return compare.kalibrasi(compare.baca_csv(p)[0], c) if p else None

    @aman
    def simpan_png(self, nama, data_url):
        """Simpan grafik ke subfolder grafik di hasil terakhir."""
        nama = re.sub(r"[^a-z0-9_-]", "", str(nama).lower())[:60] or "grafik"
        isi = base64.b64decode(data_url.split(",", 1)[1], validate=True)
        folder = os.path.join(self._folder or folder_kerja(), "grafik")
        os.makedirs(folder, exist_ok=True)
        p = os.path.join(folder, nama + ".png")
        with open(p, "wb") as f:
            f.write(isi)
        return p

    @aman
    def buka_folder(self):
        p = self._folder or folder_kerja()
        os.makedirs(p, exist_ok=True)
        if sys.platform == "win32":
            os.startfile(p)
        else:
            subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", p])
        return p
