// Design „Obsidian“ (zu Wizard Extreme): schwarzes Glas, leuchtende Farben.
import { glyph, glyphDetail, pipsLayer, corners, emblem, nameBand, SPECIAL_LABEL, star } from './common.js';

export const id = 'obsidian';
export const prefix = 'o-';
export const name = 'Obsidian';
const SUIT = { b: '#5aaeff', r: '#ff6464', g: '#3fe0a0', y: '#ffd05a', p: '#bb95ff' };
const GLOW = {
  Z: '#9d8cff', N: '#7fe0d0', DRA: '#ff6a3c', FEE: '#d6a8ff', WER: '#cfd8ff', JON: '#ffc24d', BOM: '#ff8a3d', WOL: '#8fd0ff', GES: '#ffd05a', VAM: '#ff4d6d', HEX: '#9dff6a',
  EIS: '#8fe8ff', KOB: '#9dff6a', SCH: '#ffd05a', ELS: '#cfd8ff', SWR: '#ff9a6a', DIR: '#d6a8ff',
};
const ACC = {
  Z: { a1: '#ffd05a', light: '#fff' }, N: { a1: '#ff6464', a2: '#3fe0a0', a3: '#ffd05a', light: '#0c0d10' }, DRA: { a1: '#ffb03c', a2: '#0c0d10' },
  FEE: { a1: '#d6a8ff', a2: '#ffd05a' }, WER: { a1: '#e9eeff', a2: '#9aa6c8' }, JON: { a1: '#ff6464', a2: '#5aaeff', a3: '#3fe0a0' },
  BOM: { a1: '#ffd05a', a2: '#ff8a3d', light: '#ffffff' }, WOL: { a1: '#ffd05a', a2: '#8fd0ff' }, GES: { a1: '#5a4ab0', a2: '#ff6464', a3: '#ffd05a' },
  VAM: { a1: '#ff4d6d', light: '#ffffff' }, HEX: { a1: '#bb95ff', a2: '#c79a62', a3: '#ffd05a' },
  EIS: { a1: '#e8fbff', a2: '#3fa8d8', a3: '#ffffff', light: '#0c0d10' }, KOB: { a1: '#ff6464', a2: '#c79a62', a3: '#ffd05a', light: '#0c0d10' },
  SCH: { a1: '#ff8a3d', a2: '#ff6464', a3: '#fff3c4', light: '#0c0d10' }, ELS: { a1: '#ffd05a', a2: '#5aaeff', a3: '#c79a62', light: '#ffffff' },
  SWR: { a1: '#ff6464', a2: '#ffd05a', a3: '#ffd05a', light: '#0c0d10' }, DIR: { a1: '#c79a62', a2: '#bb95ff', a3: '#ffd05a', light: '#0c0d10' },
};

export const defs = `<linearGradient id="o-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22242a"/><stop offset=".5" stop-color="#121317"/><stop offset="1" stop-color="#08090b"/></linearGradient>`
  + `<linearGradient id="o-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".48" stop-color="#fff" stop-opacity=".07"/><stop offset=".52" stop-color="#fff" stop-opacity="0"/></linearGradient>`
  + `<pattern id="o-grid" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#0b0c0f"/><path d="M7 0 L14 7 L7 14 L0 7 Z" fill="none" stroke="#3a3350" stroke-width=".6"/></pattern>`;

const face = (stroke) => `<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#o-face)" stroke="${stroke}" stroke-width="1.4"/><rect x="1" y="1" width="98" height="138" rx="7" fill="url(#o-sheen)"/>`;

export function numFace(info) {
  const c = SUIT[info.suit];
  // Leuchten ohne Filter: dasselbe Symbol größer und durchscheinend dahinter
  const pip = (x, y, r, rot) => glyph(info.suit, x, y, r * 1.3, `fill="${c}" opacity=".16"`, rot) + glyph(info.suit, x, y, r, `fill="${c}"`, rot)
    + glyphDetail(info.suit, x, y, r, info.suit === 'g' ? 'stroke="#0c0d10" stroke-opacity=".6" stroke-width="1" fill="none"' : 'fill="#fff" fill-opacity=".4" stroke="none"', rot);
  const mid = info.value <= 10
    ? pipsLayer(info.value, pip)
    : `<rect x="24" y="26" width="52" height="88" rx="8" fill="#0c0d10" stroke="${c}" stroke-width="1" stroke-opacity=".9"/><rect x="21.5" y="23.5" width="57" height="93" rx="10" fill="none" stroke="${c}" stroke-width="2.5" stroke-opacity=".15"/>${pip(50, 58, 15, 0)}<text x="50" y="102" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="21" fill="${c}">${info.value}</text>`;
  return face(c) + `<rect x="5" y="5" width="90" height="130" rx="5" fill="none" stroke="${c}" stroke-width=".6" opacity=".55"/>` + mid
    + corners(info.value, { fill: c, glyphFn: (x, y) => glyph(info.suit, x, y, 5.4, `fill="${c}"`) });
}

export function special(key) {
  const g = GLOW[key];
  const c = { ink: g, ...ACC[key] };
  if (key === 'BOM') c.ink = '#4a4e58';
  return face(g) + `<rect x="5" y="5" width="90" height="130" rx="5" fill="none" stroke="${g}" stroke-width=".6" opacity=".6"/>`
    + `<circle cx="50" cy="64" r="36" fill="${g}" opacity=".07"/><circle cx="50" cy="64" r="31" fill="none" stroke="${g}" stroke-width=".8" opacity=".55"/>`
    + emblem(key, c) + nameBand(key, { fill: g }) + corners(SPECIAL_LABEL[key], { fill: g });
}

export function back() {
  const pts = [];
  for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 - Math.PI / 2; const r = i % 2 ? 9 : 22; pts.push(`${(50 + Math.cos(a) * r).toFixed(2)} ${(70 + Math.sin(a) * r).toFixed(2)}`); }
  return `<rect x="1" y="1" width="98" height="138" rx="7" fill="#0b0c0f" stroke="#6c5aa8" stroke-width="1.4"/><rect x="5" y="5" width="90" height="130" rx="5" fill="url(#o-grid)" stroke="#c9a44c" stroke-width=".8"/>`
    + `<circle cx="50" cy="70" r="26" fill="#0b0c0f" stroke="#6c5aa8" stroke-width="1"/><path d="M${pts.join(' L')} Z" fill="none" stroke="#c9a44c" stroke-width="1.1"/>${star(50, 70, 6, '#bb95ff')}`;
}
