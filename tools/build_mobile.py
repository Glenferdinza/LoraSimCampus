"""Susun aset versi HP: tampilan bersama dari app/ui, tampilan HP dari android/www, dan data dari app/data.

python tools/build_mobile.py [folder tujuan]      bawaan: build/www
"""
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from app.paths import VERSI  # noqa: E402


def data_js():
    def baca(nama):
        with open(os.path.join(ROOT, "app", "data", nama), encoding="utf-8") as f:
            return json.load(f)
    isi = {"versi": VERSI, "bawaan": baca("default_config.json"), "kampus": baca("campus_config.json"),
           "links": baca("campus_links.json"), "medan": baca("medan.json")}
    return "const DATA = %s;\n" % json.dumps(isi, ensure_ascii=False, separators=(",", ":"))


def main(tujuan=os.path.join(ROOT, "build", "www")):
    shutil.rmtree(tujuan, ignore_errors=True)
    shutil.copytree(os.path.join(ROOT, "android", "www"), tujuan)
    for f in ("tema.js", "i18n.js", "charts.js", "inti.js"):
        shutil.copy(os.path.join(ROOT, "app", "ui", f), tujuan)
    with open(os.path.join(tujuan, "data.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(data_js())
    return tujuan


if __name__ == "__main__":
    print(main(*sys.argv[1:2]))
