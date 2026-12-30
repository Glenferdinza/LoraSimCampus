# LoRa Campus Simulator

Aplikasi Windows, Android, dan browser untuk mensimulasikan jaringan LoRaWAN kecil: 1 sampai 8 node ke satu gateway. Hasilnya PDR, tabrakan paket, RSSI, SNR, dan energi.

## Dua model sinyal

| Model | Sumber |
|---|---|
| Teori | Rumus path loss sesuai medan, shadowing, dan tabel sensitivitas |
| Data kampus | Ringkasan drive test LoRa di sebuah kampus: 26 jarak (24,7 sampai 288 m), SF7 sampai SF12, 17 dBm |

Ketepatannya diuji dengan menyembunyikan satu lokasi ukur, lalu menebak PDR-nya dari lokasi lain:

| Cara menebak | Rata-rata galat PDR |
|---|---|
| Weissberger dengan koreksi lokasi (bawaan mode Teori) | 10,2 poin persen |
| Mode Data kampus | 11,7 poin persen |
| Log-distance tanpa kalibrasi (bawaan sampai versi 1.0.2) | 18,1 poin persen |

Selisih Weissberger dengan mode Data kampus kecil, dan semuanya diuji di satu kampus. Lokasi lain perlu kalibrasi sendiri.

## Rumus path loss dan kalibrasi

Mode Teori punya sepuluh rumus: Weissberger, vegetasi ITU awal, Okumura-Hata kota dan suburban, tiga varian ITU-R P.1411, dua sinar, ruang bebas, dan log-distance. Pilihan Medan mengisi rumus, koreksi lokasi, dan sigma sekaligus. Hanya "Kampus dengan pohon" yang sudah dikalibrasi, pada jarak 25 sampai 288 m.

Untuk lokasi lain, buka tab Data lapangan, pilih Kalibrasi path loss, lalu masukkan CSV pengukuran. Aplikasi mencocokkan semua rumus, mengurutkannya dari galat terkecil, dan memasang yang dipilih. Tegangan, arus TX, dan arus RX bisa diisi sendiri di bagian Energi.

Setelan awal mode kampus mengikuti firmware drive test: LoRa tanpa LoRaWAN, 915 MHz satu kanal, BW 125 kHz, CR 4/5, 17 dBm, paket 32 byte, jeda 5 detik, satu node aktif.

Repo ini hanya memuat angka ringkasan per jarak dan SF. Data mentah, nama lokasi, dan koordinat tidak disertakan.

## Kecocokan dengan LoRaSim

`tests/test_lorasim_asli.py` membandingkan mesin ini dengan kode LoRaSim 0.2.1 (`tests/lorasim_asli/loraDir.py`):

- airtime sama persis untuk 17.424 kombinasi SF, BW, CR, dan payload;
- tabel sensitivitas, tabel arus, path loss, dan rumus energi sama;
- setiap paket yang diputar ulang lewat `checkcollision()` asli mendapat status tabrakan yang sama.

Yang sengaja berbeda: trafik periodik, shadowing, kanal AS923, RX window, dan ACK. LoRaSim tidak punya bagian itu.
Energi bawaan memakai nilai LoRaSim (44 mA pada 14 dBm, 3,0 V). Pilih "Firmware node" di bagian Energi untuk 60 mA dan 3,3 V, atau "Isi sendiri" untuk modul lain. Medan "Parameter asli LoRaSim" mengembalikan path loss seperti LoRaSim.

## Memasang di Windows

Unduh `LoRaCampusSimulator-Setup-x.y.z.exe` dari halaman Releases, lalu jalankan. Tidak perlu Python atau hak admin. Butuh Windows 10 (1809) atau lebih baru, 64-bit.

Installer belum ditandatangani secara digital, jadi Windows SmartScreen bisa menampilkan peringatan. Cocokkan SHA256 file dengan yang tertulis di halaman Releases sebelum memilih "Run anyway".

Hasil simulasi disimpan di `Documents\LoRa Campus Simulator`, satu folder per simulasi.

## Memasang di Android

Unduh `LoRaCampusSimulator-x.y.z.apk` dari halaman Releases di HP, lalu ketuk file itu. Butuh Android 8 atau lebih baru. Android akan meminta izin memasang aplikasi dari luar Play Store.

