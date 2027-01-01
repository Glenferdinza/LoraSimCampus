/* Bagian tampilan yang dipakai versi Windows (app.js) dan versi HP (android/www/hp.js).
   Tiap versi menyediakan gambarForm, gambarJalan, gambarIsi, pindah, dan tampilGalat sendiri. */
"use strict";
const $ = id => document.getElementById(id);
const st = { cfg: null, meta: null, lang: "id", tab: "scenario", radius: 10, jalan: null, hasil: null, banding: null, kalibrasi: null, sf: null, galat: null, riwayat: [], pilih: {}, target: "90", rekom: null };
let simpan = {};   // setelan per model, supaya ganti model tidak menghapus isian
const cfgModel = v => st.cfg.model === v ? st.cfg : (simpan[v] ??= structuredClone(v === "kampus" ? st.meta.config_kampus : st.meta.config));

/* ---------- alat bantu ---------- */
function h(tag, attr = {}, ...anak) {
  const e = document.createElement(tag);
  for (const k in attr) {
    const v = attr[k];
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v != null && v !== false) e.setAttribute(k, v);
  }
  e.append(...anak.flat(Infinity).filter(x => x != null && x !== false));
  return e;
}
const t = (k, p = {}) => String(TEKS[st.lang][k] ?? k).replace(/\{(\w+)\}/g, (_, a) => p[a] ?? "");
const lokal = () => st.lang === "id" ? "id-ID" : "en-US";
const angka = (v, d = null) => v === "" || v == null ? "" : (Math.abs(v) < 0.5 * 10 ** -(d ?? 2) ? 0 : Number(v)).toLocaleString(lokal(), d == null ? { maximumFractionDigits: 2 } : { minimumFractionDigits: d, maximumFractionDigits: d });
const ambil = p => p.split(".").reduce((o, k) => o?.[k], st.cfg);
function pasang(p, v) { const k = p.split("."), a = k.pop(); k.reduce((o, x) => o[x], st.cfg)[a] = v; }
const namaKanal = v => v.replace(" (J4)", "").replace(/(\d+) kanal ?(join|tetap)?/, (_, n, j) => st.lang === "id" ? _ : `${n} ${{ join: "join ", tetap: "fixed " }[j] || ""}channel${n === "1" ? "" : "s"}`);
const kampus = () => st.cfg.model === "kampus";

async function api(nama, ...a) {
  let r;
  try {
    r = window.apiLokal ? await window.apiLokal(nama, ...a) : window.pywebview ? await window.pywebview.api[nama](...a)
      : await (await fetch("/api/" + nama, { method: "POST", body: JSON.stringify(a) })).json();
  } catch (e) { r = { ok: false, kode: "tak_terduga", param: { pesan: String(e) } }; }
  return r;
}
function pesanGalat(r) {
  const p = { ...r.param };
  if (p.field) p.field = t(p.field);
  for (const k of ["lo", "hi", "n"]) if (typeof p[k] === "number") p[k] = angka(p[k]);
  return (TEKS[st.lang].errors[r.kode] || r.kode).replace(/\{(\w+)\}/g, (_, a) => p[a] ?? "");
}

let toastT;
// "1.000" (Indonesia) dan "1,000" (Inggris) jadi "1000". Koma atau titik desimal dibiarkan.
function tanpaRibuan(v) {
  const s = String(v).trim();
  return st.lang === "id" ? (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(s) ? s.replaceAll(".", "") : s) : (/^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(s) ? s.replaceAll(",", "") : s);
}
function toast(isi, aksi) {
  const e = $("toast");
  e.replaceChildren(h("span", {}, isi), aksi ? h("button", { onclick: () => { e.classList.remove("ada"); aksi.fn(); } }, aksi.nama) : "");
  e.classList.add("ada");
  clearTimeout(toastT);
  toastT = setTimeout(() => e.classList.remove("ada"), aksi ? 8000 : 5000);
}

/* ---------- panel parameter ---------- */
const LABEL_ENERGI = { firmware: "energyFirmware", lorasim: "energyLorasim", manual: "energyManual" };
const namaEnergi = c => c.energi.tabel_arus === "manual" ? t("energyManualShort", { v: angka(c.energi.v_supply), i: angka(c.energi.i_tx_ma) }) : t(c.energi.tabel_arus === "lorasim" ? "energyShortLorasim" : "energyFirmware");
const energiManual = c => c.energi.tabel_arus === "manual";
const RUMUS = ["weissberger", "itu_vegetasi", "hata_kota", "hata_suburban", "p1411_los", "p1411_perumahan", "p1411_gedung", "dua_sinar", "ruang_bebas", "log_distance"];
const LABEL_RUMUS = Object.fromEntries(RUMUS.map(m => [m, "pl_" + m]));
const logDistance = c => c.propagasi.model === "log_distance", pakaiTinggi = c => /^(hata|dua)/.test(c.propagasi.model);
/* Medan tidak disimpan di skenario: namanya dikenali dari nilai rumusnya */
const nilaiSama = (a, b) => a === b || (a != null && a !== "" && b != null && Number(String(a).replace(",", ".")) === Number(b));
const namaMedan = c => st.meta.medan.find(({ id, ...v }) => Object.keys(v).every(k => nilaiSama(c.propagasi[k], v[k])))?.id || "sendiri";
function pakaiMedan(id) { const { id: _, ...v } = st.meta.medan.find(m => m.id === id); Object.assign(st.cfg.propagasi, v); }
const BAGIAN = [
  ["secEnergy", [["energyTable", "energi.tabel_arus", { opsi: ["lorasim", "firmware", "manual"], label: LABEL_ENERGI, lebar: true, gambar: true, ket: () => ({ lorasim: "energyHintLorasim", firmware: "energyHintFirmware", manual: "energyHintManual" })[st.cfg.energi.tabel_arus] }],
    ["vSupply", "energi.v_supply", { bila: energiManual }], ["iTx", "energi.i_tx_ma", { bila: energiManual, ket: "iTxHint" }], ["iRx", "energi.i_rx_ma", { bila: energiManual, ket: "iRxHint" }]]],
  ["secTime", [["date", "tanggal"], ["start", "mulai"], ["end", "simulasi.jam_selesai", { type: "time" }], ["runs", "simulasi.jumlah_run", { ket: "runsHint" }], ["seed", "simulasi.seed_awal"]]],
  ["secLorawan", [["sf", "sf"], ["mode", "lorawan.mode", { opsi: ["unconfirmed", "confirmed"] }], ["channels", "radio.rencana_kanal", { opsi: "kanal", lebar: true }],
    ["maxTries", "lorawan.maks_percobaan_confirmed", { mati: () => st.cfg.lorawan.mode !== "confirmed" }], ["traffic", "trafik.model", { opsi: ["periodik", "eksponensial"], lebar: true }]]],
  ["secRadio", [["txPower", "radio.tx_power_dbm", { mati: kampus, ket: () => kampus() && "txLocked" }], ["payload", "radio.payload_app_byte"], ["overhead", "radio.lorawan_overhead_byte", { ket: "overheadHint" }], ["gain", "gain", { teori: true }]]],
  ["secProp", [["medan", "medan", { lebar: true, ket: () => "medanHint_" + namaMedan(st.cfg), teori: true }],
    ["rumus", "propagasi.model", { opsi: RUMUS, label: LABEL_RUMUS, lebar: true, gambar: true, ket: () => "plHint_" + st.cfg.propagasi.model, teori: true }],
    ["koreksi", "propagasi.koreksi_db", { ket: "koreksiHint", bila: c => !logDistance(c), teori: true }],
    ["hTx", "propagasi.h_tx_m", { bila: pakaiTinggi, teori: true }], ["hRx", "propagasi.h_rx_m", { bila: pakaiTinggi, teori: true }],
    ["gamma", "propagasi.gamma", { ket: "gammaHint", bila: logDistance, teori: true }], ["pl0", "propagasi.pl_d0_db", { ket: "pl0Hint", bila: logDistance, teori: true }], ["sigma", "propagasi.sigma_shadowing_db", { teori: true }]]],
  ["secGateway", [["sens", "gateway.tabel_sensitivitas", { opsi: ["lorasim", "sx1276"], label: { lorasim: "sensLorasim", sx1276: "sensSx" }, lebar: true, teori: true }],
    ["capture", "gateway.ambang_capture_db", { ket: "captureHint" }], ["full", "simulasi.full_collision", { cek: true, ket: "fullHint" }], ["snrMax", "gateway.snr_maks_db"], ["rssiRef", "rssi_ref_default", { ket: "rssiRefHint" }]]],
];

