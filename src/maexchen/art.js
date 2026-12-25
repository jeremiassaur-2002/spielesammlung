// Zeichnungen: Bierkrüge als Leben, Rautentuch, Bierdeckel, Lederbecher, Würfel.
import { dieSVG } from '../ui/dice.js';
import { nameOf } from '../names.js';
import { esc } from './text.js';

const INK = '#12305f';
export const die = (n) => dieSVG(n, { bg: '#fff', ink: INK });
const mug = (full) => `<svg viewBox="-16 -20 37 37" aria-hidden="true"><path d="M9-6h6a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H9" fill="none" stroke="#1b3f7a" stroke-width="3.5"/><rect x="-11" y="-12" width="21" height="27" rx="3" fill="${full ? '#f5b72e' : '#e6eef8'}" stroke="#1b3f7a" stroke-width="2.5"/>${full ? '<path d="M-14-10a5 5 0 0 1 6-7 6 6 0 0 1 10-1 5 5 0 0 1 9 3 4 4 0 0 1 1 7q-13 4-26-2Z" fill="#fff" stroke="#1b3f7a" stroke-width="2"/><path d="M-5-2v12M4-2v12" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>' : ''}</svg>`;
export const mugs = (n, max) => `<span class="mx-mugs" style="--n:${max > 3 ? Math.ceil(max / 2) : max}" role="img" aria-label="${n} von ${max} Leben">${Array.from({ length: max }, (_, i) => mug(i < n)).join('')}</span>`;
export const cloth = () => '<svg class="mx-cloth" aria-hidden="true"><defs><pattern id="mx-r" width="44" height="64" patternUnits="userSpaceOnUse" patternTransform="skewX(-8)"><rect width="44" height="64" fill="#fff"/><path d="M22 0 44 32 22 64 0 32Z" fill="#7fb0e3"/></pattern></defs><rect width="100%" height="100%" fill="url(#mx-r)"/></svg>';
// Der Name kann in namen.js lang sein, dann wird die Schrift kleiner.
export function mat() {
  const name = nameOf('maexchen');
  return `<svg class="mx-mat" viewBox="-124 -124 248 254" aria-hidden="true"><rect x="-118" y="-112" width="236" height="236" rx="34" fill="rgba(18,48,95,.3)"/><rect x="-118" y="-118" width="236" height="236" rx="34" fill="#fffaf0"/><rect x="-106" y="-106" width="212" height="212" rx="26" fill="none" stroke="#1d5fae" stroke-width="5"/><path id="mx-t" d="M-84-60q84-34 168 0" fill="none"/><text font-family="Ribeye, serif" font-size="${Math.min(30, Math.round(245 / Math.max(1, name.length)))}" fill="#1d5fae"><textPath href="#mx-t" startOffset="50%" text-anchor="middle">${esc(name)}</textPath></text></svg>`;
}
export const cup = () => '<svg class="mx-cup" viewBox="-50 -56 100 124" aria-hidden="true"><path d="M-44 52-34-50H34L44 52Z" fill="#7a3f1d"/><path d="M4 52 6-50H34L44 52Z" fill="#5e2d12"/><ellipse cy="-50" rx="34" ry="5" fill="#8d4d26"/><ellipse class="mx-hole" cy="52" rx="44" ry="12" fill="#2d1408"/><path d="M-36-34h72M-42 34h84" stroke="#d9a15c" stroke-width="3" stroke-dasharray="6 5"/></svg>';
const line = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const MENU = line('M4 6h16M4 12h16M4 18h16');
