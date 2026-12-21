// Design „Figuren“: Tarot-Stil auf Altpapier. Jede Farbe hat ein Wappentier
// (Blau Fisch, Rot Salamander, Grün Hirsch, Gelb Löwe, Lila Eule), die Sonderkarten
// sind Szenen im Scherenschnitt vor farbigem Himmel. Eigene Motive.
import { glyph, corners, star, emblem, flake, SPECIAL_LABEL, SPECIAL_NAME } from './common.js';

export const id = 'figuren';
export const prefix = 'f-';
export const name = 'Figuren';

const INK = '#2a2118';
const PAPER = '#f3ead6';
const GOLD = '#e2b13c';
export const SUIT = { b: '#2b5a92', r: '#a93a2c', g: '#3a7046', y: '#b8841a', p: '#6b4596' };
const SKY = {
  b: ['#eef3f8', '#bfd2e6'], r: ['#fbeee0', '#f1b88f'], g: ['#eef3e2', '#bfd7a5'],
  y: ['#fcf3d8', '#efd08a'], p: ['#f1eaf7', '#c8b4df'],
};
const SP_SKY = {
  Z: ['#251d58', '#5a47a0'], N: ['#e3f3ee', '#8ec8be'], DRA: ['#ffd77f', '#d4492c'], FEE: ['#f8f0fd', '#cbb3ec'],
  WER: ['#1c2745', '#46587f'], JON: ['#fff4d8', '#f0c165'], BOM: ['#f8e0bb', '#c9673b'], WOL: ['#f0f4f8', '#93a9c2'],
  VAM: ['#f7d6da', '#8f2438'], HEX: ['#edf4d6', '#7ea65e'],
  EIS: ['#f2fbff', '#8fc7e3'], KOB: ['#f6f1d8', '#a3ba66'], SCH: ['#fff4d6', '#dc9e40'], ELS: ['#f3f5f7', '#9fb0c2'], SWR: ['#fff1e0', '#e0a070'], DIR: ['#f1ebf9', '#8a74b6'],
};
// Hauskarten: dasselbe Motiv wie in den anderen Designs, hier als Scherenschnitt vor dem Himmel.
const houseScene = (key, cut, acc, back = '') => back
  + `<g transform="translate(50 64) scale(.8) translate(-50 -64)">${emblem(key, { ink: INK, light: cut, ...acc })}</g>`;
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];

const ARCH = 'M24 108 V38 A26 26 0 0 1 76 38 V108 Z';
const ARCH_IN = 'M26.2 105.8 V38 A23.8 23.8 0 0 1 73.8 38 V105.8 Z';

