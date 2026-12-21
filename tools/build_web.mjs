/* Rakit situs statis ke build/web: halaman utama (ID, EN), simulator desktop, dan simulator HP.
   node tools/build_web.mjs [folder tujuan]
   node tools/build_web.mjs --rilis      catat ukuran dan SHA256 file di dist/ ke web/rilis.json
   Ditulis dalam Node supaya bisa dijalankan Vercel tanpa memasang apa pun. */
import { createHash } from "node:crypto";
import { cpSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInThisContext } from "node:vm";
import { halaman } from "../web/halaman.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), p = (...a) => join(ROOT, ...a);
const teks = f => readFileSync(p(f), "utf8").replaceAll("\r\n", "\n"), json = f => JSON.parse(teks(f));
const versi = /VERSI = "([^"]+)"/.exec(teks("app/paths.py"))[1];

if (process.argv[2] === "--rilis") {
  const catat = nama => { const b = readFileSync(p("dist", nama)); return { nama, byte: b.length, sha256: createHash("sha256").update(b).digest("hex") }; };
  writeFileSync(p("web/rilis.json"), JSON.stringify({ versi, exe: catat(`LoRaCampusSimulator-Setup-${versi}.exe`), apk: catat(`LoRaCampusSimulator-${versi}.apk`) }, null, 2) + "\n");
  process.exit();
}

const out = process.argv[2] || p("build/web"), kampus = json("app/data/campus_links.json"), rilis = json("web/rilis.json"), ukuran = json("web/gambar/ukuran.json");
if (rilis.versi !== versi) throw new Error(`web/rilis.json masih versi ${rilis.versi}, aplikasi ${versi}. Jalankan: node tools/build_web.mjs --rilis`);
const tulis = (f, s) => { mkdirSync(dirname(join(out, f)), { recursive: true }); writeFileSync(join(out, f), s); };
rmSync(out, { recursive: true, force: true });

/* Simulator: data dan mesinnya dipakai juga untuk menghitung angka di halaman utama */
const data = `const DATA = ${JSON.stringify({ versi, bawaan: json("app/data/default_config.json"), kampus: json("app/data/campus_config.json"), links: kampus })};\n`;
const M = runInThisContext(data + teks("android/www/mesin.js") + "\nMESIN");
function skenario(jarak) {
  const c = M.bawaanKampus(), a = c.nodes[0];
  c.nodes = jarak.map((d, i) => ({ ...a, id: "Node " + (i + 1), aktif: true, jarak_m: d, sudut_deg: 90 * i, interval_s: 10 + i })); return c;
}
function hitung(jarak, sf, mode = "unconfirmed") {
  const c = skenario(jarak); c.simulasi.sf_list = [sf]; c.lorawan.mode = mode;
  const k = M.periksa(c), r = M.gabung(k, M.tugas(k, false).map(t => M.satuRun(t.cfg, t.sf, t.run, t.jenis)), false).ringkasan, n = x => r.reduce((s, b) => s + b[x + "_mean"], 0);
  return { jarak: jarak[0], sf, n: jarak.length, pdr: 100 * n("diterima") / n("pesan"), udara: r[0].airtime_ms, energi: n("Etot_node_mJ") / n("diterima"), tabrak: 100 * n("tabrakan") / n("transmisi"), jumlahTabrak: n("tabrakan"), jumlahKirim: n("transmisi"),
    node: r.map((b, i) => ({ jarak: jarak[i], sampai: 100 * b.diterima_mean / b.transmisi_mean, tabrak: 100 * b.tabrakan_mean / b.transmisi_mean })) };
}
const cerita = { babak: [hitung([45], 7), hitung([220], 7), hitung([220], 12), hitung([220, 60, 150, 230], 12)],
  kurva: [45, 70, 95, 120, 145, 170, 195, 220].map(d => { const h = hitung([d], 7); return [d, h.pdr, h.energi]; }),
  jumlah: ["unconfirmed", "confirmed"].map(m => [1, 2, 3, 4, 5, 6, 7, 8].map(n => hitung(Array(n).fill(60), 12, m).pdr)),
  rekom: M.rekomendasi(skenario([45, 90, 180, 270]), 90) };