function kolom([label, path, o = {}]) {
  if ((o.teori && kampus()) || (o.bila && !o.bila(st.cfg))) return null;
  const id = "f-" + label, mati = o.mati?.(), salah = st.galat?.param?.field === label;
  const ket = typeof o.ket === "function" ? o.ket() : o.ket;
  const dasar = { id, disabled: mati, "aria-invalid": salah && "true", "aria-describedby": (ket || salah) ? id + "-k" : null };
  let isi;
  if (path === "sf") {
    return h("div", { class: "baris lebar" }, h("span", { id }, t(label)),
      h("div", { class: "seg penuh", role: "group", "aria-labelledby": id }, [7, 8, 9, 10, 11, 12].map(n => {
        const d = st.cfg.simulasi.sf_list, ada = d.includes(n);
        return h("button", { type: "button", "aria-pressed": String(ada), "aria-label": "SF" + n, onclick: () => { st.cfg.simulasi.sf_list = ada ? d.filter(x => x !== n) : [...d, n].sort((a, b) => a - b); st.galat = null; gambarForm("SF" + n); gambarJalan(); } }, n);
      })), st.galat?.kode === "pilih_sf" && h("div", { class: "galat" }, pesanGalat(st.galat)));
  }
  const ubah = f => ev => { f(ev.target); if (st.galat) { st.galat = null; ev.target.removeAttribute("aria-invalid"); const k = $(id + "-k"); if (k) { k.className = "ket"; k.textContent = ket ? t(ket) : ""; } gambarJalan(); } };
  if (path === "tanggal" || path === "mulai") {
    const [a, b] = st.cfg.simulasi.waktu_mulai.split(" ");
    isi = h("input", { ...dasar, type: path === "tanggal" ? "date" : "time", oninput: ubah(e => {
      const [x, y] = st.cfg.simulasi.waktu_mulai.split(" ");
      st.cfg.simulasi.waktu_mulai = path === "tanggal" ? e.value + " " + y : x + " " + (e.value ? e.value + ":00" : "");
    }) });
    isi.value = path === "tanggal" ? a : (b || "").slice(0, 5);
  } else if (path === "gain") {
    const r = st.cfg.radio;
    isi = h("input", { ...dasar, type: "text", inputmode: "decimal", oninput: ubah(e => Object.assign(r, { gain_antena_tx_dbi: e.value, gain_antena_rx_dbi: 0, rugi_kabel_db: 0 })) });
    isi.value = typeof r.gain_antena_tx_dbi === "number" ? angka(r.gain_antena_tx_dbi + r.gain_antena_rx_dbi - r.rugi_kabel_db) : r.gain_antena_tx_dbi;
  } else if (path === "medan") {
    const kini = namaMedan(st.cfg), d = st.meta.medan.map(m => m.id);
    isi = h("select", { ...dasar, onchange: ev => { pakaiMedan(ev.target.value); st.galat = null; gambarForm(id); gambarJalan(); } },
      (kini === "sendiri" ? ["sendiri", ...d] : d).map(v => h("option", { value: v, disabled: v === "sendiri" }, t("medan_" + v))));
    isi.value = kini;
  } else if (o.opsi) {
    const d = o.opsi === "kanal" ? st.meta.kanal : o.opsi;
    isi = h("select", { ...dasar, onchange: ev => { pasang(path, ev.target.value); if (path === "propagasi.model") { st.cfg.propagasi.koreksi_db = 0; } if (path === "lorawan.mode" || o.gambar) gambarForm(id); } },
      d.map(v => h("option", { value: v }, o.opsi === "kanal" ? namaKanal(v) : t(o.label?.[v] || v))));
    isi.value = ambil(path);
  } else if (o.cek) {
    isi = h("input", { ...dasar, type: "checkbox", onchange: ev => pasang(path, ev.target.checked) });
    isi.checked = !!ambil(path);
  } else {
    isi = h("input", { ...dasar, type: o.type || "text", inputmode: "decimal", oninput: ubah(e => pasang(path, e.value)) });
    const v = path === "radio.tx_power_dbm" && kampus() ? st.meta.kampus.tx : ambil(path);
    isi.value = typeof v === "number" ? v.toLocaleString(lokal(), { useGrouping: false, maximumFractionDigits: 4 }) : v ?? "";
  }
  return h("div", { class: "baris" + (o.lebar ? " lebar" : "") }, h("label", { for: id }, t(label)), isi,
    (ket || salah) && h("div", { class: salah ? "galat" : "ket", id: id + "-k" }, salah ? pesanGalat(st.galat) : t(ket)));
}

function gantiModel(v) {
  if (st.cfg.model === v) return;
  const baru = cfgModel(v);
  simpan[st.cfg.model] = st.cfg;
  st.cfg = baru;
  st.galat = null;
  paskan();
  gambarForm(t(v === "kampus" ? "modelCampus" : "modelTheory")); gambarJalan();
  if (st.tab === "scenario") gambarIsi();
}

/* ---------- setelan sebagai teks, untuk perbandingan dan laporan ---------- */
function setelan(c) {
  const nilai = p => p.split(".").reduce((o, k) => o?.[k], c), r = c.radio;
  const out = BAGIAN.flatMap(([, isi]) => isi).filter(([, , o = {}]) => !(o.teori && c.model === "kampus") && (!o.bila || o.bila(c))).map(([label, path, o = {}]) => {
    let v = path === "tanggal" ? c.simulasi.waktu_mulai.split(" ")[0] : path === "mulai" ? c.simulasi.waktu_mulai.slice(11, 16)
      : path === "medan" ? t("medan_" + namaMedan(c)) : path === "sf" ? c.simulasi.sf_list.join(", ") : path === "gain" ? r.gain_antena_tx_dbi + r.gain_antena_rx_dbi - r.rugi_kabel_db : nilai(path);
    if (label === "pl0" && v == null) v = t("freeSpace");
    v = o.cek ? t(v ? "yes" : "no") : o.opsi === "kanal" ? namaKanal(v) : o.opsi ? t(o.label?.[v] || v) : typeof v === "number" ? angka(v) : v;
    return [t(label), v];
  });
  return [[t("model"), t(c.model === "kampus" ? "modelCampus" : "modelTheory")], ...out,
    [t("nodes"), c.nodes.filter(n => n.aktif).map(n => t("nodeText", { id: n.id, d: angka(n.jarak_m, 1), i: angka(n.interval_s) })).join("; ")]];
}

