/* Penyesuaian simulator untuk browser. Dimuat terakhir, setelah api.js dan tampilan (app.js atau hp.js).
   Yang diubah hanya soal berkas dan teksnya. Rumus dan tampilan tetap milik aplikasi. */
"use strict";
(() => {
const lama = window.apiLokal, hp = !!document.getElementById("nav");
TEKS.id.openFolder = "Unduh data CSV"; TEKS.en.openFolder = "Download CSV data";
TEKS.id.saved = "Diunduh: {p}"; TEKS.en.saved = "Downloaded: {p}";
PANDUAN.id.unshift(["p", [["Kamu memakai versi browser, jadi bagian memasang aplikasi bisa dilewati. File tidak tersimpan otomatis. Ambil datanya lewat tombol unduh di halaman Hasil, lalu cari di folder unduhan browser.", false]]]);
PANDUAN.en.unshift(["p", [["You are using the browser version, so skip the installation chapter. Files are not saved automatically. Use the download button on the Results page, then look in your browser's download folder.", false]]]);

const beres = { ok: true, data: null };          // null: tanpa tombol "Buka", browser punya daftar unduhan sendiri
const unduhData = async () => {
  toast(st.lang === "id" ? "Menyiapkan data" : "Preparing data");
  const r = await lama("simpan_data"); if (!r.ok) return r;
  toast(t("saved", { p: r.data.replace("Download/", "") })); return beres;
};
const GANTI = {
  simpan_data: unduhData, buka_folder: unduhData,
  simpan_panduan(b) {
    const a = document.createElement("a"); a.href = `panduan_${b}.pdf`;
    a.download = b === "en" ? "LoRa Campus Simulator Handbook.pdf" : "Buku Panduan LoRa Campus Simulator.pdf"; a.click();
    return beres;
  },
  async buat_laporan(html) {
    document.getElementById("cetak")?.remove();
    const f = document.createElement("iframe"); f.id = "cetak"; f.tabIndex = -1; f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    await new Promise(ok => { f.onload = ok; f.srcdoc = html; document.body.append(f); });
    const judul = document.title; document.title = t("reportTitle");       // jadi nama file bawaan PDF-nya
    setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); document.title = judul; }, 50);
    return beres;
  },
};
window.apiLokal = async (nama, ...a) => {
  if (!GANTI[nama]) return lama(nama, ...a);
  try { return await GANTI[nama](...a); } catch (e) { console.error(e); return { ok: false, kode: "tak_terduga", param: { pesan: String(e.message || e) } }; }
};

if (hp) return;                                   // hp.js sudah mulai sendiri dan mengingat setelannya
awal().then(() => {
  try {
    const q = JSON.parse(INGAT.baca("skenario")); if (!q) return;
    st.cfg = MESIN.periksa(q.cfg); for (const k in q.simpan) simpan[k] = MESIN.periksa(q.simpan[k]); st.target = q.target;
    paskan(); gambarSemua();
  } catch { /* setelan lama rusak: pakai bawaan */ }
});
addEventListener("pagehide", () => { if (st.cfg) INGAT.tulis("skenario", JSON.stringify({ cfg: st.cfg, simpan, target: st.target })); });
})();