const T = json("web/teks.json");
tulis("index.html", halaman(T.id, { kampus, rilis, versi, ukuran, cerita, akar: "" }));
tulis("en/index.html", halaman(T.en, { kampus, rilis, versi, ukuran, cerita, akar: "../" }));
cpSync(p("web/font"), join(out, "font"), { recursive: true });
for (const f of ["web.css", "gerak.js", "ikon.svg"]) copyFileSync(p("web", f), join(out, f));
cpSync(p("web/gambar"), join(out, "gambar"), { recursive: true, filter: f => !f.endsWith(".json") });

/* Simulator: tampilan dari app/ui atau android/www, mesin dan API dari android/www */
const sim = join(out, "simulator"), hp = join(sim, "hp");
cpSync(p("app/ui"), sim, { recursive: true });
cpSync(p("android/www"), hp, { recursive: true });
for (const b of ["id", "en"]) copyFileSync(p(`app/data/panduan_${b}.pdf`), join(sim, `panduan_${b}.pdf`));
for (const f of ["mesin.js", "api.js"]) copyFileSync(p("android/www", f), join(sim, f));
for (const f of ["i18n.js", "charts.js", "inti.js"]) copyFileSync(p("app/ui", f), join(hp, f));
for (const d of ["simulator", "simulator/hp"]) { tulis(d + "/data.js", data); copyFileSync(p("web/browser.js"), join(out, d, "browser.js")); }

const ganti = (s, a, b) => { if (s.split(a).length !== 2) throw new Error("Harus ada tepat satu: " + a); return s.replace(a, () => b); };
/* Layar sempit memakai tampilan HP. Pilihan bahasa dari halaman utama ikut terbawa. */
const kepala = (syarat, tujuan, akar) => `<link rel="icon" href="${akar}ikon.svg" type="image/svg+xml">
<script>
{ const b = new URLSearchParams(location.search).get("lang"); try { if (b === "id" || b === "en") localStorage.setItem("bahasa", b); } catch {}
  if (matchMedia("(max-width: 900px)").matches === ${syarat}) location.replace("${tujuan}"); }
</script>
<style>.ke-situs { display: flex; align-items: center; } .ke-situs img { width: 28px; height: 28px; } header.bar { gap: 14px; } .kop .ke-situs { width: 40px; height: 48px; } .kop .ke-situs:has(+ #b-kembali:not([hidden])) { display: none; }</style>`;
const situs = akar => `<a class="ke-situs" href="${akar}" title="Halaman utama / Home" aria-label="Halaman utama / Home"><img src="${akar}ikon.svg" alt=""></a>`;
const skrip = f => `<script src="${f}"></script>`;

let a = teks("app/ui/index.html");
a = ganti(a, '<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">\n' + kepala(true, "hp/", "../"));
a = ganti(a, '<header class="bar">', '<header class="bar">\n  ' + situs("../"));
a = ganti(a, skrip("i18n.js"), ["data.js", "mesin.js", "api.js", "i18n.js"].map(skrip).join("\n"));
a = ganti(a, skrip("app.js"), [skrip("app.js"), skrip("browser.js")].join("\n"));
tulis("simulator/index.html", a);

let b = teks("android/www/index.html");
b = ganti(b, '<link rel="icon" href="data:,">\n', "");
b = ganti(b, '<link rel="stylesheet" href="hp.css">', '<link rel="stylesheet" href="hp.css">\n' + kepala(false, "../", "../../"));
b = ganti(b, '<header class="kop">', '<header class="kop">\n  ' + situs("../../"));
b = ganti(b, "Perbarui Android System WebView dan Chrome di Play Store, lalu buka lagi aplikasi ini.", "Browser ini terlalu lama. Perbarui browsermu, lalu muat ulang halaman ini.");
b = ganti(b, "Update Android System WebView and Chrome in the Play Store, then reopen this app.", "This browser is too old. Update it, then reload this page.");
b = ganti(b, skrip("hp.js"), [skrip("hp.js"), skrip("browser.js")].join("\n"));
tulis("simulator/hp/index.html", b);
console.log("Selesai:", out);
