// Stufe „Schwer“: Ansage mit einer kurzen Simulation (wenige Welten); beim Spielen zählt er Karten. Für jede
// erlaubte Karte schätzt er aus dem Wissen (gespielte Karten, Fehlfarben), wie wahrscheinlich sie den Stich
// gewinnt, und spielt danach.
import { SUITS, ALL_CARDS } from '../cards.js';
import { legal, trickWinner, leadSuit, previewEff } from '../engine.js';
import { mittelAction, optionsFor, effPower } from '../bot.js';
import { knowledge } from './know.js';
import { info, effFor, needOf } from './sim.js';
import { simulatedBid } from './experte.js';

const BID_WORLDS = 12;

const ORDER = new Map(ALL_CARDS.map((c, i) => [c, i]));

// Plätze, die in diesem Stich nach `seat` noch spielen.
export function laterSeats(s, seat) {
  const n = s.players.length;
  const out = [];
  for (let k = s.trick.plays.length + 1; k < n; k++) out.push((seat + k - s.trick.plays.length) % n);
  return out;
}

// Stärkste Wirkung, mit der eine fremde Karte x den Stich holen könnte.
function bestEff(x, trump, lead, trumpCard) {
  const need = needOf(x, trumpCard);
  return effFor(x, need === 'mode' ? { mode: 'wiz' } : need === 'suit' ? { suit: trump || lead || 'b' } : {}, trumpCard);
}

// Wahrscheinlichkeit (0…1), dass `eff` von `seat` den laufenden Stich gewinnt.
export function winChance(s, seat, K, eff) {
  if (!eff) return 0.5;
  const plays = s.trick.plays;
  const rule = s.opts.variant === 'einfarbig' ? 'einfarbig' : undefined;
  const trump = s.trumpSuit;
  const later = laterSeats(s, seat);
  const after = [...plays, { seat, eff }];
  const bomb = after.some((p) => p.eff && p.eff.k === 'bom');
  if (bomb) return 0;
  const lead = leadSuit(after);
  // Der Werwolf wird nie ausgespielt (er tauscht beim Geben die Trumpfkarte). Gefahr ist jede Karte, nach der
  // ich den Stich nicht mehr habe (auch Eisblock, Kobold) – und eine Elster, die ihn nehmen kann.
  const beats = (x) => {
    if (x === 'WER') return false;
    const e = bestEff(x, trump, lead, s.trumpCard);
    return e.fx === 'els' || trickWinner([...after, { seat: -1, eff: e }], trump, rule) !== seat;
  };
  if (trickWinner(after, trump, rule) !== seat) {
    // Fee: gewinnt doch noch, wenn ein Späterer den Drachen spielt.
    if (eff.k !== 'fee' || !later.length || !K.unseen.includes('DRA')) return 0;
    return holdChance(K, later, (x) => x === 'DRA');
  }
  if (!later.length) return 1;
  return 1 - holdChance(K, later, beats);
}

// Wahrscheinlichkeit, dass mindestens ein späterer Spieler eine Karte mit `pred` hält.
function holdChance(K, later, pred) {
  let none = 1;
  for (const q of later) {
    let known = 0;
    for (const [c, seat] of K.known) {
      if (seat !== q) continue;
      known++;
      if (pred(c)) return 1;
    }
    const pool = K.pools[q].filter((c) => { const i = info(c); return !(i.type === 'num' && K.voids[q].has(i.suit)); });
    const B = pool.filter(pred).length;
    let U = pool.length;
    const h = Math.max(0, K.sizes[q] - known);
    // Hypergeometrisch: keine der B Karten unter h gezogenen aus U.
    let p = 1;
    for (let i = 0; i < h && p > 0; i++, U--) p *= U > 0 ? Math.max(0, 1 - B / U) : 0;
    none *= p;
  }
  return 1 - none;
}

const tie = (a, b) => ORDER.get(a.card) - ORDER.get(b.card) || SUITS.indexOf(a.o.suit) - SUITS.indexOf(b.o.suit) || String(a.o.mode).localeCompare(String(b.o.mode));
const pick = (arr, cmp) => arr.slice().sort((a, b) => cmp(a, b) || tie(a, b))[0];
const keepBomb = (c) => (c.eff && c.eff.k === 'bom' ? 50 : c.pw);

export function schwerAction(s, seat) {
  const L = legal(s);
  if (L.phase === 'bid' && !s.blind) return { t: 'bid', seat, n: simulatedBid(s, seat, L, BID_WORLDS) };
  if (L.phase !== 'play' || L.plays.length < 2 || L.seat !== seat) return mittelAction(s, seat);
  const K = knowledge(s, seat);
  const need = s.bids[seat] - s.tricks[seat];
  const bombIn = s.trick.plays.some((p) => p.eff && p.eff.k === 'bom');
  const cands = [];
  for (const card of L.plays) {
    for (const o of optionsFor(L.needs[card])) {
      const eff = previewEff(s, card, o);
      // Eigene Elster: holt den Stich sicher, wenn er fehlt (nicht bei Bombe); sonst lässt sie ihn liegen.
      const els = !!(eff && eff.fx === 'els');
      const ch = els ? (need > 0 && !bombIn ? 1 : 0) : winChance(s, seat, K, eff);
      cands.push({ card, o, eff, pw: els && need > 0 ? 450 : effPower(s, eff), ch });
    }
  }
  let c;
  if (need > 0) {
    const sure = cands.filter((x) => x.ch >= 1);
    if (sure.length) c = pick(sure, (a, b) => a.pw - b.pw);
    else if (cands.some((x) => x.ch > 0)) c = pick(cands, (a, b) => b.ch - a.ch || a.pw - b.pw);
    else c = pick(cands, (a, b) => keepBomb(a) - keepBomb(b));
  } else {
    const lost = cands.filter((x) => x.ch <= 0);
    const soft = lost.filter((x) => !(x.eff && x.eff.k === 'bom'));
    if (lost.length) c = pick(soft.length ? soft : lost, (a, b) => b.pw - a.pw);
    else c = pick(cands, (a, b) => a.ch - b.ch || b.pw - a.pw);
  }
  return { t: 'play', seat, card: c.card, ...c.o };
}
