"""Tampilan versi HP, dibuka di Edge dengan layar seukuran HP."""
import csv
import io
import json
import os
import sys
import threading
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import pytest

from app import engine, scenario

DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(DIR, "..", "tools"))
import build_mobile  # noqa: E402

sync = pytest.importorskip("playwright.sync_api")


@pytest.fixture(scope="module")
def alamat(tmp_path_factory):
    www = build_mobile.main(str(tmp_path_factory.mktemp("hp") / "www"))

    class Diam(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Diam, directory=www))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield "http://127.0.0.1:%d/index.html" % srv.server_port
    srv.shutdown()


@pytest.fixture(scope="module")
def browser():
    with sync.sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        yield b
        b.close()


@pytest.fixture
def buka(browser, alamat):
    ctx, galat = [], []

    def f(lebar=360, tinggi=720):
        c = browser.new_context(viewport={"width": lebar, "height": tinggi}, has_touch=True, is_mobile=True, accept_downloads=True, reduced_motion="reduce")
        ctx.append(c)
        pg = c.new_page()
        pg.set_default_timeout(15000)
        pg.on("pageerror", lambda e: galat.append(str(e)))
        pg.on("console", lambda m: galat.append(m.text) if m.type == "error" else None)
        pg.goto(alamat)
        pg.wait_for_selector("#rekom li")
        return pg
    yield f
    for c in ctx:
        c.close()
    assert not galat, galat


def nav(pg, i):
    pg.tap("#nav button >> nth=%d" % i)


def jalankan(pg):
    pg.tap("#b-jalan")
    pg.wait_for_selector("#a-pdr")


def test_angka_sama_dengan_python_dan_zip(buka, tmp_path):
    pg = buka()
    jalankan(pg)
    c = scenario.periksa(scenario.bawaan())
    h = engine.jalankan(c)
    r = [x for x in h["ringkasan"] if x["sf"] == 7]
    pdr = 100 * sum(x["diterima_mean"] for x in r) / sum(x["pesan_mean"] for x in r)
    assert pg.inner_text("#a-pdr") == ("%.2f%%" % pdr).replace(".", ",")
    with pg.expect_download() as d:
        pg.tap("#b-data")
    d.value.save_as(tmp_path / "h.zip")
    with zipfile.ZipFile(tmp_path / "h.zip") as z:
        assert z.testzip() is None
        assert set(z.namelist()) == {"ringkasan.csv", "ringkasan_per_run.csv", "transmisi_sim.csv", "pesan_sim.csv", "sheet_sim.csv", "config_dipakai.json"}
        for nama, k in (("transmisi_sim", "transmisi"), ("pesan_sim", "pesan"), ("sheet_sim", "sheet"), ("ringkasan_per_run", "per_run"), ("ringkasan", "ringkasan")):
            engine.tulis_csv(tmp_path / "p.csv", h[k])
            assert z.read(nama + ".csv") == (tmp_path / "p.csv").read_bytes(), nama
        assert json.loads(z.read("config_dipakai.json"))["simulasi"]["seed_awal"] == c["simulasi"]["seed_awal"]


def test_geser_node_dan_gulir(buka):
    pg = buka()
    k = pg.locator("#peta .node >> nth=0").locator(".cincin").bounding_box()
    x, y = k["x"] + k["width"] / 2, k["y"] + k["height"] / 2
    assert pg.eval_on_selector("#peta", "e => getComputedStyle(e).touchAction") == "pan-y"
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x - 20, y + 20, steps=4); pg.mouse.up()
    assert pg.inner_text("#nj-0") != "4,0 m, tiap 10 detik"
    assert pg.evaluate("st.cfg.nodes[0].jarak_m") < 4


