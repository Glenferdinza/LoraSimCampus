// Dipanggil test_mesin_hp.py: node mesin_hp.js <data.js> <kasus.json>. Hasil JSON ke stdout.
const fs = require("fs"), path = require("path"), vm = require("vm");
const [, , data, kasus] = process.argv;
vm.runInThisContext(fs.readFileSync(data, "utf8") + fs.readFileSync(path.join(__dirname, "../android/www/mesin.js"), "utf8"));
const M = vm.runInThisContext("MESIN");
const coba = f => { try { return f(); } catch (e) { if (!e.kode) throw e; return { kode: e.kode, param: e.param }; } };
const out = JSON.parse(fs.readFileSync(kasus, "utf8")).map(k => {
  if (k.jenis === "periksa") return coba(() => { const c = M.periksa(k.cfg); M.periksaBeban(c, k.sweep); return c; });
  if (k.jenis === "rekomendasi") return coba(() => M.rekomendasi(k.cfg, k.target));
  if (k.jenis === "kalibrasi") return coba(() => M.kalibrasi(M.bacaCsv(k.csv)[0], M.periksa(k.cfg)));
  const c = M.periksa(k.cfg), jalan = j => M.tugas(c, k.sweep).map(t => M.satuRun(t.cfg, t.sf, t.run, j || t.jenis));
  const H = M.gabung(c, jalan(), k.sweep), o = { per_run: M.csv(H.per_run), ringkasan: M.csv(H.ringkasan) };
  if (k.sweep) return o;
  const e = jalan("csv");
  for (const n of ["transmisi_sim", "pesan_sim", "sheet_sim"]) o[n] = M.csv(e.flatMap(h => h[n]));
  return { ...o, info: H.info, grafik: H.grafik, banding: k.csv ? coba(() => M.banding(H, M.bacaCsv(k.csv)[0])) : null };
});
process.stdout.write(JSON.stringify(out));
