/* Tampilan versi HP. Perhitungan tampilan, grafik, peta, dan teks bersama ada di inti.js, charts.js, dan i18n.js. */
"use strict";
W = 344; H = 250; hurufPeta = 16;
const TEKS_HP = {
  id: {
    navCompare: "Bandingkan", navMore: "Lainnya", back: "Kembali", sheetOk: "Selesai", runShort: "Jalankan simulasi", toScenario: "Ke Skenario",
    nodePosHint: "Geser titik di peta, atau ketuk node di daftar untuk mengisi jaraknya.", nodeEvery: "{d} m, tiap {i} detik", nodeEdit: "Ubah {id}", less: "Kurangi {l}", more: "Tambah {l}",
    sfTitle: "Spreading factor", sfHint: "Boleh lebih dari satu. Tiap SF disimulasikan terpisah.", sumTime: "{a} sampai {b}, {n} run", sumRadio: "{p} dBm, payload {b} byte", sumProp: "{r}, sigma {s} dB", sumPropCampus: "Dari hasil pengukuran", sumGate: "Capture {c} dB",
    noResultText: "Atur skenario, lalu jalankan simulasi. Grafik dan angkanya akan tampil di sini.",
    arrived: "Paket sampai (PDR)", eShort: "Energi per paket sampai", allSf: "Semua SF", energyMj: "Energi (mJ)", full: "Angka lengkap", saveData: "Simpan data CSV", savingData: "Menyiapkan data",
    sweepTitle: "Bandingkan jumlah node", sweepText: "Lihat kapan jaringan mulai padat. Simulasi dijalankan untuk 1 sampai {n} node, unconfirmed dan confirmed.", compareEmpty: "Belum ada hasil untuk dibandingkan. Jalankan simulasi dulu.",
    fieldMenu: "Bandingkan dengan CSV pengukuran", handbookMenu: "Cara memakai aplikasi", methodMenu: "Cara menghitung, batasan, dan kredit", openHint: "Ambil setelan dari file JSON", saveHint: "Simpan semua setelan ke folder Download", language: "Bahasa", theme: "Tampilan", themeSystem: "Otomatis", themeLight: "Terang", themeDark: "Gelap", themeHint: "Otomatis mengikuti setelan perangkat.", scenarioFile: "File skenario", help: "Bantuan",
    reset: "Kembalikan setelan awal", resetHint: "Untuk mode {m}", resetDone: "Setelan awal dipakai.", close: "Tutup", openFolder: "Simpan data CSV",
    fieldText: "File CSV perlu kolom node, pkt, sf, rssi, dan snr. Nama node harus sama dengan di daftar node.",
  },
  en: {
    navCompare: "Compare", navMore: "More", back: "Back", sheetOk: "Done", runShort: "Run simulation", toScenario: "Go to Scenario",
    nodePosHint: "Drag a point on the map, or tap a node in the list to type its distance.", nodeEvery: "{d} m, every {i} s", nodeEdit: "Edit {id}", less: "Decrease {l}", more: "Increase {l}",
    sfTitle: "Spreading factor", sfHint: "You can choose more than one. Each SF is simulated separately.", sumTime: "{a} to {b}, {n} runs", sumRadio: "{p} dBm, payload {b} bytes", sumProp: "{r}, sigma {s} dB", sumPropCampus: "From measurements", sumGate: "Capture {c} dB",
    noResultText: "Set up a scenario, then run the simulation. Charts and figures will show here.",
    arrived: "Packets delivered (PDR)", eShort: "Energy per delivered packet", allSf: "All SFs", energyMj: "Energy (mJ)", full: "Full figures", saveData: "Save CSV data", savingData: "Preparing data",
    sweepTitle: "Compare node counts", sweepText: "See when the network starts to get crowded. Runs 1 to {n} nodes, unconfirmed and confirmed.", compareEmpty: "No results to compare yet. Run a simulation first.",
    fieldMenu: "Compare with a measurement CSV", handbookMenu: "How to use the app", methodMenu: "Calculation, limits and credits", openHint: "Load settings from a JSON file", saveHint: "Save all settings to the Download folder", language: "Language", theme: "Appearance", themeSystem: "Automatic", themeLight: "Light", themeDark: "Dark", themeHint: "Automatic follows your device setting.", scenarioFile: "Scenario file", help: "Help",
    reset: "Restore default settings", resetHint: "For {m} mode", resetDone: "Default settings restored.", close: "Close", openFolder: "Save CSV data",
    fieldText: "The CSV needs the columns node, pkt, sf, rssi and snr. Node names must match the node list.",
  },
};
for (const b in TEKS_HP) Object.assign(TEKS[b], TEKS_HP[b]);
TEKS.id.errors.tanpa_pembuka = "Tidak ada aplikasi di HP ini yang bisa membuka file itu.";
TEKS.en.errors.tanpa_pembuka = "No app on this phone can open that file.";

