/* Grafik SVG kecil tanpa pustaka luar. Semua gaya ditulis sebagai atribut supaya ekspor PNG sama dengan layar. */
let W = 470, H = 280;       // versi HP memakai ukuran lebih sempit supaya huruf di grafik tetap terbaca
/* Warna grafik per tema. Di layar nilainya dari variabel CSS, jadi ganti tema tidak perlu menggambar ulang.
   PNG dan laporan selalu memakai yang terang supaya bisa dicetak. SF berurutan: satu warna, makin tinggi makin jauh dari latar. */
const WARNA_GRAFIK = {
  terang: { ink: "#172433", ink2: "#52617a", grid: "#e4eaf0", axis: "#9fb0c1", muka: "#fff", mati: "#b7c2cd", cincin: "#cbd6e1", area: "#e4effb",
    n1: "#257de0", n2: "#f47230", n3: "#00b894", n4: "#f2a600", n5: "#ee7fac", n6: "#008a17", n7: "#6a4ce2", n8: "#ec4647",
    sf7: "#84b9f3", sf8: "#519ced", sf9: "#257de0", sf10: "#1b64be", sf11: "#0f4a96", sf12: "#0a2c5c", rendah: "#172433", tinggi: "#fff" },
  gelap: { ink: "#e6ecf2", ink2: "#a7b4c2", grid: "#2a3643", axis: "#64778b", muka: "#18212b", mati: "#4d5c6b", cincin: "#33414f", area: "#20354e",
    n1: "#338ced", n2: "#e76624", n3: "#00a888", n4: "#d28e05", n5: "#e24d8b", n6: "#0aac23", n7: "#9887ef", n8: "#eb6263",
    sf7: "#1757ac", sf8: "#2370cd", sf9: "#338ced", sf10: "#6aabf1", sf11: "#9dc8f7", sf12: "#cce3fd", rendah: "#fff", tinggi: "#10171f" },
};
const gayaGrafik = tema => Object.entries(WARNA_GRAFIK[tema]).map(([k, v]) => `--g-${k}:${v}`).join(";");
document.head.append(Object.assign(document.createElement("style"), { textContent: `:root{${gayaGrafik("terang")}}:root[data-tema=gelap]{${gayaGrafik("gelap")}}` }));
const INK = "var(--g-ink)", INK2 = "var(--g-ink2)", GRID = "var(--g-grid)", AXIS = "var(--g-axis)", MUKA = "var(--g-muka)";
const FONT = '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
const WARNA = [1, 2, 3, 4, 5, 6, 7, 8].map(i => `var(--g-n${i})`);
const RAMP_SF = Object.fromEntries([7, 8, 9, 10, 11, 12].map(x => [x, `var(--g-sf${x})`]));

function s(tag, attr = {}, ...anak) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attr) if (attr[k] != null) e.setAttribute(k, attr[k]);
  e.append(...anak.flat().filter(x => x != null));
  return e;
}
const teks = (x, y, t, a = {}) => s("text", { x, y, fill: INK2, "font-size": 12, ...a }, String(t));
const ukur = (() => { const c = document.createElement("canvas").getContext("2d"); return (t, f = 12) => { c.font = f + "px " + FONT; return c.measureText(t).width; }; })();

function tangga(lo, hi, n = 5) {
  const kasar = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(kasar));
  const l = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= kasar - 1e-12);
  const out = [];
  for (let v = Math.ceil(lo / l - 1e-9) * l; v <= hi + l * 1e-9; v += l) out.push(+v.toFixed(10));
  return out;
}

const tipEl = () => document.getElementById("tip");
let tipT;
function tip(ev, isi) {
  const t = tipEl();
  clearTimeout(tipT);
  if (!isi) return t.classList.remove("ada");
  t.textContent = isi;
  t.classList.add("ada");
  const r = t.getBoundingClientRect();
  t.style.left = Math.min(ev.clientX + 14, innerWidth - r.width - 8) + "px";
  t.style.top = Math.max(8, ev.clientY - r.height - 10) + "px";
}
/* Di layar sentuh jari langsung lepas, jadi keterangannya dibiarkan sebentar */
function lepasTip(ev) { if (ev.pointerType === "touch") tipT = setTimeout(tip, 2500); else tip(); }
function beriTip(el, isi) {
  for (const e of ["pointerdown", "pointermove"]) el.addEventListener(e, ev => tip(ev, isi));
  el.addEventListener("pointerleave", lepasTip);
  return el;
}

