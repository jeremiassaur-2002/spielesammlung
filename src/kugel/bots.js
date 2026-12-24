// Kugelschieber: Computer in drei Stufen.
// Alpha-Beta-Suche auf einem eigenen, schnellen Brett. Leicht sieht nur den eigenen Zug und den unscharf, Mittel auch die
// Antwort darauf, Schwer rechnet so tief, wie die Bedenkzeit reicht. Kein Computer sieht mehr als ein Mensch.
import { N, NB, RING, GOALS, QUIET, SMALLEST } from './scholle.js';

export const THINK_MS = 700;
const EMPTY = 2;
const WIN = 30000;
const SURE = WIN - 200; // ab hier ist die Runde entschieden
const BALL = 1000;
const SOON = 24; // ab so vielen ruhigen Zügen zählt mit, dass der Rand bald bricht
const back = (d) => (d + 3) % 6;

// Nachbarn je Schollengröße, −1 ist Wasser. Und was ein Platz wert ist: Mitte gut, Rand schlecht.
const NEAR = Array.from({ length: 5 }, (_, size) => Int8Array.from(NB, (n, k) => (n >= 0 && RING[n] <= size && RING[Math.floor(k / 6)] <= size ? n : -1)));
const PLACE = Array.from({ length: 5 }, (_, size) => Int16Array.from(RING, (r) => (r > size ? 0 : -r * r * 5 - (r === size ? 30 : 0))));

let seed = 90210;
const zr = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; };
const keys = (n) => Int32Array.from({ length: n }, zr);
const Z1 = keys(N * 2); const Z2 = keys(N * 2); const S1 = keys(5); const S2 = keys(5); const Q1 = keys(QUIET + 1); const Q2 = keys(QUIET + 1);

// Ein Zug als Zahl: Reihen-Züge (auch Schieben) merken sich die hinterste Kugel, die Länge und die Richtung,
// Seitwärts-Züge die erste Kugel, die Länge, die Achse und die Richtung.
const LINE = 0; const SIDE = 1;
const pack = (kind, cell, len, dir, axis, force) => (force << 15) | (axis << 13) | (dir << 10) | (len << 8) | (kind << 7) | cell;
const unpack = (m) => ({ kind: (m >> 7) & 1, cell: m & 63, len: (m >> 8) & 3, dir: (m >> 10) & 7, axis: (m >> 13) & 3 });
// force: 0 rutschen, 1 schieben, 2 ins Wasser schieben
const forceOf = (m) => m >> 15;

export function toShove(m) {
  const { kind, cell, len, dir, axis } = unpack(m);
  const group = [cell];
  while (group.length < len) group.push(NB[group[group.length - 1] * 6 + (kind === LINE ? dir : axis)]);
  return { group: group.sort((a, b) => a - b), dir };
}

class Field {
  constructor(s, seat) {
    this.b = Int8Array.from(s.cells, (c) => (c === null ? EMPTY : c));
    this.size = s.size; this.turn = seat; this.out = [...s.out]; this.goal = GOALS[s.cfg.ziel];
    this.rim = s.cfg.rand === 'bricht';
    this.quiet = Math.min(s.quiet, QUIET - 1);
    this.k1 = 0; this.k2 = 0;
    for (let i = 0; i < N; i++) if (this.b[i] !== EMPTY) this.flip(i, this.b[i]);
    this.undo = [];
    this.lists = Array.from({ length: 40 }, () => new Int32Array(200));
    this.history = new Int32Array(1 << 15);
  }
  flip(i, seat) { this.k1 ^= Z1[i * 2 + seat]; this.k2 ^= Z2[i * 2 + seat]; }
  clear(i) { this.flip(i, this.b[i]); this.b[i] = EMPTY; }
  put(i, seat) { this.b[i] = seat; this.flip(i, seat); }
  get key1() { return this.k1 ^ S1[this.size] ^ (this.rim && this.quiet >= SOON ? Q1[this.quiet] : 0) ^ this.turn; }
  get key2() { return this.k2 ^ S2[this.size] ^ (this.rim && this.quiet >= SOON ? Q2[this.quiet] : 0); }

