/* Gambar garis untuk halaman utama, digambar sendiri. Warnanya diatur kelas di web.css: t tinta, b biru, p putih, m biru muda, g garis. */
const svg = (kelas, w, h, isi, lain = "") => `<svg class="gbr ${kelas}" viewBox="0 0 ${w} ${h}" aria-hidden="true"${lain}>${isi}</svg>`;
const kotak = (k, x, y, w, h, r = 0) => `<rect class="${k}" x="${x}" y="${y}" width="${w}" height="${h}"${r ? ` rx="${r}"` : ""}/>`;

/* Chirp LoRa: frekuensinya naik terus sepanjang satu simbol */
const chirp = (() => {
  const a = []; for (let i = 0; i <= 900; i++) { const t = i / 900, sela = Math.min(1, t / .06, (1 - t) / .03); a.push(`${(t * 1000).toFixed(1)} ${(50 - 40 * sela * Math.sin(2 * Math.PI * (2.5 * t + 11 * t * t))).toFixed(1)}`); }
  return "M" + a.join("L");
})();
const node = svg("node", 130, 170, `<path class="g" d="M8 162H122M65 162V108"/><path class="g tebal" d="M92 44V12"/><circle class="t" cx="92" cy="10" r="5"/>
  ${kotak("p g", 18, 44, 94, 66, 8)}${kotak("m", 28, 54, 44, 46, 3)}${kotak("t", 38, 64, 24, 24, 2)}<path class="g" d="M44 64V57M50 64V57M56 64V57M44 95V88M50 95V88M56 95V88"/>
  <circle class="b" cx="92" cy="62" r="5"/><path class="g" d="M82 80H102M82 90H96"/>`);
const menara = svg("menara", 130, 170, `<path class="g" d="M8 162H122M38 162L58 66M92 162L72 66M42 142L84 122M88 142L46 122M49 108L79 94M81 108L51 94"/>
  <path class="g tebal" d="M65 44V20"/><circle class="b" cx="65" cy="18" r="6"/>${kotak("p g", 45, 42, 40, 26, 5)}${kotak("b", 53, 51, 8, 8, 1)}<path class="g" d="M68 55H77"/>
  <g class="busur"><path d="M50 30A18 18 0 0 1 50 6M80 30A18 18 0 0 0 80 6"/><path d="M39 38A32 32 0 0 1 39 -2M91 38A32 32 0 0 0 91 -2"/></g>`);
export const sinyal = `<div class="sinyal" id="sinyal">${node}<div class="gelombang"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="${chirp}"/></svg><svg class="isi" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="${chirp}"/></svg></div>${menara}</div>`;

/* Tiga gambar kecil untuk daftar hasil: energi, berkas laporan, simulasi lawan pengukuran */
export const hasil = [
  svg("kecil", 120, 84, `${kotak("p g", 6, 18, 92, 50, 8)}${kotak("t", 98, 34, 8, 18, 2)}${kotak("b", 14, 26, 18, 34, 2)}${kotak("b", 36, 26, 18, 34, 2)}${kotak("m", 58, 26, 14, 34, 2)}<path class="g" d="M80 43H90"/>`),
  svg("kecil", 120, 84, `${kotak("m", 34, 4, 56, 70, 4)}<path class="p g" d="M14 12H56L70 26V80H14Z"/><path class="g" d="M56 12V26H70"/>${kotak("b", 24, 54, 8, 16)}${kotak("t", 36, 44, 8, 26)}${kotak("b", 48, 36, 8, 34)}<path class="g" d="M24 24H44M24 32H40"/>`),
  svg("kecil", 120, 84, `<path class="g" d="M10 6V76H112"/><path class="bg" d="M16 18C40 20 46 48 68 52S96 62 108 64"/><g class="t"><circle cx="24" cy="24" r="4.5"/><circle cx="42" cy="28" r="4.5"/><circle cx="56" cy="54" r="4.5"/><circle cx="78" cy="48" r="4.5"/><circle cx="98" cy="68" r="4.5"/></g>`),
];

/* Siluet kampus yang menyatu dengan bagian unduhan. Jendelanya menyala bergantian saat terlihat. */
export const kampusMalam = (() => {
  let no = 0; const jendela = (x, y, kol, brs, dx, dy, w = 9, h = 12) => { let s = ""; for (let i = 0; i < kol; i++) for (let k = 0; k < brs; k++) { const nyala = (i * 5 + k * 3 + kol) % 4 !== 0; s += `<rect class="${nyala ? "nyala" : "gelap"}"${nyala ? ` style="--n:${(no++ * 7) % 12}"` : ""} x="${x + i * dx}" y="${y + k * dy}" width="${w}" height="${h}"/>`; } return s; };
  const pohon = (x, r) => `<path class="t" d="M${x - 2} 240V${240 - r * 1.6}h4V240z"/><ellipse class="t" cx="${x}" cy="${240 - r * 2}" rx="${r}" ry="${r * 1.35}"/>`;
  const tiang = (x, y) => `<path class="g" d="M${x} 240V${y}M${x + 7} ${y}V${y - 18}"/>${kotak("b", x - 11, y - 4, 22, 15, 3)}`;
  const limas = (x, w, y) => `<path class="t" d="M${x - 14} ${y}L${x + w * .22} ${y - 26}H${x + w * .32}L${x + w * .42} ${y - 48}H${x + w * .58}L${x + w * .68} ${y - 26}H${x + w * .78}L${x + w + 14} ${y}Z"/>${kotak("t", x, y, w, 240 - y)}`;
  return svg("siluet tumbuh", 1440, 240, [
    kotak("t", 60, 128, 150, 112), kotak("t", 78, 116, 60, 14), jendela(76, 144, 6, 4, 21, 22), pohon(30, 20), pohon(236, 24), pohon(268, 16),
    limas(310, 190, 176), jendela(330, 192, 8, 1, 20, 20, 9, 22), pohon(536, 18), tiang(570, 186),
    kotak("t", 604, 84, 104, 156), kotak("t", 630, 70, 34, 16), jendela(618, 100, 4, 6, 21, 22),
    `<path class="g" d="M752 240L772 74M812 240L792 74M758 200L806 166M806 200L761 166M764 146L800 118M800 146L768 118M782 66V34"/><circle class="b" cx="782" cy="30" r="7"/>${kotak("t", 764, 60, 36, 20, 4)}<g class="busur"><path d="M764 44A22 22 0 0 1 764 14M800 44A22 22 0 0 0 800 14"/><path d="M750 54A38 38 0 0 1 750 4M814 54A38 38 0 0 0 814 4"/></g>`,
    pohon(850, 22), kotak("t", 884, 146, 210, 94), kotak("t", 874, 140, 230, 8), jendela(900, 160, 9, 3, 21.5, 24), tiang(1124, 194), pohon(1156, 20),
    limas(1200, 120, 188), jendela(1216, 200, 5, 1, 20, 20, 9, 20), pohon(1346, 24), kotak("t", 1376, 110, 64, 130), jendela(1388, 126, 2, 5, 22, 22), kotak("t", 0, 236, 1440, 4),
  ].join(""), ' preserveAspectRatio="xMidYMax slice"');
})();
