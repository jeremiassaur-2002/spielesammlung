// Regel-Engine nach Wizard Extreme: Vorhersage mit Chips statt Ansagen, Rot ist immer Trumpf, Strafpunkte.
// Rein und deterministisch wie engine.js, mit derselben Schnittstelle (createGame, legal, slotFor, applyAction).
import { X_SUITS, xDeck, xMaxValue } from './cards.js';
import { dealRng, shuffle, splitSeed } from './rng.js';
import { normalizeCfg, numRoundsFor } from './config.js';
import { playerEntry } from './levels.js';
import { ENGINE_VERSION, RuleError } from './engine.js';

export const CHIP_COLORS = X_SUITS;
export const SUPPLY = Object.freeze({ y: 3, b: 3, p: 3, g: 3, r: 5, w: 4, k: 6 });
const HAND = 15;

const clone = (x) => JSON.parse(JSON.stringify(x));
const noChips = () => ({ y: 0, b: 0, p: 0, g: 0, r: 0, w: 0, k: 0 });
const suitOf = (card) => card[0];
const valOf = (card) => Number(card.slice(1));

// Strafpunkte der Chips: Farbe 2, Schwarz 3, Weiß 4.
export function chipPoints(c) { return 2 * (c.y + c.b + c.p + c.g + c.r) + 3 * c.k + 4 * c.w; }

// Grundwert des Schwarzen Magiers; bei langer Partie ab der zweiten Hälfte 5.
export function baseFor(s) { return s.opts.xLong && s.round > s.numRounds / 2 ? 5 : s.opts.xBase; }

export function roundPoints(chips, magician, base) {
  const blacks = chips.map((c) => c.k);
  const all = blacks.reduce((a, b) => a + b, 0);
  return chips.map((c, i) => chipPoints(c) + (magician === i ? Math.max(0, base - (all - blacks[i])) : 0));
}

export function winnersOf(scores) {
  const best = Math.min(...scores);
  return scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0);
}

export function xTrickWinner(plays) {
  let best = plays[0];
  for (const p of plays.slice(1)) {
    const s = suitOf(p.card); const bs = suitOf(best.card);
    if ((s === 'r' && bs !== 'r') || (s === bs && valOf(p.card) > valOf(best.card))) best = p;
  }
  return best.seat;
}

// Welche Chips der Gewinner zurückgeben kann: ausgespielte Farbe, Rot (wenn er gestochen hat), Weiß.
export function returnOptions(chips, led, winCard) {
  const out = [];
  if (chips[led] > 0) out.push(led);
  if (suitOf(winCard) === 'r' && led !== 'r' && chips.r > 0) out.push('r');
  if (chips.w > 0) out.push('w');
  return out;
}

export function createGame({ seed, players, options = {} }) {
  const n = players.length;
  if (n < 3 || n > 5) throw new RuleError('Wizard Extreme braucht 3 bis 5 Spieler');
  const opts = normalizeCfg({ ...options, game: 'extreme' }, n);
  const sd = splitSeed(seed);
  const s = {
    v: ENGINE_VERSION,
    kind: 'extreme',
    ...sd,
    players: players.map(playerEntry),
    opts,
    numRounds: numRoundsFor(opts, n),
    maxValue: xMaxValue(n),
    trumpSuit: 'r', trumpCard: null, deck: [], blind: false,
    round: 1,
    dealer: sd.seed % n,
    phase: 'predict',
    hands: [], played: [], supply: { ...SUPPLY }, chips: [], magician: null, predicted: [], won: [], pen: [],
    turn: null, trick: null, pending: null, lastTrick: null,
    history: [], scores: Array(n).fill(0),
    actionCount: 0, events: [],
  };
  const deck = shuffle(xDeck(n), dealRng(s, 0x5eed));
  beginRound(s, Array.from({ length: n }, (_, i) => deck.slice(i * HAND, (i + 1) * HAND)));
  return s;
}

function beginRound(s, hands) {
  const n = s.players.length;
  s.hands = hands.map((h) => h.slice());
  s.played = [];
  s.supply = { ...SUPPLY };
  s.chips = Array.from({ length: n }, noChips);
  s.magician = null;
  s.predicted = Array(n).fill(false);
  s.won = Array(n).fill(0);
  s.pen = Array(n).fill(0);
  s.trick = { leader: (s.dealer + 1) % n, plays: [] };
  s.pending = null;
  s.phase = 'predict';
  s.turn = (s.dealer + 1) % n;
  s.events.push({ e: 'deal', round: s.round, dealer: s.dealer });
}

