// Stufe „Experte“ für Wizard Extreme: Vorhersage, Karte und Rückgabe werden in vielen möglichen Verteilungen der
// fremden Karten (passend zum Wissen) mit offenen Karten zu Ende gespielt; gewählt wird, was im Mittel die
// wenigsten eigenen Strafpunkte bringt.
import { legal, applyAction, baseFor, CHIP_COLORS } from '../extreme.js';
import { hash32, makeRng } from '../rng.js';
import { xBotAction, predict as mittelPredict, wantsFor, MAGICIAN_COST } from '../xbot.js';
import { xKnowledge } from './xknow.js';
import { xSample, xSimulate, xPenalty } from './xsim.js';

export const BUDGET_PLAY = 9000;
export const BUDGET_PREDICT = 8000;
const MIN_WORLDS = 8;
const MAX_WORLDS = 40;

const worldsFor = (budget, cands, cards, max) => Math.min(max, Math.max(MIN_WORLDS, Math.floor(budget / Math.max(1, cands * cards))));
const key = (a) => JSON.stringify(a);

function rngFor(s, seat, salt) { return makeRng(hash32(s.seed, s.round, s.actionCount, seat, salt)); }

// Wählt den Kandidaten mit den wenigsten mittleren Strafpunkten; bei Gleichstand den Zug von Mittel.
export function pickBest(cands, totals, mittel) {
  const low = Math.min(...totals);
  const tied = cands.filter((_, i) => totals[i] <= low + 1e-9);
  return tied.find((c) => key(c) === key(mittel)) || tied[0];
}

// Vorhersage-Kandidaten rund um die Mittel-Vorhersage (nur solche, die die Engine annimmt).
export function predictCands(s, seat, L) {
  return predictAround(s, seat, L, mittelPredict(s, seat, { ...L, magicianFree: false }));
}

// Vorhersagen rund um chipsBase: je Farbe ein Chip mehr oder weniger, dazu keine Chips und der Magier.
export function predictAround(s, seat, L, chipsBase) {
  const out = [chipsBase, { t: 'predict', seat, take: {}, steal: [] }];
  if (L.magicianFree) out.push({ t: 'predict', seat, magician: true });
  const whitesLeft = L.supply.w - chipsBase.steal.length;
  for (const c of CHIP_COLORS) {
    const take = { ...chipsBase.take };
    if ((take[c] || 0) < L.supply[c]) out.push({ t: 'predict', seat, take: { ...take, [c]: (take[c] || 0) + 1 }, steal: chipsBase.steal });
    else if (whitesLeft > 0 && (L.steal[c] || []).length) {
      const held = s.chips.map((x) => ({ ...x }));
      for (const [col, v] of chipsBase.steal) held[v][col]--;
      const victims = L.steal[c].filter((v) => held[v][c] > 0).sort((a, b) => held[b][c] - held[a][c] || a - b);
      if (victims.length) out.push({ t: 'predict', seat, take, steal: [...chipsBase.steal, [c, victims[0]]] });
    }
    if ((take[c] || 0) > 0) out.push({ t: 'predict', seat, take: { ...take, [c]: take[c] - 1 }, steal: chipsBase.steal });
    else {
      const i = chipsBase.steal.findIndex((x) => x[0] === c);
      if (i >= 0) out.push({ t: 'predict', seat, take, steal: chipsBase.steal.filter((_, j) => j !== i) });
    }
  }
  const seen = new Set();
  const valid = [];
  for (const a of out) {
    const k = key(a);
    if (seen.has(k)) continue;
    seen.add(k);
    try { valid.push({ a, next: applyAction(s, a) }); } catch { /* ungültig */ }
  }
  return valid;
}

// Spätere Spieler sagen in einer gedachten Verteilung wie Mittel voraus (ohne Nehmen).
export function othersPredict(s, after, hands, seat) {
  const n = s.players.length;
  const chips = after.chips.map((c) => ({ ...c }));
  const supply = { ...after.supply };
  let magician = after.magician;
  for (let k = 1; k < n; k++) {
    const p = (seat + k) % n;
    if (after.predicted[p]) continue;
    const { want, cost } = wantsFor(s, p, hands[p]);
    if (magician === null && cost > MAGICIAN_COST) { magician = p; continue; }
    for (const c of CHIP_COLORS) {
      const x = Math.min(want[c], supply[c]);
      supply[c] -= x; chips[p][c] += x;
    }
  }
  return { chips, supply, magician };
}

