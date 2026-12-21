"""Buat PDF dan isi tombol "?" dari buku panduan Word di docs/. Jalankan setelah mengedit file Word itu.

python tools/build_handbook.py        (butuh Microsoft Word dan python-docx)

Keluaran versi Windows: app/data/panduan_<bahasa>.pdf, app/ui/panduan.js, app/ui/panduan/*.png
Keluaran versi HP: android/www/panduan_<bahasa>.pdf, android/www/panduan.js, android/www/panduan/*.png
"""
import json
import os
import re
import shutil
import subprocess

from docx import Document
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UI, HP = os.path.join(ROOT, "app", "ui"), os.path.join(ROOT, "android", "www")
# (folder panduan.js dan gambar, folder PDF, file Word per bahasa)
DOCS = [(UI, os.path.join(ROOT, "app", "data"), {"id": "Buku Panduan LoRa Campus Simulator.docx", "en": "LoRa Campus Simulator Handbook.docx"}),
        (HP, HP, {"id": "Buku Panduan LoRa Campus Simulator (Android).docx", "en": "LoRa Campus Simulator Handbook (Android).docx"})]

# Daftar isi diperbarui dan nama pemakai Word dihapus sebelum file disimpan.
WORD = r"""
$ErrorActionPreference = 'Stop'
$w = New-Object -ComObject Word.Application
try {
    $w.Visible = $false; $w.DisplayAlerts = 0
    foreach ($x in ($env:PANDUAN_FILE | ConvertFrom-Json)) {
        $d = $w.Documents.Open($x.docx, $false, $false, $false)
        foreach ($t in $d.TablesOfContents) { $t.Update() }
        $d.RemovePersonalInformation = $true
        $d.Save()
        $d.ExportAsFixedFormat($x.pdf, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1)
        "{0}: {1} halaman" -f (Split-Path $x.pdf -Leaf), $d.ComputeStatistics(2)
        $d.Close($false)
    }
} finally { $w.Quit() }
"""


def potongan(p):
    """Teks paragraf sebagai [[teks, tebal], ...]."""
    out = []
    for r in p.runs:
        if r.text:
            if out and out[-1][1] == bool(r.bold):
                out[-1][0] += r.text
            else:
                out.append([r.text, bool(r.bold)])
    return out


def jenis_daftar(p, doc):
    if p.style.name.startswith("List Bullet"):
        return "ul"
    if p.style.name.startswith("List Number"):
        return "ol"
    pr = p._p.pPr.numPr if p._p.pPr is not None else None
    if pr is None or pr.numId is None or not pr.numId.val:
        return None
    akar = doc.part.numbering_part.element
    a = akar.xpath("w:num[@w:numId='%d']/w:abstractNumId/@w:val" % pr.numId.val)
    f = akar.xpath("w:abstractNum[@w:abstractNumId='%s']/w:lvl[1]/w:numFmt/@w:val" % a[0]) if a else []
    return "ul" if f == ["bullet"] else "ol"


def blok(path, bahasa, folder):
    doc, out, mulai, gambar = Document(path), [], False, None
    for e in doc.element.body:
        if e.tag == qn("w:tbl"):
            if mulai:
                out.append(["table", [[[a for p in c.paragraphs for a in potongan(p)] for c in r.cells] for r in Table(e, doc).rows]])
            continue
        if e.tag != qn("w:p"):
            continue
        p = Paragraph(e, doc)
        gaya, isi = p.style.name, potongan(p)
        if gaya == "Heading 1":
            mulai = True      # judul, versi, dan daftar isi hanya untuk PDF
        if not mulai:
            continue
        for b in e.iter(qn("a:blip")):
            nama = "%s_%d.png" % (bahasa, 1 + sum(x[0] == "img" for x in out))
            img = doc.part.related_parts[b.get(qn("r:embed"))]
            if img.content_type != "image/png":
                raise SystemExit("%s: gambar harus PNG" % path)
            with open(os.path.join(folder, nama), "wb") as f:
                f.write(img.blob)
            cm = next(e.iter(qn("wp:extent"))).get("cx")
            gambar = ["img", nama, {"w": img.image.px_width, "h": img.image.px_height, "cm": round(int(cm) / 360000, 1), "alt": ""}]
            out.append(gambar)
        if not p.text.strip():
            continue
        d = jenis_daftar(p, doc)
        if gaya in ("Heading 1", "Heading 2"):
            out.append(["h" + gaya[-1], p.text.strip()])
        elif gaya == "Caption" and gambar:
            gambar[2]["alt"] = p.text.strip()
        elif d and out[-1][0] == d:
            out[-1][1].append(isi)
        else:
            out.append([d, [isi]] if d else ["p", isi])
    return out


def main():
    daftar = [{"docx": os.path.join(ROOT, "docs", f), "pdf": os.path.join(pdf, "panduan_%s.pdf" % b)} for _, pdf, docs in DOCS for b, f in docs.items()]
    subprocess.run([shutil.which("pwsh") or "powershell", "-NoProfile", "-Command", WORD], check=True, env=dict(os.environ, PANDUAN_FILE=json.dumps(daftar)))
    for ui, _, docs in DOCS:
        folder = os.path.join(ui, "panduan")
        os.makedirs(folder, exist_ok=True)
        for f in os.listdir(folder):
            if re.fullmatch(r"(id|en)_\d+\.png", f):
                os.remove(os.path.join(folder, f))
        isi = {b: blok(os.path.join(ROOT, "docs", f), b, folder) for b, f in docs.items()}
        with open(os.path.join(ui, "panduan.js"), "w", encoding="utf-8", newline="\n") as f:
            f.write("/* Dibuat oleh tools/build_handbook.py dari docs/. Jangan diedit di sini. */\nconst PANDUAN = {\n")
            for b, v in isi.items():
                f.write("%s: [\n%s\n],\n" % (b, ",\n".join(json.dumps(x, ensure_ascii=False) for x in v)))
            f.write("};\n")


if __name__ == "__main__":
    main()