const IKON = {
  scenario: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5", result: "M5 20V11M12 20V4M19 20v-6",
  compare: "M8 4v16M16 4v16M4 9l4-5 4 5M12 15l4 5 4-5", more: "M4 6h16M4 12h16M4 18h16", kanan: "M9 5l7 7-7 7",
};
const ikon = n => s("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, s("path", { d: IKON[n] }));
const NAV = [["scenario", "tabScenario"], ["result", "tabResult"], ["compare", "navCompare"], ["more", "navMore"]];
const JUDUL = { ...Object.fromEntries(NAV), field: "tabField", method: "tabMethod" };

/* ---------- lembar bawah ---------- */
let lembar = null;       // { judul, isi, milik, buka }
const semuaKolom = Object.fromEntries(BAGIAN);
function bukaLembar(judul, isi, milik) {
  lembar = { judul, isi, milik, awal: structuredClone(st.cfg) };
  gambarLembar();
  if (!$("lembar").open) $("lembar").showModal();
  $("lembar").focus();
}
function gambarLembar(fokus) {
  const d = $("lembar"), y = d.querySelector(".lembar-isi")?.scrollTop || 0;
  d.replaceChildren(h("div", { class: "lembar-kop" }, h("h2", { id: "lembar-judul" }, lembar.judul()), h("button", { class: "btn utama", onclick: selesaiLembar }, t("sheetOk"))), h("div", { class: "lembar-isi" }, lembar.isi()));
  d.querySelector(".lembar-isi").scrollTop = y;
  if (fokus) $(fokus)?.focus();
}
/* Isian diperiksa saat ditutup. Yang salah ditunjukkan di tempatnya. */
function galatLembar() {
  try { MESIN.periksa(st.cfg); return null; }
  catch (e) { if (!e.kode) throw e; return lembar.milik(e) ? { ok: false, kode: e.kode, param: e.param } : null; }
}
function selesaiLembar() {
  st.galat = galatLembar();
  if (st.galat) { gambarLembar(); const e = $("lembar").querySelector("[aria-invalid=true]"); e?.scrollIntoView({ block: "center" }); return e?.focus(); }
  tutupLembar();
}
/* Lewat tombol kembali atau mengetuk area gelap: isian yang salah dikembalikan ke nilai sebelumnya */
function tinggalkanLembar() { if (galatLembar()) st.cfg = lembar.awal; st.galat = null; tutupLembar(); }
function tutupLembar() { $("lembar").close(); lembar = null; if (terjauh() > st.radius) paskan(); gambarIsi(); gambarJalan(); }
$("lembar").addEventListener("cancel", ev => { ev.preventDefault(); tinggalkanLembar(); });
$("lembar").addEventListener("click", ev => { if (ev.target === ev.currentTarget) tinggalkanLembar(); });

function lembarBagian(j) {
  const isi = semuaKolom[j].filter(k => k[0] !== "sf");
  bukaLembar(() => t(j), () => j === "secProp" && kampus() ? h("p", {}, t("propCampus")) : isi.map(kolom),
    e => isi.some(k => k[0] === e.param.field) || (e.kode === "format_waktu" && j === "secTime"));
}
const angkaIsian = v => parseFloat(String(v).replace(",", "."));
function isianLangkah(n, kunci, label, langkah, id) {
  const g = st.galat, salah = g && (g.param.field === label || (label === "distance" && g.kode === "jarak_kampus")), e = h("input", { type: "text", inputmode: "decimal", id, maxlength: 10, "aria-invalid": salah && "true", "aria-describedby": salah && id + "-k", oninput: ev => { n[kunci] = tanpaRibuan(ev.target.value); } });
  const tulis = () => { e.value = typeof n[kunci] === "number" ? n[kunci].toLocaleString(lokal(), { useGrouping: false }) : n[kunci]; };
  const geser = arah => () => { const v = angkaIsian(n[kunci]) || 0, l = langkah(arah < 0 ? v - 1e-9 : v); n[kunci] = Math.max(l, Math.round((arah > 0 ? Math.floor(v / l + 1e-9) + 1 : Math.ceil(v / l - 1e-9) - 1) * l * 10) / 10); tulis(); };
  tulis();
  return h("div", { class: "baris lebar" }, h("label", { for: id }, t(label)), h("div", { class: "langkah" }, h("button", { class: "btn", "aria-label": t("less", { l: t(label) }), onclick: geser(-1) }, "\u2212"), e, h("button", { class: "btn", "aria-label": t("more", { l: t(label) }), onclick: geser(1) }, "+")), salah && h("div", { class: "galat", id: id + "-k" }, pesanGalat(g)));
}
function lembarNode(n) {
  bukaLembar(() => t("nodeEdit", { id: n.id }), () => {
    const g = st.galat, salah = g?.kode === "nama_node", nama = h("input", { type: "text", id: "n-nama", maxlength: 24, "aria-invalid": salah && "true", oninput: ev => { n.id = ev.target.value; } });
    nama.value = n.id;
    return [h("div", { class: "baris lebar" }, h("label", { for: "n-nama" }, t("name")), nama, salah && h("div", { class: "galat" }, pesanGalat(g))),
      isianLangkah(n, "jarak_m", "distance", v => v < 10 ? 1 : v < 100 ? 5 : v < 1000 ? 50 : 500, "n-jarak"), kampus() && h("p", { class: "ket" }, t("modelCampusHint", { lo: angka(st.meta.kampus.lo), hi: angka(st.meta.kampus.hi) })),
      isianLangkah(n, "interval_s", "interval", v => v < 60 ? 1 : 30, "n-interval"),
      h("button", { class: "btn bahaya", disabled: st.cfg.nodes.length < 2, onclick: () => { const i = st.cfg.nodes.indexOf(n); st.cfg.nodes.splice(i, 1); tutupLembar(); toast(t("removed", { id: n.id }), { nama: t("undo"), fn: () => { st.cfg.nodes.splice(i, 0, n); gambarIsi(); } }); } }, t("remove"))];
  }, e => ["nama_node", "jarak_kampus"].includes(e.kode) || ["distance", "interval"].includes(e.param.field));
}

/* ---------- skenario ---------- */
const barisMenu = (judul, ket, fn, attr = {}) => h("button", { class: "menu", onclick: fn, ...attr }, h("span", {}, h("b", {}, judul), ket && h("small", {}, ket)), ikon("kanan"));
function ringkasBagian(j) {
  const c = st.cfg, s_ = c.simulasi;
  return { secEnergy: () => t(LABEL_ENERGI[c.energi.tabel_arus]), secTime: () => t("sumTime", { a: s_.waktu_mulai.slice(11, 16), b: s_.jam_selesai, n: s_.jumlah_run }),
    secLorawan: () => `${t(c.lorawan.mode)}, ${namaKanal(c.radio.rencana_kanal)}`, secRadio: () => t("sumRadio", { p: angka(kampus() ? st.meta.kampus.tx : angkaIsian(c.radio.tx_power_dbm)), b: c.radio.payload_app_byte }),
    secProp: () => kampus() ? t("sumPropCampus") : t("sumProp", { r: t("pl_" + c.propagasi.model), s: angka(angkaIsian(c.propagasi.sigma_shadowing_db)) }), secGateway: () => t("sumGate", { c: angka(angkaIsian(c.gateway.ambang_capture_db)) }) }[j]();
}
function isiSkenarioHp() {
  const m = st.meta.kampus, node = st.cfg.nodes;
  const tambah = () => {
    let k = node.length + 1; while (node.some(n => n.id === "Node " + k)) k++;
    const a = node.at(-1), n = { id: "Node " + k, aktif: true, jarak_m: a.jarak_m, sudut_deg: (a.sudut_deg + 40) % 360, interval_s: a.interval_s, rssi_ref: null };
    node.push(n); gambarIsi(); lembarNode(n);
  };
  const rad = h("input", { type: "text", id: "rad", inputmode: "decimal", "aria-label": t("mapRadius"), onchange: ketikRadius });
  const target = h("input", { type: "text", id: "f-target", inputmode: "decimal", oninput: ev => { st.target = ev.target.value; jadwalRekom(); } }); target.value = st.target;
  const saklar = n => { const e = h("input", { type: "checkbox", role: "switch", "aria-label": `${t("active")} ${n.id}`, onchange: ev => { n.aktif = ev.target.checked; st.galat = null; gambarJalan(); gambarPeta(); } }); e.checked = n.aktif; return h("label", { class: "saklar" }, e); };
  return [
    h("div", { class: "seg penuh", role: "group", "aria-label": t("model") }, [["teori", "modelTheory"], ["kampus", "modelCampus"]].map(([v, k]) => h("button", { type: "button", "aria-pressed": String(st.cfg.model === v), onclick: () => gantiModel(v) }, t(k)))),
    h("p", { class: "ket bawah" }, t(kampus() ? "modelCampusHint" : "modelTheoryHint", { lo: angka(m.lo), hi: angka(m.hi) })),
    h("section", { class: "kartu" }, h("h2", {}, t("nodePos")), h("p", { class: "ket" }, t("nodePosHint")), buatPeta(),
      h("div", { class: "atur" }, h("label", { for: "rad" }, t("mapRadius")), h("button", { class: "btn", id: "r-min", "aria-label": t("smaller"), onclick: kecilkanPeta }, "\u2212"), rad, h("button", { class: "btn", id: "r-plus", "aria-label": t("larger"), onclick: () => setRadius(geserRadius(1)) }, "+")),
      h("ul", { class: "daftar" }, node.map((n, i) => h("li", {}, h("button", { class: "node-baris", "aria-label": t("nodeEdit", { id: n.id }), onclick: () => lembarNode(n) }, h("i", { class: "titik", style: "background:" + WARNA[i] }), h("span", {}, h("b", {}, n.id), h("small", { id: "nj-" + i }, t("nodeEvery", { d: angka(jarak(n), 1), i: angka(angkaIsian(n.interval_s)) })))), saklar(n)))),
      h("button", { class: "btn lebar", disabled: node.length >= st.meta.maks_node, onclick: tambah }, t("addNode"))),
    h("section", { class: "kartu" }, kolom(["sfTitle", "sf"]), h("p", { class: "ket" }, t("sfHint"))),
    h("section", { class: "kartu rapat" }, h("h2", {}, t("settings")), BAGIAN.map(([j]) => barisMenu(t(j), ringkasBagian(j), () => lembarBagian(j), { id: "b-" + j }))),
    h("section", { class: "kartu" }, h("h2", {}, t("recommend")), h("p", { class: "ket" }, t("recommendText"), kampus() && " " + t("recommendCampus", { mae: angka(m.mae, 1) })),
      h("div", { class: "atur" }, h("label", { for: "f-target" }, t("target")), target), h("div", { id: "rekom" })),
    kampus() && h("p", { class: "ket bawah" }, t("campusNote", { jarak: m.jarak, paket: angka(m.paket), mae: angka(m.mae, 1), maeT: angka(m.mae_teori, 1) })),
  ];
}
/* Rekomendasi sebagai daftar, bukan tabel lima kolom */
window.isiRekomHp = d => [h("ul", { class: "daftar polos" }, d.node.map(x => h("li", {}, h("span", {}, h("b", {}, x.id), h("small", {}, `${angka(x.jarak_m, 1)} m${x.sf == null ? "" : `, PDR ${angka(x.pdr, 1)}%${x.e == null ? "" : `, ${angka(x.e, 2)} mJ`}`}`)),
  h("strong", {}, x.sf == null ? t("noData") : "SF" + x.sf, x.sf != null && !x.cukup && h("small", {}, t("belowTarget")))))),
  h("div", { class: "pita" }, gPita({ judul: t("bandTitle"), pita: d.pita, xlabel: t("distAxis"), kosong: t("belowTarget"), fmt: (v, q) => angka(v, q) }))];
/* Peta digambar ulang saat titik digeser: jarak di daftar ikut berubah */
window.sesudahPeta = () => st.cfg.nodes.forEach((n, i) => { const e = $("nj-" + i); if (e) e.textContent = t("nodeEvery", { d: angka(jarak(n), 1), i: angka(angkaIsian(n.interval_s)) }); });

/* ---------- hasil ---------- */
async function simpanData(ev) {
  const b = ev.currentTarget, teksAwal = b.textContent; b.disabled = true; b.textContent = t("savingData");
  const r = await api("simpan_data"); b.disabled = false; b.textContent = teksAwal;
  if (!r.ok) toast(pesanGalat(r)); else if (r.data) toast(t("saved", { p: r.data }), { nama: t("open"), fn: bukaBerkas });
}
async function bukaBerkas() { const r = await api("buka_berkas"); if (!r.ok) toast(pesanGalat(r)); }
function isiHasilHp() {
  const R = st.hasil;
  if (!R) return [h("div", { class: "kosong" }, h("h2", {}, t("noResult")), h("p", {}, t("noResultText")), h("button", { class: "btn utama", onclick: () => pindah("scenario") }, t("toScenario")))];
  const sweep = R.jenis === "sweep", c = R.config, sfs = c.simulasi.sf_list, aktif = aktifR(R), pilih = x => { st.sf = x; const y = $("isi").scrollTop; gambarIsi(); $("isi").scrollTop = y; };
  const meta = h("p", { class: "ket" }, t("meta", { model: t(c.model === "kampus" ? "modelCampus" : "modelTheory"), mode: sweep ? t("unconfirmed") + " / " + t("confirmed") : t(c.lorawan.mode), n: sweep ? c.nodes.length : aktif.length, run: c.simulasi.jumlah_run, energi: namaEnergi(c) }), st.info && `. ${st.info}`);
  const seg = sfs.length > 1 && h("div", { class: "seg penuh lengket", role: "group", "aria-label": t("showSf") }, sfs.map(x => h("button", { "aria-pressed": String(st.sf === x), onclick: () => pilih(x) }, "SF" + x)));
  const aksi = h("div", { class: "dua-tombol" }, h("button", { class: "btn", id: "b-laporan", onclick: laporan }, t("report")), h("button", { class: "btn", id: "b-data", onclick: simpanData }, t("saveData")));
  const grafik = h("div", { class: "grafik" }, (sweep ? grafikSweep(R, st.sf) : grafikHasil(R, st.sf)).map(g => kartuGrafik(...g)));
  if (sweep) return [h("h2", {}, t("resultSweep")), meta, seg, grafik, aksi, h("details", { class: "rinci" }, h("summary", {}, t("full")), tabelSweep(R))];
  const j = jumlahSf(R, st.sf);
  return [meta, seg,
    h("section", { class: "kartu" }, h("div", { class: "angka-dua" }, h("div", {}, h("strong", { id: "a-pdr" }, angka(j.pdr, 2) + "%"), h("span", {}, t("arrived"))), h("div", {}, h("strong", { id: "a-e" }, j.e === "" ? "-" : angka(j.e, 2) + " mJ"), h("span", {}, t("eShort")))),
      h("p", { class: "sebab" }, t("cause") + ": ", h("b", {}, j.sebab))),
    sfs.length > 1 && h("section", { class: "kartu" }, h("h2", {}, t("allSf")), tabel([{ judul: "SF", v: r => "SF" + r.sf, kiri: true }, { judul: t("pdr"), v: r => r.pdr }, { judul: t("energyMj"), v: r => r.e }, { judul: t("airtime"), v: r => r.airtime_ms, d: 0 }], sfs.map(x => ({ sf: x, ...jumlahSf(R, x) })))),
    grafik, aksi, h("details", { class: "rinci" }, h("summary", {}, t("full")), tabelSf(R), tabelNode(R))];
}

/* ---------- bandingkan dan lainnya ---------- */
function isiBandingHp() {
  const sweep = h("section", { class: "kartu" }, h("h2", {}, t("sweepTitle")), h("p", { class: "ket" }, t("sweepText", { n: st.cfg.nodes.length })), h("button", { class: "btn lebar", id: "b-sweep", disabled: !!st.jalan, onclick: () => mulai(true) }, t("sweepTitle")));
  return st.riwayat.length ? [...isiBanding(), sweep] : [h("section", { class: "kartu" }, h("h2", {}, t("compareRuns")), h("p", { class: "ket" }, t("compareEmpty"))), sweep];
}
function isiLainnya() {
  const bahasa = b => { st.lang = b; st.info = null; api("simpan_bahasa", b); gambarSemua(); };
  const buka = async () => {
    const r = await api("buka_skenario"); if (!r.ok) return toast(pesanGalat(r)); if (!r.data) return;
    st.cfg = r.data.config; st.galat = null; simpan = {}; paskan(); pindah("scenario"); toast(t("loaded", { n: r.data.nama }));
  };
  const simpan_ = async () => { const r = await api("simpan_skenario", st.cfg); if (!r.ok) tampilGalat(r); else if (r.data) toast(t("saved", { p: r.data })); };
  const awal_ = () => {
    const lama_ = st.cfg; st.cfg = structuredClone(kampus() ? st.meta.config_kampus : st.meta.config); st.galat = null; paskan(); gambarIsi();
    toast(t("resetDone"), { nama: t("undo"), fn: () => { st.cfg = lama_; paskan(); gambarIsi(); } });
  };
  return [
    h("section", { class: "kartu rapat" }, h("h2", {}, t("scenarioFile")), barisMenu(t("openScenario"), t("openHint"), buka), barisMenu(t("saveScenario"), t("saveHint"), simpan_), barisMenu(t("reset"), t("resetHint", { m: t(kampus() ? "modelCampus" : "modelTheory") }), awal_)),
    h("section", { class: "kartu rapat" }, h("h2", {}, t("tabField")), barisMenu(t("tabField"), t("fieldMenu"), () => pindah("field"))),
    h("section", { class: "kartu rapat" }, h("h2", {}, t("help")), barisMenu(t("handbook"), t("handbookMenu"), () => $("b-panduan").click()), barisMenu(t("tabMethod"), t("methodMenu"), () => pindah("method"))),
    h("section", { class: "kartu" }, h("h2", {}, t("theme")), h("div", { class: "seg penuh", id: "tema", role: "group", "aria-label": t("theme") }, [["sistem", "themeSystem"], ["terang", "themeLight"], ["gelap", "themeDark"]].map(([v, k]) => h("button", { "data-v": v, "aria-pressed": String(TEMA.pilihan === v), onclick: () => { TEMA.simpan(v); $("tema").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v))); } }, t(k)))), h("p", { class: "ket", style: "margin-top:8px" }, t("themeHint"))),
    h("section", { class: "kartu" }, h("h2", {}, t("language")), h("div", { class: "seg penuh", role: "group", "aria-label": t("language") }, [["id", "Indonesia"], ["en", "English"]].map(([b, n]) => h("button", { lang: b, "aria-pressed": String(st.lang === b), onclick: () => bahasa(b) }, n)))),
    h("p", { class: "ket bawah" }, t("version", { v: st.meta.versi })),
  ];
}

