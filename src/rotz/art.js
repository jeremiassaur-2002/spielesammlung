// Kinder, Zeichen der Eigenschaften, Requisiten. Alles selbst gezeichnet, passend zum Entwurf.
import { esc } from './text.js';

export const INK = '#33200a';
const DARK = '#2b1a12';
export const COLORS = { k: '#d23b2a', c: '#1e6fa8', f: '#7a3aa0', t: '#2c7a4b' };
const SIGN = {
  k: '<path d="M-7-3h4l6-5V8L-3 3h-4Z" fill="#fff"/><path d="M6-4q3 4 0 8" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>',
  c: '<path d="M-8-1q3-7 7-1t7-1M-8 5q3-7 7-1t7-1" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  f: '<path d="M-8-4h16" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/><path d="M-4.5-2.5h9V3a4.500 4.500 0 0 1-9 0Z" fill="#fff"/><path d="M0-2v5" stroke="#7a3aa0" stroke-width="1.8" stroke-linecap="round"/>',
  t: '<path d="M-6-1h9M-6-1v-4M-2.500-1v-5.500M1-1v-5.500M4.500-1v-4M-6-1c0 5 2 8 5.500 8s5-3 5-8" fill="#fff" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
};
export const sign = (t, cls = 'rz-sign') => `<svg class="${cls}" viewBox="-13 -13 26 26" aria-hidden="true"><circle r="13" fill="${COLORS[t]}"/>${SIGN[t]}</svg>`;
export const medal = (cls = 'rz-medal') => `<svg class="${cls}" viewBox="0 0 24 28" aria-hidden="true"><path d="M7 14 4 27l8-4 8 4-3-13Z" fill="#b3261e"/><circle cx="12" cy="10" r="9.500" fill="#fffaf0" stroke="${INK}" stroke-width="2"/><path d="m12 4.500 1.700 3.500 3.800.5-2.800 2.700.7 3.800L12 13.200 8.600 15l.7-3.800L6.500 8.500l3.800-.5Z" fill="#d9860b"/></svg>`;
export const ICON = {
  menu: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.500h16M3 11h16M3 16.500h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  dice: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 0 1 14-4.500M20 13a8 8 0 0 1-14 4.500" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/><path d="M19 2v5.500h-5.500M5 22v-5.500h5.500" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const HAIR = {
  horn: (h) => `<path d="M46 92C40 52 62 34 78 36 66 26 60 14 62 4c12 6 22 16 28 28q10-3 20 0C116 20 126 10 138 4c2 10-4 22-16 32 18 0 38 20 32 56-8-18-20-26-30-28-16 8-44 8-54 2-10 4-18 12-24 26Z" fill="${h}"/>`,
  zopf: (h) => `<path d="M44 98C38 50 66 30 100 30s62 20 56 68c-6-20-16-32-28-36-20 8-46 6-58-2-12 6-20 18-26 38Z" fill="${h}"/><path d="M42 74C22 62 14 70 6 58c-2 18 8 34 32 34ZM158 74c20-12 28-4 36-16 2 18-8 34-32 34Z" fill="${h}"/><circle cx="42" cy="80" r="7" fill="#e0362c"/><circle cx="158" cy="80" r="7" fill="#e0362c"/>`,
  topf: (h) => `<path d="M42 104C34 48 66 26 100 26s66 22 58 78l-10-2c0-12-2-20-6-26-28 6-56 6-84 0-4 6-6 14-6 26Z" fill="${h}"/>`,
  iro: (h) => `<path d="M84 42C80 24 84 8 78-4c14 4 18 4 22-2 4 6 10 6 22 2-6 12-2 28-6 46Z" fill="${h}"/><path d="M50 84c2-26 20-44 50-44s48 18 50 44c-10-18-24-30-50-30s-40 12-50 30Z" fill="${h}" opacity=".35"/>`,
  locken: (h) => `<g fill="${h}"><circle cx="50" cy="80" r="17"/><circle cx="54" cy="56" r="19"/><circle cx="76" cy="38" r="20"/><circle cx="102" cy="32" r="21"/><circle cx="128" cy="40" r="20"/><circle cx="147" cy="58" r="18"/><circle cx="151" cy="81" r="16"/><path d="M56 78q44-34 88 0l-6-32H62Z"/></g>`,
  dutt: (h) => `<circle cx="100" cy="14" r="20" fill="${h}"/><path d="M86 28h28" stroke="#ffd23c" stroke-width="7" stroke-linecap="round"/><path d="M44 100C36 50 64 28 100 28s64 22 56 72c-4-24-22-40-56-40S50 76 44 100Z" fill="${h}"/>`,
  kappe: (h) => `<path d="M46 98c-2-10-1-18 2-24h104c3 6 4 14 2 24-4-8-8-12-12-14H58c-4 2-8 6-12 14Z" fill="${h}"/><path d="M44 78c0-34 24-52 56-52s56 18 56 52q-56-16-112 0Z" fill="#1f63c4"/><path d="M44 78q-22 0-28 12 18 6 40-4Z" fill="#164a94"/><circle cx="100" cy="27" r="5" fill="#ffd23c"/>`,
  tolle: (h) => `<path d="M46 96C38 60 54 40 74 38 72 18 100 4 136 14c-10 2-12 6-12 12 22 4 36 28 30 70-6-16-12-26-20-32-26 6-54 0-68-8-10 8-16 20-20 40Z" fill="${h}"/>`,
};
const MOUTH = {
  tongue: `<path d="M74 134q26 18 52 0" fill="none" stroke="${DARK}" stroke-width="5" stroke-linecap="round"/><path d="M94 143h22v10a11 11 0 0 1-22 0Z" fill="#e4576b"/><path d="M105 144v10" stroke="#b03348" stroke-width="3" stroke-linecap="round"/>`,
  grin: `<path d="M70 130q30 6 60 0-4 28-30 28t-30-28Z" fill="${DARK}"/><path d="M76 132h11v10H77ZM100 133h12v10h-12ZM114 133h10l-3 9h-7Z" fill="#fff"/>`,
  schrei: `<ellipse cx="100" cy="143" rx="20" ry="17" fill="${DARK}"/><path d="M86 152q14-12 28 0-6 8-14 8t-14-8Z" fill="#e4576b"/><path d="M88 130h24v5H88Z" fill="#fff"/>`,
  schief: `<path d="M80 146q24-2 44-16" fill="none" stroke="${DARK}" stroke-width="5" stroke-linecap="round"/><path d="M118 126q8 0 9 8" fill="none" stroke="${DARK}" stroke-width="4" stroke-linecap="round"/>`,
  brav: `<path d="M84 140q16 9 32 0" fill="none" stroke="${DARK}" stroke-width="5" stroke-linecap="round"/>`,
};
const dots = (c, list) => `<g fill="${c}">${list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.500"/>`).join('')}</g>`;
const FRECK = dots('#c9814e', [[64, 122], [72, 127], [62, 131], [136, 122], [128, 127], [138, 131]]);
const PLAST = '<g transform="rotate(-24 134 74)"><rect x="118" y="67" width="32" height="13" rx="6" fill="#f3e3c3"/><rect x="128" y="67" width="12" height="13" fill="#dcc393"/></g>';
const GLASS = `<g fill="none" stroke="${INK}" stroke-width="4.500"><circle cx="78" cy="102" r="18"/><circle cx="122" cy="102" r="18"/><path d="M96 100q4-3 8 0M60 98l-12-4M140 98l12-4"/></g>`;
const LOOK = [
  { skin: '#f6c79c', hair: '#a8321a', shirt: '#1f3f8f', style: 'horn', mouth: 'tongue', extra: FRECK },
  { skin: '#e2a878', hair: '#3a241a', shirt: '#8a2f6b', style: 'zopf', mouth: 'grin' },
  { skin: '#f7d3b0', hair: '#c98a12', shirt: '#276b52', style: 'topf', mouth: 'schief' },
  { skin: '#9c6240', hair: '#17806f', shirt: '#b3261e', style: 'iro', mouth: 'schrei' },
  { skin: '#7a4a2e', hair: '#241712', shirt: '#d9660d', style: 'locken', mouth: 'grin' },
  { skin: '#f1bf92', hair: '#5b3a8c', shirt: '#2b2b2b', style: 'dutt', mouth: 'schief', extra: GLASS },
  { skin: '#c98a5c', hair: '#2b1a12', shirt: '#7a8f1c', style: 'kappe', mouth: 'tongue' },
  { skin: '#fadcc0', hair: '#e8c46a', shirt: '#3c6fa0', style: 'tolle', mouth: 'schrei', extra: FRECK },
];
// Was ein Kind in welchem Alter trägt: Lätzchen, Schulranzen, Pflaster, Kopfhörer.
const WEAR = [
  '<path d="M70 170q30 16 60 0l4 30H66Z" fill="#fff"/><path d="M84 186q5-6 9 0t9 0" fill="none" stroke="#e07a1f" stroke-width="5" stroke-linecap="round"/><circle cx="116" cy="190" r="4" fill="#5a9a3a"/>',
  '<path d="M62 168v38M138 168v38" stroke="#d23b2a" stroke-width="11"/><path d="M57 188h10M133 188h10" stroke="#ffd23c" stroke-width="5"/>',
  '<path d="M44 186h112" stroke="#fff" stroke-width="7" opacity=".55"/>',
  '<path d="M64 172q36 26 72 0" fill="none" stroke="#1c1c1c" stroke-width="7"/><rect x="52" y="162" width="18" height="24" rx="8" fill="#1c1c1c"/><rect x="130" y="162" width="18" height="24" rx="8" fill="#1c1c1c"/>',
];
const FACE = ['<g fill="#e8705a" opacity=".4"><circle cx="64" cy="124" r="9"/><circle cx="136" cy="124" r="9"/></g>', '', PLAST, dots('#d4574a', [[70, 128], [132, 126], [92, 78], [126, 133]])];
const HALO = '<ellipse cx="100" cy="6" rx="34" ry="8" fill="none" stroke="#fff6c9" stroke-width="7"/>';

// look: Gesicht 0 … 7, age: Alter 0 … 3, good: gerade (oder insgesamt) brav.
export function kid(look, age = 2, good = false) {
  const l = LOOK[look] || LOOK[0]; const s = l.skin;
  const brows = good ? 'M64 82q12-6 24 0M112 82q12-6 24 0' : 'M62 84 90 92M138 84 110 92';
  return `<path d="M36 206c0-32 26-42 64-42s64 10 64 42Z" fill="${l.shirt}"/><path d="M84 150h32v18a16 14 0 0 1-32 0Z" fill="${s}"/>${WEAR[age] || ''}<circle cx="46" cy="108" r="13" fill="${s}"/><circle cx="154" cy="108" r="13" fill="${s}"/><path d="M46 96C46 58 68 44 100 44s54 14 54 52-22 68-54 68S46 134 46 96Z" fill="${s}"/><ellipse cx="78" cy="102" rx="11" ry="13" fill="#fff"/><ellipse cx="122" cy="102" rx="11" ry="13" fill="#fff"/><circle cx="81" cy="104" r="5.500" fill="${DARK}"/><circle cx="119" cy="104" r="5.500" fill="${DARK}"/><path d="${brows}" fill="none" stroke="${DARK}" stroke-width="6" stroke-linecap="round"/><path d="M95 116q5 5 10 0" fill="none" stroke="${DARK}" stroke-width="3.500" stroke-linecap="round"/>${MOUTH[good ? 'brav' : l.mouth]}${HAIR[l.style](l.hair)}${l.extra || ''}${FACE[age] || ''}${good ? HALO : ''}`;
}
export const kidSVG = (look, age, good, label = '', cls = 'rz-kid') => `<svg class="${cls}" viewBox="0 -8 200 208" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${kid(look, age, good)}</svg>`;

// Was im Zimmer herumliegt.
const PROPS = [
  '<g transform="translate(0 -4)"><rect x="-34" y="-12" width="26" height="26" rx="4" fill="#d23b2a"/><rect x="-5" y="-12" width="26" height="26" rx="4" fill="#1e6fa8"/><rect x="-20" y="-39" width="26" height="26" rx="4" fill="#ffd23c" transform="rotate(-7 -7 -26)"/></g>',
  '<path d="M-30 14V-18q0-14 14-14h30q14 0 14 14V14Z" fill="#1e6fa8"/><rect x="-22" y="-8" width="42" height="22" rx="5" fill="#ffd23c"/><path d="M-10-32q9-14 18 0" fill="none" stroke="#33200a" stroke-width="5"/><rect x="-6" y="-12" width="10" height="9" rx="2" fill="#33200a"/>',
  '<rect x="-30" y="-8" width="58" height="16" rx="7" fill="#2b2b2b"/><circle cx="-18" cy="10" r="7" fill="#d23b2a"/><circle cx="16" cy="10" r="7" fill="#d23b2a"/>',
  '<rect x="-26" y="-46" width="52" height="60" rx="6" fill="#2b2b2b"/><circle cx="0" cy="-8" r="16" fill="#6b6b6b"/><circle cx="0" cy="-8" r="6" fill="#2b2b2b"/><circle cx="0" cy="-34" r="6" fill="#6b6b6b"/>',
];
export const roomSVG = (age) => `<svg class="rz-room" viewBox="0 0 390 372" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 0h390v372H0Z" fill="#ef9f1c"/><g stroke="#f7b53d" stroke-width="10">${Array.from({ length: 14 }, (_, i) => `<path d="M${i * 30 + 4} 0v312"/>`).join('')}</g><rect y="312" width="390" height="60" fill="#8f5420"/><path d="M0 316h390" stroke="#c97f3a" stroke-width="8"/><g transform="translate(300 326) ${age === 2 ? 'rotate(8)' : ''}">${PROPS[age] || ''}</g></svg>`;
