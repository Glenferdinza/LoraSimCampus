/* Mesin simulasi untuk versi HP: port dari app/engine.py, propagasi.py, campus.py, scenario.py, rekomendasi.py, dan compare.py.
   Turunan LoRaSim 0.2.1 (Bor, Roedig, Voigt, Alonso, MSWiM 2016, CC BY 4.0).
   Pembangkit angka acaknya sama dengan random.Random di Python, jadi setiap paket sama dengan versi Windows.
   Dijaga oleh tests/test_mesin_hp.py. Kalau app/*.py berubah, file ini ikut diubah.
   Butuh DATA (bawaan, kampus, links, medan) dari data.js. */
"use strict";
const MESIN = (() => {
/* ---------- perilaku angka seperti Python ---------- */
function bulat(x, n) {                       // round(): nilai tepat di tengah dibulatkan ke genap
  const y = Math.abs(x) * 10 ** n, bawah = Math.floor(y);
  if (y - bawah !== 0.5 || !/^50*$/.test(Math.abs(x).toFixed(n + 40).split(".")[1].slice(n))) return +x.toFixed(n);
  return (bawah % 2 ? bawah + 1 : bawah) / 10 ** n * Math.sign(x);
}
function fsum(v) {                           // math.fsum (Shewchuk)
  const p = [];
  for (let x of v) {
    let i = 0;
    for (let y of p) {
      if (Math.abs(x) < Math.abs(y)) [x, y] = [y, x];
      const hi = x + y, lo = y - (hi - x);
      if (lo) p[i++] = lo;
      x = hi;
    }
    p.length = i; p.push(x);
  }
  let n = p.length, hi, lo = 0;
  if (!n) return 0;
  hi = p[--n];
  while (n > 0) { const x = hi, y = p[--n]; hi = x + y; lo = y - (hi - x); if (lo) break; }
  if (n > 0 && ((lo < 0 && p[n - 1] < 0) || (lo > 0 && p[n - 1] > 0))) { const y = lo * 2, x = hi + y; if (y === x - hi) hi = x; }
  return hi;
}
function jumlah(v) {                         // sum() di Python 3.12 (Neumaier)
  let s = 0, c = 0;
  for (const x of v) { const t = s + x; c += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s; s = t; }
  return s + c;
}
const rata = v => fsum(v) / v.length;
function ss(v) { const m = rata(v), d = Array.from(v, x => x - m); return fsum(d.map(x => x * x)) - fsum(d) ** 2 / v.length; }
function pstdev(v) {                         // hitungan pecahan eksak seperti modul statistics, supaya pembulatannya sama
  let a = 0n, b = 0n; const n = BigInt(v.length);
  for (const x of v) { const q = BigInt(Math.trunc(x * 2 ** 80)); a += q; b += q * q; }
  const N = ((n * b - a * a) << 100n) / (n * n);
  if (N <= 0n) return 0;
  let r = 1n << BigInt((N.toString(2).length + 1) >> 1);
  for (let q; (q = (r + N / r) >> 1n) < r;) r = q;
  return Number(r) / 2 ** 130;
}
function erfc(x) {                           // deret dan pecahan berlanjut, galat sekitar 1e-15
  const a = Math.abs(x);
  if (a < 1.5) { let r = 0; for (let k = 25; k > 0; k--) r = 2 + x * x * r / (k + 0.5); return 1 - r * x * Math.exp(-x * x) / Math.sqrt(Math.PI); }
  let c = 0;
  if (a < 30) {
    let A = 0, D = 0.5, p = 1, p1 = 0, q = D + x * x, q1 = 1;
    for (let i = 0; i < 50; i++) { A += D; D += 2; const b = D + x * x; [p, p1] = [b * p - A * p1, p]; [q, q1] = [b * q - A * q1, q]; }
    c = p / q * a * Math.exp(-x * x) / Math.sqrt(Math.PI);
  }
  return x > 0 ? c : 1 + (1 - c);        // urutan ini membulatkan ke 2 di titik yang sama dengan math.erfc
}

/* random.Random: Mersenne Twister dengan seed bilangan bulat */
class Acak {
  constructor(seed) {
    const k = [], m = this.m = new Uint32Array(624), N = 624;
    let q = BigInt(seed); do { k.push(Number(q & 0xffffffffn)); q >>= 32n; } while (q);
    m[0] = 19650218; for (let i = 1; i < N; i++) m[i] = Math.imul(1812433253, m[i - 1] ^ (m[i - 1] >>> 30)) + i;
    let i = 1, j = 0;
    for (let n = Math.max(N, k.length); n; n--) {
      m[i] = (m[i] ^ Math.imul(m[i - 1] ^ (m[i - 1] >>> 30), 1664525)) + k[j] + j;
      if (++i >= N) { m[0] = m[N - 1]; i = 1; }
      if (++j >= k.length) j = 0;
    }
    for (let n = N - 1; n; n--) { m[i] = (m[i] ^ Math.imul(m[i - 1] ^ (m[i - 1] >>> 30), 1566083941)) - i; if (++i >= N) { m[0] = m[N - 1]; i = 1; } }
    m[0] = 0x80000000; this.i = N; this.g = null;
  }
  u32() {
    const m = this.m;
    if (this.i >= 624) {
      for (let k = 0; k < 624; k++) { const y = (m[k] & 0x80000000) | (m[(k + 1) % 624] & 0x7fffffff); m[k] = m[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0); }
      this.i = 0;
    }
    let y = m[this.i++];
    y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
    return y >>> 0;
  }
  random() { const a = this.u32() >>> 5, b = this.u32() >>> 6; return (a * 67108864 + b) * (1 / 9007199254740992); }
  uniform(a, b) { return a + (b - a) * this.random(); }
  gauss(mu, sigma) {
    let z = this.g; this.g = null;
    if (z === null) { const x = this.random() * (2 * Math.PI), r = Math.sqrt(-2 * Math.log(1 - this.random())); z = Math.cos(x) * r; this.g = Math.sin(x) * r; }
    return mu + z * sigma;
  }
  choice(v) { const k = 32 - Math.clz32(v.length); let r; do r = this.u32() >>> (32 - k); while (r >= v.length); return v[r]; }
  choices(v, w) {
    const c = []; let t = 0; for (const x of w) c.push(t += x);
    const x = this.random() * t; let a = 0, b = v.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (x < c[m]) b = m; else a = m + 1; }
    return v[a];
  }
  expovariate(l) { return -Math.log(1 - this.random()) / l; }
}

/* ---------- tabel (engine.py) ---------- */
const SENSI = {
  lorasim: { 7: [-126.5, -124.25, -120.75], 8: [-127.25, -126.75, -124.0], 9: [-131.25, -128.25, -127.5], 10: [-132.75, -130.25, -128.75], 11: [-134.5, -132.75, -128.75], 12: [-133.25, -132.25, -132.25] },
  sx1276: { 7: [-123.0, -120.0, -116.0], 8: [-126.0, -123.0, -119.0], 9: [-129.0, -125.0, -122.0], 10: [-132.0, -128.0, -125.0], 11: [-134.5, -130.0, -128.0], 12: [-137.0, -133.0, -130.0] },
};
const BW = { 125: 0, 250: 1, 500: 2 };
const KANAL = {
  "AS923-1 (2 kanal join)": [923.2, 923.4],
  "AS923-1 (8 kanal)": [923.2, 923.4, 922.2, 922.4, 922.6, 922.8, 923.0, 922.0],
  "AS923-2 (2 kanal join)": [921.4, 921.6],
  "AS923-2 (8 kanal)": [921.4, 921.6, 920.4, 920.6, 920.8, 921.0, 921.2, 920.2],
  "1 kanal tetap (J4)": [921.4],
  "Drive test (915 MHz)": [915.0],
};
const ARUS_LORASIM = [22, 22, 22, 23, 24, 24, 24, 25, 25, 25, 25, 26, 31, 32, 34, 35, 44, 82, 85, 90, 105, 115, 125], V_LORASIM = 3.0;
const arusFirmware = d => d >= 20 ? 120 : d >= 17 ? 90 : d >= 14 ? 60 : d >= 11 ? 40 : d >= 7 ? 25 : d >= 2 ? 18 : 15;
function airtime(sf, cr, pl, bw, pream = 8, crc = true) {
  const de = bw === 125 && sf >= 11 ? 1 : 0, ts = 2 ** sf / bw;
  const n = 8 + Math.max(Math.ceil((8 * pl - 4 * sf + 28 + (crc ? 16 : 0) - (sf === 6 ? 20 : 0)) / (4 * (sf - 2 * de))) * (cr + 4), 0);
  return (pream + 4.25) * ts + n * ts;
}
const fspl = (d, f) => 20 * Math.log10(d / 1000) + 20 * Math.log10(f) + 32.44;

/* ---------- rumus path loss (propagasi.py) ---------- */
const MODEL_PL = ["log_distance", "ruang_bebas", "weissberger", "itu_vegetasi", "hata_kota", "hata_suburban", "p1411_los", "p1411_perumahan", "p1411_gedung", "dua_sinar"];
const P1411 = { p1411_los: [2.12, 29.2, 2.11], p1411_perumahan: [3.01, 18.8, 2.07], p1411_gedung: [4.00, 10.2, 2.36] };
function hata(d, f, hb, hm, suburban) {
  const lf = Math.log10(f), lh = Math.log10(hb), x = Math.log10(f / 28);
  let pl = 69.55 + 26.16 * lf - 13.82 * lh - ((1.1 * lf - 0.7) * hm - (1.56 * lf - 0.8)) + (44.9 - 6.55 * lh) * Math.log10(d / 1000);
  if (suburban) pl = pl - 2 * (x * x) - 5.4;
  return Math.max(pl, fspl(d, f));
}
function duaSinar(d, f, ht, hr) {
  const lam = 299.792458 / f, a = ht - hr, b = ht + hr, dl = Math.sqrt(d * d + a * a), dr = Math.sqrt(d * d + b * b), s = b / dr, c = d / dr, z = Math.sqrt(15 - c * c) / 15, g = (s - z) / (s + z);
  const kuat = 1 / (dl * dl) + g * g / (dr * dr) + 2 * g * Math.cos(2 * Math.PI / lam * (dr - dl)) / (dl * dr);
  return -20 * Math.log10(lam / 4 / Math.PI) - 10 * Math.log10(Math.max(kuat, 1e-30));
}
function rumusDb(model, d, f, ht, hr) {
  const q = P1411[model];
  if (q) return 10 * q[0] * Math.log10(d) + q[1] + 10 * q[2] * Math.log10(f / 1000);
  if (model === "hata_kota" || model === "hata_suburban") return hata(d, f, Math.max(ht, hr), Math.min(ht, hr), model === "hata_suburban");
  if (model === "dua_sinar") return duaSinar(d, f, ht, hr);
  let pl = fspl(d, f);
  if (model === "weissberger") { const k = (f / 1000) ** 0.284; pl += d <= 14 ? 0.45 * k * d : 1.33 * k * Math.min(d, 400) ** 0.588; }
  else if (model === "itu_vegetasi") pl += 0.2 * f ** 0.3 * Math.min(d, 400) ** 0.6;
  return pl;
}
const peluangSampai = (sisa, sigma) => sigma === 0 ? +(sisa >= 0) : 0.5 * erfc(-sisa / (sigma * Math.sqrt(2)));

/* ---------- data kampus (campus.py) ---------- */
const LINKS = DATA.links.links, JARAK = LINKS.map(r => r.jarak_m), RENTANG = [Math.min(...JARAK), Math.max(...JARAK)];
const linksSf = sf => LINKS.filter(r => r.sf === sf);
function bobot(d, links) {
  const x = links.map(r => { const a = (Math.log(d) - Math.log(r.jarak_m)) / DATA.links.bandwidth; return -0.5 * (a * a); }), m = Math.max(...x);
  return x.map(v => Math.exp(v - m));
}
function pdrHarapan(d, sf) { const l = linksSf(sf), w = bobot(d, l); return jumlah(l.map((r, i) => w[i] * r.pdr)) / jumlah(w); }

/* ---------- simulasi (engine.SimulasiP2M) ---------- */
class Simulasi {
  constructor(cfg, sf, seed) {
    this.sf = sf; this.rng = new Acak(seed); this.now = 0;
    this.diGateway = []; this.gwTx = []; this.log = []; this.pesan = []; this.diterima = new Set();
    this.kampus = cfg.model === "kampus";
    const r = cfg.radio, g = cfg.gateway, p = cfg.propagasi, t = cfg.trafik, k = cfg.lorawan, e = cfg.energi;
    this.bw = Math.trunc(r.bw_khz); this.cr = Math.trunc(r.cr); this.ptx = +r.tx_power_dbm;
    this.mentah = Math.trunc(r.lorawan_overhead_byte) === 0;       // LoRa tanpa LoRaWAN: tidak ada RX window
    this.npream = Math.trunc(r.preamble_simbol); this.kanal = KANAL[r.rencana_kanal] || r.kanal_mhz.map(Number);
    this.gain = +r.gain_antena_tx_dbi + +r.gain_antena_rx_dbi - +r.rugi_kabel_db;
    this.sensi = SENSI[g.tabel_sensitivitas === "sx1276" ? "sx1276" : "lorasim"][sf][BW[this.bw]];
    this.maksParalel = Math.trunc(g.maks_paket_paralel);
    this.noise = -174 + 10 * Math.log10(this.bw * 1e3) + +g.noise_figure_db;
    this.snrMaks = +g.snr_maks_db; this.capture = +(g.ambang_capture_db ?? 6);
    this.d0 = +p.d0_m;
    this.fRef = jumlah(this.kanal) / this.kanal.length;
    this.modelPl = p.model ?? "log_distance"; this.koreksi = +(p.koreksi_db ?? 0); this.hTx = +(p.h_tx_m ?? 1.5); this.hRx = +(p.h_rx_m ?? 1.5);
    this.plD0 = p.pl_d0_db == null || p.pl_d0_db === "" ? fspl(this.d0, this.fRef) : +p.pl_d0_db;
    this.gamma = +p.gamma; this.sigma = +p.sigma_shadowing_db;
    this.eksponensial = t.model === "eksponensial"; this.jedaRx = +t.jeda_rx_window_s * 1000; this.jitter = +t.jitter_s * 1000;
    this.confirmed = (k.mode ?? "unconfirmed") === "confirmed"; this.maksCoba = Math.trunc(k.maks_percobaan_confirmed ?? 8);
    this.rx1 = +(k.rx1_delay_s ?? 1) * 1000; this.backoff = (k.backoff_retransmisi_s ?? [1, 3]).map(x => +x * 1000);
    this.penuh = !!cfg.simulasi.full_collision;
    this.v = +e.v_supply; this.iRx = +(e.i_rx_ma ?? 11);
    this.airtime = airtime(sf, this.cr, Math.trunc(r.payload_app_byte) + Math.trunc(r.lorawan_overhead_byte), this.bw, this.npream);
    this.airtimeAck = airtime(sf, this.cr, Math.trunc(k.ack_byte ?? 12), this.bw, this.npream, false);
    let arus = arusFirmware(this.ptx);
    if (e.tabel_arus === "lorasim") { this.v = V_LORASIM; arus = ARUS_LORASIM[Math.max(0, Math.min(Math.trunc(this.ptx) + 2, ARUS_LORASIM.length - 1))]; }
    else if (e.tabel_arus === "manual") arus = +e.i_tx_ma;
    this.ePkt = this.v * arus * this.airtime * 1e-3;
    this.eRxKosong = 2 * this.v * this.iRx * +(k.durasi_rx_window_kosong_ms ?? 30) * 1e-3;
    this.ePesan = this.ePkt + (this.mentah ? 0 : this.eRxKosong);
    this.nodes = cfg.nodes.filter(n => n.aktif ?? true).map(n => ({ id: n.id, jarak: +n.jarak_m, interval: +n.interval_s * 1000, pkt: 0, eTx: 0, eRx: 0, link: null }));
    if (this.kampus) for (const n of this.nodes) { const l = linksSf(sf); n.link = this.rng.choices(l, bobot(n.jarak, l)); }
  }
  plMean(d) {
    if (this.modelPl !== "log_distance") return rumusDb(this.modelPl, d, this.fRef, this.hTx, this.hRx) + this.koreksi;
    return this.plD0 + 10 * this.gamma * Math.log10(Math.max(d, this.d0 * 0.1) / this.d0);
  }
  /* Urutan cek LoRaSim: frekuensi, SF, preamble, capture. SF dan bandwidth semua paket sama. */
  cekTabrakan(p) {
    const batas = this.bw === 500 ? 120 : this.bw === 250 ? 60 : 30;
    let aktif = 0; for (const o of this.diGateway) if (o.processed) aktif++;
    p.processed = aktif < this.maksParalel;
    for (const o of this.diGateway) {
      if (o.node === p.node || Math.abs(p.freq - o.freq) * 1000 > batas) continue;
      if (!this.penuh) { p.collided = o.collided = true; continue; }
      if (!(p.mulai + 2 ** this.sf / this.bw * (this.npream - 5) < o.selesai)) continue;
      const d = p.rssi - o.rssi;
      if (Math.abs(d) < this.capture) p.collided = o.collided = true;
      else if (d < this.capture) p.collided = true;
      else o.collided = true;
    }
  }
  gwSibuk(a, b) { return this.gwTx.some(([s, e]) => s < b && a < e); }
  jadwalkanAck(a) {
    const b = a + this.airtimeAck;
    if (this.gwSibuk(a, b)) return false;
    this.gwTx.push([a, b]);
    for (const p of this.diGateway) if (p.selesai > a) p.hilangAck = true;
    this.gwTx = this.gwTx.filter(x => x[1] > this.now - 60000);
    return true;
  }
  mulaiKirim(n) {
    const freq = this.rng.choice(this.kanal); let rssi, snr, hilang;
    if (this.kampus) {
      const l = n.link; rssi = this.rng.gauss(l.rssi, l.rssi_sd); snr = Math.min(this.rng.gauss(l.snr, l.snr_sd), this.snrMaks); hilang = this.rng.random() >= l.pdr;
    } else {
      const x = this.sigma > 0 ? this.rng.gauss(0, this.sigma) : 0;
      rssi = this.ptx + this.gain - this.plMean(n.jarak) - x; snr = Math.min(rssi - this.noise, this.snrMaks); hilang = rssi < this.sensi;
    }
    const p = { node: n, freq, rssi, snr, mulai: this.now, selesai: this.now + this.airtime, collided: false, lost: hilang, processed: true, hilangAck: false };
    n.eTx += this.ePkt; n.paket = p;
    if (!hilang) { if (this.gwSibuk(p.mulai, p.selesai)) p.hilangAck = true; this.cekTabrakan(p); this.diGateway.push(p); }
  }
  selesaiKirim(n) {
    const p = n.paket, i = this.diGateway.indexOf(p); if (i >= 0) this.diGateway.splice(i, 1);
    const st = p.lost ? (this.kampus ? "HILANG_DI_LINK" : "DI_BAWAH_SENSITIVITAS") : p.hilangAck ? "HILANG_SAAT_GW_KIRIM_ACK" : p.collided ? "TABRAKAN" : p.processed ? "OK" : "GATEWAY_PENUH";
    const kunci = n.id + "\n" + n.fcnt, ok = st === "OK", duplikat = ok && this.diterima.has(kunci);
    if (ok) this.diterima.add(kunci);
    this.log.push({ t_ms: bulat(p.mulai, 3), node: n.id, jarak_m: n.jarak, pkt: n.fcnt, percobaan: n.coba, freq_mhz: p.freq, rssi: bulat(p.rssi, 2), snr: bulat(p.snr, 2),
      pathLoss_abs: bulat(this.ptx + this.gain - p.rssi, 2), Etot_node: bulat(n.eTx, 3), status: st, duplikat: +duplikat });
    return ok;
  }
  /* Catat pesan yang selesai, lalu kembalikan jeda sampai pesan berikutnya */
  tutupPesan(n, ack) {
    this.pesan.push({ node: n.id, pkt: n.fcnt, t_ms: bulat(n.t0, 3), percobaan: n.coba, diterima_lns: +this.diterima.has(n.id + "\n" + n.fcnt), ack: +ack, latensi_ms: ack ? bulat(this.now - n.t0, 1) : "" });
    n.fase = "pesan";
    return this.eksponensial ? this.rng.expovariate(1 / n.interval) : Math.max(0, n.interval + (this.jitter > 0 ? this.rng.gauss(0, this.jitter) : 0));
  }
  /* Satu langkah proses node. Mengembalikan jeda sampai langkah berikutnya. */
  langkah(n) {
    if (n.fase === "pesan") { n.fcnt = n.pkt++; n.t0 = this.now; n.coba = 0; n.fase = "kirim"; }
    if (n.fase === "kirim") { n.coba++; this.mulaiKirim(n); n.fase = "udara"; return this.airtime; }
    if (n.fase === "udara") {
      const ok = this.selesaiKirim(n);
      if (!this.confirmed && this.mentah) return this.tutupPesan(n, false);
      if (this.confirmed && ok && this.jadwalkanAck(this.now + this.rx1)) { n.fase = "ack"; return this.rx1 + this.airtimeAck; }
      n.eRx += this.eRxKosong; n.fase = "tunggu"; return this.jedaRx;
    }
    if (n.fase === "ack") { n.eRx += this.v * this.iRx * this.airtimeAck * 1e-3; return this.tutupPesan(n, true); }
    if (!this.confirmed || n.coba >= this.maksCoba) return this.tutupPesan(n, false);
    n.fase = "kirim"; return this.rng.uniform(...this.backoff);
  }
  jalankan(durasi) {
    let no = 0;
    for (const n of this.nodes) { n.fase = "pesan"; n.t = this.rng.uniform(0, n.interval); n.no = no++; }
    for (;;) {
      let a = this.nodes[0];
      for (const n of this.nodes) if (n.t < a.t || (n.t === a.t && n.no < a.no)) a = n;
      if (!(a.t < durasi)) break;
      this.now = a.t; a.t = this.now + this.langkah(a); a.no = no++;
    }
    this.log.sort((x, y) => x.t_ms - y.t_ms);
  }
}

/* ---------- statistik ---------- */
const STATUS = { tabrakan: "TABRAKAN", di_bawah_sensitivitas: "DI_BAWAH_SENSITIVITAS", hilang_di_link: "HILANG_DI_LINK", gateway_penuh: "GATEWAY_PENUH", hilang_saat_ack: "HILANG_SAAT_GW_KIRIM_ACK" };
const iso = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " "), epoch = s => Date.parse(s.replace(" ", "T") + "Z");
function barisSheet(sim, c) {
  const ref = Object.fromEntries(c.nodes.map(n => [n.id, n.rssi_ref == null || n.rssi_ref === "" ? c.rssi_ref_default : n.rssi_ref])), st = new Map(), out = [];
  const epkt = bulat(sim.ePkt, 3), udara = bulat(sim.airtime, 2), t0 = epoch(c.simulasi.waktu_mulai);
  for (const r of sim.log) {
    if (r.status !== "OK" || r.duplikat) continue;
    let s = st.get(r.node);
    if (!s) st.set(r.node, s = { harap: r.pkt + 1, rx: 1, drop: 0, etot: epkt });
    else if (r.pkt >= s.harap) { s.drop += r.pkt - s.harap; s.harap = r.pkt + 1; s.rx++; s.etot += epkt; }
    else continue;
    out.push({ Timestamp: iso(t0 + Math.floor(r.t_ms / 1000) * 1000), node: r.node, pkt: r.pkt, sf: sim.sf, bw: sim.bw, cr: sim.cr, rssi: r.rssi, snr: r.snr, pathLoss: bulat(Math.max(ref[r.node] - r.rssi, 0), 2),
      dropRate: bulat(s.drop / (s.rx + s.drop) * 100, 2), rxCount: s.rx, dropCount: s.drop, airtime: udara, Epkt: epkt, Etot: bulat(s.etot, 3), jarak_m: r.jarak_m, pathLoss_abs: r.pathLoss_abs });
  }
  return out;
}
function ringkas(sim, run) {
  return sim.nodes.map(n => {
    const tx = sim.log.filter(r => r.node === n.id), ps = sim.pesan.filter(m => m.node === n.id), ok = tx.filter(r => r.status === "OK"), np = ps.length;
    const unik = ps.reduce((a, m) => a + m.diterima_lns, 0), lat = ps.map(m => m.latensi_ms).filter(x => x !== ""), e = n.eTx + n.eRx, r2 = k => ok.length ? bulat(rata(ok.map(r => r[k])), 2) : "";
    return { run, sf: sim.sf, mode: sim.confirmed ? "confirmed" : "unconfirmed", n_node_aktif: sim.nodes.length, node: n.id, jarak_m: n.jarak, pesan: np, transmisi: tx.length, diterima: unik,
      ...Object.fromEntries(Object.entries(STATUS).map(([k, s]) => [k, tx.filter(r => r.status === s).length])),
      pdr_persen: np ? bulat(unik / np * 100, 3) : 0, dropRate_persen: np ? bulat((np - unik) / np * 100, 3) : 0,
      rasio_ack_persen: np && sim.confirmed ? bulat(ps.reduce((a, m) => a + m.ack, 0) / np * 100, 3) : "",
      retransmisi_per_pesan: np ? bulat(tx.filter(r => r.percobaan > 1).length / np, 4) : 0, latensi_ms_mean: lat.length ? bulat(rata(lat), 1) : "",
      rssi_mean: r2("rssi"), rssi_std: ok.length ? bulat(pstdev(ok.map(r => r.rssi)), 2) : "", snr_mean: r2("snr"), pathLoss_abs_mean: r2("pathLoss_abs"),
      airtime_ms: bulat(sim.airtime, 2), Epkt_mJ: bulat(sim.ePkt, 3), Etot_node_mJ: bulat(e, 3), E_per_paket_berhasil_mJ: unik ? bulat(e / unik, 3) : "" };
  });
}
const AGG = ["pesan", "transmisi", "diterima", "tabrakan", "di_bawah_sensitivitas", "hilang_di_link", "gateway_penuh", "hilang_saat_ack", "pdr_persen", "dropRate_persen", "rasio_ack_persen", "retransmisi_per_pesan", "latensi_ms_mean", "rssi_mean", "snr_mean", "pathLoss_abs_mean", "Etot_node_mJ", "E_per_paket_berhasil_mJ"];
function kelompok(rows, kunci) { const g = new Map(); for (const r of rows) { const k = JSON.stringify(kunci(r)); g.has(k) ? g.get(k).push(r) : g.set(k, [r]); } return g; }
function agregasi(ring, kunci = ["mode", "n_node_aktif", "sf", "node"]) {
  return [...kelompok(ring, r => kunci.map(k => r[k])).values()].map(rs => {
    const o = Object.fromEntries(kunci.map(k => [k, rs[0][k]])); o.jarak_m = rs[0].jarak_m; o.jumlah_run = rs.length;
    for (const k of AGG) { const v = rs.map(r => r[k]).filter(x => x !== ""); o[k + "_mean"] = v.length ? bulat(rata(v), 3) : ""; o[k + "_std"] = v.length ? bulat(pstdev(v), 3) : ""; }
    o.airtime_ms = rs[0].airtime_ms; o.Epkt_mJ = rs[0].Epkt_mJ; return o;
  });
}
function durasiMs(c) {
  if (c.simulasi.jam_selesai == null) return c.simulasi.durasi_s * 1000;
  const a = epoch(c.simulasi.waktu_mulai), [h, m] = c.simulasi.jam_selesai.split(":").map(Number);
  let b = Math.floor(a / 864e5) * 864e5 + (h * 60 + m) * 6e4; if (b <= a) b += 864e5;
  return b - a;
}

