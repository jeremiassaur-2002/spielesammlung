// Planetensiedler: alle Zeichnungen als SVG-Text. Der Planet wird mit Radius 1000 geliefert und hier auf R gezeichnet.
import { graph, RADIUS } from './planet.js';

export const INK = '#1d1743';
export const R = 170; // Radius des Planeten auf dem Bildschirm (viewBox 390 breit)
export const ORBIT = 184;
export const K = R / RADIUS;
// Eine Farbe je Sitzplatz, für alle am Tisch gleich
export const SEATS = ['#ff5470', '#ffffff', '#ffd02e', '#3fd0ff', '#8be04e', '#ff9a3c'];
export const SEAT_NAMES = ['Rot', 'Weiß', 'Gelb', 'Blau', 'Grün', 'Orange'];
export const LAND = ['#c5e9f6', '#69bd93', '#f2c96f', '#d47a59', '#bda4ee'];
const POLE = '#7d759c';

const f1 = (x) => Math.round(x * 10) / 10;
export const px = (p) => [f1(p[0] * K), f1(p[1] * K)];

// ---------- Rohstoffe ----------
const RES_ART = [
  '<path d="M0-9V9M-8-4.5 8 4.5M8-4.5-8 4.5" stroke="#1f6f94" stroke-width="2.6" stroke-linecap="round"/>',
  '<path d="M-5 9C-9 2-1 0-5-8M4 9C0 2 9 0 4-8" stroke="#12502f" stroke-width="3" fill="none" stroke-linecap="round"/>',
  '<path d="M-10 4Q-4-6 2 3T11 2M-7 9Q0 3 8 8" stroke="#8a5a08" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
  '<path d="M-9 7-5-5 2-8 9-1 7 8Z" fill="#6b2712"/><path d="M-5-5 0 1 9-1M0 1-2 8" stroke="#d47a59" stroke-width="1.6" fill="none"/>',
  '<path d="M0-10 7-3 0 10-7-3Z" fill="#53309a"/><path d="M-7-3H7M0-10-2-3 0 10" stroke="#bda4ee" stroke-width="1.5" fill="none"/>',
];
export const resSVG = (r) => `<svg class="ri" viewBox="-12 -12 24 24" aria-hidden="true">${RES_ART[r]}</svg>`;
// Kleine runde Plakette mit Farbe, für Kosten und Angebote
export const chipSVG = (r) => `<svg class="rc" viewBox="-14 -14 28 28" aria-hidden="true"><circle r="13" fill="${LAND[r]}" stroke="${INK}" stroke-width="2"/><g transform="scale(.82)">${RES_ART[r]}</g></svg>`;

// ---------- Bauten ----------
const DOME = (c) => `<path d="M-10 7V1a10 10 0 0 1 20 0V7Z" fill="${c}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-2.5 6V2h5V6Z" fill="${INK}"/>`;
const STATION = (c) => `<path d="M-13 9V0a8 8 0 0 1 8-8V-14a5.5 5.5 0 0 1 11 0V-4a7 7 0 0 1 7 7V9Z" fill="${c}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-8 4h3M-1-12h3M-1-6h3M5 4h3" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
export const home = (level, seat) => (level === 2 ? STATION : DOME)(SEATS[seat]);
export const homeSVG = (level, seat) => `<svg class="hs" viewBox="-15 -21 30 32" aria-hidden="true">${home(level, seat)}</svg>`;
export const tunnelSVG = (seat) => `<svg class="hs" viewBox="-15 -21 30 32" aria-hidden="true"><path d="M-10 3 10-13" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M-10 3 10-13" stroke="${SEATS[seat]}" stroke-width="6" stroke-linecap="round"/></svg>`;
export const digSVG = '<svg class="hs" viewBox="-15 -21 30 32" aria-hidden="true"><path d="M-12 8Q0-2 12 8Z" fill="#d47a59" stroke="#1d1743" stroke-width="2.5" stroke-linejoin="round"/><path d="M9-17-3 1" stroke="#1d1743" stroke-width="3.5" stroke-linecap="round"/><path d="M-7 5-8-3 1 2Z" fill="#fff" stroke="#1d1743" stroke-width="2.5" stroke-linejoin="round"/></svg>';
export function segment(b, e, scale = 1) {
  const [p, q] = b.edges[e].map((k) => b.nodes[k].map((x) => x * K));
  const t = 0.13;
  return { d: `M${f1(p[0] + (q[0] - p[0]) * t)} ${f1(p[1] + (q[1] - p[1]) * t)}L${f1(q[0] + (p[0] - q[0]) * t)} ${f1(q[1] + (p[1] - q[1]) * t)}`, w: 10.5 * scale, mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] };
}
export function road(b, e, seat, scale) {
  const s = segment(b, e, scale);
  return `<path d="${s.d}" stroke="${INK}" stroke-width="${f1(s.w)}"/><path d="${s.d}" stroke="${SEATS[seat]}" stroke-width="${f1(s.w * 0.59)}"/>`;
}

