// Schnelle Simulation einer Wizard-Runde mit offenen Karten (für Schwer/Experte).
// Vereinfachungen gegenüber der Engine: Jongleur-Weitergeben und Hexe-Tausch entfallen,
// die Wolke wird am Ende bestmöglich angerechnet, Vampir auf Werwolf zählt als Narr.
// Hauskarten wie in der Engine: Eisblock, Kobold, Schatztruhe, Elster, Dirigent (einfache Entscheidung), Schwur.
import { cardInfo, SUITS } from '../cards.js';
import { effOf, leadSuit } from '../engine.js';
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
  const id = src || '-';
  let m = EFF.get(id);
  if (!m) { m = {}; EFF.set(id, m); }
  const k = o.suit || o.mode || '';
  return m[k] || (m[k] = effOf(src, o));
}

// Stichgewinner wie engine.trickWinner, nur ohne Hilfs-Arrays (heiße Schleife der Simulation).
export function winnerOf(plays, trump, rule) {
  const n = plays.length;
  if (rule === 'einfarbig') {
    for (let i = 0; i < n; i++) if (plays[i].eff.k === 'wiz') return plays[i].seat;
    let b = -1; let bv = -1;
    for (let i = 0; i < n; i++) { const e = plays[i].eff; if (e.k === 'num' && e.val > bv) { bv = e.val; b = i; } }
    return plays[b >= 0 ? b : 0].seat;
  }
  // Eisblock: kein Trumpf in diesem Stich; Kobold: die niedrigste Karte gewinnt.
  let low = false;
  for (let i = 0; i < n; i++) { const fx = plays[i].eff.fx; if (fx === 'eis') trump = null; else if (fx === 'kob') low = true; }
  const better = (v, bv) => (low ? v < bv : v > bv);
  let first = -1; let dra = -1; let fee = -1; let wiz = -1; let narr = -1; let hex = -1; let tb = -1; let tv = -1;
  let lead = null; let leadDone = false;
  for (let i = 0; i < n; i++) {
    const e = plays[i].eff; const k = e.k;
    if (!leadDone) {
      if (k === 'wiz' || k === 'dra') leadDone = true;
      else if (k === 'num') { lead = e.suit; leadDone = true; }
    }
    if (k === 'bom') continue;
    if (first < 0) first = i;
    if (k === 'num') { if (trump && e.suit === trump && (tb < 0 || better(e.val, tv))) { tv = e.val; tb = i; } }
    else if (k === 'dra') { if (dra < 0) dra = i; }
    else if (k === 'fee') { if (fee < 0) fee = i; }
    else if (k === 'wiz') { if (wiz < 0) wiz = i; }
    else if (k === 'narr') { if (narr < 0) narr = i; }
    else if (k === 'hex') { if (hex < 0) hex = i; }
  }
  if (first < 0) return plays[0].seat;
  if (dra >= 0) return plays[fee >= 0 ? fee : dra].seat;
  if (wiz >= 0) return plays[wiz].seat;
  if (tb >= 0) return plays[tb].seat;
  if (lead) {
    let b = -1; let bv = -1;
    for (let i = 0; i < n; i++) { const e = plays[i].eff; if (e.k === 'num' && e.suit === lead && (b < 0 || better(e.val, bv))) { bv = e.val; b = i; } }
    if (b >= 0) return plays[b].seat;
  }
  if (narr >= 0) return plays[narr].seat;
  if (fee >= 0) return plays[fee].seat;
  if (hex >= 0) return plays[hex].seat;
  return plays[first].seat;
}

// Welche Angabe eine Karte braucht (wie engine.playNeed): 'suit', 'mode' oder null.
export function needOf(card, trumpCard) {
  let t = info(card).type;
  if (t === 'vam') {
    if (!trumpCard || trumpCard === 'WER') return null;
    t = info(trumpCard).type;
  }
  if (t === 'jon' || t === 'wol' || t === 'kob' || t === 'sch') return 'suit';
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
  plays.push({ seat, eff });
  const w = winnerOf(plays, trump, rule);
  plays.pop();
  return w === seat;
}

// Stärkste Antwort eines späteren Spielers (offenes Blatt) bei gegebener angespielter Farbe.
function strongest(w, hand, after, lead, dragon) {
  const L = legalCards(hand, after, w.rule);
  let best = null; let bp = -1;
  for (const c of L) {
    const o = optFor(c, true, w.trump, lead, w.trumpCard);
    const e = effFor(c, o, w.trumpCard);
    const pw = dragon && e.k === 'fee' ? 2000 : power(e, w.trump);
    if (pw > bp) { bp = pw; best = e; }
  }
  return best;
}

