"""Titik masuk aplikasi desktop."""

import multiprocessing
import os
import sys

multiprocessing.freeze_support()   # proses pekerja di .exe berhenti di sini, sebelum membuka jendela

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import webview  # noqa: E402

from app.api import Api  # noqa: E402
from app.paths import APP, UI  # noqa: E402


def sistem_gelap():
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize") as k:
            return winreg.QueryValueEx(k, "AppsUseLightTheme")[0] == 0
    except (ImportError, OSError):
        return False


def main():
    api = Api()
    tema = api._tema()
    gelap = tema == "gelap" or (tema == "sistem" and sistem_gelap())      # warna jendela sebelum halamannya siap
    api._window = webview.create_window(APP, UI, js_api=api, width=1360, height=860, min_size=(1000, 640),
                                        background_color="#10171f" if gelap else "#f2f6fa", text_select=True)
    webview.start()


if __name__ == "__main__":
    main()
