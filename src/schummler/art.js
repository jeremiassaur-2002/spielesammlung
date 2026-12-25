// Köpfe im Profil nach dem Entwurf: Mit jedem Mal, das jemand erwischt wurde, wächst die Nase. Dazu die Rückseite.
import { backParts } from '../ui/karten.js';

export const INK = '#2a1446';
const r1 = (x) => Math.round(x * 10) / 10;
export const noseFor = (caught) => r1(70 * (1 - 0.77 ** Math.max(0, caught)));

const HAIR = {
  a: 'M-26 22C-34-20-18-42 6-36 18-33 20-24 17-20 2-24-8-18-8-4-8 8-14 18-26 22Z',
  b: 'M-22-6C-28-30-6-40 8-35 20-33 22-24 18-20 6-24-4-22-8-14-10-8-14-4-22-6Z',
  c: 'M-22 0C-30-30-8-42 8-34 16-31 18-24 16-20 4-24-8-20-10-8-12 0-18 2-22 0ZM-22-16C-40-22-44-6-36 2-30-2-26-8-22-16Z',
  d: 'M-21 8C-34 4-32-10-26-14-32-26-20-36-10-34-4-42 12-40 14-33 24-32 22-20 17-20 6-24-2-20-7-10-8 0-14 8-21 8Z',
};
// [Haut, Frisur, Haarfarbe]
const LOOKS = [['#d99a6c', 'd', '#a8401c'], ['#b5754a', 'a', '#3a1a12'], ['#f7cfa8', 'b', '#22140f'], ['#eebb8f', 'c', '#e0a21e'], ['#8d5a3a', 'b', '#f4efe6'], ['#f3c6a5', 'a', '#c8541c'], ['#c98a5c', 'c', '#5b2a86'], ['#f7d7b8', 'd', '#1f6f78']];

// Kopf eines Platzes, Nase nach rechts. grow: So lang war die Nase vorher (dann wächst sie sichtbar).
export function head(seat, caught, grow = null) {
  const [skin, hair, color] = LOOKS[seat % LOOKS.length]; const n = noseFor(caught);
  const from = grow === null ? '' : ` class="sm-grow" style="--from:${((8 + noseFor(grow)) / (8 + n)).toFixed(3)}"`;
  return `<path d="${HAIR[hair]}" fill="${color}"/><path d="M-20-8C-20-26-4-32 8-28 18-25 20-16 19-10V5C20 10 16 12 17 15 14 24 4 26-4 24-16 22-20 8-20-8Z" fill="${skin}"/><g transform="translate(14 0)"><path${from} d="M0-11 5-10 ${r1(8 + n)}-4.500a4.500 4.500 0 0 1 0 9L5 5 0 6Z" fill="${skin}"/></g><path d="${HAIR[hair]}" fill="${color}"/><circle cx="9" cy="-9" r="3" fill="${INK}"/><path d="M4-17q5-4 10-1M7 14q5 2 9-1" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
}
export const headSVG = (seat, caught, { flip = false, grow = null } = {}) => `<svg class="tb-head" viewBox="-44 -44 88 72" aria-hidden="true"><g${flip ? ' transform="scale(-1 1)"' : ''}>${head(seat, caught, grow)}</g></svg>`;
// Für Listen und die eigene Zeile: links ausgerichtet, damit die Nase nach rechts Platz hat.
export const faceSVG = (seat, caught, grow = null) => `<svg class="sm-face" viewBox="-42 -46 ${r1(70 + noseFor(caught))} 72" aria-hidden="true">${head(seat, caught, grow)}</svg>`;

// Rückseite: gekreuzte Finger
const FINGERS = `<g transform="translate(0 -2) scale(1.15)"><g fill="none" stroke-linecap="round"><path d="M-5 14C-6 2 4-8 6-20" stroke="${INK}" stroke-width="11"/><path d="M-5 14C-6 2 4-8 6-20" stroke="#ffe1c4" stroke-width="7"/><path d="M6 14C7 2-3-8-6-20" stroke="${INK}" stroke-width="11"/><path d="M6 14C7 2-3-8-6-20" stroke="#ffe1c4" stroke-width="7"/></g><rect x="-13" y="10" width="26" height="15" rx="6" fill="#ffe1c4" stroke="${INK}" stroke-width="2.2"/><path d="M-4 12v6M4 12v6" stroke="${INK}" stroke-width="2" stroke-linecap="round"/></g>`;
export const BACK = { bg: '#6b3fc0', motif: FINGERS };
export const BACK_PARTS = backParts(BACK);
export const ICON = {
  menu: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.5h16M3 11h16M3 16.5h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
};
