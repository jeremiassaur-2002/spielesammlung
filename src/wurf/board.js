// Noch ein Wurf: Zeichnungen. Ein roter Berg mit elf Wegen, die alle von unten nach oben führen.
import { LANES, LEN, shown } from './engine.js';

export const INK = '#3a0707';
const GOLD = '#ffd43a';
const CW = 33; // Breite eines Wegs
const CH = 28; // Höhe einer Stufe
const X0 = 13.5;
const YB = 384; // Fuß des Bergs
const r1 = (x) => Math.round(x * 10) / 10;
export const cx = (lane) => X0 + CW * (lane - 2) + CW / 2;
export const cy = (h) => YB - CH * h + CH / 2; // h = 1 ist die unterste Stufe

// Jeder Platz hat eine eigene Form und Farbe, damit man sie auch ohne Farben unterscheiden kann.
export const FIGURES = [
  { shape: 'dreieck', color: '#3fd0ff', d: '<path d="M0-9 9 6.500H-9Z"/>' },
  { shape: 'kreis', color: '#7ef0a0', d: '<circle r="7.500"/>' },
  { shape: 'quadrat', color: '#e3c4ff', d: '<rect x="-6.500" y="-6.500" width="13" height="13" rx="2.500"/>' },
  { shape: 'raute', color: '#ffffff', d: '<path d="M0-9 8.500 0 0 9-8.500 0Z"/>' },
  { shape: 'sechseck', color: '#4a6bff', d: '<path d="M0-8.500 7.400-4.200V4.200L0 8.500-7.400 4.200V-4.200Z"/>' },
  { shape: 'kreuz', color: '#1d1d2b', line: '#fff', d: '<path d="M-3-8H3V-3H8V3H3V8H-3V3H-8V-3H-3Z"/>' },
];
const figure = (i, x = 0, y = 0, k = 1) => { const f = FIGURES[i % FIGURES.length]; return `<g transform="translate(${r1(x)} ${r1(y)}) scale(${k})" fill="${f.color}" stroke="${f.line || INK}" stroke-width="2" stroke-linejoin="round">${f.d}</g>`; };
export const badgeSVG = (i) => `<svg class="fig" viewBox="-10 -10 20 20" aria-hidden="true">${figure(i)}</svg>`;

// ---------- Würfel ----------
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
export const dieSVG = (n) => `<svg class="die" viewBox="-25 -25 50 53" role="img" aria-label="Würfel ${n}"><rect x="-25" y="-22" width="50" height="50" rx="10" fill="#000" opacity=".25"/><rect x="-25" y="-25" width="50" height="50" rx="10" fill="#fff"/>${PIPS[n].map(([x, y]) => `<circle cx="${x * 13}" cy="${y * 13}" r="4.800" fill="#1b1b1b"/>`).join('')}</svg>`;

// ---------- Berg ----------
const tops = LANES.map((l) => YB - CH * LEN[l] - 17);
const ledge = (l, i) => {
  const x = X0 + CW * i; const y = tops[i];
  if (i < 5) return `L${r1(x - 3)} ${y + 9}L${r1(x + 6)} ${y}L${r1(x + CW - 3)} ${y + 2}`;
  if (i === 5) return `L${r1(x - 3)} ${y + 9}L${r1(x + 6)} ${y}L${r1(x + CW - 6)} ${y}L${r1(x + CW + 3)} ${y + 9}`;
  return `L${r1(x + 3)} ${y + 2}L${r1(x + CW - 6)} ${y}L${r1(x + CW + 3)} ${y + 9}`;
};
// Links und rechts läuft der Hang aus, damit auf breiten Bildschirmen keine Kante zu sehen ist.
const HILL = `M-900 ${YB + 46}V${YB + 20}L-160 ${YB + 4}L-70 ${YB - 34}L-24 ${YB - 44}L0 ${YB - 70}${LANES.map(ledge).join('')}L390 ${YB - 70}L414 ${YB - 44}L460 ${YB - 34}L550 ${YB + 4}L1290 ${YB + 20}V${YB + 46}Z`;
const SHADE = `M195 ${tops[5]}L201 ${tops[5]}L213.500 ${tops[5] + 9}${LANES.slice(6).map((l, n) => ledge(l, n + 6)).join('')}L390 ${YB - 70}L414 ${YB - 44}L460 ${YB - 34}L550 ${YB + 4}L1290 ${YB + 20}V${YB + 46}H195Z`;
const BACK = 'M-900 430V330L-420 268L-330 300L-210 214L-120 262L-60 226L0 250L52 178 92 214 140 120 195 60 250 126 300 206 344 168 390 236L450 214L540 276L640 222L760 300L1290 340V430Z';

