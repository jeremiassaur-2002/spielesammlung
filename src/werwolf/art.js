// Bilder für Werwolf, alle selbst gezeichnet: Häuser, Himmel, Rollenbilder und kleine Zeichen.

const NACHT = '#141b38';
const DACH = ['#c9573c', '#5d7f9e', '#7a4d8c', '#3f8a63', '#8a5a34', '#c98a1f', '#a23b4d', '#3f6f8a'];
const WAND = ['#f0dcb8', '#e9e2d0', '#f3d9a6', '#dfe6e6', '#f3e6cf'];
const FORM = [
  (d) => `<path d="M-40-20 0-56 40-20Z" fill="${d}"/><rect x="14" y="-54" width="10" height="20" fill="${d}"/>`,
  (d, l) => `<path d="M-38-20-26-52H26L38-20Z" fill="${d}"/><circle cy="-36" r="6" fill="${l}"/>`,
  (d) => `<path d="M-38-20C-20-24-8-40 0-64 8-40 20-24 38-20Z" fill="${d}"/>`,
  (d, l) => `<path d="M-40-20Q-36-54 0-54T40-20Z" fill="${d}"/><path d="M-9-20v-14a9 9 0 0 1 18 0v14Z" fill="${d}"/><path d="M-5-24v-9a5 5 0 0 1 10 0v9Z" fill="${l}"/>`,
  (d) => `<path d="M-38-20 26-20 26-34 6-52H-22Z" fill="${d}"/><path d="M10-20V-46L23-64 36-46V-20Z" fill="${d}"/><path d="M23-64v-2" stroke="${d}" stroke-width="3"/>`,
];

