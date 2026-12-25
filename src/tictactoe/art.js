// Tic Tac Toe: Zeichnungen wie mit dem Stift auf Karopapier. Farben kommen aus den CSS-Variablen --p0 und --p1.
export const SIZE = 342;
const THIRD = SIZE / 3;
const STEP = 35; // Abstand der Kästchen in einem kleinen Feld

// Mitte und Radius eines Kästchens. n: 9 oder 81
export function spotOf(n, i) {
  if (n === 9) return { x: THIRD * (i % 3) + 57, y: THIRD * Math.floor(i / 3) + 57, r: 46 };
  const f = Math.floor(i / 9); const c = i % 9;
  const m = spotOf(9, f);
  return { x: m.x + ((c % 3) - 1) * STEP, y: m.y + (Math.floor(c / 3) - 1) * STEP, r: 16 };
}
export const fieldBox = (f) => ({ x: THIRD * (f % 3) + 3.5, y: THIRD * Math.floor(f / 3) + 3.5, w: THIRD - 7 });
// Kästchen unter dem Finger. target: dieses Feld fängt auch knapp daneben liegende Finger.
export function cellAt(n, x, y, target = null) {
  const at = (v, size) => Math.max(0, Math.min(2, Math.floor(v / size)));
  if (n === 9) return at(y, THIRD) * 3 + at(x, THIRD);
  let f = at(y, THIRD) * 3 + at(x, THIRD);
  if (target !== null) { const b = fieldBox(target); if (x > b.x - 14 && x < b.x + b.w + 14 && y > b.y - 14 && y < b.y + b.w + 14) f = target; }
  const m = spotOf(9, f);
  return f * 9 + at(y - m.y + STEP * 1.5, STEP) * 3 + at(x - m.x + STEP * 1.5, STEP);
}

// Kreuz (Platz 0) und Kreis (Platz 1), gezeichnet um den Nullpunkt mit Radius 40.
const STROKES = [['M-32-34C-12-12 12 14 34 33', 'M33-35C14-10-10 12-33 35'], ['M8-37C-20-42-38-18-36 4c2 22 18 36 38 33 24-3 38-22 35-43C34-26 18-39-4-36']];
export const markSVG = (seat, width = 11) => `<g class="ink p${seat}" stroke-width="${width}">${STROKES[seat].map((d) => `<path pathLength="1" d="${d}"/>`).join('')}</g>`;
// Jedes Zeichen sitzt ein bisschen anders, wie von Hand.
const wobble = (i, k) => (((i + 3) * (k * 37 + 53)) % 17) / 8 - 1;
export const markAt = (n, i, seat) => {
  const { x, y, r } = spotOf(n, i);
  return `<g transform="translate(${(x + wobble(i, 1) * r * 0.05).toFixed(1)} ${(y + wobble(i, 2) * r * 0.05).toFixed(1)}) rotate(${(wobble(i, 3) * 7).toFixed(1)}) scale(${(r / 44).toFixed(3)})">${markSVG(seat, n === 9 ? 11 : 14)}</g>`;
};
export const bigMark = (f, seat) => { const { x, y } = spotOf(9, f); return `<g transform="translate(${x} ${y}) rotate(${(wobble(f, 4) * 5).toFixed(1)}) scale(1.12)">${markSVG(seat, 10)}</g>`; };
export const icon = (seat) => `<svg viewBox="-46 -46 92 92" aria-hidden="true">${markSVG(seat, 15)}</svg>`;

// Strich durch die drei, die gewonnen haben (Kästchen oder Felder, beide 3 × 3).
export function strike([a, , c], seat) {
  const p = spotOf(9, a); const q = spotOf(9, c);
  const d = Math.hypot(q.x - p.x, q.y - p.y); const ex = ((q.x - p.x) / d) * 46; const ey = ((q.y - p.y) / d) * 46;
  return `<g class="ink strike p${seat}"><path pathLength="1" d="M${p.x - ex} ${p.y - ey}Q${(p.x + q.x) / 2 + ey * 0.12} ${(p.y + q.y) / 2 - ex * 0.12} ${q.x + ex} ${q.y + ey}"/></g>`;
}

const FINE = Array.from({ length: 9 }, (_, f) => { const { x, y } = spotOf(9, f); const a = STEP / 2; return `<path d="M${x - a} ${y - 49}q-1.500 50 .5 98M${x + a} ${y - 48}q1 50-.5 96M${x - 49} ${y - a}q50 1.500 98-.5M${x - 48} ${y + a}q50-1 96 .5"/>`; }).join('');
const MAIN = '<path d="M115 7c-4 70 3 180-2 327"/><path d="M228 5c4 90-4 200 1 331"/><path d="M6 114c90-5 210 4 330-1"/><path d="M7 229c110 4 200-4 329 1"/>';
export const boardSVG = (n) => `<svg viewBox="0 0 ${SIZE} ${SIZE}" aria-hidden="true"><g class="tgt"></g><g class="lastc"></g><g class="hintc"></g>
${n === 81 ? `<g class="grid fine">${FINE}</g>` : ''}<g class="grid${n === 81 ? ' mid' : ''}">${MAIN}</g><g class="marks"></g><g class="bigs"></g><g class="ghost"></g><g class="win"></g></svg>`;

// Strichliste der Siege in Fünferbündeln
export function tallySVG(n) {
  if (n > 15) return `<svg viewBox="0 0 60 36" class="tally"><text x="2" y="29">${n}</text></svg>`;
  const w = Math.max(1, Math.ceil(n / 5)) * 52;
  return `<svg viewBox="0 0 ${w} 36" class="tally" style="width:${w}px" aria-hidden="true">${Array.from({ length: n }, (_, i) => {
    const g = Math.floor(i / 5) * 52; const k = i % 5;
    return k === 4 ? `<path d="M${g + 2} 28 ${g + 44} 8"/>` : `<path d="M${g + 8 + k * 9} 5l-1 ${26 + (k % 2)}"/>`;
  }).join('')}</svg>`;
}

export const pencil = (color) => `<svg viewBox="0 0 40 142" aria-hidden="true"><path d="M17 10 20 1l3 9Z" fill="${color}"/><path d="M12 26 16 9h8l4 17Z" fill="#e9edf5" stroke="#22304a" stroke-width="2" stroke-linejoin="round"/><rect x="8" y="25" width="24" height="114" rx="5" fill="${color}" stroke="#22304a" stroke-width="2"/><rect x="8" y="104" width="24" height="10" fill="#22304a" opacity=".25"/><path d="M14 34v62" stroke="#fff" stroke-width="3.500" stroke-linecap="round" opacity=".5"/></svg>`;
export const ICON = {
  menu: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.500h16M3 11h16M3 16.500h16" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>',
  bulb: '<svg viewBox="-11 -11 22 22" aria-hidden="true"><path d="M-3.500 4.500C-3.500 2-6.500 0-6.500-4a6.500 6.500 0 0 1 13 0C6.500 0 3.500 2 3.500 4.500Z" fill="#ffd43a"/><path d="M-3 7h6M-2 9.500h4" stroke="#ffd43a" stroke-width="2" stroke-linecap="round"/></svg>',
  pen: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 19l1.200-5L14.500 3.700a1.800 1.800 0 0 1 2.500 0l1.300 1.300a1.800 1.800 0 0 1 0 2.500L8 17.800Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
};
