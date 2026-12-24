// Tic Tac Toe: Computer in drei Stufen und die Tipps.
// Klassisch ist ausgerechnet. Die große Fassung spielt viele Partien in Gedanken durch (Monte-Carlo-Baumsuche).
import { LINES, lineOf, legalCells, isBig } from './board.js';

// ---------- Klassisch ----------
const memo = new Map();
// Wert für den, der am Zug ist: 1 gewinnt, 0 unentschieden, −1 verliert (bei bestem Spiel).
function value(cells, turn) {
  const key = cells.map((c) => (c === null ? '-' : c)).join('') + turn;
  if (memo.has(key)) return memo.get(key);
  let best = lineOf(cells, 1 - turn) ? -1 : null;
  if (best === null) {
    const free = empties(cells);
    best = free.length ? Math.max(...free.map((i) => -value(put(cells, i, turn), 1 - turn))) : 0;
  }
  memo.set(key, best);
  return best;
}
const empties = (cells) => cells.flatMap((c, i) => (c === null ? [i] : []));
const put = (cells, i, seat) => { const n = cells.slice(); n[i] = seat; return n; };
const wins = (cells, seat) => empties(cells).filter((i) => lineOf(put(cells, i, seat), seat));

// Die besten Züge; unter gleich guten die, bei denen der andere am leichtesten einen Fehler macht.
export function bestClassic(cells, seat) {
  const now = wins(cells, seat);
  if (now.length) return now;
  const rated = empties(cells).map((i) => {
    const n = put(cells, i, seat);
    const replies = empties(n).map((j) => value(put(n, j, 1 - seat), seat));
    return { i, v: -value(n, 1 - seat), trap: replies.reduce((a, b) => a + b, 0) / (replies.length || 1) };
  });
  const v = Math.max(...rated.map((r) => r.v));
  const good = rated.filter((r) => r.v === v);
  const trap = Math.max(...good.map((r) => r.trap));
  return good.filter((r) => r.trap > trap - 1e-9).map((r) => r.i);
}

function classicMove(cells, seat, lvl, rnd) {
  if (lvl === 'schwer') return rnd.pick(bestClassic(cells, seat));
  const sure = lvl !== 'leicht';
  const win = wins(cells, seat);
  if (win.length && (sure || rnd.chance(0.75))) return rnd.pick(win);
  const block = wins(cells, 1 - seat);
  if (block.length && (sure || rnd.chance(0.4))) return rnd.pick(block);
  if (sure && cells[4] === null && rnd.chance(0.5)) return 4;
  return rnd.pick(empties(cells));
}

// ---------- Groß ----------
// Je Feld und Platz eine Bitmaske mit 9 Bit. GEWINN[m]: Kästchen, die zu m eine Reihe voll machen.
const MASK = LINES.map((l) => l.reduce((m, i) => m | (1 << i), 0));
const WIN = new Uint8Array(512);
const GEWINN = new Uint16Array(512);
const BITS = Array.from({ length: 512 }, (_, m) => [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((i) => m & (1 << i)));
for (let m = 0; m < 512; m++) for (const l of MASK) {
  if ((m & l) === l) WIN[m] = 1;
  const rest = l & ~m;
  if (BITS[rest].length === 1) GEWINN[m] |= rest;
}

class Fast {
  constructor(s, seat) {
    this.m = new Uint16Array(18); // Platz × 9 + Feld
    this.big = [0, 0];
    this.closed = 0;
    s.cells.forEach((c, i) => { if (c !== null) this.m[c * 9 + Math.floor(i / 9)] |= 1 << (i % 9); });
    s.fields.forEach((f, i) => { if (f !== null) { this.closed |= 1 << i; if (f !== 'voll') this.big[f] |= 1 << i; } });
    this.target = s.target === null ? -1 : s.target;
    this.turn = seat;
    this.more = s.cfg.voll === 'mehr';
    this.res = null; // 0, 1 Sieger, 2 unentschieden
  }
  from(o) { this.m.set(o.m); this.big[0] = o.big[0]; this.big[1] = o.big[1]; this.closed = o.closed; this.target = o.target; this.turn = o.turn; this.more = o.more; this.res = o.res; return this; }
  free(f) { return 511 & ~(this.m[f] | this.m[9 + f]); }
  moves() {
    const out = [];
    for (const f of this.target >= 0 ? [this.target] : BITS[511 & ~this.closed]) for (const c of BITS[this.free(f)]) out.push(f * 9 + c);
    return out;
  }
  play(i) {
    const f = (i / 9) | 0; const c = i - f * 9; const t = this.turn;
    const own = this.m[t * 9 + f] |= 1 << c;
    if (WIN[own]) {
      this.closed |= 1 << f;
      if (WIN[this.big[t] |= 1 << f]) { this.res = t; return; }
    } else if (!this.free(f)) this.closed |= 1 << f;
    if (this.closed === 511) {
      const d = this.more ? BITS[this.big[0]].length - BITS[this.big[1]].length : 0;
      this.res = d > 0 ? 0 : d < 0 ? 1 : 2;
      return;
    }
    this.target = this.closed & (1 << c) ? -1 : c;
    this.turn = 1 - t;
  }
  // Kästchen, mit dem der Spieler am Zug sofort die ganze Runde gewinnt, sonst −1.
  winner() {
    const t = this.turn;
    let fs = GEWINN[this.big[t]] & ~this.closed;
    if (this.target >= 0) fs &= 1 << this.target;
    for (const f of BITS[fs]) { const w = GEWINN[this.m[t * 9 + f]] & this.free(f); if (w) return f * 9 + BITS[w][0]; }
    return -1;
  }
  // Zug in Gedanken: Sieg, sonst Feld holen, sonst Zufall.
  guess(rand) {
    const w = this.winner();
    if (w >= 0) return w;
    let f = this.target;
    if (f < 0) { const o = BITS[511 & ~this.closed]; f = o[rand(o.length)]; }
    const e = this.free(f);
    const o = BITS[GEWINN[this.m[this.turn * 9 + f]] & e || e];
    return f * 9 + o[rand(o.length)];
  }
}

const quick = (seed) => { let x = seed | 1; return (n) => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) % n; }; };

