// Vier Murmeln: Zeichnungen. Rot hat ein weißes Band, Blau einen Stern, damit man sie auch ohne Farbe unterscheidet.
import { COLS } from './engine.js';

export const W = 380;
export const H = 452;
export const TOP = 38; // hier schwebt die Murmel, die gleich fällt
export const X = (col) => 34 + col * 52;
export const Y = (row) => 366 - row * 46;

const SKIN = [
  ['#ee3a2f', '<path d="M-22 6Q-4-26 22-6" fill="none" stroke="#fff" stroke-width="8"/><path d="M-16 18Q4-6 24 8" fill="none" stroke="#a81a14" stroke-width="5"/>'],
  ['#9ad8ff', '<path d="M0-13 3.8-4.5 13-3.7 6 2.5 8 11.5 0 6.7-8 11.5-6 2.5-13-3.7-3.8-4.5Z" fill="#0d2f86"/>'],
];
export const marble = (seat) => `<circle r="20" fill="${SKIN[seat][0]}"/><g clip-path="url(#vm-c)">${SKIN[seat][1]}</g><circle cx="-7" cy="-9" r="4" fill="#fff" opacity=".85"/>`;
export const icon = (seat) => `<svg viewBox="-20 -20 40 40" aria-hidden="true">${marble(seat)}</svg>`;

const each = (f) => Array.from({ length: COLS }, (_, i) => f(X(i), i)).join('');
// Von hinten nach vorn: Glas, Murmeln (#balls), Glanz und Rand, Fuß.
export const boardSVG = () => `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><clipPath id="vm-c"><circle r="20"/></clipPath></defs>
<g class="glass">${each((x, i) => `<path data-c="${i}" d="M${x - 23} 100v268a23 23 0 0 0 46 0V100"/>`)}</g>
<path class="drop" d="" /><g class="old"></g><g class="balls"></g>
<g class="rim">${each((x, i) => `<path data-c="${i}" d="M${x - 25} 96q2 4 2 10v262a23 23 0 0 0 46 0V106q0-6 2-10"/>`)}</g>
<g class="shine">${each((x) => `<path d="M${x - 15} 116v90"/>`)}</g>
<g class="rings"></g><g class="hover"></g>
<path d="M34 408h34l-6 34H40ZM312 408h34l-6 34h-22Z" fill="#8f1510"/><rect y="386" width="${W}" height="26" rx="8" fill="#d42a20"/><rect y="386" width="${W}" height="8" rx="4" fill="#ff6a5c"/></svg>`;

export const ICON = {
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  bulb: '<svg viewBox="-11 -11 22 22" aria-hidden="true"><path d="M-3.500 4.500C-3.500 2-6.500 0-6.500-4a6.500 6.500 0 0 1 13 0C6.500 0 3.500 2 3.500 4.500Z" fill="currentColor"/><path d="M-3 7h6M-2 9.500h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};