/* ---------- CSV, sama dengan keluaran csv.writer di Python ---------- */
const BILANGAN_BULAT = new Set(["run", "sf", "bw", "cr", "pkt", "percobaan", "duplikat", "diterima_lns", "ack", "rxCount", "dropCount", "n_node_aktif", "jumlah_run", "pesan", "transmisi", "diterima", ...Object.keys(STATUS)]);
const sel = (k, v) => typeof v === "number" ? (Object.is(v, -0) ? "-0.0" : Number.isInteger(v) && !BILANGAN_BULAT.has(k) ? v + ".0" : String(v)) : /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
function csv(rows, kepala = true) {
  if (!rows.length) return "";
  const k = Object.keys(rows[0]);
  return (kepala ? k.join(",") + "\r\n" : "") + rows.map(r => k.map(x => sel(x, r[x])).join(",") + "\r\n").join("");
}

/* Satu SF, satu run. jenis: "ringkas" (jumlah node), "grafik" (tampilan), "csv" (ekspor) */
function satuRun(c, sf, run, jenis) {
  const sim = new Simulasi(c, sf, c.simulasi.seed_awal + run * 1000 + sf), durasi = durasiMs(c);
  sim.jalankan(durasi);
  if (jenis === "ringkas") return { per_run: ringkas(sim, run) };
  const sheet = barisSheet(sim, c);
  if (jenis === "csv") {
    const tetap = { sf, bw: sim.bw, cr: sim.cr }, udara = bulat(sim.airtime, 2), epkt = bulat(sim.ePkt, 3);
    return {
      transmisi_sim: sim.log.map(r => ({ t_ms: r.t_ms, node: r.node, jarak_m: r.jarak_m, pkt: r.pkt, percobaan: r.percobaan, ...tetap, freq_mhz: r.freq_mhz, rssi: r.rssi, snr: r.snr, pathLoss_abs: r.pathLoss_abs, airtime: udara, Epkt: epkt, Etot_node: r.Etot_node, status: r.status, duplikat: r.duplikat, run })),
      pesan_sim: sim.pesan.map(m => ({ ...m, run, sf })), sheet_sim: sheet.map(r => ({ ...r, run })),
    };
  }
  const h = { per_run: ringkas(sim, run), snr: {}, sheet: {}, info: { sf, airtime_ms: sim.airtime, airtime_ack_ms: sim.airtimeAck, Epkt_mJ: sim.ePkt, sensitivitas_dBm: sim.sensi, noise_floor_dBm: sim.noise, pl_d0_dB: sim.plMean(sim.d0), kanal_mhz: sim.kanal } };
  const lebar = Math.max(durasi / 96, 1), titik = f => Object.keys(f).map(Number).sort((a, b) => a - b).map(i => [bulat((i + 0.5) * lebar / 1000, 1), f[i]]);
  if (run === 0) { h.energi = {}; h.rssi = {}; }
  for (const n of sim.nodes) {
    const tx = sim.log.filter(r => r.node === n.id), g = sheet.filter(r => r.node === n.id);
    h.snr[n.id] = Float64Array.from(tx.filter(r => r.status === "OK"), r => r.snr);
    if (g.length) h.sheet[n.id] = Object.fromEntries(["rssi", "snr", "pathLoss"].map(k => { const v = g.map(r => r[k]); return [k, [v.length, rata(v), ss(v)]]; }));
    if (run) continue;
    const e = {}, q = {};
    for (const r of tx) { const i = Math.floor(r.t_ms / lebar); e[i] = r.Etot_node / 1000; if (r.status === "OK") (q[i] ||= []).push(r.rssi); }
    h.energi[n.id] = titik(e).map(([a, v]) => [a, bulat(v, 3)]); h.rssi[n.id] = titik(q).map(([a, v]) => [a, bulat(rata(v), 3)]);
  }
  return h;
}