def test_radius_tertahan_dan_angka_ribuan(buka):
    pg = buka()
    pg.click(".node-baris >> nth=1")
    pg.fill("#n-jarak", "1.500")
    pg.click("#lembar .btn.utama")
    assert pg.evaluate("jarak(st.cfg.nodes[1])") == 1500 and pg.input_value("#rad") == "2.000"
    pg.click("#r-min")
    assert "Node 2 ada di 1.500,0 m" in pg.inner_text(".toast")
    if os.environ.get("SHOTS"):
        pg.screenshot(path=os.path.join(os.environ["SHOTS"], "hp_radius_tertahan.png"))
    pg.fill("#rad", "3.000")
    pg.press("#rad", "Tab")
    assert pg.evaluate("st.radius") == 3000 and pg.input_value("#rad") == "3.000"


def test_mode_gelap(buka):
    pg = buka()
    tema = lambda: pg.evaluate("document.documentElement.dataset.tema")      # noqa: E731
    pg.emulate_media(color_scheme="dark")
    pg.wait_for_function("document.documentElement.dataset.tema === 'gelap'")
    nav(pg, 3)
    assert pg.get_attribute("#tema [data-v=sistem]", "aria-pressed") == "true"
    pg.tap("#tema [data-v=terang]")
    assert tema() == "terang" and pg.get_attribute("meta[name=theme-color]", "content") == "#ffffff"
    pg.tap("#tema [data-v=gelap]")
    pg.emulate_media(color_scheme="light")
    pg.reload()
    pg.wait_for_selector("#rekom li")
    assert tema() == "gelap" and pg.get_attribute("meta[name=theme-color]", "content") == "#18212b"


def test_tema_lewat_android(browser, alamat):
    """Jembatan di MainActivity: pilihan disimpan di aplikasi, dan bar sistem ikut berganti."""
    c = browser.new_context()
    c.add_init_script("""const d = {}; window.bar_ = []; window.sistem_ = true;
        window.Android = { ingatan: k => d[k] ?? null, ingat: (k, v) => { d[k] = v; }, gelap: () => window.sistem_, bar: g => window.bar_.push(g) };""")
    pg = c.new_page()
    pg.goto(alamat)
    pg.wait_for_selector("#rekom li")
    assert pg.evaluate("[document.documentElement.dataset.tema, bar_.at(-1)]") == ["gelap", True]
    pg.evaluate("TEMA.simpan('terang')")
    assert pg.evaluate("[document.documentElement.dataset.tema, bar_.at(-1), Android.ingatan('tema')]") == ["terang", False, "terang"]
    pg.evaluate("TEMA.simpan('sistem'); sistem_ = false; TEMA.pasang()")      # dipanggil onConfigurationChanged
    assert pg.evaluate("bar_.at(-1)") is False
    c.close()


def test_lembar_node_isian_salah(buka):
    pg = buka()
    pg.tap(".node-baris >> nth=1")
    pg.fill("#n-jarak", "abc"); pg.tap("#lembar .btn.utama")
    assert pg.get_attribute("#n-jarak", "aria-invalid") == "true" and pg.is_visible("#n-jarak-k")
    pg.fill("#n-jarak", "900,5"); pg.tap("#lembar .btn.utama")
    assert not pg.is_visible("#lembar") and pg.inner_text("#nj-1").startswith("900,5 m")
    pg.tap(".node-baris >> nth=1"); pg.fill("#n-jarak", "")      # tombol kembali membatalkan isian yang salah
    assert pg.evaluate("kembali()") is True and pg.evaluate("st.cfg.nodes[1].jarak_m") == "900,5"
    pg.tap(".node-baris >> nth=1"); pg.tap("#lembar .langkah .btn >> nth=1"); pg.tap("#lembar .btn.utama")
    assert pg.evaluate("st.cfg.nodes[1].jarak_m") == 950
    pg.tap(".node-baris >> nth=1"); pg.tap("#lembar .bahaya")
    assert pg.locator(".node-baris").count() == 3
    pg.tap("#toast button")
    assert pg.locator(".node-baris").count() == 4


