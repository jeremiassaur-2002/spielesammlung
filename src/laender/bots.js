// Computergegner. Sie sehen nur, was auch ein Mensch auf diesem Platz sieht (view aus engine.js).
import { AREAS, N, NEXT, ZONES, near } from './plan.js';
import { tasksFor, missing } from './auftrag.js';
import { odds } from './chancen.js';
import { NONE, whyNot, reach, canMove, foggy, byHand, countOf, income, flagsOf, HELP, START_MAX } from './engine.js';

// depth: Schritte im Voraus. task: Gewicht des eigenen Auftrags. win: Zuschlag, wenn er damit geschafft ist.
// spy: achtet darauf, wie nah die anderen an einem Auftrag sind. brave: ab diesem Wert lohnt ein Angriff.
// loss: was ein verlorenes Fähnchen kostet. card: erste Eroberung bringt eine Karte. zone, half, cut: Zone voll, zur
// Hälfte, fremde Zone aufgebrochen. kill: jemanden aus dem Spiel werfen. lead: lieber gegen den Stärksten.
// leave: Rücksicht auf das, was zurückbleibt. save: Anteil der neuen Fähnchen, der zur Not der Abwehr dient.
// noise: wie sehr geschätzt statt gerechnet wird. stop: hört nach einer Eroberung oft auf.
// Die Werte für schwer hat eine Suche über einige zehntausend Partien gefunden (tools/laender-levels.mjs misst nach).
export const LEVEL = {
  leicht: { depth: 1, task: 1.2, win: 6, spy: 0, brave: 0.2, loss: 0.55, card: 2, zone: 1.5, half: 0.3, cut: 1.1, kill: 2, lead: 0, leave: 0, save: 0, noise: 4, stop: 0.25 },
  mittel: { depth: 2, task: 4, win: 60, spy: 0, brave: 0.5, loss: 0.55, card: 2, zone: 1.5, half: 0.3, cut: 1.1, kill: 2, lead: 0, leave: 0, save: 0, noise: 1.2, stop: 0 },
  schwer: { depth: 3, task: 1.18, win: 18.2, spy: 0.14, brave: 1.61, loss: 0.58, card: 2.95, zone: 3.84, half: 0.04, cut: 1.55, kill: 4.47, lead: 6.28, leave: 0.99, save: 0.03, noise: 0, stop: 0 },
  duell: { depth: 3, task: 1.64, win: 64.9, spy: 0.86, brave: 1.62, loss: 1.1, card: 2.26, zone: 2.39, half: 0.3, cut: 2.83, kill: 3.33, lead: 4.08, leave: 0.28, save: 0.04, noise: 0, stop: 0 }, // schwer zu zweit
};
const ZONE_OF = AREAS.map((a) => a.zone);

