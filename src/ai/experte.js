// Stufe „Experte“: vor jeder Ansage und jeder Karte viele mögliche Verteilungen der unbekannten Karten
// (passend zum Wissen) mit offenen Karten zu Ende spielen und den Zug mit dem besten Durchschnitt wählen.
import { legal } from '../engine.js';
import { hash32, makeRng } from '../rng.js';
import { mittelAction, optionsFor, handEstimate } from '../bot.js';
import { knowledge } from './know.js';
import { sampleHands, simulate, roundScore } from './sim.js';

// Gespielte Karten je Entscheidung, über alle Simulationen zusammen (bestimmt die Zahl der Welten).
export const BUDGET_PLAY = 9000;
export const BUDGET_BID = 8000;
const MIN_WORLDS = 8;
const MAX_WORLDS = 48;

const worldsFor = (budget, cands, cards) => Math.max(MIN_WORLDS, Math.min(MAX_WORLDS, Math.floor(budget / Math.max(1, cands * cards))));
const ruleOf = (s) => (s.opts.variant === 'einfarbig' ? 'einfarbig' : undefined);
const guess = (s, p, hand) => Math.max(0, Math.floor((handEstimate(s, p, hand) + 50) / 100));

// Welche Ansagen anderer dieser Platz kennt (sonst null).
function publicBids(s, seat) {
  const simultaneous = s.opts.bid === 'hidden' || s.opts.bid === 'secret';
  return s.bids.map((b, p) => {
    if (p === seat) return b;
    if (b === null) return null;
    if (s.opts.bid === 'secret' && s.phase !== 'over') return null;
    if (simultaneous && s.phase === 'bid') return null;
    return b;
  });
}

// Bester Kandidat; bei Gleichstand der Zug von Mittel, sonst der erste.
function best(cands, totals, mittel, same) {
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
    const base = { n, trump: s.trumpSuit, trumpCard: s.trumpCard, rule: ruleOf(s), hands, bids, tricks: s.tricks, wolke: s.wolkeCount, leader: s.trick.leader, plays: s.trick.plays };
    cands.forEach((c, i) => {
      const r = simulate({ ...base, first: c });
      totals[i] += roundScore(s.bids[seat], r.tricks[seat], r.wolke[seat]);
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
      totals[i] += roundScore(b, r.tricks[seat], r.wolke[seat]);
    });
  }
  return best(cands, totals, m, (b, x) => b === x);
}

export function experteAction(s, seat) {
  const L = legal(s);
  if (L.phase === 'bid' && !s.blind) return { t: 'bid', seat, n: simulatedBid(s, seat, L) };
  if (L.phase === 'play' && L.seat === seat && !s.blind) {
    const c = choosePlay(s, seat, L);
    return { t: 'play', seat, card: c.card, ...c.o };
  }
  return mittelAction(s, seat);
}
