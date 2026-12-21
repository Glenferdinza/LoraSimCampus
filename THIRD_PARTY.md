# Karya pihak ketiga / Third-party work

## LoRaSim 0.2.1

- Copyright 2016 Thiemo Voigt (thiemo@sics.se) dan Martin Bor (m.bor@lancaster.ac.uk)
- Sumber: https://www.lancaster.ac.uk/scc/sites/lora/lorasim.html
- Lisensi: Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/
- Rujukan: M. Bor, U. Roedig, T. Voigt, J. Alonso, "Do LoRa Low-Power Wide-Area Networks Scale?", MSWiM 2016, https://doi.org/10.1145/2988287.2989163

`app/engine.py` dan `android/www/mesin.js` diturunkan dari LoRaSim dan **sudah diubah**: port ke Python 3, posisi node tetap, trafik periodik,
kanal AS923, uplink confirmed dengan ACK dan gateway half-duplex, shadowing, SNR, statistik, dan model data ukur kampus.
`tests/lorasim_asli/loraDir.py` adalah berkas LoRaSim yang hanya diubah supaya jalan di Python 3 (print dan input), dipakai sebagai pembanding tes.
Pembuat LoRaSim tidak terlibat dalam dan tidak mendukung aplikasi ini.

## Pustaka Python yang ikut dalam installer Windows

| Pustaka | Lisensi |
|---|---|
| Python | PSF License |
| SimPy | MIT |
| pywebview | BSD 3-Clause |
| pythonnet, clr_loader | MIT |
| bottle | MIT |
| proxy_tools | MIT |
| typing_extensions | PSF License |
| cffi, pycparser | MIT, BSD 3-Clause |
| PyInstaller bootloader | GPL 2.0 dengan pengecualian untuk aplikasi yang dibundel |
| Microsoft WebView2 SDK | BSD 3-Clause |

## Huruf di situs

Schibsted Grotesk, SIL Open Font License 1.1. Teks lisensinya ada di `web/font/OFL.txt`.
