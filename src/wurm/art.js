// Zeichnungen: die Vorratskammer unter der Wiese, Teller mit Würmern, Tiere und der Wurm-Würfel. Eigene Grafik, alles SVG.
import { dieSVG } from '../ui/dice.js';
import { PLATES, WORM, wormsIn } from './rules.js';

export const INK = '#2c160c';
const PINK = '#f58f8f';
const LINE = '#9c3a47';

// ---------- Würmer ----------
// Ein Wurm, der sich nach oben reckt: Fuß bei x/y, h hoch, Kopf mit zwei Augen. dir: wohin er sich zuerst biegt.
const worm = (x, y, h, dir = 1, w = 7) => {
  const b = 5 * dir; const d = `M${x} ${y}q${b} ${-h * 0.2} 0 ${-h * 0.42}t0 ${-h * 0.42}`; const t = y - h * 0.84;
  return `<path d="${d}" fill="none" stroke="${LINE}" stroke-width="${w + 2.4}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${PINK}" stroke-width="${w}" stroke-linecap="round"/><circle cx="${x - 1.9}" cy="${t - 0.6}" r="1.15" fill="${INK}"/><circle cx="${x + 1.9}" cy="${t - 0.6}" r="1.15" fill="${INK}"/>`;
};
const SPOTS = {
  1: [[0, 32, 1]], 2: [[-7, 27, -1], [7, 32, 1]], 3: [[0, 34, 1], [-11, 26, -1], [11, 28, 1]], 4: [[-5, 35, -1], [6, 31, 1], [-14, 24, -1], [14.5, 25, 1]],
};
// Ein Teller mit Schild: Fuß bei 0/0, etwa 42 breit und 60 hoch. Darauf stehen so viele Würmer, wie er wert ist.
const TAG = (plate, bg, ink) => `<path d="M-14.5-17.5h29a3 3 0 0 1 3 3V-3a3 3 0 0 1-3 3h-29a3 3 0 0 1-3-3v-11.5a3 3 0 0 1 3-3Z" fill="${bg}" stroke="${INK}" stroke-width="1.8"/><text y="-3" text-anchor="middle" font-size="16" fill="${ink}">${plate}</text>`;
export function plateG(plate, { shut = false } = {}) {
  if (shut) return `<g class="wm-shut"><path d="M-17-23a17 17 0 0 1 34 0Z" fill="#8d8378" stroke="${INK}" stroke-width="2"/><circle cy="-42.5" r="3.5" fill="#8d8378" stroke="${INK}" stroke-width="2"/><path d="M-11-27a11 11 0 0 1 7-9" fill="none" stroke="#c4bbb0" stroke-width="2.5" stroke-linecap="round"/><rect x="-20" y="-24.5" width="40" height="5" rx="2.5" fill="#a79c8f" stroke="${INK}" stroke-width="1.8"/>${TAG(plate, '#5a3a28', '#c9a98f')}</g>`;
  return `<g><ellipse cy="-23" rx="20" ry="5" fill="#dfe9ee" stroke="${INK}" stroke-width="1.8"/>${SPOTS[wormsIn(plate)].map(([x, h, d]) => worm(x, -24, h, d)).join('')}<path d="M-20-23.5Q-17-16.5 0-16.5T20-23.5Q14-19 0-19T-20-23.5Z" fill="#fff" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>${TAG(plate, '#fff6dd', INK)}</g>`;
}
export const plateSVG = (plate) => `<svg class="wm-plate" viewBox="-22 -61 44 63" aria-hidden="true">${plateG(plate)}</svg>`;

// ---------- Würfel ----------
const CURL = 'M-13 9Q-16-3-7-3T1 4 9 5 11-9';
const FACE = `<path d="${CURL}" fill="none" stroke="${LINE}" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"/><path d="${CURL}" fill="none" stroke="${PINK}" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8.8" cy="-10" r="1.5" fill="${INK}"/><circle cx="13.2" cy="-10" r="1.5" fill="${INK}"/>`;
export const die = (n) => dieSVG(n, { bg: '#fff', ink: INK, face: n === WORM ? FACE : null }).replace('Würfel 6', 'Wurm');

