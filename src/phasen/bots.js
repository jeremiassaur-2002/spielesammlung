// Computergegner. Sie sehen nur die Sicht ihres Platzes (view.js) und was offen auf dem Tisch lag.
// Leicht: spielt oft irgendwas. Mittel: arbeitet auf die Aufgabe hin. Schwer: zählt, welche Karten noch kommen können,
// achtet auf den Nächsten und setzt Joker so, dass danach noch mehr passt.
import { isJoker, isSkip, isNumber, numOf, colorOf, pointsOf, cardOf } from './cards.js';
import { TASKS, missing, suggest, ends, put, jokerFor } from './tasks.js';

const HARD = [1, 2, 3, 3, 4, 5, 4, 4, 6, 7]; // wie schwer eine Aufgabe ist, für die freie Wahl
const nextSeat = (v) => { for (let k = 1; k <= v.n; k++) { const i = (v.me + k) % v.n; if (!v.players[i].skip) return i; } return v.me; };
const melds = (v) => v.laid.flatMap((l, seat) => (l ? l.melds.map((m, meld) => ({ seat, meld, m })) : []));

// Wie viele Karten jeder Zahl und Farbe noch irgendwo verdeckt sind.
export function unseen(v) {
  const num = Array(13).fill(8); const col = [24, 24, 24, 24]; let jok = 8;
  const mem = v.mem || { pile: v.top === null ? [] : [v.top], known: [] };
  for (const c of [...v.hand, ...mem.pile, ...mem.known.filter((_, i) => i !== v.me).flat(), ...melds(v).flatMap((x) => x.m.cards)]) {
    if (isJoker(c)) jok--; else if (isNumber(c)) { num[numOf(c)]--; col[colorOf(c)]--; }
  }
  return { num, col, jok };
}
// Karten, die einen Schritt näher an die Aufgabe bringen.
function outs(hand, task, miss, un) {
  let n = un.jok;
  if (TASKS[task][0].k === 'color') { for (let k = 0; k < 4; k++) if (un.col[k] > 0 && missing([...hand, cardOf(k, 1)], task) < miss) n += un.col[k]; return n; }
  for (let x = 1; x <= 12; x++) if (un.num[x] > 0 && missing([...hand, cardOf(0, x)], task) < miss) n += un.num[x];
  return n;
}
// Kleiner ist besser.
function worth(hand, goals, un) {
  let best = 1e9;
  for (const t of goals) {
    const m = missing(hand, t);
    const w = m * 100 - (goals.length > 1 ? HARD[t] * 6 : 0) - (un && m ? outs(hand, t, m, un) : 0);
    if (w < best) best = w;
  }
  return best;
}

// Der erste Schritt der Folge, mit der sich die meisten Karten anlegen lassen.
export function bestHit(v, deep = true) {
  let nodes = deep ? 500 : 60;
  const all = melds(v).map((x) => ({ ...x, m: { ...x.m, cards: x.m.cards.slice() } }));
  const rec = (ms, hand) => {
    let top = { n: 0, first: null };
    for (const c of hand) {
      for (const x of ms) {
        for (const end of ends(x.m, c)) {
          if (nodes-- < 0) return top;
          const after = ms.map((y) => (y === x ? { ...y, m: { ...y.m, cards: y.m.cards.slice() } } : y));
          put(after[ms.indexOf(x)].m, c, end);
          const r = rec(after, hand.filter((y) => y !== c));
          if (r.n + 1 > top.n) top = { n: r.n + 1, first: { t: 'hit', card: c, seat: x.seat, meld: x.meld, end } };
          if (top.n === hand.length) return top;
        }
      }
    }
    return top;
  };
  return rec(all, v.hand.filter((c) => !isSkip(c)).sort((a, b) => isJoker(a) - isJoker(b) || a - b)).first;
}
// Karte, die sonst nirgends passt, gegen einen Joker tauschen: Den wird man leicht wieder los.
function bestSwap(v) {
  if (!v.cfg.swap) return null;
  for (const c of v.hand) for (const x of melds(v)) if (jokerFor(x.m, c) >= 0) return { t: 'swap', card: c, seat: x.seat, meld: x.meld };
  return null;
}

