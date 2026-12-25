// Zeichnungen: Fuchs, Würfel, Becher.
import { dieSVG } from '../ui/dice.js';

export const BONE = '#fff3dc';
export const INK = '#3a1604';
const FOX = '<path d="M-15-14-9 1-13 5 0 17 13 5 9 1 15-14 5-7H-5Z" fill="#d9541e"/><path d="M-13 5-5 3 0 17ZM13 5 5 3 0 17Z" fill="#fff"/><path d="M-13.5-10.5-9-7-10.5-2ZM13.5-10.5 9-7 10.5-2Z" fill="#4a1c08"/><circle cx="-5" cy="1" r="1.7" fill="#2a1005"/><circle cx="5" cy="1" r="1.7" fill="#2a1005"/><path d="M-2.2 14h4.4L0 17.2Z" fill="#2a1005"/>';
export const foxSVG = (cls = '') => `<svg class="${cls}" viewBox="-18 -18 36 38" aria-hidden="true">${FOX}</svg>`;
// Die Eins ist der Fuchs.
export const die = (n) => (n === 1 ? dieSVG(1, { bg: BONE, ink: INK, face: `<g transform="translate(0 -1.5) scale(1.12)">${FOX}</g>` }).replace('Würfel 1', 'Fuchs') : dieSVG(n, { bg: BONE, ink: INK }));

export function cup({ a = '#4a1f0a', b = '#371505', c = '#7a3a16', fox = false } = {}) {
  return `<svg class="cup" viewBox="0 0 80 72" aria-hidden="true"><path d="M16 4h48l10 58q-34 10-68 0Z" fill="${a}"/><path d="M44 4h20l10 58q-12 4-24 5Z" fill="${b}"/><path d="M16 4h48l1.5 8q-25 6-51 0Z" fill="${c}"/><path d="M6.5 56q33 10 67 0l1 7q-34.5 10-69 0Z" fill="${c}"/>${fox ? `<g transform="translate(40 34) scale(.95)">${FOX}</g>` : ''}</svg>`;
}
// Großer Becher, kopfüber geschüttelt, zwei Würfel springen heraus.
export function shaker() {
  const arc = (s) => `<g transform="scale(${s} 1)" fill="none" stroke="#ffcf70" stroke-linecap="round"><path d="M112-66q24 58 0 116" stroke-width="7"/><path d="M136-82q34 74 0 148" stroke-width="6" opacity=".7"/><path d="M159-96q42 90 0 178" stroke-width="5" opacity=".4"/></g>`;
  const cube = (x, y, r, dots) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-18" y="-18" width="36" height="36" rx="8" fill="${BONE}"/>${dots.map(([p, q]) => `<circle cx="${p}" cy="${q}" r="3.6" fill="${INK}"/>`).join('')}</g>`;
  return `<svg class="shaker" viewBox="-190 -160 380 270" aria-hidden="true">${arc(1)}${arc(-1)}<g class="wob"><g transform="rotate(192) translate(-92 -80) scale(2.3)"><path d="M16 4h48l10 58q-34 10-68 0Z" fill="#5a2408"/><path d="M44 4h20l10 58q-12 4-24 5Z" fill="#451a05"/><path d="M16 4h48l1.5 8q-25 6-51 0Z" fill="#8a4a20"/><path d="M6.5 56q33 10 67 0l1 7q-34.5 10-69 0Z" fill="#8a4a20"/></g>${cube(-34, -118, -18, [[-8, -8], [0, 0], [8, 8]])}${cube(50, -130, 24, [[-8, -8], [8, 8]])}</g></svg>`;
}
const line = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const ICON = { menu: line('M4 6h16M4 12h16M4 18h16'), check: line('M5 13l4.5 5L19 7'), wait: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-dasharray="4 5"/></svg>', minus: line('M5 12h14'), plus: line('M5 12h14M12 5v14'), bulb: line('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5.9 1.1.9 1.9h5.2c0-.8.3-1.4.9-1.9A6 6 0 0 0 12 3Z') };
