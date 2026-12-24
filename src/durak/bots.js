// Durak: Computer-Spieler in drei Stufen. Alle rechnen nur mit dem, was ein aufmerksamer Mensch an ihrem Platz weiß:
// eigene Hand, Tisch, Ablage, offener Trumpf und die Karten, die jemand vor aller Augen aufgenommen hat.
// Leicht   spielt, was gerade passt, und verschwendet dabei Trümpfe.
// Mittel   spielt nach Faustregeln: klein angreifen, Paare nutzen, billig schlagen, hohe Trümpfe sparen.
// Schwer   merkt sich alles, verteilt die unbekannten Karten vielfach zufällig und spielt jeden Zug probeweise zu Ende.
//          Zu zweit ohne Stapel kennt er dadurch die Hand des anderen und rechnet genau.
import { clone, applyMut, stageOf, layable, shiftable, openCards, canSwap, waiting } from './engine.js';
import { deckIds, suitOf, rankOf, beats, lowRank } from './cards.js';

export const LEVELS = ['leicht', 'mittel', 'schwer'];
export const levelKind = (lvl) => (LEVELS.includes(lvl) ? lvl : 'mittel');

export function makeRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Faustregeln ----------
// Gewichte aus Turnieren (tools/durak-levels.mjs).
export const W = { trump: 3, pair: 1.6, seen: 2, late: 0.25, throwUp: 0.9, giveUp: 0.6 };

// Wert einer Karte zwischen 0 und etwa 2: Rang im Deck, Trumpf zählt eine ganze Reihe höher.
const spread = (s) => 14 - lowRank(s.cfg.deck);
const worth = (s, id) => (rankOf(id) - lowRank(s.cfg.deck)) + (suitOf(id) === s.trump ? spread(s) + W.trump : 0);
const isTrump = (s, id) => suitOf(id) === s.trump;
const cheapest = (s, ids) => { let b = null; let v = Infinity; for (const id of ids) { const w = worth(s, id); if (w < v) { v = w; b = id; } } return b; };

function leadMove(s, i) {
  const h = s.hands[i];
  const groups = new Map();
  for (const id of h) { if (isTrump(s, id)) continue; const r = rankOf(id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(id); }
  if (!groups.size) return { t: 'lay', seat: i, cards: [cheapest(s, h)] };
  let best = null; let bv = Infinity;
  for (const g of groups.values()) {
    const cards = g.slice(0, s.limit);
    const v = worth(s, g[0]) - W.pair * (cards.length - 1);
    if (v < bv) { bv = v; best = cards; }
  }
  return { t: 'lay', seat: i, cards: best };
}

// Billigster Plan, alle offenen Karten zu schlagen: [[Karte, worauf], …] oder null.
function defence(s, i) {
  const seen = new Set(); for (const p of s.table) { seen.add(rankOf(p.a)); if (p.d !== null) seen.add(rankOf(p.d)); }
  const free = s.hands[i].slice();
  const out = [];
  let cost = 0;
  for (const on of openCards(s).sort((a, b) => worth(s, b) - worth(s, a))) {
    let b = -1; let bv = Infinity;
    for (let k = 0; k < free.length; k++) {
      if (!beats(free[k], on, s.trump)) continue;
      const v = worth(s, free[k]) - (seen.has(rankOf(free[k])) ? W.seen : 0);
      if (v < bv) { bv = v; b = k; }
    }
    if (b < 0) return null;
    cost = Math.max(cost, bv);
    seen.add(rankOf(free[b]));
    out.push([free[b], on]);
    free.splice(b, 1);
  }
  return { plan: out, cost };
}

function beatMove(s, i) {
  const d = defence(s, i);
  const sh = shiftable(s);
  if (sh.length) {
    const plain = sh.filter((id) => !isTrump(s, id));
    if (plain.length) return { t: 'shift', seat: i, cards: [cheapest(s, plain)] };
    if (!d || d.cost > worth(s, sh[0])) return { t: 'shift', seat: i, cards: [sh[0]] };
  }
  if (!d) return { t: 'take', seat: i };
  // Hohe Trümpfe für einen kleinen Angriff? Solange noch viel im Stapel liegt, lieber aufnehmen.
  const top = spread(s) + W.trump + spread(s);
  if (s.deck.length > s.n * 2 && s.table.length < 3 && d.cost > top * (1 - W.late) && s.table.every((p) => p.d === null)) return { t: 'take', seat: i };
  const [card, on] = d.plan[0];
  return { t: 'beat', seat: i, card, on };
}

function moreMove(s, i) {
  const done = { t: 'done', seat: i };
  const can = layable(s, i);
  if (!can.length) return done;
  if (s.hands[i].length === 1 && !s.deck.length) return { t: 'lay', seat: i, cards: [can[0]] };
  const id = cheapest(s, can);
  if (isTrump(s, id)) return done;
  if (!s.deck.length) return { t: 'lay', seat: i, cards: [id] };
  return worth(s, id) <= spread(s) * (s.taking ? W.giveUp : W.throwUp) ? { t: 'lay', seat: i, cards: [id] } : done;
}

function easyMove(s, i, r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const h = s.hands[i];
  const st = stageOf(s);
  if (st === 'lead') {
    const low = h.slice().sort((a, b) => worth(s, a) - worth(s, b));
    return { t: 'lay', seat: i, cards: [pick(low.slice(0, Math.max(1, Math.ceil(low.length * 0.5))))] };
  }
  if (st === 'beat') {
    const sh = shiftable(s);
    if (sh.length && r() < 0.5) return { t: 'shift', seat: i, cards: [pick(sh)] };
    const d = defence(s, i);
    if (!d || r() < 0.03) return { t: 'take', seat: i };
    const [card, on] = d.plan[0];
    const all = h.filter((id) => beats(id, on, s.trump));
    // Greift gern daneben, aber nur, wenn die übrigen Karten trotzdem reichen.
    if (r() < 0.25 && d.plan.length === 1) return { t: 'beat', seat: i, card: pick(all), on };
    return { t: 'beat', seat: i, card, on };
  }
  const can = layable(s, i);
  return can.length && r() < 0.45 ? { t: 'lay', seat: i, cards: [pick(can)] } : { t: 'done', seat: i };
}

export function policy(s, i, kind, r = Math.random) {
  if (kind === 'leicht') return easyMove(s, i, r);
  const st = stageOf(s);
  if (st === 'lead') return leadMove(s, i);
  return st === 'beat' ? beatMove(s, i) : moreMove(s, i);
}

// ---------- Schwer: merken und probieren ----------
export function hiddenIds(s, seat) {
  const seen = new Set([...s.hands[seat], ...s.gone]);
  for (const p of s.table) { seen.add(p.a); if (p.d !== null) seen.add(p.d); }
  if (s.deck.length) seen.add(s.up);
  s.known.forEach((k) => k.forEach((id) => seen.add(id)));
  return deckIds(s.cfg.deck).filter((id) => !seen.has(id));
}
// Eine mögliche Verteilung der unbekannten Karten.
export function guess(s, seat, hidden, r) {
  const t = clone(s);
  t.quiet = true; t.ev = []; t.history = [];
  const ids = hidden.slice();
  for (let k = ids.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); const x = ids[k]; ids[k] = ids[j]; ids[j] = x; }
  for (let i = 0; i < s.n; i++) {
    if (i === seat) continue;
    const k = s.known[i];
    t.hands[i] = [...k, ...ids.splice(0, s.hands[i].length - k.length)];
  }
  t.deck = s.deck.length ? [s.up, ...ids] : [];
  return t;
}