function target(v, lvl, rnd) {
  const can = v.players.map((_, i) => i).filter((i) => i !== v.me && !v.players[i].skip && (v.cfg.skip === 'wahl' || i === (v.me + 1) % v.n));
  if (!can.length) return undefined;
  if (lvl === 'leicht') return rnd.pick(can);
  const fear = (i) => (v.laid[i] ? 100 - v.players[i].count * 6 : 0) + v.players[i].floor * 3 - v.players[i].count;
  const most = Math.max(...can.map(fear));
  return rnd.pick(can.filter((i) => fear(i) === most));
}

function draw(v, lvl) {
  if (v.top === null || isSkip(v.top)) return 'deck';
  if (isJoker(v.top)) return 'pile';
  if (v.laid[v.me]) return melds(v).some((x) => ends(x.m, v.top).length) ? 'pile' : 'deck';
  const near = (h) => Math.min(...v.goals.map((t) => missing(h, t)));
  if (lvl !== 'schwer') return near([...v.hand, v.top]) < near(v.hand) ? 'pile' : 'deck';
  const un = unseen(v);
  return worth([...v.hand, v.top], v.goals, null) < worth(v.hand, v.goals, null) || (v.goals.length > 1 && worth([...v.hand, v.top], v.goals, un) < worth(v.hand, v.goals, un) - 30) ? 'pile' : 'deck';
}

function drop(v, lvl, rnd) {
  const skip = v.hand.find(isSkip);
  const to = skip === undefined ? undefined : target(v, lvl, rnd);
  if (skip !== undefined && (to !== undefined || v.hand.length === 1)) return { t: 'drop', card: skip, ...(to === undefined ? {} : { to }) };
  const cards = v.hand.filter((c) => !isJoker(c) && !isSkip(c));
  if (!cards.length) return { t: 'drop', card: v.hand[0] };
  const heavy = (a, b) => pointsOf(b) - pointsOf(a) || numOf(b) - numOf(a);
  if (v.laid[v.me]) return { t: 'drop', card: cards.slice().sort(heavy)[0] };
  if (lvl === 'leicht' && rnd.chance(0.35)) return { t: 'drop', card: rnd.pick(cards) };
  const un = lvl === 'schwer' ? unseen(v) : null;
  const nx = nextSeat(v); const known = (v.mem && nx !== v.me && v.mem.known[nx]) || [];
  // Was der Nächste sammelt, bekommt er nicht auch noch geschenkt.
  const risk = (c) => (!un || nx === v.me ? 0 : v.laid[nx] ? (melds(v).some((x) => ends(x.m, c).length) ? 4 : 0) : known.filter(isNumber).reduce((a, k) => a + (numOf(k) === numOf(c) ? 5 : Math.abs(numOf(k) - numOf(c)) < 3 ? 1 : 0), 0));
  let best = null;
  for (const c of cards) {
    const w = worth(v.hand.filter((x) => x !== c), v.goals, un) + risk(c) - pointsOf(c) * 0.3 + rnd.int(100) / 1000;
    if (!best || w < best.w) best = { w, c };
  }
  return { t: 'drop', card: best.c };
}

export function botMove(v, lvl, rnd) {
  if (v.step === 'draw') return { t: 'draw', from: lvl === 'leicht' && rnd.chance(0.4) ? 'deck' : draw(v, lvl) };
  if (!v.laid[v.me]) {
    for (const t of v.goals.slice().sort((a, b) => HARD[b] - HARD[a] || b - a)) {
      const s = suggest(v.hand, t);
      if (s && !(lvl === 'leicht' && rnd.chance(0.3))) return { t: 'lay', task: t, cards: s.cards };
    }
  } else if (!(lvl === 'leicht' && rnd.chance(0.25))) {
    const h = bestHit(v, lvl === 'schwer') || (lvl === 'leicht' ? null : bestSwap(v));
    if (h) return h;
  }
  return drop(v, lvl, rnd);
}
// Ein Zug, der immer geht.
export function safeMove(v) {
  if (v.step === 'draw') return { t: 'draw', from: v.deck ? 'deck' : 'pile' };
  const c = v.hand.find((x) => !isSkip(x) && !isJoker(x)) ?? v.hand.find((x) => !isSkip(x)) ?? v.hand[0];
  const to = v.players.findIndex((p, i) => i !== v.me && !p.skip);
  return { t: 'drop', card: c, ...(isSkip(c) && to >= 0 ? { to } : {}) };
}
