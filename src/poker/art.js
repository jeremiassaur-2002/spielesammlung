// Köpfe, Chips und Boden nach dem Entwurf: Smaragd und Gold.
import { cardParts, backParts, PIPS } from '../ui/karten.js';
import { rankOf, suitOf, isRed } from '../deck.js';
import { esc } from './text.js';

export const INK = '#062a1e'; export const GOLD = '#f0c75a'; export const FELT = '#07553a'; export const FLOOR = '#0d7a52'; export const LINE = '#2d9a70';
const r1 = (x) => Math.round(x * 10) / 10;
const COLORS = ['#1d4fc4', '#ffd02e', '#ffffff', '#ff9a3c', '#8a5fd3', '#e2553f', '#24a3b5', '#b9c6d3'];
const LIGHT = ['#ffd02e', '#ffffff', '#ff9a3c', '#b9c6d3'];
const BACK = backParts({ bg: '#123c8a', motif: `<path d="M0-26 17 0 0 26-17 0Z" fill="none" stroke="${GOLD}" stroke-width="4"/>` });
const FACE = 'font-family="Lilita One, Alegreya Sans, sans-serif"';

// Kopf eines Platzes: Anfangsbuchstabe, zwei verdeckte Karten (solange er dabei ist), D für den Geber.
// flip: Karten links statt rechts, für Plätze am rechten Rand.
export function headSVG(name, seat, { cards = false, dealer = false, on = false, flip = false } = {}) {
  const c = COLORS[seat % COLORS.length]; const letter = esc([...String(name).trim() || '?'][0].toUpperCase());
  const back = cards ? `<g transform="translate(${flip ? -31 : 31} -3)"><g transform="translate(${flip ? -9 : -3} 1) rotate(-9) scale(.38)">${BACK}</g><g transform="translate(${flip ? 3 : 9} 0) rotate(9) scale(.38)">${BACK}</g></g>` : '';
  const d = dealer ? `<g transform="translate(${flip ? 31 : -31} 12)"><circle r="12" fill="#fff" stroke="${INK}" stroke-width="2.5"/><text y="5.5" text-anchor="middle" ${FACE} font-size="16" fill="${INK}">D</text></g>` : '';
  return `<svg class="tb-head" viewBox="-58 -29 116 58" aria-hidden="true">${back}<circle r="26" fill="${c}" stroke="${on ? '#fff' : GOLD}" stroke-width="3"/><text y="10" text-anchor="middle" ${FACE} font-size="28" fill="${LIGHT.includes(c) ? INK : '#fff'}">${letter}</text>${d}</svg>`;
}
// Aufgedeckte Karten statt des Kopfes. use: Karten, die zum Blatt zählen, die übrigen sind blasser.
export function openSVG(cards, use = null, cls = 'tb-head pk-open') {
  return `<svg class="${cls}" viewBox="-78 -56 156 112" aria-hidden="true">${cards.map((c, i) => `<g transform="translate(${i ? 39 : -39} 0)">${cardParts(c)}${use && !use.includes(c) ? '<rect x="-37" y="-53" width="74" height="106.5" rx="9" fill="#062a1e" opacity=".45"/>' : ''}</g>`).join('')}</svg>`;
}
// Zwei Karten im Kleinen, nur Wert und Farbe: für enge Tische.
export function tileSVG(cards, use = null) {
  return `<svg class="pk-tile" viewBox="-33 -15 66 30" aria-hidden="true">${cards.map((c, i) => `<g transform="translate(${i ? 16.5 : -16.5} 0)" fill="${isRed(c) ? '#cf2140' : '#231a1d'}"><rect x="-15.5" y="-14" width="31" height="28" rx="6" fill="#fff" ${use && !use.includes(c) ? 'opacity=".6"' : ''}/><text x="-6.5" y="7" text-anchor="middle" ${FACE} font-size="19"${rankOf(c) === '10' ? ' textLength="15" lengthAdjust="spacingAndGlyphs"' : ''}>${rankOf(c)}</text><g transform="translate(7 0) scale(.68)">${PIPS[suitOf(c)]}</g></g>`).join('')}</svg>`;
}

const chip = (x, y, c, r = 13) => `<g transform="translate(${r1(x)} ${r1(y)})"><ellipse cy="${r1(r * 0.28)}" rx="${r}" ry="${r1(r * 0.62)}" fill="rgba(0,0,0,.35)"/><ellipse rx="${r}" ry="${r1(r * 0.62)}" fill="${c}" stroke="#fff" stroke-width="2.5" stroke-dasharray="${r1(r * 0.42)} ${r1(r * 0.4)}"/><ellipse rx="${r1(r * 0.55)}" ry="${r1(r * 0.32)}" fill="none" stroke="#fff" stroke-width="1.5"/></g>`;
const RED = '#c3281f'; const BLUE = '#1d4fc4'; const YELLOW = '#e0a21e';
// Drei Türme: je größer der Topf im Verhältnis zum Einsatz, desto höher.
export function potSVG(amount, unit) {
  const x = Math.max(0, amount / Math.max(1, unit)); const n = Math.min(17, Math.ceil(Math.sqrt(x) * 2.2));
  const h = [Math.ceil(n / 3), Math.ceil((n - 1) / 3), Math.ceil((n - 2) / 3)].map((k) => Math.max(0, Math.min(6, k)));
  const tower = (cx, cy, k, c) => Array.from({ length: k }, (_, i) => chip(cx, cy - i * 5, c)).join('');
  return `<svg class="pk-chips" viewBox="-46 -36 92 48" aria-hidden="true">${tower(-29, 0, h[1], RED)}${tower(29, 0, h[2], YELLOW)}${tower(0, 3, h[0], BLUE)}</svg>`;
}
export const betSVG = (i = 0) => `<svg class="pk-chip" viewBox="-15 -16 30 28" aria-hidden="true">${chip(0, 0, [BLUE, RED, YELLOW][i % 3])}${chip(0, -5, [BLUE, RED, YELLOW][i % 3])}</svg>`;

export const floorSVG = () => `<svg class="pk-floor" aria-hidden="true"><defs><pattern id="pk-deco" width="65" height="65" patternUnits="userSpaceOnUse"><g fill="none" stroke="${LINE}" stroke-width="2"><circle cx="32.5" cy="65" r="31"/><circle cx="32.5" cy="65" r="20"/><circle cx="32.5" cy="65" r="9"/><circle cx="0" cy="32.5" r="31"/><circle cx="65" cy="32.5" r="31"/></g></pattern></defs><rect width="100%" height="100%" fill="url(#pk-deco)" opacity=".5"/></svg>`;
export const MENU = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.5h16M3 11h16M3 16.5h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