def test_setiap_setelan_dan_galat_saat_jalan(buka):
    pg = buka()
    for b in ("secEnergy", "secTime", "secLorawan", "secRadio", "secProp", "secGateway"):
        pg.tap("#b-" + b)
        assert pg.locator("#lembar input, #lembar select").count() > 0
        pg.tap("#lembar .btn.utama")
        assert not pg.is_visible("#lembar"), b
    pg.evaluate("st.cfg.radio.payload_app_byte = 'x'; gambarIsi()")
    pg.tap("#b-jalan")
    pg.wait_for_selector("#lembar [aria-invalid=true]")
    pg.fill("#lembar [aria-invalid=true]", "20"); pg.tap("#lembar .btn.utama")
    jalankan(pg)


def test_kembali_dan_setelan_tersimpan(buka):
    pg = buka()
    assert pg.evaluate("kembali()") is False
    nav(pg, 3); pg.tap("text=Cara menghitung")
    assert pg.evaluate("[kembali(), st.tab]") == [True, "more"] and pg.evaluate("[kembali(), st.tab]") == [True, "scenario"]
    pg.tap("text=Data kampus >> nth=0")
    pg.evaluate("st.cfg.nodes[0].jarak_m = 77; Object.defineProperty(document, 'hidden', {value: true}); document.dispatchEvent(new Event('visibilitychange'))")
    pg.reload(); pg.wait_for_selector("#rekom li")
    assert pg.evaluate("[st.cfg.model, st.cfg.nodes[0].jarak_m]") == ["kampus", 77]


def test_hentikan_dan_pindah_menu(buka):
    pg = buka()
    pg.evaluate("st.cfg.simulasi.jumlah_run = 60")
    pg.tap("#b-jalan"); pg.wait_for_selector("#b-henti")
    nav(pg, 3)
    assert pg.is_visible("#b-henti")      # kemajuan terlihat di semua menu
    pg.tap("#b-henti")
    pg.wait_for_function("!st.jalan")
    assert pg.evaluate("st.hasil") is None
    nav(pg, 0); pg.evaluate("st.cfg.simulasi.jumlah_run = 2"); jalankan(pg)


def test_bandingkan_dan_jumlah_node(buka, tmp_path):
    pg = buka()
    pg.evaluate("st.cfg.simulasi.jumlah_run = 2")
    jalankan(pg)
    nav(pg, 2)
    assert pg.locator("main select").count() == 2
    pg.tap("#b-sweep")
    pg.wait_for_function("st.hasil && st.hasil.jenis === 'sweep' && !st.jalan")
    with pg.expect_download() as d:
        pg.tap("#b-data")
    d.value.save_as(tmp_path / "s.zip")
    c = scenario.bawaan()
    c["simulasi"]["jumlah_run"] = 2
    engine.tulis_csv(tmp_path / "s.csv", engine.sweep(scenario.periksa(c)))
    with zipfile.ZipFile(tmp_path / "s.zip") as z:
        assert z.read("sweep.csv") == (tmp_path / "s.csv").read_bytes()


def test_data_lapangan(buka, tmp_path):
    c = scenario.bawaan()
    c["simulasi"].update(jumlah_run=1, seed_awal=99)
    engine.tulis_csv(tmp_path / "ukur.csv", engine.jalankan(scenario.periksa(c))["sheet"])
    pg = buka()
    pg.evaluate("st.cfg.simulasi.jumlah_run = 2")
    jalankan(pg)
    nav(pg, 3); pg.tap("text=Bandingkan dengan CSV")
    with pg.expect_file_chooser() as f:
        pg.tap("main .pilihan .btn >> nth=0")
    f.value.set_files(str(tmp_path / "ukur.csv"))
    pg.wait_for_selector("text=ukur.csv")
    with pg.expect_download() as d:
        pg.tap("text=Simpan data CSV")
    d.value.save_as(tmp_path / "b.zip")
    with zipfile.ZipFile(tmp_path / "b.zip") as z:
        rows = list(csv.DictReader(io.StringIO(z.read("perbandingan.csv").decode())))
    assert len(rows) == 8 and abs(float(rows[0]["rssi_sim"]) - float(rows[0]["rssi_fisik"])) < 1


