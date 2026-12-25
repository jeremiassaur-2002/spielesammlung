// Mühle: alle Zeichnungen. Weizen- und Roggenbrötchen auf einem Mühlstein, frei nach dem Entwurf.
import { MILLS, NEAR, SPOT } from './brett.js';

export const W = 390;
export const H = 402;
export const TOP = 199; // so weit liegt die Mitte unter dem oberen Rand
export const STEP = 43; // Abstand zweier Ringe
export const R = 17.5; // Radius eines Brötchens
export const at = (c) => ({ x: SPOT[c][0] * STEP, y: SPOT[c][1] * STEP });
const r1 = (x) => Math.round(x * 10) / 10;

// Weizen hell mit drei Schnitten, Roggen dunkel mit Kreuz: auch ohne Farben zu unterscheiden.
export function bun(seat, r = R) {
  const k = (x) => r1(x * r);
  const shadow = `<circle cy="${k(0.17)}" r="${r}" fill="rgba(47,58,20,.35)"/>`;
  if (seat === 0) return `${shadow}<circle r="${r}" fill="#f3c56b" stroke="#8a5310" stroke-width="${r > 12 ? 2 : 1.4}"/><path d="M${k(-0.62)} ${k(-0.3)}Q0 ${k(-0.78)} ${k(0.62)} ${k(-0.3)}M${k(-0.75)} ${k(0.15)}Q0 ${k(-0.3)} ${k(0.75)} ${k(0.15)}M${k(-0.55)} ${k(0.58)}Q0 ${k(0.2)} ${k(0.55)} ${k(0.58)}" fill="none" stroke="#fff0c4" stroke-width="${k(0.19)}" stroke-linecap="round"/>`;
  return `${shadow}<circle r="${r}" fill="#5d3216" stroke="#2b1405" stroke-width="${r > 12 ? 2 : 1.4}"/><path d="M${k(-0.5)} ${k(-0.5)} ${k(0.5)} ${k(0.5)}M${k(0.5)} ${k(-0.5)} ${k(-0.5)} ${k(0.5)}" stroke="#c08a55" stroke-width="${k(0.2)}" stroke-linecap="round"/>`;
}
export const icon = (seat) => `<svg viewBox="-19 -18 38 39" aria-hidden="true">${bun(seat, 16)}</svg>`;
// Kleine Brötchen unter dem Namen: erst die im Korb, danach die auf dem Stein
export const basket = (seat, n) => `<svg class="bk" viewBox="0 0 146 18" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<g transform="translate(${9 + i * 16} 8.500)">${bun(seat, 7)}</g>`).join('')}</svg>`;

// Der Stein. Die Rillen liegen in einer eigenen Gruppe, sie drehen sich, wenn eine Mühle zugeht.
const RAD = 193;
const furrows = Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45 + 11})"><path d="M${r1(RAD * 0.15)} ${r1(-RAD * 0.2)}V${r1(-RAD * 0.92)}M${r1(RAD * 0.3)} ${r1(-RAD * 0.36)}V${r1(-RAD * 0.87)}M${r1(RAD * 0.45)} ${r1(-RAD * 0.52)}V${r1(-RAD * 0.79)}"/></g>`).join('');
const rings = [3, 2, 1].map((k) => `<rect x="${-k * STEP}" y="${-k * STEP}" width="${2 * k * STEP}" height="${2 * k * STEP}"/>`).join('');
const cross = [1, 3, 5, 7].map((i) => { const a = at(i); const b = at(16 + i); return `<path d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`; }).join('');
const plate = 3 * STEP + 15;
export const boardSVG = () => `<svg viewBox="${-W / 2} ${-TOP} ${W} ${H}" aria-hidden="true"><circle cy="7" r="${RAD}" fill="#8b8472"/><circle r="${RAD}" fill="#cfc9ba"/><circle r="${RAD - 5}" fill="none" stroke="#e4dfd2" stroke-width="4"/>
<g class="turn" stroke="#bdb6a4" stroke-width="5.700" stroke-linecap="round">${furrows}</g><rect x="${-plate}" y="${-plate}" width="${2 * plate}" height="${2 * plate}" rx="24" fill="#cfc9ba" opacity=".82"/>
<g fill="none" stroke="#4a4538" stroke-width="4.500" stroke-linejoin="round">${rings}${cross}</g><g fill="#4a4538">${SPOT.map((_, c) => { const p = at(c); return `<circle cx="${p.x}" cy="${p.y}" r="6.500"/>`; }).join('')}</g>
<g class="crumbs"></g><g class="bands"></g><g class="trail"></g><g class="marks"></g><g class="buns"></g><g class="aims"></g></svg>`;

