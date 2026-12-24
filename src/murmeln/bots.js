// Vier Murmeln: Computer in drei Stufen und Tipps.
// Rechnet mit Alpha-Beta-Suche auf einem eigenen, schnellen Brett. Mittel sieht zwei Züge weit und schätzt ungenau, Schwer so weit, wie die
// Bedenkzeit reicht, am Ende der Partie bis zum Schluss.
import { COLS, ROWS, openTubes } from './engine.js';

export const LEVELS = ['leicht', 'mittel', 'schwer'];
export const THINK_MS = 500;
const CELLS = COLS * ROWS;
const WIN = 10000;
const SURE = WIN - 100; // ab hier ist die Partie entschieden
const ORDER = [3, 2, 4, 1, 5, 0, 6];

export function makeRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Alle 69 möglichen Vierer-Reihen und je Feld die Reihen, die durch es gehen. Feld = Röhre * 6 + Höhe.
const LINES = [];
for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
  const ec = c + 3 * dc; const er = r + 3 * dr;
  if (ec < COLS && er >= 0 && er < ROWS) LINES.push([0, 1, 2, 3].map((k) => (c + k * dc) * ROWS + r + k * dr));
}
const THROUGH = Array.from({ length: CELLS }, (_, x) => LINES.flatMap((l, i) => (l.includes(x) ? [i] : [])));
const ALL = LINES.map((l) => l[0] ^ l[1] ^ l[2] ^ l[3]);

// Suchtabelle: schon gerechnete Stellungen. Zwei unabhängige Prüfzahlen je Stellung, damit nichts verwechselt wird.
const SIZE = 1 << 19;
const zr = makeRand(4711);
const Z1 = Int32Array.from({ length: CELLS * 2 }, () => (zr() * 4294967296) | 0);
const Z2 = Int32Array.from({ length: CELLS * 2 }, () => (zr() * 4294967296) | 0);

class Board {
  constructor(tubes, turn, first) {
    this.h = new Int8Array(COLS);
    this.n = [new Int8Array(LINES.length), new Int8Array(LINES.length)];
    this.xor = new Int8Array(LINES.length); // belegte Felder je Reihe, daraus folgt das letzte freie
    this.stones = 0; this.turn = turn; this.k1 = 0; this.k2 = 0;
    this.score = [0, 0];
    this.first = first;
    tubes.forEach((t, c) => { for (const seat of t) this.put(c, seat); });
    this.turn = turn;
  }
  // Wert einer Reihe für ihren einzigen Besitzer. Drei mit freiem Feld auf der eigenen Höhe zählen mehr: Wer anfängt,
  // bekommt am Ende die ungeraden Höhen, der andere die geraden.
  worth(l, seat) {
    const mine = this.n[seat][l];
    if (!mine || this.n[1 - seat][l]) return 0;
    if (mine < 3) return mine === 1 ? 1 : 5;
    const free = ALL[l] ^ this.xor[l];
    return (free % ROWS) % 2 === (seat === this.first ? 0 : 1) ? 34 : 20;
  }
  change(c, r, seat, by) {
    const x = c * ROWS + r; const list = THROUGH[x]; const n = this.n[seat];
    for (let i = 0; i < list.length; i++) {
      const l = list[i];
      this.score[0] -= this.worth(l, 0); this.score[1] -= this.worth(l, 1);
      n[l] += by; this.xor[l] ^= x;
      this.score[0] += this.worth(l, 0); this.score[1] += this.worth(l, 1);
    }
    this.k1 ^= Z1[x * 2 + seat]; this.k2 ^= Z2[x * 2 + seat];
  }
  put(c, seat) { this.change(c, this.h[c]++, seat, 1); this.stones++; this.turn = 1 - seat; }
  take(c, seat) { this.change(c, --this.h[c], seat, -1); this.stones--; this.turn = seat; }
  wins(c, seat) {
    const list = THROUGH[c * ROWS + this.h[c]]; const n = this.n[seat];
    for (let i = 0; i < list.length; i++) if (n[list[i]] === 3) return true;
    return false;
  }
  // Wo gewinnt dieser Platz sofort?
  threats(seat) {
    const out = [];
    for (const c of ORDER) if (this.h[c] < ROWS && this.wins(c, seat)) out.push(c);
    return out;
  }
}

const table = { k1: new Int32Array(SIZE), k2: new Int32Array(SIZE), val: new Int16Array(SIZE), info: new Int16Array(SIZE) };
const EXACT = 1; const LOWER = 2; const UPPER = 3;

