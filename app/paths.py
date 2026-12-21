"""Lokasi file. Hasil simulasi disimpan di Documents, bukan di folder instalasi."""

import ctypes
import datetime as dt
import os
import sys
import uuid

APP = "LoRa Campus Simulator"
VERSI = "1.0.1"
DIR = os.path.dirname(os.path.abspath(__file__))
UI = os.path.join(DIR, "ui", "index.html")
DEFAULT_CONFIG = os.path.join(DIR, "data", "default_config.json")
PANDUAN = {b: os.path.join(DIR, "data", "panduan_%s.pdf" % b) for b in ("id", "en")}   # dari docs/, lihat tools/build_handbook.py
KAMPUS_CONFIG = os.path.join(DIR, "data", "campus_config.json")


def documents():
    """Folder Documents yang sebenarnya (bisa dialihkan ke OneDrive)."""
    if sys.platform == "win32":
        guid = (ctypes.c_byte * 16).from_buffer_copy(
            uuid.UUID("{FDD39AD0-238F-46AF-ADB4-6C85480369C7}").bytes_le)
        p = ctypes.c_wchar_p()
        if ctypes.windll.shell32.SHGetKnownFolderPath(ctypes.byref(guid), 0, None, ctypes.byref(p)) == 0:
            s = p.value
            ctypes.windll.ole32.CoTaskMemFree(p)
            return s
    return os.path.join(os.path.expanduser("~"), "Documents")


def folder_kerja():
    return os.environ.get("LORACAMPUS_HOME") or os.path.join(documents(), APP)


def file_setelan():
    dasar = os.environ.get("LORACAMPUS_HOME") or os.path.join(
        os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"), APP)
    return os.path.join(dasar, "setelan.json")


def folder_hasil_baru(jenis):
    """Satu folder per simulasi supaya hasil lama tidak tertimpa."""
    dasar = os.path.join(folder_kerja(), dt.datetime.now().strftime("%Y-%m-%d_%H%M%S_") + jenis)
    p, i = dasar, 2
    while os.path.exists(p):
        p, i = "%s_%d" % (dasar, i), i + 1
    os.makedirs(p)
    return p
