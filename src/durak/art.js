// Durak: Zeichnungen nach dem Entwurf. Rote Rückseiten, Narrenkappe und die Beerenranke am Tischrand.
import { backParts } from '../ui/karten.js';
import { rimPoint, tableGeo, seatBox } from '../ui/tisch.js';

const GOLD = '#e3b23c'; const RED = '#c8241c';
const r1 = (x) => Math.round(x * 10) / 10;

export const THEME = { rim: GOLD, felt: '#7d1512', line: 'none', plate: '#33201a', ink: '#fff3d6', onPlate: '#fff3d6', onInk: '#1c110d' };
export const BACK = backParts({ bg: RED, edge: '#ffe9bf', motif: `<path d="M0-20 13 0 0 20-13 0Z" fill="${GOLD}"/>` });

// Narrenkappe für den letzten Durak, Nullpunkt unten in der Mitte.
export const cap = (s = 1) => `<g transform="scale(${s})" stroke="#1a0f0a" stroke-width="2.5" stroke-linejoin="round"><path d="M-15 0C-16-14-26-16-31-6-34-24-14-32-4-18-2-28 2-28 4-18 14-32 34-24 31-6 26-16 16-14 15 0Z" fill="${RED}"/><path d="M-4-18C-10-12-8-4-6 0H6C8-4 10-12 4-18 2-26-2-26-4-18Z" fill="${GOLD}"/><circle cx="-31" cy="-3" r="4.5" fill="${GOLD}"/><circle cx="31" cy="-3" r="4.5" fill="${GOLD}"/><circle cy="-26" r="4.5" fill="${GOLD}"/></g>`;
// Zahl der Handkarten neben dem Kopf (sitzt in headSVG an der Stelle des Huts).
export const countBadge = (n) => `<g transform="translate(36 28)"><rect x="-11" y="-15" width="22" height="30" rx="4" fill="${RED}" stroke="#ffe9bf" stroke-width="2"/><text y="6" text-anchor="middle" font-family="Lilita One, Alegreya Sans, sans-serif" font-size="16" fill="#fff">${n}</text></g>`;
export const capSVG = () => `<svg viewBox="-38 -33 76 38" aria-hidden="true">${cap()}</svg>`;

// Ranke mit Blättern und Beeren rund um den Tisch (W × H wie das Tischfeld).
export function vineSVG(others, W, H) {
  const { h } = seatBox(others, W, H);
  const g = tableGeo(W, H, h);
  const d = Math.min(23, g.ry * 0.16);
  const at = (t) => rimPoint(t, g.rx - d, g.ry - d, g.cx, g.cy);
  // Gleichmäßig nach Bogenlänge abgetastet.
  const N = 600; const pts = []; let sum = 0; let last = at(0);
  for (let i = 0; i <= N; i++) { const p = at((i / N) * 2 * Math.PI); sum += Math.hypot(p[0] - last[0], p[1] - last[1]); pts.push([...p, sum]); last = p; }
  let j = 0;
  const on = (k, off) => {
    const z = k * sum;
    if (z < pts[j][2]) j = 0;
    while (j < N - 1 && pts[j + 1][2] < z) j++;
    const a = pts[j]; const b = pts[j + 1]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const f = Math.min(1, Math.max(0, (z - a[2]) / l));
    return [a[0] + (b[0] - a[0]) * f + ((b[1] - a[1]) / l) * off, a[1] + (b[1] - a[1]) * f - ((b[0] - a[0]) / l) * off, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI];
  };
  const waves = Math.max(8, Math.round(sum / 52));
  const steps = waves * 14;
  let line = '';
  for (let i = 0; i < steps; i++) { const [x, y] = on(i / steps, Math.sin((i / steps) * waves * 2 * Math.PI) * 5); line += (i ? 'L' : 'M') + r1(x) + ' ' + r1(y); }
  let leaves = '';
  for (let i = 0; i < waves * 2; i++) {
    const up = i % 2 ? -1 : 1; const k = (i + 0.5) / (waves * 2);
    const [x, y, a] = on(k, up * 5); const [bx, by] = on(k, up * -7); const r = i % 2 ? 5 : 4;
    leaves += `<path transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(a - up * 28)}) scale(.62)" d="M0 0C4-9 14-12 24-8 19 1 9 5 0 0Z" fill="${i % 3 ? GOLD : '#8d9b3a'}"/><circle cx="${r1(bx)}" cy="${r1(by)}" r="${r}" fill="${RED}"/><circle cx="${r1(bx - r * 0.3)}" cy="${r1(by - r * 0.3)}" r="${r1(r * 0.28)}" fill="#ffd9a0"/>`;
  }
  return `<svg class="vine" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${line}Z" fill="none" stroke="${GOLD}" stroke-width="3" stroke-linejoin="round"/>${leaves}</svg>`;
}
