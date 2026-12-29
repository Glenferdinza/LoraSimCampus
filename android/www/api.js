/* Pengganti app/api.py di HP: nama dan bentuk jawabannya sama, hitungannya di mesin.js lewat Web Worker.
   Berkas disimpan lewat jembatan Android (MainActivity.java). Di browser biasa berkas diunduh. */
"use strict";
(() => {
const PEKERJA = `onmessage = ({ data: t }) => {
  const h = MESIN.satuRun(t.cfg, t.sf, t.run, t.jenis), kirim = [];
  if (t.jenis === "csv") for (const k in h) { h[k] = new TextEncoder().encode(MESIN.csv(h[k], t.kepala)); kirim.push(h[k].buffer); }
  if (h.snr) for (const k in h.snr) kirim.push(h.snr[k].buffer);
  postMessage(h, kirim);
};`;
window.INGAT = window.Android ? { baca: k => Android.ingatan(k), tulis: (k, v) => Android.ingat(k, v) } : { baca: k => localStorage.getItem(k), tulis: (k, v) => localStorage.setItem(k, v) };
let sumber = null, status = { fase: "siap" }, kerja = null, hasil = null, ekspor = null;

/* Kerjakan daftar tugas di beberapa worker. Urutan hasil mengikuti urutan tugas, jadi jumlah worker tidak mengubah angka. */
async function kerjakan(tugas, progres) {
  sumber ??= URL.createObjectURL(new Blob([...await Promise.all(["data.js", "mesin.js"].map(async f => (await fetch(f)).text())), PEKERJA], { type: "text/javascript" }));
  const total = tugas.reduce((a, t) => a + t.bobot, 0), out = new Array(tugas.length), pekerja = [];
  let berikut = 0, selesai = 0, beres = 0;
  const p = new Promise((ok, gagal) => {
    const beri = w => {
      if (berikut >= tugas.length) return;
      const i = berikut++;
      w.onmessage = ev => { out[i] = ev.data; beres += tugas[i].bobot; progres?.(beres / total, tugas[i]); if (++selesai === tugas.length) ok(out); else beri(w); };
      w.onerror = ev => gagal(new Error(ev.message || "worker"));
      w.postMessage(tugas[i]);
    };
    for (let i = Math.min(4, tugas.length, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)); i > 0; i--) { const w = new Worker(sumber); pekerja.push(w); beri(w); }
    kerja = { batal: () => ok(null) };
  });
  try { return await p; } finally { pekerja.forEach(w => w.terminate()); kerja = null; }
}

/* ---------- berkas ---------- */
const WAKTU = () => { const d = new Date(), q = x => String(x).padStart(2, "0"); return `${d.getFullYear()}-${q(d.getMonth() + 1)}-${q(d.getDate())}_${q(d.getHours())}${q(d.getMinutes())}${q(d.getSeconds())}`; };
const tunggu = {}; let no = 0;
window.jawabAndroid = (id, j) => { tunggu[id]?.(j); delete tunggu[id]; };
const minta = f => new Promise(ok => { const id = String(++no); tunggu[id] = ok; f(id); });
const lokasi = j => { if (j.galat) throw new MESIN.Salah(j.galat === "gagal" ? "file_terkunci" : "tak_terduga", { pesan: j.galat }); return j.lokasi || null; };
async function simpan(nama, mime, bytes) {
  if (!window.Android) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], { type: mime })); a.download = nama; a.click();
    return "Download/" + nama;
  }
  const potong = 3 << 18;       // kelipatan 3 supaya base64 bisa disambung
  Android.mulai(nama, mime);
  for (let i = 0; i < bytes.length; i += potong) {
    const b = bytes.subarray(i, i + potong); let s = "";
    for (let k = 0; k < b.length; k += 32768) s += String.fromCharCode.apply(null, b.subarray(k, k + 32768));
    Android.tulis(btoa(s));
  }
  return lokasi(await minta(id => Android.selesai(id)));
}
const utf8 = s => new TextEncoder().encode(s);
function pilihFile(accept) {
  return new Promise(ok => {
    const e = document.createElement("input"); e.type = "file"; e.accept = accept;
    e.onchange = () => ok(e.files[0] || null); e.oncancel = () => ok(null); e.click();
  });
}
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
/* ZIP kecil: berkas = [[nama, [Uint8Array, ...]]] */
async function zip(berkas) {
  const isi = [], pusat = []; let ofs = 0;
  for (const [nama, bagian] of berkas) {
    let crc = -1, besar = 0; for (const b of bagian) { besar += b.length; for (let i = 0; i < b.length; i++) crc = CRC[(crc ^ b[i]) & 255] ^ (crc >>> 8); }
    const data = new Uint8Array(await new Response(new Blob(bagian).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()), n = utf8(nama);
    const kepala = v => { const d = new DataView(new ArrayBuffer(26)); [[0, 20], [2, 0x800], [4, 8], [6, 0], [8, 0x21]].forEach(([o, x]) => d.setUint16(o, x, true)); [[10, ~crc >>> 0], [14, data.length], [18, besar]].forEach(([o, x]) => d.setUint32(o, x, true)); d.setUint16(22, n.length, true); return new Uint8Array(d.buffer); };
    isi.push(Uint8Array.of(80, 75, 3, 4), kepala(), n, data);
    const ekor = new DataView(new ArrayBuffer(14)); ekor.setUint32(10, ofs, true);
    pusat.push(Uint8Array.of(80, 75, 1, 2, 20, 0), kepala(), new Uint8Array(ekor.buffer), n);
    ofs += 30 + n.length + data.length;
  }
  const p = pusat.reduce((a, b) => a + b.length, 0), akhir = new DataView(new ArrayBuffer(22));
  akhir.setUint32(0, 0x06054b50, true); akhir.setUint16(8, berkas.length, true); akhir.setUint16(10, berkas.length, true); akhir.setUint32(12, p, true); akhir.setUint32(16, ofs, true);
  return new Uint8Array(await new Blob([...isi, ...pusat, akhir.buffer]).arrayBuffer());
}
const teksCsv = rows => [utf8(MESIN.csv(rows))];

/* ---------- simulasi ---------- */
async function kerjaSimulasi(c, sweep) {
  try {
    const hs = await kerjakan(MESIN.tugas(c, sweep), (p, t) => { status = { fase: "jalan", p: Math.min(p, 1), sf: t.sf, run: t.run + 1 }; });
    if (!hs) { status = { fase: "berhenti" }; return; }
    const H = MESIN.gabung(c, hs, sweep), data = { jenis: sweep ? "sweep" : "simulasi", ringkasan: H.ringkasan, config: c };
    if (!sweep) { Object.assign(data, { info: H.info, grafik: H.grafik }); hasil = H; }
    ekspor = { jenis: sweep ? "sweep" : "simulasi", c, H };
    status = { fase: "selesai", hasil: data };
  } catch (e) { console.error(e); status = { fase: "gagal", kode: "tak_terduga", param: { pesan: String(e.message || e) } }; }
}
/* Data per paket dihitung ulang dari seed yang sama saat diminta, supaya tidak memenuhi memori HP */
async function berkasEkspor({ jenis, c, H, datar }) {
  if (jenis === "banding") return [["perbandingan.csv", teksCsv(datar)], ["galat.csv", teksCsv(H.galat)]];
  const cfg = ["config_dipakai.json", [utf8(JSON.stringify(c, null, 2))]];
  if (jenis === "sweep") return [["sweep.csv", teksCsv(H.ringkasan)], cfg];
  const hs = await kerjakan(MESIN.tugas(c, false).map((t, i) => ({ ...t, jenis: "csv", kepala: i === 0 })));
  return [["ringkasan.csv", teksCsv(H.ringkasan)], ["ringkasan_per_run.csv", teksCsv(H.per_run)], ...["transmisi_sim", "pesan_sim", "sheet_sim"].map(k => [k + ".csv", hs.map(h => h[k])]), cfg];
}

const API = {
  mulai_app() {
    const L = DATA.links, [lo, hi] = MESIN.RENTANG;
    return { app: "LoRa Campus Simulator", versi: DATA.versi, bahasa: INGAT.baca("bahasa") === "en" ? "en" : "id", config: MESIN.bawaan(), config_kampus: MESIN.bawaanKampus(), kanal: Object.keys(MESIN.KANAL), medan: DATA.medan, maks_node: MESIN.MAKS_NODE,
      kampus: { lo, hi, tx: L.setelan.tx_dbm, mae: L.mae_pdr_lolo, mae_teori: L.mae_pdr_teori, jarak: new Set(L.links.map(r => r.jarak_m)).size, baris: L.links.length, paket: L.links.reduce((a, r) => a + r.paket, 0) } };
  },
  simpan_bahasa(b) { INGAT.tulis("bahasa", b === "en" ? "en" : "id"); return true; },
  jalankan(cfg, sweep = false) {
    const c = MESIN.periksa(cfg); MESIN.periksaBeban(c, sweep);
    if (kerja) throw new MESIN.Salah("masih_berjalan");
    status = { fase: "jalan", p: 0 }; kerjaSimulasi(c, sweep); return true;
  },
  status() { const s = status; if (s.fase !== "jalan") status = { fase: "siap" }; return s; },
  hentikan() { kerja?.batal(); return true; },
  rekomendasi: (cfg, target) => MESIN.rekomendasi(cfg, target),
  periksa: cfg => MESIN.periksa(cfg),
  buat_laporan(html) {
    const nama = "Laporan LoRa Campus Simulator " + WAKTU();
    if (window.Android) { Android.cetak(html, nama); return null; }
    const f = document.createElement("iframe"); f.id = "cetak"; f.hidden = true; f.srcdoc = html; document.getElementById("cetak")?.remove(); document.body.append(f);
    return null;
  },
  async simpan_panduan(b) {
    const nama = b === "en" ? "LoRa Campus Simulator Handbook (Android).pdf" : "Buku Panduan LoRa Campus Simulator (Android).pdf";
    return simpan(nama, "application/pdf", new Uint8Array(await (await fetch(`panduan_${b === "en" ? "en" : "id"}.pdf`)).arrayBuffer()));
  },
  buka_berkas() { if (window.Android && !Android.buka()) throw new MESIN.Salah("tanpa_pembuka"); return true; },
  simpan_skenario: cfg => simpan("skenario.json", "application/json", utf8(JSON.stringify(MESIN.periksa(cfg), null, 2))),
  async buka_skenario() {
    const f = await pilihFile(".json,application/json,text/plain,application/octet-stream"); if (!f) return null;
    let isi; try { isi = JSON.parse((await f.text()).replace(/^\uFEFF/, "")); } catch { throw new MESIN.Salah("bukan_skenario"); }
    return { config: MESIN.periksa(isi), nama: f.name };
  },
  async bandingkan() {
    if (!hasil) throw new MESIN.Salah("belum_ada_hasil");
    const f = await pilihFile(".csv,text/*,application/vnd.ms-excel"); if (!f) return null;
    const [rows, dilewati] = MESIN.bacaCsv(await f.text()), H = MESIN.banding(hasil, rows);
    const datar = H.baris.map(b => ({ node: b.node, sf: b.sf, ...Object.fromEntries(["drop", "rssi", "snr", "pathloss", "airtime"].flatMap(m => [[m + "_sim", b.sim[m] ?? ""], [m + "_fisik", b.fisik[m] ?? ""]])) }));
    ekspor = { jenis: "banding", H, datar };
    return { ...H, file: f.name, dilewati, n: rows.length };
  },
  async kalibrasi(cfg) {
    const c = MESIN.periksa(cfg), f = await pilihFile(".csv,text/*,application/vnd.ms-excel");
    return f ? MESIN.kalibrasi(MESIN.bacaCsv(await f.text())[0], c) : null;
  },
  simpan_png: (nama, url) => simpan(nama + ".png", "image/png", Uint8Array.from(atob(url.split(",", 2)[1]), c => c.charCodeAt(0))),
  async simpan_data() {
    if (!ekspor) throw new MESIN.Salah("belum_ada_hasil");
    return simpan(`LoRa Campus Simulator ${WAKTU()}_${ekspor.jenis}.zip`, "application/zip", await zip(await berkasEkspor(ekspor)));
  },
};
API.buka_folder = API.simpan_data;        // di HP hasil disimpan sebagai satu ZIP

window.apiLokal = async (nama, ...a) => {
  try { return { ok: true, data: await API[nama](...structuredClone(a)) }; }
  catch (e) {
    if (e instanceof MESIN.Salah) return { ok: false, kode: e.kode, param: e.param };
    console.error(e); return { ok: false, kode: "tak_terduga", param: { pesan: String(e.message || e) } };
  }
};
})();
