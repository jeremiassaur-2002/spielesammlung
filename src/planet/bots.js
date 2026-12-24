// Planetensiedler: Computerspieler. Sie bekommen nur die Sicht ihres Platzes (viewFor), also genau das, was ein Mensch
// dort auch weiß. Jede Stufe plant gleich, macht aber verschieden viele Fehler und nutzt verschieden viele Möglichkeiten.
import { graph, pips } from './planet.js';
import {
  COST, GOALS, GOAL_POINTS, sum, covers, total, points, allPoints, store, freeSpot, startSpots, stationSpots, roadSpots, stormSpots, victims, yieldAt, ownCells,
  rate, network, kinds, progress, buildings,
} from './rules.js';

// noise: wie stark Bewertungen schwanken, slip: Chance, irgendetwas zu tun, offers: Angebote je Zug, wary: gönnt Führenden nichts
export const SKILL = {
  leicht: { noise: 0.9, slip: 0.35, offers: 0, bank: 0.45, wary: false, reach: 1, cards: 0.35, goals: 0 },
  mittel: { noise: 0.3, slip: 0.08, offers: 1, bank: 0.85, wary: false, reach: 2, cards: 0.8, goals: 0.5 },
  schwer: { noise: 0, slip: 0, offers: 2, bank: 1, wary: true, reach: 3, cards: 1, goals: 1 },
};
export const skillOf = (lvl) => SKILL[lvl] || SKILL.mittel;
// Stellschrauben der Bewertung
export const W = { point: 1, prod: 0.1, fresh: 0.35, ship: 0.05, spot: 0.12, wait: 5, dig: 0.5, scarce: 0.5 };

const zero = () => [0, 0, 0, 0, 0];
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
const other = (x) => x.players.map((_, i) => i).filter((i) => i !== x.me);

// Erwartete Rohstoffe je 36 Würfe
export function income(x, seat, ignoreStorm = false) {
  const inc = zero();
  x.b.cells.forEach((c, k) => { if (c.res < 0 || (k === x.storm && !ignoreStorm)) return; for (const q of c.n) if (x.own[q] === seat) inc[c.res] += pips(c.num) * x.lvl[q]; });
  return inc;
}

// Nach wie vielen Würfen reicht es etwa für cost? Überschuss wird 1 zu r getauscht.
export function wait(hand, inc, cost, r) {
  for (let t = 0; t <= 60; t += t < 12 ? 1 : 3) {
    let lack = 0; let more = 0;
    for (let i = 0; i < 5; i++) { const d = hand[i] + inc[i] * t / 36 - cost[i]; if (d < 0) lack -= d; else more += d / r; }
    if (lack <= more + 1e-9) return t;
  }
  return 75;
}

// Wie gut ist eine Kreuzung für diesen Platz?
export function spotValue(x, seat, node, inc = income(x, seat, true)) {
  const g = graph(x.b);
  const all = sum(inc) + 1;
  let v = 0;
  const mine = kinds(x, seat);
  const seen = new Set();
  for (const c of g.nodeCells[node]) {
    const { res, num } = x.b.cells[c];
    if (res < 0) continue;
    const p = pips(num);
    v += p * W.prod * (1 + W.scarce * (1 - Math.min(1, inc[res] / all * 5)));
    if (!mine.has(res) && !seen.has(res)) { v += W.fresh * Math.min(1, p / 3); seen.add(res); }
  }
  if (g.nodeCells[node].length < 3) v += W.ship;
  return v;
}

// Kürzeste Tunnelwege vom eigenen Netz zu jeder Kreuzung
function paths(x, seat) {
  const g = graph(x.b); const from = x.b.nodes.map(() => null); const q = [];
  x.b.nodes.forEach((_, k) => { if (x.own[k] === seat || g.nodeEdges[k].some((e) => x.road[e] === seat)) { from[k] = { d: 0, e: -1, first: -1 }; q.push(k); } });
  for (const k of q) for (const e of g.nodeEdges[k]) {
    if (x.road[e] >= 0) continue;
    const o = x.b.edges[e][0] === k ? x.b.edges[e][1] : x.b.edges[e][0];
    if (from[o]) continue;
    from[o] = { d: from[k].d + 1, first: from[k].first < 0 ? e : from[k].first };
    q.push(o);
  }
  return from;
}

