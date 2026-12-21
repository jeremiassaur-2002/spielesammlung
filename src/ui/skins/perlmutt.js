// Design „Perlmutt“ (zur 30-Jahre-Ausgabe): schimmernder Perlglanz, Roségold, Bilder als geschliffene Steine.
import { glyph, glyphDetail, pipsLayer, corners, emblem, nameBand, SPECIAL_LABEL, star } from './common.js';

export const id = 'perlmutt';
export const prefix = 'm-';
export const name = 'Perlmutt';
const SUIT = { b: '#2a5bb0', r: '#c0303a', g: '#1f7f5a', y: '#c8860f', p: '#7340b0' };
const LIGHT = { b: '#9fc3ff', r: '#ff9aa2', g: '#86e0b7', y: '#ffd98a', p: '#cfa8ff' };
const AURA = {
  Z: '#6d5bd0', N: '#8fb3b0', DRA: '#d0503a', FEE: '#b48be8', WER: '#4b6ea8', JON: '#e0a640', BOM: '#7a7f8c', WOL: '#79a9d8', GES: '#b0906a', VAM: '#b0283f', HEX: '#6aa84f',
  EIS: '#5fb3e0', KOB: '#7aa84f', SCH: '#d9a441', ELS: '#5a6f8c', SWR: '#c98a4a', DIR: '#8a6ad0',
};
const ACC = {
  Z: { a1: '#e8c46a', light: '#fff' }, N: { a1: '#c0504d', a2: '#3d7a5a', a3: '#e0b25a' }, DRA: { a1: '#ff7a3c', a2: '#fff1e8' },
  FEE: { a1: '#b48be8', a2: '#e8c46a' }, WER: { a1: '#fff8ea', a2: '#d9cfe0' }, JON: { a1: '#c0303a', a2: '#2a5bb0', a3: '#1f7f5a' },
  BOM: { a1: '#e8c46a', a2: '#ff8a3d' }, WOL: { a1: '#e8c46a', a2: '#79a9d8' }, GES: { a1: '#3a2f6b', a2: '#c0504d', a3: '#e8c46a' },
  VAM: { a1: '#b0283f' }, HEX: { a1: '#8a5bb0', a2: '#9a7048', a3: '#e8c46a' },
  EIS: { a1: '#f4fbff', a2: '#8cc8e8', a3: '#5fb3e0', light: '#fff' }, KOB: { a1: '#c0303a', a2: '#9a7048', a3: '#e8c46a', light: '#fff8ea' },
  SCH: { a1: '#e8c46a', a2: '#f6d6c4', a3: '#e8c46a', light: '#fff' }, ELS: { a1: '#d9a441', a2: '#2a5bb0', a3: '#9a7048', light: '#fff' },
  SWR: { a1: '#c0303a', a2: '#c98f76', a3: '#d9a441', light: '#f8e0d1' }, DIR: { a1: '#c98f76', a2: '#8a6ad0', a3: '#d9a441', light: '#fff' },
};

export const defs = `<linearGradient id="m-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdfb"/><stop offset="1" stop-color="#f1e8e3"/></linearGradient>`
  + `<linearGradient id="m-irid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7d9e8"/><stop offset=".3" stop-color="#dcf0f4"/><stop offset=".55" stop-color="#fbf3dc"/><stop offset=".8" stop-color="#e5def7"/><stop offset="1" stop-color="#f6dde6"/></linearGradient>`
  + `<linearGradient id="m-rose" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8e0d1"/><stop offset=".35" stop-color="#c98f76"/><stop offset=".6" stop-color="#f6d6c4"/><stop offset="1" stop-color="#a5694f"/></linearGradient>`
  + `<radialGradient id="m-pearl" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#f3ebf1"/><stop offset="1" stop-color="#bfb0bd"/></radialGradient>`
  + `<linearGradient id="m-teal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16575e"/><stop offset="1" stop-color="#0a2c31"/></linearGradient>`
  + `<pattern id="m-dots" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#0f3d43"/><circle cx="5" cy="5" r="1.6" fill="url(#m-pearl)"/><circle cx="0" cy="0" r=".8" fill="#9cc7c7" opacity=".6"/><circle cx="10" cy="10" r=".8" fill="#9cc7c7" opacity=".6"/></pattern>`
  + Object.keys(SUIT).map((k) => `<linearGradient id="m-gem-${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${LIGHT[k]}"/><stop offset=".45" stop-color="${SUIT[k]}"/><stop offset="1" stop-color="${SUIT[k]}" stop-opacity=".85"/></linearGradient>`).join('')
  + Object.entries(AURA).map(([k, v]) => `<radialGradient id="m-aura-${k}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${v}" stop-opacity=".42"/><stop offset="1" stop-color="${v}" stop-opacity="0"/></radialGradient>`).join('');

const face = `<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#m-face)" stroke="url(#m-rose)" stroke-width="2"/><rect x="3" y="3" width="94" height="134" rx="6" fill="url(#m-irid)" opacity=".7"/>`;
const frame = `<rect x="5.5" y="5.5" width="89" height="129" rx="5" fill="none" stroke="url(#m-rose)" stroke-width="1.1"/>`;

export function numFace(info) {
  const c = SUIT[info.suit];
  const pip = (x, y, r, rot) => glyph(info.suit, x, y, r, `fill="url(#m-gem-${info.suit})" stroke="${c}" stroke-width=".9"`, rot)
    + glyphDetail(info.suit, x, y, r, info.suit === 'g' ? 'stroke="#fff" stroke-opacity=".75" stroke-width="1" fill="none"' : 'fill="#fff" fill-opacity=".55" stroke="none"', rot);
  const mid = info.value <= 10
    ? pipsLayer(info.value, pip)
    : `<path d="M24 112 V48 A26 26 0 0 1 76 48 V112 Z" fill="#fffaf6" stroke="url(#m-rose)" stroke-width="1.6"/>${pip(50, 60, 15, 0)}<text x="50" y="100" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="20" fill="${c}">${info.value}</text>`;
  return face + frame + mid + corners(info.value, { fill: c, glyphFn: (x, y) => glyph(info.suit, x, y, 5.4, `fill="url(#m-gem-${info.suit})"`) });
}

export function special(key) {
  const c = { ink: '#4d2c46', ...ACC[key] };
  return face + frame + `<circle cx="50" cy="64" r="38" fill="url(#m-aura-${key})"/><circle cx="50" cy="64" r="32" fill="none" stroke="url(#m-rose)" stroke-width="1"/>`
    + emblem(key, c) + nameBand(key, { fill: '#8a5a48' }) + corners(SPECIAL_LABEL[key], { fill: '#6b3f5e' });
}

export function back() {
  return `<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#m-teal)" stroke="url(#m-rose)" stroke-width="2"/><rect x="5.5" y="5.5" width="89" height="129" rx="5" fill="url(#m-dots)" stroke="url(#m-rose)" stroke-width="1.2"/>`
    + `<circle cx="50" cy="70" r="18" fill="#0a2c31" stroke="url(#m-rose)" stroke-width="1.6"/><circle cx="50" cy="70" r="11" fill="url(#m-pearl)"/>${star(50, 70, 4, '#ffffff', 'opacity=".7"')}`;
}
