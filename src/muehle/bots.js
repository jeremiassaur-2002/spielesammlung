// Mühle: Computer in drei Stufen und die Tipps.
// Alpha-Beta-Suche auf einem eigenen, schnellen Brett (je Platz 24 Bit). Leicht sieht nur den eigenen Zug und den unscharf,
// Mittel auch die Antwort darauf, Schwer rechnet so tief, wie die Bedenkzeit reicht. Mehr als ein Mensch sieht keiner.
import { N, LONG, MILLS, MILLS_OF, NEAR, legal, fromKey, count } from './brett.js';

export const THINK_MS = 700;
const WIN = 30000;
const SURE = WIN - 300; // ab hier ist die Runde entschieden
const STONE = 1000;
const BIT = Array.from({ length: N }, (_, c) => 1 << c);
const ALL = (1 << N) - 1;
const MASK = MILLS.map((m) => m.reduce((x, c) => x | BIT[c], 0));
const NEARS = NEAR.map((l) => l.reduce((x, c) => x | BIT[c], 0));
// Zu jedem Punkt die beiden anderen Punkte seiner zwei Mühlen
const REST = MILLS_OF.map((l) => l.map((k) => MASK[k])).map((l, c) => l.map((m) => m & ~BIT[c]));
const BITS = Uint8Array.from({ length: 4096 }, (_, m) => { let n = 0; for (let x = m; x; x &= x - 1) n++; return n; });
const bits = (m) => BITS[m & 4095] + BITS[m >> 12];
const low = (m) => 31 - Math.clz32(m & -m);

let seed = 77031;
const zr = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; };
const keys = (n) => Int32Array.from({ length: n }, zr);
const Z1 = keys(N * 2); const Z2 = keys(N * 2); const H1 = keys(20); const H2 = keys(20); const T1 = keys(3); const T2 = keys(3); const [S1, S2] = keys(2);

// Ein Zug als Zahl: Ziel, darüber die Herkunft (24: aus dem Korb), darüber die Art (1: wegnehmen).
const BASKET = 24;
const TAKE = 1 << 10;
const unpack = (m) => (m & TAKE ? { t: 'nimm', at: m & 31 } : (m >> 5) === BASKET ? { t: 'setz', to: m & 31 } : { t: 'zug', from: m >> 5, to: m & 31 });
const pack = (a) => (a.t === 'nimm' ? TAKE | a.at : ((a.t === 'setz' ? BASKET : a.from) << 5) | a.to);

// Was wie viel wert ist, beim Setzen und beim Ziehen (ein Stein: 1000). shut: geschlossene Mühle, strong: eine, die sich
// öffnen kann, open: fehlt nur noch einer, two: davon mehrere, way: freier Weg, stuck: eingesperrter Stein.
export const W = {
  threat: 500,
  setz: { shut: 60, strong: 0, open: 110, two: 160, way: 14, stuck: 14 },
  zieh: { shut: 60, strong: 90, open: 150, two: 160, way: 24, stuck: 26 },
};

export class Field {
  constructor(s) {
    this.p = [0, 0];
    s.cells.forEach((c, i) => { if (c !== null) this.p[c] |= BIT[i]; });
    this.hand = [...s.hand]; this.turn = s.turn; this.take = s.take; this.quiet = s.quiet;
    this.fly = s.cfg.springen === 'ja'; this.two = s.cfg.doppel === 'zwei';
    this.k1 = 0; this.k2 = 0;
    for (const x of [0, 1]) for (let m = this.p[x]; m; m &= m - 1) this.flip(low(m), x);
    this.me = s.turn;
    this.path = []; this.u = [];
    this.lists = Array.from({ length: 64 }, () => new Int16Array(96));
    this.history = new Int32Array(1 << 11);
    // Schon dagewesene Stellungen: Wer sie wiederholt, steuert auf unentschieden zu.
    for (const k of s.seen) { const { cells, turn } = fromKey(k); let h = 0; cells.forEach((c, i) => { if (c !== null) h ^= Z1[i * 2 + c]; }); this.path.push(h ^ (turn ? S1 : 0)); }
  }
  flip(c, seat) { this.k1 ^= Z1[c * 2 + seat]; this.k2 ^= Z2[c * 2 + seat]; }
  get key1() { return this.k1 ^ H1[this.hand[0]] ^ H1[10 + this.hand[1]] ^ T1[this.take] ^ (this.turn ? S1 : 0); }
  get key2() { return this.k2 ^ H2[this.hand[0]] ^ H2[10 + this.hand[1]] ^ T2[this.take] ^ (this.turn ? S2 : 0); }
  mill(own, c) { const r = REST[c]; return (own & r[0]) === r[0] || (own & r[1]) === r[1]; }
  flying(x) { return this.fly && this.hand[x] === 0 && bits(this.p[x]) === 3; }