// Wert der Stellung für den, der dran ist. budget.out heißt: abgebrochen, das Ergebnis zählt nicht.
function search(b, depth, alpha, beta, budget) {
  if (++budget.used > budget.stopAt) { budget.out = true; return 0; }
  if (b.stones === CELLS) return 0;
  const me = b.turn;
  let must = -1; let danger = 0;
  for (let i = 0; i < COLS; i++) {
    const c = ORDER[i];
    if (b.h[c] >= ROWS) continue;
    if (b.wins(c, me)) return WIN - b.stones - 1;
    if (b.wins(c, 1 - me)) { danger++; must = c; }
  }
  if (danger > 1) return b.stones + 2 - WIN;
  if (depth <= 0 && !danger) return b.score[me] - b.score[1 - me];
  const at = (b.k1 ^ me) & (SIZE - 1);
  const k2 = b.k2 ^ me;
  let first = -1;
  if (table.info[at] && table.k1[at] === b.k1 && table.k2[at] === k2) {
    const info = table.info[at]; const val = table.val[at]; const kind = info & 3;
    if ((info >> 5) >= depth && (kind === EXACT || (kind === LOWER ? val >= beta : val <= alpha))) return val;
    first = (info >> 2) & 7;
  }
  const low = alpha;
  let best = -WIN; let bestMove = 0;
  for (let i = -1; i < COLS; i++) {
    const c = i < 0 ? first : ORDER[i];
    if (c < 0 || b.h[c] >= ROWS || (must >= 0 && c !== must) || (i >= 0 && c === first)) continue;
    b.put(c, me);
    const v = -search(b, depth - 1, -beta, -alpha, budget);
    b.take(c, me);
    if (budget.out) return 0;
    if (v > best) { best = v; bestMove = c; }
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  table.k1[at] = b.k1; table.k2[at] = k2; table.val[at] = best;
  table.info[at] = (Math.max(depth, 0) << 5) | (bestMove << 2) | (best >= beta ? LOWER : best <= low ? UPPER : EXACT);
  return best;
}

const SLICE = 4000; // Stellungen am Stück, dann darf die Oberfläche wieder ran
// Rechnet immer tiefer und liefert je Tiefe die Werte aller Röhren. Nach jedem Stück eine Pause (yield); danach geht es
// von vorn los, aber die Suchtabelle kennt alles schon Gerechnete.
function* deepen(b, { maxDepth = CELLS, margin = 0, nodes = Infinity } = {}) {
  table.info.fill(0);
  const budget = { used: 0, stopAt: 0, out: false };
  const me = b.turn;
  let order = ORDER.filter((c) => b.h[c] < ROWS);
  let result = null;
  for (let d = 1; d <= Math.min(maxDepth, CELLS - b.stones); d++) {
    let vals;
    do {
      budget.out = false;
      budget.stopAt = budget.used + SLICE;
      vals = [];
      let best = -WIN;
      for (const c of order) {
        let v;
        if (b.wins(c, me)) v = WIN - b.stones - 1;
        else { b.put(c, me); v = -search(b, d - 1, -WIN, -(best - margin - 1), budget); b.take(c, me); }
        if (budget.out) break;
        vals.push({ c, v });
        best = Math.max(best, v);
      }
      if (budget.used > nodes && result) return result;
      yield result;
    } while (budget.out);
    result = vals.sort((x, y) => y.v - x.v);
    order = result.map((x) => x.c);
    if (Math.abs(result[0].v) > SURE) break;
  }
  return result;
}

const pick = (list, rand) => list[Math.floor(rand() * list.length)];

function easy(s, b, seat, rand) {
  const open = openTubes(s);
  const win = b.threats(seat);
  if (win.length && rand() < 0.9) return win[0];
  const block = b.threats(1 - seat);
  if (block.length && rand() < 0.7) return block[0];
  // Sonst irgendwohin, etwas lieber in die Mitte.
  return pick(open.flatMap((c) => Array(4 - Math.abs(3 - c)).fill(c)), rand);
}

const STRONG = { margin: 3 };
function choose(result, lvl, rand) {
  const best = result[0].v;
  if (Math.abs(best) > SURE) return result[0].c;
  if (lvl === 'mittel') return result.map(({ c, v }) => ({ c, v: v + (rand() - 0.5) * 40 })).sort((x, y) => y.v - x.v)[0].c;
  return pick(result.filter((x) => x.v >= best - STRONG.margin), rand).c;
}
const boardOf = (s, seat) => new Board(s.tubes, seat, s.first);
const planOf = (lvl) => (lvl === 'schwer' ? STRONG : { maxDepth: 2, margin: 60 });

// Sofort, ohne Pausen: für Tests und Messungen.
export function botMove(s, seat, lvl, { nodes = 60000, rand = Math.random } = {}) {
  const b = boardOf(s, seat);
  if (lvl === 'leicht') return easy(s, b, seat, rand);
  const gen = deepen(b, { ...planOf(lvl), nodes });
  let r;
  do r = gen.next(); while (!r.done);
  return choose(r.value, lvl, rand);
}

const now = () => performance.now();
// Rechnet höchstens budgetMs, in Stücken von 10 ms. stop() bricht ab, dann kommt null zurück.
async function ponder(b, plan, budgetMs, stop) {
  const end = now() + budgetMs;
  const gen = deepen(b, plan);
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

export async function botThink(s, seat, lvl, { budgetMs = THINK_MS, stop = () => false, rand = Math.random } = {}) {
  if (lvl !== 'schwer') return stop() ? null : botMove(s, seat, lvl, { rand });
  const r = await ponder(boardOf(s, seat), STRONG, budgetMs, stop);
  return r && choose(r, lvl, rand);
}

// Der Tipp kommt von der stärksten Stufe.
export async function hintFor(s, seat, { budgetMs = THINK_MS, stop = () => false } = {}) {
  const b = boardOf(s, seat);
  const win = b.threats(seat);
  if (win.length) return { col: win[0], why: 'sieg' };
  const block = b.threats(1 - seat);
  if (block.length) return { col: block[0], why: 'sperren' };
  const r = await ponder(b, STRONG, budgetMs, stop);
  return r && { col: r[0].c, why: 'gut' };
}
