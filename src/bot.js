// Computer-Spieler. Deterministisch: nur Ganzzahl-Arithmetik und feste Reihenfolgen,
// damit jedes Gerät für einen Bot denselben Zug berechnet.
import { ALL_CARDS, SUITS, cardInfo, deckFor } from './cards.js';
import { legal, trickWinner, effOf, previewEff } from './engine.js';

const ORDER = Object.fromEntries(ALL_CARDS.map((c, i) => [c, i]));
const FACTOR = { 3: 112, 4: 100, 5: 90, 6: 82 };
// Gewinnchance (×100) je Kartenwert 1..13
const TRUMP_VAL = [0, 16, 17, 18, 20, 22, 25, 29, 35, 43, 53, 64, 75, 88];
const OFF_VAL = [0, 0, 0, 0, 0, 0, 1, 2, 4, 8, 15, 25, 38, 56];
const NOTRUMP_VAL = [0, 0, 0, 0, 1, 2, 3, 5, 9, 15, 24, 36, 50, 68];

function interp(table, v4) {
  const lo = Math.min(13, Math.floor(v4 / 4));
  const hi = Math.min(13, lo + 1);
  const f = v4 - lo * 4;
  return Math.floor((table[lo] * (4 - f) + table[hi] * f) / 4);
}

function bidValue(s, card, trump, longRound) {
  const i = cardInfo(card);
  switch (i.type) {
    case 'dra': return 92;
    case 'wiz': return 86;
    case 'ges': return 82;
    case 'fee': return 6;
    case 'jon': return trump ? interp(TRUMP_VAL, 30) : interp(NOTRUMP_VAL, 30);
    case 'wol': return trump ? interp(TRUMP_VAL, 39) : interp(NOTRUMP_VAL, 39);
    case 'vam': {
      const tc = s.trumpCard;
      if (!tc || tc === 'WER' || tc === 'VAM') return 35;
      return bidValue(s, tc, trump, longRound);
    }
    // Hauskarten: Schatztruhe 11⅞ zählt doppelt; die Elster kann einen fremden Stich nehmen; der Kobold dreht den Stich.
    case 'sch': return trump ? 120 : 96;
    case 'els': return 50;
    case 'kob': return 20;
    case 'num': {
      if (trump && i.suit === trump) return interp(TRUMP_VAL, i.value * 4);
      const v = trump ? interp(OFF_VAL, i.value * 4) : interp(NOTRUMP_VAL, i.value * 4);
      return longRound ? Math.floor((v * 3) / 4) : v;
    }
    default: return 0;
  }
}

// Einfarbig: Gewinnchance (×100) eines Zahlwerts 1..13 ohne Farben und Trumpf.
const EF_VAL = [0, 0, 0, 1, 2, 3, 5, 8, 12, 18, 28, 42, 58, 76];

// Erwartete Stiche (×100) für die Karten in der Hand.
export function handEstimate(s, seat, hand = s.hands[seat]) {
  const n = s.players.length;
  if (s.opts.variant === 'einfarbig') {
    let sum = 0;
    for (const c of hand) {
      const i = cardInfo(c);
      sum += i.type === 'wiz' ? 95 : i.type === 'num' ? EF_VAL[i.value] : 0;
    }
    return Math.floor((sum * FACTOR[n]) / 100);
  }
  const trump = s.trumpSuit;
  const longRound = hand.length >= 10;
  let sum = 0;
  for (const c of hand) sum += bidValue(s, c, trump, longRound);
  if (trump) {
    // Kurze Nebenfarben machen kleine Trümpfe stärker (Abstechen).
    const trumps = hand.filter((c) => { const i = cardInfo(c); return i.type === 'num' && i.suit === trump; }).length;
    const voids = SUITS.filter((x) => x !== trump && !hand.some((c) => { const i = cardInfo(c); return i.type === 'num' && i.suit === x; })).length;
    if (hand.length > 2) sum += Math.min(trumps, voids) * 12;
  }
  return Math.floor((sum * FACTOR[n]) / 100);
}

