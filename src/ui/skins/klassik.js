// Design „Klassik“: helles Papier, Bilder wie bei Spielkarten, farbige Sonderkarten.
import { glyph, glyphDetail, pipsLayer, corners, emblem, nameBand, SPECIAL_LABEL, star } from './common.js';

export const id = 'klassik';
export const prefix = 'k-';
export const name = 'Klassik';
export const SUIT = { b: '#2b5da8', r: '#b8322a', g: '#2e7d4f', y: '#c98f12', p: '#6b3fa0' };
const SOFT = { b: '#e3ebf7', r: '#f7e3df', g: '#e0f0e5', y: '#f8edd3', p: '#ece3f6' };

const SP = {
  Z: { t: '#4a3a86', b: '#231a48', ink: '#f2d98b', frame: '#d8b65a', a1: '#f2d98b', light: '#fff6d8' },
  N: { t: '#fbfcfb', b: '#dfe6e6', ink: '#4e6066', frame: '#8aa0a6', a1: '#c0504d', a2: '#3d7a5a', a3: '#c9a44c' },
  DRA: { t: '#8a2016', b: '#3a0d0d', ink: '#f6c36b', frame: '#d9973a', a1: '#ff7a3c', a2: '#3a0d0d' },
  FEE: { t: '#fdfbff', b: '#ece1fa', ink: '#7b4fb0', frame: '#b79ae0', a1: '#9d7bd8', a2: '#e3b341' },
  WER: { t: '#3c4966', b: '#161c2a', ink: '#c33b3b', frame: '#9aa7c2', a1: '#f3efe0', a2: '#cfc8b0', label: '#e9edf5' },
  JON: { t: '#fffaf0', b: '#f8e6bd', ink: '#9a5b12', frame: '#e0a640', a1: '#b8322a', a2: '#2b5da8', a3: '#2e7d4f' },
  BOM: { t: '#4b4d54', b: '#1c1d21', ink: '#0e0e10', frame: '#ff8a3d', a1: '#c9a44c', a2: '#ff8a3d', light: '#c9ced8', label: '#ffb07a' },
  WOL: { t: '#f8fbff', b: '#d6e7f7', ink: '#5a86b4', frame: '#8fb6da', a1: '#e3b341', a2: '#7fa6cc' },
  GES: { t: '#f8f4ea', b: '#e2d9c4', ink: '#5b4a2e', frame: '#a8946a', a1: '#2e2257', a2: '#c0504d', a3: '#f2d98b' },
  VAM: { t: '#5e1a2f', b: '#22080e', ink: '#f2b8c6', frame: '#c45a75', a1: '#b0283f', light: '#fff' },
  HEX: { t: '#3f5836', b: '#151d0e', ink: '#d6f0a8', frame: '#8fbf5c', a1: '#8a5bb0', a2: '#a07a4a', a3: '#e3d27a' },
  EIS: { t: '#eef8fd', b: '#b4dbee', ink: '#2f6f96', frame: '#7fb8d6', a1: '#f8fdff', a2: '#6fb2d6', a3: '#4f97c2', light: '#ffffff' },
  KOB: { t: '#3f5a2a', b: '#18240f', ink: '#d2e59a', frame: '#9cbf5c', a1: '#c0453a', a2: '#8a6238', a3: '#e3b341', light: '#18240f', label: '#e8f2c8' },
  SCH: { t: '#5a1a2a', b: '#22080f', ink: '#b0743a', frame: '#d8b65a', a1: '#e3b341', a2: '#f2d98b', a3: '#f6cf55', light: '#3a1e0a', label: '#f2d98b' },
  ELS: { t: '#f8fafc', b: '#d5dee7', ink: '#1d2230', frame: '#8a98a8', a1: '#c9a227', a2: '#2b5da8', a3: '#7a5230', light: '#ffffff' },
  SWR: { t: '#fff6e8', b: '#f0d5ad', ink: '#6b2c1a', frame: '#c98a4a', a1: '#b8322a', a2: '#c98a4a', a3: '#d9962c', light: '#f8e6c8' },
  DIR: { t: '#2b2350', b: '#110d24', ink: '#f2ead8', frame: '#b79ae0', a1: '#c9a44c', a2: '#9d7bd8', a3: '#f2d98b', light: '#110d24', label: '#f2ead8' },
};

export const defs = `<linearGradient id="k-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#efe6cf"/></linearGradient>`
  + Object.entries(SP).map(([k, v]) => `<linearGradient id="k-sp-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${v.t}"/><stop offset="1" stop-color="${v.b}"/></linearGradient>`).join('')
  + `<pattern id="k-lattice" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#5b1a2b"/><path d="M0 6 H12 M6 0 V12" stroke="#7d2a3e" stroke-width="1.4"/><circle cx="6" cy="6" r="1.4" fill="#c9a44c" opacity=".7"/></pattern>`;

const card = (inner) => `<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#k-face)" stroke="#cdbf9e" stroke-width="1.1"/>${inner}`;

export function numFace(info) {
  const c = SUIT[info.suit];
  const pip = (x, y, r, rot) => glyph(info.suit, x, y, r, `fill="${c}"`, rot)
    + (info.suit === 'g' ? glyphDetail('g', x, y, r, 'stroke="#fff" stroke-opacity=".6" stroke-width="1.2" fill="none"', rot) : '')
    + (info.suit === 'b' ? glyphDetail('b', x, y, r, 'stroke="#fff" stroke-opacity=".65" stroke-width="1.4" fill="none" stroke-linecap="round"', rot) : '');
  const mid = info.value <= 10
    ? pipsLayer(info.value, pip)
    : `<rect x="24" y="26" width="52" height="88" rx="7" fill="${SOFT[info.suit]}" stroke="${c}" stroke-width=".9" stroke-opacity=".6"/>${pip(50, 58, 17, 0)}<text x="50" y="103" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="22" fill="${c}">${info.value}</text>`;
  return card(`<rect x="5" y="5" width="90" height="130" rx="5" fill="none" stroke="${c}" stroke-width="1" opacity=".45"/>${mid}`
    + corners(info.value, { fill: c, glyphFn: (x, y) => glyph(info.suit, x, y, 5.6, `fill="${c}"`) }));
}

export function special(key) {
  const t = SP[key];
  return `<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#k-sp-${key})" stroke="${t.frame}" stroke-width="1.3"/><rect x="5" y="5" width="90" height="130" rx="5" fill="none" stroke="${t.frame}" stroke-width="1" opacity=".75"/>`
    + emblem(key, t) + nameBand(key, { fill: t.label || t.ink }) + corners(SPECIAL_LABEL[key], { fill: t.label || t.ink });
}

export function back() {
  return `<rect x="1" y="1" width="98" height="138" rx="7" fill="#f4ecd8" stroke="#cfc3a6" stroke-width="1.2"/><rect x="5.5" y="5.5" width="89" height="129" rx="5" fill="url(#k-lattice)"/><circle cx="50" cy="70" r="17" fill="#5b1a2b" stroke="#c9a44c" stroke-width="2"/>${star(50, 70, 11, '#c9a44c')}`;
}
