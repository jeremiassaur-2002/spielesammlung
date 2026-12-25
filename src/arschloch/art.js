// Hüte und Köpfe am Tisch, nach dem Entwurf: Der Hut zeigt den Titel, der König sitzt auf einem Thron.
import { esc } from './text.js';

export const INK = '#07302f';
const LINE = `stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"`;
// Nullpunkt: Unterkante des Huts.
export const HATS = {
  koenig: `<path d="M-19 0-22-24-10-12 0-28 10-12 22-24 19 0Z" fill="#f2b51c" ${LINE}/><circle cx="0" cy="-7" r="3" fill="#cf2140"/>`,
  vize: `<path d="M-14 0-15-13-7-7 0-16 7-7 15-13 14 0Z" fill="#c9ced8" ${LINE}/>`,
  buerger: `<path d="M-22 0h44M-13-1v-10a13 9 0 0 1 26 0v10Z" fill="#7a4a2a" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
  vizeletzter: `<path d="M-14 1-18-17h36L14 1Z" fill="#8fa3c4" ${LINE}/><path d="M-18-15q18-20 36 0" fill="none" stroke="${INK}" stroke-width="2.2"/>`,
  letzter: `<path d="M0-8v-26" stroke="#c98f4e" stroke-width="5" stroke-linecap="round"/><path d="M-17 1q0-15 17-15T17 1Z" fill="#b3261e" ${LINE}/>`,
};
const SEAT = {
  koenig: `<path d="M-33 32V-34q0-12 12-13L0-62 21-47q12 1 12 13V32Z" fill="#f2b51c" ${LINE}/><path d="M-25 32V-30q0-7 8-8h34q8 1 8 8V32Z" fill="#cf2140"/>`,
  vize: `<path d="M-30 32V-22q0-12 12-12h36q12 0 12 12V32Z" fill="#c9ced8" ${LINE}/>`,
};
const COLORS = ['#1d4fc4', '#ffd02e', '#ffffff', '#ff9a3c', '#3fa56b', '#8a5fd3', '#e2553f', '#b9c6d3'];
const LIGHT = ['#ffd02e', '#ffffff', '#ff9a3c', '#b9c6d3'];

// Kopf eines Platzes. title: Titel aus der letzten Runde oder null, cards: Zahl der Handkarten (steht auf dem Kärtchen).
export function headSVG(name, seat, title, cards) {
  const c = COLORS[seat % COLORS.length];
  const letter = esc([...String(name).trim() || '?'][0].toUpperCase());
  const badge = cards ? `<g transform="translate(36 1) rotate(8)"><rect x="-13" y="-18" width="26" height="36" rx="5" fill="#fff" ${LINE}/><text y="8" text-anchor="middle" font-family="Lilita One, Alegreya Sans, sans-serif" font-size="${cards > 9 ? 19 : 22}" fill="${INK}">${Number(cards)}</text></g>` : '';
  return `<svg class="tb-head" viewBox="-52 -64 104 96" aria-hidden="true">${SEAT[title] || ''}<circle r="25" fill="${c}" ${LINE}/><text y="9.5" text-anchor="middle" font-family="Lilita One, Alegreya Sans, sans-serif" font-size="27" fill="${LIGHT.includes(c) ? INK : '#fff'}">${letter}</text>${title ? `<g transform="translate(0 -20) scale(1.08)">${HATS[title]}</g>` : ''}${badge}</svg>`;
}
export const hatSVG = (title) => `<svg class="ar-hat" viewBox="-26 -36 52 40" aria-hidden="true">${HATS[title]}</svg>`;
export const ICON = {
  menu: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.5h16M3 11h16M3 16.5h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
};
