"""Buat icon.ico (gateway dengan tiga node) dan version.txt. Hanya memakai pustaka bawaan."""
import math
import os
import struct
import sys
import zlib

DIR = os.path.dirname(os.path.abspath(__file__))
BIRU, PUTIH = (23, 87, 172), (255, 255, 255)
NODE = [(50, 90, (244, 114, 48)), (170, 90, (0, 184, 148)), (270, 82, (242, 166, 0))]


def warna(x, y):
    """Warna di koordinat 0..256, atau None kalau transparan."""
    r = 52
    cx, cy = min(max(x, r), 256 - r), min(max(y, r), 256 - r)
    if math.hypot(x - cx, y - cy) > r:
        return None
    for a, d, w in NODE:
        nx, ny = 128 + d * math.cos(math.radians(a)), 128 - d * math.sin(math.radians(a))
        j = math.hypot(x - nx, y - ny)
        if j <= 24:
            return w if j <= 17 else PUTIH
    if abs(x - 128) <= 21 and abs(y - 128) <= 21:
        return PUTIH
    for a, d, _ in NODE:
        ux, uy = math.cos(math.radians(a)), -math.sin(math.radians(a))
        p = (x - 128) * ux + (y - 128) * uy
        if 0 <= p <= d and abs((x - 128) * uy - (y - 128) * ux) <= 5:
            return PUTIH
    return BIRU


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