// Zusatzwert, wenn ein Schritt einem offenen Meilenstein näher bringt
function goalGain(x, seat, id, now, step, sk) {
  const g = x.goals.find((h) => h.id === id && h.by === null);
  if (!g || !sk.goals || step <= 0) return 0;
  const left = GOALS[id].need - now;
  const rival = Math.max(...other(x).map((i) => progress(x, i, id) / GOALS[id].need), 0);
  if (left <= step) return GOAL_POINTS * sk.goals;
  const lead = (now + step) / GOALS[id].need - rival;
  return GOAL_POINTS * sk.goals * step / left * Math.max(0.15, Math.min(0.8, 0.5 + lead));
}

// Alle sinnvollen Vorhaben mit Kosten und Wert, das beste zuerst
export function plans(x, seat, sk, rand, hand = x.res[seat]) {
  const inc = income(x, seat);
  const r = rate(x, seat) === 2 ? 2 : 4;
  const left = x.cfg.target - allPoints(x, seat);
  const early = Math.max(0.25, Math.min(1, left / x.cfg.target)); // Ertrag lohnt sich nur, solange noch gespielt wird
  const { domes, stations } = buildings(x, seat);
  const out = [];
  const push = (kind, cost, value, act, extra = {}) => {
    const t = wait(hand, inc, cost, r);
    const win = extra.points && allPoints(x, seat) + extra.points >= x.cfg.target ? 3 : 1;
    const score = value * win / (t / x.n + W.wait / x.n + 0.6) * (1 + (rand() - 0.5) * 2 * sk.noise);
    out.push({ kind, cost, value, act, t, score, ...extra });
  };
  for (const node of stationSpots(x, seat)) {
    let v = W.point;
    for (const c of graph(x.b).nodeCells[node]) if (x.b.cells[c].res >= 0) v += pips(x.b.cells[c].num) * W.prod * early * (1 + W.scarce * (1 - Math.min(1, inc[x.b.cells[c].res] / (sum(inc) + 1) * 5)));
    v += goalGain(x, seat, 'stadt', stations, 1, sk);
    push('station', COST.station, v, { t: 'station', node }, { points: 1 });
  }
  const way = paths(x, seat); const mine = kinds(x, seat); const net = network(x, seat);
  x.b.nodes.forEach((_, node) => {
    const w = way[node];
    if (!w || w.d > sk.reach || !freeSpot(x, node)) return;
    let v = W.point + spotValue(x, seat, node) * early;
    v += goalGain(x, seat, 'orte', domes + stations, 1, sk);
    const fresh = new Set(graph(x.b).nodeCells[node].map((c) => x.b.cells[c].res).filter((k) => k >= 0 && !mine.has(k))).size;
    v += goalGain(x, seat, 'alle', mine.size, fresh, sk);
    v += goalGain(x, seat, 'netz', net, w.d, sk) * 0.6;
    v *= 1 - 0.12 * w.d; // unterwegs kann es jemand wegschnappen
    push('dome', add(COST.dome, COST.road, w.d), v, w.d ? { t: 'road', edge: w.first } : { t: 'dome', node }, { points: 1, node, roads: w.d, next: w.d ? COST.road : COST.dome });
  });
  if (goalGain(x, seat, 'netz', net, 1, sk) > 0) {
    const need = GOALS.netz.need - net;
    let best = null;
    for (const e of roadSpots(x, seat)) {
      x.road[e] = seat; const k = network(x, seat); x.road[e] = -1;
      if (k <= net) continue;
      const v = k + Math.max(...x.b.edges[e].map((q) => (freeSpot(x, q) ? spotValue(x, seat, q) : 0))) * 0.3 + rand() * 0.1;
      if (!best || v > best.v) best = { e, v };
    }
    if (best && need <= 4) push('netz', COST.road.map((c) => c * need), goalGain(x, seat, 'netz', net, need, sk) * 0.8, { t: 'road', edge: best.e }, { points: GOAL_POINTS, next: COST.road });
  }
  if (x.pile > 0) {
    const cost = digCost(hand, inc, null);
    push('dig', cost, W.dig + goalGain(x, seat, 'funde', x.stat[seat].dug, 1, sk), { t: 'dig', res: cost });
  }
  return out.sort((a, b) => b.score - a.score);
}