export function options(s, i) {
  const st = stageOf(s);
  const out = [];
  if (st === 'lead') {
    const by = new Map();
    for (const id of s.hands[i]) { const r = rankOf(id); if (!by.has(r)) by.set(r, []); by.get(r).push(id); }
    for (const g of by.values()) {
      const plain = g.filter((id) => !isTrump(s, id));
      if (plain.length > 1) out.push({ t: 'lay', seat: i, cards: plain.slice(0, s.limit) });
      if (plain.length) out.push({ t: 'lay', seat: i, cards: [plain[0]] });
      if (plain.length < g.length) out.push({ t: 'lay', seat: i, cards: g.filter((id) => isTrump(s, id)) });
      if (plain.length && plain.length < g.length && !s.deck.length && g.length <= s.limit) out.push({ t: 'lay', seat: i, cards: g });
    }
  } else if (st === 'beat') {
    const on = openCards(s).sort((a, b) => worth(s, b) - worth(s, a))[0];
    if (defence(s, i)) for (const id of s.hands[i]) if (beats(id, on, s.trump)) out.push({ t: 'beat', seat: i, card: id, on });
    for (const id of shiftable(s)) out.push({ t: 'shift', seat: i, cards: [id] });
    out.push({ t: 'take', seat: i });
  } else {
    for (const id of layable(s, i)) out.push({ t: 'lay', seat: i, cards: [id] });
    out.push({ t: 'done', seat: i });
  }
  return out;
}
const same = (a, b) => a.t === b.t && a.card === b.card && a.on === b.on && String(a.cards) === String(b.cards);

export const T = { sure: 1, steps: 400, solve: 14, nodes: 8000 };

