/* Gerak halaman utama. Semua mengikuti posisi gulir biasa, tidak membajak roda mouse.
   Tanpa JavaScript halaman tetap terbaca sebagai susunan biasa. Dengan prefers-reduced-motion adegan berganti tanpa gerak. */
"use strict";
(() => {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const D = JSON.parse($("#data").textContent), diam = matchMedia("(prefers-reduced-motion: reduce)").matches;
const batas = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), campur = (a, b, t) => a + (b - a) * t, halus = t => t * t * (3 - 2 * t);
const angka = (v, d = 0) => v.toLocaleString(D.lokal, { minimumFractionDigits: d, maximumFractionDigits: d });
/* Kemajuan sebuah bagian: 0 saat tepi atasnya menyentuh atas layar, 1 saat tepi bawahnya menyentuh bawah layar */
const maju = e => { const r = e.getBoundingClientRect(); return batas(-r.top / Math.max(1, r.height - innerHeight)); };

/* ---------- panggung ---------- */
const kotak = $("#cerita"), kanvas = $("#adegan"), c = kanvas.getContext("2d"), teks = $$(".babak"), papan = $("#papan");
const isi = Object.fromEntries(["pdr", "jarak", "sf", "udara", "energi", "ketpdr"].map(k => [k, $("#n-" + k)]));
const N = teks.length;
const PAL = [
  { bg: "#1757ac", jauh: "#2566bf", dekat: "#0f4387", atap: "#1b5cb3", tanah: "#0b3265", daun: "#00b894", bola: "#f2a600", tiang: "#ffffff", tinta: "#ffffff" },
  { bg: "#a9d3ff", jauh: "#7db8f5", dekat: "#ffffff", atap: "#d7e8fa", tanah: "#1757ac", daun: "#00a383", bola: "#ffd15c", tiang: "#172433", tinta: "#172433" },
  { bg: "#ff8f57", jauh: "#f9753a", dekat: "#ffd9c4", atap: "#ffbf9c", tanah: "#a63a10", daun: "#c94f1c", bola: "#ffe08a", tiang: "#172433", tinta: "#172433" },
  { bg: "#ffc83d", jauh: "#f4b010", dekat: "#fff2c9", atap: "#ffe08a", tanah: "#8f5f00", daun: "#00936f", bola: "#ff7a3d", tiang: "#172433", tinta: "#172433" },
  { bg: "#172433", jauh: "#22344a", dekat: "#30455f", atap: "#3b5371", tanah: "#0b131d", daun: "#0d6b58", bola: "#e4effb", tiang: "#ffffff", tinta: "#ffffff" },
].map(p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16))])));
const WARNA = ["#2a7de1", "#f47230", "#00b894", "#f2a600"];
let W = 0, H = 0, u = 1, q = 0, pal = {}, paket = [], ledak = [], sampai = 0, lalu = 0, berikut = [0, 0, 0, 0], tampak = true, bingkai = 0;
const warna = (a, k = 1) => `rgb(${a[0] | 0} ${a[1] | 0} ${a[2] | 0} / ${k})`;

/* Keadaan adegan di posisi gulir q: antara babak i dan i + 1 */
function keadaan() {
  const i = Math.min(N - 1, Math.floor(q)), j = Math.min(N - 1, i + 1);
  let t = halus(batas((q - i - .45) / .55)); if (diam) t = t > .5 ? 1 : 0;
  const A = D.babak[i], B = D.babak[j], o = {};
  for (const k of ["jarak", "pdr", "udara", "energi", "tabrak"]) o[k] = campur(A[k], B[k], t);
  if (A.sf === B.sf && A.n === B.n && A.jarak !== B.jarak) {          // node bergerak: PDR mengikuti kurva hasil hitungan, bukan garis lurus
    const s = D.kurva, x = o.jarak, m = Math.max(1, s.findIndex(p => p[0] >= x)), [a, b] = [s[m - 1], s[m]];
    const f = batas((x - a[0]) / (b[0] - a[0])); o.pdr = campur(a[1], b[1], f); o.energi = campur(a[2], b[2], f);
  }
  o.sf = t < .5 ? A.sf : B.sf; o.n = t < .5 ? A.n : B.n; o.muncul = campur(A.n > 1 ? 1 : 0, B.n > 1 ? 1 : 0, t);
  o.jauh = batas((o.jarak - 45) / 175); o.t = t; o.i = i; o.j = j;
  o.sapu = batas(t / .7); pal = PAL[o.t > .3 ? j : i];
  return o;
}

