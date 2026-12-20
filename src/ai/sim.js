// Schnelle Simulation einer Wizard-Runde mit offenen Karten (für Schwer/Experte).
// Vereinfachungen gegenüber der Engine: Jongleur-Weitergeben und Hexe-Tausch entfallen,
// die Wolke wird am Ende bestmöglich angerechnet, Vampir auf Werwolf zählt als Narr.
import { cardInfo, SUITS } from '../cards.js';
import { effOf, trickWinner, leadSuit } from '../engine.js';
import { randInt } from '../rng.js';

const INFO = new Map();
export const info = (c) => {
  let i = INFO.get(c);
  if (!i) { i = cardInfo(c); INFO.set(c, i); }
  return i;
};

const EFF = new Map();
// Wirkung einer Karte mit Angabe (Farbe/Modus); Vampir kopiert die Trumpfkarte.
export function effFor(card, o, trumpCard) {
  let src = card;
  if (info(card).type === 'vam') src = trumpCard === 'WER' ? null : trumpCard;
  const key = (src || '-') + '|' + (o.suit || o.mode || '');
  let e = EFF.get(key);
  if (!e) { e = effOf(src, o); EFF.set(key, e); }
  return e;
}

// Welche Angabe eine Karte braucht (wie engine.playNeed): 'suit', 'mode' oder null.
export function needOf(card, trumpCard) {
  let t = info(card).type;
  if (t === 'vam') {
    if (!trumpCard || trumpCard === 'WER') return null;
    t = info(trumpCard).type;
  }
  if (t === 'jon' || t === 'wol') return 'suit';
  if (t === 'ges') return 'mode';
  return null;
}

// Stärke für Sortierungen (wie Mittel): Drache > Zauberer > Trumpf > Farbe > Fee > Narr > Hexe > Bombe.
export function power(eff, trump) {
  switch (eff.k) {
    case 'dra': return 1000;
    case 'wiz': return 900;
    case 'num': return (trump && eff.suit === trump ? 500 : 100) + eff.val;
    case 'fee': return 6;
    case 'narr': return 5;
    case 'hex': return 4;
    case 'bom': return 3;
    default: return 0;
  }
}

// Erlaubte Karten einer Hand zum laufenden Stich.
export function legalCards(hand, plays, rule) {
  if (rule === 'einfarbig') return hand;
  const lead = leadSuit(plays);
  if (!lead) return hand;
  let has = false;
  for (const c of hand) { const i = info(c); if (i.type === 'num' && i.suit === lead) { has = true; break; } }
  if (!has) return hand;
  return hand.filter((c) => { const i = info(c); return i.type !== 'num' || i.suit === lead; });
}

// Angabe, mit der eine Karte gewinnen (want) bzw. verlieren soll.
function optFor(card, want, trump, lead, trumpCard) {
  const need = needOf(card, trumpCard);
  if (need === 'mode') return { mode: want ? 'wiz' : 'narr' };
  if (need !== 'suit') return {};
  if (want) return { suit: trump || lead || 'b' };
  for (const x of SUITS) if (x !== trump && x !== lead) return { suit: x };
  return { suit: 'b' };
}

function winsWith(plays, seat, eff, trump, rule) {
  return trickWinner([...plays, { seat, eff }], trump, rule) === seat;
}

// Kann ein späterer Spieler (offenes Blatt) die Karte überbieten? Geprüft wird seine stärkste Antwort.
function beatenLater(w, hands, plays, seat, eff, laterSeats) {
  const after = [...plays, { seat, eff }];
  const dragon = after.some((p) => p.eff.k === 'dra');
  for (const q of laterSeats) {
    const L = legalCards(hands[q], after, w.rule);
    const lead = leadSuit(after);
    let best = null; let bp = -1;
    for (const c of L) {
      const e = effFor(c, optFor(c, true, w.trump, lead, w.trumpCard), w.trumpCard);
      const pw = dragon && e.k === 'fee' ? 2000 : power(e, w.trump);
      if (pw > bp) { bp = pw; best = e; }
    }
    if (best && winsWith(after, q, best, w.trump, w.rule)) return true;
  }
  return false;
}

const dumpKey = (c) => (c.eff.k === 'bom' ? 50 : c.pw);