// ---------- Wert der Gebiete ----------
class Mind {
  constructor(v, lvl, rnd) {
    this.v = v; this.me = v.me; this.L = LEVEL[lvl === 'schwer' && v.n === 2 ? 'duell' : lvl] || LEVEL.mittel; this.rnd = rnd;
    this.own = v.own.slice(); this.fl = v.fl.slice();
    this.task = v.task[this.me];
    this.miss = this.left();
    this.jitter = AREAS.map(() => (this.L.noise ? (rnd.int(1000) / 1000 - 0.5) * this.L.noise : 0));
    this.fear = this.L.spy || v.claim ? this.spy() : new Array(N).fill(0);
    this.nodes = 0;
    // Stärke der anderen im Vergleich zum Schnitt: 0 heißt durchschnittlich, 1 doppelt so stark
    const might = v.players.map((_, i) => (v.out.includes(i) ? 0 : income(v, i) * 3 + flagsOf(v, i)));
    const mean = might.reduce((a, b) => a + b, 0) / Math.max(1, v.n - v.out.length);
    this.power = might.map((x) => x / mean - 1);
  }
  left() { return this.task ? missing(this.own, this.me, this.task, this.v.n) : 0; }
  // Wie sehr es einem anderen schadet, wenn er dieses Gebiet verliert. Sein Auftrag ist geheim, also zählt, wie nah
  // er an jedem der möglichen Aufträge ist.
  spy() {
    const { v, own, me } = this; const f = new Array(N).fill(0);
    for (let o = 0; o < v.n; o++) {
      if (o === me || v.out.includes(o)) continue;
      const known = v.task[o];
      if (!known && !(this.L.spy && v.cfg.ziel === 'auftrag')) continue;
      const list = known ? [known] : tasksFor(v.n).filter((t) => t !== this.task && !v.task.includes(t));
      const near = list.map((t) => [t, missing(own, o, t, v.n)]).filter(([, m]) => m <= 2);
      if (!near.length) continue;
      for (let a = 0; a < N; a++) {
        if (own[a] !== o) continue;
        own[a] = me;
        for (const [t, m] of near) { const d = missing(own, o, t, v.n) - m; if (d > 0) f[a] += (known ? 40 : (this.L.spy * [14, 9, 3][m]) / Math.max(2, list.length / 2)) * d; }
        own[a] = o;
      }
    }
    return f;
  }
  // Gewinn, wenn ich a einnehme. own enthält schon die Gebiete, die der Weg vorher eingesammelt hat.
  gain(a, first) {
    const { v, own, me } = this; const foe = own[a]; const z = ZONES[ZONE_OF[a]];
    let g = 1 + this.fear[a] + this.jitter[a];
    if (first && v.cfg.karten && !v.won) g += this.L.card;
    if (foe >= 0) g += this.L.lead * this.power[foe];
    let mine = 0; let his = 0;
    for (const x of z.areas) { if (own[x] === me) mine++; else if (own[x] === foe) his++; }
    g += z.bonus * (mine === 3 ? this.L.zone : this.L.half * [0.15, 0.4, 1][mine]);
    if (foe >= 0 && his === 4) g += z.bonus * this.L.cut;
    if (foe >= 0) { const c = countOf({ own }, foe); if (c <= 2) g += (3 - c) * this.L.kill + v.cards[foe]; }
    if (this.task) {
      const before = this.left(); own[a] = me; const after = this.left(); own[a] = foe;
      g += this.L.task * (before - after) * (after <= 2 ? 1.5 : 1);
      if (!after) g += this.L.win;
    }
    return g;
  }
  // Bester Eroberungszug ab from mit army Angreifern (ohne das Fähnchen, das bleibt).
  // Liefert { score, to, p } für den ersten Schritt.
  route(from, army, depth = this.L.depth, first = true, extra = null) {
    let best = { score: 0, to: -1, p: 0 };
    if (army < 1 || this.nodes > 6000) return best;
    const list = extra === null ? NEXT[from] : [extra];
    for (const t of list) {
      const foe = this.own[t];
      if (foe === this.me || foggy(this.v, t)) continue;
      this.nodes++;
      const { p, left } = odds(army, this.fl[t], this.v.wind);
      if (p < 0.12) continue;
      const lost = army - p * left;
      let s = p * this.gain(t, first) - this.L.loss * Math.min(lost, this.fl[t] * 1.6);
      if (depth > 1 && left > 1.5) { this.own[t] = this.me; s += p * this.route(t, Math.floor(left - 1 + 0.4), depth - 1, false).score; this.own[t] = foe; }
      if (s > best.score) best = { score: s, to: t, p };
    }
    return best;
  }
  mine() { const o = []; for (let a = 0; a < N; a++) if (this.own[a] === this.me) o.push(a); return o; }
  front(a) { return NEXT[a].some((b) => this.own[b] !== this.me); }
  // Stärkster Angreifer, der im nächsten Zug hierher könnte
  threat(a) { let m = 0; for (const b of NEXT[a]) if (this.own[b] !== this.me && this.own[b] !== NONE && !foggy(this.v, b)) m = Math.max(m, this.fl[b] - 1); return m; }
  // Wie weh es tut, a zu verlieren
  worth(a) {
    const { own, me } = this; const z = ZONES[ZONE_OF[a]];
    let g = 1; const full = z.areas.every((x) => own[x] === me);
    if (full) g += z.bonus;
    if (this.task) { const before = this.left(); own[a] = NONE - 1; g += this.L.task * (this.left() - before); own[a] = me; }
    return g;
  }
  // Wahrscheinlicher Verlust an dieser Stelle
  risk(a, flags) { const t = this.threat(a); return t < 1 ? 0 : odds(t, flags).p * this.worth(a); }
  best(extra = 0, list = this.mine()) {
    let b = null;
    for (const a of list) {
      if (!this.front(a) || foggy(this.v, a)) continue;
      const r = this.route(a, this.fl[a] - 1 + extra);
      if (this.L.leave && r.to >= 0) { const foe = this.own[r.to]; this.own[r.to] = this.me; r.score -= this.L.leave * (this.risk(a, 1) - this.risk(a, this.fl[a] + extra)); this.own[r.to] = foe; }
      if (r.to >= 0 && r.score > 0 && (!b || r.score > b.score)) b = { from: a, ...r };
    }
    return b;
  }
}