/* ---------- riwayat hasil selama aplikasi terbuka ---------- */
function catat(R) {
  R.no = (st.riwayat.at(-1)?.no || 0) + 1; R.jam = new Date();
  st.riwayat = [...st.riwayat, R].slice(-8);
  const [x, y] = R.config.simulasi.sf_list, dulu = st.riwayat.at(-2);
  st.pilih = dulu ? { a: [dulu.no, dulu.config.simulasi.sf_list[0]], b: [R.no, x] } : { a: [R.no, x], b: [R.no, y ?? x] };
}

/* ---------- jalankan ---------- */
const lama = d => d < 90 ? t("sec", { n: Math.max(1, d < 10 ? Math.round(d) : Math.round(d / 5) * 5) }) : t("min", { n: Math.round(d / 60) });

async function mulai(sweep) {
  if (st.jalan) return;
  st.galat = null; st.info = null;
  st.jalan = { p: 0, t0: performance.now() };
  gambarJalan();
  const r = await api("jalankan", st.cfg, sweep);
  if (!r.ok) { st.jalan = null; return tampilGalat(r); }
  const cek = async () => {
    const q = await api("status"), d = q.data;
    if (!q.ok) { st.jalan = null; return tampilGalat(q); }
    if (d.fase === "jalan") { Object.assign(st.jalan, d); gambarJalan(); return setTimeout(cek, 200); }
    const detik = (performance.now() - st.jalan.t0) / 1000;
    st.jalan = null;
    if (d.fase === "gagal") return tampilGalat(d);
    if (d.fase === "selesai") {
      st.hasil = d.hasil;
      st.sf = d.hasil.config.simulasi.sf_list[0];
      if (d.hasil.jenis === "simulasi") catat(d.hasil);
      st.info = t("done", { t: lama(detik) });
      pindah("result");
    } else st.info = t("stopped");
    gambarJalan();
  };
  setTimeout(cek, 120);
}