  // Alle Züge des Platzes, der dran ist. Liefert die Anzahl.
  moves(list) {
    const own = this.p[this.turn]; const foe = this.p[1 - this.turn]; const free = ALL & ~(own | foe); let n = 0;
    if (this.take) {
      for (let m = foe; m; m &= m - 1) { const c = low(m); if (!this.mill(foe, c)) list[n++] = TAKE | c; }
      if (!n) for (let m = foe; m; m &= m - 1) list[n++] = TAKE | low(m);
      return n;
    }
    if (this.hand[this.turn] > 0) { for (let m = free; m; m &= m - 1) list[n++] = (BASKET << 5) | low(m); return n; }
    const fly = this.flying(this.turn);
    for (let m = own; m; m &= m - 1) { const c = low(m); for (let t = free & (fly ? ALL : NEARS[c]); t; t &= t - 1) list[n++] = (c << 5) | low(t); }
    return n;
  }
  do(m) {
    const { p, turn } = this; const foe = 1 - turn;
    this.u.push([p[0], p[1], this.hand[turn], turn, this.take, this.quiet, this.k1, this.k2, this.path.length]);
    const to = m & 31;
    if (m & TAKE) {
      p[foe] &= ~BIT[to]; this.flip(to, foe);
      if (--this.take === 0) this.turn = foe;
      this.path.push(NaN); // danach wiederholt sich nichts mehr
      return;
    }
    const from = m >> 5;
    if (from === BASKET) { this.hand[turn]--; this.quiet = 0; } else { p[turn] &= ~BIT[from]; this.flip(from, turn); this.quiet++; }
    const r = REST[to]; const own = p[turn];
    const made = ((own & r[0]) === r[0] ? 1 : 0) + ((own & r[1]) === r[1] ? 1 : 0);
    p[turn] = own | BIT[to]; this.flip(to, turn);
    if (made) { this.quiet = 0; this.take = Math.min(made, this.two ? 2 : 1, bits(p[foe])); }
    if (!this.take) { this.turn = foe; this.path.push(this.hand[0] | this.hand[1] ? NaN : this.k1 ^ (foe ? S1 : 0)); }
  }
  back() {
    const u = this.u.pop();
    this.p[0] = u[0]; this.p[1] = u[1]; this.turn = u[3]; this.hand[this.turn] = u[2]; this.take = u[4]; this.quiet = u[5]; this.k1 = u[6]; this.k2 = u[7];
    this.path.length = u[8];
  }
  // War diese Stellung schon einmal da?
  again() {
    const { path } = this; const last = path.length - 1; const k = path[last];
    for (let i = last - 2; i >= 0; i -= 2) { if (path[i] === k) return true; if (Number.isNaN(path[i]) || Number.isNaN(path[i + 1])) return false; }
    return false;
  }
  // Schätzung für den, der dran ist.
  value() {
    const t = this.turn; const v = this.side(t) - this.side(1 - t);
    if (this.take) return v + STONE * this.take;
    // Wer dran ist und gleich eine Mühle schließen kann, hat so gut wie einen Stein mehr.
    return v + (this.threat ? W.threat : 0) + 8;
  }
  side(x) {
    const own = this.p[x]; const foe = this.p[1 - x]; const free = ALL & ~(own | foe); const hand = this.hand[x];
    const n = bits(own); const all = n + hand; const fly = !hand && n === 3 && this.fly;
    let v = all * STONE - (all === 3 ? 700 : all === 4 ? 200 : 0); // die letzten Steine zählen mehr
    let shut = 0; let open = 0; let strong = 0; let near = false;
    for (let k = 0; k < 16; k++) {
      const m = MASK[k]; const o = own & m;
      if (o === m) { shut++; if (!hand) for (let s = m; s; s &= s - 1) if (NEARS[low(s)] & free) { strong++; break; } continue; }
      if (foe & m || bits(o) !== 2) continue;
      const hole = m & ~o; // zwei liegen, einer fehlt
      if (hand || fly || (NEARS[low(hole)] & own & ~m)) { open++; near = true; }
    }
    if (x === this.turn) this.threat = near;
    const w = hand ? W.setz : W.zieh;
    v += shut * w.shut + strong * w.strong + open * w.open + (open > 1 ? w.two : 0);
    if (!fly) {
      let ways = 0; let stuck = 0;
      for (let m = own; m; m &= m - 1) { const f = bits(NEARS[low(m)] & free); ways += f; if (!f) stuck++; }
      v += ways * w.way - stuck * w.stuck;
    }
    return v;
  }
}

