// Design „Silber“ (zur 25-Jahre-Ausgabe): Satin-Silber, gravierter Rahmen, Emaille-Bilder, Sonderkarten nachtblau mit Silber.
import { glyph, glyphDetail, pipsLayer, corners, emblem, nameBand, SPECIAL_LABEL, star } from './common.js';

export const id = 'silber';
export const prefix = 's-';
export const name = 'Silber';
const SUIT = { b: '#22509e', r: '#b02a2a', g: '#23704a', y: '#b97f0c', p: '#5f36a0' };

export const defs = `<linearGradient id="s-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfcfd"/><stop offset=".45" stop-color="#e6eaef"/><stop offset=".7" stop-color="#f5f7f9"/><stop offset="1" stop-color="#d6dce3"/></linearGradient>`
  + `<linearGradient id="s-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".25" stop-color="#aeb6c1"/><stop offset=".5" stop-color="#f4f6f9"/><stop offset=".75" stop-color="#7d8693"/><stop offset="1" stop-color="#e6eaef"/></linearGradient>`
  + `<linearGradient id="s-night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#253a64"/><stop offset="1" stop-color="#0d1730"/></linearGradient>`
  + `<pattern id="s-lines" width="4" height="2.2" patternUnits="userSpaceOnUse"><path d="M0 1.1 H4" stroke="#8d96a3" stroke-width=".25" opacity=".55"/></pattern>`
  + `<pattern id="s-guil" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#152447"/><circle cx="8" cy="8" r="7" fill="none" stroke="#9aa6ba" stroke-width=".5"/><circle cx="0" cy="0" r="7" fill="none" stroke="#9aa6ba" stroke-width=".5"/><circle cx="16" cy="0" r="7" fill="none" stroke="#9aa6ba" stroke-width=".5"/><circle cx="0" cy="16" r="7" fill="none" stroke="#9aa6ba" stroke-width=".5"/><circle cx="16" cy="16" r="7" fill="none" stroke="#9aa6ba" stroke-width=".5"/></pattern>`;

const plate = (fill) => `<rect x="1" y="1" width="98" height="138" rx="7" fill="${fill}" stroke="url(#s-metal)" stroke-width="2.4"/>`;
const frame = `<rect x="5.5" y="5.5" width="89" height="129" rx="4.5" fill="none" stroke="url(#s-metal)" stroke-width="1.2"/>`;

export function numFace(info) {
  const c = SUIT[info.suit];
  const pip = (x, y, r, rot) => glyph(info.suit, x, y, r, info.suit === 'y' ? `fill="${c}" stroke="url(#s-metal)" stroke-width=".8"` : `fill="${c}" stroke="url(#s-metal)" stroke-width="1.8"`, rot)
    + glyphDetail(info.suit, x, y, r, info.suit === 'g' ? 'stroke="#fff" stroke-opacity=".6" stroke-width="1" fill="none"' : 'fill="#fff" fill-opacity=".35" stroke="none"', rot);
  const mid = info.value <= 10
    ? pipsLayer(info.value, pip)
    : `<rect x="23" y="25" width="54" height="90" rx="27" fill="#f8f9fb" stroke="url(#s-metal)" stroke-width="2"/><rect x="26" y="28" width="48" height="84" rx="24" fill="url(#s-lines)" opacity=".6"/>${pip(50, 60, 15, 0)}<text x="50" y="99" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="20" fill="${c}">${info.value}</text>`;
  return plate('url(#s-face)') + `<rect x="3" y="3" width="94" height="134" rx="6" fill="url(#s-lines)" opacity=".5"/>` + frame + mid
    + corners(info.value, { fill: c, glyphFn: (x, y) => glyph(info.suit, x, y, 5.4, `fill="${c}"`) });
}

// Emaille-Farbtupfer je Sonderkarte, damit sie sich auch klein unterscheiden
const ENAMEL = {
  Z: { a1: '#e7c55c' }, N: { a1: '#c0504d', a2: '#3d7a5a', a3: '#e7c55c' }, DRA: { a1: '#ff7a3c', a2: '#0d1730' },
  FEE: { a1: '#b79ae0', a2: '#e7c55c' }, WER: { a1: '#f3efe0', a2: '#b8b2a0' }, JON: { a1: '#c0303a', a2: '#2a62c4', a3: '#23905a' },
  BOM: { a1: '#e7c55c', a2: '#ff8a3d' }, WOL: { a1: '#e7c55c', a2: '#8fb6da' }, GES: { a1: '#0d1730', a2: '#c0504d', a3: '#e7c55c' },
  VAM: { a1: '#c0283f' }, HEX: { a1: '#8a5bb0', a2: '#b08a5a', a3: '#e7c55c' },
  EIS: { a1: '#eaf7ff', a2: '#8fc3e6', a3: '#cfeaff' }, KOB: { a1: '#3f8f4a', a2: '#8a6a3a', a3: '#e7c55c' }, SCH: { a1: '#e7c55c', a2: '#c0303a', a3: '#f3d77a' },
  ELS: { a1: '#e7c55c', a2: '#2a62c4', a3: '#b08a5a', light: '#f3f5f8' }, SWR: { a1: '#c0303a', a2: '#aeb9cb', a3: '#e7c55c' }, DIR: { a1: '#b08a5a', a2: '#8a7bd8', a3: '#e7c55c' },
};

export function special(key) {
  const c = { ink: 'url(#s-metal)', a1: '#dfe5ee', a2: '#aeb9cb', a3: '#ffffff', light: '#22355f', ...ENAMEL[key] };
  return plate('url(#s-night)') + `<rect x="5.5" y="5.5" width="89" height="129" rx="4.5" fill="none" stroke="url(#s-metal)" stroke-width="1" opacity=".9"/>`
    + `<circle cx="50" cy="64" r="34" fill="#132449" stroke="url(#s-metal)" stroke-width="1.4"/><circle cx="50" cy="64" r="31" fill="none" stroke="#7f8ba0" stroke-width=".4"/>`
    + emblem(key, c) + nameBand(key, { fill: '#e6ebf2' }) + corners(SPECIAL_LABEL[key], { fill: '#eef2f7' });
}

export function back() {
  return plate('#152447') + `<rect x="5.5" y="5.5" width="89" height="129" rx="4.5" fill="url(#s-guil)" stroke="url(#s-metal)" stroke-width="1.4"/>`
    + `<circle cx="50" cy="70" r="18" fill="#0d1730" stroke="url(#s-metal)" stroke-width="2.2"/>${star(50, 70, 11, 'url(#s-metal)')}`;
}