// Gelbes Band um eine geschlossene Mühle
export function band(k) {
  const a = at(MILLS[k][0]); const b = at(MILLS[k][2]); const p = 24;
  const x = Math.min(a.x, b.x) - p; const y = Math.min(a.y, b.y) - p;
  return `<rect x="${x}" y="${y}" width="${Math.abs(a.x - b.x) + 2 * p}" height="${Math.abs(a.y - b.y) + 2 * p}" rx="${p}"/>`;
}
// Woher der letzte Stein kam (gesprungen: gestrichelt)
export function trail({ from, to }) {
  const b = at(to);
  if (from === null) return `<circle cx="${b.x}" cy="${b.y}" r="23"/>`;
  const a = at(from);
  return `<circle class="was" cx="${a.x}" cy="${a.y}" r="11"/><path class="${NEAR[from].includes(to) ? '' : 'jump'}" d="M${a.x} ${a.y}L${b.x} ${b.y}"/><circle cx="${b.x}" cy="${b.y}" r="23"/>`;
}
// Krümel, wo gerade ein Brötchen weggenommen wurde
export const crumbs = (c, seat) => { const p = at(c); return `<g transform="translate(${p.x} ${p.y})" fill="${seat ? '#5d3216' : '#d79a35'}" stroke="${seat ? '#2b1405' : '#8a5310'}" stroke-width="1">${[[-11, -4, 3], [-4, 10, 2.4], [8, 7, 3.2], [11, -6, 2.2], [1, -12, 2.8], [-13, 6, 1.8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`; };
export const ring = (c, cls, r = 23) => { const p = at(c); return `<circle class="${cls}" cx="${p.x}" cy="${p.y}" r="${r}"/>`; };
export const tipPath = (a, b) => { const p = at(a); const q = at(b); return `<path class="tipl" d="M${p.x} ${p.y}L${q.x} ${q.y}"/>`; };

// Getreide in den unteren Ecken
const ear = (x, y, d) => `<g transform="translate(${x} ${y}) rotate(${d})"><path d="M0 0V-74" stroke="#a88324" stroke-width="3"/>${Array.from({ length: 6 }, (_, i) => `<path transform="translate(0 ${-26 - i * 9})" d="M0 0Q-11-2-11-13-1-11 0 0ZM0 0Q11-2 11-13 1-11 0 0Z" fill="#e0b13a"/>`).join('')}<path d="M0-76q-5-6 0-14 5 8 0 14Z" fill="#e0b13a"/></g>`;
export const ears = (side) => `<svg class="ear ${side}" viewBox="0 0 84 100" aria-hidden="true">${side === 'l' ? ear(20, 102, 8) + ear(42, 104, 20) : ear(64, 102, -8) + ear(42, 104, -20)}</svg>`;

export const ICON = {
  menu: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.500h16M3 11h16M3 16.500h16" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>',
  bulb: '<svg viewBox="-11 -11 22 22" aria-hidden="true"><path d="M-3.500 4.500C-3.500 2-6.500 0-6.500-4a6.500 6.500 0 0 1 13 0C6.500 0 3.500 2 3.500 4.500Z" fill="#ffd84d"/><path d="M-3 7h6M-2 9.500h4" stroke="#ffd84d" stroke-width="2" stroke-linecap="round"/></svg>',
};
