// Uno: Kartenbilder als SVG, selbst gezeichnet. Jede Farbe hat zusätzlich ihre eigene Form, damit man sie auch
// ohne Farbensehen unterscheidet. Der linke Rand trägt Zeichen und Form, so bleibt eine Karte im Fächer lesbar.
import { colorOf, symOf, isNum, faceName, SYMS, LIGHT, DARK, COLOR_NAMES } from './cards.js';

// base: Kartenfarbe · ink: Schrift in der Form · mark: Zeichen am Rand
export const TONES = {
  r: { base: '#d92b3a', ink: '#8e1020', mark: '#fff' },
  y: { base: '#f4b400', ink: '#6b4600', mark: '#3d2800' },
  g: { base: '#1c9a55', ink: '#0b5a30', mark: '#fff' },
  b: { base: '#2468d8', ink: '#123f8f', mark: '#fff' },
  p: { base: '#e2459a', ink: '#ff9ccd', mark: '#fff' },
  t: { base: '#0c9a9f', ink: '#6fe9ea', mark: '#fff' },
  o: { base: '#e8681a', ink: '#ffb27a', mark: '#fff' },
  v: { base: '#7a45dd', ink: '#c5a8ff', mark: '#fff' },
};
const PAPER = '#fffaf0';
const NIGHT = '#17131f';

const burst = (n, a, b) => Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? b : a; const w = (Math.PI * i) / n - Math.PI / 2; return (r * Math.cos(w)).toFixed(1) + ' ' + (r * Math.sin(w)).toFixed(1); }).join('L');
// Formen um den Nullpunkt, etwa 36 groß.
const SHAPES = {
  r: '<circle r="35"/>',
  y: '<path d="M-6-41Q0-49 6-41L42 22Q46 32 35 33H-35Q-46 32-42 22Z"/>',
  g: '<rect x="-32" y="-32" width="64" height="64" rx="8"/>',
  b: '<path d="M-5-43Q0-48 5-43L38-5Q42 0 38 5L5 43Q0 48-5 43L-38 5Q-42 0-38-5Z"/>',
  p: '<path d="M0 41C-52 6-42-34-20-34C-8-34-2-27 0-20C2-27 8-34 20-34C42-34 52 6 0 41Z"/>',
  t: '<path d="M0-41L36-20V20L0 41L-36 20V-20Z" stroke-linejoin="round"/>',
  o: `<path d="M${burst(11, 42, 32)}Z"/>`,
  v: '<path d="M-31 36V-6A31 32 0 0 1 31-6V36Z"/>',
};
export const shapeSVG = (c, fill = 'currentColor') => `<svg viewBox="-48 -50 96 100" class="shp" aria-hidden="true"><g fill="${fill}">${SHAPES[c]}</g></svg>`;

const txt = (s, size, fill, y = 0, x = 0) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" dominant-baseline="central" class="n">${s}</text>`;
const ARROW = (k) => `<path d="M-15 9V-2A13 13 0 0 1 8-10M8-10L2-17M8-10L-1-5" transform="${k}" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
const skip = (k = 1) => `<g fill="none" stroke-width="${7 / k}" stroke-linecap="round" transform="scale(${k})"><circle r="17"/><path d="M-11 11L11-11"/></g>`;
const turnSign = (k = 1) => `<g transform="scale(${k})">${ARROW('translate(1 -4)')}${ARROW('rotate(180) translate(1 -4)')}</g>`;
const cards = (list) => list.map(([x, y, r, fill]) => `<rect x="-9" y="-13" width="18" height="26" rx="3.5" transform="translate(${x} ${y}) rotate(${r})" fill="${fill}" stroke-width="2.5"/>`).join('');
const people = (list) => list.map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="none"><circle cy="-8" r="7"/><path d="M-12 13Q-12 1 0 1Q12 1 12 13Z"/></g>`).join('');
// Kleiner Kartenwerfer: Kasten mit Schlitz und Knopf.
const MACHINE = '<g><path d="M-19 16V-3Q-19-10-12-10H12Q19-10 19-3V16Z" stroke="none"/><rect x="-11" y="-21" width="12" height="15" rx="2" transform="rotate(-14)" fill="none" stroke-width="3"/><rect x="0" y="-22" width="12" height="15" rx="2" transform="rotate(14)" fill="none" stroke-width="3"/></g>';

