// Regel-Engine nach Wizard (Klassik, 20/25/30 Jahre) mit den offiziellen Varianten.
// Rein und deterministisch: Zustand = Ergebnis von createGame + applyAction(…) in Reihenfolge.
import { SUITS, cardInfo, deckFor, BASE_DECK } from './cards.js';
import { dealRng, shuffle, splitSeed } from './rng.js';
import { normalizeCfg, numRoundsFor } from './config.js';
import { playerEntry } from './levels.js';

export const ENGINE_VERSION = 'zst-3.0.0';

export class RuleError extends Error {}

export function roundsFor(n) { return 60 / n; }

const clone = (x) => JSON.parse(JSON.stringify(x));
const remove = (arr, item) => { const i = arr.indexOf(item); if (i < 0) throw new RuleError('Karte fehlt: ' + item); arr.splice(i, 1); };

export function createGame({ seed, players, options = {} }) {
  const n = players.length;
  if (n < 3 || n > 6) throw new RuleError('Es braucht 3 bis 6 Spieler');
  const opts = normalizeCfg(options, n);
  const sd = splitSeed(seed);
  const s = {
    v: ENGINE_VERSION,
    ...sd,
    players: players.map(playerEntry),
    opts,
    numRounds: numRoundsFor(opts, n),
    handSize: 0,
    blind: false,
    round: 1,
    dealer: sd.seed % n,
    phase: 'deal',
    hands: [], deck: [], trumpCard: null, trumpSuit: null, aside: [],
    bids: [], tricks: [], taken: [], voidPile: [], wolkeCount: [], pen: [],
    trick: null, done: null, lastTrick: null, turn: null, pending: null,
    history: [], scores: Array(n).fill(0),
    actionCount: 0, events: [],
  };
  startRound(s);
  return s;
}

const MAXIMUS_TRUMPS = ['b', 'r', 'g', 'y', null];

function startRound(s) {
  const n = s.players.length;
  s.blind = s.opts.variant === 'hellsehen' && s.round === 1;
  const hands = Array.from({ length: n }, () => []);
  if (s.opts.variant === 'einfarbig') {
    // Jeder Platz hat einen eigenen Stapel: seine Farbe 1–13 + eigener Zauberer und Narr; er zieht Runde+3 Karten.
    const rest = [];
    for (let i = 0; i < 4; i++) {
      const own = [...Array.from({ length: 13 }, (_, k) => SUITS[i] + (k + 1)), 'Z' + (i + 1), 'N' + (i + 1)];
      if (i >= n) { rest.push(...own); continue; }
      const mixed = shuffle(own, dealRng(s, 0xef00 + i));
      hands[i] = mixed.slice(0, s.round + 3);
      rest.push(...mixed.slice(s.round + 3));
    }
    setup(s, hands, rest, { trump: null });
    return;
  }
  const deck = shuffle(s.opts.variant === 'maximus' ? BASE_DECK : deckFor(s.opts.edition, s.opts.house), dealRng(s, 0x5eed));
  const each = s.opts.variant === 'maximus' ? Math.floor(60 / n) : s.round;
  let pos = 0;
  for (let k = 0; k < each; k++) for (let i = 1; i <= n; i++) hands[(s.dealer + i) % n].push(deck[pos++]);
  setup(s, hands, deck.slice(pos), s.opts.variant === 'maximus' ? { trump: MAXIMUS_TRUMPS[s.round - 1] } : undefined);
}

// Für Tests und intern: Runde mit festen Händen; deck[0] wird die Trumpfkarte.
export function setupRound(s0, hands, deck, o) {
  const s = clone(s0);
  setup(s, hands, deck, o);
  return s;
}

function trumpRule(card) {
  const t = cardInfo(card).type;
  if (t === 'num') return cardInfo(card).suit;
  if (t === 'narr' || t === 'fee' || t === 'bom' || t === 'hex') return 'none';
  if (t === 'eis' || t === 'els' || t === 'swr' || t === 'dir') return 'none';
  return 'choose';
}