// Vorhersage per Simulation (auch von Schwer genutzt, dort mit wenigen Welten).
export function choosePredict(s, seat, L, maxWorlds = MAX_WORLDS) {
  const cands = predictCands(s, seat, L);
  if (cands.length === 1) return cands[0].a;
  const n = s.players.length;
  const K = xKnowledge(s, seat);
  const cards = K.sizes.reduce((a, b) => a + b, 0);
  const worlds = worldsFor(BUDGET_PREDICT, cands.length, cards, maxWorlds);
  const rng = rngFor(s, seat, 0xb1d6);
  const base = baseFor(s);
  const totals = cands.map(() => 0);
  for (let w = 0; w < worlds; w++) {
    const hands = xSample(K, rng);
    if (!hands) break;
    cands.forEach((c, i) => {
      const o = othersPredict(s, c.next, hands, seat);
      const r = xSimulate({ n, hands, chips: o.chips, won: Array(n).fill(0), black: o.supply.k, magician: o.magician, leader: s.trick.leader, plays: [] });
      totals[i] += xPenalty(r.chips, o.magician, base, seat);
    });
  }
  return pickBest(cands.map((c) => c.a), totals, xBotAction(s, seat));
}

export function choosePlay(s, seat, L, maxWorlds = MAX_WORLDS) {
  const cands = [...new Set(L.plays)];
  if (cands.length === 1) return { t: 'play', seat, card: cands[0] };
  const n = s.players.length;
  const K = xKnowledge(s, seat);
  const cards = K.sizes.reduce((a, b) => a + b, 0);
  const worlds = worldsFor(BUDGET_PLAY, cands.length, cards, maxWorlds);
  const rng = rngFor(s, seat, 0xe7e8);
  const base = baseFor(s);
  const totals = cands.map(() => 0);
  for (let w = 0; w < worlds; w++) {
    const hands = xSample(K, rng);
    if (!hands) break;
    const world = { n, hands, chips: s.chips, won: s.won, black: s.supply.k, magician: s.magician, leader: s.trick.leader, plays: s.trick.plays };
    cands.forEach((card, i) => {
      const r = xSimulate({ ...world, first: card });
      totals[i] += xPenalty(r.chips, s.magician, base, seat);
    });
  }
  const acts = cands.map((card) => ({ t: 'play', seat, card }));
  return pickBest(acts, totals, xBotAction(s, seat));
}

function chooseReturn(s, seat, L) {
  if (L.options.length === 1) return { t: 'return', seat, chip: L.options[0] };
  const n = s.players.length;
  const K = xKnowledge(s, seat);
  const cards = K.sizes.reduce((a, b) => a + b, 0);
  const worlds = worldsFor(BUDGET_PLAY, L.options.length, cards, MAX_WORLDS);
  const rng = rngFor(s, seat, 0x7e7);
  const base = baseFor(s);
  const totals = L.options.map(() => 0);
  for (let w = 0; w < worlds; w++) {
    const hands = xSample(K, rng);
    if (!hands) break;
    L.options.forEach((chip, i) => {
      const chips = s.chips.map((c) => ({ ...c }));
      chips[seat][chip]--;
      const r = xSimulate({ n, hands, chips, won: s.won, black: s.supply.k, magician: s.magician, leader: s.trick.leader, plays: [] });
      totals[i] += xPenalty(r.chips, s.magician, base, seat);
    });
  }
  const acts = L.options.map((chip) => ({ t: 'return', seat, chip }));
  return pickBest(acts, totals, xBotAction(s, seat));
}

export function xExperteAction(s, seat) {
  const L = legal(s);
  if (L.seat !== seat) throw new Error('Bot ist nicht am Zug');
  if (L.phase === 'predict') return choosePredict(s, seat, L);
  if (L.phase === 'play') return choosePlay(s, seat, L);
  if (L.phase === 'return') return chooseReturn(s, seat, L);
  return xBotAction(s, seat);
}
