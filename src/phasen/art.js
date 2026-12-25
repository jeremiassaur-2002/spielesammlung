// Zeichnungen: Ein altes Treppenhaus. Jede Karte ist eine Wohnungstür, der Joker ist der Generalschlüssel, „Aussetzen“
// ist der steckengebliebene Aufzug. Jede Türfarbe hat ihr eigenes Fenster, damit man sie auch ohne Farbe unterscheidet.
import { isJoker, isSkip, numOf, colorOf } from './cards.js';

const r1 = (x) => Math.round(x * 10) / 10;
export const INK = '#2b1319'; export const OXBLOOD = '#5a1826'; export const DOVE = '#9fbccb'; export const BRASS = '#e0ac45'; export const ENAMEL = '#fdfaf2'; export const STONE = '#e7e1d6';
const FACE = "Bungee, 'Lilita One', sans-serif";
export const THEME = { rim: OXBLOOD, felt: STONE, line: BRASS, plate: INK, ink: '#fff', onPlate: '#ffd257', onInk: INK };

// Türfarben: Lack, dunkle Kante, Schrift
export const DOORS = [['#cb3427', '#8d1c13', '#fff'], ['#1f62b3', '#123f78', '#fff'], ['#218354', '#0f5633', '#fff'], ['#f2b61f', '#b57c05', INK]];
// Fenster je Farbe, Mittelpunkt 0/0, etwa 44 breit: Bogen, Bullauge, Raute, Kreuzfenster
const WINDOW = [
  'M-21 25V-5a21 21 0 0 1 42 0V25Z',
  'M0-24a24 24 0 1 1 0 48a24 24 0 1 1 0-48Z',
  'M0-30 27 0 0 30-27 0Z',
  'M-22-22H22V22H-22Z',
];
const pip = (k, s, fill) => `<path d="${WINDOW[k]}" transform="scale(${s})" fill="${fill}"/>`;
const digits = (n, x, y, size, fill, anchor = 'middle', wide = 1.12) => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${FACE}" font-size="${size}" fill="${fill}"${n > 9 ? ` textLength="${r1(size * wide)}" lengthAdjust="spacingAndGlyphs"` : ''}>${n}</text>`;
const frame = (fill) => `<rect x="-37" y="-53" width="74" height="106.5" rx="9" fill="${ENAMEL}" stroke="${INK}" stroke-opacity=".35" stroke-width="1.2"/><rect x="-33" y="-49" width="66" height="98.5" rx="6" fill="${fill}"/>`;

const KEY = `<g fill="none" stroke="${INK}" stroke-width="13" stroke-linejoin="round"><circle r="13" cy="-13"/><path d="M0 2V36M0 21H12M0 33H12"/></g><g fill="none" stroke="${BRASS}" stroke-width="8" stroke-linejoin="round"><circle r="13" cy="-13"/><path d="M0 2V37.500M0 21H13.500M0 33H13.500"/></g><path d="M-6-18.500a9 9 0 0 1 9-4" stroke="#fff3cf" stroke-width="2.400" fill="none" stroke-linecap="round" transform="translate(-3 -2)"/>`;
const lift = (s = 1) => `<g transform="scale(${s})"><rect x="-25" y="-31" width="50" height="66" rx="4" fill="#8f9aa1"/><rect x="-20" y="-26" width="40" height="61" fill="#d5dbdd"/><path d="M0-26V35" stroke="#5c676e" stroke-width="2.500"/><path d="M-10-26V35M10-26V35" stroke="#b9c2c6" stroke-width="2"/><g transform="rotate(-9)"><rect x="-27" y="-8" width="54" height="19" rx="3" fill="${BRASS}" stroke="${INK}" stroke-width="2.500"/><path d="M-19 1.500H19" stroke="${INK}" stroke-width="5" stroke-dasharray="7 5.700"/></g></g>`;

