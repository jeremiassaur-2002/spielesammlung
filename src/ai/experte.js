// Stufe „Experte“: vor jeder Ansage und jeder Karte viele mögliche Verteilungen der unbekannten Karten
// (passend zum Wissen) mit offenen Karten zu Ende spielen und den Zug mit dem besten Durchschnitt wählen.
import { legal } from '../engine.js';
import { hash32, makeRng } from '../rng.js';
import { mittelAction, optionsFor, handEstimate, elsterTakes } from '../bot.js';
import { knowledge } from './know.js';
import { sampleHands, simulate, roundScore } from './sim.js';

// Gespielte Karten je Entscheidung, über alle Simulationen zusammen (bestimmt die Zahl der Welten).
export const BUDGET_PLAY = 9000;
export const BUDGET_BID = 8000;
const MIN_WORLDS = 8;
const MAX_WORLDS = 48;

const worldsFor = (budget, cands, cards) => Math.max(MIN_WORLDS, Math.min(MAX_WORLDS, Math.floor(budget / Math.max(1, cands * cards))));
export const ruleOf = (s) => (s.opts.variant === 'einfarbig' ? 'einfarbig' : undefined);
export const guess = (s, p, hand) => Math.max(0, Math.floor((handEstimate(s, p, hand) + 50) / 100));

// Welche Ansagen anderer dieser Platz kennt (sonst null).
export function publicBids(s, seat) {
  const simultaneous = s.opts.bid === 'hidden' || s.opts.bid === 'secret';
  return s.bids.map((b, p) => {
    if (p === seat) return b;
    if (b === null) return null;
    if (s.opts.bid === 'secret' && s.phase !== 'over') return null;
    if (simultaneous && s.phase === 'bid') return null;
    return b;
  });
}

// Rundenwert eines Platzes aus einer Simulation (Schwur: doppelt).
export function scoreOf(bid, r, seat) {
  return roundScore(bid, r.tricks[seat], r.wolke[seat]) * (r.oath && r.oath[seat] ? 2 : 1);
}

// Bester Kandidat; bei Gleichstand der Zug von Mittel, sonst der erste.
export function best(cands, totals, mittel, same) {
  const top = Math.max(...totals);
  const tied = cands.filter((_, i) => totals[i] >= top - 1e-9);
  return tied.find((c) => same(c, mittel)) || tied[0];
}

function choosePlay(s, seat, L) {
  const cands = [];
  for (const card of L.plays) for (const o of optionsFor(L.needs[card])) cands.push({ card, o });
  if (cands.length === 1) return cands[0];
  const n = s.players.length;
  const K = knowledge(s, seat);
  const cards = K.sizes.reduce((a, b) => a + b, 0);
  const worlds = worldsFor(BUDGET_PLAY, cands.length, cards);
  const rng = makeRng(hash32(s.seed, s.round, s.actionCount, seat, 0xe7e7));
  const pub = publicBids(s, seat);
  const totals = cands.map(() => 0);
  for (let w = 0; w < worlds; w++) {
    const hands = sampleHands(K, rng);
    if (!hands) break;
    const bids = pub.map((b, p) => (b !== null ? b : s.tricks[p] + guess(s, p, hands[p])));
    const base = { n, trump: s.trumpSuit, trumpCard: s.trumpCard, rule: ruleOf(s), hands, bids, tricks: s.tricks, wolke: s.wolkeCount, oath: s.oath, leader: s.trick.leader, plays: s.trick.plays };
    cands.forEach((c, i) => {
      const r = simulate({ ...base, first: c });
      totals[i] += scoreOf(s.bids[seat], r, seat);
    });
  }
  const m = mittelAction(s, seat);
  return best(cands, totals, m, (c, a) => c.card === a.card && (c.o.suit || null) === (a.suit || null) && (c.o.mode || null) === (a.mode || null));
}

