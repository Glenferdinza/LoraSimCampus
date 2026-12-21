/* Isi halaman utama. Dipanggil tools/build_web.mjs sekali per bahasa.
   Susunan mengacu pada pola yang dipakai situs nyata:
   satu warna penuh layar yang berganti saat digulir (KODE Immersive)
   https://mobbin.com/sites/sections/9e9698c5-fa1a-4103-afd4-dd4bb1fbf82a
   judul besar dengan gambar geometris datar (Figma)
   https://mobbin.com/sites/sections/199259c8-fe79-4eb8-8487-77464c455ebb
   daftar unduhan per perangkat dengan satu tombol di kanan (Linear)
   https://mobbin.com/sites/sections/b99fe27f-0826-490b-8dee-8fb256bfc740 */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const REPO = "https://github.com/Glenferdinza/LoraSimCampus", SF = [7, 8, 9, 10, 11, 12];

export function halaman(T, { kampus, rilis, versi, akar, ukuran, cerita }) {
  const lokal = T.lang === "id" ? "id-ID" : "en-US", angka = (v, d = 1) => v.toLocaleString(lokal, { maximumFractionDigits: d });
  const unduh = f => `${REPO}/releases/download/v${versi}/${f.nama}`, mb = f => `${angka(f.byte / 1e6)} MB`, sim = `${akar}simulator/?lang=${T.lang}`;
  const gambar = (k, alt, kelas = "", tunda = true) => { const f = `${k}_${T.lang}.webp`, [w, t] = ukuran[f]; return `<img${kelas && ` class="${kelas}"`} src="${akar}gambar/${f}" width="${w}" height="${t}" alt="${esc(alt)}"${tunda ? ' loading="lazy"' : ""}>`; };
  const langkah = a => `<ol>${a.map(s => `<li>${esc(s)}</li>`).join("")}</ol>`;
  const baris = (nama, info, url, tombol, f) => `<li><a href="${url}"><strong>${nama}</strong><span>${info}</span><b>${tombol}${f ? `<small>${T.versi} ${versi}, ${mb(f)}</small>` : ""}</b></a></li>`;
  const batang = (nama, v) => `<div class="batang"><span>${nama}</span><div><i style="width:${v / 20 * 100}%"></i></div><b>${angka(v)}</b></div>`;

  /* angka cerita dihitung mesin simulasi saat build */
  const [dekat, jauh, sf12, ramai] = cerita.babak, isi = { d: angka(jauh.jarak, 0), pdr1: angka(dekat.pdr, 0), pdr2: angka(jauh.pdr, 0), pdr3: angka(sf12.pdr, 0), pdr4: angka(ramai.pdr, 0),
    lama: angka(sf12.udara / jauh.udara, 0), boros: angka(sf12.energi / jauh.energi, 0), tabrak: angka(ramai.jumlahTabrak, 0), kirim: angka(ramai.jumlahKirim, 0) };
  const pasang = s => s.replace(/\{(\w+)\}/g, (_, k) => isi[k]);

  /* titik ukur: satu lingkaran per jarak, posisinya untuk keenam SF */
  const jarak = [...new Set(kampus.links.map(l => l.jarak_m))].sort((a, b) => a - b);
  const titik = jarak.map(d => { let akhir; const o = {}, l = Object.fromEntries(kampus.links.filter(x => x.jarak_m === d).map(x => [x.sf, x])); for (const s of SF) if (l[s]) akhir ??= l[s];
    for (const s of SF) { const x = l[s] || akhir; if (l[s]) akhir = l[s]; o[s] = [Math.round((1 - x.pdr) * 1000) / 10, T.titik.replace("{d}", angka(d)).replace("{p}", angka(x.pdr * 100)).replace("{n}", x.paket)]; } return o; });
  const kisi = [0, 25, 50, 75, 100].map(p => `<b style="top:${100 - p}%">${p}</b>`).join("") + [0, 100, 200, 300].map(d => `<em style="left:${d / 3}%">${d}</em>`).join("");
  const data = { lokal, babak: [dekat, ...cerita.babak], kurva: cerita.kurva, titik, teks: { sampai: T.hudSampai, rata: T.hudRata } };

  return `<!DOCTYPE html>
<html lang="${T.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>LoRa Campus Simulator</title>
<meta name="description" content="${esc(T.deskripsi)}">
<meta name="theme-color" content="#1757ac">
<link rel="icon" href="${akar}ikon.svg" type="image/svg+xml">
<link rel="preload" href="${akar}font/schibsted-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${akar}web.css">
<script>document.documentElement.classList.add("js")</script>
</head>
<body>
<header class="kop">
  <a class="merek" href="./"><img src="${akar}ikon.svg" alt="" width="32" height="32"><span>LoRa Campus<i> Simulator</i></span></a>
  <nav><a href="#fitur">${T.navFitur}</a><a href="#ukur">${T.navModel}</a><a href="#uji">${T.navUji}</a></nav>
  <a class="bahasa" href="${T.lain}" lang="${T.lainLang}" hreflang="${T.lainLang}" title="${T.lainNama}">${T.lainLang.toUpperCase()}</a>
  <a class="ke-unduh" href="#unduh">${T.navUnduh}</a>
</header>
<main>
<section class="cerita" id="cerita"><div class="panggung">
  <canvas id="adegan" role="img" aria-label="${esc(T.altAdegan)}"></canvas>
  <div class="babak buka"><h1>${T.judul}</h1><div class="bawah"><p>${T.intro}</p><div class="tombol"><a class="btn putih" href="${sim}">${T.buka}</a><a class="btn garis" href="#unduh">${T.unduh}</a></div></div></div>
  ${T.babak.map(([a, b]) => `<div class="babak"><h2>${pasang(a)}</h2><p>${pasang(b)}</p></div>`).join("\n  ")}
  <div class="papan" id="papan" aria-hidden="true"><p class="besar"><span id="n-pdr">${angka(dekat.pdr, 0)}</span>%</p><p class="ketpdr" id="n-ketpdr">${T.hudSampai}</p>
    <dl><div><dt>${T.hudJarak}</dt><dd id="n-jarak"></dd></div><div><dt>${T.hudSf}</dt><dd id="n-sf"></dd></div><div><dt>${T.hudUdara}</dt><dd id="n-udara"></dd></div><div><dt>${T.hudEnergi}</dt><dd id="n-energi"></dd></div></dl></div>
</div></section>
<p class="sumber">${T.sumber}</p>

<section class="layar" id="layar">
  <h2 class="naik">${T.judulLayar}</h2>
  <div class="bingkai">${gambar("desktop", T.altDesktop, "jendela", false)}${gambar("hasil", T.altHpHasil, "ponsel", false)}</div>
</section>

<section class="lebar" id="fitur">
  <h2 class="naik">${T.judulKeluar}</h2>
  <div class="tumpuk">${T.panel.map(([k, a, b, alt]) => `<article><div class="p-${k}"><div><h3>${a}</h3><p>${b}</p></div>${gambar(k, alt)}</div></article>`).join("")}</div>
  <p class="ket">${T.ketPanel}</p>
  <dl class="keluar">${T.keluar.map(([a, b]) => `<div class="naik"><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>
</section>

<section class="ukur" id="ukur"><div class="paku"><div class="lebar">
  <div class="atas"><div><h2>${T.judulGrafik}</h2><p>${T.kampusInfo}</p></div><strong id="sf-besar" aria-live="polite">SF7</strong></div>
  <div class="pilih" id="pilih-sf" role="group" aria-label="Spreading factor">${SF.map(s => `<button type="button" aria-pressed="${s === 7}">SF${s}</button>`).join("")}</div>
  <p class="sumbu">${T.sumbuY}</p>
  <div class="bagan" id="titik" role="img" aria-label="${T.judulGrafik}">${kisi}${titik.map((o, i) => `<i style="left:${(jarak[i] / 3).toFixed(2)}%;top:${o[7][0]}%" title="${esc(o[7][1])}"></i>`).join("")}</div>
  <p class="sumbu kanan">${T.sumbuX}</p>
  <p class="ket">${T.ketGrafik}</p>
</div></div></section>

<section class="lebar galat">
  <div><h2 class="naik">${T.judulGalat}</h2><p>${T.ketGalat}</p></div>
  <div>${batang(T.kampus, kampus.mae_pdr_lolo)}${batang(T.teori, kampus.mae_pdr_teori)}<p class="ket">${T.poin}</p></div>
</section>

<section class="uji" id="uji"><div class="lebar"><h2 class="naik">${T.judulUji}</h2>
  ${T.uji.map(([a, b]) => `<p><strong data-angka="${a}">${angka(a, 0)}</strong><span>${b}</span></p>`).join("")}
  <p class="ket">${T.beda}</p></div></section>

<section class="unduh" id="unduh"><div class="lebar">
  <h2 class="naik">${T.judulUnduh}</h2>
  <ul class="perangkat">
    ${baris(T.browser, T.browserInfo, sim, T.browserTombol)}
    ${baris("Windows", T.windowsInfo, unduh(rilis.exe), T.windowsTombol, rilis.exe)}
    ${baris("Android", T.androidInfo, unduh(rilis.apk), T.androidTombol, rilis.apk)}
  </ul>
  <details><summary>${T.judulPasang}</summary><p>${T.pasangInfo}</p>
    <div class="dua"><div><h3>Windows</h3>${langkah(T.pasangWin)}</div><div><h3>Android</h3>${langkah(T.pasangAnd)}</div></div></details>
  <details><summary>${T.cekSha}</summary>
    <dl><dt>${rilis.exe.nama}</dt><dd><code>${rilis.exe.sha256}</code></dd><dt>${rilis.apk.nama}</dt><dd><code>${rilis.apk.sha256}</code></dd></dl>
    <p>${T.cekWin}</p><pre>Get-FileHash ${rilis.exe.nama}</pre></details>
  <div class="panduan" id="panduan"><div><h3>${T.judulPanduan}</h3><p>${T.panduanInfo}</p></div>
    <div class="tombol"><a class="btn garis" href="${akar}simulator/panduan_${T.lang}.pdf">${T.panduanWin}</a><a class="btn garis" href="${akar}simulator/hp/panduan_${T.lang}.pdf">${T.panduanAnd}</a></div></div>
</div></section>
</main>
<footer><div class="lebar"><p>${T.kredit}</p><p><a href="${REPO}">${T.kode}</a></p></div></footer>
<script type="application/json" id="data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script src="${akar}gerak.js"></script>
</body>
</html>
`;
}
