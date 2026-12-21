"""Buat icon.ico (gelombang chirp LoRa) dan version.txt. Hanya memakai pustaka bawaan.

Bentuknya sama dengan web/ikon.svg dan android/res/drawable/ikon_depan.xml.
"""
import bisect
import math
import os
import struct
import sys
import zlib

DIR = os.path.dirname(os.path.abspath(__file__))
BIRU, PUTIH = (23, 87, 172), (255, 255, 255)
TEBAL = 19


def gelombang():
    """Titik-titik garis tengah: empat setengah gelombang yang makin rapat, dalam koordinat 0..256."""
    x, s, out = 42, -1, []
    for w in (62, 46, 36, 28):
        X, Y = (x, x + .36 * w, x + .64 * w, x + w), (128, 128 + 70 * s, 128 + 70 * s, 128)
        for i in range(1 if out else 0, 25):
            t = i / 24
            b = ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3)
            out.append((sum(p * q for p, q in zip(X, b)), sum(p * q for p, q in zip(Y, b))))
        x, s = x + w, -s
    return out


def jarak(x, y, p, q):
    """Jarak titik ke ruas garis p-q."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    t = min(1, max(0, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - p[0] - t * dx, y - p[1] - t * dy)


GARIS = gelombang()
SUMBU_X = [p[0] for p in GARIS]


def warna(x, y):
    """Warna di koordinat 0..256, atau None kalau transparan."""
    r = 52
    cx, cy = min(max(x, r), 256 - r), min(max(y, r), 256 - r)
    if math.hypot(x - cx, y - cy) > r:
        return None
    if not 50 < y < 206:
        return BIRU
    dekat = GARIS[max(0, bisect.bisect(SUMBU_X, x - 10) - 1):bisect.bisect(SUMBU_X, x + 10) + 1]
    return PUTIH if any(jarak(x, y, p, q) <= TEBAL / 2 for p, q in zip(dekat, dekat[1:])) else BIRU


def png(n, k=4):
    baris = b""
    for y in range(n):
        baris += b"\0"
        for x in range(n):
            s = [warna((x + (i + .5) / k) * 256 / n, (y + (j + .5) / k) * 256 / n) for i in range(k) for j in range(k)]
            ada = [c for c in s if c]
            rgb = [round(sum(c[q] for c in ada) / len(ada)) for q in range(3)] if ada else [0, 0, 0]
            baris += bytes(rgb + [round(255 * len(ada) / len(s))])

    def bagian(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return (b"\x89PNG\r\n\x1a\n" + bagian(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 6, 0, 0, 0))
            + bagian(b"IDAT", zlib.compress(baris, 9)) + bagian(b"IEND", b""))


def main(versi):
    ukuran = [16, 24, 32, 48, 64, 256]
    isi = [png(n) for n in ukuran]
    kepala, ofs = struct.pack("<HHH", 0, 1, len(ukuran)), 6 + 16 * len(ukuran)
    for n, d in zip(ukuran, isi):
        kepala += struct.pack("<BBBBHHII", n % 256, n % 256, 0, 0, 1, 32, len(d), ofs)
        ofs += len(d)
    with open(os.path.join(DIR, "icon.ico"), "wb") as f:
        f.write(kepala + b"".join(isi))
    v = tuple(int(x) for x in versi.split(".")) + (0,)
    teks = {"CompanyName": "Glenferdinza", "FileDescription": "LoRa Campus Simulator", "FileVersion": versi,
            "ProductName": "LoRa Campus Simulator", "ProductVersion": versi, "OriginalFilename": "LoRaCampusSimulator.exe"}
    with open(os.path.join(DIR, "version.txt"), "w", encoding="utf-8") as f:
        f.write("VSVersionInfo(ffi=FixedFileInfo(filevers=%r, prodvers=%r), kids=[StringFileInfo([StringTable('040904B0', [%s])]),"
                " VarFileInfo([VarStruct('Translation', [1033, 1200])])])\n"
                % (v, v, ", ".join("StringStruct(%r, %r)" % kv for kv in teks.items())))


if __name__ == "__main__":
    main(sys.argv[1])