const dasar = () => H * (W < 700 ? .9 : .87);
const posX = f => W * campur(W < 700 ? .4 : .34, W < 700 ? .8 : .8, f);
const ujungGw = () => ({ x: W * (W < 700 ? .13 : .12), y: dasar() - 27 * u });
function nodes(o) {
  const y = dasar(), a = [{ x: posX(o.jauh), y, w: 0, s: 1 }];
  if (o.muncul > 0) [[.06, 1], [.55, 2], [1.24, 3]].forEach(([f, w], k) => { const s = halus(batas(o.muncul * 1.8 - k * .3)); if (s > 0) a.push({ x: posX(f), y: y + (k === 2 ? 3 * u : 0), w, s }); });
  return a.map(n => ({ ...n, ux: n.x, uy: n.y - 17 * u * n.s }));
}

function kotakBulat(x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
function gedung(x, w, h, naik, jendela) {
  const y = dasar(), t = h * naik; if (t < 1) return;
  c.fillStyle = warna(pal.dekat); c.fillRect(x, y - t, w, t + 2);
  c.fillStyle = warna(pal.atap); c.fillRect(x + w * .72, y - t, w * .28, t + 2);          // sisi teduh
  c.fillRect(x - w * .04, y - t - 1.4 * u, w * 1.08, 1.4 * u);
  const nx = Math.max(2, Math.round(w * .68 / (4.4 * u))), lx = w * .68 / nx;
  for (let i = 0; i < nx; i++) for (let k = 0; ; k++) {
    const yy = y - t + 3 * u + k * 5 * u; if (yy > y - 5 * u) break;
    c.fillStyle = pal.bg[0] < 60 && (i * 7 + k * 5 + jendela) % 3 ? "#ffc83d" : warna(pal.bg, .85);
    c.fillRect(x + lx * i + lx * .25, yy, lx * .55, 2.6 * u);
  }
}
function pohon(x, s, naik = 1) {
  const y = dasar(), k = s * u * naik; if (k < .1) return;
  c.fillStyle = warna(pal.tanah); c.fillRect(x - .5 * k, y - 6 * k, k, 6 * k + 2);
  c.fillStyle = warna(pal.daun); c.beginPath(); c.ellipse(x, y - 9 * k, 4 * k, 6 * k, 0, 0, 7); c.fill();
  c.fillStyle = warna(pal.tanah, .22); c.beginPath(); c.ellipse(x + 1.2 * k, y - 8.6 * k, 2.6 * k, 5.2 * k, 0, -1.4, 1.6); c.fill();
}
function gateway(denyut) {
  const g = ujungGw(), y = dasar(), l = 7 * u;
  c.strokeStyle = warna(pal.tiang); c.lineWidth = Math.max(2, .8 * u); c.lineCap = c.lineJoin = "round"; c.beginPath();
  const tx = (s, f) => g.x + s * campur(l * .8, 1.6 * u, f), ty = f => campur(y, g.y + 9 * u, f);
  for (const s of [-1, 1]) { c.moveTo(tx(s, 0), ty(0)); c.lineTo(tx(s, 1), ty(1)); }
  for (let k = 0; k < 5; k++) { const a = k / 5, b = (k + 1) / 5, s = k % 2 ? 1 : -1; c.moveTo(tx(s, a), ty(a)); c.lineTo(tx(-s, b), ty(b)); }
  c.moveTo(g.x, g.y + 4 * u); c.lineTo(g.x, g.y - 6 * u); c.stroke();
  c.fillStyle = warna(pal.tiang); kotakBulat(g.x - 4.5 * u, g.y + 2 * u, 9 * u, 7 * u, 1.4 * u);
  c.fillStyle = denyut > 0 ? "#00d6a4" : warna(pal.bg); c.beginPath(); c.arc(g.x, g.y + 5.5 * u, (1.3 + denyut * .8) * u, 0, 7); c.fill();
}
function gambarNode(n) {
  const k = u * n.s; if (k < .05) return;
  c.strokeStyle = warna(pal.tiang); c.lineWidth = Math.max(2, .8 * k); c.beginPath(); c.moveTo(n.x, n.y + 1); c.lineTo(n.x, n.y - 9 * k); c.moveTo(n.x + 2.4 * k, n.y - 12 * k); c.lineTo(n.x + 2.4 * k, n.y - 19 * k); c.stroke();
  c.fillStyle = "#fff"; kotakBulat(n.x - 5 * k, n.y - 14.5 * k, 10 * k, 7.5 * k, 1.6 * k);
  c.fillStyle = WARNA[n.w]; kotakBulat(n.x - 4.2 * k, n.y - 13.7 * k, 8.4 * k, 5.9 * k, 1.1 * k);
  c.fillStyle = "#fff"; c.beginPath(); c.arc(n.x - 1.8 * k, n.y - 10.7 * k, 1 * k, 0, 7); c.fill();
}
function titik(a, b, t) {
  const kx = (a.x + b.x) / 2, ky = Math.min(a.y, b.y) - Math.abs(a.x - b.x) * .1, s = 1 - t;
  return { x: s * s * a.x + 2 * s * t * kx + t * t * b.x, y: s * s * a.y + 2 * s * t * ky + t * t * b.y, r: Math.atan2(2 * s * (ky - a.y) + 2 * t * (b.y - ky), 2 * s * (kx - a.x) + 2 * t * (b.x - kx)) };
}
/* Satu paket digambar sebagai deret busur. SF12 lebih panjang karena paketnya lebih lama di udara. */
function gambarPaket(p, a, b) {
  const garis = p.sf === 12 ? 7 : 3, sela = 4.2 * u / Math.max(60, Math.hypot(a.x - b.x, a.y - b.y));
  c.lineCap = "round";
  for (let k = 0; k < garis; k++) {
    const t = p.t - k * sela; if (t < 0 || t > 1) continue;
    const m = titik(a, b, t), pudar = p.henti && p.t > p.henti - .12 ? batas((p.henti - p.t) / .12) : 1;
    c.strokeStyle = pal.bg[0] > 150 ? warna([23, 36, 51], pudar) : `rgb(255 255 255 / ${pudar})`;
    c.lineWidth = Math.max(2.5, (1.25 - k * .06) * u); c.beginPath(); c.arc(m.x - Math.cos(m.r) * 3 * u, m.y - Math.sin(m.r) * 3 * u, 5 * u, m.r - .75, m.r + .75); c.stroke();
  }
}
function gambarLedak(l) {
  const f = l.umur / l.lama, r = campur(2, l.tabrak ? 9 : 3.2, 1 - (1 - f) ** 3) * u, k = 1 - f * f;
  if (l.tabrak) {
    c.fillStyle = `rgb(244 114 48 / ${k})`; c.beginPath();
    for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832 + .2, d = i % 2 ? r * .5 : r; c.lineTo(l.x + Math.cos(a) * d, l.y + Math.sin(a) * d); } c.fill();
  } else {
    c.strokeStyle = warna(pal.tinta, k); c.lineWidth = Math.max(2.5, 1.1 * u); c.beginPath();
    for (const s of [-1, 1]) { c.moveTo(l.x - 2 * u, l.y - 2 * u * s); c.lineTo(l.x + 2 * u, l.y + 2 * u * s); } c.stroke();
  }
}
function kirim(o, k) {
  const r = Math.random() * 100, tabrak = r > 100 - o.tabrak, hilang = tabrak || r > o.pdr;
  paket.push({ k, sf: o.sf, t: 0, lama: o.sf === 12 ? 2600 : 1250, henti: hilang ? (tabrak ? .72 + Math.random() * .12 : .35 + Math.random() * .4) : 0, tabrak });
}
/* Warna babak baru menyebar sebagai lingkaran dari node, seperti sinyalnya */
function gambar(o) {
  const n = nodes(o)[0];
  pal = PAL[o.i]; dunia(o); if (o.j === o.i || o.sapu <= 0) return;
  pal = PAL[o.j]; c.save(); c.beginPath(); c.arc(n.ux, n.uy, o.sapu * Math.hypot(W, H), 0, 7); c.clip(); dunia(o); c.restore();
}
function dunia(o) {
  const y = dasar(), hp = W < 700;
  c.fillStyle = warna(pal.bg); c.fillRect(0, 0, W, H);
  const rb = (hp ? 16 : 20) * u; c.fillStyle = warna(pal.bola); c.beginPath(); c.arc(W * campur(.93, .56, q / (N - 1)), y - campur(4, 26, Math.sin(q / (N - 1) * 3.14)) * u, rb, 0, 7); c.fill();
  c.fillStyle = warna(pal.jauh);                                       // bukit dan kota jauh, bergeser pelan
  const g = q * -W * .03; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, y - (13 + 6 * Math.sin((x - g) / (28 * u)) + 3 * Math.sin((x - g) / (11 * u))) * u); c.lineTo(W, y); c.fill();
  const p = o.jauh;                                                    // gedung kampus naik saat node menjauh
  const muncul = k => halus(batas(p * 2.2 - k * .4));
  gedung(posX(.12), (hp ? 13 : 17) * u, 23 * u, muncul(0), 1); gedung(posX(.46), (hp ? 10 : 24) * u, 16 * u, muncul(1), 2); if (!hp) gedung(posX(.76), 11 * u, 27 * u, muncul(2), 0);
  pohon(W * .03, 1.15); pohon(W * .225, .9); pohon(posX(.36), .8, muncul(.6)); pohon(posX(.7), 1, muncul(1.4)); pohon(W * .975, 1.2);
  const ns = nodes(o), gw = ujungGw(); gateway(sampai);
  c.fillStyle = warna(pal.tanah); c.fillRect(0, y, W, H - y + 1);
  ns.forEach(gambarNode);
  const b = { x: gw.x + 2 * u, y: gw.y - 5 * u };
  for (const m of paket) { const n = ns[m.k]; if (n) gambarPaket(m, { x: n.ux, y: n.uy }, b); }
  ledak.forEach(gambarLedak);
}
function langkah(kini) {
  bingkai = 0; if (!tampak || document.hidden) { lalu = 0; return; }
  const dt = lalu ? Math.min(50, kini - lalu) : 16, o = keadaan(); lalu = kini;
  const ns = nodes(o), gw = ujungGw(), b = { x: gw.x + 2 * u, y: gw.y - 5 * u };
  for (let k = 0; k < (o.muncul > .8 ? 4 : 1); k++) if ((berikut[k] -= dt) <= 0) { kirim(o, k); berikut[k] = (o.sf === 12 ? 2500 : 850) * (.85 + Math.random() * .3); }
  sampai = Math.max(0, sampai - dt / 350);
  paket = paket.filter(m => {
    m.t += dt / m.lama; const n = ns[m.k]; if (!n) return false;
    if (m.henti && m.t >= m.henti) { ledak.push({ ...titik({ x: n.ux, y: n.uy }, b, m.henti), umur: 0, lama: m.tabrak ? 500 : 420, tabrak: m.tabrak }); return false; }
    if (!m.henti && m.t >= 1 && !m.beres) { sampai = 1; m.beres = true; }
    return m.t < 1.3;
  });
  ledak = ledak.filter(l => (l.umur += dt) < l.lama);
  gambar(o); mulai();
}
const mulai = () => { if (!bingkai && !diam) bingkai = requestAnimationFrame(langkah); };

