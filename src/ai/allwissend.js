// Stufe „Allwissend“ (Wizard): kennt alle Karten. Sie läuft nur auf dem Gerät des Spielleiters, denn nur dort liegt
// der ganze Spielstand. Jeder erlaubte Zug wird mit den echten Händen zu Ende gespielt; dabei sucht der eigene Platz
// auch später den besten Zug. Die anderen spielen in der Rechnung wie in der Simulation, manchmal zufällig, damit
// der Plan nicht an einer unerwarteten Karte scheitert. Fremde verdeckte Ansagen liest sie nicht, sie schätzt sie.
import { legal, applyAction } from '../engine.js';
import { hash32, makeRng, randInt } from '../rng.js';
import { SUITS } from '../cards.js';
import { mittelAction, optionsFor } from '../bot.js';
import { simulate, legalCards, needOf, effFor } from './sim.js';
import { scoreOf, publicBids, guess, ruleOf } from './experte.js';

export const ALLES = { budget: 45000, maxRuns: 24, minRuns: 3, eps: 0.12 };

const optsOf = (need) => (need === 'suit' ? SUITS.map((suit) => ({ suit })) : need === 'mode' ? [{ mode: 'wiz' }, { mode: 'narr' }] : [{}]);

// Alle Züge, die geprüft werden.
function options(s, seat, L) {
  switch (L.phase) {
    case 'trump': case 'vtrump': return [...SUITS, ...(L.allowNone ? [null] : [])].map((suit) => ({ t: L.phase, seat, suit }));
    case 'bid': {
      const mine = guess(s, seat, s.hands[seat]);
      const out = [];
      for (let k = 0; k <= 3; k++) for (const b of k ? [mine + k, mine - k] : [mine]) if (b >= 0 && b <= L.bid.max && b !== L.bid.forbidden) out.push({ t: 'bid', seat, n: b });
      return out;
    }
    case 'play': return L.plays.flatMap((card) => optionsFor(L.needs[card]).map((o) => ({ t: 'play', seat, card, ...o })));
    case 'vcopy': return optsOf(L.need).map((o) => ({ t: 'vcopy', seat, ...o }));
    case 'pass': return s.hands[seat].map((card) => ({ t: 'pass', seat, card }));
    case 'hexe': return L.give.flatMap((give) => L.take.map((take) => ({ t: 'hexe', seat, give, take })));
    case 'elster': return [true, false].map((take) => ({ t: 'elster', seat, take }));
    case 'dirigent': return L.lead.map((lead) => ({ t: 'dirigent', seat, lead }));
    case 'wolke': return L.wolke.map((d) => ({ t: 'wolke', seat, d }));
    default: return [];
  }
}

// Stand nach dem Zug, bis wieder normal gespielt oder angesagt wird (Sonderphasen spielt Mittel).
function settle(s0, a, round) {
  let s = applyAction(s0, a);
  for (let k = 0; k < 40 && s.round === round && s.phase !== 'over' && s.phase !== 'play' && s.phase !== 'bid'; k++) {
    s = applyAction(s, mittelAction(s, legal(s).seat));
  }
  return s;
}

// Welt für die Simulation mit den echten Händen.
function worldOf(s, seat) {
  const n = s.players.length;
  const pub = publicBids(s, seat);
  const base = { n, trump: s.trumpSuit, trumpCard: s.trumpCard, rule: ruleOf(s), hands: s.hands, tricks: s.tricks, wolke: s.wolkeCount, oath: s.oath };
  const bids = pub.map((b, p) => (b !== null ? b : s.tricks[p] + guess(s, p, s.hands[p])));
  if (s.phase === 'bid') return { ...base, bids, leader: (s.dealer + 1) % n, plays: [] };
  return { ...base, bids, leader: s.trick.leader, plays: s.trick.plays };
}

