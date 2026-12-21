// Stufe „Ultra“ für Wizard Extreme: sucht die Vorhersage gründlicher als Experte. Bewertet werden die Vorhersagen rund
// um die von Mittel auf viel mehr Verteilungen der fremden Karten; ist die beste nicht die Mitte, werden auch ihre
// Nachbarn geprüft (bis zu zweimal), auf denselben Verteilungen. Karten und Chip-Rückgabe spielt Ultra wie Experte.
// Geprüft und verworfen (Entscheidungs-Duell, tools/decide.mjs): mehr Verteilungen beim Ausspielen (eher schlechter),
// Gewichtung der Verteilungen nach den Chips, vorsichtige Wahl mit Mittel als Vorgabe.
// Fair: nur eigene Hand, Gespieltes, offene Chips. Als Generator geschrieben, damit die Rechnung in Stücken läuft.
import { legal, baseFor } from '../extreme.js';
import { hash32, makeRng } from '../rng.js';
import { xBotAction } from '../xbot.js';
import { xKnowledge } from './xknow.js';
import { xSample, xSimulate, xPenalty } from './xsim.js';
import { xExperteAction, predictCands, predictAround, othersPredict, pickBest } from './xexperte.js';

export const X_ULTRA = { predictBudget: 50000, minWorlds: 16, maxWorlds: 240, local: 2 };

const worldsFor = (o, budget, cands, cards) => Math.min(o.maxWorlds, Math.max(o.minWorlds, Math.floor(budget / Math.max(1, cands * cards))));

function* sampleWorlds(K, rng, want, ctx) {
  const out = [];
  for (let i = 0; i < want; i++) {
    const h = xSample(K, rng);
    if (!h) break;
    out.push(h);
    if (i % 8 === 7) { yield; if (ctx.timeUp()) break; }
  }
  return out;
}

function* choosePredict(s, seat, L, o, ctx) {
  const cands = predictCands(s, seat, L);
  if (cands.length === 1) return cands[0].a;
  const n = s.players.length;
  const K = xKnowledge(s, seat);
  const cards = K.sizes.reduce((a, b) => a + b, 0);
  const rng = makeRng(hash32(s.seed, s.round, s.actionCount, seat, 0xb1d8));
  // Die Nachsuche rechnet weitere Kandidaten auf denselben Verteilungen; das Budget rechnet sie mit ein.
  const grow = 1 + 0.8 * (o.local || 0);
  const worlds = yield* sampleWorlds(K, rng, worldsFor(o, o.predictBudget, cands.length * grow, cards), ctx);
  if (!worlds.length) return xBotAction(s, seat);
  const base = baseFor(s);
  const key = (a) => JSON.stringify(a);
  const all = []; const totals = [];
  const seen = new Set();
  const add = function* (list) {
    for (const c of list) {
      const k = key(c.a);
      if (seen.has(k)) continue;
      seen.add(k);
      let t = 0;
      for (const hands of worlds) {
        const r0 = othersPredict(s, c.next, hands, seat);
        const r = xSimulate({ n, hands, chips: r0.chips, won: Array(n).fill(0), black: r0.supply.k, magician: r0.magician, leader: s.trick.leader, plays: [] });
        t += xPenalty(r.chips, r0.magician, base, seat);
      }
      all.push(c.a); totals.push(t);
      yield;
      if (ctx.timeUp()) return;
    }
  };
  yield* add(cands);
  let center = key(cands[0].a);
  for (let it = 0; it < (o.local || 0) && !ctx.timeUp(); it++) {
    const bestA = all[totals.indexOf(Math.min(...totals))];
    if (bestA.magician || key(bestA) === center) break;
    center = key(bestA);
    yield* add(predictAround(s, seat, L, bestA));
  }
  return pickBest(all, totals, xBotAction(s, seat));
}

export function* xUltraGen(s, seat, o = X_ULTRA, ctx = { timeUp: () => false }) {
  const L = legal(s);
  if (L.seat !== seat) throw new Error('Bot ist nicht am Zug');
  if (L.phase === 'predict') return yield* choosePredict(s, seat, L, o, ctx);
  return xExperteAction(s, seat);
}

export function xUltraAction(s, seat, o = X_ULTRA) {
  const g = xUltraGen(s, seat, o);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