// ---------- Fähnchen verteilen ----------
function spread(m, pool, lvl, cap = Infinity) {
  const room = m.mine().filter((a) => m.fl[a] < cap);
  const front = room.filter((a) => m.front(a));
  let list = front.length ? front : room;
  const put = new Map(); const add = (a, n) => { if (n > 0) { put.set(a, (put.get(a) || 0) + n); m.fl[a] += n; } };
  const full = (a) => { if (m.fl[a] >= cap) { list = list.filter((x) => x !== a); if (!list.length) list = m.mine().filter((x) => m.fl[x] < cap); } };
  if (lvl === 'leicht' && (cap < Infinity || m.rnd.chance(0.5))) { for (let i = 0; i < pool; i++) { const a = m.rnd.pick(list); add(a, 1); full(a); } return [...put]; }
  let left = pool;
  // Zuerst das Nötigste für die Abwehr, der Rest für den besten Angriff
  const shield = (n) => { while (n > 0) { const b = weakest(m, list); if (!b) return; add(b.a, 1); n--; left--; full(b.a); } };
  if (m.L.save) shield(Math.round(pool * m.L.save));
  const goal = m.best(left, list);
  if (goal) {
    // So viele, dass der erste Schritt sicher und noch Kraft für die nächsten da ist
    let n = Math.min(left, cap - m.fl[goal.from]);
    if (lvl === 'schwer') { const top = goal.score; const max = n; for (n = Math.min(max, Math.ceil(left / 2)); n < max; n++) { m.nodes = 0; if (m.route(goal.from, m.fl[goal.from] - 1 + n).score > top * 0.93) break; } }
    add(goal.from, n); left -= n; full(goal.from);
  }
  while (left > 0) {
    const b = weakest(m, list); const a = b ? b.a : list[0];
    add(a, 1); left--; full(a);
  }
  return [...put];
}
// Wo ein Fähnchen mehr am meisten hilft
function weakest(m, list) {
  let b = null;
  for (const a of list) { const g = m.risk(a, m.fl[a]) - m.risk(a, m.fl[a] + 1); if (g > 0.02 && (!b || g > b.g)) b = { a, g }; }
  return b;
}
// Aufstellung: mehrere kleine Schwerpunkte statt eines großen
function setup(m, pool, lvl) {
  const sum = new Map();
  while (pool > 0) {
    const n = Math.min(pool, START_MAX - 1); m.nodes = 0;
    for (const [a, k] of spread(m, n, lvl, START_MAX)) sum.set(a, (sum.get(a) || 0) + k);
    pool -= n;
  }
  return [...sum];
}

// ---------- Karten ----------
function playCard(m, lvl) {
  const { v, me } = m; const hand = v.hand[me] || [];
  if (!hand.length || (lvl === 'leicht' && !m.rnd.chance(0.25))) return null;
  const has = (c) => hand.includes(c); const pool = v.phase === 'setz' ? v.pool : 0;
  const mine = m.mine();
  if (has('wagen')) {
    const back = mine.filter((a) => !m.front(a) && m.fl[a] > 3).sort((x, y) => m.fl[y] - m.fl[x])[0];
    const goal = back !== undefined && m.best(m.fl[back] - 1 + pool);
    if (goal && goal.from !== back) return { t: 'karte', card: 'wagen', from: back, to: goal.from, n: m.fl[back] - 1 };
  }
  if (has('hilfe')) {
    m.nodes = 0; const goal = m.best(pool + HELP);
    if (goal) return { t: 'karte', card: 'hilfe', a: goal.from };
  }
  if (v.phase !== 'angriff') return null;
  m.nodes = 0;
  const goal = m.best(0);
  if (has('ueber')) {
    let b = null;
    for (const a of mine) for (const t of NEXT[a]) { if (m.own[t] === me || m.fl[t] < 3) continue; const s = m.fl[t] * 0.2 + (goal && goal.to === t ? 3 : 0) + (goal && goal.from === a ? 1 : 0) + (m.own[t] >= 0 ? 0.5 : 0); if (!b || s > b.s) b = { s, from: t, to: a }; }
    if (b && b.s > 1.5) return { t: 'karte', card: 'ueber', from: b.from, to: b.to };
  }
  if (has('ballon') && !v.ballon) {
    let b = null;
    for (const a of mine) {
      if (m.fl[a] < 4 || foggy(v, a)) continue;
      for (let t = 0; t < N; t++) if (m.own[t] !== me && !near(a, t) && !foggy(v, t)) { m.nodes = 0; const r = m.route(a, m.fl[a] - 1, 1, true, t); if (r.to === t && r.p > 0.6 && (!b || r.score > b.score)) b = { from: a, to: t, score: r.score }; }
    }
    if (b && b.score > (goal ? goal.score : 0) + 3) return { t: 'karte', card: 'ballon', from: b.from, to: b.to };
  }
  if (has('wind') && !v.wind && goal && goal.score > 2 && (m.fl[goal.to] > 2 || m.fl[goal.from] > 5)) return { t: 'karte', card: 'wind' };
  return null;
}
// Nebel über das wichtigste bedrohte Gebiet, bevor der Zug endet
function hide(m, lvl) {
  if (lvl === 'leicht' || !(m.v.hand[m.me] || []).includes('nebel')) return null;
  let b = null;
  for (const a of m.mine()) { if (foggy(m.v, a)) continue; const r = m.risk(a, m.fl[a]); if (!b || r > b.r) b = { a, r }; }
  return b && b.r > 2 ? { t: 'karte', card: 'nebel', a: b.a } : null;
}

