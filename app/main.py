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


def main():
    api = Api()
    api._window = webview.create_window(APP, UI, js_api=api, width=1360, height=860, min_size=(1000, 640),
                                        background_color="#f2f6fa", text_select=True)
    webview.start()


if __name__ == "__main__":
    main()
