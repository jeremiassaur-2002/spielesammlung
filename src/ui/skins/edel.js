// Design „Edeldruck“: Baumwollpapier, Goldprägung, tiefe Druckfarben, Sonderkarten mit Gold auf farbigem Medaillon.
import { glyph, glyphDetail, pipsLayer, corners, emblem, nameBand, SPECIAL_LABEL, star } from './common.js';

export const id = 'edel';
export const prefix = 'e-';
export const name = 'Edeldruck';
const SUIT = { b: '#1d3b78', r: '#8e1b24', g: '#1f5a37', y: '#9a6a0a', p: '#4b2a7a' };
const MED = {
  Z: '#1d2a5c', N: '#2f4a3d', DRA: '#6b1520', FEE: '#4a2d6b', WER: '#1f2b3b', JON: '#6b4a12', BOM: '#262628', WOL: '#24486b', GES: '#4a3b22', VAM: '#4b0f22', HEX: '#23401f',
  EIS: '#1d4a6b', KOB: '#2f4a1d', SCH: '#5a3a12', ELS: '#232a3b', SWR: '#5a1a12', DIR: '#3b2a5c',
};

// feste „Fasern“ im Papier (deterministisch)
function fibers() {
  let d = ''; let x = 7;
  for (let i = 0; i < 22; i++) {
    x = (x * 37 + 11) % 97;
    const y = (x * 13 + i * 7) % 47; const l = 3 + (i % 5); const a = ((i * 53) % 180) * Math.PI / 180;
    d += `M${(x % 48).toFixed(1)} ${y.toFixed(1)} l${(Math.cos(a) * l).toFixed(2)} ${(Math.sin(a) * l).toFixed(2)}`;
  }
  return d;
}

export const defs = `<linearGradient id="e-paper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdf9ee"/><stop offset="1" stop-color="#efe5cc"/></linearGradient>`
  + `<pattern id="e-fiber" width="48" height="48" patternUnits="userSpaceOnUse"><path d="${fibers()}" stroke="#a08a5e" stroke-width=".35" stroke-linecap="round" opacity=".45" fill="none"/></pattern>`
  + `<linearGradient id="e-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbeeb0"/><stop offset=".3" stop-color="#c9a227"/><stop offset=".52" stop-color="#fff3c4"/><stop offset=".78" stop-color="#8c6d1f"/><stop offset="1" stop-color="#e8c766"/></linearGradient>`
  + `<pattern id="e-damask" width="16" height="22" patternUnits="userSpaceOnUse"><rect width="16" height="22" fill="#5a1426"/><path d="M8 2 C11 6 13 8 8 11 C3 8 5 6 8 2Z M8 11 C11 14 12 17 8 20 C4 17 5 14 8 11Z" fill="none" stroke="#c9a227" stroke-width=".55" opacity=".85"/><circle cx="8" cy="11" r="1" fill="#c9a227"/><circle cx="0" cy="0" r=".8" fill="#c9a227" opacity=".7"/><circle cx="16" cy="22" r=".8" fill="#c9a227" opacity=".7"/></pattern>`;

const fleuron = (x, y, rot) => `<path transform="translate(${x} ${y}) rotate(${rot})" d="M0 0 C2 -3 5 -3 6 0 C5 3 2 3 0 0Z M0 0 C-1 -3 -1 -5 1 -6" fill="url(#e-gold)" stroke="none"/>`;
const paper = `<rect x="1" y="1" width="98" height="138" rx="7" fill="url(#e-paper)" stroke="#c9b48a" stroke-width=".9"/><rect x="1" y="1" width="98" height="138" rx="7" fill="url(#e-fiber)"/>`;
const goldFrame = `<rect x="5" y="5" width="90" height="130" rx="4.5" fill="none" stroke="url(#e-gold)" stroke-width="1.6"/><rect x="7.6" y="7.6" width="84.8" height="124.8" rx="3" fill="none" stroke="url(#e-gold)" stroke-width=".5"/>`
  + fleuron(90, 12, 135) + fleuron(10, 128, -45);

export function numFace(info) {
  const c = SUIT[info.suit];
  const pip = (x, y, r, rot) => glyph(info.suit, x, y, r, info.suit === 'y' ? `fill="${c}" stroke="url(#e-gold)" stroke-width=".6"` : `fill="${c}" stroke="url(#e-gold)" stroke-width="1.3"`, rot)
    + (info.suit === 'g' ? glyphDetail('g', x, y, r, 'stroke="#f6e7b0" stroke-opacity=".8" stroke-width="1" fill="none"', rot) : '');
  const mid = info.value <= 10
    ? pipsLayer(info.value, pip)
    : `<ellipse cx="50" cy="70" rx="25" ry="37" fill="#fffaf0" stroke="url(#e-gold)" stroke-width="2"/><ellipse cx="50" cy="70" rx="21.5" ry="33.5" fill="none" stroke="url(#e-gold)" stroke-width=".5"/>${pip(50, 60, 15, 0)}<text x="50" y="98" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="20" fill="${c}">${info.value}</text>`;
  return paper + goldFrame + mid + corners(info.value, { fill: c, glyphFn: (x, y) => glyph(info.suit, x, y, 5.4, `fill="${c}"`) });
}

export function special(key) {
  const m = MED[key];
  const c = { ink: 'url(#e-gold)', a1: '#fff3c4', a2: '#e8c766', a3: '#fbeeb0', light: m };
  return paper + goldFrame + `<circle cx="50" cy="64" r="34" fill="${m}" stroke="url(#e-gold)" stroke-width="2.2"/><circle cx="50" cy="64" r="30.5" fill="none" stroke="url(#e-gold)" stroke-width=".5"/>`
    + emblem(key, c) + nameBand(key, { fill: '#f6e7b0', bg: m, stroke: 'url(#e-gold)' }) + corners(SPECIAL_LABEL[key], { fill: m });
}

export function back() {
  return `<rect x="1" y="1" width="98" height="138" rx="7" fill="#5a1426" stroke="#c9b48a" stroke-width=".9"/><rect x="5" y="5" width="90" height="130" rx="4.5" fill="url(#e-damask)" stroke="url(#e-gold)" stroke-width="1.6"/>`
    + `<rect x="7.6" y="7.6" width="84.8" height="124.8" rx="3" fill="none" stroke="url(#e-gold)" stroke-width=".5"/><circle cx="50" cy="70" r="18" fill="#5a1426" stroke="url(#e-gold)" stroke-width="2"/>${star(50, 70, 11, 'url(#e-gold)')}`;
}