/* Bingkai: legenda di atas, sumbu, garis bantu. x: {cats} atau {min,max,ticks,fmt} */
function bingkai({ x, y, judul, xlabel, legenda = [], fmt }) {
  let baris = 0, lx = 0;
  const leg = legenda.map(l => {
    const w = 24 + ukur(l.nama) + 14;
    if (lx + w > W - 10 && lx) { baris++; lx = 0; }
    const o = { ...l, x: lx, baris }; lx += w; return o;
  });
  const atas = 26 + (legenda.length ? 20 * (baris + 1) : 0), bawah = xlabel ? 44 : 28;
  const yt = tangga(y.min, y.max), kiri = Math.max(...yt.map(v => ukur(fmt(v)))) + 14;
  const L = kiri, R = W - 12, T = atas, B = H - bawah;
  const py = v => B - (v - y.min) / (y.max - y.min) * (B - T);
  const px = x.cats ? i => L + (i + 0.5) * (R - L) / x.cats.length : v => L + (v - x.min) / (x.max - x.min) * (R - L);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": judul, "font-family": FONT });
  leg.forEach(l => {
    const yy = 12 + l.baris * 20, g = s("g");
    if (l.jenis === "garis") g.append(s("line", { x1: l.x, x2: l.x + 18, y1: yy, y2: yy, stroke: l.warna, "stroke-width": 2, "stroke-dasharray": l.putus }));
    else if (l.jenis === "ring") g.append(s("circle", { cx: l.x + 9, cy: yy, r: 4, fill: MUKA, stroke: l.warna, "stroke-width": 1.5 }));
    else if (l.jenis === "titik") g.append(s("circle", { cx: l.x + 9, cy: yy, r: 5, fill: l.warna }));
    else g.append(s("rect", { x: l.x + 4, y: yy - 5, width: 10, height: 10, rx: 2, fill: l.warna }));
    g.append(teks(l.x + 24, yy + 4, l.nama));
    svg.append(g);
  });
  svg.append(teks(0, T - 10, y.label));
  yt.forEach(v => svg.append(s("line", { x1: L, x2: R, y1: py(v), y2: py(v), stroke: GRID }), teks(L - 8, py(v) + 4, fmt(v), { "text-anchor": "end" })));
  svg.append(s("line", { x1: L, x2: R, y1: B, y2: B, stroke: AXIS }));
  if (x.cats) {
    const lebar = (R - L) / x.cats.length;
    x.cats.forEach((c, i) => {
      let t = c; while (ukur(t) > lebar - 4 && t.length > 2) t = t.slice(0, -2) + "…";
      const e = teks(px(i), B + 18, t, { "text-anchor": "middle" }); if (t !== c) e.append(s("title", {}, c)); svg.append(e);
    });
  } else x.ticks.forEach(v => svg.append(teks(px(v), B + 18, x.fmt(v), { "text-anchor": "middle" })));
  if (xlabel) svg.append(teks((L + R) / 2, H - 6, xlabel, { "text-anchor": "middle" }));
  return { svg, px, py, L, R, T, B };
}

const galatBar = (f, x, a, b) => s("path", { d: `M${x} ${f.py(a)}V${f.py(b)}M${x - 3} ${f.py(a)}h6M${x - 3} ${f.py(b)}h6`, stroke: INK2, fill: "none" });
function batang(x, y0, y1, w, warna, bulat = true) {
  const h = Math.max(0, y0 - y1), r = bulat ? Math.min(4, h, w / 2) : 0;
  return s("path", { d: `M${x} ${y0}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`, fill: warna });
}

/* Batang berkelompok: seri [{nama,warna,v:[],sd:[]}] */
function gBatang({ judul, cats, seri, label, fmt, klip = Infinity }) {
  const maks = Math.max(1, ...seri.flatMap(r => r.v.map((v, i) => Math.min(klip, v + (r.sd?.[i] || 0))))) * 1.08;
  const f = bingkai({ judul, x: { cats }, y: { min: 0, max: maks, label }, legenda: seri.length > 1 ? seri : [], fmt });
  const slot = (f.R - f.L) / cats.length, w = Math.min(24, (slot * 0.8 - 2 * (seri.length - 1)) / seri.length), tot = seri.length * w + 2 * (seri.length - 1);
  cats.forEach((c, i) => seri.forEach((r, j) => {
    if (r.v[i] == null) return;
    const x = f.px(i) - tot / 2 + j * (w + 2), g = s("g", {}, batang(x, f.B, f.py(r.v[i]), w, r.warna));
    if (r.sd?.[i]) g.append(galatBar(f, x + w / 2, Math.max(0, r.v[i] - r.sd[i]), Math.min(klip, r.v[i] + r.sd[i])));
    g.append(s("rect", { x: x - 1, y: f.T, width: w + 2, height: f.B - f.T, fill: "transparent" }));
    f.svg.append(beriTip(g, `${c}, ${r.nama}\n${fmt(r.v[i], 2)}${r.sd ? " ± " + fmt(r.sd[i], 2) : ""}`));
  }));
  return f.svg;
}