/* Daftar tugas seperti engine.jalankan dan engine.sweep */
function tugas(c, sweep) {
  const { sf_list, jumlah_run } = c.simulasi, out = [];
  const isi = (cfg, bobot_, jenis) => { for (const sf of sf_list) for (let run = 0; run < jumlah_run; run++) out.push({ cfg, sf, run, jenis, bobot: bobot_ }); };
  if (!sweep) isi(c, 1, "grafik");
  else for (const mode of ["unconfirmed", "confirmed"]) for (let n = 1; n <= c.nodes.length; n++) {
    const d = structuredClone(c); d.lorawan.mode = mode; d.nodes.forEach((x, j) => { x.aktif = j < n; }); isi(d, n, "ringkas");
  }
  return out;
}
function kuantil(v) {
  v.sort();
  return [0.05, 0.25, 0.5, 0.75, 0.95].map(p => { const i = p * (v.length - 1), a = Math.floor(i); return bulat(v[a] + (v[Math.min(a + 1, v.length - 1)] - v[a]) * (i - a), 2); });
}
/* Gabungkan hasil semua tugas (urutannya sama dengan tugas()) menjadi data untuk tampilan */
function gabung(c, hs, sweep) {
  const per_run = hs.flatMap(h => h.per_run);
  if (sweep) return { ringkasan: agregasi(per_run, ["mode", "n_node_aktif", "sf"]), per_run };
  const nR = c.simulasi.jumlah_run, sfs = c.simulasi.sf_list, nodes = c.nodes.filter(n => n.aktif), H = (i, r) => hs[i * nR + r], semua = Array.from({ length: nR }, (_, r) => r);
  const info = sfs.map((_, i) => H(i, nR - 1).info), seri = k => sfs.flatMap((sf, i) => nodes.map(n => ({ sf, node: n.id, titik: H(i, 0)[k][n.id] })));
  const grafik = { rssi_waktu: seri("rssi"), energi_waktu: seri("energi"), snr: [] }, sheet = [];
  sfs.forEach((sf, i) => nodes.forEach(n => {
    const bagian = semua.map(r => H(i, r).snr[n.id]), v = new Float64Array(bagian.reduce((a, b) => a + b.length, 0)); let o = 0;
    for (const b of bagian) { v.set(b, o); o += b.length; }
    if (v.length) grafik.snr.push({ sf, node: n.id, q: kuantil(v) });
    const s = semua.map(r => H(i, r).sheet[n.id]).filter(Boolean);
    if (s.length) sheet.push({ sf, node: n.id, bagian: s });
  }));
  if (c.model === "teori") {
    const p = c.propagasi, r = c.radio, gain = r.gain_antena_tx_dbi + r.gain_antena_rx_dbi - r.rugi_kabel_db, jd = nodes.map(n => n.jarak_m), a = Math.min(p.d0_m, ...jd), b = Math.max(...jd) * 2.5, sim = new Simulasi({ ...c, nodes: [] }, 7, 0);
    grafik.rssi_jarak = { sigma: p.sigma_shadowing_db, kurva: Array.from({ length: 121 }, (_, i) => a + (b - a) * i / 120).map(x => [bulat(x, 2), bulat(r.tx_power_dbm + gain - sim.plMean(x), 2)]) };
  } else {
    const [lo, hi] = RENTANG, d = Array.from({ length: 61 }, (_, i) => lo * (hi / lo) ** (i / 60));
    grafik.pdr_jarak = sfs.map(sf => ({ sf, kurva: d.map(x => [bulat(x, 1), bulat(100 * pdrHarapan(x, sf), 1)]), ukur: linksSf(sf).map(r => [r.jarak_m, bulat(100 * r.pdr, 1)]) }));
  }
  return { ringkasan: agregasi(per_run), per_run, info, grafik, sheet };
}