// ---------- Planet ----------
export const sizeOf = (b) => (b.cells.length > 30 ? 0.84 : 1);
export function cellPath(b, c) {
  const { n } = b.cells[c]; const g = graph(b);
  return n.map((k, i) => {
    const q = n[(i + 1) % n.length];
    const rim = g.nodeEdges[k].some((e) => g.edgeRim[e] && b.edges[e].includes(q));
    return `${i ? '' : 'M' + px(b.nodes[k]).join(' ')}${rim ? `A${R} ${R} 0 0 1 ` : 'L'}${px(b.nodes[q]).join(' ')}`;
  }).join('') + 'Z';
}
export function land(b) {
  const q = sizeOf(b);
  const cells = b.cells.map((c, i) => `<path class="cell" data-c="${i}" d="${cellPath(b, i)}" fill="${c.res < 0 ? POLE : LAND[c.res]}"/>`).join('');
  const signs = b.cells.map((c, i) => {
    if (c.res < 0) return '';
    const [x, y] = px([c.x, c.y]); const hot = c.num === 6 || c.num === 8;
    return `<g class="sign" data-s="${i}" transform="translate(${x} ${y}) scale(${q})"><g transform="translate(0 -12)">${RES_ART[c.res]}</g><rect x="${hot ? -14 : -12}" y="${hot ? 1 : 2}" width="${hot ? 28 : 24}" height="${hot ? 22 : 20}" rx="${hot ? 11 : 10}" fill="${hot ? INK : '#fff'}"/><text y="17.5" text-anchor="middle" font-size="${hot ? 18 : 16}" fill="${hot ? '#fff' : INK}">${c.num}</text></g>`;
  }).join('');
  return `<circle r="${R + 5}" fill="${INK}"/><g stroke="${INK}" stroke-width="4" stroke-linejoin="round">${cells}</g><circle r="${R}" fill="url(#planet-shade)" pointer-events="none"/>${signs}`;
}
export const swirl = (b, cell, cls = '') => {
  const c = b.cells[cell]; const [x, y] = px([c.x, c.y]);
  return `<g class="swirl ${cls}" transform="translate(${x} ${y}) scale(${sizeOf(b)})">${c.res < 0 ? '' : `<circle r="24" fill="${POLE}" stroke="${INK}" stroke-width="2.5" opacity=".93"/>`}<g class="spin"><path d="M-2 0a4 4 0 1 1 5 5C-6 9-14 2-11-7S4-20 13-13 22 8 14 15" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g></g>`;
};
// Der Frachter fliegt außen herum; Winkel in Grad, 0 ist rechts.
export const shipAngle = (b, i) => { const c = b.cells[b.rim[i]]; return Math.atan2(c.y, c.x) * 180 / Math.PI; };
export const SHIP = `<path class="beam" d="M-3-5-22-15V15L-3 5Z" fill="#ffd02e" opacity=".5"/><g transform="rotate(90)"><path d="M-13-4h17l8 6-4 6h-21Z" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-10-4v-5h6v5M-3-4v-5h6v5" fill="#ffd02e" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M-14 0l-6 2 6 3" fill="#ff9a3c" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/></g>`;
export const SKY = `<defs><radialGradient id="planet-shade" cx="42%" cy="38%" r="62%"><stop offset=".62" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity=".34"/></radialGradient></defs><g fill="#fff"><circle cx="-184" cy="-172" r="1.8"/><circle cx="-158" cy="-190" r="1.2"/><circle cx="176" cy="-166" r="2"/><circle cx="188" cy="-120" r="1.2"/><circle cx="-189" cy="140" r="1.5"/><circle cx="172" cy="182" r="1.8"/><circle cx="-150" cy="190" r="1.2"/><circle cx="150" cy="-194" r="1.1"/></g>`;