const f = (x) => (Math.round(x * 100) / 100).toString();
const lin = (idv, [a, b]) => `<linearGradient id="${idv}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

// Kubische Kurve abtasten und daraus eine sich verjüngende Form (Schwanz, Bein, Geweih) bauen.
function bez(p0, p1, p2, p3, n = 14) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n; const u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}
function tube(pts, w0, w1, fill = INK) {
  const n = pts.length; const L = []; const R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0]; let dy = b[1] - a[1]; const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]);
    R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  const d = 'M' + L.map((p) => f(p[0]) + ' ' + f(p[1])).join(' L') + ' L' + R.reverse().map((p) => f(p[0]) + ' ' + f(p[1])).join(' L') + 'Z';
  return `<path d="${d}" fill="${fill}"/>`;
}
const P = (d, fill = INK, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const S = (d, stroke, w, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const C = (x, y, r, fill = INK, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
// kleine Zehen am Fuß (Fächer aus drei Strichen)
const toes = (x, y, dir) => S(`M${x} ${y} l${f(4 * dir)} -1.6 M${x} ${y} l${f(4.2 * dir)} 1 M${x} ${y} l${f(3 * dir)} 3.4`, INK, 1.3);

// ---------- Wappentiere (Feld 0…100 × 0…125, Boden ab y ≈ 100) ----------
function fish(cut, acc) {
  let s = S('M-6 92 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0', acc, 3) + S('M-14 103 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0', acc, 3)
    + P('M-10 112 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 V130 H-10 Z', INK);
  s += P('M36 30 C42 15 58 13 67 34 Z') + P('M46 64 C50 77 58 80 63 61 Z')
    + P('M6 50 C12 34 32 26 52 30 C64 32 74 38 81 45 L95 31 Q88 47 95 63 L81 53 C73 61 62 66 47 66 C28 66 12 62 6 50 Z');
  for (const [y, x0, x1] of [[40, 38, 68], [47, 35, 71], [54, 38, 68]]) {
    let d = '';
    for (let x = x0; x <= x1; x += 6) d += `M${x} ${y} q3 3.6 6 0 `;
    s += S(d, cut, 1.1);
  }
  s += S('M26 36 C31 44 31 54 25 60', cut, 1.8) + S('M7 50 L13 51', cut, 1.2) + S('M83 47 L92 36 M83 48.5 L91 47.5 M83 50 L92 59', cut, 0.9)
    + S('M42 28 L46 20 M48 29 L52 18.5 M55 30.5 L58.5 21', cut, 0.8) + P('M30 56 C34 64 41 66 44 60 C39 60 34 58.5 30 56 Z', cut)
    + C(16, 45.5, 3.3, cut) + C(15.4, 45.5, 1.6, INK) + C(16.2, 44.6, 0.6, cut)
    + C(8, 34, 1.9, acc) + C(5, 25, 1.4, acc) + C(9, 17, 1, acc);
  return s;
}

function salamander(cut, acc) {
  let s = '';
  for (const [x, y, r] of [[8, 100, 13], [30, 93, 17], [52, 97, 14], [74, 92, 17], [96, 99, 13]]) {
    s += glyph('r', x, y, r, `fill="${acc}"`) + glyph('r', x, y + r * 0.32, r * 0.55, `fill="${GOLD}"`);
  }
  s += P('M-10 108 H110 V130 H-10 Z');
  // Beine: nahes und fernes Paar
  s += S('M28 54 L22 64 L15 66', INK, 3.6) + toes(15, 66, -1) + S('M33 52 L39 62 L46 63', INK, 3.4) + toes(46, 63, 1)
    + S('M58 56 L52 66 L45 68', INK, 3.6) + toes(45, 68, -1) + S('M63 54 L71 63 L78 63', INK, 3.4) + toes(78, 63, 1);
  s += tube(bez([18, 51], [32, 45], [48, 57], [64, 52]), 13, 11)
    + tube(bez([62, 52], [78, 50], [90, 42], [88, 28]).concat(bez([88, 28], [87, 19], [78, 18], [79, 27]).slice(1)), 10, 1.6)
    + P('M2 52 C4 46 12 43 20 46 L24 56 C16 59 7 58 2 52 Z');
  s += C(32, 49.5, 1.9, cut) + C(42, 52.5, 2.1, cut) + C(52, 54, 1.9, cut) + C(70, 50, 1.5, cut) + C(80.5, 44, 1.2, cut)
    + C(11, 49, 2.1, cut) + C(10.6, 49, 1, INK) + S('M3 52.5 C7 54 11 54 15 53', cut, 0.9);
  return s;
}

function stag(cut, acc) {
  let s = '';
  // Gras
  let g = '';
  for (let x = -4; x <= 104; x += 7) g += `M${x} 102 l${(x % 3) - 1.5} -9 M${x + 2} 102 l3 -7 `;
  s += S(g, acc, 1.8) + P('M-10 100 H110 V130 H-10 Z');
  // Beine
  s += tube(bez([35, 64], [35, 76], [34, 86], [33, 98]), 4.8, 2.6) + tube(bez([41, 64], [43, 74], [41, 85], [45, 97]), 4.4, 2.4)
    + tube(bez([72, 62], [77, 72], [72, 82], [74, 98]), 5.4, 2.6) + tube(bez([78, 60], [85, 71], [79, 83], [81, 97]), 5, 2.6);
  // Körper, Hals, Kopf, Ohr, Schwanz
  s += P('M30 50 C38 43 70 43 78 50 C84 54 84 62 78 66 C70 70 40 70 32 66 C26 62 25 54 30 50 Z')
    + tube(bez([37, 55], [31, 46], [27, 38], [24, 30]), 14, 8.5)
    + P('M27.5 32 C25 25 18 24 13 29 L6 35.5 C4 37.5 5 41 8.5 40.8 L16 40 C22 39 27.5 37 27.5 32 Z')
    + P('M26 28 L36 21.5 L30.5 31.5 Z') + P('M80 51 L87 48 L82.5 56 Z');
  // Geweih
  s += tube(bez([24.5, 27], [26, 17], [34, 10], [45, 7]), 2.8, 1.3) + tube(bez([30.5, 16.5], [30, 11], [28, 7], [25, 3.5]), 1.9, 1)
    + tube(bez([37.5, 11], [38.5, 6], [37.5, 3], [35.5, 0.5]), 1.7, 0.9) + tube(bez([42, 8.5], [45, 5], [46, 2.5], [46, 0]), 1.5, 0.8)
    + tube(bez([22, 27.5], [17, 18], [16, 12], [18.5, 4.5]), 2.8, 1.3) + tube(bez([17.6, 17], [12.5, 14], [10.5, 10], [9.5, 6]), 1.9, 1);
  s += C(16.5, 31.5, 1.5, cut) + S('M36 65 C50 69 66 69 76 63.5', cut, 0.8) + S('M7.5 38.5 L11 38', cut, 0.8);
  return s;
}

function lion(cut, acc) {
  let s = P('M-10 97 H110 V130 H-10 Z') + S('M-10 104 H110 M10 97 V104 M34 97 V104 M58 97 V104 M82 97 V104 M22 104 V112 M46 104 V112 M70 104 V112 M94 104 V112 M-10 112 H110', acc, 1);
  // Schwanz mit Quaste
  s += tube(bez([72, 88], [92, 86], [97, 66], [87, 54]), 4.2, 1.8) + P('M87.5 55.5 C83 51 82.5 44 87 39.5 C87 44 91.5 46.5 91.5 51 C91.5 54 89.5 56 87.5 55.5 Z');
  // Körper (sitzend), Pfoten
  s += P('M25 48 C31 45 42 46 52 50 C63 55 73 63 76 75 C79 85 76 95 66 97 L29 97 C23 97 21 93 23.5 88.5 C25.5 76 24.5 62 25 48 Z')
    + P('M19 92 C19 88 26 87.5 33 90 L35 97 H19 Z') + P('M50 92 C50 88 57 87.5 64 90 L66 97 H50 Z');
  // Mähne (Zotteln) und Gesicht
  const cx = 34; const cy = 33; const n = 15;
  const at = (k, r, da = 0) => { const a = (k / n) * Math.PI * 2 - Math.PI / 2 + da; return `${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`; };
  let d = `M${at(0, 17.5)}`;
  for (let i = 0; i < n; i++) d += ` Q${at(i + 0.5, 26.5, -0.1)} ${at(i + 1, 17.5)}`;
  s += P(d + 'Z') + C(cx, cy, 19)
    + P('M25 24 C18 23 10 27 6 32.5 C4 35.5 5 39 8.5 40 L12 41 C13 45.5 17 47.5 22.5 46.5 Z');
  s += S('M25.5 22.5 C29.5 29 29.5 40 24.5 48', cut, 1.3) + `<ellipse cx="15.5" cy="31" rx="2.3" ry="1.2" transform="rotate(-15 15.5 31)" fill="${cut}"/>`
    + C(15.2, 31.1, 0.7, INK) + S('M8.5 40 C11 41.2 14 41.2 16.5 40', cut, 1) + C(7.2, 34.8, 0.8, cut)
    + S('M33 97 C31.5 86 31.5 70 35 58', cut, 1.2) + S('M50 97 C46 87 52 73 66 71', cut, 1.2) + S('M22.5 93.5 V97 M27 93.5 V97 M54 93.5 V97 M58.5 93.5 V97', cut, 0.8);
  return s;
}

function owl(cut, acc) {
  let s = glyph('p', 86, 14, 11, `fill="${cut}"`) + star(14, 12, 2.2, cut) + star(8, 30, 1.4, cut);
  s += tube(bez([-8, 98], [30, 92], [70, 96], [110, 88]), 6.5, 4.5) + S('M78 93 L88 86 L92 89 M86 87.5 L88 81', INK, 2.2);
  s += P('M30 26 L25 11 L41 22 Z') + P('M70 26 L75 11 L59 22 Z')
    + P('M50 19 C66 19 77 33 77 52 C77 73 64 88 50 88 C36 88 23 73 23 52 C23 33 34 19 50 19 Z');
  s += S('M50 31 C44 27 32 27 30 37 M50 31 C56 27 68 27 70 37', cut, 1.2)
    + C(40, 41, 8.6, cut) + C(60, 41, 8.6, cut) + C(40, 41, 5.4, acc) + C(60, 41, 5.4, acc) + C(40, 41, 2.9, INK) + C(60, 41, 2.9, INK)
    + C(38.6, 39.6, 1.1, cut) + C(58.6, 39.6, 1.1, cut) + P('M50 45 L46.5 51 L50 58 L53.5 51 Z', GOLD);
  let v = '';
  for (const [y, xs] of [[63, [42, 50, 58]], [70, [38, 46, 54, 62]], [77, [44, 52]]]) for (const x of xs) v += `M${x - 3} ${y} l3 3 l3 -3 `;
  s += S(v, cut, 1.1) + S('M29 55 C31 68 37 79 45 85 M71 55 C69 68 63 79 55 85', cut, 1.2)
    + S('M42 87 l-2 6 M45 87.5 l0 6.2 M48 87.5 l2 6 M52 87.5 l-2 6 M55 87.5 l0 6.2 M58 87 l2 6', INK, 1.8);
  return s;
}

const ANIMALS = { b: fish, r: salamander, g: stag, y: lion, p: owl };

// ---------- Rahmen, Band, Bilder ----------
const paper = () => `<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#f-paper)" stroke="#b9a782" stroke-width=".9"/>`
  + `<rect x="4.5" y="4.5" width="91" height="131" rx="4" fill="none" stroke="${INK}" stroke-width="1.1"/><rect x="6.8" y="6.8" width="86.4" height="126.4" rx="2.6" fill="none" stroke="${INK}" stroke-width=".4"/>`;

function ribbon(text, special) {
  const n = text.length;
  const fs = n > 10 ? 4.3 : n > 5 ? 5.8 : n > 3 ? 6.8 : 7.6;
  const ls = n > 10 ? 0 : n > 5 ? 0.3 : 0.8;
  const x0 = n > 10 ? 23.5 : special ? 25.5 : 28; const x1 = 100 - x0;
  return P(`M${x0} 111 H${x1} L${x1 - 3} 117 L${x1} 123 H${x0} L${x0 + 3} 117 Z`) + S(`M${x0 + 4.5} 112.6 H${x1 - 4.5} M${x0 + 4.5} 121.4 H${x1 - 4.5}`, PAPER, 0.35, 'opacity=".6"')
    + `<text x="50" y="${f(117 + fs * 0.36)}" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="${fs}" letter-spacing="${ls}" fill="${PAPER}">${text}</text>`;
}

function pipRows(suit, n) {
  const pip = (x, y, r) => glyph(suit, x, y, r, `fill="${SUIT[suit]}" stroke="${INK}" stroke-width="${suit === 'y' ? 0.5 : 0.8}"`);
  if (n === 1) return pip(50, 27, 5.4);
  const row = (k, y) => Array.from({ length: k }, (_, i) => pip(50 + (i - (k - 1) / 2) * 8, y, 3.3)).join('');
  if (n <= 5) return row(n, 28);
  return row(Math.floor(n / 2), 23) + row(Math.ceil(n / 2), 32);
}

function crown(suit, jewels) {
  let s = P('M37 35 L35.5 24.5 L43 29.5 L50 20.5 L57 29.5 L64.5 24.5 L63 35 Z') + P('M36.5 33 H63.5 V37.6 H36.5 Z')
    + C(35.5, 23.6, 1.5) + C(50, 19.4, 1.6) + C(64.5, 23.6, 1.5);
  for (let i = 0; i < jewels; i++) s += C(50 + (i - (jewels - 1) / 2) * 5, 35.3, 1.35, SUIT[suit], `stroke="${PAPER}" stroke-width=".4"`);
  return s;
}

export function numFace(info) {
  const { suit, value } = info;
  const sky = SKY[suit];
  const draw = ANIMALS[suit] || fish;
  const top = value <= 10 ? pipRows(suit, value) : crown(suit, value - 10);
  return paper() + P(ARCH, `url(#f-sky-${suit})`, `stroke="${INK}" stroke-width="1.1"`)
    + `<g clip-path="url(#f-arch)"><g transform="translate(23 43) scale(.54)">${draw(sky[0], SUIT[suit])}</g></g>`
    + P(ARCH_IN, 'none', `stroke="${INK}" stroke-width=".4"`) + top + ribbon(ROMAN[value] || String(value), false)
    + corners(value, { fill: SUIT[suit], glyphFn: (x, y) => glyph(suit, x, y, 5.4, `fill="${SUIT[suit]}" stroke="${INK}" stroke-width=".5"`) });
}

// ---------- Figuren der Sonderkarten (Kartenkoordinaten, im Bogen x 24…76, y 12…108) ----------
function wizardFig(cut, staff = true) {
  return P('M44 56 C40 66 36 82 32 100 H67 C63 84 59 70 57 56 Z')
    + P('M57 57 C61 62 65 68 68 76 C63 75 60 72 58 70 Z')
    + P('M43.5 52.5 C46 44 49.5 36 51.5 30 C53.5 25.5 58 23.5 63 24 C58.5 27.5 56.5 33.5 56.5 40 L58.5 52.5 Z')
    + P('M35 52.5 Q47.5 48 62.5 52.5 Q47.5 56.5 35 52.5 Z')
    + P('M43 53.5 L39 56.6 L37.2 58.4 L40.8 59 L39.6 62.4 C40.6 68 42.6 72.4 45.6 76.6 C47.8 70 48.8 62 48.6 54 Z')
    + S('M36.5 53.1 Q47.5 56 61 53.1', cut, 0.8) + S('M48.4 55 C48.6 62 47.6 70 45.6 76.4', cut, 0.8)
    + (staff ? P('M47 61 C43 63.5 38.5 65 34.5 65 L33.6 70 C38.5 70.4 43.5 69 47.6 66.6 Z') + C(33.6, 67.4, 2.2)
      + S('M32 101 L33.4 36', INK, 2.2) + C(33.4, 32, 8.5, GOLD, 'opacity=".3"') + star(33.4, 32, 5.2, GOLD) : '')
    + star(52, 88, 2.2, cut) + star(58, 79, 1.6, cut) + star(46, 93, 1.6, cut) + S('M47 73.5 Q52 75.5 58 73.5', cut, 1);
}
function jesterFig(cut) {
  let s = C(50, 46, 5)
    + P('M46 43 C41 36 35 34 29 36 C35 37 40 40 44 47.5 Z') + P('M47 42 C46 34 48 28 50 23 C52 28 54 34 53 42 Z') + P('M54 43 C59 36 65 34 71 36 C65 37 60 40 56 47.5 Z')
    + C(29, 36, 2.3, GOLD) + C(50, 23, 2.3, GOLD) + C(71, 36, 2.3, GOLD);
  let ruff = 'M41 52.5';
  for (let i = 0; i < 9; i++) ruff += ` L${f(41 + (i + 0.5) * 2)} ${i % 2 ? 51 : 55.5} L${f(41 + (i + 1) * 2)} 52.5`;
  s += P(ruff + ' V57 H41 Z') + P('M43 56 C42 63 42 69 44 75 H56 C58 69 58 63 57 56 Z')
    + tube(bez([44.5, 59], [38, 56], [34, 50], [33, 44]), 3.6, 2.6) + S('M33 46 L28.2 26.5', INK, 1.6) + C(27.6, 24.6, 3)
    + P('M24.8 22.6 L22.6 17.4 L26.6 21.2 L27.8 16.2 L29.4 21.2 L32.4 18 L30.6 23 Z')
    + tube(bez([55.5, 59], [62, 61], [66, 64], [70, 62]), 3.6, 2.4) + C(70.6, 61.6, 1.9)
    + tube(bez([46.5, 74], [45.5, 82], [45, 90], [44.2, 97.5]), 4.4, 3) + P('M46.2 96.5 L46.2 100 L38 100 C35 100 33.2 98 33.4 95 C35.4 97 38.6 97.2 42 96.6 Z')
    + tube(bez([53.5, 74], [60, 80], [66, 82], [72, 78]), 4.4, 3) + P('M70.6 75 C74.6 74 76.8 72 77 68 C79.6 73 78 79 72.4 80.4 Z');
  for (const [x, y] of [[47, 61], [53, 61], [50, 66.5], [47, 72], [53, 72]]) s += `<rect x="${x - 1.2}" y="${y - 1.2}" width="2.4" height="2.4" transform="rotate(45 ${x} ${y})" fill="${cut}"/>`;
  return s;
}
const hill = (d = 'M16 112 C30 97 62 93 86 112 Z') => P(d);
const stars = (list, fill) => list.map(([x, y, r]) => star(x, y, r, fill)).join('');

const SCENES = {
  Z: (cut) => stars([[44, 20, 1.4], [69, 19, 1.8], [68, 38, 1.4], [72, 52, 2], [28, 82, 1.4], [59, 25, 1.2], [71, 72, 1.3]], GOLD)
    + hill() + wizardFig(cut),
  N: (cut) => {
    let s = P('M18 100 H82 V112 H18 Z');
    for (let x = 28; x <= 72; x += 8) s += `<rect x="${x - 1.4}" y="${104.6}" width="2.8" height="2.8" transform="rotate(45 ${x} 106)" fill="${cut}"/>`;
    return s + jesterFig(cut);
  },
  DRA: (cut) => C(36, 30, 8.5, '#ffeab0', 'opacity=".85"')
    + P('M14 112 L30 86 L38 94 L50 76 L62 92 L70 84 L88 112 Z') + P('M50 76 L46.2 82 L50 80.4 L53.8 82 Z', cut) + P('M30 86 L27.4 90.4 L30 89 L32.6 90.4 Z', cut) + P('M70 84 L68 87.4 L70 86.4 L72 87.4 Z', cut)
    + `<g transform="translate(50 52) scale(.74) translate(-57 -54)">` + P('M24 84 C26 64 40 52 56 52 C49 46 49 37 58 32 C60 41 67 43 74 43 C67 50 67 56 74 63 C63 60 59 65 57 74 C52 67 44 67 40 73 C35 78 30 81 24 84Z')
    + P('M58 32 L55 24 L62 30 Z M66 41 L70 33 L71 42 Z') + C(62.5, 41, 1.9, '#fff1c8') + P('M74 45 C82 41 87 46 90 39 C88 51 80 51 74 49Z', GOLD)
    + S('M76 46 C82 45 85 47 87 44', '#fff1c8', 1) + S('M30 74 C38 66 46 62 54 60', cut, 1.1) + '</g>',
  FEE: (cut) => {
    let s = hill('M16 112 C30 100 70 98 86 112 Z');
    for (const [x0, y0, x1, y1] of [[32, 104, 31, 94], [40, 101, 41, 92], [62, 101, 61, 93], [70, 104, 71, 95]]) {
      s += S(`M${x0} ${y0} L${x1} ${y1}`, INK, 1.1) + C(x1, y1, 2.6, '#b48be8') + C(x1, y1, 0.9, GOLD);
    }
    const w = 'opacity=".5"';
    s += P('M49 50 C40 32 26 30 27 43 C28 53 40 55 49 52 Z', INK, w) + P('M51 50 C60 32 74 30 73 43 C72 53 60 55 51 52 Z', INK, w)
      + P('M49 53 C40 56 33 66 38 71 C43 74 48 64 49.5 55 Z', INK, w) + P('M51 53 C60 56 67 66 62 71 C57 74 52 64 50.5 55 Z', INK, w)
      + S('M49 51 L32 38 M49 52 L30 47 M49 54 L39 67 M51 51 L68 38 M51 52 L70 47 M51 54 L61 67', cut, 0.7);
    s += C(50, 41, 4.4) + C(52.6, 37.4, 2.6) + P('M47.5 45 H52.5 L54 52 H46 Z')
      + P('M46 51 C44 60 40 70 36 80 C44 83 56 83 64 80 C60 70 56 60 54 51 Z')
      + tube(bez([53, 48], [57, 45], [61, 41], [63, 36]), 2.6, 1.8) + S('M63 37 L67 27.5', INK, 1.2) + star(68, 25, 4.2, GOLD) + star(72.5, 31, 1.4, GOLD) + star(63.5, 21.5, 1.2, GOLD)
      + tube(bez([47, 48], [43, 53], [41, 58], [40, 62]), 2.6, 1.8)
      + tube(bez([47.5, 81], [46.5, 86], [45.5, 90], [44.5, 95]), 2.4, 1.6) + tube(bez([52.5, 81], [55, 85], [58, 88], [61, 89]), 2.4, 1.6)
      + star(50, 69, 1.7, cut) + star(44.5, 76, 1.2, cut) + star(55.5, 76, 1.2, cut);
    return s;
  },
  WER: (cut) => C(50, 40, 17, '#f3efe0') + C(44, 34, 3, '#ddd6c0') + C(56.5, 46, 4, '#ddd6c0') + C(55, 30.5, 1.6, '#ddd6c0')
    + stars([[30, 22, 1.4], [72, 62, 1.6], [28, 66, 1.2], [70, 20, 1.1]], '#f3efe0')
    + P('M18 112 L26 96 L40 90 L56 92 L70 100 L84 112 Z')
    + tube(bez([64, 89], [74, 93], [80, 88], [81, 80]), 7, 2.4)
    + P('M46 60 L42 53 L37 46 L32.5 39.5 L35.5 39 L41 41.5 L45.5 41 L48 36.5 L52 31.5 L53 38.5 L55.5 43 C58 49 60 56 62 63 C66 71 69 81 66 92 L44 92 C42 85 42 79 42.5 74 L40.6 72.4 L43.2 70.4 L40.8 67.8 L43.6 66.4 L41.8 63.6 L44.6 62.6 Z')
    + S('M48.5 92 C47.5 84 47.5 77 48.5 71', cut, 1) + S('M54.5 92 C54.5 82 58 76 64 74', cut, 1) + C(45, 43.4, 0.8, cut) + S('M33.6 40.2 L38.6 42.8', cut, 0.6)
    + S('M29.5 36 q-2.4 -2.6 0 -5.6 M26.6 37 q-3.4 -3.8 0 -8.6', '#f3efe0', 0.8, 'opacity=".8"'),
  JON: (cut) => P('M18 100 H82 V112 H18 Z') + star(30, 106, 1.8, cut) + star(50, 106, 1.8, cut) + star(70, 106, 1.8, cut)
    + S('M34 44 Q50 6 66 44', INK, 1, 'stroke-dasharray="1.6 2.4"')
    + C(33, 40, 5.2, '#b8322a') + C(50, 23.5, 5.2, '#2b5da8') + C(67, 40, 5.2, '#2e7d4f') + C(31.6, 38.6, 1.4, cut) + C(48.6, 22.1, 1.4, cut) + C(65.6, 38.6, 1.4, cut)
    + C(50, 53, 5) + P('M46 47.5 H54 V42 H46 Z') + P('M43.6 47.4 H56.4 V49 H43.6 Z')
    + P('M44 60 C43 68 44 76 46 82 H54 C56 76 57 68 56 60 C54 58.5 46 58.5 44 60 Z')
    + tube(bez([45, 62], [40, 60], [36, 56], [34, 47]), 3.6, 2.6) + tube(bez([55, 62], [60, 60], [64, 56], [66, 47]), 3.6, 2.6)
    + tube(bez([47.5, 80], [46.5, 86], [45.5, 92], [44.5, 98.5]), 4.2, 3) + tube(bez([52.5, 80], [53.5, 86], [54.5, 92], [55.5, 98.5]), 4.2, 3)
    + `<ellipse cx="43" cy="99.2" rx="3.2" ry="1.5" fill="${INK}"/><ellipse cx="57" cy="99.2" rx="3.2" ry="1.5" fill="${INK}"/>`
    + `<rect x="48.8" y="66" width="2.4" height="2.4" transform="rotate(45 50 67.2)" fill="${cut}"/><rect x="48.8" y="72" width="2.4" height="2.4" transform="rotate(45 50 73.2)" fill="${cut}"/>`,
  BOM: (cut) => C(68, 38, 15, '#ffe7b0', 'opacity=".6"')
    + P('M18 96 H82 V112 H18 Z') + S('M18 102 H82 M30 96 V102 M46 96 V102 M62 96 V102 M38 102 V112 M54 102 V112 M70 102 V112', cut, 0.8)
    + C(46, 76, 18) + S('M35.5 70 A11 11 0 0 1 43.5 61.5', cut, 2, 'opacity=".75"')
    + `<rect x="52" y="52" width="10" height="8" rx="1.6" transform="rotate(35 57 56)" fill="${INK}"/>` + S('M60.5 52 C63 45 66 41 70 39', INK, 1.6)
    + star(71, 38, 6.4, '#ffb03c') + star(71, 38, 2.8, '#fff3c4') + C(77, 31, 0.9, '#ff8a3d') + C(64.5, 31.5, 0.8, '#ff8a3d') + C(78.5, 42, 0.7, '#ff8a3d'),
  WOL: (cut) => P('M16 112 C26 98 36 98 44 104 C52 96 66 96 86 108 V112 Z')
    + S('M32 62 l-3 9 M40 64 l-3 9 M61 64 l-3 9 M69 62 l-3 9 M36 76 l-3 9 M65 76 l-3 9', INK, 1.1, 'opacity=".55"')
    + `<g transform="translate(0 -8)">` + P('M28 68 A11 11 0 0 1 34 48 A15 15 0 0 1 63 43 A12 12 0 0 1 74 66 Z')
    + S('M51 67 L45 80 H53 L47 93', '#f2c14e', 3.2) + '</g>',
  GES: (cut) => stars([[30, 24, 1.8], [36, 40, 1.2], [29, 64, 1.4]], GOLD) + C(68, 26, 5.5, '#ffe7b0')
    + hill('M16 112 C30 99 70 99 86 112 Z')
    + `<g clip-path="url(#f-left)">${wizardFig(cut, false)}</g><g clip-path="url(#f-right)">${jesterFig(cut)}</g>`
    + S('M50 16 V104', cut, 0.7, 'stroke-dasharray="2 2"'),
  VAM: (cut) => {
    const bat = 'M50 52 C46 45 39 45 35 49 C29 44 20 47 16 56 C25 56 27 60 29 67 C33 62 40 62 44 67 C46 63 48 61 50 61 C52 61 54 63 56 67 C60 62 67 62 71 67 C73 60 75 56 84 56 C80 47 71 44 65 49 C61 45 54 45 50 52Z';
    return C(50, 40, 18, '#fbe3e6')
      + `<path d="${bat}" fill="${INK}" transform="translate(31 24) scale(.2) translate(-50 -56)"/><path d="${bat}" fill="${INK}" transform="translate(69 21) scale(.16) translate(-50 -56)"/><path d="${bat}" fill="${INK}" transform="translate(70 64) scale(.14) translate(-50 -56)"/>`
      + P('M18 102 C34 98 66 98 84 102 V112 H18 Z') + P('M26 100 V83 H34 V100 Z') + P('M25 83.5 L30 72 L35 83.5 Z') + P('M66 100 V87 H74 V100 Z') + P('M65 87.5 L70 77 L75 87.5 Z')
      + `<rect x="29" y="88" width="2" height="3.4" rx="1" fill="${GOLD}"/><rect x="69" y="91" width="2" height="3.4" rx="1" fill="${GOLD}"/>`
      + P('M50 50 C40 50 30 54 22 66 C27 66 29 70 29 74 C33 72 37 74 39 78 C43 76 47 78 50 82 C53 78 57 76 61 78 C63 74 67 72 71 74 C71 70 73 66 78 66 C70 54 60 50 50 50 Z')
      + P('M50 54 C42 54 34 58 28 65 C32 66 34 69 34 72 C37 71 40 73 42 76 C45 75 48 77 50 80 C52 77 55 75 58 76 C60 73 63 71 66 72 C66 69 68 66 72 65 C66 58 58 54 50 54 Z', '#9a1c34')
      + P('M45 66 H55 L57.5 99 H42.5 Z') + C(50, 44, 5) + P('M44 50 L39 34 L47 46 Z') + P('M56 50 L61 34 L53 46 Z')
      + C(48.2, 44, 0.75, '#ff4d4d') + C(51.8, 44, 0.75, '#ff4d4d');
  },
  EIS: (cut) => houseScene('EIS', cut, { a1: '#f6fcff', a2: '#5a7c90', a3: '#ffffff' },
    flake(30, 26, 3, '#ffffff', 0.9) + flake(71, 70, 2.6, '#ffffff', 0.9) + P('M16 112 C26 99 40 98 50 104 C60 97 74 99 86 110 V112 Z')),
  KOB: (cut) => houseScene('KOB', cut, { a1: '#a93a2c', a2: '#5a4630', a3: GOLD },
    P('M16 112 C30 100 70 100 86 112 Z') + P('M26 104 C26 98 32 95 36 97 C38 93 30 92 27 95 C23 97 22 102 26 104 Z') + P('M27.5 101 H30 V108 H27.5 Z') + P('M68 103 C68 98 75 95 79 99 C80 103 74 104 68 103 Z') + P('M72.6 102 H75 V108 H72.6 Z')),
  SCH: (cut) => houseScene('SCH', cut, { a1: GOLD, a2: '#f6dc8a', a3: GOLD },
    C(50, 30, 16, '#fff1c4', 'opacity=".55"') + P('M18 100 H82 V112 H18 Z') + S('M18 105 H82 M34 100 V105 M50 105 V112 M66 100 V105', cut, 0.7)),
  ELS: (cut) => houseScene('ELS', cut, { a1: GOLD, a2: '#3f5f8a', a3: INK },
    C(36, 30, 9, '#ffffff', 'opacity=".7"') + P('M16 112 C30 102 70 102 86 112 Z')),
  SWR: (cut) => houseScene('SWR', cut, { a1: '#a93a2c', a2: INK, a3: GOLD },
    C(50, 50, 22, '#fff3d6', 'opacity=".5"') + P('M18 104 H82 V112 H18 Z')),
  DIR: (cut) => houseScene('DIR', cut, { a1: GOLD, a2: '#f1ebf9', a3: GOLD },
    P('M22 12 C38 20 37 42 29 57 C26 73 26 91 23 110 H20 Z') + P('M78 12 C62 20 63 42 71 57 C74 73 74 91 77 110 H80 Z')
    + S('M27 24 C29 40 28 52 26 62 M73 24 C71 40 72 52 74 62', '#f1ebf9', 0.6, 'opacity=".5"') + P('M18 102 H82 V112 H18 Z')),
  HEX: (cut) => C(50, 42, 18, '#f6f1cf') + stars([[28, 24, 1.6], [72, 26, 1.3], [30, 70, 1.2], [74, 74, 1.5]], '#f6f1cf')
    + P('M16 112 C28 100 44 100 54 106 C62 100 76 100 86 110 V112 Z')
    + S('M26 64 L70 50', INK, 2.1) + P('M68 50.4 L82 42 L84.5 50.5 L80 56.5 Z') + S('M70 51 L82 45 M70 51.6 L83.4 50 M70 52.2 L80 54.6', cut, 0.7)
    + P('M50 44 C58 44 64 48 68 46 C66 50 62 52 64 56 C58 54 54 54 50 54 Z')
    + P('M44 58 C43 52 45 46 50 44 C53 46 54 52 54 58 Z') + C(47, 41, 3.6) + P('M44 40.5 L40.4 42.6 L44 43.2 Z')
    + P('M45 38.5 L54.5 22.5 L52 38 Z') + P('M40 39 Q47 35.5 55 38 Q47 40.5 40 39 Z') + P('M50 40 C54 42 56 46 58 48 C54 47 52 45 50 43 Z')
    + tube(bez([46, 57], [40, 58], [37, 60], [36, 64]), 2.8, 2) + P('M37.4 63 L36.4 67 L30 66.2 C32 66 34 64.4 35 62 Z')
    + tube(bez([48, 48], [44, 52], [41, 55], [40, 59]), 2.4, 1.8),
};

export function special(key) {
  const sky = key === 'GES' ? null : SP_SKY[key];
  const cut = sky ? sky[0] : '#f6e9d4';
  const fill = `url(#f-sp-${key})`;
  return paper() + P(ARCH, fill, `stroke="${INK}" stroke-width="1.1"`)
    + `<g clip-path="url(#f-arch)">${SCENES[key](key === 'Z' || key === 'WER' ? '#e9e2ff' : cut)}</g>`
    + P(ARCH_IN, 'none', `stroke="${INK}" stroke-width=".4"`) + ribbon(SPECIAL_NAME[key], true)
    + corners(SPECIAL_LABEL[key], { fill: INK, fs: key === 'WER' ? 19 : 0 });
}

export function back() {
  return `<rect x="1" y="1" width="98" height="138" rx="7" fill="${INK}" stroke="#b9a782" stroke-width=".9"/>`
    + `<rect x="4.5" y="4.5" width="91" height="131" rx="4" fill="url(#f-starfield)" stroke="#d9c9a0" stroke-width=".9"/><rect x="6.8" y="6.8" width="86.4" height="126.4" rx="2.6" fill="none" stroke="#d9c9a0" stroke-width=".35"/>`
    + `<path d="M24 118 V44 A26 26 0 0 1 76 44 V118 Z" fill="#3a2d22" stroke="#d9c9a0" stroke-width="1"/><path d="M26.2 115.8 V44 A23.8 23.8 0 0 1 73.8 44 V115.8 Z" fill="none" stroke="#d9c9a0" stroke-width=".35"/>`
    + `<g transform="translate(50 64)">` + Array.from({ length: 16 }, (_, i) => `<path d="M-1.4 -13 L0 -21 L1.4 -13 Z" fill="${GOLD}" transform="rotate(${i * 22.5})"/>`).join('')
    + `</g>` + C(50, 64, 11.5, GOLD) + C(50, 64, 9, '#3a2d22') + glyph('p', 50, 64, 8.2, `fill="${PAPER}"`)
    + star(50, 96, 4, '#d9c9a0') + star(41, 101, 2, '#d9c9a0') + star(59, 101, 2, '#d9c9a0') + star(50, 30, 2.6, '#d9c9a0');
}

export const defs = `<radialGradient id="f-paper" cx=".5" cy=".42" r=".78"><stop offset="0" stop-color="#f9f2e1"/><stop offset=".7" stop-color="${PAPER}"/><stop offset="1" stop-color="#e3d2ad"/></radialGradient>`
  + Object.entries(SKY).map(([k, v]) => lin(`f-sky-${k}`, v)).join('')
  + Object.entries(SP_SKY).map(([k, v]) => lin(`f-sp-${k}`, v)).join('')
  + `<linearGradient id="f-sp-GES" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#241c52"/><stop offset=".5" stop-color="#3d3080"/><stop offset=".5" stop-color="#fbd6a0"/><stop offset="1" stop-color="#e98a5a"/></linearGradient>`
  + `<clipPath id="f-arch"><path d="${ARCH}"/></clipPath><clipPath id="f-left"><rect x="0" y="0" width="50" height="140"/></clipPath><clipPath id="f-right"><rect x="50" y="0" width="50" height="140"/></clipPath>`
  + `<pattern id="f-starfield" width="11" height="11" patternUnits="userSpaceOnUse"><rect width="11" height="11" fill="${INK}"/><path d="M5.5 3.6 L6 5 L7.4 5.5 L6 6 L5.5 7.4 L5 6 L3.6 5.5 L5 5 Z" fill="#d9c9a0" opacity=".45"/></pattern>`;