// o.trump gesetzt (auch null): feste Trumpffarbe ohne Trumpfkarte (Maximus, Einfarbig).
function setup(s, hands, deck, o) {
  const n = s.players.length;
  s.hands = hands.map((h) => h.slice());
  s.handSize = s.hands[0].length;
  s.deck = deck.slice();
  const fixedTrump = o && Object.prototype.hasOwnProperty.call(o, 'trump');
  s.trumpCard = !fixedTrump && s.deck.length ? s.deck.shift() : null;
  s.trumpSuit = null;
  s.aside = [];
  s.bids = Array(n).fill(null);
  s.tricks = Array(n).fill(0);
  s.taken = Array.from({ length: n }, () => []);
  s.voidPile = [];
  s.wolkeCount = Array(n).fill(0);
  s.pen = Array(n).fill(0);
  s.oath = Array(n).fill(false);
  s.trick = { leader: (s.dealer + 1) % n, plays: [] };
  s.done = null; s.lastTrick = null; s.pending = null; s.bidsAt = null;
  // Öffentliches Protokoll der Runde (für Computer-Spieler, die sich Karten merken).
  s.rlog = [];
  s.events.push({ e: 'deal', round: s.round, dealer: s.dealer, trumpCard: s.trumpCard });
  if (fixedTrump) { s.trumpSuit = o.trump; beginBidding(s); return; }
  const holder = s.hands.findIndex((h) => h.includes('WER'));
  if (holder >= 0) {
    const h = s.hands[holder];
    remove(h, 'WER');
    if (s.trumpCard) h.push(s.trumpCard);
    s.events.push({ e: 'werwolf', seat: holder, card: s.trumpCard });
    s.rlog.push({ t: 'wer', seat: holder, card: s.trumpCard });
    s.trumpCard = 'WER';
    s.phase = 'trump'; s.turn = holder; s.pending = { allowNone: true };
    return;
  }
  const r = s.trumpCard ? trumpRule(s.trumpCard) : 'none';
  if (r === 'choose') { s.phase = 'trump'; s.turn = s.dealer; s.pending = { allowNone: false }; return; }
  s.trumpSuit = r === 'none' ? null : r;
  beginBidding(s);
}

// Verdeckte/geheime Ansage: alle sagen gleichzeitig an (jeder Platz hat einen eigenen Slot).
const simultaneousBid = (s) => s.phase === 'bid' && (s.opts.bid === 'hidden' || s.opts.bid === 'secret');

// Plätze, die noch ansagen, in Ansage-Reihenfolge (vom aktuellen Platz bis zum Geber).
function bidOrder(s) {
  const n = s.players.length;
  const out = [];
  for (let k = s.turn, i = 0; i < n; i++, k = (k + 1) % n) { out.push(k); if (k === s.dealer) break; }
  return out;
}

function beginBidding(s) {
  s.phase = 'bid'; s.turn = (s.dealer + 1) % s.players.length; s.pending = null;
}

function beginPlay(s) {
  s.bidsAt = s.bids.slice();
  s.phase = 'play';
  s.turn = (s.dealer + 1) % s.players.length;
  s.trick = { leader: s.turn, plays: [] };
  s.pending = null;
}

// Farbe, die bedient werden muss (null = frei).
export function leadSuit(plays) {
  for (const p of plays) {
    const k = p.eff ? p.eff.k : null;
    if (k === 'wiz' || k === 'dra') return null;
    if (k === 'num') return p.eff.suit;
  }
  return null;
}

function legalPlays(s, seat) {
  const hand = s.hands[seat];
  if (hand.includes('?')) return []; // Sicht eines Mitspielers: fremde Karten sind unbekannt
  if (s.opts.variant === 'einfarbig') return hand.slice();
  const lead = leadSuit(s.trick.plays);
  if (!lead) return hand.slice();
  const isLead = (c) => { const i = cardInfo(c); return i.type === 'num' && i.suit === lead; };
  if (!hand.some(isLead)) return hand.slice();
  return hand.filter((c) => cardInfo(c).type !== 'num' || isLead(c));
}

function copyNeed(card) {
  if (!card) return null;
  const t = cardInfo(card).type;
  if (t === 'jon' || t === 'wol' || t === 'kob' || t === 'sch') return 'suit';
  if (t === 'ges') return 'mode';
  return null;
}

function playNeed(s, card) {
  const t = cardInfo(card).type;
  if (t === 'vam') return s.trumpCard === 'WER' ? null : copyNeed(s.trumpCard);
  return copyNeed(card);
}