// Farbe Richtung Nacht abdunkeln
const mix = (hex, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(NACHT.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

// Haus von Platz i. state: nacht, tot, wolf (Augen im Fenster, sieht nur das Rudel)
export function house(i, { nacht = false, tot = false, wolf = false } = {}) {
  const k = (nacht ? 0.42 : 0) + (tot ? 0.24 : 0); const c = (x) => mix(x, k); const rahmen = c('#4a3222');
  const dach = c(DACH[(i * 3) % 8]); const wand = c(WAND[(i * 2 + Math.floor(i / 5)) % 5]); const licht = tot ? '#2a2a33' : nacht ? '#ffd45e' : '#9fd0e6';
  const F = (x) => (wolf && x < 0
    ? `<rect x="${x - 9}" y="-12" width="18" height="18" rx="2" fill="#0c1020" stroke="${rahmen}" stroke-width="2.5"/><g fill="#ffd45e"><path d="M${x - 7}-4l6 2-5 2ZM${x + 7}-4l-6 2 5 2Z"/></g>`
    : `<rect x="${x - 9}" y="-12" width="18" height="18" rx="2" fill="${licht}" stroke="${rahmen}" stroke-width="2.5"/>${tot ? `<path d="M${x - 13}-8l26 10M${x - 13} 4l26-12" stroke="${c('#8a6a48')}" stroke-width="5" stroke-linecap="round"/>` : `<path d="M${x}-12v18" stroke="${rahmen}" stroke-width="2"/>`}`);
  return `<svg viewBox="-42 -68 84 96" aria-hidden="true"><rect x="-32" y="-22" width="64" height="50" fill="${wand}"/>${FORM[(i * 2 + Math.floor(i / 5)) % 5](dach, licht)}<path d="M-7 28V8a7 7 0 0 1 14 0v20Z" fill="${c('#5a3a22')}"/>${F(-20)}${F(20)}</svg>`;
}

const wolf = (c, s = 1) => `<g transform="scale(${s})"><path d="M-34 40C-36 18-26 4-12-6-10-20-4-30 6-42L4-54 14-46 30-62 27-44C26-34 22-28 18-22 20-6 18 10 20 40H8C8 28 4 22-2 20-10 24-14 30-14 40Z" fill="${c}"/><path d="M-34 40C-48 38-52 26-46 14-42 24-38 28-30 28Z" fill="${c}"/></g>`;
export const CLAW = '<svg viewBox="-34 -42 68 84" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"><path d="M-22-30Q-14 0-26 28M0-34Q8 0-4 32M22-30Q30 0 18 28"/></g><g fill="none" stroke="#d4202c" stroke-width="5.500" stroke-linecap="round"><path d="M-22-30Q-14 0-26 28M0-34Q8 0-4 32M22-30Q30 0 18 28"/></g></svg>';

// Himmel und Hügel füllen das ganze Bild und werden oben ausgerichtet.
export const SKY = {
  nacht: `<svg class="ww-himmel ww-n" viewBox="0 0 390 844" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><defs><linearGradient id="ww-gn" x2="0" y2="1"><stop stop-color="#0f1736"/><stop offset=".6" stop-color="#34508c"/></linearGradient></defs><rect width="390" height="844" fill="url(#ww-gn)"/><g fill="#fff"><circle cx="40" cy="98" r="1.800"/><circle cx="92" cy="150" r="1.300"/><circle cx="130" cy="92" r="1.500"/><circle cx="28" cy="210" r="1.500"/><circle cx="358" cy="96" r="1.500"/><circle cx="150" cy="190" r="1.200"/><circle cx="74" cy="262" r="1.200"/></g><circle cx="262" cy="156" r="78" fill="#ffe7a0"/><g fill="#f3d27c"><circle cx="294" cy="128" r="12"/><circle cx="308" cy="168" r="8"/><circle cx="230" cy="120" r="7"/></g><path d="M0 268C70 232 130 226 196 236S340 218 390 250V844H0Z" fill="#1d2f57"/><g transform="translate(262 206) scale(.92)">${wolf('#10182f')}</g><path d="M196 246q66-18 132 0v24H196Z" fill="#1d2f57"/><path d="M0 380C90 340 300 340 390 380V844H0Z" fill="#1a3a3f"/><path d="M0 520C100 490 290 490 390 520V844H0Z" fill="#142c33"/></svg>`,
  tag: '<svg class="ww-himmel ww-t" viewBox="0 0 390 844" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><defs><linearGradient id="ww-gt" x2="0" y2="1"><stop stop-color="#6fb4dc"/><stop offset=".5" stop-color="#ffe0a6"/></linearGradient></defs><rect width="390" height="844" fill="url(#ww-gt)"/><circle cx="84" cy="164" r="42" fill="#fff3c0"/><g fill="#fff" opacity=".9"><path d="M230 128q6-20 28-16 14-20 36-4 22-2 22 20Z"/><path d="M286 184q4-12 18-10 10-12 24-2 14 0 14 12Z"/></g><path d="M0 268C70 232 130 226 196 236S340 218 390 250V844H0Z" fill="#8fb46a"/><path d="M0 380C90 340 300 340 390 380V844H0Z" fill="#7aa64f"/><path d="M0 520C100 490 290 490 390 520V844H0Z" fill="#67923f"/></svg>',
};

// ---------- Rollenbilder (Fläche −100 … 100) ----------
const flasche = (x, y, f, s = 1, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M-9-34h18v16C9-10 26-2 26 18 26 34 14 42 0 42S-26 34-26 18C-26-2-9-10-9-18Z" fill="#e8f3f0" stroke="${NACHT}" stroke-width="5" stroke-linejoin="round"/><path d="M-22 12h44c2 16-8 26-22 26S-24 28-22 12Z" fill="${f}"/><rect x="-11" y="-46" width="22" height="14" rx="3" fill="#a9743f" stroke="${NACHT}" stroke-width="5"/><circle cx="-7" cy="23" r="4" fill="#fff" opacity=".7"/></g>`;
const BILD = {
  wolf: ['#26376d', `<circle cx="14" cy="-14" r="66" fill="#ffe7a0"/><g fill="#f3d27c"><circle cx="46" cy="-38" r="10"/><circle cx="54" cy="0" r="7"/><circle cx="-22" cy="-46" r="6"/></g><path d="M-100 66C-50 34 50 34 100 66V100H-100Z" fill="#142c33"/><g transform="translate(4 14)">${wolf('#0d1428', 1.12)}<path d="M12-50l7 3-6 3Z" fill="#ffd45e"/></g>`],
  seherin: ['#4a3578', `<path d="M-46 58h92l10 26H-56Z" fill="#c98a1f" stroke="${NACHT}" stroke-width="5" stroke-linejoin="round"/><circle cy="4" r="60" fill="#bfe6f5" stroke="${NACHT}" stroke-width="5"/><path d="M-44 6C-26-24 26-24 44 6 26 34-26 34-44 6Z" fill="#fff" stroke="${NACHT}" stroke-width="5" stroke-linejoin="round"/><circle cy="5" r="17" fill="#7a4d8c"/><circle cy="5" r="8" fill="${NACHT}"/><circle cx="6" cy="-2" r="4" fill="#fff"/><path d="M-34-30Q-24-44-8-46" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"/><g fill="#ffd45e"><path d="M-78-52l5 11 11 5-11 5-5 11-5-11-11-5 11-5ZM76-66l6 13 13 6-13 6-6 13-6-13-13-6 13-6Z"/></g>`],
  heiler: ['#2f6b54', `<path d="M0-78 58-56V-4C58 36 32 62 0 76-32 62-58 36-58-4V-56Z" fill="#f0dcb8" stroke="${NACHT}" stroke-width="6" stroke-linejoin="round"/><path d="M0-62 44-45V-4C44 26 26 46 0 59Z" fill="#dfc391"/><path d="M0 48V-30" stroke="#2f6b54" stroke-width="7" stroke-linecap="round"/><g fill="#3f8a63" stroke="#1f4a39" stroke-width="3" stroke-linejoin="round"><path d="M0-52C14-42 14-26 0-16-14-26-14-42 0-52Z"/><path d="M4 8C6-10 20-18 36-14 34 4 20 12 4 8ZM-4 8C-6-10-20-18-36-14-34 4-20 12-4 8Z"/><path d="M4 34C6 18 18 12 32 14 30 30 18 38 4 34ZM-4 34C-6 18-18 12-32 14-30 30-18 38-4 34Z"/></g>`],
  hexe: ['#5b2d63', `${flasche(-42, 34, '#59b36a', 0.95, -8)}${flasche(44, 36, '#d4202c', 0.95, 9)}<path d="M-70-12Q0-34 70-12 40 10 0 10T-70-12Z" fill="${NACHT}"/><path d="M-34-18C-24-46-22-70 14-90 10-74 22-66 30-60 22-58 26-40 36-18 14-26-12-26-34-18Z" fill="${NACHT}"/><path d="M-35-17C-12-27 14-27 37-17L33-30C12-38-12-38-31-29Z" fill="#ffd45e"/>`],
  jaeger: ['#6b4a1f', `<path d="M-58 26C-70-26-44-62-14-54 4-66 30-62 40-46 58-34 58-4 56 26Z" fill="#3f8a63" stroke="${NACHT}" stroke-width="6" stroke-linejoin="round"/><path d="M-12-52Q0-40 6-16" stroke="#2f6b54" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M-59 8H57L56 30H-58Z" fill="#a23b4d" stroke="${NACHT}" stroke-width="5" stroke-linejoin="round"/><path d="M-90 36C-60 18 60 18 90 36 70 62 34 66 0 66S-70 62-90 36Z" fill="#3f8a63" stroke="${NACHT}" stroke-width="6" stroke-linejoin="round"/><path d="M36 22C24-26 40-68 78-90 90-52 78-6 44 24Z" fill="#fff6df" stroke="${NACHT}" stroke-width="5" stroke-linejoin="round"/><path d="M41 20C44-20 56-52 74-78" stroke="#c98a1f" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M47-10l22-8M53-30l20-10M42-36l8 10" stroke="#c98a1f" stroke-width="3" stroke-linecap="round"/>`],
  amor: ['#a23b4d', `<path d="M-20-36C-52-70-92-52-94-30-80-34-74-32-72-26-84-24-90-16-90-8-76-14-68-10-64-4-74 0-78 8-76 16-60 8-46 8-34 8ZM20-36C52-70 92-52 94-30 80-34 74-32 72-26 84-24 90-16 90-8 76-14 68-10 64-4 74 0 78 8 76 16 60 8 46 8 34 8Z" fill="#fff6df" stroke="${NACHT}" stroke-width="5" stroke-linejoin="round"/><path d="M0 66C-44 36-56 12-50-12-44-36-14-38 0-14 14-38 44-36 50-12 56 12 44 36 0 66Z" fill="#ff6a6a" stroke="${NACHT}" stroke-width="6" stroke-linejoin="round"/><path d="M-66 52 62-34" stroke="${NACHT}" stroke-width="13" stroke-linecap="round"/><path d="M-66 52 62-34" stroke="#ffd45e" stroke-width="6" stroke-linecap="round"/><path d="M80-46 50-42 64-22Z" fill="#ffd45e" stroke="${NACHT}" stroke-width="5" stroke-linejoin="round"/>`],
  dorf: ['#4d7a3a', `<path d="M-100 58C-50 40 50 40 100 58V100H-100Z" fill="#3a5f2b"/><rect x="-46" y="-18" width="92" height="84" fill="#f0dcb8" stroke="${NACHT}" stroke-width="5"/><path d="M-64-14 0-72 64-14Z" fill="#c9573c" stroke="${NACHT}" stroke-width="5" stroke-linejoin="round"/><path d="M-12 66V34a12 12 0 0 1 24 0v32Z" fill="#5a3a22"/><g fill="#ffd45e" stroke="#4a3222" stroke-width="4"><rect x="-36" y="0" width="20" height="22" rx="2"/><rect x="16" y="0" width="20" height="22" rx="2"/></g><path d="M74 78V-8" stroke="#8a5a34" stroke-width="7" stroke-linecap="round"/><path d="M60-40v22a14 14 0 0 0 28 0v-22M74-44v34" fill="none" stroke="#dfe6e6" stroke-width="6" stroke-linecap="round"/>`],
  leiter: ['#33406b', `<path d="M0-40C-24-58-60-58-84-48V52C-60 42-24 42 0 60 24 42 60 42 84 52V-48C60-58 24-58 0-40Z" fill="#fff6df" stroke="${NACHT}" stroke-width="6" stroke-linejoin="round"/><path d="M0-40V60" stroke="${NACHT}" stroke-width="5"/><g stroke="#b9a37c" stroke-width="5" stroke-linecap="round"><path d="M-68-28q26-6 50 4M-68-8q26-6 50 4M-68 12q26-6 50 4M68 12q-26-6-50 4"/></g><g transform="translate(43 -18) scale(.42)">${wolf(NACHT)}</g>`],
};
export const portrait = (r, cls = 'ww-bildnis') => `<svg class="${cls}" viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="-100" y="-100" width="200" height="200" fill="${BILD[r][0]}"/>${BILD[r][1]}</svg>`;
// Kleines rundes Zeichen am Haus
export const badge = (r) => `<svg class="ww-rund" viewBox="-104 -104 208 208" aria-hidden="true"><clipPath id="ww-c"><circle r="96"/></clipPath><circle r="104" fill="#fff"/><g clip-path="url(#ww-c)"><rect x="-100" y="-100" width="200" height="200" fill="${BILD[r][0]}"/><g transform="scale(.86)">${BILD[r][1]}</g></g></svg>`;

const pin = (fill, inner) => `<svg class="ww-rund" viewBox="-16 -16 32 32" aria-hidden="true"><circle r="16" fill="#fff"/><circle r="13.500" fill="${fill}"/>${inner}</svg>`;
export const ICON = {
  menu: '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.500h16M3 11h16M3 16.500h16" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>',
  herz: pin('#d4202c', '<path d="M0 8C-7 3-8 0-7-3-6-6-2-6 0-3 2-6 6-6 7-3 8 0 7 3 0 8Z" fill="#fff"/>'),
  schild: pin('#2f6b54', '<path d="M0-8 6-5.500V0C6 4 3 6.500 0 8-3 6.500-6 4-6 0V-5.500Z" fill="#fff"/>'),
  blick: pin('#4a3578', '<path d="M-9 0C-5-6 5-6 9 0 5 6-5 6-9 0Z" fill="#fff"/><circle r="3.200" fill="#4a3578"/>'),
  gift: pin('#5b2d63', '<path d="M-2.500-8h5v4C2.500-2 7 0 7 4 7 7 4 8.500 0 8.500S-7 7-7 4C-7 0-2.500-2-2.500-4Z" fill="#fff"/><path d="M-5 3H5C5 6 3 6.500 0 6.500S-5 6-5 3Z" fill="#d4202c"/>'),
  heil: pin('#2f6b54', '<path d="M-2.500-8h5v4C2.500-2 7 0 7 4 7 7 4 8.500 0 8.500S-7 7-7 4C-7 0-2.500-2-2.500-4Z" fill="#fff"/><path d="M-5 3H5C5 6 3 6.500 0 6.500S-5 6-5 3Z" fill="#59b36a"/>'),
  verdacht: pin('#33406b', '<text y="6" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">?</text>'),
  ziel: pin('#6b4a1f', '<circle r="6.500" fill="none" stroke="#fff" stroke-width="2"/><path d="M0-10v6M0 10V4M-10 0h6M10 0H4" stroke="#fff" stroke-width="2"/>'),
};