// ---------- Suche ----------
const SIZE = 1 << 18;
const table = { k1: new Int32Array(SIZE), k2: new Int32Array(SIZE), val: new Int16Array(SIZE), move: new Int16Array(SIZE), info: new Uint8Array(SIZE) };
const EXACT = 1; const LOWER = 2; const UPPER = 3;
const DRAW = 40; // Der Computer spielt lieber weiter, als sich mit unentschieden zufriedenzugeben

function search(f, depth, ply, alpha, beta, budget) {
  if (++budget.used > budget.stopAt) { budget.out = true; return 0; }
  const { turn } = f; const taking = f.take > 0;
  if (!taking) {
    if (f.hand[turn] + bits(f.p[turn]) < 3) return ply - WIN;
    if (ply && !(f.hand[0] | f.hand[1]) && (f.quiet >= LONG || f.again())) return turn === f.me ? -DRAW : DRAW;
  }
  // Eine geschlossene Mühle wird immer noch zu Ende gerechnet, sonst endet die Suche hier.
  if ((depth <= 0 && !taking) || ply > 60) {
    if (!f.hand[turn] && !f.flying(turn)) { let any = 0; const free = ALL & ~(f.p[0] | f.p[1]); for (let m = f.p[turn]; m && !any; m &= m - 1) any = NEARS[low(m)] & free; if (!any) return ply - WIN; }
    return f.value();
  }
  const k1 = f.key1; const k2 = f.key2; const at = k1 & (SIZE - 1);
  let first = -1;
  if (table.info[at] && table.k1[at] === k1 && table.k2[at] === k2) {
    const kind = table.info[at] & 3; const val = table.val[at];
    // Sichere Siege hängen von der Zahl der Züge ab, die gelten nur als Zugvorschlag.
    if ((table.info[at] >> 2) >= depth && Math.abs(val) < SURE && (kind === EXACT || (kind === LOWER ? val >= beta : val <= alpha))) return val;
    first = table.move[at];
  }
  const list = f.lists[ply]; const n = f.moves(list);
  if (!n) return ply - WIN;
  const own = f.p[turn]; const foe = f.p[1 - turn]; const { history } = f;
  const rank = f.ranks || (f.ranks = Array.from({ length: 64 }, () => new Int32Array(96)));
  const r = rank[ply];
  for (let i = 0; i < n; i++) {
    const m = list[i]; const to = m & 31;
    if (m === first) r[i] = 2e9;
    else if (m & TAKE) r[i] = bits(NEARS[to] & own) + (f.mill(foe & ~BIT[to], to) ? 8 : 0);
    else { const from = m >> 5; r[i] = Math.min(history[m], 1e8) + (f.mill(from === BASKET ? own : own & ~BIT[from], to) ? 1e9 : 0) + (f.mill(foe, to) ? 5e8 : 0); }
  }
  const from0 = alpha; let best = -WIN; let bestMove = 0;
  for (let i = 0; i < n; i++) {
    let top = i;
    for (let j = i + 1; j < n; j++) if (r[j] > r[top]) top = j;
    const m = list[top]; const rm = r[top]; list[top] = list[i]; r[top] = r[i]; list[i] = m; r[i] = rm;
    f.do(m);
    const same = f.turn === turn; // Mühle geschlossen: derselbe Platz nimmt noch einen Stein weg
    const d = taking ? depth : depth - 1;
    let v;
    if (same) v = search(f, d, ply + 1, alpha, beta, budget);
    else if (i === 0) v = -search(f, d, ply + 1, -beta, -alpha, budget);
    else {
      const less = d >= 2 && i > 5 && rm < 5e8 && !taking ? 1 : 0;
      v = -search(f, d - less, ply + 1, -alpha - 1, -alpha, budget);
      if (v > alpha && (less || v < beta) && !budget.out) v = -search(f, d, ply + 1, -beta, -alpha, budget);
    }
    f.back();
    if (budget.out) return 0;
    if (v > best) { best = v; bestMove = m; }
    if (best > alpha) alpha = best;
    if (alpha >= beta) { if (!taking) history[m] += depth * depth; break; }
  }
  table.k1[at] = k1; table.k2[at] = k2; table.val[at] = best; table.move[at] = bestMove;
  table.info[at] = (Math.max(0, depth) << 2) | (best >= beta ? LOWER : best <= from0 ? UPPER : EXACT);
  return best;
}