// Hellsehen (Runde 1): eigene Karte unbekannt – Anteil der möglichen Karten, die gegen die sichtbaren gewinnen.
function blindBid(s, seat, rule) {
  const n = s.players.length;
  const visible = new Set([...s.hands.filter((_, i) => i !== seat).flat(), ...(s.trumpCard ? [s.trumpCard] : [])]);
  const unknown = deckFor(s.opts.edition, s.opts.house).filter((c) => !visible.has(c));
  const leader = (s.dealer + 1) % n;
  const blindEff = (card) => { const t = cardInfo(card).type; return effOf(card, t === 'kob' || t === 'sch' ? { suit: s.trumpSuit || 'b' } : {}); };
  let wins = 0;
  for (const c of unknown) {
    const plays = [];
    for (let k = 0; k < n; k++) {
      const p = (leader + k) % n;
      const card = p === seat ? c : s.hands[p][0];
      plays.push({ seat: p, card, eff: blindEff(card) });
    }
    if (trickWinner(plays, s.trumpSuit) === seat) wins++;
  }
  let bid = wins * 2 >= unknown.length ? 1 : 0;
  if (bid === rule.forbidden) bid = 1 - bid;
  return Math.min(rule.max, bid);
}

export function chooseBid(s, seat, rule) {
  if (s.blind) return blindBid(s, seat, rule);
  const est = handEstimate(s, seat);
  let bid = Math.min(rule.max, Math.max(0, Math.floor((est + 50) / 100)));
  if (bid === rule.forbidden) {
    const alts = [bid - 1, bid + 1].filter((x) => x >= 0 && x <= rule.max);
    alts.sort((a, b) => Math.abs(a * 100 - est) - Math.abs(b * 100 - est) || a - b);
    bid = alts[0];
  }
  return bid;
}

function suitScore(s, seat) {
  const score = { b: 0, r: 0, g: 0, y: 0 };
  for (const c of s.hands[seat]) {
    const i = cardInfo(c);
    if (i.type === 'num') score[i.suit] += 10 + i.value;
  }
  let best = SUITS[0];
  for (const x of SUITS) if (score[x] > score[best]) best = x;
  return { suit: best, score: score[best] };
}

export function effPower(s, eff) {
  if (!eff) return 300;
  switch (eff.k) {
    case 'dra': return 1000;
    case 'wiz': return 900;
    case 'num': return (s.trumpSuit && eff.suit === s.trumpSuit ? 500 : 100) + eff.val;
    case 'fee': return 6;
    case 'narr': return 5;
    case 'hex': return 4;
    case 'bom': return 3;
    default: return 0;
  }
}

export function cardPower(s, card) {
  const t = cardInfo(card).type;
  if (t === 'jon' || t === 'wol' || t === 'kob' || t === 'sch') return effPower(s, effOf(card, { suit: s.trumpSuit || 'b' }));
  if (t === 'ges') return 890;
  if (t === 'wer') return 0;
  return effPower(s, previewEff(s, card, {}));
}

export function seenCards(s, seat) {
  return new Set([
    ...s.taken.flat(), ...s.voidPile, ...s.aside, ...(s.trumpCard ? [s.trumpCard] : []),
    ...s.trick.plays.map((p) => p.card), ...(s.done ? s.done.cards : []), ...s.hands[seat],
  ]);
}

export function optionsFor(need) {
  if (need === 'suit') return SUITS.map((suit) => ({ suit }));
  if (need === 'mode') return [{ mode: 'wiz' }, { mode: 'narr' }];
  return [{}];
}

function pick(cands, cmp) {
  return cands.slice().sort((a, b) => cmp(a, b) || ORDER[a.card] - ORDER[b.card] || SUITS.indexOf(a.o.suit) - SUITS.indexOf(b.o.suit))[0];
}

// Elster: kann einen fremden Stich nehmen oder liegen lassen (nicht bei Bombe).
const isElster = (c) => !!(c.eff && c.eff.fx === 'els');
const ELSTER_PW = 450;

export function decide(s, seat, plays, cands) {
  const n = s.players.length;
  const need = s.bids[seat] - s.tricks[seat];
  const after = n - plays.length - 1;
  const feeRisky = after > 0 && !seenCards(s, seat).has('DRA');
  const bombIn = plays.some((p) => p.eff && p.eff.k === 'bom');
  const keepBomb = (c) => (c.eff && c.eff.k === 'bom' ? 50 : c.pw);
  const lead0 = (c) => keepBomb(c) + (c.eff && c.eff.k === 'fee' && feeRisky ? 400 : 0) + (isElster(c) ? 400 : 0);
  if (plays.length === 0) {
    if (need > 0) return pick(cands, (a, b) => b.pw - a.pw);
    return pick(cands, (a, b) => lead0(a) - lead0(b));
  }
  if (need > 0) {
    const wpw = (c) => (isElster(c) ? ELSTER_PW : c.pw);
    const winners = cands.filter((c) => c.win || (isElster(c) && !bombIn));
    if (winners.length) return after === 0 ? pick(winners, (a, b) => wpw(a) - wpw(b)) : pick(winners, (a, b) => wpw(b) - wpw(a));
    return pick(cands, (a, b) => keepBomb(a) - keepBomb(b));
  }
  let losers = cands.filter((c) => !c.win || isElster(c));
  const safe = losers.filter((c) => !(c.eff && c.eff.k === 'fee' && feeRisky));
  if (safe.length) losers = safe;
  if (losers.length) {
    const nonBomb = losers.filter((c) => !(c.eff && c.eff.k === 'bom'));
    return pick(nonBomb.length ? nonBomb : losers, (a, b) => b.pw - a.pw);
  }
  return pick(cands, (a, b) => b.pw - a.pw);
}