// Züge, nach denen der andere nicht sofort die Runde gewinnt (falls es solche gibt).
function calm(root) {
  const all = root.moves();
  const g = new Fast({ cells: [], fields: [], target: null, cfg: {} }, 0);
  const ok = all.filter((i) => { g.from(root).play(i); return g.res !== null || g.winner() < 0; });
  return ok.length ? ok : all;
}

const node = (move, by) => ({ move, by, n: 0, w: 0, kids: null });
function step(tree, root, g, rand, first) {
  g.from(root);
  const path = [tree];
  let at = tree;
  while (g.res === null) {
    if (!at.kids) {
      if (at.n === 0 && at !== tree) break;
      at.kids = (at === tree ? first : g.moves()).map((i) => node(i, g.turn));
    }
    let best = null; let top = -1;
    const ln = Math.log(at.n + 1);
    const from = rand(at.kids.length); // Gleichstand nicht immer von vorn auflösen
    for (let k = 0; k < at.kids.length; k++) {
      const c = at.kids[(k + from) % at.kids.length];
      const u = c.n ? c.w / c.n + 0.85 * Math.sqrt(ln / c.n) : 1e9;
      if (u > top) { top = u; best = c; }
    }
    at = best;
    g.play(at.move);
    path.push(at);
  }
  while (g.res === null) g.play(g.guess(rand));
  for (const x of path) { x.n++; if (g.res === 2) x.w += 0.5; else if (x.by === g.res) x.w++; }
}
function search(s, seat, rnd) {
  const root = new Fast(s, seat);
  const g = new Fast(s, seat);
  const rand = quick(rnd.int(0x7fffffff) + 1);
  const tree = node(-1, 1 - seat);
  const win = root.winner();
  const first = win >= 0 ? [win] : calm(root);
  return { sure: first.length === 1, run: (n) => { for (let k = 0; k < n; k++) step(tree, root, g, rand, first); }, best: () => (tree.kids ? tree.kids.reduce((a, b) => (b.n > a.n ? b : a)).move : first[0]) };
}

// Rechnet in kleinen Stücken, damit das Handy dabei flüssig bleibt.
export async function bigSearch(s, seat, rnd, { sims, ms = 1300, stop = () => false }) {
  const q = search(s, seat, rnd);
  if (q.sure) return q.best();
  const end = Date.now() + ms;
  for (let k = 0; k < sims && Date.now() < end; k += 400) {
    q.run(Math.min(400, sims - k));
    if (sims > 400) await new Promise((r) => { setTimeout(r, 0); });
    if (stop()) break;
  }
  return q.best();
}

function bigEasy(s, seat, rnd) {
  const g = new Fast(s, seat);
  const w = g.winner();
  if (w >= 0 && rnd.chance(0.75)) return w;
  const all = legalCells(s);
  const take = all.filter((i) => GEWINN[g.m[seat * 9 + Math.floor(i / 9)]] & (1 << (i % 9)));
  return rnd.pick(take.length && rnd.chance(0.6) ? take : all);
}

// ---------- Für die Regeln ----------
export async function botMove(v, seat, lvl, rnd, { stop } = {}) {
  if (!isBig(v)) return classicMove(v.cells, seat, lvl, rnd);
  if (lvl === 'leicht') return bigEasy(v, seat, rnd);
  return bigSearch(v, seat, rnd, { sims: lvl === 'schwer' ? 16000 : 60, stop });
}

// Ein guter Zug und warum: sieg (gewinnt), feld (holt ein kleines Feld), sperren, gut.
export function tipFor(s, seat, rnd) {
  if (!isBig(s)) {
    const win = wins(s.cells, seat);
    const block = wins(s.cells, 1 - seat);
    const best = bestClassic(s.cells, seat);
    const must = best.filter((i) => block.includes(i));
    const i = rnd.pick(win.length ? win : must.length ? must : best);
    return { i, why: win.length ? 'sieg' : must.length ? 'sperren' : 'gut' };
  }
  const q = search(s, seat, rnd);
  if (!q.sure) q.run(4000);
  const i = q.best();
  const g = new Fast(s, seat);
  const f = Math.floor(i / 9); const bit = 1 << (i % 9);
  const why = g.winner() === i ? 'sieg' : GEWINN[g.m[seat * 9 + f]] & bit ? 'feld' : GEWINN[g.m[(1 - seat) * 9 + f]] & bit ? 'sperren' : 'gut';
  return { i, why };
}
