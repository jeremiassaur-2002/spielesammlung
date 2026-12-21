// Design „Porzellan“ (zur 20-Jahre-Ausgabe): weiße Glasur, Kobalt-Ranken, Sonderkarten kobaltblau gemalt.
import { glyph, glyphDetail, pipsLayer, corners, emblem, nameBand, SPECIAL_LABEL, star } from './common.js';

export const id = 'porzellan';
export const prefix = 'p-';
export const name = 'Porzellan';
const COB = '#1d4f9c';
const SUIT = { b: '#2457a8', r: '#bf3329', g: '#2a7a4b', y: '#c98a10', p: '#6a3aa2' };

// dunkle Sonderkarten (Kobaltgrund, weiß gemalt) für die starken Karten
const DARK = new Set(['Z', 'DRA', 'VAM', 'BOM', 'SCH', 'DIR']);

export const defs = `<radialGradient id="p-face" cx=".32" cy=".22" r=".95"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f3f6fb"/><stop offset="1" stop-color="#dfe7f3"/></radialGradient>`
  + `<radialGradient id="p-cob" cx=".35" cy=".25" r="1"><stop offset="0" stop-color="#3767b5"/><stop offset=".6" stop-color="#1d4f9c"/><stop offset="1" stop-color="#123673"/></radialGradient>`
  + `<linearGradient id="p-gloss" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></linearGradient>`
  + `<pattern id="p-tile" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#f7f9fd"/><path d="M10 2 C13 6 13 6 18 10 C13 14 13 14 10 18 C7 14 7 14 2 10 C7 6 7 6 10 2Z" fill="none" stroke="${COB}" stroke-width=".9"/><circle cx="10" cy="10" r="1.8" fill="${COB}"/><path d="M0 0 L3 3 M20 0 L17 3 M0 20 L3 17 M20 20 L17 17" stroke="${COB}" stroke-width=".8"/></pattern>`;

// kleine Ranke in einer Ecke (Kobalt)
const curl = (x, y, sx, sy) => `<path transform="translate(${x} ${y}) scale(${sx} ${sy})" d="M0 9 C0 3 3 0 9 0 M2 2 C5 2 6 4 4.5 5.5 C3.4 6.6 2 5.6 2.6 4.6" fill="none" stroke="${COB}" stroke-width=".9" stroke-linecap="round"/>`;
const frame = () => `<rect x="5" y="5" width="90" height="130" rx="5" fill="none" stroke="${COB}" stroke-width="1.1"/><rect x="7.6" y="7.6" width="84.8" height="124.8" rx="3.6" fill="none" stroke="${COB}" stroke-width=".45"/>`
  + curl(90.5, 9.5, -1, 1) + curl(9.5, 130.5, 1, -1);
// Glanz oben rechts, damit die Eckzahl oben links klar bleibt
const gloss = '<path d="M97 3 V46 C90 30 76 14 48 3 Z" fill="url(#p-gloss)" opacity=".5"/>';

export function numFace(info) {
  const c = SUIT[info.suit];
  const pip = (x, y, r, rot) => glyph(info.suit, x, y, r, info.suit === 'y' ? `fill="${c}"` : `fill="${c}" stroke="${COB}" stroke-width=".7" stroke-opacity=".5"`, rot)
    + glyphDetail(info.suit, x, y, r, info.suit === 'g' ? 'stroke="#fff" stroke-opacity=".7" stroke-width="1.1" fill="none"' : 'fill="#fff" fill-opacity=".45" stroke="none"', rot)
    + `<ellipse cx="${x - r * 0.25}" cy="${y - r * (rot ? -0.35 : 0.35)}" rx="${r * 0.18}" ry="${r * 0.11}" fill="#fff" opacity=".8"/>`;
  const mid = info.value <= 10
    ? pipsLayer(info.value, pip)
    : `<ellipse cx="50" cy="70" rx="25" ry="37" fill="#fff" stroke="${COB}" stroke-width="1.1"/><ellipse cx="50" cy="70" rx="22" ry="34" fill="none" stroke="${COB}" stroke-width=".4"/>${pip(50, 60, 15, 0)}<text x="50" y="98" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="20" fill="${c}">${info.value}</text>`;
  return `<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#p-face)" stroke="#b9c6dc" stroke-width="1"/>${frame()}${mid}`
    + corners(info.value, { fill: c, glyphFn: (x, y) => glyph(info.suit, x, y, 5.4, `fill="${c}"`) }) + gloss;
}

export function special(key) {
  const dark = DARK.has(key);
  const ink = dark ? '#ffffff' : COB;
  const shade = dark ? '#c9d8f2' : '#5b86cf';
  const c = { ink, a1: shade, a2: dark ? '#9fbbe8' : '#2f63b5', a3: dark ? '#e7eefb' : '#8aa9dd', light: dark ? COB : '#ffffff' };
  const ground = dark ? '<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#p-cob)" stroke="#123673" stroke-width="1"/>' : '<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#p-face)" stroke="#b9c6dc" stroke-width="1"/>';
  const ring = `<circle cx="50" cy="64" r="33" fill="none" stroke="${ink}" stroke-width=".7" opacity=".55"/><circle cx="50" cy="64" r="30.5" fill="none" stroke="${ink}" stroke-width=".35" opacity=".55" stroke-dasharray="1.2 2.2"/>`;
  const fr = dark ? `<rect x="5" y="5" width="90" height="130" rx="5" fill="none" stroke="#fff" stroke-width=".9" opacity=".8"/>` : frame();
  return ground + fr + ring + emblem(key, c) + nameBand(key, { fill: ink }) + corners(SPECIAL_LABEL[key], { fill: ink }) + gloss;
}

export function back() {
  return `<rect x="1" y="1" width="98" height="138" rx="7" fill="#ffffff" stroke="#b9c6dc" stroke-width="1"/><rect x="5" y="5" width="90" height="130" rx="4" fill="url(#p-tile)" stroke="${COB}" stroke-width="1.2"/>`
    + `<circle cx="50" cy="70" r="19" fill="url(#p-cob)" stroke="#fff" stroke-width="2"/><circle cx="50" cy="70" r="15" fill="none" stroke="#fff" stroke-width=".6"/>${star(50, 70, 10, '#ffffff')}` + gloss;
}