// ---------- Ein Zug ----------
export function botAction(v, lvl, rnd) {
  const m = new Mind(v, lvl, rnd); const me = v.me;
  switch (v.phase) {
    case 'start': return { t: 'start', put: setup(m, v.rest[me], lvl) };
    case 'abwehr': return { t: 'abwehr' };
    case 'setz': return playCard(m, lvl) || { t: 'setz', put: spread(m, v.pool, lvl) };
    case 'zieh': return { t: 'zieh', n: follow(m, v.take, lvl) };
    case 'umzug': return shift(m, lvl) || { t: 'fertig' };
    default: break;
  }
  const card = playCard(m, lvl);
  if (card) return card;
  if (v.ballon && !whyNot(v, me, v.ballon.from, v.ballon.to)) return strike(v, v.ballon.from, v.ballon.to);
  if (!(m.L.stop && v.won && rnd.chance(m.L.stop))) {
    m.nodes = 0;
    const goal = m.best(0);
    if (goal && goal.score > m.L.brave) return strike(v, goal.from, goal.to);
  }
  return hide(m, lvl) || (canMove(v, me) && shift(m, lvl)) || { t: 'fertig' };
}
const strike = (v, from, to) => ({ t: byHand(v, to) ? 'angriff' : 'sturm', from, to });
// Wie viele nach einer Eroberung nachziehen
function follow(m, { from, to, min, max }, lvl) {
  if (lvl === 'leicht') return min + m.rnd.int(max - min + 1);
  m.own[to] = m.me;
  if (!m.front(from)) return max;
  m.nodes = 0; const ahead = m.route(to, max - 1).score;
  m.nodes = 0; const back = m.route(from, max - min).score;
  if (m.front(to) && ahead >= back) {
    // Schwer lässt dort etwas stehen, wo sonst etwas Wichtiges verloren ginge.
    if (!m.L.leave || m.worth(from) < 5) return max;
    let n = max; while (n > min && m.risk(from, 1 + max - n) > m.risk(to, n) + ahead * 0.2) n--;
    return n;
  }
  if (back > 0.5) return min;
  let n = min; while (n < max && m.risk(to, n) > m.risk(from, 1 + max - n)) n++;
  return n;
}
// Zum Schluss Fähnchen aus dem Hinterland nach vorn
function shift(m, lvl) {
  const { v, me } = m; let b = null;
  for (const a of m.mine()) {
    if (m.fl[a] < 2 || m.front(a)) continue;
    for (const t of reach(v, me, a)) {
      if (!m.front(t)) continue;
      const s = (m.fl[a] - 1) * (1 + m.risk(t, m.fl[t])) + (lvl === 'leicht' ? m.rnd.int(5) : 0);
      if (!b || s > b.s) b = { s, from: a, to: t, n: m.fl[a] - 1 };
    }
  }
  return b && { t: 'umzug', from: b.from, to: b.to, n: b.n };
}
// Das Nötigste für jemanden, dessen Zugzeit abgelaufen ist, und als Rettung: geht immer.
export function least(v, rnd) {
  const me = v.me;
  if (v.phase === 'start' || v.phase === 'setz') return { t: v.phase, put: spread(new Mind({ ...v, claim: null }, 'leicht', rnd), v.phase === 'start' ? v.rest[me] : v.pool, 'leicht', v.phase === 'start' ? START_MAX : Infinity) };
  if (v.phase === 'zieh') return { t: 'zieh', n: v.take.min };
  if (v.phase === 'abwehr') return { t: 'abwehr' };
  return { t: 'fertig' };
}