// Große Zeichen, alles in einer Farbe (ink) auf der Form (hole).
function glyph(y, ink, hole) {
  const g = (inner, extra = '') => `<g fill="${ink}" stroke="${ink}"${extra}>${inner}</g>`;
  if (/^\d$/.test(y)) return txt(y, 46, ink, 1) + (y === '6' || y === '9' ? `<rect x="-13" y="23" width="26" height="4.5" rx="2" fill="${ink}"/>` : '');
  switch (y) {
    case 'skip': case 'askip': return g(skip(1.12));
    case 'askip2': return g(`<g transform="translate(-9 -7)">${skip(0.72)}</g><g transform="translate(10 9)">${skip(0.72)}</g>`);
    case 'every': return g(`${people([[-15, 2, 0.62], [15, 2, 0.62], [0, -2, 0.8]])}<path d="M-22 18L22-18" stroke="${hole}" stroke-width="11"/><path d="M-22 18L22-18" stroke-width="5.5" stroke-linecap="round"/>`);
    case 'rev': case 'arev': return g(turnSign(1.02));
    case 'd1': return txt('+1', 34, ink); case 'd2': case 'ad2': case 'wd2': return txt('+2', 32, ink);
    case 'd4': case 'ad4': case 'wd4': return txt('+4', 32, ink); case 'd5': return txt('+5', 32, ink);
    case 'wd6': return txt('+6', 32, ink); case 'wd10': return txt('+10', 25, ink);
    case 'all': return `<g stroke="${hole}">${cards([[-11, 3, -24, ink], [0, -1, 0, ink], [11, 3, 24, ink]])}</g><path d="M-9 24H9M4 19L10 24L4 29" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'flip': return `<rect x="-22" y="-15" width="20" height="30" rx="4" fill="${ink}"/><rect x="3.5" y="-13.5" width="17" height="27" rx="3" fill="none" stroke="${ink}" stroke-width="3.5"/><path d="M-10-21Q0-29 11-21M12-27V-20H5" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'h2': return g(`<g transform="translate(0 -5) scale(.95)">${MACHINE}</g>`) + txt('2×', 19, hole, 0) + g('<path d="M-9 20H9" stroke-width="5" stroke-linecap="round"/>');
    case 'whit': return g(`<g transform="translate(0 0) scale(.95)">${MACHINE}</g><circle cx="0" cy="4" r="8" fill="${hole}" stroke="none"/><circle cx="0" cy="4" r="3.5" stroke="none"/>`);
    case 'wdc': return `<path d="M-17-5V15M0-14V15M17-5V15M-23 9L-17 16L-11 9M-6 9L0 16L6 9M11 9L17 16L23 9" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'wr4': return g(`<g transform="translate(0 -13)">${turnSign(0.55)}</g>`) + txt('+4', 25, ink, 13);
    case 'wroul': return g(`<circle r="19" fill="none" stroke-width="5"/><path d="M0-19V19M-19 0H19M-13-13L13 13M-13 13L13-13" stroke-width="3"/><circle r="7" stroke="${hole}" stroke-width="3"/>`);
    case 'wlc': return txt('?!', 34, ink);
    case 'wteam': return g(people([[-10, 0, 1], [11, 0, 1]]));
    case 'wt4': return g(`<g transform="translate(0 -12)">${people([[-8, 0, 0.72], [8, 0, 0.72]])}</g>`) + txt('+4', 24, ink, 14);
    case 'at2': return g('<circle r="21" fill="none" stroke-width="4.5"/><path d="M0-27V-17M0 27V17M-27 0H-17M27 0H17" stroke-width="4.5" stroke-linecap="round"/>') + txt('+2', 20, ink);
    case 'aswap': return `<g stroke="${hole}">${cards([[-9, 5, -14, ink], [9, 5, 14, ink]])}</g><path d="M-15-17H14M9-23L15-17L9-11" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
    default: return '';
  }
}

// Zeichen am linken Rand: kurz und groß.
const EDGE = { d1: '+1', d2: '+2', d4: '+4', d5: '+5', wd2: '+2', wd4: '+4', wd6: '+6', wd10: '+10', wr4: '+4', ad2: '+2', ad4: '+4', at2: '+2', wt4: '+4', wlc: '?!', h2: '2×', whit: '2×' };
function edge(y, col, hole) {
  const t = isNum('w:' + y) ? y : EDGE[y];
  if (t) return txt(t, t.length > 2 ? 14 : t.length > 1 ? 18 : 25, col, 0) + (y === '6' || y === '9' ? `<rect x="-6" y="11.5" width="12" height="2.6" rx="1.3" fill="${col}"/>` : '');
  return `<g transform="scale(.5)">${glyph(y, col, hole)}</g>`;
}

