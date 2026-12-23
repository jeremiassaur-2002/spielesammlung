// Stufe „Allwissend“ für Wizard Extreme: kennt alle Karten (nur auf dem Gerät des Spielleiters). Vorhersage, Karte und
// Rückgabe werden mit den echten Händen zu Ende gespielt; der eigene Platz sucht auch später die beste Karte, die
// anderen patzen in der Rechnung manchmal. Gewählt wird, was die wenigsten eigenen Strafpunkte bringt.
import { legal, applyAction, baseFor } from '../extreme.js';
import { hash32, makeRng, randInt } from '../rng.js';
import { xBotAction } from '../xbot.js';
import { xSimulate, xPenalty, legalCards } from './xsim.js';
import { predictCands, predictAround, othersPredict, pickBest } from './xexperte.js';

export const X_ALLES = { budget: 45000, maxRuns: 16, minRuns: 2, eps: 0.1, local: 3 };

function playOut(w, seat, base, rng, eps) {
  const hook = (p, st) => {
    const L = legalCards(st.hands[p], st.plays);
    if (L.length === 1) return L[0];
    if (p !== seat) return eps && rng() / 4294967296 < eps ? L[randInt(rng, L.length)] : null;
    let best = null; let low = Infinity;
    for (const first of L) {
      const r = xSimulate({ ...w, hook: null, hands: st.hands, chips: st.chips, won: st.won, black: st.black, plays: st.plays, leader: st.leader, first });
      const v = xPenalty(r.chips, w.magician, base, seat);
      if (v < low) { low = v; best = first; }
    }
    return best;
  };
  return xPenalty(xSimulate({ ...w, hook }).chips, w.magician, base, seat);
}

export function* xAllwissendGen(s, seat, o = X_ALLES, ctx = { timeUp: () => false }) {
  const L = legal(s);
  if (L.seat !== seat) throw new Error('Bot ist nicht am Zug');
  const n = s.players.length;
  const base = baseFor(s);
  const mittel = xBotAction(s, seat);
  const world = (st) => ({ n, hands: st.hands, chips: st.chips, won: st.won, black: st.supply.k, magician: st.magician, leader: st.trick.leader, plays: st.trick.plays });
  const k = Math.max(...s.hands.map((h) => h.length));
  const cost = n * k + (k * k * k * n) / 8;
  // Bewertet Welten: gleiche Patzer für alle Kandidaten, der erste Durchgang ohne Patzer.
  const rate = function* (ws, runs, salt) {
    const totals = ws.map(() => 0);
    let done = 0;
    for (let r = 0; r < runs; r++) {
      const part = ws.map(() => 0);
      for (let i = 0; i < ws.length; i++) {
        part[i] = playOut(ws[i], seat, base, makeRng(hash32(s.seed, s.round, s.actionCount, seat, r, salt)), r ? o.eps : 0);
        yield;
        if (ctx.timeUp()) return done ? totals.map((t) => t / done) : null;
      }
      part.forEach((x, i) => { totals[i] += x; });
      done++;
    }
    return totals.map((t) => t / done);
  };
  const runsFor = (c) => Math.max(o.minRuns, Math.min(o.maxRuns, Math.floor((o.budget * 8) / (c * cost))));

  if (L.phase === 'predict') {
    const all = []; const vals = []; const seen = new Set();
    const runs = runsFor(24);
    let list = predictCands(s, seat, L);
    for (let it = 0; it <= o.local && !ctx.timeUp(); it++) {
      const fresh = list.filter((c) => !seen.has(JSON.stringify(c.a)));
      if (!fresh.length) break;
      const v = yield* rate(fresh.map((c) => {
        const x = othersPredict(s, c.next, s.hands, seat);
        return { n, hands: s.hands, chips: x.chips, won: Array(n).fill(0), black: x.supply.k, magician: x.magician, leader: s.trick.leader, plays: [] };
      }), runs, 0xa116);
      if (!v) break;
      fresh.forEach((c, i) => { seen.add(JSON.stringify(c.a)); all.push(c.a); vals.push(v[i]); });
      const b = all[vals.indexOf(Math.min(...vals))];
      if (b.magician) break;
      list = predictAround(s, seat, L, b);
    }
    return all.length ? pickBest(all, vals, mittel) : mittel;
  }
  const acts = L.phase === 'play' ? L.plays.map((card) => ({ t: 'play', seat, card })) : L.options.map((chip) => ({ t: 'return', seat, chip }));
  if (acts.length === 1) return acts[0];
  // Endet mit dem Zug die Runde, stehen die Strafpunkte fest.
  const after = acts.map((a) => applyAction(s, a));
  if (after.some((x) => x.round !== s.round || x.phase === 'over')) return pickBest(acts, after.map((x) => x.history[x.history.length - 1].points[seat]), mittel);
  const v = yield* rate(after.map((x) => world(x)), runsFor(acts.length), 0xa117);
  return v ? pickBest(acts, v, mittel) : mittel;
}

export function xAllwissendAction(s, seat, o = X_ALLES) {
  const g = xAllwissendGen(s, seat, o);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
