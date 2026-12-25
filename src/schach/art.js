// Schach: die Zeichnungen. Eigene Figuren aus dem Entwurf, je Kasten −20 bis 20, Fuß bei y 17. Farben über schach.css.
import { BAUER, SPRINGER, LAEUFER, TURM, DAME, KOENIG, SCHWARZ } from './brett.js';

const FORM = {
  [BAUER]: '<path d="M-11 17q1-9 7-13-4-2-4-5h16q0 3-4 5 6 4 7 13Z"/><circle cy="-7" r="7.5"/>',
  [TURM]: '<path d="M-13 17q0-5 3-7l1.5-14h17L10 10q3 2 3 7Z"/><path d="M-12-15h6v4h3v-4h6v4h3v-4h6v9q-3 4-6 4H-6q-3 0-6-4Z"/>',
  [LAEUFER]: '<path d="M-12 17q0-6 6-8 1-4-1-8h14q-2 4-1 8 6 2 6 8Z"/><path d="M0-15.5q9 7 7 14-3 3-7 3t-7-3q-2-7 7-14Z"/><circle cy="-17" r="3"/><path d="M2.5-9-1.5-2" fill="none"/>',
  [SPRINGER]: '<path d="M-11 17q-1-8 4-12 5-4 4-8-5 5-10 4-3-1-2-5l7-10-1-6 6 3q12 0 14 14 1 10-2 20Z"/><circle class="auge" cx="-2.5" cy="-9" r="1.3"/><path d="M4-11q5 6 3 15" fill="none"/>',
  [DAME]: '<path d="M-13 17q0-5 4-7L-14-9l7 7 2-12 5 11 5-11 2 12 7-7-5 19q4 2 4 7Z"/><circle cx="-14.5" cy="-10" r="2.6"/><circle cx="-5" cy="-15" r="2.6"/><circle cx="5" cy="-15" r="2.6"/><circle cx="14.5" cy="-10" r="2.6"/>',
  [KOENIG]: '<path d="M-13 17q0-5 4-7Q-18 0-12-6q7-4 12 4 5-8 12-4 6 6-3 16 4 2 4 7Z"/><path d="M-2.2-8v-3.5H-6v-4.4h3.8V-19.5h4.4v3.6H6v4.4H2.2V-8Z"/>',
};
export const figur = (p) => `<g class="f ${p & SCHWARZ ? 'fs' : 'fw'}">${FORM[p & 7]}</g>`;
export const figurSVG = (p, name = '') => `<svg viewBox="-20 -21.5 40 41" ${name ? `role="img" aria-label="${name}"` : 'aria-hidden="true"'}>${figur(p)}</svg>`;

// ---------- Brett: 8 Felder zu 44, links die Reihen, unten die Linien ----------
export const C = 44; export const X = 26; export const B = 390; export const H = 378;
// Mitte eines Feldes. dreh: Schwarz sitzt unten.
export const mitte = (f, dreh) => { const l = f & 7; const r = f >> 4; return { x: X + ((dreh ? 7 - l : l) + 0.5) * C, y: ((dreh ? r : 7 - r) + 0.5) * C }; };
export const FELDER = Array.from({ length: 64 }, (_, i) => (i >> 3) * 16 + (i & 7));
const hell = (f) => ((f & 7) + (f >> 4)) % 2 === 1;
export function brettSVG(dreh) {
  const feld = (f) => { const { x, y } = mitte(f, dreh); return `<rect class="q ${hell(f) ? 'hell' : 'dunkel'}" data-q="${f}" x="${x - C / 2}" y="${y - C / 2}" width="${C}" height="${C}"/>`; };
  const linien = [...'abcdefgh'].map((l, i) => `<text x="${mitte(i, dreh).x}" y="${8 * C + 19}">${l}</text>`).join('');
  const reihen = Array.from({ length: 8 }, (_, r) => `<text x="12" y="${mitte(r * 16, dreh).y + 5}">${r + 1}</text>`).join('');
  return `<svg viewBox="0 -4 ${B} ${H}" aria-hidden="true"><rect class="rahmen" x="${X - 4}" y="-4" width="${C * 8 + 8}" height="${C * 8 + 8}" rx="6"/>${FELDER.map(feld).join('')}<g class="koord">${linien}${reihen}</g><g class="marken"></g><g class="figuren"></g><g class="ziele"></g><g class="tippfeil"></g></svg>`;
}
const quadrat = (f, dreh, r, kl) => { const { x, y } = mitte(f, dreh); return `<rect class="${kl}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"/>`; };
export const letzterZug = (felder, dreh) => felder.map((f) => quadrat(f, dreh, C / 2, `zuletzt ${hell(f) ? 'hell' : 'dunkel'}`)).join('');
export const gewaehlt = (f, dreh) => quadrat(f, dreh, C / 2, 'wahl') + quadrat(f, dreh, C / 2 - 2, 'wahlrand');
export const imSchach = (f, dreh) => { const { x, y } = mitte(f, dreh); return `<circle class="schach2" cx="${x}" cy="${y}" r="20.5"/><circle class="schach" cx="${x}" cy="${y}" r="20.5"/>`; };
export const ziel = (f, dreh, schlagen) => { const { x, y } = mitte(f, dreh); return schlagen ? `<circle class="ring2" cx="${x}" cy="${y}" r="19.5"/><circle class="ring" cx="${x}" cy="${y}" r="19.5"/>` : `<circle class="punkt" cx="${x}" cy="${y}" r="8.5"/>`; };
export const unterFinger = (f, dreh) => quadrat(f, dreh, C / 2 - 2, 'finger');
export function tippPfeil(von, nach, dreh) {
  const a = mitte(von, dreh); const b = mitte(nach, dreh); const w = Math.atan2(b.y - a.y, b.x - a.x); const l = Math.hypot(b.x - a.x, b.y - a.y);
  return `<g transform="translate(${a.x} ${a.y}) rotate(${((w * 180) / Math.PI).toFixed(1)})"><path class="pfeil" d="M14-5.5H${(l - 22).toFixed(1)}V-14L${(l - 2).toFixed(1)} 0 ${(l - 22).toFixed(1)} 14V5.500H14Z"/></g>`;
}

const strich = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const ICON = {
  menu: strich('M4 6.500h16M4 12h16M4 17.500h16'),
  zurueck: strich('M9 5 4 10l5 5M4.500 10H14a5.500 5.500 0 0 1 0 11h-3'),
  tipp: strich('M9 18h6M10 21h4M8.500 15c0-2-2.500-3-2.500-6.500a6 6 0 0 1 12 0c0 3.500-2.500 4.500-2.500 6.500Z'),
};
