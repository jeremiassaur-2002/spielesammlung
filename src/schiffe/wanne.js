// Schiffe: die Wanne. Felder, Boote, Abstand und Treffer als reine Rechnung, ohne Oberfläche und Netz.
// Ein Feld ist eine Zahl von 0 bis 99, erst nach rechts, dann nach unten. Ein Boot { x, y, hoch } beginnt links oben und
// liegt quer oder hochkant. Wie lang es ist, sagt sein Platz in der Flotte.
export const SIZE = 10;
export const N = SIZE * SIZE;
export const FLEETS = { zehn: [5, 4, 4, 3, 3, 3, 2, 2, 2, 2], fuenf: [5, 4, 3, 3, 2] };

export const at = (x, y) => y * SIZE + x;
export const fieldName = (c) => `${'ABCDEFGHIJ'[c % SIZE]} ${Math.floor(c / SIZE) + 1}`;
export const cellsOf = (n, { x, y, hoch }) => Array.from({ length: n }, (_, i) => at(hoch ? x : x + i, hoch ? y + i : y));
export const inside = (n, { x, y, hoch }) => x >= 0 && y >= 0 && (hoch ? x : x + n - 1) < SIZE && (hoch ? y + n - 1 : y) < SIZE;
// So weit in die Wanne geschoben, dass das ganze Boot Platz hat.
export const clamp = (n, { x, y, hoch }) => ({ x: Math.max(0, Math.min(SIZE - (hoch ? 1 : n), x)), y: Math.max(0, Math.min(SIZE - (hoch ? n : 1), y)), hoch });
// Dreht das Boot um sein Teil Nummer grip.
export const turned = (n, { x, y, hoch }, grip) => clamp(n, hoch ? { x: x - grip, y: y + grip, hoch: false } : { x: x + grip, y: y - grip, hoch: true });

// Die bis zu acht Felder rundherum, dazu nur die über Eck und nur die geraden.
const near = (dirs) => Array.from({ length: N }, (_, c) => dirs.map(([dx, dy]) => [(c % SIZE) + dx, Math.floor(c / SIZE) + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < SIZE && y < SIZE).map(([x, y]) => at(x, y)));
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
export const SIDES = near(STRAIGHT);
export const CORNERS = near(DIAGONAL);
export const RINGS = near([...STRAIGHT, ...DIAGONAL]);

// Nummern der Boote, die einem anderen im Weg liegen. gap: Rundherum muss ein Feld frei bleiben.
export function clashes(fleet, boats, gap) {
  const owner = Array.from({ length: N }, () => []);
  const cells = boats.map((b, i) => cellsOf(fleet[i], b));
  cells.forEach((cs, i) => { for (const c of cs) owner[c].push(i); });
  return cells.flatMap((cs, i) => (cs.some((c) => [c, ...(gap ? RINGS[c] : [])].some((k) => owner[k].some((j) => j !== i))) ? [i] : []));
}

// Alle Lagen für ein Boot dieser Länge.
const SPOTS = new Map();
export function spots(n) {
  if (!SPOTS.has(n)) {
    const out = [];
    for (const hoch of [false, true]) for (let c = 0; c < N; c++) { const b = { x: c % SIZE, y: Math.floor(c / SIZE), hoch }; if (inside(n, b)) out.push({ boat: b, cells: cellsOf(n, b) }); }
    SPOTS.set(n, out);
  }
  return SPOTS.get(n);
}

// Eine zufällige erlaubte Aufstellung. rnd wie in partie.js.
export function randomFleet(fleet, gap, rnd) {
  for (;;) {
    const shut = new Uint8Array(N); const boats = [];
    for (const n of fleet) {
      const free = spots(n).filter(({ cells }) => cells.every((c) => !shut[c]));
      if (!free.length) break;
      const { boat, cells } = rnd.pick(free);
      boats.push({ ...boat });
      for (const c of cells) { shut[c] = 1; if (gap) for (const k of RINGS[c]) shut[k] = 1; }
    }
    if (boats.length === fleet.length) return boats;
  }
}

// ---------- Was der Schütze weiß ----------
export const OPEN = 0; export const WATER = 1; export const HIT = 2; export const SUNK = 3;
// shots: [[Feld, 0 daneben | 1 Treffer | 2 versenkt]], boats: Boote, die er kennt (die versenkten), sonst null.
export function chart(fleet, shots, boats, gap) {
  const m = new Uint8Array(N);
  for (const [c, r] of shots) m[c] = r ? HIT : WATER;
  const rest = [];
  fleet.forEach((n, i) => {
    const b = boats && boats[i];
    if (!b) { rest.push(n); return; }
    const cells = cellsOf(n, b);
    for (const c of cells) m[c] = SUNK;
    if (gap) for (const c of cells) for (const k of RINGS[c]) if (m[k] === OPEN) m[k] = WATER;
  });
  // Mit Abstand liegt über Eck von einem Treffer nie etwas.
  if (gap) for (let c = 0; c < N; c++) if (m[c] === HIT) for (const k of CORNERS[c]) if (m[k] === OPEN) m[k] = WATER;
  return { m, rest };
}