  // Alle Züge des Platzes, der dran ist. Liefert die Anzahl.
  moves(list) {
    const { b, turn } = this; const near = NEAR[this.size]; let n = 0;
    for (let i = 0; i < N; i++) {
      if (b[i] !== turn) continue;
      for (let d = 0; d < 6; d++) {
        let f = i;
        for (let len = 1; len <= 3; len++) {
          const t = near[f * 6 + d];
          if (t < 0) break;
          const x = b[t];
          if (x === EMPTY) { list[n++] = pack(LINE, i, len, d, 0, 0); break; }
          if (x !== turn) {
            let e = near[t * 6 + d];
            if (len === 3 && e >= 0 && b[e] === 1 - turn) e = near[e * 6 + d]; // zwei Gegner
            if (len >= 2 && (e < 0 || b[e] === EMPTY)) list[n++] = pack(LINE, i, len, d, 0, e < 0 ? 2 : 1);
            break;
          }
          f = t;
        }
      }
      for (let a = 0; a < 3; a++) {
        const j = near[i * 6 + a];
        if (j < 0 || b[j] !== turn) continue;
        const k = near[j * 6 + a];
        const three = k >= 0 && b[k] === turn;
        for (let d = 0; d < 6; d++) {
          if (d % 3 === a) continue;
          const p = near[i * 6 + d]; const q = near[j * 6 + d];
          if (p < 0 || q < 0 || b[p] !== EMPTY || b[q] !== EMPTY) continue;
          list[n++] = pack(SIDE, i, 2, d, a, 0);
          if (!three) continue;
          const r = near[k * 6 + d];
          if (r >= 0 && b[r] === EMPTY) list[n++] = pack(SIDE, i, 3, d, a, 0);
        }
      }
    }
    return n;
  }
  // Züge, die sofort eine gegnerische Kugel ins Wasser schieben.
  splashes(seat, list) {
    const { b } = this; const near = NEAR[this.size]; let n = 0;
    for (let i = 0; i < N; i++) {
      if (b[i] !== 1 - seat || RING[i] !== this.size) continue;
      for (let d = 0; d < 6; d++) {
        if (near[i * 6 + d] >= 0) continue;
        const o = back(d);
        let c = near[i * 6 + o]; let need = 2;
        if (c >= 0 && b[c] === 1 - seat) { c = near[c * 6 + o]; need = 3; }
        let len = 0;
        while (len < need && c >= 0 && b[c] === seat) { len++; if (len < need) c = near[c * 6 + o]; }
        if (len === need) list[n++] = pack(LINE, c, len, d, 0, 2);
      }
    }
    return n;
  }
  do(m) {
    const { b, turn } = this; const near = NEAR[this.size];
    const u = { turn, m, quiet: this.quiet, size: this.size, o0: this.out[0], o1: this.out[1], k1: this.k1, k2: this.k2, end: -1, all: null };
    const kind = (m >> 7) & 1; const cell = m & 63; const len = (m >> 8) & 3; const dir = (m >> 10) & 7;
    this.quiet++;
    if (kind === SIDE) {
      const a = (m >> 13) & 3;
      for (let k = 0, c = cell; k < len; k++, c = near[c * 6 + a]) { this.clear(c); this.put(near[c * 6 + dir], turn); }
    } else {
      let f = cell;
      for (let k = 0; k < len; k++) f = near[f * 6 + dir];
      this.clear(cell);
      if (b[f] === 1 - turn) {
        let e = f;
        do e = near[e * 6 + dir]; while (e >= 0 && b[e] === 1 - turn);
        this.clear(f);
        if (e >= 0) this.put(e, 1 - turn); else { this.out[turn]++; this.quiet = 0; }
        u.end = e; u.hit = true;
      }
      this.put(f, turn);
      u.f = f;
    }
    if (this.rim && this.quiet >= QUIET && this.out[turn] < this.goal && this.size > SMALLEST) {
      u.all = this.b.slice();
      for (let i = 0; i < N; i++) if (RING[i] === this.size && b[i] !== EMPTY) { this.out[1 - b[i]]++; this.clear(i); }
      this.size--; this.quiet = 0;
    }
    this.turn = 1 - turn;
    this.undo.push(u);
  }
  back() {
    const u = this.undo.pop(); const { b } = this; const { turn, m } = u;
    if (u.all) b.set(u.all);
    this.size = u.size;
    const near = NEAR[u.size];
    const cell = m & 63; const len = (m >> 8) & 3; const dir = (m >> 10) & 7;
    if ((m >> 7) & 1) {
      const a = (m >> 13) & 3;
      for (let k = 0, c = cell; k < len; k++, c = near[c * 6 + a]) { b[near[c * 6 + dir]] = EMPTY; b[c] = turn; }
    } else {
      b[u.f] = u.hit ? 1 - turn : EMPTY;
      if (u.hit && u.end >= 0) b[u.end] = EMPTY;
      b[cell] = turn;
    }
    this.turn = turn; this.quiet = u.quiet; this.out[0] = u.o0; this.out[1] = u.o1; this.k1 = u.k1; this.k2 = u.k2;
  }
  // Entschieden? Wert für den, der dran ist, sonst null.
  done(ply) {
    const [a, b] = this.out;
    if (a < this.goal && b < this.goal) return null;
    if (a === b) return 0;
    return (a > b ? 0 : 1) === this.turn ? WIN - ply : ply - WIN;
  }
  // Schätzung für den, der dran ist: Kugeln im Wasser, Mitte, Zusammenhalt, drohender Randbruch.
  value() {
    const { b, turn } = this; const near = NEAR[this.size]; const place = PLACE[this.size];
    let v = 0;
    const left = this.goal - this.out[turn]; const theirs = this.goal - this.out[1 - turn];
    v += (this.out[turn] - this.out[1 - turn]) * BALL + (left < 3 ? (3 - left) * 150 : 0) - (theirs < 3 ? (3 - theirs) * 150 : 0);
    const wet = this.rim && this.quiet > SOON && this.size > SMALLEST ? Math.round((((this.quiet - SOON) / (QUIET - SOON)) ** 2) * 600) : 0;
    for (let i = 0; i < N; i++) {
      const x = b[i];
      if (x === EMPTY) continue;
      let p = place[i];
      if (wet && RING[i] === this.size) p -= wet;
      const k = i * 6;
      for (let d = 0; d < 3; d++) { const j = near[k + d]; if (j >= 0) { if (b[j] === x) p += 7; } }
      v += x === turn ? p : -p;
    }
    return v;
  }
}

