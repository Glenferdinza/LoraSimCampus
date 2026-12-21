"""Situs statis dari tools/build_web.mjs, dibuka di Edge. Mesinnya sama dengan versi HP (lihat test_mesin_hp.py).

GAMBAR=1 memperbarui tangkapan layar di web/gambar (butuh Pillow).
"""
import csv
import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_mobile  # noqa: E402

sync = pytest.importorskip("playwright.sync_api")
if not shutil.which("node"):
    pytest.skip("butuh Node.js", allow_module_level=True)


@pytest.fixture(scope="module")
def situs(tmp_path_factory):
    out = str(tmp_path_factory.mktemp("web") / "web")
    subprocess.run(["node", os.path.join(ROOT, "tools", "build_web.mjs"), out], check=True, cwd=ROOT)

    class Diam(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Diam, directory=out))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield "http://127.0.0.1:%d/" % srv.server_port, out
    srv.shutdown()


@pytest.fixture(scope="module")
def browser():
    with sync.sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        yield b
        b.close()


@pytest.fixture
def buka(browser, situs):
    ctx, galat = [], []

    def f(jalur="", lebar=1280, tinggi=800, skala=1):
        hp = lebar < 700
        c = browser.new_context(viewport={"width": lebar, "height": tinggi}, device_scale_factor=skala, is_mobile=hp, has_touch=hp, accept_downloads=True, reduced_motion="reduce")
        ctx.append(c)
        pg = c.new_page()
        pg.set_default_timeout(20000)
        pg.on("pageerror", lambda e: galat.append(str(e)))
        pg.on("console", lambda m: galat.append(m.text) if m.type == "error" else None)
        pg.on("response", lambda r: galat.append("%d %s" % (r.status, r.url)) if r.status >= 400 else None)
        pg.goto(situs[0] + jalur)
        return pg
    yield f
    for c in ctx:
        c.close()
    assert not galat


@pytest.mark.parametrize("lebar", [320, 390, 768, 1024, 1440])
@pytest.mark.parametrize("jalur", ["", "en/"])
def test_halaman_utama(buka, lebar, jalur):
    pg = buka(jalur, lebar)
    assert pg.evaluate("document.documentElement.scrollWidth") <= lebar
    assert pg.evaluate("[...document.images].every(i => i.naturalWidth > 0)")
    # teks tombol dan menu tidak terpotong
    assert pg.evaluate("[...document.querySelectorAll('.btn, .kop a')].filter(e => e.offsetWidth && e.scrollWidth > e.clientWidth + 1).length") == 0
    teks = pg.inner_text("body")
    assert "undefined" not in teks and "NaN" not in teks


def test_tautan(buka, situs):
    pg = buka()
    href = pg.eval_on_selector_all("a", "a => a.map(x => x.href)")
    for u in href:
        if u.startswith(situs[0]) and "#" not in u:
            assert pg.request.get(u).ok, u
        elif "#" in u:
            assert pg.query_selector("#" + u.split("#")[1]), u
    r = json.load(open(os.path.join(ROOT, "web", "rilis.json"), encoding="utf-8"))
    for f in ("exe", "apk"):
        assert any(u.endswith("/v%s/%s" % (r["versi"], r[f]["nama"])) for u in href)
        assert r[f]["sha256"] in pg.content()
    pg.click(".bahasa")
    pg.wait_for_url("**/en/")
    pg.click(".bahasa")
    pg.wait_for_url(situs[0])


def test_aset_sama_dengan_apk(situs, tmp_path):
    www = build_mobile.main(str(tmp_path / "www"))
    for f in os.listdir(www):
        if f not in ("index.html", "panduan"):
            assert open(os.path.join(www, f), "rb").read() == open(os.path.join(situs[1], "simulator", "hp", f), "rb").read() or f == "data.js", f
    data = [json.loads(re.fullmatch(r"const DATA = (.*);\s*", open(p, encoding="utf-8").read(), re.S)[1]) for p in
            (os.path.join(www, "data.js"), os.path.join(situs[1], "simulator", "data.js"), os.path.join(situs[1], "simulator", "hp", "data.js"))]
    assert data[0] == data[1] == data[2]