export function effOf(card, p) {
  if (!card) return { k: 'narr' };
  const i = cardInfo(card);
  switch (i.type) {
    case 'num': return { k: 'num', suit: i.suit, val: i.value * 4 };
    case 'wiz': return { k: 'wiz' };
    case 'narr': return { k: 'narr' };
    case 'dra': return { k: 'dra' };
    case 'fee': return { k: 'fee' };
    case 'bom': return { k: 'bom' };
    case 'hex': return { k: 'hex', fx: 'hex' };
    case 'jon': return { k: 'num', suit: p.suit, val: 30, fx: 'jon' };
    case 'wol': return { k: 'num', suit: p.suit, val: 39, fx: 'wol' };
    case 'ges': return { k: p.mode };
    // Hauskarten: Kobold 6½ (verkehrter Stich), Schatztruhe 11⅞ (Stich zählt doppelt), der Rest zählt wie ein Narr.
    case 'kob': return { k: 'num', suit: p.suit, val: 26, fx: 'kob' };
    case 'sch': return { k: 'num', suit: p.suit, val: 47.5, fx: 'sch' };
    case 'eis': return { k: 'narr', fx: 'eis' };
    case 'els': return { k: 'narr', fx: 'els' };
    case 'swr': return { k: 'narr', fx: 'swr' };
    case 'dir': return { k: 'narr', fx: 'dir' };
    default: throw new RuleError('Diese Karte kann man nicht ausspielen');
  }
}

// Vorschau, wie eine Karte mit diesen Angaben zählen würde (Vampir auf Werwolf: unbekannt = null).
export function previewEff(s, card, p = {}) {
  if (cardInfo(card).type === 'vam') return s.trumpCard === 'WER' ? null : effOf(s.trumpCard, p);
  return effOf(card, p);
}

// Sitzplatz des Stichgewinners (Bomben zählen nicht mit; bei Bombe = wer sonst gewonnen hätte).
// Einfarbig: kein Trumpf, keine Farbe – erster Zauberer, sonst höchster Wert (zuerst gespielt), sonst erster Narr.
function trickWinnerEinfarbig(plays) {
  const wiz = plays.find((p) => p.eff.k === 'wiz');
  if (wiz) return wiz.seat;
  let best = null;
  for (const p of plays) if (p.eff.k === 'num' && (!best || p.eff.val > best.eff.val)) best = p;
  if (best) return best.seat;
  return plays[0].seat;
}

export function trickWinner(plays, trumpSuit, rule) {
  if (rule === 'einfarbig') return trickWinnerEinfarbig(plays);
  const c = plays.filter((p) => p.eff.k !== 'bom');
  if (!c.length) return plays[0].seat;
  const first = (k) => c.find((p) => p.eff.k === k);
  if (first('dra')) return (first('fee') || first('dra')).seat;
  if (first('wiz')) return first('wiz').seat;
  // Eisblock: kein Trumpf in diesem Stich. Kobold: die niedrigste Karte gewinnt.
  const trump = c.some((p) => p.eff.fx === 'eis') ? null : trumpSuit;
  const low = c.some((p) => p.eff.fx === 'kob');
  const best = (suit) => {
    let b = null;
    for (const p of c) if (p.eff.k === 'num' && p.eff.suit === suit && (!b || (low ? p.eff.val < b.eff.val : p.eff.val > b.eff.val))) b = p;
    return b;
  };
  if (trump) { const t = best(trump); if (t) return t.seat; }
  const lead = leadSuit(plays);
  if (lead) { const l = best(lead); if (l) return l.seat; }
  return (first('narr') || first('fee') || first('hex') || c[0]).seat;
}

