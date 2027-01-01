/* Tampilan versi Windows. Bagian yang dipakai bersama versi HP ada di inti.js. */
"use strict";
/* ---------- panel parameter ---------- */
function gambarForm(fokus) {
  const f = $("form"), y = f.scrollTop, m = st.meta.kampus;
  const model = h("section", {}, h("h2", { id: "l-model" }, t("model")),
    h("div", { class: "seg penuh", role: "group", "aria-labelledby": "l-model" }, [["teori", "modelTheory"], ["kampus", "modelCampus"]].map(([v, k]) =>
      h("button", { type: "button", "aria-pressed": String(st.cfg.model === v), "aria-label": t(k), onclick: () => gantiModel(v) }, t(k)))),
    h("p", { class: "ket", style: "margin-top:8px" }, t(kampus() ? "modelCampusHint" : "modelTheoryHint", { lo: angka(m.lo), hi: angka(m.hi) })));
  f.replaceChildren(model, ...BAGIAN.map(([j, isi]) => h("section", {}, h("h2", {}, t(j)),
    j === "secProp" && kampus() ? h("p", { class: "ket" }, t("propCampus")) : isi.map(kolom))));
  f.scrollTop = y;
  if (fokus) ($(fokus) || f.querySelector(`[aria-label="${fokus}"]`))?.focus({ preventScroll: true });
}
function gambarJalan() {
  const j = st.jalan, s_ = $("status");
  let isi = st.info || t("ready");
  if (st.galat) isi = pesanGalat(st.galat);
  else if (j) {
    if (j.stop) isi = t("stopping");
    else if (j.simpan) isi = t("saving");
    else if (!j.sf) isi = t("starting");
    else {
      isi = t("running", { sf: j.sf, run: j.run, p: Math.floor(j.p * 100) });
      const e = (performance.now() - j.t0) / 1000;
      if (e > 3 && j.p > 0.03) isi += ", " + t("eta", { t: lama(e / j.p * (1 - j.p)) });
    }
  }
  s_.textContent = isi;
  s_.classList.toggle("salah", !!st.galat);
  $("maju").classList.toggle("aktif", !!j);
  $("maju").firstElementChild.style.transform = `scaleX(${j?.p || 0})`;
  const kunci = j ? "jalan" + !!j.stop : "siap" + st.lang + st.cfg.nodes.length;
  if ($("tombol").dataset.k === kunci) return;
  $("tombol").dataset.k = kunci;
  $("tombol").replaceChildren(...(j
    ? [h("button", { class: "btn", disabled: j.stop, onclick: () => { j.stop = true; api("hentikan"); gambarJalan(); } }, t("stop"))]
    : [h("button", { class: "btn utama", onclick: () => mulai(false) }, t("run")),
       h("button", { class: "btn", title: t("sweepHint", { n: st.cfg.nodes.length }), onclick: () => mulai(true) }, t("sweep"))]));
}
function tampilGalat(r) {
  st.galat = r;
  gambarForm(); gambarJalan();
  const f = r.param?.field;
  const e = f && $("f-" + f);
  if (e) { e.scrollIntoView({ block: "center" }); e.focus({ preventScroll: true }); }
  else if (["jarak_kampus", "nama_node", "aktifkan_node", "jumlah_node"].includes(r.kode) || ["distance", "interval"].includes(f)) pindah("scenario");
}