// ---------- Fundkarten ----------
const CARD_ART = {
  wind: '<g fill="none" stroke="#1d1743" stroke-width="4" stroke-linecap="round"><path d="M-20-8H6a7 7 0 1 0-7-7M-24 2H14a8 8 0 1 1-8 8M-16 12H-4a6 6 0 1 1-6 6"/></g>',
  nacht: '<path d="M8-20A20 20 0 1 0 20 8 16 16 0 0 1 8-20Z" fill="#ffd02e" stroke="#1d1743" stroke-width="3" stroke-linejoin="round"/><circle cx="16" cy="-14" r="2.5" fill="#1d1743"/>',
  kapsel: '<path d="M-12-20Q0-30 12-20M-12-20-6-6M12-20 6-6" fill="none" stroke="#1d1743" stroke-width="3"/><path d="M-12-20Q0-34 12-20Q6-16 0-20-6-16-12-20Z" fill="#ff9a3c" stroke="#1d1743" stroke-width="3" stroke-linejoin="round"/><path d="M-11 18-7-6H7l4 24Z" fill="#fff" stroke="#1d1743" stroke-width="3" stroke-linejoin="round"/><circle cy="5" r="4" fill="#3fd0ff" stroke="#1d1743" stroke-width="2.5"/>',
  funk: '<path d="M-9 20 0-4 9 20M-6 11H6" fill="none" stroke="#1d1743" stroke-width="3.5" stroke-linecap="round"/><circle cy="-8" r="5" fill="#ff5470" stroke="#1d1743" stroke-width="3"/><path d="M-11-19a15 15 0 0 0 0 22M11-19a15 15 0 0 1 0 22M-19-25a24 24 0 0 0 0 34M19-25a24 24 0 0 1 0 34" fill="none" stroke="#1d1743" stroke-width="3" stroke-linecap="round"/>',
  hilfe: '<g stroke="#1d1743" stroke-width="3" stroke-linejoin="round"><path d="M-22 16V4a9 9 0 0 1 18 0v12Z" fill="#3fd0ff"/><path d="M4 16V4a9 9 0 0 1 18 0v12Z" fill="#8be04e"/></g><path d="M-10-18Q0-28 10-18M10-18l-1-7M10-18l-7 1" fill="none" stroke="#1d1743" stroke-width="3" stroke-linecap="round"/>',
  kiste: '<path d="M-20-6h40V18h-40Z" fill="#f2c96f" stroke="#1d1743" stroke-width="3" stroke-linejoin="round"/><path d="M-20-6-13-17h26l7 11M-20 4h40M-5 0H5v8H-5Z" fill="#fff" stroke="#1d1743" stroke-width="3" stroke-linejoin="round"/>',
  bohrer: '<path d="M-10-20h20V-4H-10Z" fill="#8be04e" stroke="#1d1743" stroke-width="3" stroke-linejoin="round"/><path d="M-10-4h20L0 24Z" fill="#fff" stroke="#1d1743" stroke-width="3" stroke-linejoin="round"/><path d="M-7 4 8 0M-4 12 5 9" stroke="#1d1743" stroke-width="3"/>',
  fossil: '<circle r="20" fill="#f2c96f" stroke="#1d1743" stroke-width="3"/><path d="M0 1a3 3 0 1 1 4 3C-3 8-10 2-8-6S3-15 10-9 16 6 9 12-9 16-14 9" fill="none" stroke="#1d1743" stroke-width="3" stroke-linecap="round"/>',
};
export const cardSVG = (k) => `<svg class="ci" viewBox="-30 -32 60 60" aria-hidden="true">${CARD_ART[k] || ''}</svg>`;

// ---------- Kleine Zeichen ----------
const line = (d, w = 2.4) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const ICON = {
  menu: line('M4 7h16M4 12h16M4 17h16'),
  rules: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 9a3.5 3.5 0 1 1 5 3.200c-1 .5-1.5 1.1-1.5 2.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="18.6" r="1.6" fill="currentColor"/></svg>',
  flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M6 4h13l-3.5 4.500L19 13H6Z" fill="#ffd02e" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  cards: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="11" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.2" transform="rotate(-10 8 13)"/><rect x="10" y="4" width="11" height="15" rx="2.5" fill="#ffd02e" stroke="currentColor" stroke-width="2.2" transform="rotate(8 15 11)"/></svg>',
  zoom: line('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 20.5 20.500M10.5 7.800v5.400M7.8 10.500h5.4'),
  whole: line('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 20.5 20.500M7.8 10.500h5.4'),
  box: '<svg class="mi" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 5 8 2l6 3v6l-6 3-6-3Z M2 5l6 3 6-3M8 8v6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  card: '<svg class="mi" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="1.5" width="9" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M6 6h4M6 9h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
};