// Inhalt einer Karte, Mittelpunkt 0/0, Größe 74 × 106,5.
export function cardParts(c) {
  if (isJoker(c)) return `${frame('#241b3a')}${DOORS.map(([f], i) => `<rect x="${-33 + i * 16.5}" y="43" width="16.5" height="6.5" fill="${f}"/>`).join('')}<g transform="translate(-20 -35) scale(.4)">${KEY}</g><g transform="translate(5 1) rotate(18) scale(1.08)">${KEY}</g>`;
  if (isSkip(c)) return `${frame('#3d474e')}<g transform="translate(-21 -34)"><rect x="-8.500" y="-11" width="17" height="21" rx="2" fill="#d5dbdd"/><path d="M0-11V10" stroke="#3d474e" stroke-width="2.200"/><path d="M-11 5 11-6" stroke="${BRASS}" stroke-width="5"/></g><g transform="translate(3 12)">${lift(1)}</g>`;
  const k = colorOf(c); const n = numOf(c); const [f, d, ink] = DOORS[k];
  return `${frame(f)}<path d="M-26 27H26V42H-26Z" fill="none" stroke="${d}" stroke-width="2.5"/><g transform="translate(3 2)"><path d="${WINDOW[k]}" fill="${ENAMEL}" stroke="${d}" stroke-width="4"/>${digits(n, 0, k === 0 ? 14 : 10, 27, f === DOORS[3][0] ? '#8a5a00' : f)}</g>${digits(n, -30, -29, 21, ink, 'start')}<g transform="translate(23 -38)">${pip(k, 0.24, ink)}</g><circle cx="28.500" cy="22" r="3" fill="${BRASS}" stroke="${d}" stroke-width="1.200"/>`;
}
// Kleine Karte für die ausgelegten Reihen: 30 × 44, die Zahl steht ganz links, damit man sie auch im Fächer liest.
export function miniParts(c, as) {
  const box = (f, inner, edge = INK) => `<rect x=".6" y=".6" width="28.800" height="42.800" rx="5" fill="${f}" stroke="${ENAMEL}" stroke-width="1.6"/><rect x="-.2" y="-.2" width="30.400" height="44.400" rx="5.600" fill="none" stroke="${edge}" stroke-opacity=".45" stroke-width=".8"/>${inner}`;
  if (isJoker(c)) return box('#241b3a', `${as ? digits(as, 8.6, 18.5, 13.6, '#ffd257', 'middle', 0.98) : ''}<g transform="translate(8.4 ${as ? 31 : 21}) scale(${as ? 0.21 : 0.26})">${KEY}</g>`);
  const k = colorOf(c); const n = numOf(c); const [f, d, ink] = DOORS[k];
  return box(f, `${digits(n, 8.6, 18.5, 13.6, ink, 'middle', 0.98)}<g transform="translate(8.4 31.5)">${pip(k, 0.2, ink)}</g><g transform="translate(22.2 24)"><path d="${WINDOW[k]}" transform="scale(.3)" fill="${ENAMEL}" stroke="${d}" stroke-width="5"/></g>`);
}
// Rückseite: Treppenlauf im Schnitt.
export const BACK = `<rect x="-37" y="-53" width="74" height="106.500" rx="9" fill="${ENAMEL}" stroke="${INK}" stroke-opacity=".35" stroke-width="1.2"/><rect x="-32" y="-48" width="64" height="96.500" rx="6" fill="${OXBLOOD}"/><path d="M-32 34h14V20H-4V6H10V-8H24V-22H32" fill="none" stroke="${BRASS}" stroke-width="5"/><path d="M-32 12h2V-2h14v-14H-2v-14H12v-14h3" fill="none" stroke="${BRASS}" stroke-opacity=".45" stroke-width="2.500"/>`;

const svg = (box, inner, label, cls = 'kt') => `<svg class="${cls}" viewBox="${box}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${inner}</svg>`;
export const cardSVG = (c, label = '') => svg('-38 -54 76 108.5', cardParts(c), label);
export const backSVG = () => svg('-38 -54 76 108.5', BACK, 'verdeckte Karte');

// Steinchen im Terrazzo. Fest gewürfelt, damit der Tisch beim Neuzeichnen gleich bleibt.
export function terrazzo(W, H, n = Math.round((W * H) / 900)) {
  let a = 7; const rnd = () => { a = (a * 48271) % 2147483647; return a / 2147483647; };
  const tone = ['#c9b9a6', '#b7c3c5', '#d8a892', '#a9998c', '#f6f2ea', '#c7ad72'];
  return Array.from({ length: n }, () => {
    const x = rnd() * W; const y = rnd() * H; const s = 1.4 + rnd() * rnd() * 5.5; const t = rnd() * 6.3; const k = 4 + Math.floor(rnd() * 3);
    return `<path d="M${Array.from({ length: k }, (_, i) => { const w = t + (i / k) * 6.283; const q = s * (0.65 + rnd() * 0.6); return `${r1(x + Math.cos(w) * q)} ${r1(y + Math.sin(w) * q)}`; }).join('L')}Z" fill="${tone[Math.floor(rnd() * tone.length)]}"/>`;
  }).join('');
}
// Emailschild mit der Nummer des Stockwerks.
export const plate = (n, size = 44) => `<svg class="z-plate" width="${size}" height="${size}" viewBox="-22 -22 44 44" role="img" aria-label="Stock ${n}"><circle r="21" fill="#17468a"/><circle r="17.500" fill="none" stroke="${ENAMEL}" stroke-width="1.800"/>${digits(n, 0, 7, 20, ENAMEL)}</svg>`;

// Dach des Hauses, so breit wie das Haus.
export const roof = () => `<svg class="z-roof" viewBox="0 0 340 30" preserveAspectRatio="none" aria-hidden="true"><path d="M252 10V0h24v10" fill="${INK}"/><path d="M0 30 18 8H322L340 30Z" fill="${INK}"/></svg>`;
// Kartenzahl an einem Kopf, Nullpunkt wie bei headSVG (Scheitel).
const countCard = (n) => `<rect x="-11.5" y="-15" width="23" height="30" rx="4" fill="${OXBLOOD}" stroke="${ENAMEL}" stroke-width="2"/>${digits(n, 0, 5.5, 14, '#fff')}`;
export const badge = (n) => `<g transform="translate(36 28)">${countCard(n)}</g>`;
export const badgeSVG = (n) => `<svg class="z-cnt" viewBox="-13 -17 26 34" aria-hidden="true">${countCard(n)}</svg>`;

// Eine ausgelegte Gruppe als kleine Karten im Fächer. step: Abstand der Karten in den Maßen der kleinen Karte (30 × 44).
export const meldWidth = (n, step) => (n - 1) * step + 30;
export function meldSVG(m, step) {
  const as = (i) => (m.k === 'run' ? m.from + i : m.k === 'set' ? m.num : 0);
  return `<svg viewBox="0 0 ${r1(meldWidth(m.cards.length, step))} 44" aria-hidden="true">${m.cards.map((c, i) => `<g transform="translate(${r1(i * step)} 0)">${miniParts(c, isJoker(c) ? as(i) : 0)}</g>`).join('')}</svg>`;
}