export function legal(s) {
  switch (s.phase) {
    case 'trump': return { phase: 'trump', seat: s.turn, allowNone: s.pending.allowNone };
    case 'bid': {
      // Mit der Schatztruhe (zählt doppelt) ist ein Stich mehr möglich.
      const max = s.handSize + (s.opts.house && s.opts.house.includes('SCH') ? 1 : 0);
      let forbidden = null;
      if (s.opts.bid === 'pm1' && s.round >= s.opts.pm1From && s.turn === s.dealer) {
        // Die Summe der Ansagen darf nicht genau der Kartenzahl entsprechen (auch mit Schatztruhe).
        const f = s.handSize - s.bids.reduce((a, b) => a + (b ?? 0), 0);
        if (f >= 0 && f <= max) forbidden = f;
      }
      if (simultaneousBid(s)) return { phase: 'bid', seat: s.turn, multi: bidOrder(s), bid: { max, forbidden: null } };
      return { phase: 'bid', seat: s.turn, bid: { max, forbidden } };
    }
    case 'play': {
      const plays = legalPlays(s, s.turn);
      const needs = {};
      for (const c of plays) needs[c] = playNeed(s, c);
      return { phase: 'play', seat: s.turn, plays, needs };
    }
    case 'vtrump': return { phase: 'vtrump', seat: s.turn };
    case 'vcopy': return { phase: 'vcopy', seat: s.turn, need: s.pending.need };
    case 'elster': return { phase: 'elster', seat: s.pending.elster, from: s.done.next, count: s.done.count };
    case 'dirigent': return { phase: 'dirigent', seat: s.pending.dirigent, lead: s.players.map((_, i) => i), winner: s.done.next };
    case 'pass': {
      const p = s.pending;
      return { phase: 'pass', seat: p.order[p.idx], passSeats: p.order.slice(p.idx), multi: p.order.slice(p.idx) };
    }
    case 'hexe': {
      const h = s.pending.hexQueue[0];
      return { phase: 'hexe', seat: h.seat, give: s.hands[h.seat].slice(), take: s.done.cards.filter((c) => c !== h.card) };
    }
    case 'wolke': {
      const seat = s.pending.wolkeQueue ? s.pending.wolkeQueue[0] : s.pending.queue[0];
      return { phase: 'wolke', seat, wolke: s.bids[seat] > 0 ? [1, -1] : [1] };
    }
    default: return { phase: s.phase, seat: null };
  }
}

// Slot (Index im Aktionsprotokoll), an dem dieser Platz als Nächstes handelt; null = nicht dran.
export function slotFor(s, seat) {
  if (s.phase === 'pass') {
    const p = s.pending;
    const i = p.order.indexOf(seat, p.idx);
    return i < 0 ? null : s.actionCount + (i - p.idx);
  }
  if (simultaneousBid(s)) {
    const i = bidOrder(s).indexOf(seat);
    return i < 0 ? null : s.actionCount + i;
  }
  return legal(s).seat === seat ? s.actionCount : null;
}