// Eine Partie der Runde: der eigene Platz sucht vor jeder Karte den besten Fortgang, die anderen patzen mit eps.
function playOut(w, seat, rng, eps, deep) {
  const slip = (p, st) => {
    if (p === seat || !eps || rng() / 4294967296 >= eps) return null;
    const L = legalCards(st.hands[p], st.plays, w.rule);
    const card = L[randInt(rng, L.length)];
    const os = optsOf(needOf(card, w.trumpCard));
    return { card, eff: effFor(card, os[randInt(rng, os.length)], w.trumpCard) };
  };
  const hook = (p, st) => {
    if (p !== seat || !deep) return slip(p, st);
    const L = legalCards(st.hands[p], st.plays, w.rule);
    if (L.length === 1 && !needOf(L[0], w.trumpCard)) return null;
    let best = null; let top = -Infinity;
    for (const card of L) {
      for (const o of optsOf(needOf(card, w.trumpCard))) {
        const r = simulate({ ...w, hook: null, hands: st.hands, plays: st.plays, tricks: st.tricks, wolke: st.wolke, oath: st.oath, leader: st.leader, first: { card, o } });
        const v = scoreOf(w.bids[seat], r, seat);
        if (v > top) { top = v; best = { card, eff: effFor(card, o, w.trumpCard) }; }
      }
    }
    return best;
  };
  return scoreOf(w.bids[seat], simulate({ ...w, hook }), seat);
}

export function* allwissendGen(s, seat, o = ALLES, ctx = { timeUp: () => false }) {
  const L = legal(s);
  const mine = L.multi ? L.multi.includes(seat) : L.seat === seat;
  if (!mine) throw new Error('Bot ist nicht am Zug');
  // Gleichzeitige Phasen: für die Rechnung ist dieser Platz an der Reihe.
  const now = L.multi && L.seat !== seat ? frontOf(s, seat) : s;
  const cands = options(now, seat, legal(now));
  if (cands.length === 1) return cands[0];
  const views = [];
  for (const a of cands) {
    const st = settle(now, a, s.round);
    if (st.round !== s.round || st.phase === 'over') { views.push({ done: st.history[st.history.length - 1].delta[seat] }); continue; }
    const w = worldOf(st, seat);
    // Vor der eigenen Ansage (Trumpfwahl) zählt die beste mögliche Ansage.
    if (st.phase === 'bid' && st.bids[seat] === null) {
      const g = guess(st, seat, st.hands[seat]);
      views.push({ ws: [g - 1, g, g + 1].filter((b) => b >= 0 && b <= st.handSize).map((b) => ({ ...w, bids: w.bids.map((x, p) => (p === seat ? b : x)) })) });
    } else views.push({ ws: [w] });
  }
  yield;
  const n = s.players.length;
  const k = Math.max(...s.hands.map((h) => h.length));
  const games = views.reduce((a, v) => a + (v.ws ? v.ws.length : 0), 0);
  // Kosten einer Partie mit eigener Suche: etwa k eigene Entscheidungen × k/2 Karten × Restkarten.
  const cost = Math.max(1, games * (n * k + (k * k * k * n) / 6));
  const runs = Math.max(o.minRuns, Math.min(o.maxRuns, Math.floor(o.budget * 8 / cost)));
  const totals = views.map((v) => (v.ws ? v.ws.map(() => 0) : null));
  let doneRuns = 0;
  for (let r = 0; r < runs; r++) {
    const part = views.map((v) => (v.ws ? v.ws.map(() => 0) : null));
    let cut = false;
    for (let i = 0; i < views.length && !cut; i++) {
      if (!views[i].ws) continue;
      for (let j = 0; j < views[i].ws.length; j++) {
        // Gleiche Patzer für alle Kandidaten, damit der Vergleich fair ist; der erste Durchgang ohne Patzer.
        const rng = makeRng(hash32(s.seed, s.round, s.actionCount, seat, r, 0xa115));
        part[i][j] = playOut(views[i].ws[j], seat, rng, r ? o.eps : 0, true);
        yield;
        if (ctx.timeUp()) { cut = true; break; }
      }
    }
    if (cut && doneRuns) break;
    part.forEach((p, i) => { if (p) p.forEach((x, j) => { totals[i][j] += x; }); });
    doneRuns++;
    if (cut) break;
  }
  const value = views.map((v, i) => (v.ws ? Math.max(...totals[i]) / doneRuns : v.done));
  const top = Math.max(...value);
  const tied = cands.filter((_, i) => value[i] >= top - 1e-9);
  const m = JSON.stringify(mittelAction(now, seat));
  return tied.find((a) => JSON.stringify(a) === m) || tied[0];
}

// Verdeckte Ansage und Jongleur: alle handeln gleichzeitig, jeder rechnet, als wäre er vorne.
function frontOf(s, seat) {
  let x = s;
  for (let k = 0; k < s.players.length && legal(x).seat !== seat; k++) x = applyAction(x, mittelAction(x, legal(x).seat));
  return x;
}

export function allwissendAction(s, seat, o = ALLES) {
  const g = allwissendGen(s, seat, o);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
