// Stufe „Ultra“ (Wizard): rechnet wie Experte (viele mögliche Verteilungen der fremden Karten mit offenen Karten
// zu Ende spielen), aber mit gut sechsmal so viel Rechenumfang, also viel mehr Verteilungen je Zug. Im Spiel
// begrenzt eine Frist die Denkzeit (ctx.timeUp), dann zählt das bis dahin Gerechnete.
// Fair: gelesen wird nur, was dieser Platz sehen darf (eigene Hand, offene Karten, öffentliches Protokoll, Ansagen).
// Geprüft und verworfen (Entscheidungs-Duell gegen Experte, siehe tools/decide.mjs): Gewichtung der Verteilungen nach
// den Ansagen, Sequential Halving, Simulation ohne Blick in fremde Karten für den eigenen Platz.
// Als Generator geschrieben, damit die Rechnung in kleinen Stücken laufen kann (die Oberfläche bleibt bedienbar).
import { legal } from '../engine.js';
import { hash32, makeRng } from '../rng.js';
import { mittelAction, optionsFor } from '../bot.js';
import { knowledge } from './know.js';
import { sampleHands, simulate } from './sim.js';
import { experteAction, scoreOf, publicBids, best, guess, ruleOf } from './experte.js';

export const ULTRA = { budget: 60000, bidBudget: 50000, minWorlds: 24, maxWorlds: 320 };

const worldsFor = (o, budget, cands, cards) => Math.max(o.minWorlds, Math.min(o.maxWorlds, Math.floor(budget / Math.max(1, cands * cards))));

// Verteilungen der fremden Karten, passend zum Wissen dieses Platzes; gibt zwischendurch die Kontrolle ab.
function* sampleWorlds(K, rng, want, ctx) {
  const out = [];
  for (let i = 0; i < want; i++) {
    const h = sampleHands(K, rng);
    if (!h) break;
    out.push(h);
    if (i % 8 === 7) { yield; if (ctx.timeUp()) break; }
  }
  return out;
}

function* choosePlay(s, seat, L, o, ctx) {
  const cands = [];
  for (const card of L.plays) for (const opt of optionsFor(L.needs[card])) cands.push({ card, o: opt });
  if (cands.length === 1) return cands[0];
  const n = s.players.length;
  const K = knowledge(s, seat);
  const cards = K.sizes.reduce((a, b) => a + b, 0);
  const rng = makeRng(hash32(s.seed, s.round, s.actionCount, seat, 0x0117));
  const worlds = yield* sampleWorlds(K, rng, worldsFor(o, o.budget, cands.length, cards), ctx);
  const pub = publicBids(s, seat);
  const totals = cands.map(() => 0);
  for (const hands of worlds) {
    const bids = pub.map((b, p) => (b !== null ? b : s.tricks[p] + guess(s, p, hands[p])));
    const base = { n, trump: s.trumpSuit, trumpCard: s.trumpCard, rule: ruleOf(s), hands, bids, tricks: s.tricks, wolke: s.wolkeCount, oath: s.oath, leader: s.trick.leader, plays: s.trick.plays };
    cands.forEach((c, i) => { totals[i] += scoreOf(s.bids[seat], simulate({ ...base, first: c }), seat); });
    yield;
    if (ctx.timeUp()) break;
  }
  const m = mittelAction(s, seat);
  return best(cands, totals, m, (c, a) => c.card === a.card && (c.o.suit || null) === (a.suit || null) && (c.o.mode || null) === (a.mode || null));
}

function* chooseBid(s, seat, L, o, ctx) {
  const n = s.players.length;
  const mine = guess(s, seat, s.hands[seat]);
  const cands = [];
  for (let b = mine - 2; b <= mine + 2; b++) if (b >= 0 && b <= L.bid.max && b !== L.bid.forbidden) cands.push(b);
  const m = mittelAction(s, seat).n;
  if (!cands.includes(m)) cands.push(m);
  if (cands.length === 1) return cands[0];
  const K = knowledge(s, seat);
  const rng = makeRng(hash32(s.seed, s.round, s.actionCount, seat, 0xb1d7));
  const worlds = yield* sampleWorlds(K, rng, worldsFor(o, o.bidBudget, cands.length, n * s.handSize), ctx);
  const pub = publicBids(s, seat);
  const totals = cands.map(() => 0);
  const zeros = Array(n).fill(0);
  const noOath = Array(n).fill(false);
  for (const hands of worlds) {
    const others = pub.map((b, p) => (p === seat ? 0 : b !== null ? b : guess(s, p, hands[p])));
    const base = { n, trump: s.trumpSuit, trumpCard: s.trumpCard, rule: ruleOf(s), hands, tricks: zeros, wolke: zeros, oath: noOath, leader: (s.dealer + 1) % n, plays: [] };
    cands.forEach((b, i) => {
      const bids = others.slice();
      bids[seat] = b;
      totals[i] += scoreOf(b, simulate({ ...base, bids }), seat);
    });
    yield;
    if (ctx.timeUp()) break;
  }
  return best(cands, totals, m, (a, b) => a === b);
}

export function* ultraGen(s, seat, o = ULTRA, ctx = { timeUp: () => false }) {
  const L = legal(s);
  if (L.phase === 'bid' && !s.blind) return { t: 'bid', seat, n: yield* chooseBid(s, seat, L, o, ctx) };
  if (L.phase === 'play' && L.seat === seat && !s.blind) {
    const c = yield* choosePlay(s, seat, L, o, ctx);
    return { t: 'play', seat, card: c.card, ...c.o };
  }
  return experteAction(s, seat);
}

export function ultraAction(s, seat, o = ULTRA) {
  const g = ultraGen(s, seat, o);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