/* ---------- skenario: peta dan tabel node ---------- */
const jarak = n => { const d = parseFloat(String(n.jarak_m).replace(",", ".")); return d > 0 ? d : 0.1; };
const terjauh = () => Math.max(...st.cfg.nodes.map(jarak)), MAKS_M = 50000;
function paskan() {
  const m = terjauh() * 1.2, p = 10 ** Math.floor(Math.log10(m));
  st.radius = Math.min(MAKS_M, [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(k => k * p).find(k => k >= m));
}
// Radius berikutnya di deret 1, 2, 5, 10, ...
function geserRadius(arah) {
  const deret = [-1, 0, 1, 2, 3, 4].flatMap(e => [1, 2, 5].map(k => +(k * 10 ** e).toPrecision(1))).filter(r => r <= MAKS_M);
  return arah > 0 ? deret.find(r => r > st.radius * 1.001) : deret.findLast(r => r < st.radius * 0.999 && r >= terjauh());
}
function setRadius(r) { if (r) st.radius = r; gambarPeta(); }
// Peta tidak bisa lebih kecil dari node terjauh. Sebut nodenya supaya jelas apa yang menahan.
function kabariTertahan() {
  const n = st.cfg.nodes.find(n => jarak(n) === terjauh());
  toast(t("radiusHeld", { id: n.id, d: angka(jarak(n), 1) }));
}
function kecilkanPeta() { const r = geserRadius(-1); r ? setRadius(r) : kabariTertahan(); }
function ketikRadius(ev) {
  const v = parseFloat(tanpaRibuan(ev.target.value).replace(",", "."));
  if (v > 0) { st.radius = Math.min(MAKS_M, Math.max(v, terjauh())); if (v < terjauh()) kabariTertahan(); }
  ev.target.value = angka(st.radius);
  gambarPeta();
}
let hurufPeta = 12;      // versi HP lebih besar karena petanya digambar lebih kecil
function gambarPeta() {
  const svg = $("peta"), C = 200, k = 178 / st.radius, { lo, hi } = st.meta.kampus, isi = [];
  if (!svg) return;
  const fokus = document.activeElement?.dataset?.i;
  if (kampus()) isi.push(s("path", { "fill-rule": "evenodd", fill: "var(--g-area)", d: [Math.min(hi * k, 260), lo * k].map(r => `M${C - r} ${C}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join("") }));
  for (let i = 1; i <= 4; i++) { const r = 178 * i / 4; isi.push(s("circle", { cx: C, cy: C, r, fill: "none", stroke: "var(--g-cincin)" }), teks(C + 4, C - r - 3, angka(st.radius * i / 4) + " m", { "font-size": hurufPeta - 1 })); }
  const petak = [[C - 26, C + 10, 52, 16], [C - 8, C - 8, 16, 16]], letak = {};      // ruang yang sudah terpakai
  const xy = st.cfg.nodes.map(n => { const d = jarak(n) * k, a = n.sudut_deg * Math.PI / 180; return [C + d * Math.cos(a), C - d * Math.sin(a)]; });
  xy.forEach(([x, y]) => petak.push([x - 10, y - 10, 20, 20]));
  for (let i = 1; i <= 4; i++) petak.push([C + 2, C - 178 * i / 4 - 14, ukur(angka(st.radius * i / 4) + " m", hurufPeta - 1) + 4, hurufPeta + 2]);
  xy.forEach(([x, y], i) => {
    const w = ukur(`${st.cfg.nodes[i].id}, ${angka(jarak(st.cfg.nodes[i]), 1)} m`, hurufPeta) + 6, calon = [];
    for (const j of [0, 14, 28, 42]) calon.push([x - w / 2, y - 28 - j], [x - w / 2, y + 12 + j], [x + 13, y - 8 - j], [x - 13 - w, y - 8 - j], [x + 13, y - 8 + j], [x - 13 - w, y - 8 + j]);
    const tumpuk = ([a, b]) => petak.reduce((q, [c, d, e, f]) => q + Math.max(0, Math.min(a + w, c + e) - Math.max(a, c)) * Math.max(0, Math.min(b + hurufPeta + 4, d + f) - Math.max(b, d)), 0) + (a < 0 || a + w > 400 || b < 0 || b > 396 - hurufPeta ? 1e5 : 0);
    let p = calon[0], m = Infinity;
    for (const c of calon) { const q = tumpuk(c); if (q < m) { m = q; p = c; } if (!q) break; }
    letak[i] = [p[0] + w / 2, p[1] + hurufPeta]; petak.push([p[0], p[1], w, hurufPeta + 4]);
  });
  const simpul = [], halo = { "font-size": hurufPeta, fill: INK, stroke: MUKA, "stroke-width": 3, "paint-order": "stroke" };
  st.cfg.nodes.forEach((n, i) => {
    const d = jarak(n) * k, a = n.sudut_deg * Math.PI / 180, x = C + d * Math.cos(a), y = C - d * Math.sin(a), w = n.aktif ? WARNA[i] : "var(--g-mati)";
    isi.push(s("line", { x1: C, y1: C, x2: x, y2: y, stroke: w, "stroke-width": 1.5 }));
    const g = s("g", { class: "node", tabindex: 0, role: "button", "data-i": i, "aria-label": t("nodeAria", { id: n.id, d: angka(jarak(n), 1) }) },
      s("circle", { cx: x, cy: y, r: 20, fill: "transparent" }), s("circle", { class: "cincin", cx: x, cy: y, r: 10, fill: w, stroke: MUKA, "stroke-width": 2 }),
      teks(...letak[i], `${n.id}, ${angka(jarak(n), 1)} m`, { "text-anchor": "middle", ...halo }));
    simpul.push(g);
  });
  isi.push(s("rect", { x: C - 7, y: C - 7, width: 14, height: 14, rx: 2, fill: INK }), teks(C, C + 10 + hurufPeta, t("gateway"), { "text-anchor": "middle", ...halo }), ...simpul);
  svg.replaceChildren(...isi);
  if (document.activeElement !== $("rad")) $("rad").value = angka(st.radius);
  $("r-plus").disabled = !geserRadius(1);
  if (fokus != null) svg.querySelector(`[data-i="${fokus}"]`)?.focus();
  window.sesudahPeta?.();
  jadwalRekom();
}

/* ---------- rekomendasi SF ---------- */
let rekomT, rekomNo = 0;
function jadwalRekom() {
  clearTimeout(rekomT);
  rekomT = setTimeout(async () => {
    const no = ++rekomNo, r = await api("rekomendasi", st.cfg, st.target);
    if (no !== rekomNo) return;      // sudah ada permintaan yang lebih baru
    st.rekom = r; gambarRekom();
  }, 250);
}
function gambarRekom() {
  const e = $("rekom"), r = st.rekom; if (!e || !r) return;
  if (!r.ok) return e.replaceChildren(h("p", { class: "galat" }, pesanGalat(r)));
  e.replaceChildren(...(window.isiRekomHp || isiRekom)(r.data));
}
function isiRekom(d) {
  return [tabel([{ judul: t("node"), v: x => x.id, kiri: true }, { judul: t("distance"), v: x => x.jarak_m, d: 1 },
    { judul: t("bestSf"), v: x => x.sf == null ? t("noData") : "SF" + x.sf + (x.cukup ? "" : ", " + t("belowTarget")), kiri: true },
    { judul: t("pdr"), v: x => x.pdr ?? "", d: 1 }, { judul: t("eOk"), v: x => x.e ?? "" }], d.node),
    h("div", { class: "pita" }, gPita({ judul: t("bandTitle"), pita: d.pita, xlabel: t("distAxis"), kosong: t("belowTarget"), fmt: (v, q) => angka(v, q) }))];
}
function setPosisi(i, dx, dy) {
  const n = st.cfg.nodes[i], k = 178 / st.radius;
  n.sudut_deg = Math.round(Math.atan2(dy, dx) * 1800 / Math.PI) / 10;
  n.jarak_m = Math.round(Math.max(0.1, Math.min(st.radius, Math.hypot(dx, dy) / k)) * 10) / 10;
  const e = $("j-" + i); if (e) e.value = n.jarak_m.toLocaleString(lokal(), { useGrouping: false });
  st.galat = null; gambarJalan(); gambarPeta();
}
function buatPeta() {
  let seret = null;
  const titik = ev => { const b = $("peta").getBoundingClientRect(), q = 400 / b.width; return [(ev.clientX - b.left) * q - 200, 200 - (ev.clientY - b.top) * q]; };
  const svg = s("svg", { id: "peta", class: "peta", viewBox: "0 0 400 400", role: "group", "aria-label": t("mapLabel"), "font-family": FONT });
  svg.addEventListener("pointerdown", ev => {
    const g = ev.target.closest(".node"); if (!g) return;
    const i = +g.dataset.i, n = st.cfg.nodes[i], [x, y] = titik(ev), d = jarak(n) * 178 / st.radius, a = n.sudut_deg * Math.PI / 180;
    seret = { i, ox: d * Math.cos(a) - x, oy: d * Math.sin(a) - y };
    svg.setPointerCapture(ev.pointerId);
  });
  svg.addEventListener("pointermove", ev => { if (seret) { const [x, y] = titik(ev); setPosisi(seret.i, x + seret.ox, y + seret.oy); } });
  svg.addEventListener("pointerup", () => {   // dilepas di tepi: peta melebar supaya bisa ditarik lebih jauh
    if (seret && jarak(st.cfg.nodes[seret.i]) >= st.radius * 0.99) setRadius(geserRadius(1));
    seret = null;
  });
  svg.addEventListener("pointercancel", () => seret = null);
  svg.addEventListener("keydown", ev => {
    const g = ev.target.closest(".node"), g2 = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, 5], ArrowRight: [0, -5] }[ev.key];
    if (!g || !g2) return;
    ev.preventDefault();
    const n = st.cfg.nodes[+g.dataset.i], k = 178 / st.radius, d = Math.max(0.1, jarak(n) + g2[0] * st.radius / 100) * k, a = (n.sudut_deg + g2[1]) * Math.PI / 180;
    setPosisi(+g.dataset.i, d * Math.cos(a), d * Math.sin(a));
  });
  return svg;
}

/* ---------- hasil ---------- */
const SEBAB = [["tabrakan", "causeCollision"], ["di_bawah_sensitivitas", "causeSens"], ["hilang_di_link", "causeLink"], ["hilang_saat_ack", "causeAck"], ["gateway_penuh", "causeFull"]];
function tabel(kolom_, baris) {
  return h("div", { class: "gulir" }, h("table", {}, h("thead", {}, h("tr", {}, kolom_.map(k => h("th", { class: (k.kiri ? "kiri" : "") + (String(k.judul).split(" ").length < 3 ? " pendek" : ""), scope: "col" }, k.judul)))),
    h("tbody", {}, baris.map(b => h("tr", {}, kolom_.map(k => { const v = k.v(b); return h("td", { class: k.kiri && "kiri" }, typeof v === "number" ? angka(v, k.d ?? 2) : v); }))))));
}
function kartuGrafik(nama, judul, svg) {
  return h("div", { class: "kartu" }, h("div", { class: "atas" }, h("h3", {}, judul),
    h("button", { class: "btn tipis", "aria-label": `${t("savePng")}: ${judul}`, onclick: async () => { const r = await api("simpan_png", nama, await kePng(svg, judul)); r.ok ? toast(t("saved", { p: r.data })) : toast(pesanGalat(r)); } }, t("savePng"))), svg);
}
function pilihSf(daftar) {
  if (daftar.length < 2) return null;
  return [h("span", { id: "l-sf" }, t("showSf")), h("div", { class: "seg", role: "group", "aria-labelledby": "l-sf" }, daftar.map(x => h("button", { "aria-pressed": String(st.sf === x), onclick: () => { st.sf = x; const y = $("isi").scrollTop; gambarIsi(); $("isi").scrollTop = y; } }, "SF" + x)))];
}
const kosong = () => h("div", { class: "kosong" }, h("h2", {}, t("noResult")), h("p", { class: "sub" }, t("noResultText")));
const fmtJam = c => { const a = new Date(c.simulasi.waktu_mulai.replace(" ", "T")); return v => new Date(+a + v * 1000).toLocaleTimeString(lokal(), { hour: "2-digit", minute: "2-digit", hour12: false }); };
function tickJam(c, maks) {
  const a = new Date(c.simulasi.waktu_mulai.replace(" ", "T")), l = [60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 14400].find(x => maks / x <= 7) || 14400;
  const awal = (l - (a.getHours() * 3600 + a.getMinutes() * 60) % l) % l, o = [];
  for (let v = awal; v <= maks; v += l) o.push(v);
  return o;
}

const aktifR = R => R.config.nodes.filter(n => n.aktif);
const barisNode = (R, sf, id) => R.ringkasan.find(r => r.sf === sf && r.node === id);
/* Gabungan semua node aktif untuk satu SF */
function jumlahSf(R, sf) {
  const jml = k => aktifR(R).reduce((a, n) => a + (barisNode(R, sf, n.id)[k + "_mean"] || 0), 0);
  const sb = SEBAB.map(([k, l]) => [jml(k), l]).sort((a, b) => b[0] - a[0])[0], ok = jml("diterima"), ps = jml("pesan");
  const rata = k => { const v = aktifR(R).map(n => barisNode(R, sf, n.id)[k]).filter(x => x !== ""); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  return { pdr: ps ? 100 * ok / ps : 0, sebab: sb[0] > 0 ? t(sb[1]) : t("none"), e: ok ? jml("Etot_node_mJ") / ok : "", tabrakan: jml("tabrakan"), pesan: ps, rssi: rata("rssi_mean_mean"), snr: rata("snr_mean_mean"), ...R.info.find(i => i.sf === sf) };
}
function tabelSf(R) {
  const c = R.config, K = (judul, k, d) => ({ judul: t(judul), v: r => r[k], d });
  return h("div", { class: "kartu" }, h("h3", {}, t("perSf")), tabel([{ judul: "SF", v: r => "SF" + r.sf, kiri: true }, K("pdr", "pdr"), { judul: t("cause"), v: r => r.sebab, kiri: true }, K("eOk", "e"), K("ePkt", "Epkt_mJ"), K("airtime", "airtime_ms"),
    c.lorawan.mode === "confirmed" && K("ackAir", "airtime_ack_ms"), c.model === "teori" && K("sensDbm", "sensitivitas_dBm"), c.model === "teori" && K("noise", "noise_floor_dBm", 1)].filter(Boolean), c.simulasi.sf_list.map(x => ({ sf: x, ...jumlahSf(R, x) }))));
}
function grafikHasil(R, sf, bersama = true) {
  const c = R.config, sfs = c.simulasi.sf_list, aktif = aktifR(R), warna = id => WARNA[c.nodes.findIndex(n => n.id === id)];

  const per = (sf, id) => barisNode(R, sf, id), ids = aktif.map(n => n.id), G = R.grafik;
  const jml = (sf_, k) => ids.reduce((a, id) => a + (per(sf_, id)[k + "_mean"] || 0), 0), info = x => R.info.find(i => i.sf === x);
  const sebab = SEBAB.filter(([k]) => sfs.some(x => jml(x, k) > 0)), jam = fmtJam(c);
  const seri = d => d.filter(r => r.sf === sf).map(r => ({ nama: r.node, warna: warna(r.node), titik: r.titik }));
  const maksT = Math.max(1, ...G.energi_waktu.flatMap(r => r.titik.map(a => a[0]))), ticks = tickJam(c, maksT);
  const f0 = (v, d) => angka(v, d), gr = [];
  if (bersama) gr.push(["drop_rate", t("gDrop"), gBatang({ judul: t("gDrop"), cats: ids, label: t("drop"), fmt: f0, seri: sfs.map(x => ({ nama: "SF" + x, warna: RAMP_SF[x], v: ids.map(id => per(x, id).dropRate_persen_mean), sd: ids.map(id => per(x, id).dropRate_persen_std) })) })]);
  if (sebab.length) gr.push(["penyebab_sf" + sf, `${t("gCause")}, SF${sf}`, gTumpuk({ judul: t("gCause"), cats: ids, label: t("gCauseY"), fmt: f0, seri: sebab.map(([k, l]) => ({ nama: t(l), warna: WARNA[SEBAB.findIndex(q => q[0] === k)], v: ids.map(id => per(sf, id)[k + "_mean"] || 0) })) })]);
  if (G.pdr_jarak) {
    const p = G.pdr_jarak.find(q => q.sf === sf);
    gr.push(["pdr_jarak_sf" + sf, `${t("gPdrDist")}, SF${sf}`, gJarak({ judul: t("gPdrDist"), kurva: p.kurva, ukurTitik: p.ukur, namaKurva: t("estimate"), namaUkur: t("measured"), namaSim: t("simulated"), label: t("pdr"), xlabel: t("distAxis"), fmt: f0, min: 0, max: 105, klip: 100,
      simTitik: aktif.map(n => ({ nama: n.id, warna: warna(n.id), x: n.jarak_m, y: per(sf, n.id).pdr_persen_mean, sd: per(sf, n.id).pdr_persen_std })) })]);
  } else {
    const sim = aktif.filter(n => per(sf, n.id).rssi_mean_mean !== "");
    gr.push(["rssi_jarak_sf" + sf, `${t("gRssiDist")}, SF${sf}`, gJarak({ judul: t("gRssiDist"), kurva: G.rssi_jarak.kurva, pita: G.rssi_jarak.sigma, namaKurva: t("modelLine"), namaSim: t("simulated"), label: t("rssi"), xlabel: t("distAxis"), fmt: f0,
      batas: { nama: t("sensLine"), v: info(sf).sensitivitas_dBm }, simTitik: sim.map(n => ({ nama: n.id, warna: warna(n.id), x: n.jarak_m, y: per(sf, n.id).rssi_mean_mean })) })]);
  }
  if (seri(G.rssi_waktu).some(r => r.titik.length)) gr.push(["rssi_waktu_sf" + sf, `${t("gRssiTime")}, SF${sf}`, gGaris({ judul: t("gRssiTime"), seri: seri(G.rssi_waktu), label: t("rssi"), fmt: f0, xfmt: jam, xticks: ticks })]);
  const box = G.snr.filter(r => r.sf === sf);
  if (box.length) gr.push(["snr_sf" + sf, `${t("gSnr")}, SF${sf}`, gKotak({ judul: t("gSnr"), label: t("snr"), fmt: f0, data: box.map(r => ({ nama: r.node, warna: warna(r.node), q: r.q })) })]);
  gr.push(["energi_sf" + sf, `${t("gEnergy")}, SF${sf}`, gGaris({ judul: t("gEnergy"), seri: seri(G.energi_waktu), label: t("energyJ"), fmt: f0, xfmt: jam, xticks: ticks, nol: true })]);
  return gr;
}
function tabelNode(R) {
  const conf = R.config.lorawan.mode === "confirmed", K = (judul, k, d) => ({ judul: t(judul), v: r => r[k], d });
  return h("div", { class: "kartu" }, h("h3", {}, t("perNode")), tabel([{ judul: "SF", v: r => "SF" + r.sf, kiri: true }, { judul: t("node"), v: r => r.node, kiri: true }, K("distance", "jarak_m", 1), K("messages", "pesan_mean", 0), K("pdr", "pdr_persen_mean"), K("sdPdr", "pdr_persen_std"),
      ...SEBAB.filter(([k]) => R.ringkasan.some(r => r[k + "_mean"] > 0)).map(([k, l]) => K(l, k + "_mean", 1)), conf && K("ack", "rasio_ack_persen_mean"), conf && K("retx", "retransmisi_per_pesan_mean", 3), conf && K("latency", "latensi_ms_mean_mean", 0),
      K("rssi", "rssi_mean_mean", 1), K("snr", "snr_mean_mean", 1), K("eTot", "Etot_node_mJ_mean", 0), K("eOk", "E_per_paket_berhasil_mJ_mean")].filter(Boolean), R.ringkasan));
}

function grafikSweep(R, sf) {
  const baris = R.ringkasan.map(r => ({ ...r, ackPct: r.transmisi_mean ? 100 * r.hilang_saat_ack_mean / r.transmisi_mean : 0 })), n = R.config.nodes.length;
  const g = (nama, judul, k, label, sd = true, maks) => {
    const seri = ["unconfirmed", "confirmed"].map((m, i) => ({ nama: t(m), warna: WARNA[i], titik: baris.filter(r => r.sf === sf && r.mode === m && r[k] !== "").sort((a, b) => a.n_node_aktif - b.n_node_aktif).map(r => [r.n_node_aktif, r[k], sd ? r[k.replace(/_mean$/, "_std")] : 0]) }));
    return seri.some(r => r.titik.length) && [`${nama}_sf${sf}`, `${judul}, SF${sf}`, gGaris({ judul, seri, label, xlabel: t("activeNodes"), fmt: (v, d) => angka(v, d), xfmt: v => angka(v), xticks: Array.from({ length: n }, (_, i) => i + 1), titik: true, klip: k === "pdr_persen_mean" ? 100 : undefined, nol: k !== "pdr_persen_mean", maks })];
  };
  return [g("pdr_node", t("gPdrN"), "pdr_persen_mean", t("pdr"), true, 101), g("energi_node", t("gEnergyN"), "E_per_paket_berhasil_mJ_mean", t("mj")), g("hilang_ack", t("gAckN"), "ackPct", t("pctTx"), false), g("kirim_ulang", t("gRetxN"), "retransmisi_per_pesan_mean", t("perMsg"))].filter(Boolean);
}
function tabelSweep(R) {
  const K = (judul, k, d) => ({ judul: t(judul), v: r => r[k], d });
  return h("div", { class: "kartu" }, h("h3", {}, t("perScenario")), tabel([{ judul: "SF", v: r => "SF" + r.sf, kiri: true }, { judul: t("mode"), v: r => t(r.mode), kiri: true }, K("activeNodes", "n_node_aktif", 0), K("pdr", "pdr_persen_mean"), K("sdPdr", "pdr_persen_std"), K("ack", "rasio_ack_persen_mean"), K("retx", "retransmisi_per_pesan_mean", 3), K("latency", "latensi_ms_mean_mean", 0), K("collisions", "tabrakan_mean", 1), K("lostAck", "hilang_saat_ack_mean", 1), K("eOk", "E_per_paket_berhasil_mJ_mean")],
      [...R.ringkasan].sort((a, b) => a.sf - b.sf || b.mode.localeCompare(a.mode) || a.n_node_aktif - b.n_node_aktif)));
}

/* ---------- perbandingan dua hasil ---------- */
const namaR = R => t("runName", { no: R.no, model: t(R.config.model === "kampus" ? "modelCampus" : "modelTheory"), mode: t(R.config.lorawan.mode), n: aktifR(R).length, jam: R.jam.toLocaleTimeString(lokal(), { hour: "2-digit", minute: "2-digit" }) });
function isiBanding() {
  const L = st.riwayat, kepala = h("div", { class: "kepala" }, h("div", {}, h("h2", {}, t("compareRuns")), h("p", { class: "sub" }, t("compareRunsText"))));
  if (!L.length) return [kepala];
  for (const k of ["a", "b"]) if (!L.some(R => R.no === st.pilih[k][0])) st.pilih[k] = [L[0].no, L[0].config.simulasi.sf_list[0]];
  const [[A, sa], [B, sb]] = ["a", "b"].map(k => [L.find(R => R.no === st.pilih[k][0]), st.pilih[k][1]]), a = jumlahSf(A, sa), b = jumlahSf(B, sb);
  const pilihan = (k, label, R) => {
    const e = h("select", { id: "banding-" + k, onchange: ev => { st.pilih[k] = ev.target.value.split("|").map(Number); gambarIsi(); $("banding-" + k).focus(); } },
      L.map(q => h("optgroup", { label: namaR(q) }, q.config.simulasi.sf_list.map(x => h("option", { value: q.no + "|" + x }, `${q.no}. SF${x}`)))));
    e.value = st.pilih[k].join("|");
    return h("div", { class: "kartu" }, h("div", { class: "atur", style: "margin:0" }, h("i", { class: "titik", style: `margin:0;background:${WARNA[k === "a" ? 0 : 1]}` }), h("label", { for: "banding-" + k }, h("b", {}, label)), e),
      h("p", { class: "ket", style: "margin:6px 0 0" }, namaR(R)));
  };
  const beda = (x, y, d) => typeof x === "number" && typeof y === "number" ? (y - x > 0.5 * 10 ** -d ? "+" : "") + angka(y - x, d) : "";
  const metrik = [["pdr", "pdr", 2], ["eOk", "e", 2], ["ePkt", "Epkt_mJ", 2], ["airtime", "airtime_ms", 2], ["rssi", "rssi", 1], ["snr", "snr", 1], ["messagesRun", "pesan", 0], ["collisionsRun", "tabrakan", 1]]
    .map(([l, k, d]) => ({ l: t(l), a: angka(a[k], d), b: angka(b[k], d), s: beda(a[k], b[k], d) }));
  metrik.push({ l: t("cause"), a: a.sebab, b: b.sebab, s: "" });
  const na = `A, SF${sa}`, nb = `B, SF${sb}`, ids = [...new Set([...aktifR(A), ...aktifR(B)].map(n => n.id))], f = (v, d) => angka(v, d);
  const perNode = k => [[A, sa, na], [B, sb, nb]].map(([R, x, nama], i) => ({
    nama, warna: WARNA[i], sd: ids.map(id => barisNode(R, x, id)?.[k + "_std"] || 0),
    v: ids.map(id => { const v = barisNode(R, x, id)?.[k + "_mean"]; return v === "" || v == null ? null : v; }),
  }));
  const gr = [["banding_pdr", t("pdrNode"), gBatang({ judul: t("pdrNode"), cats: ids, label: t("pdr"), fmt: f, seri: perNode("pdr_persen"), klip: 100 })],
    ["banding_energi", t("energyNode"), gBatang({ judul: t("energyNode"), cats: ids, label: t("mj"), fmt: f, seri: perNode("E_per_paket_berhasil_mJ") })]];
  const sfs = [...new Set([...A.config.simulasi.sf_list, ...B.config.simulasi.sf_list])].sort((x, y) => x - y);
  if (A !== B && sfs.length > 1) for (const [n, l, k, y] of [["banding_pdr_sf", "pdrSf", "pdr", "pdr"], ["banding_energi_sf", "energySf", "e", "mj"]])
    gr.push([n, t(l), gBatang({ judul: t(l), cats: sfs.map(x => "SF" + x), label: t(y), fmt: f, klip: k === "pdr" ? 100 : undefined,
      seri: [[A, "A"], [B, "B"]].map(([R, nama], i) => ({ nama, warna: WARNA[i], v: sfs.map(x => { const v = R.config.simulasi.sf_list.includes(x) ? jumlahSf(R, x)[k] : null; return v === "" ? null : v; }) })) })]);
  const pa = Object.fromEntries(setelan(A.config)), pb = Object.fromEntries(setelan(B.config));
  const lain = Object.keys({ ...pa, ...pb }).filter(k => pa[k] !== pb[k] && k !== t("sf")).map(k => ({ l: k, a: pa[k] ?? t("notUsed"), b: pb[k] ?? t("notUsed") }));
  return [kepala, h("div", { class: "pilihan", style: "margin-bottom:16px" }, pilihan("a", "A", A), pilihan("b", "B", B)),
    h("div", { class: "kartu" }, h("h3", {}, t("allNodes")), tabel([{ judul: t("metric"), v: r => r.l, kiri: true }, { judul: na, v: r => r.a }, { judul: nb, v: r => r.b }, { judul: t("diff"), v: r => r.s }], metrik)),
    h("div", { class: "grafik" }, gr.map(g => kartuGrafik(...g))),
    h("div", { class: "kartu setelan" }, h("h3", {}, t("diffSettings")), lain.length ? tabel([{ judul: t("setting"), v: r => r.l, kiri: true }, { judul: "A", v: r => r.a, kiri: true }, { judul: "B", v: r => r.b, kiri: true }], lain) : h("p", { class: "sub" }, t("sameSettings")))];
}

/* ---------- laporan ---------- */
const GAYA_LAPORAN = `:root{${gayaGrafik("terang")}}@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font:10pt/1.45 "Segoe UI",system-ui,sans-serif;color:#172433;max-width:182mm;margin:0 auto}
h1{font-size:17pt;margin:0}h2{font-size:12pt;margin:18px 0 6px;break-after:avoid}h3{font-size:10pt;margin:14px 0 4px;break-after:avoid}p{margin:0 0 6px}.sub,.ket{color:#52617a}
table{border-collapse:collapse;width:100%;font-size:8pt;margin-bottom:8px}th,td{padding:3px 5px;text-align:right;border-bottom:1px solid #d8e1ea;vertical-align:bottom}td{font-variant-numeric:tabular-nums;white-space:nowrap}.setelan td{white-space:normal}th{color:#52617a}.kiri{text-align:left}tr{break-inside:avoid}
.grafik{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}figure{margin:0;break-inside:avoid}figcaption{font-weight:600;font-size:9pt;margin-bottom:2px}svg{width:100%;height:auto;display:block}`;
async function laporan() {
  const R = st.hasil, c = R.config, sweep = R.jenis === "sweep", b = $("b-laporan");
  const gambar = d => h("div", { class: "grafik" }, d.map(([, j, svg]) => h("figure", {}, h("figcaption", {}, j), svg)));
  b.disabled = true; b.textContent = t("reportMaking");
  const rek = sweep ? null : await api("rekomendasi", c, st.target);
  const isi = h("main", {}, h("h1", {}, t("reportTitle")), h("p", { class: "sub" }, t("reportMeta", { v: st.meta.versi, w: new Date().toLocaleString(lokal(), { dateStyle: "long", timeStyle: "short" }) })),
    h("h2", {}, t(sweep ? "resultSweep" : "result")), sweep ? tabelSweep(R) : [tabelSf(R), tabelNode(R)],
    rek?.ok && [h("h2", {}, t("recommend")), h("p", { class: "ket" }, `${t("target")}: ${angka(rek.data.target)}. ${t("recommendText")}${c.model === "kampus" ? " " + t("recommendCampus", { mae: angka(st.meta.kampus.mae, 1) }) : ""}`), isiRekom(rek.data)],
    h("h2", {}, t("charts")), c.simulasi.sf_list.map((x, i) => [h("h3", {}, "SF" + x), gambar(sweep ? grafikSweep(R, x) : grafikHasil(R, x, i === 0))]),
    h("h2", {}, t("settings")), h("div", { class: "setelan" }, tabel([{ judul: t("setting"), v: r => r[0], kiri: true }, { judul: t("value"), v: r => r[1], kiri: true }], setelan(c).filter(r => !(sweep && [t("mode"), t("nodes")].includes(r[0]))))),
    h("h2", {}, t("tabMethod")), h("p", {}, t(c.model === "kampus" ? "reportCampus" : "reportTheory", { rumus: t("pl_" + c.propagasi.model) })), h("p", {}, TEKS[st.lang].method.find(x => x[0] === "c")[1]));
  const r = await api("buat_laporan", `<!DOCTYPE html><html lang="${st.lang}"><head><meta charset="utf-8"><title>${t("reportTitle")}</title><style>${GAYA_LAPORAN}</style></head><body>${isi.outerHTML}</body></html>`);
  const b2 = $("b-laporan"); if (b2) { b2.disabled = false; b2.textContent = t("report"); }
  if (r.ok && !r.data) return;      // HP: diserahkan ke layar cetak Android
  r.ok ? toast(t("saved", { p: r.data }), { nama: t("open"), fn: () => api("buka_berkas") }) : toast(pesanGalat(r));
}
async function bukaFolder() { const r = await api("buka_folder"); if (!r.ok) toast(pesanGalat(r)); }

/* ---------- data lapangan ---------- */
const METRIK = { drop: "mDrop", rssi: "mRssi", snr: "mSnr", pathloss: "mPathloss", airtime: "mAirtime" };
function isiLapangan() {
  const jalankan = async (nama, a, fn) => { const r = await api(nama, ...a); if (!r.ok) return toast(pesanGalat(r)); if (r.data) fn(r.data); };
  const banding = () => jalankan("bandingkan", [], d => { st.banding = d; st.sfB = d.baris[0].sf; gambarIsi(); });
  const kalib = () => jalankan("kalibrasi", [st.cfg], d => {
    st.kalibrasi = d; pakaiRumus(d.daftar[0]);
  });
  const pakaiRumus = ({ mae_pdr, rmse_pl, ...v }) => { Object.assign(cfgModel("teori").propagasi, v); st.kalibrasi.dipakai = v.model; gambarForm(); gambarIsi(); };
  const k = st.kalibrasi, D = st.banding;
  const out = [h("div", { class: "kepala" }, h("div", {}, h("h2", {}, t("field")), h("p", { class: "sub" }, t("fieldText")))),
    h("div", { class: "pilihan" },
      h("div", { class: "kartu" }, h("h3", {}, t("compare")), h("p", {}, t("compareText")), h("button", { class: "btn", onclick: banding }, t("pickCsv"))),
      h("div", { class: "kartu" }, h("h3", {}, t("calibrate")), h("p", {}, k ? t("calibrated", { rumus: t("pl_" + k.dipakai), n: k.titik, j: k.jarak }) : t("calibrateText")), h("button", { class: "btn", onclick: kalib }, t("pickCsv"))))];
  if (k) out.push(h("div", { class: "kartu" }, h("h3", {}, t("calibTable")), h("p", { class: "ket" }, t(k.uji ? "calibTested" : "calibUntested")),
    tabel([{ judul: t("rumus"), v: r => t("pl_" + r.model), kiri: true }, { judul: t("errPdr"), v: r => r.mae_pdr }, { judul: t("errPl"), v: r => r.rmse_pl },
      { judul: t("koreksi"), v: r => r.koreksi_db ?? "" }, { judul: t("sigma"), v: r => r.sigma_shadowing_db },
      { judul: t("use"), v: r => r.model === k.dipakai ? t("inUse") : h("button", { class: "btn tipis", "aria-label": `${t("use")} ${t("pl_" + r.model)}`, onclick: () => pakaiRumus(r) }, t("use")) }], k.daftar)));
  if (!D) return out;
  if (k) out.at(-1).style.marginBottom = "24px";
  const sfs = [...new Set(D.baris.map(b => b.sf))], b = D.baris.filter(x => x.sf === st.sfB), cats = b.map(x => x.node);
  const g = ["drop", "rssi", "snr", "pathloss"].filter(m => b.every(x => x.sim[m] != null && x.fisik[m] != null)).map(m => kartuGrafik(`banding_${m}_sf${st.sfB}`, `${t(METRIK[m])}, SF${st.sfB}`, gPasang({ judul: t(METRIK[m]), cats, label: t(METRIK[m]), fmt: (v, d) => angka(v, d),
    seri: [["sim", "simulated"], ["fisik", "physical"]].map(([q, l], i) => ({ nama: t(l), warna: WARNA[i], v: b.map(x => x[q][m]), sd: b.map(x => x[q][m + "_sd"] || 0) })) })));
  out.push(h("div", { class: "kepala" }, h("div", {}, h("h2", {}, t("compareOf", { file: D.file })), h("p", { class: "sub" }, t("compareRows", { n: angka(D.n), skip: angka(D.dilewati) }))),
    h("div", { class: "kanan" }, sfs.length > 1 && h("div", { class: "seg", role: "group", "aria-label": t("showSf") }, sfs.map(x => h("button", { "aria-pressed": String(st.sfB === x), onclick: () => { st.sfB = x; const y = $("isi").scrollTop; gambarIsi(); $("isi").scrollTop = y; } }, "SF" + x))), h("button", { class: "btn", onclick: bukaFolder }, t("openFolder")))),
    h("div", { class: "kartu" }, h("h3", {}, t("errTable")), tabel([{ judul: "SF", v: r => "SF" + r.sf, kiri: true }, { judul: t("metric"), v: r => t(METRIK[r.metrik]), kiri: true }, { judul: t("mae"), v: r => r.mae }, { judul: t("rmse"), v: r => r.rmse }, { judul: t("bias"), v: r => r.bias }], D.galat)),
    h("div", { class: "grafik" }, g),
    h("div", { class: "kartu" }, h("h3", {}, t("pairTable")), tabel([{ judul: "SF", v: r => "SF" + r.sf, kiri: true }, { judul: t("node"), v: r => r.node, kiri: true }, ...["drop", "rssi", "snr"].flatMap(m => [["sim", "simulated"], ["fisik", "physical"]].map(([q, l]) => ({ judul: `${t(METRIK[m])}, ${t(l)}`, v: r => r[q][m] })))], D.baris)));
  return out;
}

function isiMetode() {
  return [h("div", { class: "prosa" }, h("h2", {}, t("tabMethod")), TEKS[st.lang].method.map(([k, v]) => k === "h" ? h("h3", {}, v) : k === "l" ? h("ul", {}, v.map(x => h("li", {}, x)))
    : k === "c" ? [h("p", {}, v), h("p", {}, h("a", { href: "https://www.lancaster.ac.uk/scc/sites/lora/lorasim.html", target: "_blank", rel: "noopener" }, "LoRaSim"), ", ", h("a", { href: "https://creativecommons.org/licenses/by/4.0/", target: "_blank", rel: "noopener" }, "CC BY 4.0"))] : h("p", {}, v)),
    h("p", { class: "sub", style: "margin-top:24px" }, t("version", { v: st.meta.versi })))];
}

/* ---------- buku panduan (isi di panduan.js, dibuat dari docs/ oleh tools/build_handbook.py) ---------- */
function gambarPanduan() {
  const d = $("panduan"), teks = v => v.map(([s, tebal]) => tebal ? h("b", {}, s) : s), bab = [];
  const sel = (tag, a, batas) => { const e = h(tag, {}, teks(a)); if (e.textContent.trim().split(/\s+/).length < batas) e.className = "pendek"; return e; };
  const isi = PANDUAN[st.lang].map(([k, v, x]) => {
    if (k === "h1") { bab.push(v); return h("h3", { id: "bab-" + bab.length, tabindex: -1 }, v); }
    if (k === "h2") return h("h4", {}, v);
    if (k === "ul" || k === "ol") return h(k, {}, v.map(a => h("li", {}, teks(a))));
    if (k === "img") return h("figure", {}, h("img", { src: "panduan/" + v, width: x.w, height: x.h, alt: x.alt, style: `max-width:${x.cm}cm` }), h("figcaption", {}, x.alt));
    if (k === "table") return h("div", { class: "gulir" }, h("table", {}, h("thead", {}, h("tr", {}, v[0].map(a => sel("th", a, 4)))), h("tbody", {}, v.slice(1).map(r => h("tr", {}, r.map((a, i) => sel("td", a, i ? 0 : 5)))))));
    return h("p", {}, teks(v));
  });
  const pesan = h("p", { class: "pesan", role: "status" });
  const unduh = async () => {
    const r = await api("simpan_panduan", st.lang);
    if (r.ok && !r.data) return;
    pesan.classList.toggle("salah", !r.ok);
    pesan.replaceChildren(r.ok ? t("saved", { p: r.data }) : pesanGalat(r), r.ok ? h("button", { class: "btn tipis", onclick: () => api("buka_berkas") }, t("open")) : "");
  };
  const baca = h("div", { class: "baca", tabindex: 0, "aria-label": t("handbook") }, isi);
  d.replaceChildren(
    h("div", { class: "atas" }, h("h2", { id: "panduan-judul" }, t("handbook")), pesan, h("button", { class: "btn utama", onclick: unduh }, t("downloadPdf")), h("button", { class: "btn", onclick: () => d.close() }, t("close"))),
    h("div", { class: "dua" }, h("nav", { "aria-label": t("contents") }, bab.map((b, i) => h("button", { onclick: () => { const e = $("bab-" + (i + 1)); e.scrollIntoView(); e.focus({ preventScroll: true }); } }, b))), baca));
}
$("b-panduan").addEventListener("click", () => { gambarPanduan(); $("panduan").showModal(); $("panduan").querySelector(".baca").focus(); });
$("panduan").addEventListener("click", ev => { if (ev.target === ev.currentTarget) ev.currentTarget.close(); });

/* ---------- teks pendek tetap satu baris ----------
   Huruf dikecilkan seperlunya, sama besar untuk satu kelompok. Yang tetap tidak muat pada ukuran terkecil boleh turun baris. */
const SATU_BARIS = [".baris > label", ".grafik .atas h3", ".angka-dua span", ".dua-tombol .btn", ".atur > label", ".menu small", ".menu b", ".node-baris small", ".daftar.polos small", ".lembar-kop h2"], HURUF_MIN = 11.5;
function satuBaris() {
  const tabel_ = [...document.querySelectorAll("#isi .gulir > table")], teks_ = SATU_BARIS.map(s => [...document.querySelectorAll(s)]);
  for (const e of teks_.flat()) { e.style.fontSize = ""; e.style.whiteSpace = "nowrap"; }
  for (const e of tabel_) { e.classList.remove("padat", "turun"); }
  /* Setelan ukuran huruf Android mengalikan semua ukuran, termasuk yang ditulis di sini */
  const x0 = teks_.flat()[0]; let skala = 1;
  if (x0) { x0.style.fontSize = "100px"; skala = parseFloat(getComputedStyle(x0).fontSize) / 100; x0.style.fontSize = ""; }
  const batas = HURUF_MIN * Math.sqrt(skala);
  const ukur = teks_.map(g => g.filter(e => e.clientWidth).map(e => { const px = parseFloat(getComputedStyle(e).fontSize); return { e, px, muat: e.scrollWidth > e.clientWidth ? Math.floor(px * e.clientWidth / e.scrollWidth * 4 - 0.5) / 4 : px }; }));
  for (const g of ukur) {
    const kecil = Math.min(...g.filter(x => x.muat >= batas).map(x => x.muat));
    for (const x of g) { if (x.muat < batas) x.e.style.whiteSpace = ""; if (kecil < x.px) x.e.style.fontSize = kecil / skala + "px"; }
  }
  const lewat = e => e.scrollWidth > e.parentElement.clientWidth + 1, sempit = tabel_.filter(lewat);
  for (const e of sempit) e.classList.add("padat");
  for (const e of sempit.filter(lewat)) e.classList.add("turun");
}
new MutationObserver(m => { if (m.some(x => !x.target.closest?.("svg, small, .jalan, .tip, .toast"))) satuBaris(); }).observe(document.body, { childList: true, subtree: true });
addEventListener("resize", satuBaris);
document.addEventListener("toggle", satuBaris, true);
