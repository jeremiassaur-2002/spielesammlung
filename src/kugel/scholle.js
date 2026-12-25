// Kugelschieber: die Eisscholle. Felder, Nachbarn, Aufstellungen und was ein Schub bewirkt. Rein, ohne Oberfläche.
// Felder sind von 0 bis 60 durchgezählt, Zeile für Zeile von oben. Dreht man die Scholle um 180 Grad, wird Feld i zu 60 − i.

export const RADIUS = 4;
export const CELLS = [];
for (let r = -RADIUS; r <= RADIUS; r++) for (let q = Math.max(-RADIUS, -RADIUS - r); q <= Math.min(RADIUS, RADIUS - r); q++) CELLS.push([q, r]);
export const N = CELLS.length;
// Abstand von der Mitte: 0 in der Mitte, 4 am Rand der ganzen Scholle.
export const RING = CELLS.map(([q, r]) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)));
// Sechs Richtungen im Uhrzeigersinn ab rechts. Die Gegenrichtung liegt drei weiter.
export const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const INDEX = new Map(CELLS.map((c, i) => [c.join(), i]));
// NB[feld * 6 + richtung]: Nachbarfeld, −1 heißt: dort ist auch auf der ganzen Scholle nur Wasser.
export const NB = Int8Array.from({ length: N * 6 }, (_, k) => {
  const [q, r] = CELLS[Math.floor(k / 6)]; const [dq, dr] = DIRS[k % 6];
  const i = INDEX.get([q + dq, r + dr].join());
  return i === undefined ? -1 : i;
});
// Nachbar auf der Scholle in ihrer jetzigen Größe (size = Abstand des äußersten Rings, der noch da ist).
export const next = (i, d, size) => { const n = NB[i * 6 + d]; return n >= 0 && RING[n] <= size ? n : -1; };

// ---------- Aufstellungen ----------
// Gezeichnet für den, der unten sitzt (x). Der andere steht genau gegenüber, also um 180 Grad gedreht.
const PLANS = {
  kolonie: ['.....', '......', '.......', '........', '.........', '........', '.xx.xx.', 'xxxxxx', 'xx.xx'],
  fluegel: ['.....', '......', '.......', '........', '.........', 'x......x', 'xx...xx', 'xx..xx', 'xx.xx'],
  gemischt: ['...xx', '....xx', '.......', 'x..x....', 'xx...x...', 'x..x....', '.......', '....xx', '...xx'],
};
export const STARTS = Object.keys(PLANS);
export function startCells(id) {
  const plan = PLANS[id].join('');
  return Array.from({ length: N }, (_, i) => (plan[i] === 'x' ? 0 : plan[N - 1 - i] === 'x' ? 1 : null));
}

// ---------- Gruppe ----------
// Richtung 0 bis 2, in der zwei oder drei Felder lückenlos hintereinander liegen, sonst null. Ein einzelnes Feld: −1.
export function axisOf(group) {
  if (group.length === 1) return -1;
  const g = [...group].sort((a, b) => a - b); // damit liegt g[1] immer in Richtung 0, 1 oder 2 von g[0]
  for (let d = 0; d < 3; d++) if (g.every((c, k) => k === 0 || NB[g[k - 1] * 6 + d] === c)) return d;
  return null;
}

// Was passiert, wenn seat diese ein bis drei Kugeln in Richtung dir schiebt?
// Geht es, kommt { moves: [[von, nach], …], fell: Feld oder −1, pushed: Zahl der geschobenen Gegner } zurück, sonst { why }.
export function shove(cells, size, seat, group, dir) {
  if (!Array.isArray(group) || group.length < 1 || group.length > 3 || new Set(group).size !== group.length) return { why: 'gruppe' };
  if (group.some((c) => !Number.isInteger(c) || c < 0 || c >= N) || !Number.isInteger(dir) || dir < 0 || dir > 5) return { why: 'gruppe' };
  if (group.some((c) => cells[c] !== seat)) return { why: 'fremd' };
  const axis = axisOf(group);
  if (axis === null) return { why: 'reihe' };
  if (axis >= 0 && axis !== dir % 3) {
    // Seitwärts: Alle rutschen einen Schritt, dafür muss überall Platz sein. Schieben geht so nicht.
    const to = group.map((c) => next(c, dir, size));
    if (to.includes(-1)) return { why: 'selbst' };
    if (to.some((c) => cells[c] !== null)) return { why: 'seite' };
    return { moves: group.map((c, i) => [c, to[i]]), fell: -1, pushed: 0 };
  }
  const line = [...group].sort((a, b) => (dir < 3 ? b - a : a - b)); // vorderste zuerst
  const front = next(line[0], dir, size);
  if (front < 0) return { why: 'selbst' };
  if (cells[front] === seat) return { why: 'eigene' };
  const rivals = [];
  let c = front;
  while (c >= 0 && cells[c] === 1 - seat) { rivals.push(c); c = next(c, dir, size); }
  if (rivals.length && c >= 0 && cells[c] === seat) return { why: 'klemmt' };
  if (rivals.length >= line.length) return { why: 'schwach', need: rivals.length + 1 };
  const row = [...rivals.reverse(), ...line];
  const moves = row.map((x) => [x, next(x, dir, size)]);
  return { moves, fell: rivals.length && c < 0 ? row[0] : -1, pushed: rivals.length };
}
// Trägt einen Schub ein. moves ist so geordnet, dass jedes Ziel schon frei ist.
export function apply(cells, { moves }) {
  for (const [a, b] of moves) { if (b >= 0) cells[b] = cells[a]; cells[a] = null; }
}