/* ---------- isi tab ---------- */
function isiSkenario() {
  const m = st.meta.kampus, node = st.cfg.nodes;
  const ubah = (n, k) => ev => { n[k] = k === "id" ? ev.target.value : tanpaRibuan(ev.target.value); ev.target.removeAttribute("aria-invalid"); st.galat = null; gambarJalan(); gambarPeta(); };
  const salah = (n, i, k) => {
    const g = st.galat; if (!g) return null;
    if (k === "jarak_m" && g.kode === "jarak_kampus" && g.param.node === n.id) return "true";
    if (k === "id" && g.kode === "nama_node" && g.param.node === i + 1) return "true";
    const v = parseFloat(String(n[k]).replace(",", "."));
    if (k === "jarak_m" && g.param?.field === "distance" && !(v >= 0.1 && v <= 50000)) return "true";
    if (k === "interval_s" && g.param?.field === "interval" && !(v >= 1 && v <= 86400)) return "true";
    return null;
  };
  const isian = (n, i, k, label, id) => { const e = h("input", { type: "text", id, inputmode: k === "id" ? "text" : "decimal", maxlength: k === "id" ? 24 : 10, "aria-label": `${t(label)} ${i + 1}`, "aria-invalid": salah(n, i, k), oninput: ubah(n, k), onchange: () => { if (k === "jarak_m" && terjauh() > st.radius) { paskan(); gambarPeta(); } } }); e.value = typeof n[k] === "number" ? n[k].toLocaleString(lokal(), { useGrouping: false }) : n[k]; return e; };
  const cek = (n, i) => { const e = h("input", { type: "checkbox", "aria-label": `${t("active")} ${n.id}`, onchange: ev => { n.aktif = ev.target.checked; st.galat = null; gambarJalan(); gambarPeta(); } }); e.checked = n.aktif; return e; };
  const hapus = i => {
    const [n] = node.splice(i, 1);
    gambarIsi(); gambarJalan();
    toast(t("removed", { id: n.id }), { nama: t("undo"), fn: () => { node.splice(i, 0, n); gambarIsi(); gambarJalan(); } });
  };
  const tambah = () => {
    let k = node.length + 1; while (node.some(n => n.id === "Node " + k)) k++;
    const a = node.at(-1);
    node.push({ id: "Node " + k, aktif: true, jarak_m: a.jarak_m, sudut_deg: (a.sudut_deg + 40) % 360, interval_s: a.interval_s, rssi_ref: null });
    gambarIsi(); gambarJalan();
  };
  const rad = h("input", { type: "text", id: "rad", inputmode: "decimal", onchange: ketikRadius });
  const inTarget = h("input", { type: "text", id: "f-target", inputmode: "decimal", oninput: ev => { st.target = ev.target.value; jadwalRekom(); } });
  inTarget.value = st.target;
  return [
    h("div", { class: "kepala" }, h("div", {}, h("h2", {}, t("nodePos")), h("p", { class: "sub" }, t("nodePosHint")))),
    kampus() && h("p", { class: "catatan" }, t("campusNote", { jarak: m.jarak, paket: angka(m.paket), mae: angka(m.mae, 1), maeT: angka(m.mae_teori, 1) })),
    h("div", { class: "skenario" },
      h("div", { class: "kartu" }, buatPeta(), h("div", { class: "atur" }, h("label", { for: "rad" }, t("mapRadius")), h("button", { class: "btn", id: "r-min", "aria-label": t("smaller"), onclick: kecilkanPeta }, "\u2212"), rad, h("button", { class: "btn", id: "r-plus", "aria-label": t("larger"), onclick: () => setRadius(geserRadius(1)) }, "+"), h("button", { class: "btn", onclick: () => { paskan(); gambarPeta(); } }, t("fit")))),
      h("div", {}, h("div", { class: "kartu" }, h("div", { class: "gulir" }, h("table", { class: "tnode" },
        h("thead", {}, h("tr", {}, ["active", "name", "distance", "interval"].map(k => h("th", {}, t(k))), h("th", {}))),
        h("tbody", {}, node.map((n, i) => h("tr", {}, h("td", {}, h("span", { style: "display:flex;align-items:center;gap:8px" }, cek(n, i), h("i", { class: "titik", style: "margin:0;background:" + WARNA[i] }))),
          h("td", {}, isian(n, i, "id", "name")), h("td", {}, isian(n, i, "jarak_m", "distance", "j-" + i)), h("td", {}, isian(n, i, "interval_s", "interval")),
          h("td", {}, h("button", { class: "btn tipis", disabled: node.length < 2, "aria-label": `${t("remove")} ${n.id}`, onclick: () => hapus(i) }, t("remove")))))))),
        h("div", { class: "atur" }, h("button", { class: "btn", disabled: node.length >= st.meta.maks_node, onclick: tambah }, t("addNode")))),
      h("div", { class: "kartu", style: "margin-top:16px" }, h("div", { class: "atur", style: "margin:0 0 4px" }, h("h3", {}, t("recommend")), h("label", { for: "f-target", style: "margin-left:auto" }, t("target")), inTarget),
        h("p", { class: "ket" }, t("recommendText"), kampus() && " " + t("recommendCampus", { mae: angka(m.mae, 1) })), h("div", { id: "rekom" })))),
  ];
}
function isiHasil() {
  const R = st.hasil; if (!R) return [kosong()];
  const c = R.config, sfs = c.simulasi.sf_list, sweep = R.jenis === "sweep";
  const aktif = c.nodes.filter(n => sweep || n.aktif);
  const kepala = h("div", { class: "kepala" }, h("div", {}, h("h2", {}, t(sweep ? "resultSweep" : "result")),
    h("p", { class: "sub" }, t("meta", { model: t(c.model === "kampus" ? "modelCampus" : "modelTheory"), mode: sweep ? t("unconfirmed") + " / " + t("confirmed") : t(c.lorawan.mode), n: aktif.length, run: c.simulasi.jumlah_run, energi: namaEnergi(c) }))),
    h("div", { class: "kanan" }, pilihSf(sfs), h("button", { class: "btn", id: "b-laporan", onclick: laporan }, t("report")), h("button", { class: "btn", onclick: bukaFolder }, t("openFolder"))));
  if (sweep) return [kepala, h("div", { class: "grafik" }, grafikSweep(R, st.sf).map(g => kartuGrafik(...g))), tabelSweep(R)];
  return [kepala, tabelSf(R), h("div", { class: "grafik" }, grafikHasil(R, st.sf).map(g => kartuGrafik(...g))), tabelNode(R)];
}