// Ansage per Simulation (auch von Schwer genutzt, dort mit wenigen Welten).
export function simulatedBid(s, seat, L, maxWorlds = MAX_WORLDS) {
  const n = s.players.length;
  const mine = guess(s, seat, s.hands[seat]);
  const cands = [];
  for (let b = mine - 2; b <= mine + 2; b++) if (b >= 0 && b <= L.bid.max && b !== L.bid.forbidden) cands.push(b);
  const m = mittelAction(s, seat).n;
  if (!cands.includes(m)) cands.push(m);
  const K = knowledge(s, seat);
  const worlds = Math.min(maxWorlds, worldsFor(BUDGET_BID, cands.length, n * s.handSize));
  const rng = makeRng(hash32(s.seed, s.round, s.actionCount, seat, 0xb1d5));
  const pub = publicBids(s, seat);
  const totals = cands.map(() => 0);
  const zeros = Array(n).fill(0);
  for (let w = 0; w < worlds; w++) {
    const hands = sampleHands(K, rng);
    if (!hands) break;
    const others = pub.map((b, p) => (p === seat ? 0 : b !== null ? b : guess(s, p, hands[p])));
    const base = { n, trump: s.trumpSuit, trumpCard: s.trumpCard, rule: ruleOf(s), hands, tricks: zeros, wolke: zeros, leader: (s.dealer + 1) % n, plays: [] };
    cands.forEach((b, i) => {
      const bids = others.slice();
      bids[seat] = b;
      const r = simulate({ ...base, bids });
      totals[i] += scoreOf(b, r, seat);
    });
  }
  return best(cands, totals, m, (b, x) => b === x);
}

// Nach einem Stich (Elster, Dirigent): jede Möglichkeit auf gezogenen Welten zu Ende spielen.
function afterTrick(s, seat, variants) {
  const n = s.players.length;
  const K = knowledge(s, seat);
  const cards = K.sizes.reduce((a, b) => a + b, 0);
  const worlds = worldsFor(BUDGET_PLAY, variants.length, cards);
  const rng = makeRng(hash32(s.seed, s.round, s.actionCount, seat, 0xe15e));
  const pub = publicBids(s, seat);
  const totals = variants.map(() => 0);
  for (let w = 0; w < worlds; w++) {
    const hands = sampleHands(K, rng);
    if (!hands) break;
    const bids = pub.map((b, p) => (b !== null ? b : s.tricks[p] + guess(s, p, hands[p])));
    variants.forEach((v, i) => {
      const r = simulate({ n, trump: s.trumpSuit, trumpCard: s.trumpCard, rule: ruleOf(s), hands, bids, tricks: v.tricks, wolke: v.wolke, oath: s.oath, leader: v.leader, plays: [] });
      totals[i] += scoreOf(s.bids[seat], r, seat);
    });
  }
  return totals;
}

function chooseElster(s, seat, L) {
  const give = (owner) => {
    const tricks = s.tricks.slice(); tricks[owner] += L.count;
    const wolke = s.wolkeCount.slice(); wolke[owner] += s.pending.wolke || 0;
    return { tricks, wolke, leader: L.from };
  };
  const totals = afterTrick(s, seat, [give(seat), give(L.from)]);
  const m = elsterTakes(s.bids[seat] - s.tricks[seat], L.count);
  return best([true, false], totals, m, (a, b) => a === b);
}

function chooseDirigent(s, seat, L) {
  const totals = afterTrick(s, seat, L.lead.map((leader) => ({ tricks: s.tricks, wolke: s.wolkeCount, leader })));
  const m = mittelAction(s, seat).lead;
  return best(L.lead, totals, m, (a, b) => a === b);
}

export function experteAction(s, seat) {
  const L = legal(s);
  if (L.phase === 'elster' && L.seat === seat) return { t: 'elster', seat, take: chooseElster(s, seat, L) };
  if (L.phase === 'dirigent' && L.seat === seat) return { t: 'dirigent', seat, lead: chooseDirigent(s, seat, L) };
  if (L.phase === 'bid' && !s.blind) return { t: 'bid', seat, n: simulatedBid(s, seat, L) };
  if (L.phase === 'play' && L.seat === seat && !s.blind) {
    const c = choosePlay(s, seat, L);
    return { t: 'play', seat, card: c.card, ...c.o };
  }
  return mittelAction(s, seat);
}
