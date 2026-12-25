// Kugelschieber: vom Finger zum Schub. Antippen, Wischen und Ziehen als reine Rechnung, damit die Tests sie prüfen können.
// Eine Wahl ist { group: [Felder], dir: Richtung oder null, why: Satz, warum es so nicht geht, oder null }.
import { CELLS, DIRS, NB, axisOf, next, shove } from './scholle.js';
import { reason } from './rules.js';

export const NONE = { group: [], dir: null, why: null };
const H = Math.sqrt(3) / 2;
// Mittelpunkt eines Feldes, ein Feld ist 1 breit
export const spot = (c) => { const [q, r] = CELLS[c]; return { x: q + r / 2, y: r * H }; };
const UNIT = DIRS.map(([q, r]) => ({ x: q + r / 2, y: r * H }));
// Feld unter einem Punkt, −1 im Wasser
export function cellAt(x, y) {
  let best = -1; let near = 0.36; // Abstand im Quadrat
  CELLS.forEach((_, c) => { const p = spot(c); const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < near) { near = d; best = c; } });
  return best;
}
const toward = (x, y) => UNIT.reduce((b, u, d) => (u.x * x + u.y * y > UNIT[b].x * x + UNIT[b].y * y ? d : b), 0);
export function middle(group) {
  const p = group.map(spot);
  return { x: p.reduce((a, b) => a + b.x, 0) / p.length, y: p.reduce((a, b) => a + b.y, 0) / p.length };
}
// Die Kugel, die in Richtung dir am weitesten vorn liegt. Neben ihr steht der Pfeil.
export const lead = (group, dir) => group.reduce((a, b) => { const p = spot(a); const q = spot(b); const u = UNIT[dir]; return q.x * u.x + q.y * u.y > p.x * u.x + p.y * u.y + 1e-6 ? b : a; });

// Wahl mit Richtung: geht der Schub, oder warum nicht?
export function aimed(s, seat, group, dir) {
  const res = shove(s.cells, s.size, seat, group, dir);
  return res.moves ? { group, dir, why: null } : { group, dir: null, why: reason(res) };
}
const only = (group) => ({ group, dir: null, why: null });

// Finger liegt auf der eigenen Kugel start und steht jetzt (dx, dy) Felder daneben.
export function stroke(s, seat, sel, start, dx, dy) {
  const mine = (c) => c >= 0 && s.cells[c] === seat;
  const held = sel.includes(start);
  if (Math.hypot(dx, dy) < 0.55) return only(held ? sel : [start]);
  const dir = toward(dx, dy);
  const steps = Math.max(1, Math.round(dx * UNIT[dir].x + dy * UNIT[dir].y));
  if (held && sel.length > 1) {
    // Eine fertige Gruppe zieht man in die Richtung. Liegt dort noch eine eigene Kugel, kommt sie dazu.
    const tip = next(lead(sel, dir), dir, s.size);
    if (sel.length < 3 && axisOf(sel) === dir % 3 && mine(tip)) return only([...sel, tip].sort((a, b) => a - b));
    return aimed(s, seat, sel, dir);
  }
  const run = [start];
  while (run.length < 3 && mine(next(run[run.length - 1], dir, s.size))) run.push(next(run[run.length - 1], dir, s.size));
  if (steps < run.length) return only(run.slice(0, steps + 1).sort((a, b) => a - b));
  const group = [...run].sort((a, b) => a - b);
  if (mine(next(run[run.length - 1], dir, s.size))) return { group, dir: null, why: 'Mehr als drei auf einmal geht nicht.' };
  return aimed(s, seat, group, dir);
}

// Ein Feld wurde angetippt, (x, y) ist der genaue Punkt. go: Die gewählte Richtung wurde noch einmal angetippt, also los.
export function tap(s, seat, now, cell, { x, y } = spot(cell)) {
  const { group, dir } = now;
  if (s.cells[cell] === seat) {
    if (group.includes(cell)) {
      if (dir !== null) return only(group);
      const rest = group.filter((c) => c !== cell);
      return only(rest.length && axisOf(rest) !== null ? rest : group.length > 1 ? [cell] : []);
    }
    const more = [...group, cell].sort((a, b) => a - b);
    if (group.length && more.length <= 3 && axisOf(more) !== null) return only(more);
    // Die beiden Enden einer Dreierreihe reichen
    if (group.length === 1) for (let d = 0; d < 6; d++) {
      const m = NB[group[0] * 6 + d];
      if (m >= 0 && s.cells[m] === seat && NB[m * 6 + d] === cell) return only([group[0], m, cell].sort((a, b) => a - b));
    }
    return only([cell]);
  }
  if (!group.length) return { ...NONE, why: s.cells[cell] === null ? null : 'Wähle zuerst eigene Kugeln.' };
  // Welche Richtungen führen auf dieses Feld? Bei zweien entscheidet, auf welcher Seite man tippt.
  const axis = axisOf(group);
  const ways = [0, 1, 2, 3, 4, 5].filter((d) => (axis < 0 || axis === d % 3 ? next(lead(group, d), d, s.size) === cell : group.some((c) => next(c, d, s.size) === cell)));
  if (!ways.length) return only([]);
  const m = middle(group);
  const score = (d) => UNIT[d].x * (x - m.x) + UNIT[d].y * (y - m.y);
  const best = ways.reduce((a, b) => (score(b) > score(a) ? b : a));
  if (dir !== null && ways.includes(dir) && (ways.length === 1 || best === dir)) return { ...now, go: true };
  const okay = ways.map((d) => aimed(s, seat, group, d)).filter((w) => w.dir !== null);
  if (okay.length === 1) return okay[0];
  return aimed(s, seat, group, best);
}
// Alle Richtungen, in die die Gruppe darf
export const ways = (s, seat, group) => (group.length ? [0, 1, 2, 3, 4, 5].filter((d) => shove(s.cells, s.size, seat, group, d).moves) : []);