// Alle erlaubten Schübe eines Platzes: { group, dir }
export function allShoves(cells, size, seat) {
  const out = [];
  for (let i = 0; i < N; i++) {
    if (cells[i] !== seat) continue;
    const groups = [[i]];
    for (let d = 0; d < 3; d++) {
      const b = next(i, d, size);
      if (b < 0 || cells[b] !== seat) continue;
      groups.push([i, b]);
      const c = next(b, d, size);
      if (c >= 0 && cells[c] === seat) groups.push([i, b, c]);
    }
    for (const group of groups) for (let dir = 0; dir < 6; dir++) if (shove(cells, size, seat, group, dir).moves) out.push({ group, dir });
  }
  return out;
}
export const canMove = (cells, size, seat) => cells.some((x, i) => {
  if (x !== seat) return false;
  for (let d = 0; d < 6; d++) { const n = next(i, d, size); if (n >= 0 && cells[n] === null) return true; }
  return false;
}) || allShoves(cells, size, seat).length > 0;

// ---------- Eine ganze Runde ----------
export const GOALS = { sechs: 6, vier: 4 };
export const QUIET = 40; // so viele Züge ohne Platscher hält der Rand
export const WARN = 10; // so viele Züge vorher zeigt er Risse
export const SMALLEST = 1; // kleiner als sieben Felder wird die Scholle nicht

// Ein Zug samt allem, was daraus folgt. Verändert s.
export function play(s, seat, group, dir) {
  const res = shove(s.cells, s.size, seat, group, dir);
  if (!res.moves) return res;
  apply(s.cells, res);
  s.count++;
  s.broke = null;
  if (res.fell >= 0) { s.out[seat]++; s.quiet = 0; } else s.quiet++;
  s.last = { seat, group: [...group].sort((a, b) => a - b), dir, pushed: res.pushed, fell: res.fell >= 0 };
  const goal = GOALS[s.cfg.ziel];
  let over = s.out[seat] >= goal;
  if (!over && s.cfg.rand === 'bricht' && s.quiet >= QUIET) {
    if (s.size > SMALLEST) {
      // Der äußere Ring bricht weg. Wer darauf steht, fällt ins Wasser und zählt für den anderen.
      s.broke = [];
      for (let i = 0; i < N; i++) if (RING[i] === s.size && s.cells[i] !== null) { s.broke.push([i, s.cells[i]]); s.out[1 - s.cells[i]]++; s.cells[i] = null; }
      s.size--; s.quiet = 0;
      over = s.out.some((n) => n >= goal);
    } else over = true;
  }
  s.turn = 1 - seat;
  if (!over && !canMove(s.cells, s.size, s.turn)) {
    if (canMove(s.cells, s.size, seat)) s.turn = seat; // Wer nicht ziehen kann, setzt aus
    else over = true;
  }
  if (over) Object.assign(s, { phase: 'end', turn: null, winner: s.out[0] === s.out[1] ? null : s.out[0] > s.out[1] ? 0 : 1 });
  return res;
}
// Züge, bis der Rand bricht, oder null, wenn er nicht (mehr) bricht.
export const untilBreak = (s) => (s.cfg.rand === 'bricht' && s.size > SMALLEST && s.phase === 'play' ? QUIET - s.quiet : null);
