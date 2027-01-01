"""Tes tampilan di Edge lewat tools/dev_server.py. Dilewati kalau playwright tidak terpasang.

SHOTS=<folder> menyimpan tangkapan layar.
"""
import csv
import json
import math
import os
import socket
import subprocess
import sys
import urllib.request

import pytest

pw = pytest.importorskip("playwright.sync_api")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


@pytest.fixture(scope="module")
def server(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("ui")
    data = tmp / "ukur.csv"
    with open(data, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Timestamp", "node", "pkt", "sf", "rssi", "snr", "pathLoss", "airtime"])
        for sf in (7, 10):
            for i, d in enumerate((4, 6, 8, 10), 1):
                for k in range(60):
                    if k % 9 != i:
                        w.writerow(["x", "Node %d" % i, k, sf, round(-20 - 30 * math.log10(d) + k % 5, 1), 9 + k % 3, 5, 61.7])
    skenario = tmp / "lama.json"
    c = json.load(open(os.path.join(ROOT, "app", "data", "default_config.json"), encoding="utf-8"))
    c.pop("model")
    c["nodes"][0]["id"] = "<b>A-01</b>"
    skenario.write_text(json.dumps(c), encoding="utf-8")
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = dict(os.environ, LORACAMPUS_HOME=str(tmp), DEV_OPEN_CSV=str(data), DEV_OPEN_JSON=str(skenario),
               DEV_SAVE=str(tmp / "simpan.json"), DEV_SAVE_PDF=str(tmp / "panduan.pdf"))
    p = subprocess.Popen([sys.executable, os.path.join(ROOT, "tools", "dev_server.py"), str(port)], env=env)
    url = "http://127.0.0.1:%d/" % port
    for _ in range(100):
        try:
            urllib.request.urlopen(url)
            break
        except OSError:
            import time
            time.sleep(0.05)
    yield url + "index.html?dev", tmp
    p.terminate()


@pytest.fixture(scope="module")
def browser():
    with pw.sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        yield b
        b.close()


@pytest.fixture
def page(server, browser):
    pg = browser.new_page(viewport={"width": 1360, "height": 820})
    pg.set_default_timeout(8000)
    galat = []
    pg.on("pageerror", lambda e: galat.append(str(e)))
    pg.on("console", lambda m: galat.append(m.text) if m.type == "error" and "favicon" not in m.location.get("url", "") else None)
    pg.goto(server[0])
    pg.wait_for_selector("#form section")
    yield pg
    pg.close()
    assert not galat, galat


def foto(pg, nama, penuh=False):
    d = os.environ.get("SHOTS")
    if not d:
        return
    if penuh:   # tinggikan jendela supaya seluruh isi panel kanan ikut terpotret
        t = pg.evaluate("document.getElementById('isi').scrollHeight + 60")
        v = pg.viewport_size
        pg.set_viewport_size({"width": v["width"], "height": max(v["height"], t)})
        pg.screenshot(path=os.path.join(d, nama + ".png"))
        pg.set_viewport_size(v)
    else:
        pg.screenshot(path=os.path.join(d, nama + ".png"))


def jalankan(pg, tombol="Jalankan simulasi"):
    pg.fill("#f-end", "08:30")
    pg.fill("#f-runs", "3")
    pg.click("text=" + tombol)
    pg.wait_for_selector(".grafik svg", timeout=60000)


def test_kunci_bahasa_sama(page):
    beda = page.evaluate("""() => { const k = o => Object.keys(o).flatMap(a => typeof o[a] === 'object' && !Array.isArray(o[a]) ? k(o[a]).map(b => a + '.' + b) : a).sort();
        const a = k(TEKS.id), b = k(TEKS.en); return [...a.filter(x => !b.includes(x)), ...b.filter(x => !a.includes(x))]; }""")
    assert beda == []


def test_teori_dan_png(page, server):
    foto(page, "1_skenario")
    jalankan(page)
    assert page.locator(".grafik svg").count() == 6
    foto(page, "2_hasil", True)
    page.click(".seg >> text=SF10")
    page.click("text=Simpan PNG >> nth=0")
    page.wait_for_selector(".toast.ada")
    png = list(server[1].rglob("drop_rate.png"))
    assert png and png[0].stat().st_size > 10000
    if os.environ.get("SHOTS"):
        open(os.path.join(os.environ["SHOTS"], "2b_ekspor.png"), "wb").write(png[0].read_bytes())


def test_pilihan_energi(page):
    assert page.input_value("#f-energyTable") == "lorasim"
    e = {}
    for v in ("lorasim", "firmware"):
        page.select_option("#f-energyTable", v)
        page.wait_for_selector("text=" + {"lorasim": "3,0 V, 44 mA", "firmware": "3,3 V, 60 mA"}[v])
        page.click("role=tab[name=Skenario]")
        jalankan(page)
        page.wait_for_selector("text=energi " + {"lorasim": "LoRaSim", "firmware": "Firmware node"}[v], timeout=60000)
        e[v] = page.locator("main table >> nth=0").locator("tbody tr >> nth=0").locator("td").all_inner_texts()
    assert (e["lorasim"][4], e["firmware"][4]) == ("8,14", "12,22")
    assert e["lorasim"][1] == e["firmware"][1]      # PDR tidak ikut berubah


def test_rumus_dan_energi_sendiri(page):
    assert (page.input_value("#f-medan"), page.input_value("#f-rumus"), page.input_value("#f-koreksi")) == ("kampus_pohon", "weissberger", "38,4")
    assert not page.is_visible("#f-gamma") and not page.is_visible("#f-hTx")
    page.select_option("#f-rumus", "hata_kota")
    assert (page.input_value("#f-medan"), page.input_value("#f-koreksi")) == ("sendiri", "0") and page.is_visible("#f-hTx")
    page.select_option("#f-medan", "lorasim")
    assert page.input_value("#f-gamma") == "2,08" and not page.is_visible("#f-koreksi")
    page.select_option("#f-medan", "kampus_pohon")
    assert not page.is_visible("#f-iTx")
    page.select_option("#f-energyTable", "manual")
    page.fill("#f-vSupply", "3,7")
    page.fill("#f-iTx", "")
    page.click("text=Jalankan simulasi")
    page.wait_for_selector(".status.salah")
    assert page.get_attribute("#f-iTx", "aria-invalid") == "true"
    page.fill("#f-iTx", "118")
    foto(page, "1b_manual")
    jalankan(page)
    page.wait_for_selector("text=energi 3,7 V, 118 mA")
    assert page.locator("main table >> nth=0").locator("tbody tr >> nth=0").locator("td").all_inner_texts()[4] == "26,94"


def test_buku_panduan(page, server):
    for bahasa, unduh, tutup in (("ID", "Unduh PDF", "Tutup"), ("EN", "Download PDF", "Close")):
        page.click("#bahasa >> text=" + bahasa)
        page.click("#b-panduan")
        assert page.locator("#panduan h3").count() == 12 and page.locator("#panduan nav button").count() == 12
        page.wait_for_function("[...document.querySelectorAll('#panduan img')].every(i => i.complete && i.naturalWidth > 0)")
        page.click("#panduan nav button >> nth=3")
        assert abs(page.locator("#bab-4").bounding_box()["y"] - page.locator(".baca").bounding_box()["y"]) < 40
        foto(page, "11_panduan_" + bahasa)
        page.click("text=" + unduh)
        page.wait_for_selector("#panduan .pesan >> text=panduan.pdf")
        assert (server[1] / "panduan.pdf").read_bytes() == open(os.path.join(ROOT, "app", "data", "panduan_%s.pdf" % bahasa.lower()), "rb").read()
        page.click("#panduan >> text=" + tutup)
        assert not page.is_visible("#panduan")
    page.set_viewport_size({"width": 1000, "height": 640})
    page.click("#b-panduan")
    foto(page, "11_panduan_kecil")
    page.keyboard.press("Escape")
    assert not page.is_visible("#panduan")
    page.click("#bahasa >> text=ID")


def test_kampus(page):
    page.click("text=Data kampus")
    assert page.input_value("#j-0") == "30"
    assert page.is_disabled("#f-txPower")
    assert [page.input_value("#f-" + k) for k in ("payload", "overhead")] == ["32", "0"]
    assert page.locator(".tnode input[type=checkbox]:checked").count() == 1
    foto(page, "3_kampus")
    page.fill("#j-0", "5")
    page.click("text=Jalankan simulasi")
    page.wait_for_selector(".status.salah")
    assert "Node 1" in page.inner_text("#status")
    assert page.get_attribute("#j-0", "aria-invalid") == "true"
    foto(page, "4_galat")
    page.fill("#j-0", "30")
    jalankan(page)
    foto(page, "5_hasil_kampus", True)
    page.click("text=Teori")
    page.click("role=tab[name=Skenario]")
    assert page.input_value("#j-0") == "4"


def test_sweep_inggris(page):
    page.click("#bahasa >> text=EN")
    jalankan(page, "Compare node counts")
    assert page.locator(".grafik svg").count() == 4
    foto(page, "6_sweep", True)
    page.click("role=tab[name=Method]")
    foto(page, "7_metode", True)
    assert "[object" not in page.inner_text("body") and "Martin Bor" in page.inner_text("main")
    page.reload()
    page.wait_for_selector("text=Run simulation")      # pilihan bahasa tersimpan
    page.click("#bahasa >> text=ID")
    page.wait_for_selector("text=Jalankan simulasi")


def test_peta_dan_node(page):
    b = page.locator("[data-i='0'] .cincin").bounding_box()
    x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 20, y - 20, steps=4)
    page.mouse.up()
    b2 = page.locator("[data-i='0'] .cincin").bounding_box()
    assert abs(b2["x"] - b["x"] - 20) < 1.5 and abs(b2["y"] - b["y"] + 20) < 1.5
    assert page.input_value("#j-0") != "4"
    page.locator("[data-i='1']").focus()
    page.keyboard.press("ArrowUp")
    page.keyboard.press("ArrowUp")
    assert float(page.input_value("#j-1").replace(",", ".")) > 4
    page.click("text=Tambah node")
    assert page.locator(".tnode tbody tr").count() == 5
    page.click("text=Hapus >> nth=0")
    assert page.locator(".tnode tbody tr").count() == 4
    page.click("text=Urungkan")
    assert page.locator(".tnode tbody tr").count() == 5


def test_peta_bisa_diperluas(page):
    m = page.locator("#peta").bounding_box()
    for _ in range(3):      # tarik ke tepi, lepas, peta melebar
        b = page.locator("[data-i='0'] .cincin").bounding_box()
        page.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
        page.mouse.down()
        page.mouse.move(m["x"] + m["width"] - 2, m["y"] + 2, steps=4)
        page.mouse.up()
    assert float(page.input_value("#j-0")) == 20 and page.input_value("#rad") == "50"
    page.click("#r-plus")
    assert page.input_value("#rad") == "100"
    page.fill("#j-1", "3000")
    page.keyboard.press("Tab")
    assert page.input_value("#rad") == "4.000" and page.locator("[data-i='1'] .cincin").bounding_box()["x"] > m["x"]


def test_radius_tertahan_dan_angka_ribuan(page):
    page.fill("#j-1", "32.375,4")
    page.keyboard.press("Tab")
    assert page.evaluate("jarak(st.cfg.nodes[1])") == 32375.4 and page.input_value("#rad") == "40.000"
    page.click("#r-min")
    assert "Node 2 ada di 32.375,4 m" in page.inner_text(".toast") and page.input_value("#rad") == "40.000"
    page.fill("#rad", "10")
    page.keyboard.press("Tab")
    assert page.input_value("#rad") == "32.375,4" and "Node 2" in page.inner_text(".toast")
    foto(page, "3c_radius_tertahan")
    page.fill("#j-1", "4")
    page.fill("#rad", "1.000")
    page.keyboard.press("Tab")
    assert page.input_value("#rad") == "1.000" and page.evaluate("st.radius") == 1000
    page.fill("#rad", "2,5")      # di bawah node terjauh (4 m)
    page.keyboard.press("Tab")
    assert page.input_value("#rad") == "4"
    page.fill("#rad", "10")
    page.keyboard.press("Tab")
    assert page.input_value("#rad") == "10"
    assert page.evaluate("""() => { const c = v => tanpaRibuan(v), a = ["2,7", "2.7", "0.125", "1000", "1.000", "1.000,5", "12.34"].map(c);
        st.lang = "en"; const b = ["2.7", "1,000", "1,000.5", "1.000", "0,125"].map(c); st.lang = "id"; return [a, b]; }""") == [
        ["2,7", "2.7", "0.125", "1000", "1000", "1000,5", "12.34"], ["2.7", "1000", "1000.5", "1.000", "0,125"]]


def test_mode_gelap(page, server):
    tema = lambda: page.evaluate("document.documentElement.dataset.tema")      # noqa: E731
    warna = lambda: page.evaluate("getComputedStyle(document.querySelector('#peta text')).fill")      # noqa: E731
    assert tema() == "terang" and not page.evaluate("'tunggu' in document.documentElement.dataset")
    terang = warna()
    page.click("#bahasa >> text=EN")
    page.click("#b-tema")
    assert tema() == "gelap" and warna() != terang and page.get_attribute("#b-tema", "aria-label") == "Switch to light mode"
    foto(page, "3d_gelap")
    page.reload()                                       # pilihan dibaca lagi dari file setelan, bahasa tidak ikut hilang
    page.wait_for_selector("#form section")
    assert tema() == "gelap" and page.evaluate("st.lang") == "en"
    png = page.evaluate("""async () => { const i = new Image(); i.src = await kePng(document.querySelector('#peta'), 'x'); await i.decode();
        const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(3, 3, 1, 1).data]; }""")
    assert png == [255, 255, 255, 255] and "--g-ink:#172433" in page.evaluate("GAYA_LAPORAN")
    page.set_viewport_size({"width": 1000, "height": 640})
    assert page.evaluate("document.querySelector('.bar').scrollWidth") <= 1000
    page.click("#b-tema")
    page.click("#bahasa >> text=ID")
    assert tema() == "terang" and page.evaluate("TEMA.pilihan") == "sistem"      # sama dengan perangkat, jadi ikut perangkat lagi
    page.emulate_media(color_scheme="dark")
    page.wait_for_function("document.documentElement.dataset.tema === 'gelap'")


def test_rekomendasi_dan_label(page):
    page.wait_for_selector("#rekom tbody tr")
    assert page.locator("#rekom tbody tr").count() == 4
    page.click("text=Data kampus")
    page.wait_for_function("document.querySelector('#rekom td:nth-child(2)')?.textContent === '30,0'")
    foto(page, "3b_rekomendasi", True)
    assert page.evaluate("""() => { const b = [...document.querySelectorAll('#peta .node text')].map(e => e.getBoundingClientRect());
        return b.some((p, i) => b.some((q, j) => j > i && p.left < q.right - 4 && q.left < p.right - 4 && p.top < q.bottom - 4 && q.top < p.bottom - 4)); }""") is False
    page.fill("#f-target", "abc")
    page.wait_for_selector("#rekom .galat")


def test_banding_dan_laporan(page, server):
    page.click("role=tab[name=Perbandingan]")
    page.click("role=tab[name=Skenario]")
    jalankan(page)
    page.click("text=Data kampus")
    jalankan(page)
    page.wait_for_selector("text=Data kampus, Unconfirmed, 1 node, 3 run")
    page.click("role=tab[name=Perbandingan]")
    assert page.locator(".grafik svg").count() == 4
    assert "Daya TX (dBm)" in page.inner_text(".setelan")
    foto(page, "10_banding", True)
    page.select_option("#banding-a", "1|7")
    page.select_option("#banding-b", "1|10")
    assert "Semua setelan selain SF sama" in page.inner_text(".setelan")
    foto(page, "10b_banding_sf", True)
    page.click("role=tab[name=Hasil]")
    page.click("text=Buat laporan PDF")
    page.wait_for_selector(".toast.ada", timeout=60000)
    assert "laporan.pdf" in page.inner_text("#toast")
    pdf = next(server[1].rglob("laporan.pdf"))
    assert pdf.read_bytes()[:5] == b"%PDF-"
    if os.environ.get("SHOTS"):
        open(os.path.join(os.environ["SHOTS"], "laporan.pdf"), "wb").write(pdf.read_bytes())


def test_file(page, server):
    page.click("text=Buka skenario")
    page.wait_for_selector(".toast.ada")
    assert page.input_value(".tnode tbody tr >> nth=0 >> input[type=text] >> nth=0") == "<b>A-01</b>"
    page.click("text=Simpan skenario")
    page.wait_for_selector("text=simpan.json")
    assert json.loads((server[1] / "simpan.json").read_text(encoding="utf-8"))["model"] == "teori"


def test_lapangan(page):
    for i, d in enumerate((4, 6, 8, 10)):
        page.fill("#j-%d" % i, str(d))
    page.click("role=tab[name='Data lapangan']")
    jalankan(page)
    page.click("role=tab[name='Data lapangan']")
    page.click("text=Pilih CSV >> nth=0")
    page.wait_for_selector(".grafik svg")
    page.click("text=Pilih CSV >> nth=1")
    page.wait_for_selector("text=Mode Teori sudah memakai")
    assert page.input_value("#f-medan") == "sendiri"
    page.click("role=button[name='Pakai Log-distance']")
    assert page.input_value("#f-rumus") == "log_distance"
    assert abs(float(page.input_value("#f-gamma").replace(",", ".")) - 3) < 0.1
    foto(page, "8_lapangan", True)


def test_berhenti_dan_jendela_kecil(page):
    page.set_viewport_size({"width": 1000, "height": 640})
    page.fill("#f-runs", "60")
    page.click("text=Jalankan simulasi")
    page.wait_for_selector("text=/SF7, run/")
    foto(page, "9_kecil")
    page.click("text=Hentikan")
    page.wait_for_selector("text=Simulasi dihentikan")
    assert page.evaluate("document.body.scrollWidth <= innerWidth && document.querySelector('.bar').scrollWidth <= innerWidth")