let lama = {};
const tulis = (k, v) => { if (lama[k] !== v) { lama[k] = v; isi[k].textContent = v; } };
function gulirPanggung() {
  const r = kotak.getBoundingClientRect(); tampak = r.bottom > 0 && r.top < innerHeight; if (!tampak) return;
  q = maju(kotak) * (N - .55); const o = keadaan();
  teks.forEach((e, i) => {
    const x = q - i, masuk = i ? batas((x + .22) / .16) : 1, keluar = i < N - 1 ? batas((.62 - x) / .14) : 1, k = diam ? +(o.t > .5 ? i === o.j : i === o.i) : Math.min(masuk, keluar);
    e.style.opacity = k; e.style.visibility = k > .01 ? "visible" : "hidden";
    e.style.color = warna(PAL[i].tinta);
    e.style.transform = diam ? "none" : `translateY(${masuk < 1 ? (1 - halus(masuk)) * 60 : (halus(keluar) - 1) * 60}px)`;
  });
  const k = diam ? +(q > .5) : batas((q - .72) / .25); papan.style.opacity = k; papan.style.visibility = k > .01 ? "visible" : "hidden";
  kotak.style.setProperty("--tinta", warna(pal.tinta));
  tulis("pdr", angka(o.pdr)); tulis("jarak", angka(o.jarak) + " m"); tulis("sf", "SF" + o.sf); tulis("udara", angka(o.udara) + " ms"); tulis("energi", angka(o.energi) + " mJ"); tulis("ketpdr", o.n > 1 ? D.teks.rata : D.teks.sampai);
  if (diam) {                                                          // gambar diam: beberapa paket di tengah jalan
    paket = nodes(o).map((_, k) => ({ k, sf: o.sf, t: .45 + k * .12 })); gambar(o);
  } else mulai();
}

