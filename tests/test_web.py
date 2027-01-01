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

    def f(jalur="", lebar=1280, tinggi=800, skala=1, gerak="reduce"):
        hp = lebar < 700
        c = browser.new_context(viewport={"width": lebar, "height": tinggi}, device_scale_factor=skala, is_mobile=hp, has_touch=hp, accept_downloads=True, reduced_motion=gerak)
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
    pg.evaluate("Promise.all([...document.images].map(i => { i.loading = 'eager'; return i.decode(); }))")
    # teks tombol dan menu tidak terpotong
    assert pg.evaluate("[...document.querySelectorAll('.btn, .kop a')].filter(e => e.offsetWidth && e.scrollWidth > e.clientWidth + 1).length") == 0
    assert pg.evaluate("[...document.querySelectorAll('.rekom td, .rekom th')].every(e => e.scrollWidth <= e.clientWidth + 1)")
    assert pg.evaluate("(t => t.offsetWidth <= t.parentNode.clientWidth)(document.querySelector('.rekom table'))")
    assert pg.locator(".rekom tbody tr").count() == 4
    teks = pg.inner_text("body")
    assert "undefined" not in teks and "NaN" not in teks


def ke(pg, babak):
    """Gulir sampai babak cerita ke-n tampil penuh."""
    pg.evaluate("n => scrollTo(0, cerita.offsetTop + (cerita.offsetHeight - innerHeight) * (n + .2) / 4.45)", babak)
    pg.wait_for_timeout(250)


@pytest.mark.parametrize("gerak", ["reduce", "no-preference"])
@pytest.mark.parametrize("lebar,tinggi", [(1280, 800), (844, 390)])
def test_cerita_gulir(buka, gerak, lebar, tinggi):
    pg = buka("", lebar, tinggi, gerak=gerak)
    data = json.loads(pg.evaluate("document.getElementById('data').textContent"))
    assert pg.evaluate("[...document.querySelectorAll('.btn')].every(e => e.scrollWidth <= e.clientWidth)")
    for i in range(1, 5):
        ke(pg, i)
        b = data["babak"][i]
        assert pg.inner_text("#n-pdr") == "%.0f" % b["pdr"]
        assert pg.inner_text("#n-sf") == "SF%d" % b["sf"]
        # hanya satu babak terlihat, dan teksnya memuat angka yang sama dengan papan
        tampak = pg.evaluate("[...document.querySelectorAll('.babak')].filter(e => getComputedStyle(e).visibility === 'visible' && +getComputedStyle(e).opacity > .9).map(e => e.innerText)")
        assert len(tampak) == 1 and "%.0f%%" % b["pdr"] in tampak[0]
        assert pg.evaluate("document.querySelectorAll('#seratus .ada').length") == round(b["pdr"])
        # teks babak, papan angka, dan peta tidak bertumpuk
        assert pg.evaluate("""i => { const a = document.querySelectorAll('.babak')[i], p = papan.getBoundingClientRect();
            return [...a.children].filter(e => e.offsetHeight).every(e => { const r = e.getBoundingClientRect(); return r.bottom <= p.top + 2 && r.top >= document.querySelector('.kop').offsetHeight; }); }""", i)
        assert pg.evaluate("papan.getBoundingClientRect().bottom <= innerHeight")
        assert pg.evaluate("+adegan.dataset.r") >= 95
    cek_ukur(pg)


def cek_ukur(pg):
    if pg.evaluate("getComputedStyle(document.querySelector('.paku')).position") == "sticky":
        assert pg.evaluate("document.querySelector('.paku').scrollHeight <= innerHeight")
        pg.evaluate("scrollTo(0, ukur.offsetTop + ukur.offsetHeight - innerHeight - 40)")
        pg.wait_for_function("document.getElementById('sf-besar').textContent === 'SF12'")
    else:
        pg.click("#pilih-sf button:last-child")
        assert pg.text_content("#sf-besar") == "SF12"
    # semua yang masuk dengan animasi akhirnya terlihat
    for e in pg.query_selector_all(".tumbuh"):
        e.scroll_into_view_if_needed()
    pg.wait_for_function("[...document.querySelectorAll('.tumbuh')].every(e => e.classList.contains('tampil'))")