export class Search {
  constructor(s, seat, r) {
    this.s = s; this.seat = seat; this.r = r;
    this.opts = options(s, seat).map((a) => ({ a, n: 0, d: 0, dd: 0 }));
    const b = policy(s, seat, 'mittel');
    this.base = this.opts.findIndex((o) => same(o.a, b));
    if (this.base < 0) { this.opts.push({ a: b, n: 0, d: 0, dd: 0 }); this.base = this.opts.length - 1; }
    this.hidden = hiddenIds(s, seat);
    this.rounds = 0;
  }
  get trivial() { return this.opts.length <= 1; }
  play(start, a) {
    const t = clone(start);
    applyMut(t, a);
    for (let k = 0; k < T.steps && t.phase !== 'end'; k++) applyMut(t, policy(t, waiting(t)[0], 'mittel'));
    if (t.phase !== 'end') return 0.5;
    return t.result.durak === this.seat ? 0 : t.result.durak === null ? (t.n === 2 ? 0.5 : 0.9) : 1;
  }
  step() {
    const start = guess(this.s, this.seat, this.hidden, this.r);
    const b = this.opts[this.base];
    const v0 = this.play(start, b.a);
    b.n++;
    // Nach einigen Runden nur noch die besten weiterprüfen.
    const list = this.rounds >= 24 && this.rounds % 3 ? this.ranked().slice(0, Math.max(2, Math.ceil(this.opts.length / 3))) : this.opts;
    for (const o of list) {
      if (o === b) continue;
      const d = this.play(start, o.a) - v0;
      o.d += d; o.dd += d * d; o.n++;
    }
    this.rounds++;
  }
  // Vorteil gegenüber der Faustregel, abzüglich der Unsicherheit.
  gain(o) {
    if (o === this.opts[this.base]) return 0;
    if (o.n < 8) return -1;
    const m = o.d / o.n;
    return m - T.sure * Math.sqrt(Math.max(1e-6, o.dd / o.n - m * m) / o.n);
  }
  ranked() { return this.opts.slice().sort((x, y) => this.gain(y) - this.gain(x)); }
  best() { return this.ranked()[0].a; }
}

// ---------- Schluss zu zweit: alles bekannt, also genau rechnen ----------
// Gibt den besten Zug zurück oder null, wenn es zu groß wird.
export function solve(s, seat, hidden = hiddenIds(s, seat)) {
  if (s.deck.length || s.n - s.out.filter(Boolean).length !== 2) return null;
  const foe = s.out.findIndex((x, i) => !x && i !== seat);
  if (hidden.length !== s.hands[foe].length - s.known[foe].length) return null;
  if (s.hands.reduce((a, h) => a + h.length, 0) + s.table.length > T.solve) return null;
  const start = guess(s, seat, hidden, () => 0);
  let nodes = 0;
  const memo = new Map();
  const key = (t) => t.hands[seat].slice().sort((a, b) => a - b).join() + '|' + t.hands[foe].slice().sort((a, b) => a - b).join() + '|' + t.table.map((p) => p.a + ':' + p.d).join() + '|' + t.att + t.taking + t.limit;
  const search = (t, path) => {
    if (t.phase === 'end') return t.result.durak === seat ? -1 : t.result.durak === null ? 0 : 1;
    if (++nodes > T.nodes) throw new Error('zu groß');
    const k = key(t);
    if (memo.has(k)) return memo.get(k);
    if (path.has(k)) return 0;
    path.add(k);
    const who = waiting(t)[0];
    let best = who === seat ? -2 : 2;
    for (const a of options(t, who)) {
      const u = clone(t);
      applyMut(u, a);
      const v = search(u, path);
      if (who === seat ? v > best : v < best) best = v;
      if (best === (who === seat ? 1 : -1)) break;
    }
    path.delete(k);
    memo.set(k, best);
    return best;
  };
  try {
    let best = null; let bv = -2;
    const list = options(start, seat);
    const b = policy(start, seat, 'mittel');
    list.sort((x, y) => same(y, b) - same(x, b));
    for (const a of list) {
      const u = clone(start);
      applyMut(u, a);
      const v = search(u, new Set());
      if (v > bv) { bv = v; best = a; }
      if (bv === 1) break;
    }
    return best;
  } catch { return null; }
}

// ---------- Zug ----------
function quick(s, seat, kind, r) {
  // Der Tausch lohnt sich immer: ein höherer Trumpf für den niedrigsten.
  if (canSwap(s, seat) && (kind !== 'leicht' || r() < 0.5)) return { t: 'swap', seat };
  return null;
}
// Sofortiger Zug mit fester Zahl an Rechenrunden (Tests, abgelaufene Zugzeit).
export function botAction(s, seat, lvl, { rounds = 40, rand = Math.random } = {}) {
  const kind = levelKind(lvl);
  const a = quick(s, seat, kind, rand);
  if (a) return a;
  if (kind !== 'schwer') return policy(s, seat, kind, rand);
  const q = new Search(s, seat, rand);
  if (q.trivial) return q.best();
  const x = solve(s, seat, q.hidden);
  if (x) return x;
  for (let k = 0; k < rounds; k++) q.step();
  return q.best();
}
// Dasselbe in kleinen Stücken, damit der Tisch beim Spielleiter flüssig bleibt.
export async function botThink(s, seat, lvl, { budgetMs = 400, slice = 10, rand = Math.random, now = () => performance.now(), stop = () => false } = {}) {
  if (levelKind(lvl) !== 'schwer') return botAction(s, seat, lvl, { rand });
  const a = quick(s, seat, 'schwer', rand);
  if (a) return a;
  const q = new Search(s, seat, rand);
  if (q.trivial) return q.best();
  const x = solve(s, seat, q.hidden);
  if (x) return x;
  const end = now() + budgetMs;
  while (now() < end && q.rounds < 1500 && !stop()) {
    const t = now() + slice;
    do q.step(); while (now() < t);
    await new Promise((ok) => setTimeout(ok, 4));
  }
  return q.best();
}