const four = (side) => (side ? DARK : LIGHT);
// Vier Formen für Joker, um die Mitte verteilt.
function quad(side, k = 0.5, d = 21) {
  const at = [[-d, -d * 1.35], [d, -d * 1.35], [-d, d * 1.35], [d, d * 1.35]];
  return four(side).map((c, i) => `<g transform="translate(${at[i][0]} ${at[i][1]}) scale(${k})" fill="${TONES[c].base}">${SHAPES[c]}</g>`).join('');
}

const cache = new Map();
// f: Kartenbild · side: 1 = dunkle Seite (nur Flip) · o: Bild der anderen Seite, klein am Fuß · hidden: verdeckt angesagt
export function cardSVG(f, { side = 0, o = '', color = '', mark = '' } = {}) {
  const key = f + side + o + color + mark;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = colorOf(f) || (side ? 'dark' : 'joker');
  const y = symOf(f);
  const T = TONES[c];
  const paper = side ? NIGHT : PAPER;
  let body;
  if (T) {
    const hole = side ? NIGHT : PAPER;
    body = `<rect x="5" y="5" width="90" height="142" rx="9" fill="${T.base}"/><g transform="translate(50 85) scale(${c === 'g' ? 1 : 1.08})"><g fill="${hole}" ${c === 't' ? `stroke="${hole}" stroke-width="4"` : ''}>${SHAPES[c]}</g><g transform="translate(0 ${c === 'y' ? 9 : c === 'p' ? -3 : 0})">${glyph(y, T.ink, hole)}</g></g>`
      + `<g transform="translate(21 22)">${edge(y, T.mark, T.base)}</g><g transform="translate(21 44) scale(.2)" fill="${T.mark}">${SHAPES[c]}</g><g transform="translate(81 131) scale(.21)" fill="${T.mark}">${SHAPES[c]}</g>`;
  } else {
    const bg = side ? '#2a2338' : '#26222e';
    const chosen = color && TONES[color];
    const hole = chosen ? (side ? NIGHT : PAPER) : '#fff';
    const ink = chosen ? TONES[color].ink : '#26222e';
    body = `<rect x="5" y="5" width="90" height="142" rx="9" fill="${chosen ? TONES[color].base : bg}"/>`
      + (chosen ? `<g transform="translate(50 84)"><g fill="${hole}">${SHAPES[color]}</g></g>` : `<g transform="translate(50 84)">${quad(side)}</g>`)
      + (y === 'w' || y === 'aw' ? (chosen ? '' : '<circle cx="50" cy="84" r="7" fill="#fff"/>') : `<g transform="translate(50 84)">${chosen ? '' : `<circle r="${y === 'wd10' ? 30 : 28}" fill="${hole}"/>`}${glyph(y, ink, hole)}</g>`)
      + `<g transform="translate(21 22)">${y === 'w' || y === 'aw' ? four(side).map((k, i) => `<g transform="translate(${i % 2 ? 6 : -6} ${i > 1 ? 7 : -5}) scale(.14)" fill="${chosen ? '#fff' : TONES[k].base}">${SHAPES[k]}</g>`).join('') : edge(y, '#fff', bg)}</g>`;
  }
  if (mark === 'lie') body += '<g transform="translate(18 134)"><path d="M-9-5Q0-9 9-5Q9 4 4 6Q0 3-4 6Q-9 4-9-5Z" fill="#fff" stroke="#26222e" stroke-width="1.6"/><circle cx="-4" cy="-1" r="1.8" fill="#26222e"/><circle cx="4" cy="-1" r="1.8" fill="#26222e"/></g>';
  if (mark === 'swap') body += '<g transform="translate(18 134)" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M-9-4H8M4-8L9-4L4 0M9 5H-8M-4 1L-9 5L-4 9"/></g>';
  if (o) {
    const oc = colorOf(o); const oy = symOf(o);
    const col = oc ? TONES[oc].base : side ? '#26222e' : '#2a2338';
    body += `<path d="M5 128H30A9 9 0 0 1 39 137V147H14A9 9 0 0 1 5 138Z" fill="${side ? PAPER : NIGHT}"/><g transform="translate(20.5 137.5)"><rect x="-11" y="-7" width="22" height="14" rx="3" fill="${col}"/><g transform="scale(.52)">${edge(oy === 'w' ? 'wroul' : oy, oc ? TONES[oc].mark : '#fff', col)}</g></g>`;
  }
  const out = `<svg viewBox="0 0 100 152" class="cs" aria-hidden="true"><rect width="100" height="152" rx="13" fill="${paper}"/>${body}</svg>`;
  if (cache.size > 900) cache.clear();
  cache.set(key, out);
  return out;
}