export function applyAction(s0, a) {
  const L = legal(s0);
  if (!a || L.seat === null || a.seat !== L.seat) throw new RuleError('Nicht am Zug');
  if (a.late !== undefined && (!Number.isInteger(a.late) || a.late < 0 || a.late > 99)) throw new RuleError('Ungültige Zeitüberschreitung');
  const s = clone(s0);
  s.events = [];
  const n = s.players.length;
  if (a.late) {
    s.pen[a.seat] += a.late;
    s.events.push({ e: 'late', seat: a.seat, n: a.late });
  }
  switch (a.t) {
    case 'trump': {
      if (L.phase !== 'trump') throw new RuleError('Gerade keine Trumpfwahl');
      if (a.suit === null ? !L.allowNone : !SUITS.includes(a.suit)) throw new RuleError('Ungültige Trumpffarbe');
      s.trumpSuit = a.suit;
      s.events.push({ e: 'trump', seat: a.seat, suit: a.suit });
      beginBidding(s);
      break;
    }
    case 'bid': {
      if (L.phase !== 'bid') throw new RuleError('Gerade keine Ansage');
      if (!Number.isInteger(a.n) || a.n < 0 || a.n > L.bid.max || a.n === L.bid.forbidden) throw new RuleError('Ansage nicht erlaubt');
      s.bids[a.seat] = a.n;
      s.events.push({ e: 'bid', seat: a.seat, n: a.n });
      if (s.bids.every((b) => b !== null)) {
        if (simultaneousBid(s)) s.events.push({ e: 'bidsOpen', bids: s.bids.slice() });
        beginPlay(s);
      } else s.turn = (a.seat + 1) % n;
      break;
    }
    case 'play': {
      if (L.phase !== 'play' || !L.plays.includes(a.card)) throw new RuleError('Diese Karte darfst du nicht spielen');
      const need = L.needs[a.card];
      if (need === 'suit' && !SUITS.includes(a.suit)) throw new RuleError('Farbe fehlt');
      if (need === 'mode' && a.mode !== 'wiz' && a.mode !== 'narr') throw new RuleError('Zauberer oder Narr?');
      remove(s.hands[a.seat], a.card);
      const entry = { seat: a.seat, card: a.card, eff: null };
      s.trick.plays.push(entry);
      if (cardInfo(a.card).type === 'vam') {
        if (s.trumpCard === 'WER') {
          const x = s.deck.length ? s.deck.shift() : null;
          s.aside.push('WER');
          s.trumpCard = x;
          entry.copy = x;
          s.events.push({ e: 'play', seat: a.seat, card: a.card, eff: null });
          s.events.push({ e: 'vreveal', seat: a.seat, card: x });
          const r = x ? trumpRule(x) : 'none';
          if (r === 'choose') { s.phase = 'vtrump'; s.turn = a.seat; s.pending = null; break; }
          s.trumpSuit = r === 'none' ? null : r;
          if (copyNeed(x)) { s.phase = 'vcopy'; s.turn = a.seat; s.pending = { need: copyNeed(x) }; break; }
          entry.eff = effOf(x, {});
          s.events.push({ e: 'vcopy', seat: a.seat, card: x, eff: entry.eff });
          afterPlay(s);
          break;
        }
        entry.copy = s.trumpCard;
        entry.eff = effOf(s.trumpCard, a);
      } else {
        entry.eff = effOf(a.card, a);
      }
      s.events.push({ e: 'play', seat: a.seat, card: a.card, eff: entry.eff, copy: entry.copy || null });
      afterPlay(s);
      break;
    }
    case 'vtrump': {
      if (L.phase !== 'vtrump' || !SUITS.includes(a.suit)) throw new RuleError('Ungültige Trumpffarbe');
      s.trumpSuit = a.suit;
      s.events.push({ e: 'trump', seat: a.seat, suit: a.suit });
      const entry = s.trick.plays[s.trick.plays.length - 1];
      const need = copyNeed(entry.copy);
      if (need) { s.phase = 'vcopy'; s.pending = { need }; break; }
      entry.eff = effOf(entry.copy, {});
      s.events.push({ e: 'vcopy', seat: a.seat, card: entry.copy, eff: entry.eff });
      afterPlay(s);
      break;
    }
    case 'vcopy': {
      if (L.phase !== 'vcopy') throw new RuleError('Gerade keine Vampir-Wahl');
      if (L.need === 'suit' && !SUITS.includes(a.suit)) throw new RuleError('Farbe fehlt');
      if (L.need === 'mode' && a.mode !== 'wiz' && a.mode !== 'narr') throw new RuleError('Zauberer oder Narr?');
      const entry = s.trick.plays[s.trick.plays.length - 1];
      entry.eff = effOf(entry.copy, a);
      s.events.push({ e: 'vcopy', seat: a.seat, card: entry.copy, eff: entry.eff });
      afterPlay(s);
      break;
    }
    case 'pass': {
      if (L.phase !== 'pass' || !s.hands[a.seat].includes(a.card)) throw new RuleError('Diese Karte kannst du nicht weitergeben');
      const p = s.pending;
      p.passes[a.seat] = a.card;
      p.idx++;
      if (p.idx < p.order.length) { s.turn = p.order[p.idx]; break; }
      for (const x of p.order) remove(s.hands[x], p.passes[x]);
      for (const x of p.order) s.hands[(x + 1) % n].push(p.passes[x]);
      s.events.push({ e: 'pass' });
      s.rlog.push({ t: 'pass' });
      p.jonLeft--;
      continueAfterTrick(s);
      break;
    }
    case 'hexe': {
      if (L.phase !== 'hexe' || !L.give.includes(a.give)) throw new RuleError('Diese Karte kannst du nicht hineinlegen');
      // Genau ein Tausch: eine Handkarte hinein, eine andere Karte (nicht die Hexe) heraus.
      if (!L.take.includes(a.take)) throw new RuleError('Diese Karte kannst du nicht nehmen');
      remove(s.hands[a.seat], a.give);
      s.done.cards.push(a.give);
      remove(s.done.cards, a.take);
      s.hands[a.seat].push(a.take);
      s.events.push({ e: 'hexe', seat: a.seat, give: a.give, take: a.take });
      s.rlog.push({ t: 'hexe', seat: a.seat, give: a.give, take: a.take });
      s.pending.hexQueue.shift();
      continueAfterTrick(s);
      break;
    }
    case 'elster': {
      if (L.phase !== 'elster' || typeof a.take !== 'boolean') throw new RuleError('Gerade keine Elster-Wahl');
      s.events.push({ e: 'elster', seat: a.seat, take: a.take, from: L.from, count: L.count });
      s.pending.elster = null;
      award(s, a.take ? a.seat : L.from);
      continueAfterTrick(s);
      break;
    }
    case 'dirigent': {
      if (L.phase !== 'dirigent' || !L.lead.includes(a.lead)) throw new RuleError('Ungültiger Platz');
      s.events.push({ e: 'dirigent', seat: a.seat, lead: a.lead });
      s.pending.dirigent = null;
      s.done.next = a.lead;
      if (s.lastTrick) s.lastTrick.next = a.lead;
      continueAfterTrick(s);
      break;
    }
    case 'wolke': {
      if (L.phase !== 'wolke' || !L.wolke.includes(a.d)) throw new RuleError('Ungültige Änderung');
      s.bids[a.seat] += a.d;
      s.events.push({ e: 'wolke', seat: a.seat, d: a.d, bid: s.bids[a.seat] });
      if (s.pending.wolkeQueue) {
        // Wolke „sofort nach dem Stich“: danach geht es mit Jongleur/Hexe/nächstem Stich weiter.
        s.pending.wolkeQueue.shift();
        continueAfterTrick(s);
        break;
      }
      s.pending.queue.shift();
      if (s.pending.queue.length) s.turn = s.pending.queue[0]; else scoreRound(s);
      break;
    }
    default: throw new RuleError('Unbekannte Aktion');
  }
  s.actionCount++;
  return s;
}