def test_desktop(buka, tmp_path):
    pg = buka("simulator/?lang=en")
    pg.wait_for_selector("#rekom svg")
    assert pg.get_attribute("html", "lang") == "en"
    pg.fill("#j-0", "3")
    pg.click(".jalan .btn.utama")
    pg.wait_for_selector(".grafik svg", timeout=60000)
    with pg.expect_download(timeout=60000) as d:
        pg.click("text=Download CSV data")
    p = tmp_path / "a.zip"
    d.value.save_as(p)
    z = zipfile.ZipFile(p)
    assert z.testzip() is None and "transmisi_sim.csv" in z.namelist()
    assert len(list(csv.DictReader(io.StringIO(z.read("ringkasan.csv").decode("utf-8-sig"))))) == 8
    # laporan: dialog cetak browser dipanggil dengan isi laporan
    pg.evaluate("""() => { window.cetak_ = 0; new MutationObserver(m => m.forEach(x => x.addedNodes.forEach(f => {
        if (f.id === 'cetak') f.addEventListener('load', () => { f.contentWindow.print = () => { window.cetak_++; }; }); }))).observe(document.body, { childList: true }); }""")
    pg.click("#b-laporan")
    pg.wait_for_function("window.cetak_ === 1")
    assert "LoRa Campus Simulator report" in pg.frame_locator("#cetak").locator("h1").inner_text()
    pg.click("#b-panduan")
    assert "browser version" in pg.inner_text("#panduan")
    with pg.expect_download() as d:
        pg.click("#panduan .btn.utama")
    assert d.value.suggested_filename == "LoRa Campus Simulator Handbook.pdf"
    # skenario tidak hilang saat halaman dimuat ulang
    pg.reload()
    pg.wait_for_selector("#rekom svg")
    assert pg.input_value("#j-0") == "3"


def test_hp(buka, situs):
    pg = buka("simulator/?lang=id", 360, 720)
    pg.wait_for_url("**/simulator/hp/")
    pg.wait_for_selector("#rekom li")
    assert pg.get_attribute("html", "lang") == "id"
    assert pg.evaluate("document.documentElement.scrollWidth") <= 360
    pg.tap("#jalan .btn")
    pg.wait_for_selector("#a-pdr", timeout=60000)
    assert pg.inner_text("#a-pdr") == "98,75%"
    with pg.expect_download(timeout=60000):
        pg.tap("#b-data")
    pg.tap("#nav button:last-child")
    pg.tap("text=Metode")
    assert pg.is_visible("#b-kembali") and pg.is_visible("#judul") and not pg.is_visible(".ke-situs")
    pg.tap("#b-kembali")
    pg.tap(".ke-situs")
    pg.wait_for_url(situs[0])


@pytest.mark.skipif(not os.environ.get("GAMBAR"), reason="hanya untuk memperbarui gambar situs")
@pytest.mark.parametrize("b", ["id", "en"])
def test_gambar(buka, b):
    from PIL import Image
    tujuan = os.path.join(ROOT, "web", "gambar")
    pg = buka("simulator/?lang=" + b, 1280, 800, 1.5)
    pg.wait_for_selector("#rekom svg")
    pg.click(".jalan .btn.utama")
    pg.wait_for_selector(".grafik svg", timeout=60000)
    pg.mouse.move(5, 795)
    hp = buka("simulator/?lang=" + b, 360, 720, 2)
    hp.wait_for_selector("#rekom li")
    for nama, h in (("desktop", pg), ("hp", hp)):
        Image.open(io.BytesIO(h.screenshot())).save(os.path.join(tujuan, "%s_%s.webp" % (nama, b)), quality=86, method=6)