// Kann ein späterer Spieler (offenes Blatt) die Karte überbieten? Geprüft wird seine stärkste Antwort.
function beatenLater(w, hands, plays, seat, eff, laterSeats, cache) {
  plays.push({ seat, eff });
  const lead = leadSuit(plays);
  const dragon = plays.some((p) => p.eff.k === 'dra');
  let out = false;
  for (const q of laterSeats) {
    const key = q * 64 + (lead ? SUITS.indexOf(lead) + 1 : 0) * 2 + (dragon ? 1 : 0);
    let best = cache.get(key);
    if (best === undefined) { best = strongest(w, hands[q], plays, lead, dragon); cache.set(key, best); }
    if (best && winsWith(plays, q, best, w.trump, w.rule)) { out = true; break; }
  }
  plays.pop();
  return out;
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
  const cache = new Map();
  const cands = L.map((card) => {
    const o = optFor(card, want, w.trump, lead, w.trumpCard);
    const eff = effFor(card, o, w.trumpCard);
    // Elster: nimmt den Stich später, wenn sie will (nicht bei Bombe).
    const els = eff.fx === 'els';
    const win = !bombIn && eff.k !== 'bom' && (els || winsWith(plays, p, eff, w.trump, w.rule));
    return { card, o, eff, win, els, pw: power(eff, w.trump) };
  });
  const by = (arr, f) => arr.reduce((a, b) => (f(b) < f(a) ? b : a));
  if (want) {
    const wins = cands.filter((c) => c.win);
    if (wins.length) {
      const sure = later.length ? wins.filter((c) => c.els || !beatenLater(w, hands, plays, p, c.eff, later, cache)) : wins;
      if (sure.length) return by(sure, (c) => (c.els ? 450 : c.pw));
      return by(wins, (c) => -c.pw);
    }
    return by(cands, dumpKey);
  }
  const losers = cands.filter((c) => !c.win || c.els);
  if (losers.length) {
    const soft = losers.filter((c) => c.eff.k !== 'bom');
    return by(soft.length ? soft : losers, (c) => (c.els ? 0 : -c.pw));
  }
  if (later.length) {
    const beatable = cands.filter((c) => beatenLater(w, hands, plays, p, c.eff, later, cache));
    if (beatable.length) return by(beatable, (c) => c.pw);
  }
  return by(cands, (c) => -c.pw);
}

// Elster nimmt, wenn es die fehlenden Stiche näher an 0 bringt (wie Mittel).
const elsterTakes = (need, count) => Math.abs(need - count) < Math.abs(need);

// Spielt die Runde mit offenen Karten zu Ende.
// w = { n, trump, trumpCard, rule, hands, bids, tricks, wolke, oath?, leader, plays, first?: {card, o}, trace?: [] }
// w.hook(p, stand): darf den Zug eines Platzes selbst bestimmen ({card, eff}); null = übliche Spielweise.
// Ergebnis: { tricks, wolke, oath } (oath: wer in dieser Runde den Schwur gespielt hat).
export function simulate(w) {
  const n = w.n;
  const hands = w.hands.map((h) => h.slice());
  const tricks = w.tricks.slice();
  const wolke = w.wolke.slice();
  const oath = w.oath ? w.oath.slice() : Array(n).fill(false);
  let plays = w.plays.slice();
  let leader = w.leader;
  let first = w.first || null;
  const sw = { ...w, tricks };
  for (const x of plays) if (x.eff && x.eff.fx === 'swr') oath[x.seat] = true;
  for (let guard = 0; guard < 400; guard++) {
    if (plays.length === n) {
      const win = winnerOf(plays, w.trump, w.rule);
      const last = hands.every((h) => h.length === 0);
      let els = -1; let dir = -1; let count = 1; let wol = 0; let bomb = false;
      for (const x of plays) {
        const fx = x.eff.fx;
        if (x.eff.k === 'bom') bomb = true;
        else if (fx === 'sch') count++;
        else if (fx === 'wol') wol++;
        else if (fx === 'els' && els < 0) els = x.seat;
        else if (fx === 'dir' && dir < 0) dir = x.seat;
      }
      if (!bomb) {
        let owner = win;
        if (els >= 0 && els !== win) {
          const take = elsterTakes(w.bids[els] - tricks[els], count);
          if (w.trace) w.trace.push({ seat: els, elster: take });
          if (take) owner = els;
        }
        tricks[owner] += count;
        wolke[owner] += wol;
      }
      leader = win;
      if (dir >= 0 && !last) {
        leader = w.bids[dir] - tricks[dir] > 0 ? dir : win;
        if (w.trace) w.trace.push({ seat: dir, dirigent: leader });
      }
      plays = [];
      if (last) break;
      continue;
    }
    const p = (leader + plays.length) % n;
    if (!hands[p].length) break;
    let c;
    if (first) { c = { card: first.card, eff: effFor(first.card, first.o || {}, w.trumpCard) }; first = null; }
    else c = (w.hook && w.hook(p, { hands, plays, tricks, wolke, oath, leader })) || choose(sw, hands, plays, p);
    const h = hands[p];
    h.splice(h.indexOf(c.card), 1);
    plays.push({ seat: p, card: c.card, eff: c.eff });
    if (c.eff.fx === 'swr') oath[p] = true;
    if (w.trace) w.trace.push({ seat: p, card: c.card, eff: c.eff });
  }
  return { tricks, wolke, oath };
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
  const shared = K.shared;
  const common = K.pools[K.me === 0 ? 1 : 0];
  for (let attempt = 0; attempt < 21; attempt++) {
    const strict = attempt < 20;
    const hands = base.map((h) => h.slice());
    let ok = true;
    if (shared) {
      const deck = shuffled(common, rng);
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