// ---------- Suche ----------
const SIZE = 1 << 18;
const table = { k1: new Int32Array(SIZE), k2: new Int32Array(SIZE), val: new Int16Array(SIZE), move: new Int32Array(SIZE), info: new Uint8Array(SIZE) };
const EXACT = 1; const LOWER = 2; const UPPER = 3;

// Am Ende der Suche wird noch weitergerechnet, solange jemand direkt ins Wasser schieben kann.
function calm(f, ply, alpha, beta, budget) {
  budget.used++;
  const end = f.done(ply);
  if (end !== null) return end;
  let best = f.value();
  if (best >= beta || ply > 30) return best;
  if (best > alpha) alpha = best;
  const list = f.lists[ply]; const n = f.splashes(f.turn, list);
  for (let i = 0; i < n; i++) {
    f.do(list[i]);
    const v = -calm(f, ply + 1, -beta, -alpha, budget);
    f.back();
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function search(f, depth, ply, alpha, beta, budget) {
  if (depth <= 0) return calm(f, ply, alpha, beta, budget);
  if (++budget.used > budget.stopAt) { budget.out = true; return 0; }
  const end = f.done(ply);
  if (end !== null) return end;
  const k1 = f.key1; const k2 = f.key2; const at = k1 & (SIZE - 1);
  let first = -1;
  if (table.info[at] && table.k1[at] === k1 && table.k2[at] === k2) {
    const kind = table.info[at] & 3; const val = table.val[at];
    // Sichere Siege hängen von der Zahl der Züge ab, die gelten nur als Zugvorschlag.
    if ((table.info[at] >> 2) >= depth && Math.abs(val) < SURE && (kind === EXACT || (kind === LOWER ? val >= beta : val <= alpha))) return val;
    first = table.move[at];
  }
  const list = f.lists[ply]; const n = f.moves(list);
  if (!n) return f.value();
  const rank = (m) => (m === first ? 1e9 : forceOf(m) * 1e8 + f.history[m & 32767]);
  const low = alpha; let best = -WIN; let bestMove = 0;
  for (let i = 0; i < n; i++) {
    // Den vielversprechendsten Zug nach vorn holen
    let top = i; let tr = rank(list[i]);
    for (let j = i + 1; j < n; j++) { const r = rank(list[j]); if (r > tr) { tr = r; top = j; } }
    const m = list[top]; list[top] = list[i]; list[i] = m;
    f.do(m);
    let v;
    // Späte, ruhige Züge erst flacher und mit engem Fenster ansehen
    if (i > 0) {
      const less = depth >= 3 && i > 10 && !forceOf(m) ? 2 : 1;
      v = -search(f, depth - less, ply + 1, -alpha - 1, -alpha, budget);
      if (v > alpha && (less > 1 || v < beta) && !budget.out) v = -search(f, depth - 1, ply + 1, -beta, -alpha, budget);
    } else v = -search(f, depth - 1, ply + 1, -beta, -alpha, budget);
    f.back();
    if (budget.out) return 0;
    if (v > best) { best = v; bestMove = m; }
    if (best > alpha) alpha = best;
    if (alpha >= beta) { if (f.history[m & 32767] < 1e7) f.history[m & 32767] += depth * depth; break; }
  }
  table.k1[at] = k1; table.k2[at] = k2; table.val[at] = best; table.move[at] = bestMove;
  table.info[at] = (depth << 2) | (best >= beta ? LOWER : best <= low ? UPPER : EXACT);
  return best;
}

const SLICE = 3000; // Stellungen am Stück, dann darf die Oberfläche wieder ran
// Rechnet immer tiefer und liefert je Tiefe die Werte aller Züge. Nach jedem Stück eine Pause (yield); danach geht es beim
// selben Zug von vorn los, aber die Suchtabelle kennt das meiste schon.
function* deepen(f, { maxDepth = 12, margin = 0, nodes = Infinity } = {}) {
  table.info.fill(0);
  const budget = { used: 0, stopAt: 0, out: false };
  const list = new Int32Array(200);
  let order = Array.from(list.subarray(0, f.moves(list))).sort((x, y) => forceOf(y) - forceOf(x));
  let result = null;
  for (let d = 1; d <= maxDepth; d++) {
    const vals = []; let best = -WIN;
    for (const m of order) {
      let v; let slice = SLICE;
      for (;;) {
        budget.out = false; budget.stopAt = budget.used + slice;
        f.do(m);
        v = -search(f, d - 1, 1, -WIN, -(best - margin - 1), budget);
        f.back();
        if (!budget.out) break;
        slice = Math.min(slice * 1.5, 12000);
        if (budget.used > nodes && result) return result;
        yield result;
      }
      vals.push({ m, v });
      best = Math.max(best, v);
      if (budget.used > nodes && result) return result;
      yield result;
    }
    result = vals.sort((x, y) => y.v - x.v);
    order = result.map((x) => x.m);
    if (order.length < 2 || Math.abs(result[0].v) > SURE) break;
  }
  return result;
}

// ---------- Stufen ----------
const STRONG = { margin: 4 };
const PLAN = { leicht: { maxDepth: 1, margin: 400 }, mittel: { maxDepth: 2, margin: 80 }, schwer: STRONG };
function choose(result, lvl, rnd) {
  const best = result[0].v;
  const noise = { leicht: 260, mittel: 50 }[lvl];
  if (!noise) return Math.abs(best) > SURE ? result[0].m : rnd.pick(result.filter((x) => x.v >= best - STRONG.margin)).m;
  // Leicht übersieht auch mal, dass gerade eine Kugel fallen könnte.
  if (lvl === 'leicht' && rnd.chance(0.3)) { const quietOnes = result.filter((x) => forceOf(x.m) < 2); if (quietOnes.length) result = quietOnes; } else if (best > SURE) return result[0].m;
  return result.map(({ m, v }) => ({ m, v: v + rnd.int(2 * noise + 1) - noise })).sort((x, y) => y.v - x.v)[0].m;
}

const now = () => performance.now();
// Rechnet höchstens ms, in Stücken von etwa 10 ms. stop() bricht ab, dann kommt null zurück.
async function ponder(f, plan, ms, stop) {
  const end = now() + ms;
  const gen = deepen(f, plan);
  for (;;) {
    const slice = now() + 10;
    do {
      const r = gen.next();
      if (r.done || (r.value && now() > end)) return stop() ? null : r.value;
    } while (now() < slice);
    await new Promise((ok) => { setTimeout(ok, 0); });
    if (stop()) return null;
  }
}
// Sofort, ohne Pausen: für Tests und Messungen.
export function rank(s, seat, { nodes = 40000, maxDepth, margin } = {}) {
  const gen = deepen(new Field(s, seat), { maxDepth, margin, nodes });
  let r;
  do r = gen.next(); while (!r.done);
  return r.value.map(({ m, v }) => ({ ...toShove(m), v, force: forceOf(m) }));
}
export function botNow(s, seat, lvl, rnd, nodes = 40000) {
  const gen = deepen(new Field(s, seat), { ...PLAN[lvl], nodes });
  let r;
  do r = gen.next(); while (!r.done);
  return toShove(choose(r.value, lvl, rnd));
}

export async function botMove(s, seat, lvl, rnd, { stop = () => false, ms = THINK_MS } = {}) {
  const l = PLAN[lvl] ? lvl : 'mittel';
  const r = await ponder(new Field(s, seat), PLAN[l], ms, stop);
  return r && toShove(choose(r, l, rnd));
}

export const checkField = (s, seat) => new Field(s, seat); // für die Tests