/* ---------- layar aplikasi membesar ---------- */
const layar = $("#layar"), jendela = $(".jendela"), ponsel = $(".ponsel");
function gulirLayar() {
  if (diam) return; const r = layar.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
  const t = halus(batas((innerHeight - r.top) / (innerHeight * 1.35)));
  jendela.style.transform = `perspective(1400px) rotateX(${(1 - t) * 24}deg) scale(${campur(.72, 1, t)})`;
  const s = halus(batas((innerHeight - r.top) / innerHeight - .75)); ponsel.style.transform = `translateY(${(1 - s) * 45}%) rotate(${(1 - s) * 9}deg)`;
}

/* ---------- kartu bertumpuk ---------- */
const kartu = $$(".tumpuk > article");
function gulirKartu() {
  if (diam || getComputedStyle(kartu[0]).position !== "sticky") return;
  kartu.forEach((e, i) => {
    const n = kartu[i + 1]; if (!n) return;
    const t = batas(1 - (n.getBoundingClientRect().top - e.offsetHeight * .12 - 84) / (e.offsetHeight));
    e.firstElementChild.style.transform = `scale(${1 - t * .07})`;
  });
}

/* ---------- titik pengukuran per SF ---------- */
const data = $("#ukur"), titik2 = $$("#titik i"), label = $("#sf-besar"), pilih = $$("#pilih-sf button"), SF = [7, 8, 9, 10, 11, 12];
let sfKini = 7;
function pasangSf(s) {
  if (s === sfKini) return; sfKini = s; label.textContent = "SF" + s;
  titik2.forEach((e, i) => { const [y, judul] = D.titik[i][s]; e.style.top = y + "%"; e.title = judul; });
  pilih.forEach((b, i) => b.setAttribute("aria-pressed", String(SF[i] === s)));
}
const dipaku = () => getComputedStyle($(".paku")).position === "sticky";
function gulirData() { if (dipaku()) pasangSf(SF[Math.min(5, Math.floor(maju(data) * 6))]); }
pilih.forEach((b, i) => b.addEventListener("click", () => {
  if (!dipaku()) return pasangSf(SF[i]);
  scrollTo({ top: scrollY + data.getBoundingClientRect().top + (data.offsetHeight - innerHeight) * (i + .5) / 6, behavior: "smooth" });
}));