@pytest.mark.parametrize("gerak", ["reduce", "no-preference"])
@pytest.mark.parametrize("lebar,tinggi", [(390, 844), (360, 640), (320, 568)])
def test_cerita_hp(buka, gerak, lebar, tinggi):
    """Di HP peta menempel di bawah menu dan teks di bawahnya berganti di tempat, digeser tanpa memudar."""
    pg = buka("", lebar, tinggi, gerak=gerak)
    data = json.loads(pg.evaluate("document.getElementById('data').textContent"))
    assert not pg.is_visible("#papan")
    # peta langsung menyusul tombol, tanpa ruang kosong
    assert pg.evaluate("adegan.getBoundingClientRect().top - document.querySelector('.buka .tombol').getBoundingClientRect().bottom") <= 24
    for i in (1, 2, 3, 4, 3, 1):
        pg.evaluate("""n => { const b = document.querySelector('.buka').offsetHeight, t = document.querySelector('.babakan').offsetHeight;
            scrollTo(0, cerita.offsetTop + b - document.querySelector('.kop').offsetHeight + (cerita.offsetHeight - b - t - adegan.offsetHeight) * (n - 1 + .2) / 3.45); }""", i)
        pg.wait_for_timeout(500)
        b = data["babak"][i]
        assert pg.evaluate("Math.abs(adegan.getBoundingClientRect().top - document.querySelector('.kop').offsetHeight) < 2")
        assert pg.evaluate("+adegan.dataset.r") >= 95
        # menu tidak pernah tertutup
        assert pg.evaluate("[...document.querySelectorAll('.kop a')].filter(e => e.offsetWidth).every(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })")
        # peta dan teks menampilkan babak yang sama, hanya satu teks yang terlihat, utuh, dan tidak memudar
        assert pg.get_attribute("#adegan", "data-kini") == "SF%d %.0f%%" % (b["sf"], b["pdr"])
        tampak = pg.evaluate("""() => { const w = document.querySelector('.babakan').getBoundingClientRect(); return [...document.querySelectorAll('.babakan .babak')].filter(e => { const r = e.getBoundingClientRect(); return r.bottom > w.top + 1 && r.top < w.bottom - 1; })
            .map(e => [e.innerText, getComputedStyle(e).opacity, e.querySelector('.angka').getBoundingClientRect().bottom <= Math.min(w.bottom, innerHeight), e.scrollWidth <= e.clientWidth]); }""")
        assert len(tampak) == 1 and tampak[0][0].count("%.0f%%" % b["pdr"]) == 2 and tampak[0][1:] == ["1", True, True]
    cek_ukur(pg)


def test_tanpa_javascript(browser, situs):
    c = browser.new_context(java_script_enabled=False)
    pg = c.new_page()
    pg.goto(situs[0])
    for e in pg.locator("h1, h2, .babak > p, .perangkat a, .nasib").all():
        assert e.is_visible()
    c.close()


def test_tiga_warna():
    """Situs hanya memakai putih, tinta, dan biru (tinta dan putih boleh ditipiskan). Mode gelap menambah biru terang dan satu latar."""
    for f in ("web.css", "gerak.js", "halaman.mjs", "ilustrasi.mjs"):
        s = open(os.path.join(ROOT, "web", f), encoding="utf-8").read()
        assert {w.lower() for w in re.findall(r"#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b(?=[\s;\"'),])", s)} <= {"#fff", "#ffffff", "#14202e", "#1757ac"} | ({"#7db4f5", "#1e2d3f"} if f == "web.css" else set()), f
        assert set(re.findall(r"rgb\((\d+ \d+ \d+)", s)) <= {"255 255 255"}, f


@pytest.mark.parametrize("lebar", [320, 1280])
def test_mode_gelap(buka, lebar):
    """Tombolnya muat, gambarnya ikut berganti, dan pilihannya terbawa ke simulator."""
    pg, g = buka("", lebar), "ponsel" if lebar < 700 else "jendela"
    assert pg.is_visible("img.%s.siang" % g) and not pg.is_visible("img.%s.malam" % g)
    pg.click("#b-tema")
    assert pg.evaluate("getComputedStyle(document.documentElement).backgroundColor") == "rgb(20, 32, 46)"
    assert pg.is_visible("img.%s.malam" % g) and not pg.is_visible("img.%s.siang" % g) and pg.get_attribute("#b-tema", "aria-label") == "Ganti ke mode terang"
    assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
    pg.goto(pg.url.split("#")[0] + "simulator/")
    pg.wait_for_selector("#rekom tbody tr, #rekom li")
    assert pg.evaluate("document.documentElement.dataset.tema") == "gelap"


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
    assert pg.inner_text("#a-pdr") == "99,16%"
    with pg.expect_download(timeout=60000):
        pg.tap("#b-data")
    pg.tap("#nav button:last-child")
    pg.tap("text=Metode")
    assert pg.is_visible("#b-kembali") and pg.is_visible("#judul")
    pg.tap("#b-kembali")
    assert not pg.locator(".kop img, .kop a").count()