// ---------- Tiere ----------
// Jeder Platz ist ein anderes Tier, alle mögen Würmer. Rahmen: 60 breit, 54 hoch, Mitte bei 0/0.
const S = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
const eyes = (x, y, r = 2.6) => `<circle cx="${-x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/>`;
const white = (x, y, r = 5) => `<circle cx="${-x}" cy="${y}" r="${r}" fill="#fff" ${S}/><circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${S}/>${eyes(x, y, r * 0.45)}`;
const ANIMALS = [
  // Maulwurf mit Stirnlampe
  `<path d="M-21 25V2a21 23 0 0 1 42 0v23Z" fill="#5b5470" ${S}/><path d="M-20.5-6Q0-14 20.5-6l-.8-4.5Q0-18.5-19.7-10.5Z" fill="#e4392b" ${S}/><circle cy="-13" r="5.5" fill="#ffe27a" ${S}/><ellipse cy="9" rx="13" ry="9" fill="#cfc4d6" ${S}/><ellipse cy="4.5" rx="5" ry="3.8" fill="#f58f8f" ${S}/><path d="M-3 13q3 2.5 6 0" fill="none" ${S}/>${eyes(9.5, -1, 1.9)}`,
  // Igel
  `<path d="M-24 25-28 14l5-2-5-9 6-1-3-10 7 1 0-10 7 4 4-9 6 7 7-7 3 9 8-3-1 10 7 0-4 9 6 2-5 9 4 3-4 8Z" fill="#8a5a34" ${S}/><path d="M-17 25V9Q-17-6 0-6T17 9v16Z" fill="#f6d9ae" ${S}/>${eyes(7, 6)}<ellipse cy="12" rx="4.5" ry="3.5" fill="${INK}"/><path d="M-4 18q4 3 8 0" fill="none" ${S}/>`,
  // Frosch
  `<path d="M-24 25V10Q-24-8 0-8T24 10v15Z" fill="#6cc04a" ${S}/><circle cx="-12" cy="-11" r="9" fill="#6cc04a" ${S}/><circle cx="12" cy="-11" r="9" fill="#6cc04a" ${S}/>${white(12, -12, 5.5)}<path d="M-16 9Q0 20 16 9" fill="none" ${S}/><circle cx="-3" cy="2" r="1.2" fill="${INK}"/><circle cx="3" cy="2" r="1.2" fill="${INK}"/>`,
  // Amsel
  `<path d="M-19 25V-1a19 20 0 0 1 38 0v26Z" fill="#34303c" ${S}/><g fill="none" stroke="#ffb52e" stroke-width="2.5"><circle cx="-8" cy="-3" r="4.8"/><circle cx="8" cy="-3" r="4.8"/></g><circle cx="-8" cy="-3" r="2.4" fill="#fff"/><circle cx="8" cy="-3" r="2.4" fill="#fff"/><path d="M-6 5 0 1l6 4-6 11Z" fill="#ffb52e" ${S}/>`,
  // Dachs
  `<circle cx="-16" cy="-13" r="6" fill="#4b4750" ${S}/><circle cx="16" cy="-13" r="6" fill="#4b4750" ${S}/><path d="M-21 25V2a21 22 0 0 1 42 0v23Z" fill="#fff" ${S}/><path d="M-15-13Q-6-14-6-2L-8 18-14 18Q-17 2-15-13ZM15-13Q6-14 6-2L8 18 14 18Q17 2 15-13Z" fill="#4b4750"/><circle cx="-10.5" cy="0" r="2.5" fill="#fff"/><circle cx="10.5" cy="0" r="2.5" fill="#fff"/><ellipse cy="12" rx="5.5" ry="4" fill="${INK}"/>`,
  // Rotkehlchen
  `<path d="M-20 25V0a20 21 0 0 1 40 0v25Z" fill="#9a6b42" ${S}/><path d="M-15 25V2Q-14-10 0-10T15 2v23Z" fill="#ff7a2e"/>${eyes(8, -2, 2.8)}<path d="M-4.5 4 0 1l4.5 3L0 10Z" fill="#5a4632" ${S}/><path d="M-5-20 0-27 3-20" fill="#9a6b42" ${S}/>`,
  // Ente
  `<path d="M-18 25V-3a18 19 0 0 1 36 0v28Z" fill="#1f8a6d" ${S}/><path d="M-18 17H18v8H-18Z" fill="#fff" ${S}/>${white(8, -6, 4.6)}<path d="M-13 6Q-7 0 0 1T13 6Q12 13 0 13T-13 6Z" fill="#ffc72e" ${S}/><path d="M-9 7.5Q0 10 9 7.5" fill="none" ${S}/>`,
];
export const animalSVG = (i, mood = '', cls = 'wm-pet') => `<svg class="${cls}" viewBox="-30 -29 60 55" aria-hidden="true">${ANIMALS[i % ANIMALS.length]}${mood === 'sauer' ? '<path d="M21-14q6 8 0 11t0-11Z" fill="#9adcf5" stroke="#2c160c" stroke-width="1.5"/>' : ''}</svg>`;