/* ---------- kerangka ---------- */
const TAB = { scenario: ["tabScenario", isiSkenario], result: ["tabResult", isiHasil], compare: ["tabCompare", isiBanding], field: ["tabField", isiLapangan], method: ["tabMethod", isiMetode] };
function gambarIsi() {
  tip();
  $("isi").replaceChildren(...TAB[st.tab][1]().filter(Boolean));
  if (st.tab === "scenario") { gambarPeta(); gambarRekom(); }
}
function gambarTab() {
  $("tabs").replaceChildren(...Object.entries(TAB).map(([k, [n]]) => h("button", { role: "tab", "aria-selected": String(st.tab === k), tabindex: st.tab === k ? 0 : -1, "aria-controls": "isi", onclick: () => pindah(k) }, t(n))));
}
function pindah(k) { st.tab = k; gambarTab(); gambarIsi(); $("isi").scrollTop = 0; }
for (const e of ["input", "change", "click"]) $("form").addEventListener(e, () => { if (st.tab === "scenario") jadwalRekom(); });
$("tabs").addEventListener("keydown", ev => {
  const g = { ArrowRight: 1, ArrowLeft: -1 }[ev.key], k = Object.keys(TAB); if (!g) return;
  pindah(k[(k.indexOf(st.tab) + g + k.length) % k.length]); $("tabs").querySelector("[aria-selected=true]").focus();
});
function gambarSemua() {
  document.documentElement.lang = st.lang;
  document.querySelectorAll("[data-t]").forEach(e => e.textContent = t(e.dataset.t));
  $("bahasa").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lang === st.lang)));
  for (const a of ["title", "aria-label"]) $("b-panduan").setAttribute(a, t("handbook"));
  namaTema(); gambarTab(); gambarForm(); gambarJalan(); gambarIsi();
}
function namaTema() { for (const a of ["title", "aria-label"]) $("b-tema").setAttribute(a, t(TEMA.gelap() ? "themeToLight" : "themeToDark")); }
addEventListener("tema", namaTema);
$("b-tema").addEventListener("click", () => { const v = TEMA.balik(); if (!window.apiLokal) api("simpan_tema", v); });   // versi browser sudah menyimpannya sendiri
$("bahasa").addEventListener("click", ev => { const l = ev.target.dataset.lang; if (!l) return; st.lang = l; st.info = null; api("simpan_bahasa", l); gambarSemua(); });
$("simpan").addEventListener("click", async () => { const r = await api("simpan_skenario", st.cfg); if (!r.ok) tampilGalat(r); else if (r.data) toast(t("saved", { p: r.data })); });
$("buka").addEventListener("click", async () => {
  const r = await api("buka_skenario");
  if (!r.ok) return toast(pesanGalat(r));
  if (!r.data) return;
  st.cfg = r.data.config; st.galat = null; st.info = null; simpan = {};
  paskan(); st.tab = "scenario"; gambarSemua(); toast(t("loaded", { n: r.data.nama }));
});

async function awal() {
  const r = await api("mulai_app");
  TEMA.pakai(r.data?.tema);
  if (!r.ok) { document.body.textContent = pesanGalat(r); return; }
  st.meta = r.data; st.lang = r.data.bahasa; st.cfg = structuredClone(r.data.config);
  paskan(); gambarSemua();
}
// ?dev: dibuka lewat tools/dev_server.py, tanpa jendela pywebview
if (location.search === "?dev" || window.pywebview?.api?.mulai_app) awal(); else window.addEventListener("pywebviewready", awal);