/* ---------- skenario (scenario.py) ---------- */
class Salah extends Error { constructor(kode, param = {}) { super(kode); this.kode = kode; this.param = param; } }
const MAKS_NODE = 8, MAKS_TRANSMISI = 2000000;
const objek = v => v !== null && typeof v === "object" && !Array.isArray(v);
const bawaan = () => structuredClone(DATA.bawaan);
function lengkapi(c) {
  if (!objek(c) || !Array.isArray(c.nodes) || !objek(c.radio)) throw new Salah("bukan_skenario");
  const out = bawaan();
  for (const [k, v] of Object.entries(c)) {
    if (k.startsWith("_")) continue;
    if (!objek(out[k])) { out[k] = v; continue; }
    if (!objek(v)) throw new Salah("bukan_skenario");
    for (const a in v) if (!a.startsWith("_")) out[k][a] = v[a];
  }
  if (objek(c.propagasi) && "gamma" in c.propagasi && !("model" in c.propagasi)) out.propagasi.model = "log_distance";
  if (String(out.radio.rencana_kanal).startsWith("Drive test")) out.radio.rencana_kanal = "Drive test (915 MHz)";
  return out;
}
const bawaanKampus = () => lengkapi(structuredClone(DATA.kampus));
function keAngka(x) { const s = String(x).trim().replaceAll(",", "."); return typeof x !== "boolean" && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? +s : NaN; }
function cekAngka(d, k, field, lo, hi, utuh = false) {
  const v = keAngka(d[k]);
  if (!Number.isFinite(v) || (utuh && !Number.isInteger(v))) throw new Salah("bukan_angka", { field });
  if (!(lo <= v && v <= hi)) throw new Salah("di_luar_batas", { field, lo, hi });
  d[k] = v;
}
function periksa(cfg) {
  const c = lengkapi(structuredClone(cfg)), { simulasi: s, radio: r, gateway: g, propagasi: p, lorawan: k, trafik: t } = c, tolak = () => { throw new Salah("bukan_skenario"); };
  if (!["teori", "kampus"].includes(c.model)) tolak();
  cekAngka(s, "jumlah_run", "runs", 1, 200, true); cekAngka(s, "seed_awal", "seed", 0, 1e9, true);
  if (!Array.isArray(s.sf_list)) tolak();
  s.sf_list = [...new Set(s.sf_list.map(x => Math.trunc(keAngka(x))))].sort((a, b) => a - b);
  if (s.sf_list.some(Number.isNaN)) tolak();
  if (!s.sf_list.length || s.sf_list.some(x => x < 7 || x > 12)) throw new Salah("pilih_sf");
  const w = String(s.waktu_mulai);
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(w) || !Number.isFinite(epoch(w)) || iso(epoch(w)) !== w || !(s.jam_selesai == null || /^([01]?\d|2[0-3]):[0-5]?\d$/.test(s.jam_selesai)) || !(durasiMs(c) > 0)) throw new Salah("format_waktu");
  if (!["unconfirmed", "confirmed"].includes(k.mode) || !["periodik", "eksponensial"].includes(t.model)) tolak();
  cekAngka(k, "maks_percobaan_confirmed", "maxTries", 1, 15, true);
  if (KANAL[r.rencana_kanal]) r.kanal_mhz = [...KANAL[r.rencana_kanal]];
  if (c.model === "kampus") r.tx_power_dbm = DATA.links.setelan.tx_dbm;
  cekAngka(r, "tx_power_dbm", "txPower", 0, 22); cekAngka(r, "payload_app_byte", "payload", 0, 242, true);
  const e = c.energi;
  if (!["firmware", "lorasim", "manual"].includes(e.tabel_arus)) tolak();
  cekAngka(e, "v_supply", "vSupply", 0.5, 50); cekAngka(e, "i_tx_ma", "iTx", 0.1, 5000); cekAngka(e, "i_rx_ma", "iRx", 0, 5000);
  cekAngka(r, "lorawan_overhead_byte", "overhead", 0, 64, true);
  for (const a of ["gain_antena_tx_dbi", "gain_antena_rx_dbi", "rugi_kabel_db"]) cekAngka(r, a, "gain", -30, 30);
  if (!MODEL_PL.includes(p.model)) tolak();
  cekAngka(p, "koreksi_db", "koreksi", -100, 150); cekAngka(p, "h_tx_m", "hTx", 0.1, 200); cekAngka(p, "h_rx_m", "hRx", 0.1, 200);
  cekAngka(p, "gamma", "gamma", 0.5, 8); cekAngka(p, "sigma_shadowing_db", "sigma", 0, 30);
  if (p.pl_d0_db == null || p.pl_d0_db === "") p.pl_d0_db = null; else cekAngka(p, "pl_d0_db", "pl0", 0, 200);
  if (!["lorasim", "sx1276"].includes(g.tabel_sensitivitas)) tolak();
  cekAngka(g, "ambang_capture_db", "capture", 0, 30); cekAngka(g, "snr_maks_db", "snrMax", -20, 40); cekAngka(c, "rssi_ref_default", "rssiRef", -150, 30);
  if (c.nodes.length < 1 || c.nodes.length > MAKS_NODE) throw new Salah("jumlah_node", { hi: MAKS_NODE });
  const [lo, hi] = RENTANG, dipakai = new Set();
  c.nodes.forEach((n, i) => {
    if (!objek(n)) tolak();
    n.id = String(n.id || "").trim().slice(0, 24);
    if (!n.id || dipakai.has(n.id)) throw new Salah("nama_node", { node: i + 1 });
    dipakai.add(n.id); n.aktif = !!(n.aktif ?? true); n.sudut_deg ??= 45 + 90 * i;
    cekAngka(n, "sudut_deg", "angle", -36000, 36000); cekAngka(n, "jarak_m", "distance", 0.1, 50000); cekAngka(n, "interval_s", "interval", 1, 86400);
    n.rssi_ref ??= null;
    if (c.model === "kampus" && n.aktif && !(lo <= n.jarak_m && n.jarak_m <= hi)) throw new Salah("jarak_kampus", { node: n.id, lo, hi });
  });
  if (!c.nodes.some(n => n.aktif)) throw new Salah("aktifkan_node");
  return c;
}
function periksaBeban(c, sweep) {
  const [lo, hi] = RENTANG;
  if (sweep && c.model === "kampus") for (const n of c.nodes) if (!(lo <= n.jarak_m && n.jarak_m <= hi)) throw new Salah("jarak_kampus", { node: n.id, lo, hi });
  let n = c.nodes.filter(x => sweep || x.aktif).reduce((a, x) => a + durasiMs(c) / 1000 / x.interval_s, 0) * c.simulasi.jumlah_run * c.simulasi.sf_list.length;
  if (sweep) n *= c.nodes.length + 1;
  if (n > MAKS_TRANSMISI) throw new Salah("terlalu_besar", { n: Math.round(n), hi: MAKS_TRANSMISI });
  return n;
}

