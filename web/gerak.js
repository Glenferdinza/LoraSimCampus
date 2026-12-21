/* Gerak halaman utama. Semua mengikuti posisi gulir biasa, tidak membajak roda mouse.
   Tanpa JavaScript halaman tetap terbaca sebagai susunan biasa. Dengan prefers-reduced-motion babak berganti tanpa gerak. */
"use strict";
(() => {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const D = JSON.parse($("#data").textContent), diam = matchMedia("(prefers-reduced-motion: reduce)").matches;
const batas = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), campur = (a, b, t) => a + (b - a) * t, halus = t => t * t * (3 - 2 * t);
const angka = v => v.toLocaleString(D.lokal, { maximumFractionDigits: 0 });
/* Kemajuan sebuah bagian: 0 saat tepi atasnya menyentuh atas layar, 1 saat tepi bawahnya menyentuh bawah layar */
const maju = e => { const r = e.getBoundingClientRect(); return batas(-r.top / Math.max(1, r.height - innerHeight)); };

/* ---------- peta jarak: gateway di pusat, jarak node berskala ---------- */
const kotak = $("#cerita"), kanvas = $("#adegan"), c = kanvas.getContext("2d"), teks = $$(".babak"), papan = $("#papan"), kolom = $(".kolom");
const isi = Object.fromEntries(["pdr", "jarak", "sf", "udara", "energi", "ketpdr"].map(k => [k, $("#n-" + k)]));
const paket100 = $$("#seratus i"), urut = paket100.map((_, i) => (i * 37 + 11) % 100);   // urutan acak tetap, supaya yang hilang tersebar
const N = teks.length, BIRU = "#1757ac", tinta = k => `rgb(20 32 46 / ${k})`;
let W = 0, H = 0, R = 0, px = 0, py = 0, q = 0, paket = [], gema = [], lalu = 0, berikut = [0, 0, 0, 0], tampak = true, bingkai = 0;

/* Keadaan di posisi gulir q: antara babak i dan i + 1 */
function keadaan() {
  const i = Math.min(N - 1, Math.floor(q)), j = Math.min(N - 1, i + 1);
  let t = halus(batas((q - i - .45) / .55)); if (diam) t = t > .5 ? 1 : 0;
  const A = D.babak[i], B = D.babak[j], o = { t, i, j };
  for (const k of ["jarak", "pdr", "udara", "energi", "tabrak"]) o[k] = campur(A[k], B[k], t);
  if (A.sf === B.sf && A.n === B.n && A.jarak !== B.jarak) {          // node bergerak: PDR mengikuti kurva hasil hitungan, bukan garis lurus
    const s = D.kurva, x = o.jarak, m = Math.max(1, s.findIndex(p => p[0] >= x)), [a, b] = [s[m - 1], s[m]];
    const f = batas((x - a[0]) / (b[0] - a[0])); o.pdr = campur(a[1], b[1], f); o.energi = campur(a[2], b[2], f);
  }
  o.sf = t < .5 ? A.sf : B.sf; o.n = t < .5 ? A.n : B.n; o.muncul = campur(A.n > 1 ? 1 : 0, B.n > 1 ? 1 : 0, t);
  o.skala = R / campur(62, 250, batas((o.jarak - 45) / 175)); return o;
}
function nodes(o) {
  return [[o.jarak, 1], ...D.lain.map((d, k) => [d, halus(batas(o.muncul * 1.8 - k * .3))])].filter(n => n[1] > 0).map(([d, s], k) => {
    const a = (-32 + 90 * k) * Math.PI / 180; return { d, s, x: px + Math.cos(a) * d * o.skala, y: py + Math.sin(a) * d * o.skala };
  });
}
function gambar(o) {
  c.clearRect(0, 0, W, H); c.lineCap = "round"; c.textAlign = "center"; c.textBaseline = "middle";
  c.font = '500 13px "Schibsted Grotesk", sans-serif';
  for (let d = 50; d <= 250; d += 50) {
    const r = d * o.skala, k = batas((R * 1.02 - r) / (R * .12) + .1); if (r > R * 1.02) break;
    c.strokeStyle = tinta(.2 * k); c.lineWidth = 1; c.beginPath(); c.arc(px, py, r, 0, 7); c.fillStyle = `rgb(23 87 172 / ${.05 * k})`; c.fill(); c.stroke();
    c.lineJoin = "round"; c.lineWidth = 5; c.strokeStyle = `rgb(255 255 255 / ${k})`; c.strokeText(d + " m", px, py + r); c.fillStyle = tinta(.72 * k); c.fillText(d + " m", px, py + r);
  }
  const ns = nodes(o);
  for (const n of ns) { c.strokeStyle = tinta(.28 * n.s); c.lineWidth = 1; c.beginPath(); c.moveTo(px, py); c.lineTo(n.x, n.y); c.stroke(); }
  for (const g of gema) {                                              // sampai: cincin di gateway. Tabrakan: silang tebal
    const f = g.umur / g.lama;
    if (g.jenis === "sampai") { c.strokeStyle = `rgb(23 87 172 / ${.7 * (1 - f)})`; c.lineWidth = 2; c.beginPath(); c.arc(px, py, campur(11, 30, 1 - (1 - f) ** 3), 0, 7); c.stroke(); }
    else { const s = g.jenis === "tabrak" ? 7 : 4; c.strokeStyle = tinta(1 - f * f); c.lineWidth = g.jenis === "tabrak" ? 3 : 1.75; c.beginPath(); c.moveTo(g.x - s, g.y - s); c.lineTo(g.x + s, g.y + s); c.moveTo(g.x + s, g.y - s); c.lineTo(g.x - s, g.y + s); c.stroke(); }
  }
  for (const m of paket) {                                             // panjang garis mengikuti lama paket di udara
    const n = ns[m.k]; if (!n) continue; const a = Math.max(0, m.t - m.ekor), b = Math.min(1, m.t);
    c.strokeStyle = BIRU; c.lineWidth = 3.5; c.beginPath(); c.moveTo(campur(n.x, px, a), campur(n.y, py, a)); c.lineTo(campur(n.x, px, b), campur(n.y, py, b)); c.stroke();
  }
  c.fillStyle = BIRU; c.beginPath(); c.arc(px, py, 9, 0, 7); c.fill();
  c.fillStyle = "#fff"; c.beginPath(); c.arc(px, py, 3, 0, 7); c.fill();
  c.font = '600 14px "Schibsted Grotesk", sans-serif';
  const label = (s, x, y, k = 1) => { c.lineJoin = "round"; c.lineWidth = 5; c.strokeStyle = `rgb(255 255 255 / ${k})`; c.strokeText(s, x, y); c.fillStyle = tinta(k); c.fillText(s, x, y); };
  label("Gateway", px, py - 23);
  ns.forEach((n, k) => { const s = 7 * n.s; c.fillStyle = "#14202e"; c.fillRect(n.x - s, n.y - s, s * 2, s * 2); const nama = (R > 170 ? `Node ${k + 1}, ` : "") + Math.round(n.d) + " m", bawah = n.y > py;
    if (bawah && n.x > px) { c.textAlign = "left"; label(nama, n.x + 14, n.y, n.s); c.textAlign = "center"; } else label(nama, n.x, n.y + (bawah ? 21 : -21), n.s); });
}
function kirim(o, k) {
  const r = Math.random() * 100, tabrak = r > 100 - o.tabrak, hilang = tabrak || r > o.pdr, sf12 = o.sf === 12;
  paket.push({ k, t: 0, lama: sf12 ? 2400 : 1100, ekor: sf12 ? .42 : .07, henti: hilang ? (tabrak ? .74 + Math.random() * .14 : .3 + Math.random() * .45) : 0, tabrak });
}
function langkah(kini) {
  bingkai = 0; if (!tampak || document.hidden) { lalu = 0; return; }
  const dt = lalu ? Math.min(50, kini - lalu) : 16, o = keadaan(), ns = nodes(o); lalu = kini;
  for (let k = 0; k < (o.muncul > .8 ? 4 : 1); k++) if ((berikut[k] -= dt) <= 0) { kirim(o, k); berikut[k] = (o.sf === 12 ? 2600 : 900) * (.85 + Math.random() * .3); }
  paket = paket.filter(m => {
    m.t += dt / m.lama; const n = ns[m.k]; if (!n) return false;
    if (m.henti && m.t >= m.henti) { gema.push({ x: campur(n.x, px, m.henti), y: campur(n.y, py, m.henti), umur: 0, lama: 600, jenis: m.tabrak ? "tabrak" : "hilang" }); return false; }
    if (m.t >= 1 && !m.beres) { m.beres = true; gema.push({ umur: 0, lama: 600, jenis: "sampai" }); }
    return m.t - m.ekor < 1;
  });
  gema = gema.filter(g => (g.umur += dt) < g.lama);
  gambar(o); mulai();
}
const mulai = () => { if (!bingkai && !diam) bingkai = requestAnimationFrame(langkah); };

const lama = {};
const tulis = (k, v) => { if (lama[k] !== v) { lama[k] = v; isi[k].textContent = v; } };
function gulirCerita() {
  const r = kotak.getBoundingClientRect(); tampak = r.bottom > 0 && r.top < innerHeight; if (!tampak) return;
  q = maju(kotak) * (N - .55); const o = keadaan();
  teks.forEach((e, i) => {
    const x = q - i, masuk = i ? batas((x + .22) / .16) : 1, keluar = i < N - 1 ? batas((.62 - x) / .14) : 1, k = diam ? +(o.t > .5 ? i === o.j : i === o.i) : Math.min(masuk, keluar);
    e.style.opacity = k; e.style.visibility = k > .01 ? "visible" : "hidden";
    e.style.transform = diam ? "none" : `translateY(${masuk < 1 ? (1 - halus(masuk)) * 28 : (halus(keluar) - 1) * 28}px)`;
  });
  const k = diam ? +(q > .5) : batas((q - .72) / .2); papan.style.opacity = k; papan.style.visibility = k > .01 ? "visible" : "hidden";
  tulis("pdr", angka(o.pdr)); tulis("jarak", angka(o.jarak) + " m"); tulis("sf", "SF" + o.sf); tulis("udara", angka(o.udara) + " ms"); tulis("energi", angka(o.energi) + " mJ"); tulis("ketpdr", o.n > 1 ? D.teks.rata : D.teks.sampai);
  const p = Math.round(o.pdr); if (lama.dot !== p) { lama.dot = p; paket100.forEach((e, i) => e.classList.toggle("ada", urut[i] < p)); }
  if (diam) { paket = nodes(o).map((_, k) => ({ k, t: .5 + k * .1, ekor: o.sf === 12 ? .42 : .07 })); gambar(o); } else mulai();
}

/* ---------- layar aplikasi ---------- */
const layar = $("#layar"), ponsel = $(".ponsel");
function gulirLayar() {
  if (diam || innerWidth <= 700) return; const r = layar.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
  ponsel.style.transform = `translateY(${(.5 - batas((innerHeight - r.top) / (innerHeight + r.height))) * 220}px)`;
}

/* ---------- titik pengukuran per SF ---------- */
const data = $("#ukur"), titik = $$("#titik i"), label = $("#sf-besar"), pilih = $$("#pilih-sf button"), SF = [7, 8, 9, 10, 11, 12];
let sfKini = 7;
function pasangSf(s) {
  if (s === sfKini) return; sfKini = s; label.textContent = "SF" + s;
  titik.forEach((e, i) => { const [y, judul] = D.titik[i][s]; e.style.top = y + "%"; e.title = judul; });
  pilih.forEach((b, i) => b.setAttribute("aria-pressed", String(SF[i] === s)));
}
const dipaku = () => getComputedStyle($(".paku")).position === "sticky";
function gulirData() { if (dipaku()) pasangSf(SF[Math.min(5, Math.floor(maju(data) * 6))]); }
pilih.forEach((b, i) => b.addEventListener("click", () => {
  if (!dipaku()) return pasangSf(SF[i]);
  scrollTo({ top: scrollY + data.getBoundingClientRect().top + (data.offsetHeight - innerHeight) * (i + .5) / 6, behavior: "smooth" });
}));

/* ---------- masuk ke layar, dan penanda bagian di menu ---------- */
const lihat = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { lihat.unobserve(e.target); e.target.classList.add("tampil"); } }), { threshold: .3 });
$$(".tumbuh").forEach(e => lihat.observe(e));
const menu = $$(".kop nav a"), bagian = menu.map(a => $(a.getAttribute("href")));
function gulirMenu() {
  let k = -1; bagian.forEach((e, i) => { const r = e.getBoundingClientRect(); if (r.top < innerHeight * .4 && r.bottom > innerHeight * .4) k = i; });
  menu.forEach((a, i) => i === k ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
}

let antre = 0;
const gulir = () => { antre = 0; gulirCerita(); gulirLayar(); gulirData(); gulirMenu(); };
const minta = () => { antre ||= requestAnimationFrame(gulir); };
function ukur() {
  const r = Math.min(2, devicePixelRatio || 1); W = kanvas.clientWidth; H = kanvas.clientHeight; kanvas.width = W * r; kanvas.height = H * r; c.setTransform(r, 0, 0, r, 0, 0);
  const atas = $(".kop").offsetHeight, a = kolom.offsetTop + kolom.offsetHeight, l = kolom.offsetLeft + kolom.offsetWidth;
  if (W <= 700) { R = Math.min(W * .43, (H - a - 34) / 2); px = W / 2; py = H - R - 16; }
  else { const s = W - l - 24; R = Math.min(s * .47, (H - atas) * .44); px = l + s / 2; py = atas + (H - atas) / 2; }
  kanvas.dataset.r = Math.round(R); gulir(); if (!diam) gambar(keadaan());
}
addEventListener("scroll", minta, { passive: true }); addEventListener("resize", ukur);
document.addEventListener("visibilitychange", mulai);
ukur(); document.fonts?.ready.then(ukur);
})();