const SLICE = 6000; // Stellungen am Stück, dann darf die Oberfläche wieder ran
// Rechnet immer tiefer und liefert je Tiefe die Werte aller Züge. Nach jedem Stück eine Pause (yield); danach geht es beim
// selben Zug von vorn los, aber die Suchtabelle kennt das meiste schon.
function* deepen(f, { maxDepth = 30, margin = 0, nodes = Infinity } = {}) {
  table.info.fill(0);
  const budget = { used: 0, stopAt: 0, out: false };
  const list = new Int16Array(96);
  let order = Array.from(list.subarray(0, f.moves(list)));
  let result = null;
  for (let d = 1; d <= maxDepth; d++) {
    const vals = []; let best = -WIN;
    for (const m of order) {
      let v; let slice = SLICE;
      for (;;) {
        budget.out = false; budget.stopAt = budget.used + slice;
        const { turn } = f; const taking = f.take > 0;
        f.do(m);
        const floor = best - margin - 1;
        v = f.turn === turn ? search(f, taking ? d : d - 1, 1, floor, WIN, budget) : -search(f, taking ? d : d - 1, 1, -WIN, -floor, budget);
        f.back();
        if (!budget.out) break;
        slice = Math.min(slice * 1.5, 40000);
        if (budget.used > nodes && result) return result;
        yield result;
      }
      vals.push({ m, v });
      best = Math.max(best, v);
      if (budget.used > nodes && result) return result;
      yield result;
    }
    result = vals.sort((x, y) => y.v - x.v);
    result.depth = d;
    order = result.map((x) => x.m);
    if (order.length < 2 || Math.abs(result[0].v) > SURE) break;
  }
  return result;
}

// ---------- Stufen ----------
const PLAN = { leicht: { maxDepth: 1, margin: 1200 }, mittel: { maxDepth: 2, margin: 120 }, schwer: { margin: 6 } };
const NOISE = { leicht: 420, mittel: 60 };
// Leicht übersieht auch mal die eigene Mühle und oft, dass der andere gleich eine schließt.
function choose(f, result, lvl, rnd) {
  const best = result[0].v;
  const noise = NOISE[lvl];
  if (!noise) return Math.abs(best) > SURE ? result[0].m : rnd.pick(result.filter((x) => x.v >= best - PLAN.schwer.margin)).m;
  let list = result;
  if (lvl === 'leicht' && !f.take) {
    const shuts = (m) => f.mill((m >> 5) === BASKET ? f.p[f.turn] : f.p[f.turn] & ~BIT[m >> 5], m & 31);
    if (rnd.chance(0.3)) { const other = list.filter((x) => !shuts(x.m)); if (other.length) list = other; }
    const guards = list.filter((x) => f.mill(f.p[1 - f.turn], x.m & 31));
    if (guards.length && !list.some((x) => shuts(x.m)) && rnd.chance(0.5)) list = guards;
  }
  return list.map(({ m, v }) => ({ m, v: v + rnd.int(2 * noise + 1) - noise })).sort((x, y) => y.v - x.v)[0].m;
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
const run = (gen) => { let r; do r = gen.next(); while (!r.done); return r.value; };
// Sofort, ohne Pausen: für Tipps, Tests und Messungen.
export function rank(s, { nodes = 40000, maxDepth, margin } = {}) {
  const r = run(deepen(new Field(s), { maxDepth, margin, nodes }));
  const out = r.map(({ m, v }) => ({ a: unpack(m), v }));
  out.depth = r.depth;
  return out;
}
export function botNow(s, lvl, rnd, nodes = 40000) {
  const f = new Field(s);
  return unpack(choose(f, run(deepen(f, { ...PLAN[lvl], nodes })), lvl, rnd));
}
export async function botMove(s, lvl, rnd, { stop = () => false, ms = THINK_MS } = {}) {
  const all = legal(s);
  if (all.length < 2) return all[0];
  const l = PLAN[lvl] ? lvl : 'mittel';
  const f = new Field(s);
  const r = await ponder(f, PLAN[l], s.take ? ms / 2 : ms, stop);
  return r && unpack(choose(f, r, l, rnd));
}

// Ein guter Zug und warum: muehle (schließt eine), sperren (sonst schließt der andere eine), nimm (diesen weg), gut.
export function tipFor(s, seat, rnd) {
  const r = rank(s, { nodes: 30000, margin: 6 });
  const a = rnd.pick(r.filter((x) => x.v >= r[0].v - 6 && (Math.abs(r[0].v) < SURE || x.v === r[0].v))).a;
  const out = { from: a.from ?? null, to: a.to ?? null, at: a.at ?? null };
  if (a.t === 'nimm') return { ...out, why: 'nimm' };
  const f = new Field(s); const own = f.p[seat] & ~(a.t === 'zug' ? BIT[a.from] : 0);
  if (f.mill(own, a.to)) return { ...out, why: 'muehle' };
  // Hätte der andere dort im nächsten Zug eine Mühle geschlossen?
  const foe = 1 - seat;
  const shut = f.mill(f.p[foe], a.to) && (s.hand[foe] > 0 || f.flying(foe) || MILLS_OF[a.to].some((k) => bits(f.p[foe] & MASK[k]) === 2 && (NEARS[a.to] & f.p[foe] & ~MASK[k])));
  return { ...out, why: shut ? 'sperren' : 'gut' };
}
export { pack, unpack, count };
