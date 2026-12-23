// Schnelle Simulation einer Wizard-Extreme-Runde mit offenen Karten und Chips (für Schwer/Experte).
import { xTrickWinner, returnOptions, roundPoints } from '../extreme.js';
import { randInt } from '../rng.js';

const suitOf = (c) => c[0];
const valOf = (c) => Number(c.slice(1));
const lowest = (cards) => cards.reduce((a, b) => (valOf(b) < valOf(a) || (valOf(b) === valOf(a) && b < a) ? b : a));
const highest = (cards) => cards.reduce((a, b) => (valOf(b) > valOf(a) || (valOf(b) === valOf(a) && b < a) ? b : a));

export function legalCards(hand, plays) {
  if (!plays.length) return hand;
  const led = suitOf(plays[0].card);
  const same = hand.filter((c) => suitOf(c) === led);
  return same.length ? same : hand;
}

// Kann einer der späteren Spieler (offenes Blatt) den Stich nach `card` noch holen?
function beatenLater(hands, plays, seat, card, later) {
  const after = [...plays, { seat, card }];
  for (const q of later) {
    for (const x of legalCards(hands[q], after)) {
      after.push({ seat: q, card: x });
      const w = xTrickWinner(after);
      after.pop();
      if (w === q) return true;
    }
  }
  return false;
}

// Spielweise mit offenem Blatt: Stiche nur holen, wenn ein passender Chip zurückgegeben werden kann.
export function xChoose(w, hands, chips, plays, p) {
  const n = w.n;
  const L = legalCards(hands[p], plays);
  if (L.length === 1) return L[0];
  const later = [];
  for (let k = plays.length + 1; k < n; k++) later.push((p + k - plays.length) % n);
  const mag = w.magician === p;
  const my = chips[p];
  if (!plays.length) {
    const others = [];
    for (let k = 1; k < n; k++) others.push((p + k) % n);
    if (!mag) {
      const cash = L.filter((c) => returnOptions(my, suitOf(c), c).length && !beatenLater(hands, [], p, c, others));
      if (cash.length) return highest(cash);
    }
    const free = L.filter((c) => suitOf(c) !== 'r' && (mag || !my[suitOf(c)]));
    if (free.length) return lowest(free);
    const nonRed = L.filter((c) => suitOf(c) !== 'r');
    return lowest(nonRed.length ? nonRed : L);
  }
  const led = suitOf(plays[0].card);
  const wins = (c) => { plays.push({ seat: p, card: c }); const x = xTrickWinner(plays) === p; plays.pop(); return x; };
  const winners = L.filter(wins);
  const losers = L.filter((c) => !winners.includes(c));
  if (!mag) {
    const wanted = winners.filter((c) => returnOptions(my, led, c).length);
    if (wanted.length) {
      const sure = later.length ? wanted.filter((c) => !beatenLater(hands, plays, p, c, later)) : wanted;
      return lowest(sure.length ? sure : wanted);
    }
  }
  if (losers.length) {
    const nonRed = losers.filter((c) => suitOf(c) !== 'r');
    return highest(nonRed.length ? nonRed : losers);
  }
  if (later.length) {
    const beatable = winners.filter((c) => beatenLater(hands, plays, p, c, later));
    if (beatable.length) return lowest(beatable);
  }
  return lowest(L);
}

// Spielt die Runde zu Ende. w = { n, hands, chips, won, black, magician, leader, plays, first?, trace?, hook? }
// hook(p, stand): darf die Karte eines Platzes selbst bestimmen; null = übliche Spielweise.
export function xSimulate(w) {
  const n = w.n;
  const hands = w.hands.map((h) => h.slice());
  const chips = w.chips.map((c) => ({ ...c }));
  const won = w.won ? w.won.slice() : Array(n).fill(0);
  let black = w.black;
  let plays = w.plays.slice();
  let leader = w.leader;
  let first = w.first || null;
  for (let guard = 0; guard < 400; guard++) {
    if (plays.length === n) {
      const win = xTrickWinner(plays);
      const winCard = plays.find((x) => x.seat === win).card;
      won[win]++;
      if (w.magician !== win) {
        const opts = returnOptions(chips[win], suitOf(plays[0].card), winCard);
        if (opts.length) chips[win][opts[0]]--;
        else if (black > 0) { black--; chips[win].k++; }
      }
      leader = win;
      plays = [];
      if (hands.every((h) => !h.length)) break;
      continue;
    }
    const p = (leader + plays.length) % n;
    if (!hands[p].length) break;
    const card = first || (w.hook && w.hook(p, { hands, chips, won, black, plays, leader })) || xChoose(w, hands, chips, plays, p);
    first = null;
    hands[p].splice(hands[p].indexOf(card), 1);
    plays.push({ seat: p, card });
    if (w.trace) w.trace.push({ seat: p, card });
  }
  return { chips, won };
}

export const xPenalty = (chips, magician, base, seat) => roundPoints(chips, magician, base)[seat];

// Verteilt die ungesehenen Karten auf die anderen (Größen und Fehlfarben eingehalten). Da in Extreme alle Karten
// verteilt sind, gibt es keinen Spielraum: Karten mit wenigen möglichen Empfängern kommen zuerst, jede geht zufällig
// (gewichtet nach freien Plätzen) an einen möglichen Empfänger.
export function xSample(K, rng) {
  const others = [];
  for (let p = 0; p < K.n; p++) if (p !== K.me) others.push(p);
  for (let attempt = 0; attempt < 21; attempt++) {
    const strict = attempt < 20;
    const deck = K.unseen.slice();
    for (let i = deck.length - 1; i > 0; i--) { const j = randInt(rng, i + 1); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    const elig = new Map();
    for (const c of deck) if (!elig.has(suitOf(c))) elig.set(suitOf(c), others.filter((p) => !strict || !K.voids[p].has(suitOf(c))));
    deck.sort((a, b) => elig.get(suitOf(a)).length - elig.get(suitOf(b)).length);
    const cap = K.sizes.slice();
    const hands = Array.from({ length: K.n }, () => []);
    hands[K.me] = K.own.slice();
    let ok = true;
    for (const c of deck) {
      const cand = elig.get(suitOf(c)).filter((p) => cap[p] > 0);
      if (!cand.length) { ok = false; break; }
      let r = randInt(rng, cand.reduce((a, p) => a + cap[p], 0));
      let q = cand[0];
      for (const p of cand) { if (r < cap[p]) { q = p; break; } r -= cap[p]; }
      hands[q].push(c);
      cap[q]--;
    }
    if (ok) return hands;
  }
  return null;
}
