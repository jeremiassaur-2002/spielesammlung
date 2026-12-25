// Küchentisch mit Spitzendecke, Schildchen an den Köpfen, Kartenrücken, und wo am Tisch was liegt.
import { rimPath, rimPoint, tableGeo, headSVG } from '../ui/tisch.js';

export const C = { ink: '#23290c', olive: '#6d7a28', cream: '#fbf6e6', red: '#c3281f', rim: '#4a2f1c', wood: '#6b4527', felt: '#a3b053', gold: '#e8b13a' };
const r1 = (x) => Math.round(x * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Rückseite: blauer Stoff mit weißen Punkten
const DOTS = [[0, 0, 7], [0, -20, 4.5], [0, 20, 4.5], [-14, -10, 3.5], [14, -10, 3.5], [-14, 10, 3.5], [14, 10, 3.5], [-14, -33, 3.5], [14, -33, 3.5], [-14, 33, 3.5], [14, 33, 3.5], [0, 39, 3], [0, -39, 3]];
export const BACK = { bg: '#24507a', motif: `<g fill="#fff">${DOTS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>` };

// Plätze: 0 unten (man selbst), 1 links, 2 oben, 3 rechts. full: Auch unten sitzt jemand (Zuschauer), sonst liegt dort die Hand.
export function layout(W, H, full = false) {
  const small = H < 330;
  const w = small ? clamp(W * 0.29, 86, 132) : clamp(W / 3.6, 92, 124); const h = small ? 44 : 94;
  const side = small ? h / 2 + (H < 215 ? 2 : 24) : Math.max(h / 2 + 30, H * 0.3);
  const g = tableGeo(W, H, h);
  const left = Math.max(w / 2 + 6, g.cx - g.rx + 10); // auf breiten Schirmen direkt an die Tischkante
  const seats = [full ? { x: W / 2, y: H - h / 2 - 2 } : null, { x: left, y: side }, { x: W / 2, y: h / 2 + 2 }, { x: W - left, y: side }];
  const top = h + 8; const bottom = H - (full ? h + 6 : 14) - 34; const free = Math.max(40, bottom - top);
  // Genug Platz: Karten liegen vor ihrem Spieler. Flacher Tisch: vier nebeneinander.
  const flat = free < 150 && W > 1.2 * free;
  const cw = flat ? clamp(Math.min(free / 1.46, W / 5), 30, 74) : clamp(Math.min(free / 1.43 / 2.04, W * 0.2), 40, 92);
  const cy = (top + bottom) / 2; const ch = cw * 1.43; const cx = W / 2;
  const at = flat
    ? [[1.62, 0.02, 5], [-1.62, 0.02, -6], [-0.54, -0.02, -2], [0.54, -0.02, 3]].map(([x, y, a]) => ({ x: cx + x * cw, y: cy + y * ch, a }))
    : [[0, 0.51, -3], [-1.1, 0.06, -8], [0, -0.51, 2], [1.1, 0.04, 8]].map(([x, y, a]) => ({ x: cx + x * cw, y: cy + y * ch, a }));
  return { small, w, h, g, seats, at, cw, flat, top, bottom, cy, note: H - (full ? h + 10 : 18) - 16 };
}

// Punkte in gleichen Abständen entlang des Randes.
function along(rx, ry, cx, cy, gap) {
  let sum = 0; let last = null;
  const pts = Array.from({ length: 721 }, (_, i) => { const p = rimPoint((i / 360) * Math.PI, rx, ry, cx, cy); if (last) sum += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p; return [sum, p]; });
  const n = Math.max(8, Math.round(sum / gap)); let j = 0;
  return Array.from({ length: n }, (_, i) => { while (pts[j][0] < (i / n) * sum) j++; return pts[j][1]; });
}
const dots = (pts, r, c) => `<path d="${pts.map(([x, y]) => `M${r1(x - r)} ${r1(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join('')}" fill="${c}"/>`;
// Tisch mit Spitzendecke: Bögen am Rand, zwei Reihen Löcher, innen glatter Stoff.
export function tableSVG(W, H, g) {
  const { cx, cy } = g; const s = clamp(Math.min(g.rx, g.ry) / 165, 0.5, 1.1);
  const at = (d) => [g.rx - d * s, g.ry - d * s, cx, cy];
  return `<path d="${rimPath(g.rx, g.ry, cx, cy + 9)}" fill="rgba(0,0,0,.26)"/><path d="${rimPath(g.rx, g.ry, cx, cy)}" fill="${C.rim}"/><path d="${rimPath(...at(10))}" fill="${C.wood}"/>
${dots(along(...at(30), 21 * s), r1(13 * s), C.cream)}<path d="${rimPath(...at(29))}" fill="${C.cream}"/>${dots(along(...at(30), 21 * s), r1(4.4 * s), C.wood)}${dots(along(...at(45), 13 * s), r1(2.6 * s), C.olive)}<path d="${rimPath(...at(55))}" fill="${C.felt}"/><path d="${rimPath(...at(61))}" fill="none" stroke="${C.cream}" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="3 5"/>`;
}

// Schildchen am Kopf: Re, Kontra oder ein Fragezeichen. Nullpunkt ist der Scheitel (siehe headSVG).
const LABEL = { re: ['Re', 38, 18], ko: ['Kontra', 52, 15], '?': ['?', 28, 18] };
const tag = (p) => { const [t, w, f] = LABEL[p]; return `<g transform="translate(25 2)"><rect x="${-w / 2}" y="-13" width="${w}" height="26" rx="13" fill="${p === '?' ? '#fff' : C.gold}" stroke="${C.ink}" stroke-width="2.5"/><text y="${r1(f / 3)}" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-weight="800" font-size="${f}" fill="${C.ink}">${t}</text></g>`; };
export const face = (name, seat, p) => headSVG(name, seat, { ink: C.ink, hat: p ? tag(p) : '' });

export const ICON = {
  menu: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.5h16M3 11h16M3 16.5h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
};
