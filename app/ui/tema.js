/* Tema terang dan gelap, dipakai versi Windows, HP, dan situs. Dimuat di <head> supaya layar tidak sempat berkedip putih.
   Pilihannya "sistem" (bawaan, ikut perangkat), "terang", atau "gelap". */
"use strict";
window.TEMA = (() => {
  const akar = document.documentElement, mq = matchMedia("(prefers-color-scheme: dark)"), A = window.Android;
  const sah = v => v === "terang" || v === "gelap" ? v : "sistem";
  const baca = () => { try { return sah(A ? A.ingatan("tema") : localStorage.getItem("tema")); } catch { return "sistem"; } };
  const perangkatGelap = () => A ? A.gelap() : mq.matches;
  let pilihan = baca();
  const gelap = () => pilihan === "gelap" || (pilihan === "sistem" && perangkatGelap());
  function pasang() {
    const g = gelap();
    akar.dataset.tema = g ? "gelap" : "terang";
    const m = document.querySelector("meta[name=theme-color]"); if (m) m.content = g ? m.dataset.gelap : m.dataset.terang;
    if (A) A.bar(g);
    dispatchEvent(new Event("tema"));
  }
  function simpan(v) {
    pilihan = sah(v); pasang();
    try { if (A) A.ingat("tema", pilihan); else localStorage.setItem("tema", pilihan); } catch { /* penyimpanan diblokir: berlaku sampai halaman ditutup */ }
  }
  mq.addEventListener("change", pasang);
  addEventListener("pageshow", ev => { if (ev.persisted) { pilihan = baca(); pasang(); } });
  // Versi Windows: pilihannya ada di file setelan, jadi halaman disembunyikan sampai pakai() dipanggil
  if (!("tunggu" in akar.dataset)) pasang();
  return {
    pasang, simpan, gelap, get pilihan() { return pilihan; },
    pakai(v) { if (v) pilihan = sah(v); delete akar.dataset.tunggu; pasang(); },
    // Kalau hasilnya sama dengan perangkat, kembali ikut perangkat
    balik() { const g = !gelap(); simpan(g === perangkatGelap() ? "sistem" : g ? "gelap" : "terang"); return pilihan; },
  };
})();