// Drei verschiedene Rohstoffe, auf die man am ehesten verzichtet
function digCost(hand, inc, keep) {
  const spare = hand.map((h, i) => ({ i, v: h - (keep ? keep[i] : 0) + inc[i] / 12, h }));
  spare.sort((a, b) => (b.h > 0) - (a.h > 0) || b.v - a.v);
  const out = zero(); for (const s of spare.slice(0, 3)) out[s.i] = 1;
  return out;
}

const pickBest = (list, f) => { let b = null; let bv = -Infinity; for (const a of list) { const v = f(a); if (v > bv) { bv = v; b = a; } } return b; };
const threat = (x, i) => { const p = points(x, i) + x.hands[i] * 0.25; return Math.pow(Math.max(0.1, p / x.cfg.target), 2); };

// ---------- Einzelne Lagen ----------
function start(x, sk, rand) {
  const g = graph(x.b); const seat = x.me;
  const spots = startSpots(x);
  const inc = income(x, seat, true);
  const val = (k) => spotValue(x, seat, k, inc) * (1 + (rand() - 0.5) * sk.noise);
  const node = rand() < sk.slip ? spots[Math.floor(rand() * spots.length)] : pickBest(spots, val);
  // Tunnel dorthin, wo die beste freie Kreuzung in zwei Schritten liegt
  const edge = pickBest(g.nodeEdges[node].filter((e) => x.road[e] < 0), (e) => {
    const o = x.b.edges[e][0] === node ? x.b.edges[e][1] : x.b.edges[e][0];
    return Math.max(0, ...g.nodeNodes[o].filter((k) => k !== node && freeSpot(x, k)).map((k) => spotValue(x, seat, k, inc))) * (1 + (rand() - 0.5) * sk.noise);
  });
  return { t: 'start', node, edge };
}

function drop(x, sk, rand) {
  const hand = x.res[x.me].slice(); let n = x.drop[x.me];
  const out = zero();
  const p = plans(x, x.me, sk, rand)[0];
  const keep = p ? p.cost : zero();
  const inc = income(x, x.me);
  while (n-- > 0) {
    const i = pickBest([0, 1, 2, 3, 4].filter((k) => hand[k] > 0), (k) => (hand[k] - keep[k]) * 10 + inc[k] / 6 + rand() * (sk.noise ? 8 : 0.01));
    hand[i]--; out[i]++;
  }
  return { t: 'drop', res: out };
}

// Bestes Ziel für den Sturm: trifft Führende, schont einen selbst
function aim(x, sk, rand, steal) {
  const cells = stormSpots(x);
  const now = x.players.map((_, i) => sum(income(x, i)));
  const score = (c) => {
    const y = yieldAt(x, c); const p = pips(x.b.cells[c].num);
    let v = 0;
    y.forEach((k, i) => { if (!k) return; if (i === x.me) v -= k * p * 0.14; else v += k * p * 0.1 * (sk.wary ? threat(x, i) * 2 + 0.15 : 0.5) * (k * p / (now[i] + 1) + 0.6); });
    if (steal) { const from = who(c); if (from !== null) v += 0.5 + Math.min(1, total(x, from) / 6) * 0.3; }
    return v * (1 + (rand() - 0.5) * 2 * sk.noise);
  };
  const who = (c) => { const v = victims(x, c, x.me); return v.length ? pickBest(v, (i) => (sk.wary ? threat(x, i) * 3 : 0) + Math.min(total(x, i), 7) * 0.12 + rand() * sk.noise) : null; };
  const cell = rand() < sk.slip ? cells[Math.floor(rand() * cells.length)] : pickBest(cells, score);
  const from = who(cell);
  return { cell, ...(from === null ? {} : { from }) };
}