/* ---------- kerangka ---------- */
const ISI = { scenario: isiSkenarioHp, result: isiHasilHp, compare: isiBandingHp, more: isiLainnya, field: isiLapangan, method: isiMetode };
const induk = k => k === "field" || k === "method" ? "more" : k;
function gambarIsi() {
  const y = $("isi").scrollTop;
  tip(); $("isi").replaceChildren(...ISI[st.tab]().flat().filter(Boolean)); $("isi").dataset.tab = st.tab; $("isi").scrollTop = y;
  if (st.tab === "scenario") { gambarPeta(); gambarRekom(); }
}
function gambarForm(fokus) { if (lembar) gambarLembar(fokus); else gambarIsi(); if (fokus) ($(fokus) || document.querySelector(`#isi [aria-label="${fokus}"]`))?.focus({ preventScroll: true }); }
function gambarNav() {
  $("judul").textContent = t(JUDUL[st.tab]); $("b-kembali").hidden = induk(st.tab) === st.tab; $("b-kembali").setAttribute("aria-label", t("back"));
  $("nav").replaceChildren(...NAV.map(([k, n]) => h("button", { "aria-current": induk(st.tab) === k && "page", onclick: () => { if (st.tab === k) $("isi").scrollTo({ top: 0 }); else pindah(k); } }, ikon(k), h("span", {}, t(n)))));
}
function pindah(k) { st.tab = k; gambarNav(); gambarIsi(); gambarJalan(); $("isi").scrollTop = 0; }
function gambarJalan() {
  const e = $("jalan"), j = st.jalan, tampil = j ? "maju" : st.tab === "scenario" ? "siap" : "";
  const isi = st.galat && !lembar ? pesanGalat(st.galat) : "";
  if (tampil === "maju") {
    if (e.dataset.k !== "maju") e.replaceChildren(h("div", { class: "maju-baris" }, h("span", { id: "status" }), h("button", { class: "btn", id: "b-henti", onclick: () => { j.stop = true; api("hentikan"); gambarJalan(); } }, t("stop"))), h("div", { class: "maju" }, h("i")));
    const dt = (performance.now() - j.t0) / 1000;
    $("status").textContent = j.stop ? t("stopping") : !j.sf ? t("starting") : t("running", { sf: j.sf, run: j.run, p: Math.floor(j.p * 100) }) + (dt > 3 && j.p > 0.03 ? ", " + t("eta", { t: lama(dt / j.p * (1 - j.p)) }) : "");
    $("b-henti").disabled = !!j.stop; e.querySelector(".maju i").style.transform = `scaleX(${j.p || 0})`;
  } else e.replaceChildren(...(tampil ? [isi && h("p", { class: "galat", id: "status" }, isi), h("button", { class: "btn utama lebar", id: "b-jalan", onclick: () => mulai(false) }, t("runShort"))].filter(Boolean) : []));
  e.dataset.k = tampil; e.hidden = !tampil;
  if ($("b-sweep")) $("b-sweep").disabled = !!j;
}
/* Kesalahan saat dijalankan: buka lembar yang memuat isian itu */
function tampilGalat(r) {
  if (st.tab !== "scenario") pindah("scenario");
  const f = r.param?.field, j = r.kode === "format_waktu" ? "secTime" : BAGIAN.find(([, isi]) => isi.some(k => k[0] === f))?.[0];
  if (j) { st.galat = null; lembarBagian(j); selesaiLembar(); }
  else if (r.kode === "jarak_kampus") { const n = st.cfg.nodes.find(x => x.id === r.param.node); if (n) { lembarNode(n); selesaiLembar(); } }
  if (!lembar) { st.galat = r; gambarIsi(); } gambarJalan();
}
function gambarSemua() {
  document.documentElement.lang = st.lang; $("b-panduan").setAttribute("aria-label", t("handbook"));
  gambarNav(); gambarIsi(); gambarJalan();
}
$("b-kembali").addEventListener("click", () => pindah("more"));
/* Dipanggil MainActivity saat tombol kembali ditekan. false = keluar dari aplikasi. */
window.kembali = () => {
  if ($("panduan").open) $("panduan").close();
  else if (lembar) tinggalkanLembar();
  else if (st.tab === "field" || st.tab === "method") pindah("more");
  else if (st.tab !== "scenario") pindah("scenario");
  else return false;
  return true;
};
/* Papan ketik muncul: layar mengecil, jadi isian yang sedang diisi digulir supaya tetap terlihat */
addEventListener("resize", () => { const e = document.activeElement; if (e?.matches("input, select")) requestAnimationFrame(() => e.scrollIntoView({ block: "center" })); });
/* Android bisa menutup aplikasi di latar belakang, jadi setelan disimpan */
window.simpanSetelan = () => { if (st.cfg) INGAT.tulis("skenario", JSON.stringify({ cfg: st.cfg, simpan, target: st.target })); };
document.addEventListener("visibilitychange", () => { if (document.hidden) simpanSetelan(); });
(async () => {
  const r = await api("mulai_app"); if (!r.ok) { document.body.textContent = pesanGalat(r); return; }
  st.meta = r.data; st.lang = r.data.bahasa; st.cfg = structuredClone(r.data.config);
  try { const q = JSON.parse(INGAT.baca("skenario")); if (q) { st.cfg = MESIN.periksa(q.cfg); for (const k in q.simpan) simpan[k] = MESIN.periksa(q.simpan[k]); st.target = q.target; } } catch { /* setelan lama rusak: pakai bawaan */ }
  paskan(); gambarSemua();
})();