// Für Tests und Vorschau: dieselbe Runde mit festen Händen neu beginnen.
export function setupRound(s0, hands) {
  const s = clone(s0);
  s.events = [];
  beginRound(s, hands);
  return s;
}

function stealFrom(s, me) {
  const out = {};
  for (const c of CHIP_COLORS) {
    out[c] = s.supply.w > 0 ? s.players.map((_, i) => i).filter((i) => i !== me && s.chips[i][c] > 0) : [];
  }
  return out;
}

function legalPlays(s, seat) {
  const hand = s.hands[seat] || [];
  if (hand.includes('?')) return []; // Sicht eines Mitspielers: fremde Karten sind unbekannt
  if (!s.trick.plays.length) return hand.slice();
  const led = suitOf(s.trick.plays[0].card);
  const same = hand.filter((c) => suitOf(c) === led);
  return same.length ? same : hand.slice();
}

export function legal(s) {
  switch (s.phase) {
    case 'predict': return { phase: 'predict', seat: s.turn, supply: { ...s.supply }, magicianFree: s.magician === null, steal: stealFrom(s, s.turn) };
    case 'play': return { phase: 'play', seat: s.turn, plays: legalPlays(s, s.turn) };
    case 'return': return { phase: 'return', seat: s.pending.seat, options: s.pending.options.slice() };
    default: return { phase: s.phase, seat: null };
  }
}

export function slotFor(s, seat) {
  return legal(s).seat === seat ? s.actionCount : null;
}

export function applyAction(s0, a) {
  const L = legal(s0);
  if (!a || L.seat === null || a.seat !== L.seat) throw new RuleError('Nicht am Zug');
  if (a.late !== undefined && (!Number.isInteger(a.late) || a.late < 0 || a.late > 99)) throw new RuleError('Ungültige Zeitüberschreitung');
  const s = clone(s0);
  s.events = [];
  if (a.late) {
    s.pen[a.seat] += a.late;
    s.events.push({ e: 'late', seat: a.seat, n: a.late });
  }
  if (a.t === 'predict') predict(s, a, L);
  else if (a.t === 'play') play(s, a, L);
  else if (a.t === 'return') giveBack(s, a, L);
  else throw new RuleError('Unbekannte Aktion');
  s.actionCount++;
  return s;
}

function predict(s, a, L) {
  if (L.phase !== 'predict') throw new RuleError('Gerade keine Vorhersage');
  const me = a.seat;
  const n = s.players.length;
  const take = a.take && typeof a.take === 'object' ? a.take : {};
  const steal = Array.isArray(a.steal) ? a.steal : [];
  const taken = noChips();
  if (a.magician) {
    if (s.magician !== null) throw new RuleError('Der Schwarze Magier ist schon vergeben');
    if (Object.values(take).some((x) => x) || steal.length) throw new RuleError('Mit dem Magier nimmst du keine Chips');
    s.magician = me;
  } else {
    for (const [c, x] of Object.entries(take)) {
      if (!CHIP_COLORS.includes(c) || !Number.isInteger(x) || x < 0) throw new RuleError('Ungültige Chips');
      if (x > s.supply[c]) throw new RuleError('So viele Chips liegen nicht im Vorrat');
    }
    for (const c of CHIP_COLORS) {
      const x = take[c] || 0;
      s.supply[c] -= x; s.chips[me][c] += x; taken[c] = x;
    }
    for (const st of steal) {
      const [c, from] = Array.isArray(st) ? st : [];
      if (!CHIP_COLORS.includes(c) || !Number.isInteger(from) || from < 0 || from >= n || from === me) throw new RuleError('Ungültiges Nehmen');
      if (s.supply[c] > 0) throw new RuleError('Nehmen geht erst, wenn die Farbe im Vorrat leer ist');
      if (s.chips[from][c] <= 0) throw new RuleError(s.players[from].name + ' hat keinen solchen Chip');
      if (s.supply.w <= 0) throw new RuleError('Diese Farbe ist nicht mehr erhältlich');
      s.chips[from][c]--; s.chips[me][c]++; s.supply.w--; s.chips[from].w++;
    }
  }
  s.predicted[me] = true;
  s.events.push({ e: 'predict', seat: me, take: { y: taken.y, b: taken.b, p: taken.p, g: taken.g, r: taken.r }, steal: steal.map((x) => [x[0], x[1]]), magician: !!a.magician });
  let next = null;
  for (let k = 1; k <= n; k++) { const i = (me + k) % n; if (!s.predicted[i]) { next = i; break; } }
  if (next === null) { s.phase = 'play'; s.turn = s.trick.leader; } else s.turn = next;
}