// Welche Karte jetzt nützt (oder null)
function card(x, sk, rand, plan) {
  if (x.played || !x.cards[x.me].length || rand() > sk.cards) return null;
  const has = (c) => x.cards[x.me].includes(c);
  const hand = x.res[x.me]; const main = x.phase === 'main';
  const lack = plan ? plan.cost.map((c, i) => Math.max(0, c - hand[i])) : zero();
  if (has('wind')) {
    const here = x.storm !== x.b.pole ? yieldAt(x, x.storm)[x.me] * pips(x.b.cells[x.storm].num) : 0;
    const leader = Math.max(...other(x).map((i) => points(x, i)));
    if (here >= 3 || (here && main && lack[x.b.cells[x.storm].res]) || (sk.wary && !main && leader >= x.cfg.target - 3)) return { t: 'card', card: 'wind', ...aim(x, sk, rand, false) };
  }
  if (has('hilfe')) {
    const rich = other(x).filter((i) => points(x, i) > points(x, x.me) && total(x, i)).length;
    if (rich >= 2 || (rich && (!sk.wary || x.n === 2 || sum(lack)))) return { t: 'card', card: 'hilfe' };
  }
  if (!main) return null;
  if (has('nacht')) {
    const cells = ownCells(x, x.me);
    const f = (c) => { const y = yieldAt(x, c)[x.me]; const r = x.b.cells[c].res; return Math.min(y, lack[r]) * 3 + y; };
    const c = cells.length ? pickBest(cells, f) : null;
    if (c !== null && (f(c) >= 4 || !sum(lack))) return { t: 'card', card: 'nacht', cell: c };
  }
  if (has('bohrer')) {
    if (plan && plan.act.t === 'road') return { t: 'card', card: 'bohrer', edge: plan.act.edge };
  }
  if (has('kiste')) {
    const free = [0, 1, 2, 3, 4].filter((i) => !hand[i]);
    if (free.length >= 2 && free.some((i) => lack[i])) {
      free.sort((a, b) => lack[b] - lack[a]);
      const res = zero(); for (const i of free.slice(0, 2)) res[i] = 1;
      return { t: 'card', card: 'kiste', res };
    }
  }
  if (has('kapsel') && covers(hand, COST.dome)) {
    const spots = startSpots(x);
    if (spots.length) {
      const k = pickBest(spots, (n) => spotValue(x, x.me, n));
      const near = plan && plan.kind === 'dome' && !plan.roads ? spotValue(x, x.me, plan.node) : 0;
      if (spotValue(x, x.me, k) > near + 0.15) return { t: 'card', card: 'kapsel', node: k };
    }
  }
  if (has('funk') && rate(x, x.me) === 4 && sum(lack) && swap(hand, plan.cost, 2)) return { t: 'card', card: 'funk' };
  return null;
}

// Tausch mit Vorrat oder Frachter, der genau zu cost führt; null, wenn es nicht reicht
export function swap(hand, cost, r) {
  const lack = cost.map((c, i) => Math.max(0, c - hand[i]));
  if (!sum(lack)) return null;
  const more = hand.map((h, i) => Math.floor(Math.max(0, h - cost[i]) / r));
  if (sum(more) < sum(lack)) return null;
  const give = pickBest([0, 1, 2, 3, 4].filter((i) => more[i]), (i) => hand[i] - cost[i]);
  return { t: 'bank', give, want: lack.findIndex((l) => l > 0), times: 1 };
}

// ---------- Handel mit anderen ----------
// Bringt mich der Tausch voran? Gewinn in Würfen, die ich weniger warten muss.
function helps(x, sk, give, get) {
  const hand = x.res[x.me]; const after = hand.map((h, i) => h - give[i] + get[i]);
  if (after.some((h) => h < 0)) return -99;
  const calm = () => 0.5;
  const best = (h) => { const p = plans(x, x.me, { ...sk, noise: 0 }, calm, h); return p.length ? p[0].score : 0; };
  const a = best(hand); const b = best(after);
  return (b - a) / (a + 0.01) + (sum(get) - sum(give)) * 0.06;
}
function propose(x, sk, plan) {
  if (x.offers >= sk.offers) return null;
  const hand = x.res[x.me];
  const lack = (plan.next || plan.cost).map((c, i) => Math.max(0, c - hand[i]));
  // Nur fragen, wenn der Tausch sofort zum Bauen reicht: Jedes Angebot unterbricht die anderen.
  if (sum(lack) !== 1) return null;
  const spare = [0, 1, 2, 3, 4].filter((i) => hand[i] > plan.cost[i]).sort((a, b) => hand[b] - plan.cost[b] - (hand[a] - plan.cost[a]));
  if (!spare.length) return null;
  if (!other(x).some((i) => total(x, i))) return null;
  const wants = [0, 1, 2, 3, 4].filter((i) => lack[i]);
  // Beim zweiten Versuch etwas anderes oder mehr bieten
  const k = x.offers; const give = zero(); const want = zero();
  want[wants[k % wants.length]] = 1;
  const g = spare[k % spare.length];
  give[g] = k && spare.length === 1 && hand[g] - plan.cost[g] >= 2 ? 2 : 1;
  return { t: 'offer', give, want };
}
const danger = (x, i) => points(x, i) >= x.cfg.target - 2;

