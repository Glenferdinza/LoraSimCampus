"""Jalankan tampilan di browser biasa untuk pengembangan dan tes (dialog file diganti env var).

python tools/dev_server.py [port]
"""
import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from app.api import Api  # noqa: E402
from app.paths import UI  # noqa: E402

api = Api()
api._dialog = lambda simpan, nama="", jenis=(): os.environ.get(
    ("DEV_SAVE_PDF" if "PDF" in jenis[0] else "DEV_SAVE") if simpan else "DEV_OPEN_CSV" if "CSV" in jenis[0] else "DEV_OPEN_JSON")


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a):
        super().__init__(*a, directory=os.path.dirname(UI))

    def do_POST(self):
        nama = self.path.rsplit("/", 1)[-1]
        args = json.loads(self.rfile.read(int(self.headers["Content-Length"])) or "[]")
        if nama.startswith("_") or not callable(getattr(api, nama, None)):
            return self.send_error(404)
        b = json.dumps(getattr(api, nama)(*args)).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8765), H).serve_forever()