// Spielweise mit offenem Blatt für Platz p.
export function choose(w, hands, plays, p) {
  const n = w.n;
  const need = w.bids[p] - w.tricks[p];
  const want = need > 0;
  const lead = leadSuit(plays);
  const bombIn = plays.some((x) => x.eff.k === 'bom');
  const L = legalCards(hands[p], plays, w.rule);
  const later = [];
  for (let k = plays.length + 1; k < n; k++) later.push((p + k - plays.length) % n);
  const cands = L.map((card) => {
    const o = optFor(card, want, w.trump, lead, w.trumpCard);
    const eff = effFor(card, o, w.trumpCard);
    const win = !bombIn && eff.k !== 'bom' && winsWith(plays, p, eff, w.trump, w.rule);
    return { card, o, eff, win, pw: power(eff, w.trump) };
  });
  const by = (arr, f) => arr.reduce((a, b) => (f(b) < f(a) ? b : a));
  if (want) {
    const wins = cands.filter((c) => c.win);
    if (wins.length) {
      const sure = later.length ? wins.filter((c) => !beatenLater(w, hands, plays, p, c.eff, later)) : wins;
      if (sure.length) return by(sure, (c) => c.pw);
      return by(wins, (c) => -c.pw);
    }
    return by(cands, dumpKey);
  }
  const losers = cands.filter((c) => !c.win);
  if (losers.length) {
    const soft = losers.filter((c) => c.eff.k !== 'bom');
    return by(soft.length ? soft : losers, (c) => -c.pw);
  }
  if (later.length) {
    const beatable = cands.filter((c) => beatenLater(w, hands, plays, p, c.eff, later));
    if (beatable.length) return by(beatable, (c) => c.pw);
  }
  return by(cands, (c) => -c.pw);
}

// Spielt die Runde mit offenen Karten zu Ende.
// w = { n, trump, trumpCard, rule, hands, bids, tricks, wolke, leader, plays, first?: {card, o}, trace?: [] }
export function simulate(w) {
  const n = w.n;
  const hands = w.hands.map((h) => h.slice());
  const tricks = w.tricks.slice();
  const wolke = w.wolke.slice();
  let plays = w.plays.slice();
  let leader = w.leader;
  let first = w.first || null;
  const sw = { ...w, tricks };
  for (let guard = 0; guard < 400; guard++) {
    if (plays.length === n) {
      const win = trickWinner(plays, w.trump, w.rule);
      if (!plays.some((x) => x.eff.k === 'bom')) {
        tricks[win]++;
        for (const x of plays) if (x.eff.fx === 'wol') wolke[win]++;
      }
      leader = win;
      plays = [];
      if (hands.every((h) => h.length === 0)) break;
      continue;
    }
    const p = (leader + plays.length) % n;
    if (!hands[p].length) break;
    let c;
    if (first) { c = { card: first.card, eff: effFor(first.card, first.o || {}, w.trumpCard) }; first = null; }
    else c = choose(sw, hands, plays, p);
    const h = hands[p];
    h.splice(h.indexOf(c.card), 1);
    plays.push({ seat: p, card: c.card, eff: c.eff });
    if (w.trace) w.trace.push({ seat: p, card: c.card, eff: c.eff });
  }
  return { tricks, wolke };
}

// Rundenwert mit bestmöglicher Wolke-Anpassung (jede Wolke genau ±1, Ansage nie unter 0).
export function roundScore(bid, tricks, wolke = 0) {
  let best = null;
  for (let v = Math.max(0, bid - wolke); v <= bid + wolke; v++) {
    if ((v - bid - wolke) % 2 !== 0) continue;
    if (best === null || Math.abs(v - tricks) < Math.abs(best - tricks)) best = v;
  }
  return best === tricks ? 20 + 10 * tricks : -10 * Math.abs(best - tricks);
}

// Verteilt die unbekannten Karten passend zum Wissen. Liefert die Hände aller Plätze.
export function sampleHands(K, rng) {
  const n = K.n;
  const base = Array.from({ length: n }, () => []);
  base[K.me] = K.own.slice();
  for (const [c, seat] of K.known) base[seat].push(c);
  const need = K.sizes.map((sz, p) => (p === K.me ? 0 : sz - base[p].length));
  const order = [];
  for (let p = 0; p < n; p++) if (p !== K.me && need[p] > 0) order.push(p);
  order.sort((a, b) => K.voids[b].size - K.voids[a].size || a - b);
  const shared = K.pools.every((pl, p) => p === K.me || pl === K.unseen);
  for (let attempt = 0; attempt < 21; attempt++) {
    const strict = attempt < 20;
    const hands = base.map((h) => h.slice());
    let ok = true;
    if (shared) {
      const deck = shuffled(K.unseen, rng);
      const used = new Uint8Array(deck.length);
      for (const p of order) {
        let got = 0;
        for (let i = 0; i < deck.length && got < need[p]; i++) {
          if (used[i]) continue;
          const c = deck[i];
          if (strict && K.voids[p].size) { const ci = info(c); if (ci.type === 'num' && K.voids[p].has(ci.suit)) continue; }
          used[i] = 1; hands[p].push(c); got++;
        }
        if (got < need[p]) { ok = false; break; }
      }
    } else {
      for (const p of order) {
        const pool = shuffled(K.pools[p], rng);
        if (pool.length < need[p]) { ok = false; break; }
        hands[p].push(...pool.slice(0, need[p]));
      }
    }
    if (ok) return hands;
  }
  return null;
}

function shuffled(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
