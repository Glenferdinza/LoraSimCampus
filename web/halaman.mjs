/* Isi halaman utama. Dipanggil tools/build_web.mjs sekali per bahasa.
   Tiga warna saja: putih, tinta, biru. Susunan mengacu pada pola yang dipakai situs nyata:
   menu rata tepi dengan tautan teks, judul dan tampilan produk di latar terang (Runway)
   https://mobbin.com/sites/sections/a3d53a6f-f985-48b8-9f8b-92d9ac3979b4
   diagram garis tipis dengan satu warna aksen (Exa, metic.)
   https://mobbin.com/sites/sections/0f22b261-04a3-4810-96bd-42e4166926f7
   https://mobbin.com/sites/sections/0f340dd3-ec4c-4acb-a215-51c912ddafc8 */
import { hasil, kampusMalam, sinyal } from "./ilustrasi.mjs";

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const REPO = "https://github.com/Glenferdinza/LoraSimCampus", SF = [7, 8, 9, 10, 11, 12];
const LOGO_GITHUB = '<svg viewBox="0 0 16 16" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>';

export function halaman(T, { kampus, rilis, versi, akar, ukuran, cerita }) {
  const lokal = T.lang === "id" ? "id-ID" : "en-US", angka = (v, d = 1) => v.toLocaleString(lokal, { maximumFractionDigits: d }), satu = v => v.toLocaleString(lokal, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const unduh = f => `${REPO}/releases/download/v${versi}/${f.nama}`, mb = f => `${angka(f.byte / 1e6)} MB`, sim = `${akar}simulator/?lang=${T.lang}`;
  const gambar = (k, alt, kelas) => ["siang", "malam"].map(w_ => { const f = `${k}_${T.lang}${w_ === "malam" ? "_gelap" : ""}.webp`, [w, t] = ukuran[f]; return `<img class="${kelas} ${w_}" src="${akar}gambar/${f}" width="${w}" height="${t}" alt="${esc(alt)}" loading="lazy">`; }).join("");
  const langkah = a => `<ol>${a.map(s => `<li>${esc(s)}</li>`).join("")}</ol>`;
  const baris = (nama, info, url, tombol, f) => `<li><strong>${nama}</strong><p>${info}${f ? `<small>${T.versi} ${versi}, ${mb(f)}</small>` : ""}</p><a class="btn putih" href="${url}">${tombol}</a></li>`;
  const galat = (nama, v, k) => `<div class="galat ${k}"><span>${nama}</span><b>${angka(v)}</b><i style="width:${v / 20 * 100}%"></i></div>`;

  /* angka cerita dihitung mesin simulasi saat build */
  const [dekat, jauh, sf12, ramai] = cerita.babak, isi = { d: angka(jauh.jarak, 0), pdr1: angka(dekat.pdr, 0), pdr2: angka(jauh.pdr, 0), pdr3: angka(sf12.pdr, 0), pdr4: angka(ramai.pdr, 0),
    lama: angka(sf12.udara / jauh.udara, 0), boros: angka(sf12.energi / jauh.energi, 0), tabrak: angka(ramai.jumlahTabrak, 0), kirim: angka(ramai.jumlahKirim, 0) };
  const pasang = s => s.replace(/\{(\w+)\}/g, (_, k) => isi[k]);

  /* di HP angkanya berganti bersama teks babaknya, tidak memakai papan yang berganti-ganti */
  const angkaHp = b => `<div class="angka" aria-hidden="true"><p class="besar"><b>${angka(b.pdr, 0)}%</b> <span>${b.n > 1 ? T.hudRata : T.hudSampai}</span></p><div class="batang"><i style="width:${b.pdr.toFixed(1)}%"></i></div><dl>${[[T.hudSf, `SF${b.sf}`], [T.hudUdara, `${angka(b.udara, 0)} ms`], [T.hudEnergi, `${angka(b.energi, 0)} mJ`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></div>`;

  /* nasib transmisi per node, dari skenario empat node di cerita */
  const nasib = [...ramai.node].sort((a, b) => a.jarak - b.jarak).map(n => `<div class="nasib tumbuh"><span>${n.jarak} m</span><div>${[["ok", n.sampai], ["tb", n.tabrak], ["hl", 100 - n.sampai - n.tabrak]].map(([k, v]) => `<i class="${k}" style="width:${v.toFixed(2)}%">${v >= 9 ? angka(v, 0) + "%" : ""}</i>`).join("")}</div></div>`).join("");
  /* PDR terhadap jumlah node, jaraknya sama semua */
  const gx = n => 46 + (n - 1) / 7 * 470, gy = p => 16 + (1 - p / 100) * 230, garis = (a, k) => `<path class="alur ${k}" pathLength="1" d="M${a.map((p, i) => `${gx(i + 1).toFixed(1)} ${gy(p).toFixed(1)}`).join("L")}"/>`;
  const [lepas, tegas] = cerita.jumlah, ujung = (a, k, s, n, dx, dy) => `<circle class="${k}" cx="${gx(8)}" cy="${gy(a[7])}" r="5"/><text class="nama" x="${gx(8) + 12}" y="${gy(a[7]) + 5}">${angka(a[7], 0)}%</text><text class="nama" x="${gx(n) + dx}" y="${gy(a[n - 1]) + dy}"${dx < 0 ? ' text-anchor="end"' : ""}>${s}</text>`;
  const grafikJumlah = `<svg class="garis tumbuh" viewBox="0 0 572 296" role="img" aria-label="${esc(T.altJumlah)}">${[0, 50, 100].map(p => `<path class="kisi" d="M46 ${gy(p)}H516"/><text x="36" y="${gy(p) + 5}" text-anchor="end">${p}</text>`).join("")}${lepas.map((_, i) => `<text x="${gx(i + 1)}" y="270" text-anchor="middle">${i + 1}</text>`).join("")}<text x="516" y="292" text-anchor="end">${T.sumbuNode}</text>${garis(lepas, "lp")}${garis(tegas, "tg")}${ujung(lepas, "lp", "Unconfirmed", 3, -2, 26)}${ujung(tegas, "tg", "Confirmed", 4, 8, -8)}</svg>`;

  /* titik ukur: satu lingkaran per jarak, posisinya untuk keenam SF */
  const jarak = [...new Set(kampus.links.map(l => l.jarak_m))].sort((a, b) => a - b);
  const titik = jarak.map(d => { let akhir; const o = {}, l = Object.fromEntries(kampus.links.filter(x => x.jarak_m === d).map(x => [x.sf, x])); for (const s of SF) if (l[s]) akhir ??= l[s];
    for (const s of SF) { const x = l[s] || akhir; if (l[s]) akhir = l[s]; o[s] = [Math.round((1 - x.pdr) * 1000) / 10, T.titik.replace("{d}", angka(d)).replace("{p}", angka(x.pdr * 100)).replace("{n}", x.paket)]; } return o; });
  const kisi = [0, 25, 50, 75, 100].map(p => `<b style="top:${100 - p}%">${p}</b>`).join("") + [0, 100, 200, 300].map(d => `<em style="left:${d / 3}%">${d}</em>`).join("");
  const ringkas = ({ node, ...b }) => b, data = { lokal, babak: [dekat, ...cerita.babak].map(ringkas), lain: ramai.node.slice(1).map(n => n.jarak), kurva: cerita.kurva, titik, teks: { sampai: T.hudSampai, rata: T.hudRata } };

  return `<!DOCTYPE html>
<html lang="${T.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>LoRa Campus Simulator</title>
<meta name="description" content="${esc(T.deskripsi)}">
<meta name="theme-color" content="#ffffff" data-terang="#ffffff" data-gelap="#14202e">
<script src="${akar}tema.js"></script>
<link rel="icon" href="${akar}ikon.svg" type="image/svg+xml">
<link rel="preload" href="${akar}font/schibsted-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${akar}web.css">
<script>document.documentElement.classList.add("js")</script>
</head>
<body>
<header class="kop"><div class="lebar">
  <a class="merek" href="./">LoRa Campus<span> Simulator</span></a>
  <nav><a href="#fitur">${T.navFitur}</a><a href="#ukur">${T.navModel}</a><a href="#uji">${T.navUji}</a><a href="#unduh">${T.navUnduh}</a></nav>
  <a class="bahasa" href="${T.lain}" lang="${T.lainLang}" hreflang="${T.lainLang}">${T.lainNama}</a>
  <button class="tema" id="b-tema" type="button" data-gelap="${esc(T.keGelap)}" data-terang="${esc(T.keTerang)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="bulan" d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/><path class="matahari" d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg></button>
</div></header>
<main>
<section class="cerita" id="cerita"><div class="panggung">
  <canvas id="adegan" role="img" aria-label="${esc(T.altAdegan)}"></canvas>
  <div class="kolom">
    <div class="babak buka"><h1>${T.judul}</h1><p>${T.intro}</p><div class="tombol"><a class="btn biru" href="${sim}">${T.buka}</a><a class="btn" href="#unduh">${T.unduh}</a></div></div>
    <div class="babakan">${T.babak.map(([a, b], i) => `<div class="babak"><h2>${pasang(a)}</h2><p>${pasang(b)}</p>${angkaHp(cerita.babak[i])}</div>`).join("\n    ")}</div>
    <div class="papan" id="papan" aria-hidden="true"><p class="besar"><b><span id="n-pdr">${angka(dekat.pdr, 0)}</span>%</b> <span id="n-ketpdr">${T.hudSampai}</span></p>
      <div id="seratus">${"<i></i>".repeat(100)}</div>
      <dl><div><dt>${T.hudJarak}</dt><dd id="n-jarak"></dd></div><div><dt>${T.hudSf}</dt><dd id="n-sf"></dd></div><div><dt>${T.hudUdara}</dt><dd id="n-udara"></dd></div><div><dt>${T.hudEnergi}</dt><dd id="n-energi"></dd></div></dl></div>
  </div>
</div></section>
<p class="lebar ket sumber">${T.sumber}</p>

<div class="lebar">${sinyal}</div>

<section class="lebar layar" id="layar">
  <div class="pengantar"><h2>${T.judulLayar}</h2><p>${T.ketLayar}</p></div>
  <div class="bingkai">${gambar("desktop", T.altDesktop, "jendela")}${gambar("hasil", T.altHpHasil, "ponsel")}</div>
</section>

<section class="lebar" id="fitur">
  <article class="rekom"><div><h2>${T.rekom[0]}</h2><p>${T.rekom[1]}</p></div>
    <div><table><thead><tr><th scope="col">${T.hudJarak}</th><th scope="col">SF</th><th scope="col">PDR</th><th scope="col">${T.hudEnergi}</th></tr></thead><tbody>${cerita.rekom.node.map(n => `<tr><td>${n.jarak_m} m</td><td><b>SF${n.sf}</b>${n.cukup ? "" : `<small>${T.bawah}</small>`}</td><td>${satu(n.pdr)}%</td><td>${satu(n.e)} mJ</td></tr>`).join("")}</tbody></table>
    <p class="ket">${T.rekom[2].replace("{t}", cerita.rekom.target).replace("{mae}", angka(kampus.mae_pdr_lolo))}</p></div></article>
  <div class="dua">
    <article><h3>${T.sebab[0]}</h3><p>${T.sebab[1]}</p><p class="kunci"><span class="ok">${T.kunci[0]}</span><span class="tb">${T.kunci[1]}</span><span class="hl">${T.kunci[2]}</span></p>${nasib}<p class="ket">${T.sebab[2]}</p></article>
    <article><h3>${T.jumlah[0]}</h3><p>${T.jumlah[1]}</p><p class="sumbu">${T.sumbuY}</p>${grafikJumlah}<p class="ket">${T.jumlah[2]}</p></article>
  </div>
  <dl class="keluar">${T.keluar.map(([a, b], i) => `<div>${hasil[i]}<dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>
</section>

<section class="ukur" id="ukur"><div class="paku"><div class="lebar">
  <div class="pengantar"><h2>${T.judulGrafik}</h2><p>${T.kampusInfo}</p></div>
  <div class="alat"><p class="sumbu">${T.sumbuPdr} <strong id="sf-besar" aria-live="polite">SF7</strong> (%)</p><div class="pilih" id="pilih-sf" role="group" aria-label="Spreading factor">${SF.map(s => `<button type="button" aria-pressed="${s === 7}">SF${s}</button>`).join("")}</div></div>
  <div class="bagan" id="titik" role="img" aria-label="${T.judulGrafik}">${kisi}${titik.map((o, i) => `<i style="left:${(jarak[i] / 3).toFixed(2)}%;top:${o[7][0]}%" title="${esc(o[7][1])}"></i>`).join("")}</div>
  <p class="sumbu kanan">${T.sumbuX}</p>
  <p class="ket">${T.ketGrafik}</p>
</div></div></section>

<section class="lebar" id="uji">
  <div class="pengantar"><h2>${T.judulUji}</h2><p>${T.beda}</p></div>
  <div class="dua">
    <div><h3>${T.judulGalat}</h3><div class="tumbuh">${galat(T.teori, kampus.mae_pdr_teori, "ok")}${galat(T.kampus, kampus.mae_pdr_lolo, "ok")}${galat(T.logDistance, kampus.mae_pdr_log_distance, "tb")}</div><p class="ket">${T.ketGalat}</p></div>
    <div><h3>${T.judulCocok}</h3><ul class="cocok">${T.uji.map(([a, b]) => `<li><strong>${angka(a, 0)}</strong><span>${b}</span></li>`).join("")}</ul></div>
  </div>
</section>

${kampusMalam}
<section class="unduh" id="unduh"><div class="lebar">
  <h2>${T.judulUnduh}</h2>
  <ul class="perangkat">
    ${baris(T.browser, T.browserInfo, sim, T.browserTombol)}
    ${baris("Windows", T.windowsInfo, unduh(rilis.exe), T.windowsTombol, rilis.exe)}
    ${baris("Android", T.androidInfo, unduh(rilis.apk), T.androidTombol, rilis.apk)}
  </ul>
  <div class="dua">
    <div><details><summary>${T.judulPasang}</summary><p>${T.pasangInfo}</p><h3>Windows</h3>${langkah(T.pasangWin)}<h3>Android</h3>${langkah(T.pasangAnd)}</details>
    <details><summary>${T.cekSha}</summary>
      <dl><dt>${rilis.exe.nama}</dt><dd><code>${rilis.exe.sha256}</code></dd><dt>${rilis.apk.nama}</dt><dd><code>${rilis.apk.sha256}</code></dd></dl>
      <p>${T.cekWin}</p><pre>Get-FileHash ${rilis.exe.nama}</pre></details></div>
    <div id="panduan"><h3>${T.judulPanduan}</h3><p>${T.panduanInfo}</p><p class="berkas"><a href="${akar}simulator/panduan_${T.lang}.pdf">${T.panduanWin}</a><a href="${akar}simulator/hp/panduan_${T.lang}.pdf">${T.panduanAnd}</a></p></div>
  </div>
</div></section>
</main>
<footer><div class="lebar"><p>${T.kredit}</p><a class="github" href="${REPO}" aria-label="${T.kode}" title="${T.kode}">${LOGO_GITHUB}</a></div></footer>
<script type="application/json" id="data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script src="${akar}gerak.js"></script>
</body>
</html>
`;
}