# Label, judul grafik, judul tabel, dan tombol yang pendek tidak boleh turun baris
TURUN = """() => [...document.querySelectorAll('.baris > label, .atur > label, .grafik h3, .angka-dua span, .dua-tombol .btn, .menu b, .menu small, #isi th')]
  .filter(e => e.clientWidth && e.innerText.split(/\\s+/).length < 6)
  .filter(e => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map(c => Math.round(c.top / 6))).size > 1; }).map(e => e.innerText)"""


@pytest.mark.parametrize("lebar,b", [(360, "id"), (360, "en"), (412, "id"), (1280, "id"), (1280, "en")])
def test_satu_baris(buka, lebar, b):
    hp = lebar < 900
    pg = buka(f"simulator/{'hp/' if hp else ''}?lang={b}", lebar, 760)
    pg.wait_for_selector("#rekom li" if hp else "#rekom svg")
    assert pg.evaluate(TURUN) == []
    if hp:
        for j in pg.evaluate("BAGIAN.map(x => x[0])"):
            pg.evaluate("j => lembarBagian(j)", j)
            assert pg.evaluate(TURUN) == [], j
            pg.evaluate("selesaiLembar()")
    pg.click("#b-jalan" if hp else ".jalan .btn.utama")
    pg.wait_for_selector(".grafik svg", timeout=60000)
    pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
    pg.wait_for_timeout(100)
    assert pg.evaluate(TURUN) == []


CONTOH = """() => {
  gantiModel("kampus");
  const a = st.cfg.nodes[0];
  st.cfg.nodes = [45, 90, 180, 270].map((d, i) => ({ ...a, id: "Node " + (i + 1), aktif: true, jarak_m: d, sudut_deg: 45 + 90 * i, interval_s: 10 + i }));
  st.cfg.simulasi.sf_list = [7, 10]; paskan(); gambarSemua();
}"""


@pytest.mark.skipif(not os.environ.get("GAMBAR"), reason="hanya untuk memperbarui gambar situs")
@pytest.mark.parametrize("tema", ["terang", "gelap"])
@pytest.mark.parametrize("b", ["id", "en"])
def test_gambar(buka, b, tema):
    """Semua gambar situs berasal dari aplikasinya sendiri, dengan skenario contoh di atas."""
    from PIL import Image
    tujuan = os.path.join(ROOT, "web", "gambar")
    catatan = os.path.join(tujuan, "ukuran.json")
    ukuran = json.load(open(catatan, encoding="utf-8")) if os.path.exists(catatan) else {}

    def simpan(nama, gambar, skala):
        g = (gambar if isinstance(gambar, Image.Image) else Image.open(io.BytesIO(gambar))).convert("RGB")
        f = "%s_%s%s.webp" % (nama, b, "_gelap" if tema == "gelap" else "")
        g.save(os.path.join(tujuan, f), quality=86, method=6)
        ukuran[f] = [round(g.width / skala), round(g.height / skala)]

    pg = buka("simulator/?lang=" + b, 1280, 800, 2)
    pg.evaluate("v => TEMA.simpan(v)", tema)
    pg.wait_for_selector("#rekom svg")
    pg.evaluate(CONTOH)
    pg.wait_for_function("document.querySelectorAll('#rekom tbody tr').length === 4 && document.querySelector('#rekom').innerText.includes('270')")
    pg.click(".jalan .btn.utama")
    pg.wait_for_selector(".grafik svg", timeout=60000)
    pg.mouse.move(5, 795)
    simpan("desktop", pg.screenshot(), 2)
    hp = buka("simulator/?lang=" + b, 360, 720, 2)
    hp.evaluate("v => TEMA.simpan(v)", tema)
    hp.wait_for_selector("#rekom li")
    hp.evaluate(CONTOH)
    hp.tap("#jalan .btn")
    hp.wait_for_selector("#a-pdr", timeout=60000)
    hp.wait_for_timeout(500)
    simpan("hasil", hp.screenshot(), 2)
    json.dump(dict(sorted(ukuran.items())), open(catatan, "w", encoding="utf-8", newline="\n"), indent=1)