export function candidates(s, seat, plays, list) {
  const bombIn = plays.some((p) => p.eff && p.eff.k === 'bom');
  const out = [];
  for (const { card, need, eff: effFn } of list) {
    for (const o of optionsFor(need)) {
      const eff = effFn(o);
      let win = false;
      if (eff && !bombIn && eff.k !== 'bom') win = trickWinner([...plays, { seat, card, eff }], s.trumpSuit, s.opts.variant === 'einfarbig' ? 'einfarbig' : undefined) === seat;
      out.push({ card, o, eff, pw: effPower(s, eff), win });
    }
  }
  return out;
}

function choosePlay(s, seat, L) {
  const plays = s.trick.plays;
  const list = L.plays.map((card) => ({ card, need: L.needs[card], eff: (o) => previewEff(s, card, o) }));
  const c = decide(s, seat, plays, candidates(s, seat, plays, list));
  return { t: 'play', seat, card: c.card, ...c.o };
}

function chooseVcopy(s, seat, L) {
  const plays = s.trick.plays.slice(0, -1);
  const entry = s.trick.plays[s.trick.plays.length - 1];
  const list = [{ card: 'VAM', need: L.need, eff: (o) => effOf(entry.copy, o) }];
  const c = decide(s, seat, plays, candidates(s, seat, plays, list));
  return { t: 'vcopy', seat, ...c.o };
}

function byPower(s, cards, dir) {
  return cards.slice().sort((a, b) => dir * (cardPower(s, a) - cardPower(s, b)) || ORDER[a] - ORDER[b]);
}

export function botAction(s, seat) {
  const L = legal(s);
  if (L.multi ? !L.multi.includes(seat) : L.seat !== seat) throw new Error('Bot ist nicht am Zug');
  const need = s.bids[seat] === null ? 0 : s.bids[seat] - s.tricks[seat];
  switch (L.phase) {
    case 'trump': {
      const b = suitScore(s, seat);
      return { t: 'trump', seat, suit: L.allowNone && b.score === 0 ? null : b.suit };
    }
    case 'bid': return { t: 'bid', seat, n: chooseBid(s, seat, L.bid) };
    case 'play': return choosePlay(s, seat, L);
    case 'vtrump': return { t: 'vtrump', seat, suit: suitScore(s, seat).suit };
    case 'vcopy': return chooseVcopy(s, seat, L);
    case 'pass': {
      const sorted = byPower(s, s.hands[seat], need > 0 ? 1 : -1);
      return { t: 'pass', seat, card: sorted[0] };
    }
    case 'hexe': {
      // Genau ein Tausch: schwächste (bzw. stärkste) Handkarte hinein, beste passende Stichkarte heraus.
      const give = byPower(s, L.give, need > 0 ? 1 : -1)[0];
      const take = byPower(s, L.take, need > 0 ? -1 : 1)[0];
      return { t: 'hexe', seat, give, take };
    }
    case 'elster': return { t: 'elster', seat, take: elsterTakes(need, L.count) };
    case 'dirigent': return { t: 'dirigent', seat, lead: need > 0 ? seat : L.winner };
    case 'wolke': {
      // Am Rundenende zählt nur das Ergebnis; mitten in der Runde kommen die erwarteten weiteren Stiche dazu.
      const more = s.pending && s.pending.wolkeQueue ? handEstimate(s, seat) : 0;
      const target = s.tricks[seat] * 100 + more;
      const opts = L.wolke.slice().sort((a, b) => Math.abs((s.bids[seat] + a) * 100 - target) - Math.abs((s.bids[seat] + b) * 100 - target) || b - a);
      return { t: 'wolke', seat, d: opts[0] };
    }
    default: throw new Error('Keine Bot-Aktion in Phase ' + L.phase);
  }
}

// Elster nimmt den Stich, wenn er die fehlenden Stiche näher an 0 bringt.
export function elsterTakes(need, count) { return Math.abs(need - count) < Math.abs(need); }

// Stufe „Mittel“: der bisherige Computer.
export const mittelAction = botAction;