function afterPlay(s) {
  const n = s.players.length;
  s.phase = 'play';
  s.pending = null;
  const plays = s.trick.plays;
  const lastPlay = plays[plays.length - 1];
  if (lastPlay.eff.fx === 'swr' && !s.oath[lastPlay.seat]) {
    s.oath[lastPlay.seat] = true;
    s.events.push({ e: 'oath', seat: lastPlay.seat });
  }
  if (plays.length < n) { s.turn = (lastPlay.seat + 1) % n; return; }
  resolveTrick(s);
}

function resolveTrick(s) {
  const plays = s.trick.plays;
  const bomb = plays.some((p) => p.eff.k === 'bom');
  const w = trickWinner(plays, s.trumpSuit, s.opts.variant === 'einfarbig' ? 'einfarbig' : undefined);
  const wolke = plays.filter((p) => p.eff.fx === 'wol').length;
  const jon = plays.filter((p) => p.eff.fx === 'jon').length;
  const hexQueue = plays.filter((p) => p.eff.fx === 'hex').map((p) => ({ seat: p.seat, card: p.card }));
  const last = s.hands.every((h) => h.length === 0);
  const wolkeNow = !bomb && wolke > 0 && s.opts.wolke === 'trick';
  // Hauskarten: Schatztruhe zählt doppelt; Elster darf den Stich nehmen; Dirigent bestimmt den Ausspieler.
  const count = 1 + plays.filter((p) => p.eff.fx === 'sch').length;
  const els = plays.find((p) => p.eff.fx === 'els');
  const dir = plays.find((p) => p.eff.fx === 'dir');
  const elster = !bomb && els && els.seat !== w ? els.seat : null;
  const dirigent = dir && !last ? dir.seat : null;
  s.done = { cards: plays.map((p) => p.card), winner: bomb ? null : w, next: w, bomb, count };
  s.lastTrick = { plays: clone(plays), winner: bomb ? null : w, next: w, bomb };
  s.rlog.push({ t: 'trick', plays: plays.map((p) => [p.seat, p.card, p.eff.k, p.eff.suit || null]) });
  s.events.push({
    e: 'trick', plays: clone(plays), winner: bomb ? null : w, next: w, bomb, wolke: !bomb && wolke > 0, wolkeNow, jongleur: jon > 0 && !last,
    count: bomb ? 0 : count, eis: plays.some((p) => p.eff.fx === 'eis'), kob: plays.some((p) => p.eff.fx === 'kob'), elster, dirigent,
  });
  s.trick = { leader: w, plays: [] };
  s.pending = { jonLeft: last ? 0 : jon, hexQueue, wolke: bomb ? 0 : wolke, wolkeQueue: [], elster, dirigent };
  if (!bomb && elster === null) award(s, w);
  continueAfterTrick(s);
}