export function botAnswer(x, lvl, rand = Math.random) {
  const sk = skillOf(lvl); const o = x.offer; const no = { t: 'answer', id: o.id, yes: false };
  if (!covers(x.res[x.me], o.want)) return no;
  if (sk.wary && danger(x, x.turn)) return no;
  if (rand() < sk.slip) return rand() < 0.5 && sum(o.give) >= sum(o.want) ? { ...no, yes: true } : no;
  const gainNow = helps(x, sk, o.want, o.give);
  return { ...no, yes: gainNow > (sk.wary ? 0.05 : -0.02) + rand() * sk.noise * 0.1 };
}
function settle(x, sk) {
  const o = x.offer;
  let best = null;
  for (const [k, a] of Object.entries(o.answers)) {
    const who = Number(k);
    if (!a || (sk.wary && danger(x, who))) continue;
    const v = (a === 1 ? helps(x, sk, o.give, o.want) + 0.05 : helps(x, sk, a.want, a.give)) - threat(x, who) * 0.1;
    if (v > 0 && (!best || v > best.v)) best = { v, who };
  }
  return best ? { t: 'deal', id: o.id, who: best.who } : { t: 'cancel', id: o.id };
}

// ---------- Der nächste Schritt ----------
export function botAction(x, lvl, rand = Math.random) {
  const sk = skillOf(lvl);
  if (x.phase === 'setup') return start(x, sk, rand);
  if (x.phase === 'drop') return drop(x, sk, rand);
  if (x.phase === 'storm') return { t: 'storm', ...aim(x, sk, rand, true) };
  if (x.phase === 'roll') return card(x, sk, rand, null) || { t: 'roll' };
  if (x.offer) return settle(x, sk);

  const hand = x.res[x.me];
  let list = plans(x, x.me, sk, rand);
  if (sk.slip && rand() < sk.slip) list = list.filter(() => rand() < 0.6);
  const r = rate(x, x.me);
  const now = (p) => p.next || p.cost;
  const best = list[0];
  if (!best) return { t: 'end' };
  const c = card(x, sk, rand, best);
  if (c) return c;
  if (covers(hand, now(best))) return best.act;
  const t = rand() < sk.bank ? swap(hand, now(best), r) : null;
  // 4 gegen 1 nur, wenn es sich sofort auszahlt; vorher die anderen fragen
  const o = propose(x, sk, best);
  if (o) return o;
  if (t) return t;
  // Anderes bauen, solange es dem Vorhaben nichts wegnimmt oder das Lager überläuft
  const full = sum(hand) > store(x, x.me);
  for (const p of list.slice(1)) {
    const cost = now(p);
    if (!covers(hand, cost)) continue;
    const act = p.kind === 'dig' ? { t: 'dig', res: digCost(hand, income(x, x.me), best.cost) } : p.act;
    const pays = p.kind === 'dig' ? act.res : cost;
    const hurts = pays.some((k, i) => k && hand[i] - k < Math.min(hand[i], best.cost[i]));
    if (!hurts || (full && p.score > best.score * 0.3) || p.score > best.score * 0.75) return act;
  }
  if (full && r === 2 && sk.bank === 1) {
    const lack = best.cost.findIndex((k, i) => k > hand[i]); const give = pickBest([0, 1, 2, 3, 4], (i) => hand[i] - best.cost[i]);
    if (lack >= 0 && hand[give] - best.cost[give] >= 2) return { t: 'bank', give, want: lack, times: 1 };
  }
  return { t: 'end' };
}

export function makeRand(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 0x100000000; };
}