/* ---------- masuk ke layar ---------- */
const lihat = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; lihat.unobserve(e.target); e.target.classList.add("tampil");
  const v = +e.target.dataset.angka; if (!v || diam) return;
  const t0 = performance.now(), jalan = k => { const t = batas((k - t0) / 900); e.target.textContent = angka(Math.round(v * (1 - (1 - t) ** 4))); if (t < 1) requestAnimationFrame(jalan); };
  requestAnimationFrame(jalan);
}), { threshold: .25 });
$$(".naik, [data-angka], .batang").forEach(e => lihat.observe(e));

/* ---------- gulir ---------- */
let antre = 0;
const gulir = () => { antre = 0; gulirPanggung(); gulirLayar(); gulirKartu(); gulirData(); };
const minta = () => { antre ||= requestAnimationFrame(gulir); };
function ukur() {
  const r = Math.min(2, devicePixelRatio || 1); W = kanvas.clientWidth; H = kanvas.clientHeight; kanvas.width = W * r; kanvas.height = H * r; c.setTransform(r, 0, 0, r, 0, 0);
  u = Math.min(H * (W < 700 ? .0065 : .0092), W * (W < 700 ? .0125 : .0085)); gulir(); if (!diam) gambar(keadaan());
}
addEventListener("scroll", minta, { passive: true }); addEventListener("resize", ukur);
document.addEventListener("visibilitychange", mulai);
ukur();
})();
