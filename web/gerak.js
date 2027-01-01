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
const kotak = $("#cerita"), kanvas = $("#adegan"), c = kanvas.getContext("2d"), teks = $$(".babak"), papan = $("#papan"), kolom = $(".kolom"), babakan = $(".babakan");
const isi = Object.fromEntries(["pdr", "jarak", "sf", "udara", "energi", "ketpdr"].map(k => [k, $("#n-" + k)]));
const paket100 = $$("#seratus i"), urut = paket100.map((_, i) => (i * 37 + 11) % 100);   // urutan acak tetap, supaya yang hilang tersebar
const N = teks.length;
/* Kanvas tidak mengenal variabel CSS, jadi warnanya dibaca ulang saat tema berganti */
let T, B, L;
const bacaWarna = () => { const g = getComputedStyle(document.documentElement), v = k => g.getPropertyValue(k).trim(); T = v("--t"); B = v("--b"); L = v("--latar"); };
const tinta = k => `rgb(${T} / ${k})`, biru = k => `rgb(${B} / ${k})`;
bacaWarna();
let W = 0, H = 0, R = 0, px = 0, py = 0, q = 0, paket = [], gema = [], lalu = 0, berikut = [0, 0, 0, 0], tampak = true, bingkai = 0, hp = false;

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
/* Denah ilustrasi di bawah cincin, dalam meter dari gateway: gedung [x, y, lebar, tinggi], pohon [x, y, r], jalan */
const GEDUNG = [[-34, -30, 20, 12], [18, 20, 14, 20], [-46, 14, 16, 22], [58, -62, 30, 16], [80, 18, 18, 38], [-20, 62, 40, 16], [-96, -44, 24, 34], [-112, 34, 36, 18], [16, -112, 44, 18], [-62, -108, 26, 26], [116, -26, 34, 18], [60, 92, 40, 22], [-86, 100, 24, 40], [128, 62, 22, 44], [-176, -20, 26, 44], [-150, -120, 40, 20], [92, -150, 28, 34], [-16, 148, 52, 20], [172, -86, 22, 40], [-168, 96, 34, 22], [78, 164, 34, 18], [-40, -190, 50, 18], [186, 20, 24, 34], [-110, 176, 40, 16]];
const POHON = [[6, -39, 5], [-12, 34, 4], [-60, -14, 6], [46, 76, 6], [-52, 60, 5], [100, -84, 8], [-18, -78, 7], [-130, 6, 8], [112, 118, 9], [-120, -84, 8], [38, -152, 8], [30, 126, 7], [156, 6, 8], [-60, 152, 8], [-196, 50, 9], [148, -140, 9], [6, 202, 8], [204, 78, 8], [-90, -168, 9]];
const JALAN = [[[-250, 0], [-70, -2], [0, 44], [250, 50]], [[-6, -250], [4, -60], [-70, 0], [-60, 250]], [[4, -60], [150, -112], [250, -110]]];
const pudar = r => batas((R * 1.02 - r) / (R * .12) + .1);
/* Bagian terluar ikut memudar bersama cincinnya, jadi denah tidak pernah keluar dari cincin */
function denah(s) { const d = Math.min(250, Math.floor(R * 1.02 / s / 50) * 50); lapis(s, 0, d - 50, 1); lapis(s, d - 50, d, pudar(d * s)); }
function lapis(s, dalam, luar, k) {
  if (luar <= 0) return;
  c.save(); c.globalAlpha = k; c.beginPath(); c.arc(px, py, luar * s, 0, 7); if (dalam) { c.moveTo(px + dalam * s, py); c.arc(px, py, dalam * s, 0, 7); } c.clip("evenodd"); c.translate(px, py); c.scale(s, s);
  c.strokeStyle = tinta(.06); c.lineWidth = 7; c.lineJoin = "round"; for (const j of JALAN) { c.beginPath(); j.forEach(p => c.lineTo(...p)); c.stroke(); }
  c.fillStyle = tinta(.09); c.strokeStyle = tinta(.2); c.lineWidth = 1 / s; for (const g of GEDUNG) { c.beginPath(); c.rect(...g); c.fill(); c.stroke(); }
  c.fillStyle = biru(.16); for (const [x, y, r] of POHON) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.restore();
}
function gambar(o) {
  c.clearRect(0, 0, W, H); denah(o.skala); c.lineCap = "round"; c.textAlign = "center"; c.textBaseline = "middle";
  c.font = '500 13px "Schibsted Grotesk", sans-serif';
  for (let d = 50; d <= 250; d += 50) {
    const r = d * o.skala, k = pudar(r), rapat = 50 * o.skala < 42 && d % 100; if (r > R * 1.02) break;   // cincin rapat: labelnya selang-seling
    c.strokeStyle = tinta(.2 * k); c.lineWidth = 1; c.beginPath(); c.arc(px, py, r, 0, 7); c.fillStyle = biru(.05 * k); c.fill(); c.stroke(); if (rapat) continue;
    c.lineJoin = "round"; c.lineWidth = 5; c.strokeStyle = L; c.globalAlpha = k; c.strokeText(d + " m", px, py + r); c.globalAlpha = 1; c.fillStyle = tinta(.72 * k); c.fillText(d + " m", px, py + r);
  }
  const ns = nodes(o);
  for (const n of ns) { c.strokeStyle = tinta(.28 * n.s); c.lineWidth = 1; c.beginPath(); c.moveTo(px, py); c.lineTo(n.x, n.y); c.stroke(); }
  for (const g of gema) {                                              // sampai: cincin di gateway. Tabrakan: silang tebal
    const f = g.umur / g.lama;
    if (g.jenis === "sampai") { c.strokeStyle = biru(.7 * (1 - f)); c.lineWidth = 2; c.beginPath(); c.arc(px, py, campur(11, 30, 1 - (1 - f) ** 3), 0, 7); c.stroke(); }
    else { const s = g.jenis === "tabrak" ? 7 : 4; c.strokeStyle = tinta(1 - f * f); c.lineWidth = g.jenis === "tabrak" ? 3 : 1.75; c.beginPath(); c.moveTo(g.x - s, g.y - s); c.lineTo(g.x + s, g.y + s); c.moveTo(g.x + s, g.y - s); c.lineTo(g.x - s, g.y + s); c.stroke(); }
  }
  for (const m of paket) {                                             // panjang garis mengikuti lama paket di udara
    const n = ns[m.k]; if (!n) continue; const a = Math.max(0, m.t - m.ekor), b = Math.min(1, m.t);
    c.strokeStyle = biru(1); c.lineWidth = 3.5; c.beginPath(); c.moveTo(campur(n.x, px, a), campur(n.y, py, a)); c.lineTo(campur(n.x, px, b), campur(n.y, py, b)); c.stroke();
  }
  c.fillStyle = biru(1); c.beginPath(); c.arc(px, py, 9, 0, 7); c.fill();
  c.fillStyle = L; c.beginPath(); c.arc(px, py, 3, 0, 7); c.fill();
  c.font = '600 14px "Schibsted Grotesk", sans-serif';
  const label = (s, x, y, k = 1) => { c.lineJoin = "round"; c.lineWidth = 5; c.strokeStyle = L; c.globalAlpha = k; c.strokeText(s, x, y); c.globalAlpha = 1; c.fillStyle = tinta(k); c.fillText(s, x, y); };
  label("Gateway", px, py - 23);
  ns.forEach((n, k) => { const s = 7 * n.s; c.fillStyle = tinta(1); c.fillRect(n.x - s, n.y - s, s * 2, s * 2); const nama = (!hp && R > 170 ? `Node ${k + 1}, ` : "") + Math.round(n.d) + " m", bawah = n.y > py;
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
/* Di HP cerita baru berjalan setelah peta menempel di bawah menu. Babak pertama sudah terlihat sebelum itu */
function babakHp() {
  const r = kotak.getBoundingClientRect(), jalan = r.height - teks[0].offsetHeight - kanvas.offsetHeight - babakan.offsetHeight;
  return 1 + batas(($(".kop").offsetHeight - r.top - teks[0].offsetHeight) / jalan) * (N - 1.55);
}
function gulirCerita() {
  const r = kotak.getBoundingClientRect(); tampak = r.bottom > 0 && r.top < innerHeight; if (!tampak) return;
  q = hp ? babakHp() : maju(kotak) * (N - .55); const o = keadaan();
  if (hp) { const k = o.t < .5 ? o.i : o.j; teks.forEach((e, i) => { if (i) { e.classList.toggle("kini", i === k); e.classList.toggle("lewat", i < k); } }); return lukis(o); }
  teks.forEach((e, i) => {
    const x = q - i, masuk = i ? batas((x + .22) / .16) : 1, keluar = i < N - 1 ? batas((.62 - x) / .14) : 1, k = diam ? +(o.t > .5 ? i === o.j : i === o.i) : Math.min(masuk, keluar);
    e.style.opacity = k; e.style.visibility = k > .01 ? "visible" : "hidden";
    e.style.transform = diam ? "none" : `translateY(${masuk < 1 ? (1 - halus(masuk)) * 28 : (halus(keluar) - 1) * 28}px)`;
  });
  const k = diam ? +(q > .5) : batas((q - .72) / .2); papan.style.opacity = k; papan.style.visibility = k > .01 ? "visible" : "hidden";
  tulis("pdr", angka(o.pdr)); tulis("jarak", angka(o.jarak) + " m"); tulis("sf", "SF" + o.sf); tulis("udara", angka(o.udara) + " ms"); tulis("energi", angka(o.energi) + " mJ"); tulis("ketpdr", o.n > 1 ? D.teks.rata : D.teks.sampai);
  const p = Math.round(o.pdr); if (lama.dot !== p) { lama.dot = p; paket100.forEach((e, i) => e.classList.toggle("ada", urut[i] < p)); }
  lukis(o);
}
function lukis(o) {
  const kini = `SF${o.sf} ${Math.round(o.pdr)}%`; if (lama.kini !== kini) kanvas.dataset.kini = lama.kini = kini;
  if (diam) { paket = nodes(o).map((_, k) => ({ k, t: .5 + k * .1, ekor: o.sf === 12 ? .42 : .07 })); gambar(o); } else mulai();
}

/* ---------- layar aplikasi ---------- */
const layar = $("#layar"), ponsel = $(".ponsel");
function gulirLayar() {
  if (diam || innerWidth <= 700) return; const r = layar.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
  ponsel.style.transform = `translateY(${(.5 - batas((innerHeight - r.top) / (innerHeight + r.height))) * 220}px)`;
}

/* ---------- chirp mengalir dari node ke gateway ---------- */
const sinyal = $("#sinyal"), isiGelombang = $(".gelombang .isi");
function gulirSinyal() {
  if (diam) return; const r = sinyal.getBoundingClientRect(), t = batas((innerHeight * .92 - r.top) / (innerHeight * .5));
  isiGelombang.style.clipPath = `inset(-10% ${(1 - t) * 100}% -10% 0)`; sinyal.classList.toggle("sampai", t > .98);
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
const gulir = () => { antre = 0; gulirCerita(); gulirSinyal(); gulirLayar(); gulirData(); gulirMenu(); };
const minta = () => { antre ||= requestAnimationFrame(gulir); };
function ukur() {
  hp = innerWidth <= 700; if (hp) for (const e of [...teks, papan]) e.removeAttribute("style");
  const r = Math.min(2, devicePixelRatio || 1); W = kanvas.clientWidth; H = kanvas.clientHeight; kanvas.width = W * r; kanvas.height = H * r; c.setTransform(r, 0, 0, r, 0, 0);
  const atas = $(".kop").offsetHeight, l = kolom.offsetLeft + kolom.offsetWidth;
  if (hp) { R = Math.min(W * .45, (H - 28) / 2 / 1.02); px = W / 2; py = H / 2; }
  else { const s = W - l - 24; R = Math.min(s * .47, (H - atas) * .44); px = l + s / 2; py = atas + (H - atas) / 2; }
  kanvas.dataset.r = Math.round(R); gulir(); if (!diam) gambar(keadaan());
}
addEventListener("scroll", minta, { passive: true }); addEventListener("resize", ukur);
document.addEventListener("visibilitychange", mulai);
const tombolTema = $("#b-tema"), namaTema = () => { for (const a of ["title", "aria-label"]) tombolTema.setAttribute(a, TEMA.gelap() ? tombolTema.dataset.terang : tombolTema.dataset.gelap); };
tombolTema.addEventListener("click", () => TEMA.balik());
addEventListener("tema", () => { namaTema(); bacaWarna(); gambar(keadaan()); });
namaTema();
ukur(); document.fonts?.ready.then(ukur);
})();