/* ---------- rekomendasi SF (rekomendasi.py) ---------- */
function rekomendasi(cfg, target) {
  const o = { target }; cekAngka(o, "target", "target", 1, 100);
  const c = periksa(cfg), T = o.target / 100, kampus = c.model === "kampus", SF = [7, 8, 9, 10, 11, 12], sim = Object.fromEntries(SF.map(sf => [sf, new Simulasi({ ...c, nodes: [] }, sf, 0)]));
  const pdr = (d, sf) => {
    if (kampus) return pdrHarapan(d, sf);
    const s = sim[sf], sisa = s.ptx + s.gain - s.plMean(d) - s.sensi;
    return peluangSampai(sisa, s.sigma);
  };
  const pilih = d => {
    const calon = SF.map(sf => [sf, pdr(d, sf)]), cukup = calon.filter(([, p]) => p >= T && p > 0).map(([sf, p]) => [sim[sf].ePesan / p, sf, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (cukup.length) { const [e, sf, p] = cukup[0]; return { sf, pdr: bulat(100 * p, 1), e: bulat(e, 2), cukup: true }; }
    const [sf, p] = calon.reduce((a, b) => b[1] > a[1] ? b : a);
    return { sf, pdr: bulat(100 * p, 1), e: p > 1e-6 ? bulat(sim[sf].ePesan / p, 2) : null, cukup: false };
  };
  const [lo, hi] = kampus ? RENTANG : [1, 50000];
  const node = c.nodes.map(x => ({ id: x.id, jarak_m: x.jarak_m, ...(!kampus || (lo <= x.jarak_m && x.jarak_m <= hi) ? pilih(x.jarak_m) : { sf: null }) }));
  let titik = Array.from({ length: 241 }, (_, i) => lo * (hi / lo) ** (i / 240)), hasil = titik.map(pilih);
  if (!kampus) {        // potong skala sedikit setelah jangkauan terjauh
    const akhir = Math.max(0, hasil.findLastIndex(h => h.cukup)), jauh = Math.max(...c.nodes.map(x => x.jarak_m)), k = titik.findIndex(d => d >= jauh), n = Math.min(241, Math.max(akhir + 12, (k < 0 ? 240 : k) + 2));
    titik = titik.slice(0, n); hasil = hasil.slice(0, n);
  }
  const pita = [];
  titik.forEach((d, i) => { const sf = hasil[i].cukup ? hasil[i].sf : null, z = pita.at(-1); if (z) z.b = d; if (!z || z.sf !== sf) pita.push({ sf, a: d, b: d }); });
  return { node, pita, target: o.target };
}

/* ---------- data lapangan (compare.py) ---------- */
function bacaCsv(isi) {
  isi = isi.replace(/^\uFEFF/, "");
  const kepala = isi.split(/\r?\n/, 1)[0], n = c => kepala.split(c).length - 1, pisah = n(";") > n(",") ? ";" : ",", tabel = [];
  let baris = [], s = "", kutip = false;
  const tutup = () => { baris.push(s); if (baris.length > 1 || s) tabel.push(baris); baris = []; s = ""; };
  for (let i = 0; i < isi.length; i++) {
    const c = isi[i];
    if (kutip) { if (c !== '"') s += c; else if (isi[i + 1] === '"') { s += c; i++; } else kutip = false; }
    else if (c === '"' && !s) kutip = true;
    else if (c === pisah) { baris.push(s); s = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && isi[i + 1] === "\n") i++; tutup(); }
    else s += c;
  }
  if (s || baris.length) tutup();
  const kolom = tabel.shift() || [], hilang = ["node", "pkt", "sf", "rssi", "snr"].filter(k => !kolom.includes(k)), rows = [];
  if (hilang.length) throw new Salah("kolom_csv", { kolom: hilang.join(", ") });
  let lewat = 0;
  for (const r of tabel) {
    const a = k => r[kolom.lastIndexOf(k)] ?? "", b = { node: a("node").trim() };
    for (const k of ["pkt", "sf", "rssi", "snr", "pathLoss", "airtime"]) { const v = keAngka(a(k)); b[k] = Number.isFinite(v) ? v : null; }
    const w = a("Timestamp").trim().replaceAll("T", " ").slice(0, 19), q = /^\d{4}-\d\d?-\d\d? \d\d?:\d\d?:\d\d?$/.test(w) && w.split(/[- :]/).map(Number);
    b.t = q ? Date.UTC(q[0], q[1] - 1, ...q.slice(2)) : null;
    if (!b.node || [b.pkt, b.sf, b.rssi, b.snr].includes(null)) lewat++; else rows.push(b);
  }
  if (!rows.length) throw new Salah("csv_kosong");
  if (rows.every(r => r.t !== null)) rows.sort((x, y) => x.t - y.t);
  return [rows, lewat];
}
const ada = v => v.filter(x => x != null), mean = v => (v = ada(v)).length ? rata(v) : null, sd = v => (v = ada(v)).length > 1 ? Math.sqrt(Math.max(0, ss(v)) / (v.length - 1)) : 0;
const SINYAL = [["rssi", "rssi"], ["snr", "snr"], ["pathloss", "pathLoss"]];
function statistikFisik(rows) {       // nomor paket yang turun menandai node restart (sesi baru)
  return [...kelompok(rows, r => [r.node, Math.trunc(r.sf)])].map(([k, v]) => {
    const [node, sf] = JSON.parse(k), sesi = []; let lalu = null, terima = 0, hilang = 0;
    for (const r of v) { if (lalu === null || r.pkt < lalu) sesi.push(new Set()); sesi.at(-1).add(Math.trunc(r.pkt)); lalu = r.pkt; }
    for (const q of sesi) { let a = Infinity, b = -Infinity; for (const x of q) { a = Math.min(a, x); b = Math.max(b, x); } terima += q.size; hilang += b - a + 1 - q.size; }
    const o = { n: terima, drop: 100 * hilang / (terima + hilang), airtime: mean(v.map(r => r.airtime)) };
    for (const [n, m] of SINYAL) { const a = v.map(r => r[m]); o[n] = mean(a); o[n + "_sd"] = sd(a); }
    return { node, sf, s: o };
  });
}
function statistikSim(H) {
  return H.sheet.map(({ sf, node, bagian }) => {
    const dr = H.per_run.filter(r => r.node === node && r.sf === sf).map(r => r.dropRate_persen), o = { drop: mean(dr), drop_sd: sd(dr), airtime: H.per_run.find(r => r.sf === sf).airtime_ms };
    for (const [n, m] of SINYAL) {
      const q = bagian.map(b => b[m]), N = q.reduce((a, x) => a + x[0], 0), rt = fsum(q.map(x => x[0] * x[1])) / N;
      o.n = N; o[n] = rt; o[n + "_sd"] = N > 1 ? Math.sqrt(fsum(q.map(x => x[2] + x[0] * (x[1] - rt) ** 2)) / (N - 1)) : 0;
    }
    return { node, sf, s: o };
  });
}
function banding(H, rows) {
  const fis = statistikFisik(rows), teks = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const baris = statistikSim(H).map(a => [a, fis.find(b => b.node === a.node && b.sf === a.sf)]).filter(x => x[1]).map(([a, b]) => ({ node: a.node, sf: a.sf, sim: a.s, fisik: b.s })).sort((a, b) => a.sf - b.sf || teks(a.node, b.node));
  if (!baris.length) throw new Salah("tanpa_pasangan", { node: [...new Set(fis.map(k => k.node))].sort(teks).join(", "), sf: [...new Set(fis.map(k => k.sf))].sort((a, b) => a - b).join(", ") });
  const galat = [];
  for (const sf of new Set(baris.map(b => b.sf))) for (const m of ["drop", "rssi", "snr", "pathloss", "airtime"]) {
    const d = baris.filter(b => b.sf === sf && b.sim[m] != null && b.fisik[m] != null).map(b => b.sim[m] - b.fisik[m]);
    if (d.length) galat.push({ sf, metrik: m, mae: rata(d.map(Math.abs)), rmse: Math.sqrt(rata(d.map(x => x * x))), bias: rata(d) });
  }
  return { baris, galat };
}
function cocokkan(model, titik, f, p) {
  let par;
  if (model === "log_distance") {
    const x = titik.map(t => 10 * Math.log10(t[0] / p.d0_m)), mx = rata(x), my = rata(titik.map(t => t[1]));
    const m = fsum(titik.map((t, i) => (x[i] - mx) * (t[1] - my))) / fsum(x.map(a => (a - mx) ** 2));
    if (!(0.5 <= m && m <= 8)) return null;
    par = { pl_d0_db: my - m * mx, gamma: m };
  } else par = { koreksi_db: rata(titik.map(t => t[1] - rumusDb(model, t[0], f, p.h_tx_m, p.h_rx_m))) };
  return { ...par, sigma_shadowing_db: Math.sqrt(rata(titik.map(t => (t[1] - tebak(model, par, t[0], f, p)) ** 2 + t[2] ** 2))) };
}
const tebak = (model, par, d, f, p) => model === "log_distance" ? par.pl_d0_db + 10 * par.gamma * Math.log10(d / p.d0_m) : rumusDb(model, d, f, p.h_tx_m, p.h_rx_m) + par.koreksi_db;
function kalibrasi(rows, c) {        // tiap jarak ditebak dari jarak lain kalau ada tiga jarak atau lebih
  const r = c.radio, p = c.propagasi, daya = r.tx_power_dbm + r.gain_antena_tx_dbi + r.gain_antena_rx_dbi - r.rugi_kabel_db, jarak = new Map(c.nodes.map(n => [n.id, n.jarak_m]));
  const kanal = KANAL[r.rencana_kanal] || r.kanal_mhz.map(Number), f = jumlah(kanal) / kanal.length, tabel = SENSI[c.gateway.tabel_sensitivitas === "sx1276" ? "sx1276" : "lorasim"], bw = BW[Math.trunc(r.bw_khz)];
  const titik = statistikFisik(rows).filter(x => jarak.has(x.node) && tabel[x.sf]).map(({ node, sf, s }) => [jarak.get(node), daya - s.rssi, s.rssi_sd, 1 - s.drop / 100, tabel[sf][bw]]);
  const semua = [...new Set(titik.map(t => t[0]))].sort((a, b) => a - b), uji = semua.length >= 3, daftar = [];
  if (semua.length < 2) throw new Salah("kalibrasi_jarak");
  for (const m of MODEL_PL) {
    const par = cocokkan(m, titik, f, p), galat = [], sisa = [];
    if (!par) continue;
    let sah = true;
    for (const d of uji ? semua : [null]) {
      const q = cocokkan(m, titik.filter(t => t[0] !== d), f, p);
      if (!q) { sah = false; break; }
      for (const t of titik) if (d === null || t[0] === d) {
        const pl = tebak(m, q, t[0], f, p);
        sisa.push((t[1] - pl) ** 2); galat.push(Math.abs(peluangSampai(daya - pl - t[4], q.sigma_shadowing_db) - t[3]));
      }
    }
    if (!sah) continue;
    for (const k in par) par[k] = bulat(par[k], k === "gamma" ? 3 : 2);
    daftar.push({ model: m, ...par, mae_pdr: bulat(100 * rata(galat), 2), rmse_pl: bulat(Math.sqrt(rata(sisa)), 2) });
  }
  daftar.sort((a, b) => bulat(a.mae_pdr, 0) - bulat(b.mae_pdr, 0) || a.rmse_pl - b.rmse_pl);
  return { daftar, titik: titik.length, jarak: semua.length, uji };
}

return { Salah, KANAL, MAKS_NODE, RENTANG, LINKS, bawaan, bawaanKampus, periksa, periksaBeban, tugas, satuRun, gabung, rekomendasi, bacaCsv, banding, kalibrasi, csv };
})();