// Kleine Karte nur mit Zeichen und Farbform, für die sichtbare andere Seite bei Flip. Das Zeichen sitzt links,
// damit es auch lesbar bleibt, wenn die Karten überlappen.
export function miniSVG(f, side = 0) {
  const key = 'mini' + side + f;
  if (cache.has(key)) return cache.get(key);
  const c = colorOf(f); const T = TONES[c]; const y = symOf(f);
  const bg = T ? T.base : side ? '#2a2338' : '#26222e';
  const mark = y === 'w' ? `<g transform="translate(17 32)">${four(side).map((k, i) => `<g transform="translate(${i % 2 ? 7 : -7} ${i > 1 ? 9 : -9}) scale(.19)" fill="${TONES[k].base}">${SHAPES[k]}</g>`).join('')}</g>`
    : `<g transform="translate(17 ${T ? 23 : 32}) scale(${isNum(f) ? 1.15 : 0.98})">${edge(y, T ? T.mark : '#fff', bg)}</g>` + (T ? `<g transform="translate(17 48) scale(.19)" fill="${T.mark}">${SHAPES[c]}</g>` : '');
  const out = `<svg viewBox="0 0 46 64" class="cs" aria-hidden="true"><rect width="46" height="64" rx="8" fill="${side ? NIGHT : PAPER}"/><rect x="3" y="3" width="40" height="58" rx="5.5" fill="${bg}"/>${mark}</svg>`;
  cache.set(key, out);
  return out;
}

// Rückseite: die Formen der Farben als Muster, ohne Schriftzug.
export function backSVG(side = 0) {
  const key = 'back' + side;
  if (cache.has(key)) return cache.get(key);
  const cs = four(side);
  let p = '';
  for (let r = 0; r < 6; r++) for (let k = 0; k < 4; k++) { const c = cs[(k + r * 2 + (r > 2 ? 1 : 0)) % 4]; p += `<g transform="translate(${17 + k * 22} ${18 + r * 23.4}) scale(.17)" fill="${TONES[c].base}">${SHAPES[c]}</g>`; }
  const out = `<svg viewBox="0 0 100 152" class="cs" aria-hidden="true"><rect width="100" height="152" rx="13" fill="${PAPER}"/><rect x="5" y="5" width="90" height="142" rx="9" fill="#26222e"/>${p}</svg>`;
  cache.set(key, out);
  return out;
}

// Bei Flip zeigt der Rücken der hellen Seite dunkle Farben und umgekehrt.
export function flipBackSVG(side) {
  const key = 'fback' + side;
  if (cache.has(key)) return cache.get(key);
  const cs = side ? LIGHT : DARK;
  const out = `<svg viewBox="0 0 100 152" class="cs" aria-hidden="true"><rect width="100" height="152" rx="13" fill="${side ? PAPER : NIGHT}"/>${cs.map((c, i) => `<g><rect x="${5 + (i % 2) * 45}" y="${5 + (i > 1 ? 71 : 0)}" width="45" height="71" fill="${TONES[c].base}"/><g transform="translate(${27.5 + (i % 2) * 45} ${40.5 + (i > 1 ? 71 : 0)}) scale(.36)" fill="${side ? PAPER : NIGHT}">${SHAPES[c]}</g></g>`).join('')}<rect x="2.5" y="2.5" width="95" height="147" rx="11" fill="none" stroke="${side ? PAPER : NIGHT}" stroke-width="5"/></svg>`;
  cache.set(key, out);
  return out;
}

export const cardLabel = (f, color = '') => faceName(f) + (Object.hasOwn(COLOR_NAMES, color) ? ', Farbe ' + COLOR_NAMES[color] : '');
export const cardText = (f) => (isNum(f) ? 'Passt auf die gleiche Farbe oder die gleiche Zahl.' : SYMS[symOf(f)].text);
