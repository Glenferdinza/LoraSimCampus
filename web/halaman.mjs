/* Isi halaman utama. Dipanggil tools/build_web.mjs sekali per bahasa.
   Susunan mengacu pada pola yang dipakai situs nyata:
   daftar unduhan per perangkat dengan satu tombol di kanan (Linear, Craft)
   https://mobbin.com/sites/sections/b99fe27f-0826-490b-8dee-8fb256bfc740
   https://mobbin.com/sites/sections/a0b7540c-22d4-479f-830b-eede4bd022b2
   syarat sistem di dekat tombol unduh (Airtable)
   https://mobbin.com/sites/sections/ac0c0032-0b01-4bed-9f1b-c383a7bc2d3e
   panel warna berisi teks dan potongan layar aplikasi (Mixpanel, Framer)
   https://mobbin.com/sites/sections/ec0cf58f-84d6-4167-b5dc-c827f157dd32
   https://mobbin.com/sites/sections/46fa7378-898e-48df-9d50-99ae1373459e
   satu layar HP besar di pembuka (Superpower)
   https://mobbin.com/sites/sections/a66c7229-39c5-4f24-b34c-c09db551575d */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const REPO = "https://github.com/Glenferdinza/LoraSimCampus";

function grafik(links, sf, T, angka) {
  const W = 480, H = 270, L = 44, R = 12, A = 26, B = 46, x = d => L + d / 300 * (W - L - R), y = p => A + (1 - p) * (H - A - B);
  const garis = [0, .25, .5, .75, 1].map(p => `<path class="kisi" d="M${L} ${y(p)}H${W - R}"/><text x="${L - 8}" y="${y(p) + 5}" text-anchor="end">${p * 100}</text>`).join("");
  const tik = [0, 100, 200, 300].map(d => `<text x="${x(d)}" y="${H - B + 20}" text-anchor="${d === 300 ? "end" : "middle"}">${d}</text>`).join("");
  const titik = links.filter(l => l.sf === sf).map(l => `<circle cx="${x(l.jarak_m).toFixed(1)}" cy="${y(l.pdr).toFixed(1)}" r="5.5"><title>${T.titik.replace("{d}", angka(l.jarak_m)).replace("{p}", angka(l.pdr * 100)).replace("{n}", l.paket)}</title></circle>`).join("");
  return `<figure><figcaption>SF${sf}</figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${T.judulGrafik}, SF${sf}"><text x="0" y="12">${T.sumbuY}</text>${garis}${tik}<text x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">${T.sumbuX}</text>${titik}</svg></figure>`;
}

