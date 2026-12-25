// Schiffe: Zeichnungen. Eine Badewanne mit Spielzeugbooten, Schaum und Rettungsring. Farben der Umgebung stehen in schiffe.css.
import { SIZE } from './wanne.js';

export const C = 33; export const X0 = 40; export const Y0 = 34; export const W = 390; export const H = 388; // Maße der großen Wanne
const INK = '#0d3b4f'; const WATER = '#2fa9cf'; const RED = '#e8452c';
const PAINT = { 5: [RED, '#fff'], 4: ['#ffc21f', INK], 3: ['#3fa66b', '#fff'], 2: ['#8a5fd3', '#fff'] };
const r1 = (x) => Math.round(x * 10) / 10;
const ten = (f) => Array.from({ length: SIZE }, (_, i) => f(i)).join('');
export const zx = (c) => X0 + (c % SIZE) * C + C / 2;
export const zy = (c) => Y0 + Math.floor(c / SIZE) * C + C / 2;

// ---------- Boote: beginnen bei 0,0 und zeigen nach rechts ----------
export function hull(n, c = C) {
  const L = n * c; const b = c * 0.4; const [f, k] = PAINT[n];
  const d = `M${r1(c * 0.1)} ${r1(-b * 0.72)}Q${r1(c * 0.04)} 0 ${r1(c * 0.1)} ${r1(b * 0.72)}Q${r1(c * 0.3)} ${r1(b)} ${r1(c * 0.6)} ${r1(b)}H${r1(L - c * 0.62)}Q${r1(L - c * 0.2)} ${r1(b * 0.8)} ${r1(L - c * 0.04)} 0Q${r1(L - c * 0.2)} ${r1(-b * 0.8)} ${r1(L - c * 0.62)} ${r1(-b)}H${r1(c * 0.6)}Q${r1(c * 0.3)} ${r1(-b)} ${r1(c * 0.1)} ${r1(-b * 0.72)}Z`;
  const holes = Array.from({ length: n - 1 }, (_, i) => `<circle cx="${r1(c * (i + 0.62))}" r="${r1(c * 0.17)}" fill="${i ? k : INK}"${i ? '' : ` stroke="${k}" stroke-width="${r1(c * 0.07)}"`}/>`).join('');
  return { d, svg: `<path d="${d}" fill="${f}" stroke="${INK}" stroke-width="${r1(c * 0.07)}" stroke-linejoin="round"/>${holes}` };
}
export const place = ({ x, y, hoch }) => `translate(${r1(X0 + (x + (hoch ? 0.5 : 0)) * C)}px, ${r1(Y0 + (y + (hoch ? 0 : 0.5)) * C)}px) rotate(${hoch ? 90 : 0}deg)`;
export const boat = (n, b, cls = '') => `<g class="bo ${cls}" style="transform: ${place(b)}">${hull(n).svg}</g>`;
// Boot für die Liste „Anna hat noch 9 Boote“
export const chip = (n, sunk) => { const c = 15.5; return `<svg class="${sunk ? 'gone' : ''}" viewBox="-1 -8 ${r1(n * c + 2)} 16" width="${r1(n * c + 2)}" height="16" aria-hidden="true">${hull(n, c).svg}${sunk ? `<path d="M-1 0H${r1(n * c + 1)}" stroke="${RED}" stroke-width="3.5" stroke-linecap="round"/>` : ''}</svg>`; };