Aplikasi Android tidak meminta izin apa pun dan tidak memakai internet. Mesinnya ditulis ulang ke JavaScript (`android/www/mesin.js`) dengan pembangkit angka acak yang sama. `tests/test_mesin_hp.py` menjalankan 48 jaringan acak di kedua mesin dan membandingkan semua file CSV sampai ke baris paketnya.

## Situs dan versi browser

Situsnya statis: halaman utama (Indonesia dan Inggris) dan simulator di `/simulator/`, yang memilih tampilan desktop atau HP menurut lebar layar. Mesinnya `android/www/mesin.js`, sama dengan versi Android.

```powershell
node tools\build_web.mjs            # hasil di build/web
node tools\build_web.mjs --rilis    # catat ukuran dan SHA256 dari dist/ setiap ada versi baru
```

Situs utama: https://lorasimcampus.vercel.app. Vercel membangun dan menerbitkannya sendiri setiap ada push ke `main`, dengan setelan di `vercel.json`.

Cadangannya di Cloudflare Workers: https://lora-campus-simulator.mochicat-app.workers.dev. Setelannya di `wrangler.jsonc`, header di `web/_headers`. Cadangan ini tidak ikut berubah saat push, jadi jalankan perintah ini setiap ada versi baru:

```powershell
npx wrangler deploy
```

Tombol unduh mengarah ke GitHub Releases dengan tag sesuai nomor versi, misalnya `v1.1.0`. Supaya tombolnya tidak rusak saat Vercel memperbarui situs, urutan merilis versi baru:

1. Push commit versi baru ke branch lain, bukan `main`.
2. Buat rilis di GitHub dengan tag dari branch itu, lalu unggah file `.exe` dan `.apk` dari `dist/` tanpa mengganti namanya.
3. Gabungkan branch itu ke `main`.

## Buku panduan

Tombol `?` di aplikasi membuka buku panduan dan bisa mengunduhnya sebagai PDF. Sumbernya file Word di `docs/`, terpisah untuk Windows dan Android. Setelah mengeditnya, jalankan `python tools\build_handbook.py` (butuh Microsoft Word) supaya PDF dan isi di aplikasi ikut berubah.

## Pengembangan

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m app.main                  # buka aplikasi
.venv\Scripts\python tools\dev_server.py          # atau di browser: http://127.0.0.1:8765/index.html?dev
.venv\Scripts\python -m pytest -q                 # tes mesin, API, dan tampilan (tampilan memakai Edge)
pwsh packaging\build.ps1                          # installer ke folder dist (butuh Inno Setup 6)
.venv\Scripts\python tools\build_apk.py             # APK ke folder dist (butuh Android SDK 35 dan JDK 17)
```

| Folder | Isi |
|---|---|
| `app/engine.py` | Mesin simulasi, turunan LoRaSim |
| `app/propagasi.py` | Rumus path loss |
| `app/rekomendasi.py` | SF paling hemat energi per jarak |
| `app/campus.py`, `app/data/` | Model dan ringkasan data kampus |
| `app/compare.py` | Perbandingan dan kalibrasi dari CSV pengukuran |
| `app/ui/` | Tampilan (HTML, CSS, JavaScript tanpa pustaka luar) |
| `android/www/` | Tampilan dan mesin versi HP. `i18n.js`, `charts.js`, dan `inti.js` diambil dari `app/ui/` |
| `web/` | Halaman utama situs, teksnya (`teks.json`), dan penyesuaian simulator untuk browser |
| `android/java/` | Pembungkus Android: simpan file, cetak, tombol kembali |
| `tools/build_campus_data.py` | Membuat ringkasan data dari paket drive test |

Perubahan rumus di `app/engine.py`, `propagasi.py`, `campus.py`, `scenario.py`, `rekomendasi.py`, atau `compare.py` harus ikut dibuat di `android/www/mesin.js`. Tesnya gagal kalau hasilnya berbeda. Tes ini butuh Node.js.

Kunci tanda tangan APK disimpan di luar repo, di `~/.lora-campus-keys`. Jangan di-commit, dan buat cadangannya: tanpa kunci itu, pembaruan tidak bisa dipasang di atas versi lama.

## Kredit

Mesin simulasi diturunkan dari LoRaSim oleh Thiemo Voigt dan Martin Bor (CC BY 4.0), dengan perubahan. Rincian ada di [THIRD_PARTY.md](THIRD_PARTY.md).