export const wormSVG = `<svg class="wm-mini" viewBox="-6 -20 12 22" aria-hidden="true">${worm(0, 0, 21, 1, 5)}</svg>`;

// ---------- Vorratskammer ----------
export const spotOf = (plate) => { const i = plate - 21; return { x: 29.5 + 47.3 * (i % 8), y: i < 8 ? 112 : 195 }; };
// Gras als Muster, damit es auf breiten Schirmen bis zum Rand reicht. Darüber ist Himmel, darunter die Erde des Tisches.
const blades = [[1, 15, 3], [9, 10, -2], [18, 19, 1], [28, 12, 4], [39, 8, -2]].map(([x, h, t]) => `<path d="M${x} 36l${t} ${-h} 6 ${h}Z"/>`).join('');
const roots = '<path d="M40 38q4 8-2 15M118 36q-5 10 3 17M260 37q6 7 1 16M338 38q-4 9 4 14" fill="none" stroke="#8a5f3f" stroke-width="2.5" stroke-linecap="round"/>';
export function pantrySVG() {
  return `<svg class="wm-pantry" viewBox="0 0 390 206" preserveAspectRatio="xMidYMin meet" role="group" aria-label="Die Vorratskammer mit den Tellern von 21 bis 36">
<defs><pattern id="wmGras" y="-10" width="50" height="60" patternUnits="userSpaceOnUse"><g fill="#8fd14f">${blades}</g><path d="M-1 34H51V43h-1q-6 6-12 1t-12 3-14-2-12-2h-1Z" fill="#6fb93a"/></pattern></defs>
<path d="M-1500-1500H1900V30H-1500Z" fill="#bfe7f5"/>
<path d="M8 28H382V190q0 14-14 14H22q-14 0-14-14Z" fill="#3a2013"/>${roots}<path d="M8 112H382v7H8ZM8 195H382v3q-2 6-10 6H18q-8 0-10-6Z" fill="#c98d4e"/><path d="M8 119H382v4H8Z" fill="#2a160c"/>
<g>${PLATES.map((b) => { const { x, y } = spotOf(b); return `<g class="wm-spot" data-plate="${b}" transform="translate(${x} ${y})"><circle class="wm-glow" cy="-29" r="31" fill="#ffd04a"/><g class="wm-in"></g></g>`; }).join('')}</g>
<path d="M-1500 0H1900V42H-1500Z" fill="url(#wmGras)"/></svg>`;
}
export const MENU = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.5h16M3 11h16M3 16.5h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