// Der Stich (mit Schatztruhe doppelt) gehört owner; eine Wolke darin gilt für ihn.
function award(s, owner) {
  const d = s.done;
  const p = s.pending;
  d.winner = owner;
  if (s.lastTrick) s.lastTrick.owner = owner;
  s.tricks[owner] += d.count;
  if (!p.wolke) return;
  if (s.opts.wolke === 'trick') p.wolkeQueue = Array(p.wolke).fill(owner);
  else s.wolkeCount[owner] += p.wolke;
}

function continueAfterTrick(s) {
  const n = s.players.length;
  const p = s.pending;
  if (p.elster != null) { s.phase = 'elster'; s.turn = p.elster; return; }
  if (p.wolkeQueue && p.wolkeQueue.length) { s.phase = 'wolke'; s.turn = p.wolkeQueue[0]; return; }
  if (p.jonLeft > 0) {
    p.order = Array.from({ length: n }, (_, i) => i);
    p.idx = 0; p.passes = {};
    s.phase = 'pass'; s.turn = 0;
    return;
  }
  while (p.hexQueue.length && s.hands[p.hexQueue[0].seat].length === 0) p.hexQueue.shift();
  if (p.hexQueue.length) { s.phase = 'hexe'; s.turn = p.hexQueue[0].seat; return; }
  if (p.dirigent != null) { s.phase = 'dirigent'; s.turn = p.dirigent; return; }
  const d = s.done;
  if (d.bomb) s.voidPile.push(...d.cards); else s.taken[d.winner].push(...d.cards);
  s.done = null; s.pending = null;
  if (s.hands.every((h) => h.length === 0)) { endRound(s); return; }
  s.phase = 'play'; s.turn = d.next; s.trick = { leader: d.next, plays: [] };
}

function endRound(s) {
  const n = s.players.length;
  const queue = [];
  for (let k = 1; k <= n; k++) {
    const seat = (s.dealer + k) % n;
    for (let j = 0; j < s.wolkeCount[seat]; j++) queue.push(seat);
  }
  if (queue.length) { s.phase = 'wolke'; s.turn = queue[0]; s.pending = { queue }; return; }
  scoreRound(s);
}

function scoreRound(s) {
  const n = s.players.length;
  const before = s.bidsAt ? s.bidsAt.slice() : s.bids.slice();
  const penPts = s.opts.timer.mode === 'penalty' ? s.opts.timer.pen : 0;
  // Schwur: doppelte Punkte für die Ansage (nicht für den Zugzeit-Abzug).
  const delta = s.bids.map((b, i) => (b === s.tricks[i] ? 20 + 10 * b : -10 * Math.abs(b - s.tricks[i])) * (s.oath[i] ? 2 : 1) - s.pen[i] * penPts);
  s.scores = s.scores.map((x, i) => x + delta[i]);
  s.history.push({ round: s.round, dealer: s.dealer, trumpSuit: s.trumpSuit, bids: s.bids.slice(), bidsBefore: before, tricks: s.tricks.slice(), pen: s.pen.slice(), penPts, delta, totals: s.scores.slice(), oath: s.oath.slice() });
  s.events.push({ e: 'roundEnd', round: s.round, delta });
  s.pending = null;
  if (s.round >= s.numRounds) { s.phase = 'over'; s.turn = null; s.events.push({ e: 'gameOver' }); return; }
  s.round++;
  s.dealer = (s.dealer + 1) % n;
  startRound(s);
}

// Alle Karten der Ausgabe müssen genau einmal irgendwo liegen; sonst negativer Wert.
export function countCards(s) {
  const all = [
    ...s.hands.flat(), ...s.deck, ...(s.trumpCard ? [s.trumpCard] : []), ...s.aside,
    ...s.taken.flat(), ...s.voidPile, ...(s.trick ? s.trick.plays.map((p) => p.card) : []),
    ...(s.done ? s.done.cards : []),
  ];
  return new Set(all).size === all.length ? all.length : -all.length;
}