function gTumpuk({ judul, cats, seri, label, fmt }) {
  const jml = cats.map((_, i) => seri.reduce((a, r) => a + r.v[i], 0));
  const f = bingkai({ judul, x: { cats }, y: { min: 0, max: Math.max(1, ...jml) * 1.08, label }, legenda: seri, fmt });
  const w = Math.min(24, (f.R - f.L) / cats.length * 0.6);
  cats.forEach((c, i) => {
    let y = f.B; const ada = seri.filter(r => r.v[i] > 0), g = s("g");
    ada.forEach((r, j) => {
      const h = f.B - f.py(r.v[i]), akhir = j === ada.length - 1;
      g.append(batang(f.px(i) - w / 2, y, Math.min(y, y - h + (akhir ? 0 : 2)), w, r.warna, akhir)); y -= h;
    });
    g.append(s("rect", { x: f.px(i) - w, y: f.T, width: w * 2, height: f.B - f.T, fill: "transparent" }));
    f.svg.append(beriTip(g, [c, ...seri.map(r => `${r.nama}: ${fmt(r.v[i], 1)}`)].join("\n")));
  });
  return f.svg;
}

/* Garis dengan x numerik: seri [{nama,warna,titik:[[x,y,sd]]}] */
function gGaris({ judul, seri, label, xlabel, fmt, xfmt, xticks, nol, titik, maks, klip = Infinity }) {
  const p = seri.flatMap(r => r.titik);
  let xs = [...new Set(p.map(a => a[0]))].sort((a, b) => a - b), lo = Math.min(...p.map(a => a[1] - (a[2] || 0))), hi = Math.max(...p.map(a => Math.min(klip, a[1] + (a[2] || 0))));
  if (nol) lo = 0;
  const bantal = (hi - lo || 1) * 0.08; hi = Math.min(hi + bantal, maks ?? Infinity); if (!nol) lo -= bantal;
  let xmin = xs[0], xmax = xs.at(-1); if (titik || xmin === xmax) { xmin -= 0.3; xmax += 0.3; }
  const f = bingkai({ judul, xlabel, y: { min: lo, max: hi, label }, fmt, legenda: seri.length > 1 ? seri.map(r => ({ ...r, jenis: "garis" })) : [],
    x: { min: xmin, max: xmax, ticks: xticks || tangga(xmin, xmax, 6), fmt: xfmt } });
  seri.forEach(r => {
    if (!r.titik.length) return;
    f.svg.append(s("path", { d: "M" + r.titik.map(a => `${f.px(a[0]).toFixed(1)} ${f.py(a[1]).toFixed(1)}`).join("L"), fill: "none", stroke: r.warna, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    if (titik) r.titik.forEach(a => {
      if (a[2]) f.svg.append(galatBar(f, f.px(a[0]), Math.max(lo, a[1] - a[2]), Math.min(klip, a[1] + a[2])));
      f.svg.append(s("circle", { cx: f.px(a[0]), cy: f.py(a[1]), r: 5, fill: r.warna, stroke: MUKA, "stroke-width": 2 }));
    });
  });
  const garis = s("line", { y1: f.T, y2: f.B, stroke: AXIS, visibility: "hidden" });
  const kena = s("rect", { x: f.L, y: f.T, width: f.R - f.L, height: f.B - f.T, fill: "transparent" });
  const tunjuk = ev => {
    const b = f.svg.getBoundingClientRect(), mx = (ev.clientX - b.left) / b.width * W;
    const x = xs.reduce((a, c) => Math.abs(f.px(c) - mx) < Math.abs(f.px(a) - mx) ? c : a);
    garis.setAttribute("x1", f.px(x)); garis.setAttribute("x2", f.px(x)); garis.setAttribute("visibility", "visible");
    tip(ev, [xfmt(x), ...seri.map(r => { const a = r.titik.find(q => q[0] === x); return a && `${r.nama}: ${fmt(a[1], 2)}`; }).filter(Boolean)].join("\n"));
  };
  for (const e of ["pointerdown", "pointermove"]) kena.addEventListener(e, tunjuk);
  kena.addEventListener("pointerleave", ev => { garis.setAttribute("visibility", "hidden"); lepasTip(ev); });
  f.svg.append(garis, kena);
  return f.svg;
}

/* Kurva terhadap jarak + titik ukur + titik node hasil simulasi */
function gJarak({ judul, kurva, pita, ukurTitik = [], simTitik, namaKurva, namaUkur, namaSim, label, xlabel, fmt, min, max, batas, klip = Infinity }) {
  const semuaY = [...kurva.map(a => a[1]), ...ukurTitik.map(a => a[1]), ...simTitik.map(a => a.y)];
  let lo = min ?? Math.min(...semuaY) - (pita || 0) - 4, hi = max ?? Math.max(...semuaY) + (pita || 0) + 4;
  const tampilBatas = batas && batas.v > lo - 25; if (tampilBatas) lo = Math.min(lo, batas.v - 4);
  const xmin = kurva[0][0], xmax = kurva.at(-1)[0];
  const legenda = [{ nama: namaKurva + (pita ? ` ± ${fmt(pita, 1)} dB` : ""), warna: INK2, jenis: "garis" }];
  if (ukurTitik.length) legenda.push({ nama: namaUkur, warna: AXIS, jenis: "ring" });
  if (tampilBatas) legenda.push({ nama: `${batas.nama} ${fmt(batas.v, 1)} dBm`, warna: INK2, jenis: "garis", putus: "6 4" });
  simTitik.forEach(a => legenda.push({ nama: a.nama, warna: a.warna, jenis: "titik" }));
  const f = bingkai({ judul, xlabel, legenda, fmt, y: { min: lo, max: hi, label }, x: { min: xmin, max: xmax, ticks: tangga(xmin, xmax, 6), fmt: v => fmt(v) } });
  const jalur = d => d.map(a => `${f.px(a[0]).toFixed(1)} ${f.py(Math.max(lo, Math.min(hi, a[1]))).toFixed(1)}`).join("L");
  if (pita) f.svg.append(s("path", { d: "M" + jalur(kurva.map(a => [a[0], a[1] + pita])) + "L" + jalur(kurva.map(a => [a[0], a[1] - pita]).reverse()) + "Z", fill: INK2, opacity: 0.12 }));
  if (tampilBatas) f.svg.append(s("line", { x1: f.L, x2: f.R, y1: f.py(batas.v), y2: f.py(batas.v), stroke: INK2, "stroke-width": 1.5, "stroke-dasharray": "6 4" }));
  f.svg.append(s("path", { d: "M" + jalur(kurva), fill: "none", stroke: INK2, "stroke-width": 2 }));
  ukurTitik.forEach(a => f.svg.append(beriTip(s("circle", { cx: f.px(a[0]), cy: f.py(a[1]), r: 4, fill: MUKA, stroke: AXIS, "stroke-width": 1.5 }), `${namaUkur}\n${fmt(a[0], 1)} m: ${fmt(a[1], 1)}`)));
  simTitik.forEach(a => {
    const g = s("g"); if (a.sd) g.append(galatBar(f, f.px(a.x), Math.max(lo, a.y - a.sd), Math.min(klip, a.y + a.sd)));
    g.append(s("circle", { cx: f.px(a.x), cy: f.py(a.y), r: 6, fill: a.warna, stroke: MUKA, "stroke-width": 2 }));
    f.svg.append(beriTip(g, `${a.nama}, ${namaSim}\n${fmt(a.x, 1)} m: ${fmt(a.y, 1)}${a.sd ? " ± " + fmt(a.sd, 1) : ""}`));
  });
  return f.svg;
}

/* Kotak: q = [p5, p25, p50, p75, p95] */
function gKotak({ judul, data, label, fmt }) {
  const v = data.flatMap(d => d.q), a = Math.min(...v), b = Math.max(...v), t = (b - a || 10) * 0.1;
  const f = bingkai({ judul, x: { cats: data.map(d => d.nama) }, y: { min: a - t, max: b + t, label }, fmt });
  data.forEach((d, i) => {
    const x = f.px(i), y = d.q.map(f.py);
    f.svg.append(beriTip(s("g", {},
      s("line", { x1: x, x2: x, y1: y[0], y2: y[4], stroke: INK2 }),
      s("rect", { x: x - 12, y: y[3], width: 24, height: Math.max(2, y[1] - y[3]), rx: 3, fill: d.warna }),
      s("line", { x1: x - 12, x2: x + 12, y1: y[2], y2: y[2], stroke: INK, "stroke-width": 2 }),
      s("rect", { x: x - 20, y: f.T, width: 40, height: f.B - f.T, fill: "transparent" })),
      [d.nama, ...["p95", "p75", "median", "p25", "p5"].map((n, k) => `${n}: ${fmt(d.q[4 - k], 1)}`)].join("\n")));
  });
  return f.svg;
}

/* Titik berpasangan simulasi dan pengukuran, dengan SD */
function gPasang({ judul, cats, seri, label, fmt }) {
  const v = seri.flatMap(r => r.v.map((a, i) => [a - (r.sd[i] || 0), a + (r.sd[i] || 0)]).flat()), a = Math.min(...v), b = Math.max(...v), t = (b - a || 1) * 0.1;
  const f = bingkai({ judul, x: { cats }, y: { min: a - t, max: b + t, label }, legenda: seri.map(r => ({ ...r, jenis: "titik" })), fmt });
  cats.forEach((c, i) => seri.forEach((r, j) => {
    const x = f.px(i) + (j - 0.5) * 20;
    f.svg.append(beriTip(s("g", {}, r.sd[i] ? galatBar(f, x, r.v[i] - r.sd[i], r.v[i] + r.sd[i]) : null,
      s("circle", { cx: x, cy: f.py(r.v[i]), r: 6, fill: r.warna, stroke: MUKA, "stroke-width": 2 })), `${c}, ${r.nama}\n${fmt(r.v[i], 2)} ± ${fmt(r.sd[i] || 0, 2)}`));
  }));
  return f.svg;
}

/* SF yang disarankan sepanjang jarak, skala log */
function gPita({ judul, pita, xlabel, kosong, fmt }) {
  const a = pita[0].a, b = pita.at(-1).b, px = v => 1 + (Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a)) * (W - 2);
  const svg = s("svg", { viewBox: `0 0 ${W} 66`, role: "img", "aria-label": judul, "font-family": FONT });
  pita.forEach(p => {
    const x = px(p.a), w = px(p.b) - x, nama = p.sf ? "SF" + p.sf : kosong, g = s("g", {}, s("rect", { x, y: 2, width: Math.max(1, w - 1), height: 26, fill: p.sf ? RAMP_SF[p.sf] : GRID }));
    if (ukur(nama) + 6 < w) g.append(teks(x + w / 2, 19, nama, { "text-anchor": "middle", fill: !p.sf ? INK : p.sf > 8 ? "var(--g-tinggi)" : "var(--g-rendah)" }));
    svg.append(beriTip(g, `${nama}\n${fmt(p.a, 0)} - ${fmt(p.b, 0)} m`));
  });
  let akhir = -99;
  const calon = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].filter(v => v >= a * 0.999 && v <= b * 1.001);
  calon.forEach(v => {
    const l = fmt(v), w = ukur(l), x = Math.min(W - w / 2, Math.max(w / 2, px(v)));
    if (x - w / 2 < akhir + 10) return;
    akhir = x + w / 2;
    svg.append(s("line", { x1: px(v), x2: px(v), y1: 28, y2: 33, stroke: AXIS }), teks(x, 46, l, { "text-anchor": "middle" }));
  });
  svg.append(teks(W / 2, 62, xlabel, { "text-anchor": "middle" }));
  return svg;
}

/* SVG ke PNG 3x dengan judul di atas */
async function kePng(svg, judul) {
  const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number), k = svg.cloneNode(true), g = s("g", { transform: "translate(16 44)" });
  g.append(...k.childNodes);
  const luar = s("svg", { width: w + 32, height: h + 60, viewBox: `0 0 ${w + 32} ${h + 60}`, "font-family": FONT, style: gayaGrafik("terang") },
    s("rect", { width: "100%", height: "100%", fill: MUKA }), teks(16, 28, judul, { fill: INK, "font-size": 16, "font-weight": 600 }), g);
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(luar));
  await img.decode();
  const c = document.createElement("canvas"); c.width = (w + 32) * 3; c.height = (h + 60) * 3;
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