function play(s, a, L) {
  if (L.phase !== 'play') throw new RuleError('Gerade wird nicht gespielt');
  if (!L.plays.includes(a.card)) throw new RuleError('Diese Karte darfst du nicht spielen');
  const n = s.players.length;
  s.hands[a.seat].splice(s.hands[a.seat].indexOf(a.card), 1);
  s.trick.plays.push({ seat: a.seat, card: a.card });
  s.played.push(a.card);
  s.events.push({ e: 'play', seat: a.seat, card: a.card });
  if (s.trick.plays.length < n) { s.turn = (a.seat + 1) % n; return; }
  const plays = s.trick.plays;
  const winner = xTrickWinner(plays);
  const led = suitOf(plays[0].card);
  const winCard = plays.find((p) => p.seat === winner).card;
  s.won[winner]++;
  s.lastTrick = { plays: plays.slice(), winner };
  s.trick = { leader: winner, plays: [] };
  const ev = { e: 'trick', plays: plays.slice(), winner, led, ret: null, black: false, none: false, choose: false, mag: false };
  // Der Magier legt gewonnene Stiche einfach beiseite: keine Rückgabe, kein Strafchip.
  if (s.magician === winner) {
    ev.mag = true;
    s.events.push(ev);
    afterTrick(s, winner);
    return;
  }
  const opts = returnOptions(s.chips[winner], led, winCard);
  if (opts.length > 1) {
    ev.choose = true;
    s.events.push(ev);
    s.pending = { seat: winner, options: opts };
    s.phase = 'return';
    s.turn = winner;
    return;
  }
  if (opts.length === 1) { s.chips[winner][opts[0]]--; ev.ret = opts[0]; } else if (s.supply.k > 0) { s.supply.k--; s.chips[winner].k++; ev.black = true; } else ev.none = true;
  s.events.push(ev);
  afterTrick(s, winner);
}

function giveBack(s, a, L) {
  if (L.phase !== 'return') throw new RuleError('Gerade keine Rückgabe');
  if (!L.options.includes(a.chip)) throw new RuleError('Diesen Chip kannst du nicht zurückgeben');
  s.chips[a.seat][a.chip]--;
  s.events.push({ e: 'return', seat: a.seat, chip: a.chip });
  s.pending = null;
  afterTrick(s, a.seat);
}

function afterTrick(s, winner) {
  if (s.hands.some((h) => h.length)) { s.phase = 'play'; s.turn = winner; return; }
  endRound(s);
}

function endRound(s) {
  const n = s.players.length;
  const base = baseFor(s);
  const penPts = s.opts.timer.mode === 'penalty' ? s.opts.timer.pen : 0;
  const points = roundPoints(s.chips, s.magician, base).map((x, i) => x + s.pen[i] * penPts);
  s.scores = s.scores.map((t, i) => t + points[i]);
  s.history.push({ round: s.round, dealer: s.dealer, magician: s.magician, base, chips: clone(s.chips), won: s.won.slice(), pen: s.pen.slice(), penPts, points, totals: s.scores.slice() });
  s.events.push({ e: 'roundEnd', round: s.round, points, totals: s.scores.slice() });
  if (s.round >= s.numRounds) {
    s.phase = 'over';
    s.turn = null;
    s.events.push({ e: 'gameOver', winners: winnersOf(s.scores) });
    return;
  }
  s.round++;
  s.dealer = (s.dealer + 1) % n;
  const deck = shuffle(xDeck(n), dealRng(s, 0x5eed));
  beginRound(s, Array.from({ length: n }, (_, i) => deck.slice(i * HAND, (i + 1) * HAND)));
}