// ---------- Schüsse ----------
const FOAM = '<g fill="#fff"><circle cx="-4" cy="2" r="6.5"/><circle cx="4.5" cy="3" r="5.5"/><circle cx="1" cy="-4.5" r="5"/><g fill="#bfeaf0"><circle cx="-4" cy="1" r="2"/><circle cx="4" cy="2" r="1.7"/></g></g>';
const BANG = `<path d="M0-14 3.5-5.5 12-9 7-1.5 14 4 5 5 4 14-1.5 7-9 12-7 3.5-14 0-6-4-9-12-2-7Z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle r="4" fill="${RED}"/>`;
const MINI = ['<circle r="8" fill="#fff"/>', `<circle r="13.5" fill="#fff" stroke="${INK}" stroke-width="3.5"/><circle r="5.5" fill="${RED}"/>`];
const spot = (c, inner, cls = '') => `<g transform="translate(${zx(c)} ${zy(c)})"><g class="${cls}">${inner}</g></g>`;
// shots wie in rules.js. last: Feld, das gerade neu ist. dry: Felder, auf denen sicher nichts liegt.
export function marks(shots, { mini = false, last = null, dry = [] } = {}) {
  return dry.map((c) => spot(c, `<circle r="${mini ? 5 : 3.2}" fill="#bfeaf0" opacity=".7"/>`)).join('')
    + shots.map(([c, r]) => spot(c, mini ? MINI[r ? 1 : 0] : r ? BANG : FOAM, c === last ? 'new' : '')).join('')
    + (last === null ? '' : spot(last, `<circle r="${mini ? 21 : 15}" fill="none" stroke="#fff" stroke-width="${mini ? 6 : 2.5}"/>`, 'halo'));
}
export const ring = (c) => spot(c, `<circle r="20" fill="none" stroke="${INK}" stroke-width="14"/><circle r="20" fill="none" stroke="#fff" stroke-width="10"/><circle r="20" fill="none" stroke="${RED}" stroke-width="10" stroke-dasharray="15.7 15.7"/>`, 'buoy');
// Roter Rand um Boote, die sich in die Quere kommen
export const alarm = (n, b) => { const { x, y, hoch } = b; const w = (hoch ? 1 : n) * C; const h = (hoch ? n : 1) * C; const box = `x="${X0 + x * C + 1}" y="${Y0 + y * C + 1}" width="${w - 2}" height="${h - 2}" rx="13" fill="none"`; return `<rect ${box} stroke="#fff" stroke-width="7"/><rect ${box} stroke="${RED}" stroke-width="3.5"/>`; };

// ---------- Wanne ----------
const WAVES = Array.from({ length: 14 }, (_, i) => `<path d="M${X0 + 14 + ((i * 97) % 290)} ${r1(Y0 + 16 + i * 23.5)}q5-5 10 0t10 0"/>`).join('');
const GRID = Array.from({ length: SIZE - 1 }, (_, i) => `M${X0 + (i + 1) * C} ${Y0}v${C * SIZE}M${X0} ${Y0 + (i + 1) * C}h${C * SIZE}`).join('');
const POOL = `<rect x="${X0 - 4}" y="${Y0 - 4}" width="${C * SIZE + 8}" height="${C * SIZE + 8}" rx="12" fill="${INK}"/><rect x="${X0}" y="${Y0}" width="${C * SIZE}" height="${C * SIZE}" rx="8" fill="${WATER}"/>`;
export const tubSVG = () => `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><rect x="6" y="6" width="378" height="380" rx="34" fill="#8cc5d0"/><rect x="6" y="0" width="378" height="380" rx="34" fill="#fff"/>${POOL}
<g fill="none" stroke="#5cc3e2" stroke-width="2.5" stroke-linecap="round">${WAVES}</g><path d="${GRID}" stroke="#8fdcf0" stroke-width="1.5"/>
<g class="axes">${ten((i) => `<text x="${zx(i)}" y="24">${'ABCDEFGHIJ'[i]}</text><text x="23" y="${zy(i * SIZE) + 5.5}">${i + 1}</text>`)}</g>
<g class="boats"></g><g class="alarm"></g><g class="marks"></g><g class="aim"></g></svg>`;
export const miniSVG = (fleet, boats, shots, last) => `<svg viewBox="${X0 - 9} ${Y0 - 9} ${C * SIZE + 18} ${C * SIZE + 18}" aria-hidden="true"><rect x="${X0 - 9}" y="${Y0 - 9}" width="${C * SIZE + 18}" height="${C * SIZE + 18}" rx="26" fill="${INK}"/><rect x="${X0}" y="${Y0}" width="${C * SIZE}" height="${C * SIZE}" rx="18" fill="${WATER}"/><path d="${GRID}" stroke="#5cc3e2" stroke-width="2.3"/>${boats ? boats.map((b, i) => (b ? boat(fleet[i], b) : '')).join('') : ''}${marks(shots, { mini: true, last })}</svg>`;

export const ICON = {
  menu: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.5h16M3 11h16M3 16.5h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21.500h4M12 2.500a6.500 6.500 0 0 0-3.700 11.800c.5.4.7.9.7 1.500h6c0-.6.2-1.100.7-1.500A6.500 6.500 0 0 0 12 2.500Z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  zoom: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