export function halaman(T, { kampus, rilis, versi, akar, ukuran }) {
  const lokal = T.lang === "id" ? "id-ID" : "en-US", angka = (v, d = 1) => v.toLocaleString(lokal, { maximumFractionDigits: d });
  const unduh = f => `${REPO}/releases/download/v${versi}/${f.nama}`, mb = f => `${angka(f.byte / 1e6)} MB`, sim = `${akar}simulator/?lang=${T.lang}`;
  const gambar = (k, alt, kelas = "", tunda = true) => { const f = `${k}_${T.lang}.webp`, [w, t] = ukuran[f]; return `<img${kelas && ` class="${kelas}"`} src="${akar}gambar/${f}" width="${w}" height="${t}" alt="${esc(alt)}"${tunda ? ' loading="lazy"' : ""}>`; };
  const langkah = a => `<ol>${a.map(s => `<li>${esc(s)}</li>`).join("")}</ol>`;
  const baris = (nama, info, url, tombol, f) => `<li><h3>${nama}</h3><p>${info}</p><div class="ambil"><a class="btn${f ? "" : " utama"}" href="${url}">${tombol}</a>${f ? `<small>${T.versi} ${versi}, ${mb(f)}</small>` : ""}</div></li>`;
  const batang = (nama, v) => `<div class="batang"><span>${nama}</span><i style="width:${v / 20 * 100}%"></i><b>${angka(v)}</b></div>`;
  return `<!DOCTYPE html>
<html lang="${T.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>LoRa Campus Simulator</title>
<meta name="description" content="${esc(T.deskripsi)}">
<meta name="theme-color" content="#1757ac">
<link rel="icon" href="${akar}ikon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${akar}web.css">
</head>
<body>
<header class="puncak">
  <div class="lebar kop">
    <a class="merek" href="./"><img src="${akar}ikon.svg" alt="" width="32" height="32">LoRa Campus Simulator</a>
    <nav><a href="#unduh">${T.navUnduh}</a><a href="#model">${T.navModel}</a><a href="#uji">${T.navUji}</a><a href="#panduan">${T.navPanduan}</a></nav>
    <a class="bahasa" href="${T.lain}" lang="${T.lainLang}" hreflang="${T.lainLang}">${T.lainNama}</a>
  </div>
  <div class="lebar buka">
    <h1>${T.judul}</h1>
    <p>${T.intro}</p>
    <div class="tombol"><a class="btn putih" href="${sim}">${T.buka}</a><a class="btn garis" href="#unduh">${T.unduh}</a></div>
  </div>
  <div class="lebar layar">
    ${gambar("desktop", T.altDesktop, "desktop", false)}
    ${gambar("hp", T.altHp, "hp", false)}
    ${gambar("hasil", T.altHpHasil, "besar", false)}
  </div>
</header>
<main>
<section class="lebar" id="unduh">
  <h2>${T.judulUnduh}</h2>
  <p class="sub">${T.infoUnduh}</p>
  <ul class="perangkat">
    ${baris(T.browser, T.browserInfo, sim, T.browserTombol)}
    ${baris("Windows", T.windowsInfo, unduh(rilis.exe), T.windowsTombol, rilis.exe)}
    ${baris("Android", T.androidInfo, unduh(rilis.apk), T.androidTombol, rilis.apk)}
  </ul>
  <div class="pasang">
    <h3>${T.judulPasang}</h3>
    <p>${T.pasangInfo}</p>
    <div class="dua"><div><h4>Windows</h4>${langkah(T.pasangWin)}</div><div><h4>Android</h4>${langkah(T.pasangAnd)}</div></div>
    <details><summary>${T.cekSha}</summary>
      <dl><dt>${rilis.exe.nama}</dt><dd><code>${rilis.exe.sha256}</code></dd><dt>${rilis.apk.nama}</dt><dd><code>${rilis.apk.sha256}</code></dd></dl>
      <p>${T.cekWin}</p><pre>Get-FileHash ${rilis.exe.nama}</pre>
    </details>
  </div>
</section>
<section class="lebar" id="fitur">
  <h2>${T.judulKeluar}</h2>
  <div class="panel">${T.panel.map(([k, a, b, alt]) => `<article class="p-${k}"><div><h3>${a}</h3><p>${b}</p></div>${gambar(k, alt)}</article>`).join("")}</div>
  <p class="ket">${T.ketPanel}</p>
  <dl class="keluar">${T.keluar.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>
</section>
<section class="pita" id="model"><div class="lebar">
  <h2>${T.judulModel}</h2>
  <div class="dua"><div><h3>${T.teori}</h3><p>${T.teoriInfo}</p></div><div><h3>${T.kampus}</h3><p>${T.kampusInfo}</p></div></div>
  <h3 class="jarak">${T.judulGrafik}</h3>
  <div class="dua">${grafik(kampus.links, 7, T, angka)}${grafik(kampus.links, 12, T, angka)}</div>
  <p class="ket">${T.ketGrafik}</p>
  <h3 class="jarak">${T.judulGalat} (${T.poin})</h3>
  <div class="galat">${batang(T.kampus, kampus.mae_pdr_lolo)}${batang(T.teori, kampus.mae_pdr_teori)}</div>
  <p class="ket">${T.ketGalat}</p>
</div></section>
<section class="biru" id="uji"><div class="lebar"><h2>${T.judulUji}</h2>
  <div class="dua uji">${T.uji.map(([a, b]) => `<p><strong>${a}</strong>${b}</p>`).join("")}</div>
  <p class="ket">${T.beda}</p></div></section>
<section class="lebar panduan" id="panduan"><div><h2>${T.judulPanduan}</h2><p class="sub">${T.panduanInfo}</p>
  <div class="tombol"><a class="btn" href="${akar}simulator/panduan_${T.lang}.pdf">${T.panduanWin}</a><a class="btn" href="${akar}simulator/hp/panduan_${T.lang}.pdf">${T.panduanAnd}</a></div></div>
  <div class="lembaran">${gambar("panduan", T.altPanduan)}</div></section>
</main>
<footer><div class="lebar"><p>${T.kredit}</p><p><a href="${REPO}">${T.kode}</a></p></div></footer>
</body>
</html>
`;
}