const flag = (l, seat) => {
  const x = cx(l); const y = cy(LEN[l]);
  const f = seat === null ? null : FIGURES[seat % FIGURES.length];
  return `<path d="M${x - 7} ${y + 11}V${y - 13}" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M${x - 6} ${y - 13}h17l-5 6 5 6h-17Z" fill="${f ? f.color : GOLD}"${f && f.line ? ` stroke="${f.line}" stroke-width="1.500"` : ''}/>`;
};

export function bergSVG() {
  return `<svg class="berg" viewBox="0 0 390 430" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Roter Berg mit elf Wegen von 2 bis 12, alle führen von unten nach oben">
<circle cx="66" cy="66" r="30" fill="#ff8a4a"/><circle cx="66" cy="66" r="42" fill="none" stroke="#ff8a4a" stroke-width="3" opacity=".45"/>
<path d="${BACK}" fill="#7f1513"/><path d="${HILL}" fill="#d92d22"/><path d="${SHADE}" fill="#bd2219"/>
${LANES.map((l) => `<path d="M${cx(l)} ${cy(1)}V${cy(LEN[l])}" stroke="#f9806a" stroke-width="2.500" opacity=".75"/>${Array.from({ length: LEN[l] - 1 }, (_, k) => `<circle cx="${cx(l)}" cy="${cy(k + 1)}" r="5" fill="#a81b13" stroke="#ffc2b3" stroke-width="2"/>`).join('')}`).join('')}
<g class="flags"></g>
${LANES.map((l) => `<g class="no" data-lane="${l}"><circle cx="${cx(l)}" cy="${YB + 22}" r="14.500" stroke="${INK}" stroke-width="2.500"/><text x="${cx(l)}" y="${YB + 27.5}" text-anchor="middle">${l}</text></g>`).join('')}
<g class="trail"></g><g class="camps"></g><g class="team"></g></svg>`;
}

// Der Kletterer trägt einen gelben Helm.
export const climberSVG = () => `<circle r="21" fill="${GOLD}" opacity=".28"/><circle r="13.500" fill="#fff" stroke="${INK}" stroke-width="2"/><path d="M-9.500 0a9.500 9.500 0 0 1 19 0Z" fill="#ffb400" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M-12 .5h24" stroke="${INK}" stroke-width="2.500" stroke-linecap="round"/><circle cx="-3.500" cy="5" r="1.600" fill="${INK}"/><circle cx="3.500" cy="5" r="1.600" fill="${INK}"/>`;

// So stehen mehrere Lager nebeneinander auf einer Stufe.
const SPOTS = {
  1: [[0, 0]], 2: [[-7.5, 0], [7.5, 0]], 3: [[-8, 4.5], [8, 4.5], [0, -6]], 4: [[-7, -6], [7, -6], [-7, 6.5], [7, 6.5]],
  5: [[-9.5, -6], [0, -6], [9.5, -6], [-5, 6.5], [5, 6.5]], 6: [[-9.5, -6], [0, -6], [9.5, -6], [-9.5, 6.5], [0, 6.5], [9.5, 6.5]],
};
const SIZE = { 1: 1, 2: 0.86, 3: 0.7, 4: 0.66, 5: 0.55, 6: 0.55 };

// Alles Bewegliche: Spur des laufenden Zugs, Lager, Fahnen und wo die Kletterer stehen.
export function layersOf(v, on = shown(v)) {
  const climbers = Object.keys(on).map((l) => ({ lane: +l, h: on[l], from: v.camps[v.turn][l] }));
  const trail = climbers.map((c) => `<path d="M${cx(c.lane)} ${cy(Math.max(1, c.from))}V${cy(c.h)}" stroke="${GOLD}" stroke-width="9" stroke-linecap="round" opacity=".9"/>`).join('');
  let camps = '';
  for (const l of LANES) {
    if (v.peaks[l] !== null) continue;
    for (let h = 1; h < LEN[l]; h++) {
      const who = v.camps.flatMap((c, i) => (c[l] === h ? [i] : []));
      who.forEach((i, k) => { const [x, y] = SPOTS[who.length][k]; camps += figure(i, cx(l) + x, cy(h) + y, SIZE[who.length]); });
    }
  }
  return { climbers, trail, camps, flags: LANES.map((l) => flag(l, v.peaks[l])).join('') };
}