def test_skenario_bolak_balik(buka, tmp_path):
    pg = buka()
    pg.evaluate("st.cfg.nodes[2].jarak_m = 123.5")
    nav(pg, 3)
    with pg.expect_download() as d:
        pg.tap("text=Simpan skenario")
    d.value.save_as(tmp_path / "s.json")
    assert scenario.periksa(json.loads((tmp_path / "s.json").read_text(encoding="utf-8")))["nodes"][2]["jarak_m"] == 123.5
    pg.tap("text=Kembalikan setelan awal")
    assert pg.evaluate("st.cfg.nodes[2].jarak_m") == 4
    with pg.expect_file_chooser() as f:
        pg.tap("text=Buka skenario")
    f.value.set_files(str(tmp_path / "s.json"))
    pg.wait_for_function("st.cfg.nodes[2].jarak_m === 123.5")


def test_png_laporan_panduan(buka, tmp_path):
    pg = buka()
    jalankan(pg)
    with pg.expect_download() as d:
        pg.tap(".grafik .btn >> nth=0")
    d.value.save_as(tmp_path / "a.png")
    assert (tmp_path / "a.png").read_bytes()[:4] == b"\x89PNG"
    pg.tap("#b-laporan"); pg.wait_for_selector("#cetak", state="attached")
    isi = pg.get_attribute("#cetak", "srcdoc")
    assert "99,16" in isi and "<svg" in isi
    pg.tap("#b-panduan")
    assert pg.locator("#panduan h3").count() == 12
    pg.wait_for_function("[...document.querySelectorAll('#panduan img')].length === 3 && [...document.querySelectorAll('#panduan img')].every(i => i.complete && i.naturalWidth)")
    with pg.expect_download() as d:
        pg.tap("text=Unduh PDF")
    d.value.save_as(tmp_path / "p.pdf")
    assert (tmp_path / "p.pdf").read_bytes()[:4] == b"%PDF"


UKUR = """() => { const m = document.getElementById('isi'), out = [];
  if (document.documentElement.scrollWidth > innerWidth || m.scrollWidth > m.clientWidth) out.push('meluber');
  for (const e of document.querySelectorAll('button, input:not([type=checkbox]), select, summary, .saklar')) {
    const r = e.getBoundingClientRect(); if (!r.width || e.closest('dialog:not([open])')) continue;
    if (r.height < 43.5 || r.width < 40) out.push(['kecil', e.textContent || e.id, r.width, r.height].join(' '));
    if (e.matches('button') && e.scrollWidth > e.clientWidth + 1) out.push('terpotong ' + e.textContent);
  }
  return out; }"""


@pytest.mark.parametrize("lebar", [320, 360, 412])
def test_muat_dan_mudah_disentuh(buka, lebar):
    pg = buka(lebar)
    pg.evaluate("st.cfg.simulasi.jumlah_run = 1; st.cfg.simulasi.sf_list = [7, 8, 9, 10, 11, 12]; gambarIsi()")
    for bahasa in ("Indonesia", "English"):
        nav(pg, 3); pg.tap("text=" + bahasa); nav(pg, 0)
        jalankan(pg)
        for tab in ("scenario", "result", "compare", "more", "field", "method"):
            pg.evaluate("t => pindah(t)", tab)
            assert pg.evaluate(UKUR) == [], (bahasa, tab)
            assert pg.evaluate("document.getElementById('judul').scrollWidth <= document.getElementById('judul').clientWidth")
        pg.evaluate("pindah('scenario')")
        pg.tap("text=" + ("Data kampus" if bahasa == "Indonesia" else "Campus data") + " >> nth=0")
        assert pg.evaluate(UKUR) == []
        for b in ("secLorawan", "secTime", "secProp"):
            pg.tap("#b-" + b)
            assert pg.evaluate(UKUR) == [], (bahasa, b)
            pg.tap("#lembar .btn.utama")
        pg.tap("text=" + ("Teori" if bahasa == "Indonesia" else "Theory") + " >> nth=0")
        pg.tap("#b-panduan")
        assert pg.evaluate(UKUR) == []
        pg.evaluate("kembali()")
