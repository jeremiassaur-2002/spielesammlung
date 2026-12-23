import test from 'node:test';
import assert from 'node:assert/strict';
import { DECK, cardInfo, SUITS, deckFor } from '../src/cards.js';
import {
  createGame, applyAction, legal, roundsFor, setupRound, countCards, slotFor, ENGINE_VERSION,
} from '../src/engine.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Spieler ' + i, bot: false }));

// Build a round with fixed hands; deck[0] becomes the trump card.
function fixed(n, hands, deck, { dealer = 0, round, opts } = {}) {
  const s = createGame({ seed: 1, players: P(n), options: opts });
  s.dealer = dealer;
  s.round = round ?? hands[0].length;
  return setupRound(s, hands, deck);
}

// Fill the rest of the deck so 69 cards stay accounted for.
function rest(...used) {
  const u = new Set(used.flat());
  return DECK.filter((c) => !u.has(c));
}

function act(s, a) { return applyAction(s, a); }

// Generic legal move picker for random play-throughs.
function anyAction(s, pick = 0) {
  const L = legal(s);
  const seat = L.seat;
  switch (L.phase) {
    case 'trump': return { t: 'trump', seat, suit: 'b' };
    case 'bid': { let n = pick % (L.bid.max + 1); if (n === L.bid.forbidden) n = n === 0 ? 1 : n - 1; return { t: 'bid', seat, n }; }
    case 'play': {
      const c = L.plays[pick % L.plays.length];
      const need = L.needs[c];
      return { t: 'play', seat, card: c, ...(need === 'suit' ? { suit: SUITS[pick % 4] } : {}), ...(need === 'mode' ? { mode: pick % 2 ? 'wiz' : 'narr' } : {}) };
    }
    case 'vtrump': return { t: 'vtrump', seat, suit: SUITS[pick % 4] };
    case 'vcopy': return { t: 'vcopy', seat, ...(L.need === 'suit' ? { suit: 'g' } : { mode: 'wiz' }) };
    case 'pass': return { t: 'pass', seat, card: s.hands[seat][pick % s.hands[seat].length] };
    case 'hexe': return { t: 'hexe', seat, give: L.give[pick % L.give.length], take: L.take[pick % L.take.length] };
    case 'wolke': return { t: 'wolke', seat, d: L.wolke[pick % L.wolke.length] };
    default: throw new Error('no action in phase ' + L.phase);
  }
}

test('deck has 69 unique cards including 9 specials', () => {
  assert.equal(DECK.length, 69);
  assert.equal(new Set(DECK).size, 69);
  for (const sp of ['DRA', 'FEE', 'WER', 'JON', 'BOM', 'WOL', 'GES', 'VAM', 'HEX']) assert.ok(DECK.includes(sp), sp);
  assert.deepEqual(cardInfo('r13'), { id: 'r13', type: 'num', suit: 'r', value: 13 });
  assert.equal(cardInfo('Z3').type, 'wiz');
  assert.equal(cardInfo('N1').type, 'narr');
});

test('rounds per player count follow the rulebook', () => {
  assert.deepEqual([3, 4, 5, 6].map(roundsFor), [20, 15, 12, 10]);
});

test('new game deals one card each and keeps all 69 cards accounted for', () => {
  const s = createGame({ seed: 42, players: P(4) });
  assert.equal(s.v, ENGINE_VERSION);
  assert.equal(s.round, 1);
  assert.ok(s.hands.every((h) => h.length === 1));
  assert.ok(s.trumpCard);
  assert.equal(countCards(s), 69);
});

test('same seed gives the same deal', () => {
  const a = createGame({ seed: 7, players: P(3) });
  const b = createGame({ seed: 7, players: P(3) });
  assert.deepEqual(a.hands, b.hands);
  assert.equal(a.trumpCard, b.trumpCard);
});

test('number card as trump card sets the trump suit and bidding starts left of dealer', () => {
  const s = fixed(3, [['b1'], ['b2'], ['b3']], ['g7', ...rest('b1', 'b2', 'b3', 'g7')], { dealer: 0 });
  assert.equal(s.trumpSuit, 'g');
  assert.equal(s.phase, 'bid');
  assert.equal(legal(s).seat, 1);
});

test('Zauberer as trump card: dealer must choose a colour, "no trump" not allowed', () => {
  const s = fixed(3, [['b1'], ['b2'], ['b3']], ['Z1', ...rest('b1', 'b2', 'b3', 'Z1')], { dealer: 2 });
  const L = legal(s);
  assert.equal(L.phase, 'trump');
  assert.equal(L.seat, 2);
  assert.equal(L.allowNone, false);
  assert.throws(() => act(s, { t: 'trump', seat: 2, suit: null }));
  const s2 = act(s, { t: 'trump', seat: 2, suit: 'y' });
  assert.equal(s2.trumpSuit, 'y');
  assert.equal(s2.phase, 'bid');
});

test('Narr, Fee, Bombe and Hexe as trump card mean no trump', () => {
  for (const c of ['N1', 'FEE', 'BOM', 'HEX']) {
    const s = fixed(3, [['b1'], ['b2'], ['b3']], [c, ...rest('b1', 'b2', 'b3', c)]);
    assert.equal(s.trumpSuit, null, c);
    assert.equal(s.phase, 'bid', c);
  }
});

test('Werwolf in hand is swapped with the trump card; holder may choose no trump', () => {
  const s = fixed(3, [['b1'], ['WER'], ['b3']], ['Z2', ...rest('b1', 'WER', 'b3', 'Z2')], { dealer: 0 });
  const L = legal(s);
  assert.equal(L.phase, 'trump');
  assert.equal(L.seat, 1);
  assert.equal(L.allowNone, true);
  assert.deepEqual(s.hands[1], ['Z2']);
  assert.equal(s.trumpCard, 'WER');
  const s2 = act(s, { t: 'trump', seat: 1, suit: null });
  assert.equal(s2.trumpSuit, null);
  assert.equal(s2.phase, 'bid');
  assert.equal(countCards(s2), 69);
});

test('plus/minus one: dealer may not make the bids add up, already in round 1', () => {
  let s = fixed(3, [['b1'], ['b2'], ['b3']], ['g7', ...rest('b1', 'b2', 'b3', 'g7')], { dealer: 0 });
  s = act(s, { t: 'bid', seat: 1, n: 1 });
  s = act(s, { t: 'bid', seat: 2, n: 0 });
  const L = legal(s);
  assert.equal(L.seat, 0);
  assert.equal(L.bid.forbidden, 0);
  assert.throws(() => act(s, { t: 'bid', seat: 0, n: 0 }));
  s = act(s, { t: 'bid', seat: 0, n: 1 });
  assert.equal(s.phase, 'play');
  assert.equal(legal(s).seat, 1);
});

function playRound(s, plays) {
  for (const [seat, card, extra] of plays) s = act(s, { t: 'play', seat, card, ...(extra || {}) });
  return s;
}
function bidAll(s, bids) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const seat = (s.dealer + k) % n;
    s = act(s, { t: 'bid', seat, n: bids[seat] });
  }
  return s;
}

test('must follow suit with number cards, but special cards are always allowed', () => {
  let s = fixed(3, [['r5', 'b9'], ['r2', 'Z1'], ['g4', 'JON']], ['y1', ...rest('r5', 'b9', 'r2', 'Z1', 'g4', 'JON', 'y1')], { dealer: 2 });
  s = bidAll(s, [1, 1, 1]);
  // seat 0 leads
  s = act(s, { t: 'play', seat: 0, card: 'r5' });
  assert.deepEqual(legal(s).plays.sort(), ['Z1', 'r2']);
  assert.throws(() => act(s, { t: 'play', seat: 1, card: 'b9' }));
  s = act(s, { t: 'play', seat: 1, card: 'Z1' });
  assert.deepEqual(legal(s).plays.sort(), ['JON', 'g4']);
  assert.equal(legal(s).needs.JON, 'suit');
});

test('Narr led: the next number card sets the suit to follow', () => {
  let s = fixed(3, [['N1', 'r1'], ['g5', 'r9'], ['g2', 'b3']], ['y1', ...rest('N1', 'r1', 'g5', 'r9', 'g2', 'b3', 'y1')], { dealer: 2 });
  s = bidAll(s, [0, 1, 0]);
  s = act(s, { t: 'play', seat: 0, card: 'N1' });
  assert.deepEqual(legal(s).plays.sort(), ['g5', 'r9']);
  s = act(s, { t: 'play', seat: 1, card: 'g5' });
  assert.deepEqual(legal(s).plays, ['g2']);
});

test('Zauberer led: anything may follow and the first Zauberer wins', () => {
  let s = fixed(3, [['Z1', 'r1'], ['Z2', 'r9'], ['y13', 'b3']], ['y2', ...rest('Z1', 'r1', 'Z2', 'r9', 'y13', 'b3', 'y2')], { dealer: 2 });
  s = bidAll(s, [1, 0, 0]);
  s = act(s, { t: 'play', seat: 0, card: 'Z1' });
  assert.equal(legal(s).plays.length, 2);
  s = playRound(s, [[1, 'Z2'], [2, 'y13']]);
  assert.equal(s.tricks[0], 1);
  assert.equal(legal(s).seat, 0);
});

test('Drache beats Zauberer, but Fee beats Drache', () => {
  let s = fixed(3, [['Z1', 'r1'], ['DRA', 'r2'], ['b4', 'FEE']], ['y2', ...rest('Z1', 'r1', 'DRA', 'r2', 'b4', 'FEE', 'y2')], { dealer: 2 });
  s = bidAll(s, [0, 1, 0]);
  s = playRound(s, [[0, 'Z1'], [1, 'DRA'], [2, 'b4']]);
  assert.equal(s.tricks[1], 1, 'Drache wins');
  s = playRound(s, [[1, 'r2'], [2, 'FEE'], [0, 'r1']]);
  assert.deepEqual(s.history[0].tricks, [0, 2, 0], 'no Drache: Fee loses');

  let t = fixed(3, [['DRA'], ['FEE'], ['Z3']], ['y2', ...rest('DRA', 'FEE', 'Z3', 'y2')], { dealer: 2 });
  t = bidAll(t, [1, 1, 0]);
  t = playRound(t, [[0, 'DRA'], [1, 'FEE'], [2, 'Z3']]);
  assert.equal(t.history[0].tricks[1], 1, 'Fee beats Drache');
});

test('trump beats lead suit; Jongleur counts 7½ and Wolke 9¾ in the announced colour', () => {
  let s = fixed(4, [['b13'], ['r2'], ['JON'], ['r7']], ['r1', ...rest('b13', 'r2', 'JON', 'r7', 'r1')], { dealer: 3 });
  s = bidAll(s, [0, 1, 0, 1]);
  s = playRound(s, [[0, 'b13'], [1, 'r2'], [2, 'JON', { suit: 'r' }], [3, 'r7']]);
  assert.equal(s.history[0].tricks[2], 1, 'Jongleur 7½ trump beats trump 7');

  let w = fixed(3, [['g9'], ['WOL'], ['g10']], ['y5', ...rest('g9', 'WOL', 'g10', 'y5')], { dealer: 2 });
  w = bidAll(w, [0, 0, 0]);
  w = playRound(w, [[0, 'g9'], [1, 'WOL', { suit: 'g' }], [2, 'g10']]);
  assert.equal(legal(w).phase, 'wolke');
  assert.equal(legal(w).seat, 2);
  w = act(w, { t: 'wolke', seat: 2, d: 1 });
  assert.equal(w.history[0].tricks[2], 1, 'Wolke 9¾ loses to 10');
});

test('a trick of only Narr, Fee and Hexe goes to the Narr; without a Narr to the Fee', () => {
  let s = fixed(3, [['HEX'], ['FEE'], ['N2']], ['y5', ...rest('HEX', 'FEE', 'N2', 'y5')], { dealer: 2 });
  s = bidAll(s, [0, 0, 0]);
  s = playRound(s, [[0, 'HEX'], [1, 'FEE'], [2, 'N2']]);
  // Hexe has no hand card left (last trick) -> no exchange
  assert.equal(s.history[0].tricks[2], 1);
});

test('Bombe: nobody wins the trick, the would-be winner leads next, cards leave play', () => {
  let s = fixed(3, [['r13', 'b1'], ['BOM', 'b2'], ['r3', 'b3']], ['y5', ...rest('r13', 'b1', 'BOM', 'b2', 'r3', 'b3', 'y5')], { dealer: 2 });
  s = bidAll(s, [1, 0, 0]);
  s = playRound(s, [[0, 'r13'], [1, 'BOM'], [2, 'r3']]);
  assert.deepEqual(s.tricks, [0, 0, 0]);
  assert.equal(legal(s).seat, 0, 'r13 would have won and leads next');
  assert.equal(countCards(s), 69);
});

test('Wolke (Rundenende): trick winner adjusts the bid by ±1 at round end; with a Bombe nothing changes', () => {
  let s = fixed(3, [['WOL', 'b5'], ['g2', 'b6'], ['g3', 'b7']], ['y5', ...rest('WOL', 'b5', 'g2', 'b6', 'g3', 'b7', 'y5')], { dealer: 2, opts: { wolke: 'end' } });
  s = bidAll(s, [2, 0, 1]);
  s = playRound(s, [[0, 'WOL', { suit: 'g' }], [1, 'g2'], [2, 'g3']]);
  s = playRound(s, [[0, 'b5'], [1, 'b6'], [2, 'b7']]);
  const L = legal(s);
  assert.equal(L.phase, 'wolke');
  assert.equal(L.seat, 0);
  assert.deepEqual(L.wolke.sort(), [-1, 1]);
  s = act(s, { t: 'wolke', seat: 0, d: -1 });
  assert.equal(s.history[0].bids[0], 1);
  assert.equal(s.history[0].delta[0], 30);

  let b = fixed(3, [['WOL'], ['BOM'], ['g3']], ['y5', ...rest('WOL', 'BOM', 'g3', 'y5')], { dealer: 2, opts: { wolke: 'end' } });
  b = bidAll(b, [1, 0, 1]);
  b = playRound(b, [[0, 'WOL', { suit: 'g' }], [1, 'BOM'], [2, 'g3']]);
  assert.notEqual(legal(b).phase, 'wolke');
});

test('Jongleur: after the trick everyone passes one card to the left; not after the last trick', () => {
  let s = fixed(3, [['JON', 'b1'], ['g2', 'b2'], ['g3', 'b3']], ['y5', ...rest('JON', 'b1', 'g2', 'b2', 'g3', 'b3', 'y5')], { dealer: 2 });
  s = bidAll(s, [1, 0, 0]);
  s = playRound(s, [[0, 'JON', { suit: 'g' }], [1, 'g2'], [2, 'g3']]);
  let L = legal(s);
  assert.equal(L.phase, 'pass');
  assert.deepEqual(L.passSeats, [0, 1, 2]);
  s = act(s, { t: 'pass', seat: 0, card: 'b1' });
  s = act(s, { t: 'pass', seat: 1, card: 'b2' });
  s = act(s, { t: 'pass', seat: 2, card: 'b3' });
  assert.deepEqual(s.hands, [['b3'], ['b1'], ['b2']]);
  assert.equal(legal(s).phase, 'play');

  let t = fixed(3, [['JON'], ['g2'], ['g3']], ['y5', ...rest('JON', 'g2', 'g3', 'y5')], { dealer: 2 });
  t = bidAll(t, [1, 0, 1]);
  t = playRound(t, [[0, 'JON', { suit: 'g' }], [1, 'g2'], [2, 'g3']]);
  assert.notEqual(legal(t).phase, 'pass');
});

test('Hexe: after the trick the Hexe player puts a hand card in and takes any trick card', () => {
  let s = fixed(3, [['HEX', 'b1'], ['Z1', 'b2'], ['g3', 'b3']], ['y5', ...rest('HEX', 'b1', 'Z1', 'b2', 'g3', 'b3', 'y5')], { dealer: 2 });
  s = bidAll(s, [1, 1, 1]);
  s = playRound(s, [[0, 'HEX'], [1, 'Z1'], [2, 'g3']]);
  assert.equal(s.tricks[1], 1, 'winner decided before the exchange');
  const L = legal(s);
  assert.equal(L.phase, 'hexe');
  assert.equal(L.seat, 0);
  assert.ok(L.take.includes('Z1'));
  assert.ok(!L.take.includes('HEX'));
  s = act(s, { t: 'hexe', seat: 0, give: 'b1', take: 'Z1' });
  assert.deepEqual(s.hands[0], ['Z1']);
  assert.equal(countCards(s), 69);
  assert.equal(legal(s).seat, 1, 'trick winner leads next');
});

test('Hexe: genau ein Tausch – die eigene hineingelegte Karte zurückzunehmen ist nicht erlaubt', () => {
  let s = fixed(3, [['HEX', 'b1', 'b4'], ['Z1', 'b2', 'b5'], ['g3', 'b3', 'b6']], ['y5', ...rest('HEX', 'b1', 'b4', 'Z1', 'b2', 'b5', 'g3', 'b3', 'b6', 'y5')], { dealer: 2 });
  s = bidAll(s, [1, 1, 0]);
  s = playRound(s, [[0, 'HEX'], [1, 'Z1'], [2, 'g3']]);
  assert.throws(() => act(s, { t: 'hexe', seat: 0, give: 'b1', take: 'b1' }), /nehmen/);
  assert.throws(() => act(s, { t: 'hexe', seat: 0, give: 'b1', take: 'HEX' }), /nehmen/);
  s = act(s, { t: 'hexe', seat: 0, give: 'b1', take: 'g3' });
  assert.deepEqual(s.hands.map((h) => h.length), [2, 2, 2]);
  assert.ok(s.hands[0].includes('g3') && !s.hands[0].includes('b1'));
  assert.equal(countCards(s), 69);
});

test('Vampir copies the number trump card', () => {
  let s = fixed(3, [['VAM'], ['r12'], ['r13']], ['r11', ...rest('VAM', 'r12', 'r13', 'r11')], { dealer: 2 });
  s = bidAll(s, [0, 0, 0]);
  s = playRound(s, [[0, 'VAM'], [1, 'r12'], [2, 'r13']]);
  assert.equal(s.history[0].tricks[2], 1);
  let t = fixed(3, [['b13'], ['VAM'], ['b12']], ['r11', ...rest('VAM', 'b13', 'b12', 'r11')], { dealer: 2 });
  t = bidAll(t, [0, 1, 1]);
  t = playRound(t, [[0, 'b13'], [1, 'VAM'], [2, 'b12']]);
  assert.equal(t.history[0].tricks[1], 1, 'Vampir = red 11 = trump');
});

test('Vampir copying a Jongleur trump card needs a colour', () => {
  let s = fixed(3, [['VAM'], ['g7'], ['g8']], ['JON', ...rest('VAM', 'g7', 'g8', 'JON')], { dealer: 2 });
  s = act(s, { t: 'trump', seat: 2, suit: 'b' });
  s = bidAll(s, [0, 0, 0]);
  assert.equal(legal(s).needs.VAM, 'suit');
  s = playRound(s, [[0, 'VAM', { suit: 'g' }], [1, 'g7'], [2, 'g8']]);
  assert.equal(s.history[0].tricks[2], 1, 'Vampir as green 7½ loses to green 8');
});

test('Vampir on a Werwolf reveals a new trump card and copies it', () => {
  // seat 1 holds Werwolf, swaps with y4; deck continues with Z4 for the Vampir reveal
  let s = fixed(3, [['VAM', 'b1'], ['WER', 'b2'], ['g3', 'b3']], ['y4', 'Z4', ...rest('VAM', 'b1', 'WER', 'b2', 'g3', 'b3', 'y4', 'Z4')], { dealer: 2 });
  s = act(s, { t: 'trump', seat: 1, suit: 'g' });
  s = bidAll(s, [1, 0, 0]);
  s = act(s, { t: 'play', seat: 0, card: 'VAM' });
  let L = legal(s);
  assert.equal(L.phase, 'vtrump', 'revealed Zauberer: Vampir player picks trump');
  assert.equal(L.seat, 0);
  s = act(s, { t: 'vtrump', seat: 0, suit: 'r' });
  assert.equal(s.trumpSuit, 'r');
  assert.equal(s.trumpCard, 'Z4');
  s = playRound(s, [[1, 'b2'], [2, 'b3']]);
  assert.equal(s.tricks[0], 1, 'Vampir copied the Zauberer');
  assert.equal(countCards(s), 69);
});

test('Gestaltenwandler counts as Zauberer or Narr as announced', () => {
  let s = fixed(3, [['GES', 'r1'], ['b13', 'r2'], ['b2', 'r3']], ['y4', ...rest('GES', 'r1', 'b13', 'r2', 'b2', 'r3', 'y4')], { dealer: 2 });
  s = bidAll(s, [1, 1, 1]);
  s = playRound(s, [[0, 'GES', { mode: 'wiz' }], [1, 'b13'], [2, 'b2']]);
  assert.equal(s.tricks[0], 1);
  let t = fixed(3, [['GES'], ['b13'], ['b2']], ['y4', ...rest('GES', 'b13', 'b2', 'y4')], { dealer: 2 });
  t = bidAll(t, [0, 1, 1]);
  t = playRound(t, [[0, 'GES', { mode: 'narr' }], [1, 'b13'], [2, 'b2']]);
  assert.equal(t.history[0].tricks[1], 1);
});

test('the trick event carries the played cards, also for the last trick of a round', () => {
  let s = fixed(3, [['Z1'], ['b2'], ['b3']], ['y4', ...rest('Z1', 'b2', 'b3', 'y4')], { dealer: 2 });
  s = bidAll(s, [1, 1, 0]);
  s = playRound(s, [[0, 'Z1'], [1, 'b2'], [2, 'b3']]);
  const ev = s.events.find((e) => e.e === 'trick');
  assert.ok(ev, 'trick event present');
  assert.deepEqual(ev.plays.map((p) => p.card), ['Z1', 'b2', 'b3']);
  assert.equal(ev.winner, 0);
  assert.ok(s.events.some((e) => e.e === 'roundEnd'));
});

test('scoring: correct bid 20 + 10 per trick, wrong bid -10 per trick off', () => {
  let s = fixed(3, [['Z1'], ['b2'], ['b3']], ['y4', ...rest('Z1', 'b2', 'b3', 'y4')], { dealer: 2 });
  s = bidAll(s, [1, 1, 0]);
  s = playRound(s, [[0, 'Z1'], [1, 'b2'], [2, 'b3']]);
  assert.deepEqual(s.history[0].delta, [30, -10, 20]);
  assert.deepEqual(s.scores, [30, -10, 20]);
  assert.equal(s.round, 2);
  assert.equal(s.dealer, 0, 'dealer moves on');
});

test('slotFor: actor gets the current slot, pass phase gives each seat its own slot', () => {
  let s = fixed(3, [['JON', 'b1'], ['g2', 'b2'], ['g3', 'b3']], ['y5', ...rest('JON', 'b1', 'g2', 'b2', 'g3', 'b3', 'y5')], { dealer: 2 });
  assert.equal(slotFor(s, 0), s.actionCount);
  assert.equal(slotFor(s, 1), null);
  s = bidAll(s, [1, 0, 0]);
  s = playRound(s, [[0, 'JON', { suit: 'g' }], [1, 'g2'], [2, 'g3']]);
  const base = s.actionCount;
  assert.deepEqual([0, 1, 2].map((x) => slotFor(s, x)), [base, base + 1, base + 2]);
});

test('random games: legal moves always apply, 69 cards stay accounted, game ends after all rounds', () => {
  for (let g = 0; g < 60; g++) {
    const n = 3 + (g % 4);
    let s = createGame({ seed: 1000 + g, players: P(n) });
    let steps = 0;
    while (s.phase !== 'over') {
      s = act(s, anyAction(s, (g * 7 + steps * 13) % 97));
      assert.equal(countCards(s), 69, 'conservation at step ' + steps);
      if (++steps > 20000) throw new Error('game does not end');
    }
    assert.equal(s.history.length, roundsFor(n));
    assert.equal(s.actionCount, steps);
  }
});

// ---------- Paket 2: Ausgaben und Ansage-Regeln ----------
function playToEnd(s, onStep) {
  let k = 0;
  while (s.phase !== 'over') {
    if (onStep) onStep(s);
    s = applyAction(s, anyAction(s, k++ * 7 + 3));
    if (k > 50000) throw new Error('endless');
  }
  return s;
}

test('Engine-Version 3.0.0 (Kartenschutz: alte Geräte sollen neu laden)', () => {
  assert.equal(ENGINE_VERSION, 'zst-3.0.0');
});

test('Hauskarten kommen zusätzlich in den Stapel', () => {
  const s = createGame({ seed: 4, players: P(4), options: { house: ['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'] } });
  assert.equal(countCards(s), 75);
  assert.equal(s.numRounds, 15);
  assert.equal(countCards(createGame({ seed: 4, players: P(4), options: { edition: 'klassik', house: ['SWR'] } })), 61);
});

test('Rundenprotokoll: jeder Stich mit Sitz, Karte und Wirkung; neue Runde beginnt leer', () => {
  let s = fixed(3, [['r5', 'b9'], ['r2', 'Z1'], ['g4', 'JON']], ['y1', ...rest('r5', 'b9', 'r2', 'Z1', 'g4', 'JON', 'y1')], { dealer: 2 });
  assert.deepEqual(s.rlog, []);
  s = bidAll(s, [1, 0, 0]);
  s = playRound(s, [[0, 'r5'], [1, 'r2'], [2, 'JON', { suit: 'g' }]]);
  assert.deepEqual(s.rlog, [{ t: 'trick', plays: [[0, 'r5', 'num', 'r'], [1, 'r2', 'num', 'r'], [2, 'JON', 'num', 'g']] }]);
  while (s.round === 2) {
    const L = legal(s);
    s = act(s, anyAction(s));
    if (L.phase === 'play' && s.round === 2) assert.ok(s.rlog.length >= 1);
  }
  assert.deepEqual(s.rlog.filter((e) => e.t === 'trick'), []);
});

test('Rundenprotokoll: Werwolf, Jongleur-Weitergeben und Hexe-Tausch', () => {
  const w = fixed(3, [['b1'], ['WER'], ['b3']], ['Z2', ...rest('b1', 'WER', 'b3', 'Z2')], { dealer: 0 });
  assert.deepEqual(w.rlog, [{ t: 'wer', seat: 1, card: 'Z2' }]);

  let j = fixed(3, [['JON', 'b1'], ['g2', 'b2'], ['g3', 'b3']], ['y5', ...rest('JON', 'b1', 'g2', 'b2', 'g3', 'b3', 'y5')], { dealer: 2 });
  j = bidAll(j, [1, 0, 0]);
  j = playRound(j, [[0, 'JON', { suit: 'g' }], [1, 'g2'], [2, 'g3']]);
  j = act(j, { t: 'pass', seat: 0, card: 'b1' });
  j = act(j, { t: 'pass', seat: 1, card: 'b2' });
  assert.equal(j.rlog.length, 1, 'erst nach dem letzten Weitergeben');
  j = act(j, { t: 'pass', seat: 2, card: 'b3' });
  assert.deepEqual(j.rlog[1], { t: 'pass' });

  let h = fixed(3, [['HEX', 'b1'], ['Z1', 'b2'], ['g3', 'b3']], ['y5', ...rest('HEX', 'b1', 'Z1', 'b2', 'g3', 'b3', 'y5')], { dealer: 2 });
  h = bidAll(h, [1, 1, 1]);
  h = playRound(h, [[0, 'HEX'], [1, 'Z1'], [2, 'g3']]);
  h = act(h, { t: 'hexe', seat: 0, give: 'b1', take: 'Z1' });
  assert.deepEqual(h.rlog[1], { t: 'hexe', seat: 0, give: 'b1', take: 'Z1' });
});

test('Klassik: 60 Karten, letzte Runde ohne übrige Karte hat keinen Trumpf', () => {
  let lastDeal = null;
  const s = playToEnd(createGame({ seed: 31, players: P(4), options: { edition: 'klassik' } }), (st) => {
    assert.equal(countCards(st), 60);
    if (st.round === 15 && st.phase === 'bid' && !lastDeal) lastDeal = { trumpCard: st.trumpCard, trumpSuit: st.trumpSuit, hand: st.hands[0].length };
  });
  assert.equal(s.history.length, 15);
  assert.deepEqual(lastDeal, { trumpCard: null, trumpSuit: null, hand: 15 });
});

test('20 Jahre: nur die sechs Sonderkarten dieser Ausgabe sind im Spiel', () => {
  const s = createGame({ seed: 5, players: P(3), options: { edition: 'j20' } });
  const all = [...s.hands.flat(), ...s.deck, ...(s.trumpCard ? [s.trumpCard] : []), ...s.aside];
  assert.deepEqual(new Set(all), new Set(deckFor('j20')));
  assert.equal(countCards(s), 66);
});

test('±1-Regel erst ab der eingestellten Runde', () => {
  let r1 = fixed(3, [['b1'], ['b2'], ['b3']], ['g7', ...rest('b1', 'b2', 'b3', 'g7')], { dealer: 0, opts: { pm1From: 2 } });
  r1 = act(r1, { t: 'bid', seat: 1, n: 1 });
  r1 = act(r1, { t: 'bid', seat: 2, n: 0 });
  assert.equal(legal(r1).bid.forbidden, null, 'Runde 1: noch erlaubt');
  let r2 = fixed(3, [['b1', 'b4'], ['b2', 'b5'], ['b3', 'b6']], ['g7', ...rest('b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'g7')], { dealer: 0, opts: { pm1From: 2 } });
  r2 = act(r2, { t: 'bid', seat: 1, n: 1 });
  r2 = act(r2, { t: 'bid', seat: 2, n: 0 });
  assert.equal(legal(r2).bid.forbidden, 1, 'Runde 2: Summe darf nicht aufgehen');
});

test('Ansagen ohne ±1: der Geber darf alles', () => {
  let s = fixed(3, [['b1'], ['b2'], ['b3']], ['g7', ...rest('b1', 'b2', 'b3', 'g7')], { dealer: 0, opts: { bid: 'free' } });
  s = act(s, { t: 'bid', seat: 1, n: 1 });
  s = act(s, { t: 'bid', seat: 2, n: 0 });
  assert.equal(legal(s).bid.forbidden, null);
  s = act(s, { t: 'bid', seat: 0, n: 0 });
  assert.equal(s.phase, 'play');
});

test('verdeckte Ansage: alle gleichzeitig, jeder Platz hat einen eigenen Slot, kein ±1-Verbot', () => {
  const hands = [['b1'], ['b2'], ['b3'], ['b4']];
  let s = fixed(4, hands, ['g7', ...rest(...hands, 'g7')], { dealer: 0, opts: { bid: 'hidden' } });
  const L = legal(s);
  assert.equal(L.phase, 'bid');
  assert.deepEqual(L.multi, [1, 2, 3, 0]);
  assert.equal(L.bid.forbidden, null);
  const base = s.actionCount;
  assert.deepEqual([1, 2, 3, 0].map((x) => slotFor(s, x)), [base, base + 1, base + 2, base + 3]);
  s = act(s, { t: 'bid', seat: 1, n: 0 });
  assert.deepEqual(legal(s).multi, [2, 3, 0]);
  assert.equal(slotFor(s, 0), base + 3, 'Slot bleibt gleich, auch wenn andere schon angesagt haben');
  s = act(s, { t: 'bid', seat: 2, n: 0 });
  s = act(s, { t: 'bid', seat: 3, n: 0 });
  assert.equal(legal(s).bid.forbidden, null, 'auch der Letzte darf die Summe treffen');
  s = act(s, { t: 'bid', seat: 0, n: 1 });
  assert.equal(s.phase, 'play');
  assert.ok(s.events.some((e) => e.e === 'bidsOpen'));
});

test('geheime Ansage nutzt dieselben gleichzeitigen Slots; Jongleur-Phase meldet ebenfalls multi', () => {
  const hands = [['b1'], ['b2'], ['b3']];
  const s = fixed(3, hands, ['g7', ...rest(...hands, 'g7')], { dealer: 1, opts: { bid: 'secret' } });
  assert.deepEqual(legal(s).multi, [2, 0, 1]);
  let j = fixed(3, [['JON', 'b5'], ['g2', 'b6'], ['g3', 'b7']], ['y5', ...rest('JON', 'b5', 'g2', 'b6', 'g3', 'b7', 'y5')], { dealer: 2 });
  j = bidAll(j, [1, 0, 0]);
  j = playRound(j, [[0, 'JON', { suit: 'g' }], [1, 'g2'], [2, 'g3']]);
  assert.equal(legal(j).phase, 'pass');
  assert.deepEqual(legal(j).multi, legal(j).passSeats);
});

test('Wolke sofort: der Gewinner ändert seine Ansage direkt nach dem Stich, am Rundenende nichts mehr', () => {
  let s = fixed(3, [['WOL', 'b5'], ['g2', 'b6'], ['g3', 'b7']], ['y5', ...rest('WOL', 'b5', 'g2', 'b6', 'g3', 'b7', 'y5')], { dealer: 2, opts: { wolke: 'trick' } });
  s = bidAll(s, [2, 0, 1]);
  s = playRound(s, [[0, 'WOL', { suit: 'g' }], [1, 'g2'], [2, 'g3']]);
  let L = legal(s);
  assert.equal(L.phase, 'wolke');
  assert.equal(L.seat, 0);
  assert.deepEqual(L.wolke.slice().sort(), [-1, 1]);
  s = act(s, { t: 'wolke', seat: 0, d: -1 });
  assert.equal(s.bids[0], 1, 'neue Ansage gilt sofort');
  L = legal(s);
  assert.equal(L.phase, 'play');
  assert.equal(L.seat, 0, 'der Gewinner spielt aus');
  s = playRound(s, [[0, 'b5'], [1, 'b6'], [2, 'b7']]);
  assert.equal(s.history.length, 1, 'Runde ohne weitere Wolke-Phase gewertet');
  assert.equal(s.history[0].bids[0], 1);
  assert.equal(s.history[0].bidsBefore[0], 2);
  assert.equal(s.history[0].delta[0], 30);
});

test('Wolke sofort: mit Bombe keine Änderung; Wolke vor Jongleur-Weitergabe', () => {
  let b = fixed(3, [['WOL', 'b1'], ['BOM', 'b2'], ['g3', 'b3']], ['y5', ...rest('WOL', 'b1', 'BOM', 'b2', 'g3', 'b3', 'y5')], { dealer: 2, opts: { wolke: 'trick' } });
  b = bidAll(b, [1, 0, 0]);
  b = playRound(b, [[0, 'WOL', { suit: 'g' }], [1, 'BOM'], [2, 'g3']]);
  assert.equal(legal(b).phase, 'play');
  let j = fixed(3, [['WOL', 'b5'], ['JON', 'b6'], ['g3', 'b7']], ['y5', ...rest('WOL', 'b5', 'JON', 'b6', 'g3', 'b7', 'y5')], { dealer: 2, opts: { wolke: 'trick' } });
  j = bidAll(j, [1, 0, 0]);
  j = playRound(j, [[0, 'WOL', { suit: 'g' }], [1, 'JON', { suit: 'g' }], [2, 'g3']]);
  assert.equal(legal(j).phase, 'wolke');
  j = act(j, { t: 'wolke', seat: 0, d: 1 });
  assert.equal(legal(j).phase, 'pass');
});

// ---------- Paket 2: Varianten ----------
import { trickWinner } from '../src/engine.js';

test('Wizard Maximus: 5 Runden, jede Runde alle 60 Karten, Trumpf Blau, Rot, Grün, Gelb, keiner', () => {
  const seen = [];
  playToEnd(createGame({ seed: 9, players: P(4), options: { edition: 'klassik', variant: 'maximus' } }), (st) => {
    if (st.phase === 'bid' && !seen[st.round - 1]) {
      seen[st.round - 1] = { trump: st.trumpSuit, card: st.trumpCard, hand: st.hands.map((h) => h.length).join(','), deck: st.deck.length };
      assert.equal(countCards(st), 60);
    }
  });
  assert.deepEqual(seen.map((x) => x.trump), ['b', 'r', 'g', 'y', null]);
  for (const x of seen) assert.deepEqual([x.card, x.hand, x.deck], [null, '15,15,15,15', 0]);
});

test('Einfarbig: 12 Runden, jeder spielt nur seine Farbe plus eigenen Zauberer und Narren, bei 3 Personen ohne Gelb', () => {
  let rounds = 0;
  const s = playToEnd(createGame({ seed: 4, players: P(3), options: { edition: 'klassik', variant: 'einfarbig' } }), (st) => {
    if (st.phase === 'bid' && st.bids.every((b) => b === null) && st.round > rounds) {
      rounds = st.round;
      assert.equal(st.trumpSuit, null);
      assert.equal(st.trumpCard, null);
      assert.equal(countCards(st), 60);
      st.hands.forEach((h, i) => {
        assert.equal(h.length, st.round + 3);
        for (const c of h) {
          const info = cardInfo(c);
          assert.ok(info.type === 'num' ? info.suit === SUITS[i] : c === 'Z' + (i + 1) || c === 'N' + (i + 1), c + ' gehört nicht Platz ' + i);
        }
      });
    }
  });
  assert.equal(s.history.length, 12);
  assert.equal(rounds, 12);
});

test('Einfarbig: kein Bedienen, höchster Wert gewinnt (Gleichstand: zuerst gespielt), Zauberer vor allem, Narren zuletzt', () => {
  const st = createGame({ seed: 4, players: P(3), options: { edition: 'klassik', variant: 'einfarbig' } });
  let s = st;
  while (legal(s).phase === 'bid') s = applyAction(s, anyAction(s, 1));
  const lead = legal(s).seat;
  s = applyAction(s, { t: 'play', seat: lead, card: s.hands[lead][0] });
  const next = legal(s).seat;
  assert.deepEqual(legal(s).plays.slice().sort(), s.hands[next].slice().sort(), 'alle Karten erlaubt');
  const num = (seat, suit, v) => ({ seat, card: suit + v, eff: { k: 'num', suit, val: v * 4 } });
  assert.equal(trickWinner([num(0, 'b', 7), num(1, 'r', 7), num(2, 'g', 5)], null, 'einfarbig'), 0);
  assert.equal(trickWinner([num(0, 'b', 2), num(1, 'r', 9), num(2, 'g', 5)], null, 'einfarbig'), 1);
  assert.equal(trickWinner([num(0, 'b', 13), { seat: 1, card: 'Z2', eff: { k: 'wiz' } }, num(2, 'g', 13)], null, 'einfarbig'), 1);
  assert.equal(trickWinner([{ seat: 0, card: 'N1', eff: { k: 'narr' } }, num(1, 'r', 2), { seat: 2, card: 'N3', eff: { k: 'narr' } }], null, 'einfarbig'), 1);
  assert.equal(trickWinner([{ seat: 2, card: 'N3', eff: { k: 'narr' } }, { seat: 0, card: 'N1', eff: { k: 'narr' } }], null, 'einfarbig'), 2);
});

test('Hellsehen: nur Runde 1 wird blind gespielt', () => {
  let s = createGame({ seed: 12, players: P(4), options: { edition: 'klassik', variant: 'hellsehen' } });
  assert.equal(s.blind, true);
  while (s.round === 1) s = applyAction(s, anyAction(s, 2));
  assert.equal(s.blind, false);
});

// ---------- Paket 2: Zeitstrafen ----------
test('Zugzeit mit Punktabzug: late zählt pro Runde, Abzug = late × Punkte', () => {
  const opts = { bid: 'free', timer: { sec: 30, mode: 'penalty', pen: 10 } };
  let s = fixed(3, [['b1'], ['b2'], ['b3']], ['g7', ...rest('b1', 'b2', 'b3', 'g7')], { dealer: 0, opts });
  s = act(s, { t: 'bid', seat: 1, n: 0, late: 1 });
  assert.deepEqual(s.pen, [0, 1, 0], 'laufender Abzug sichtbar');
  s = act(s, { t: 'bid', seat: 2, n: 1, auto: true });
  s = act(s, { t: 'bid', seat: 0, n: 0 });
  s = act(s, { t: 'play', seat: 1, card: 'b2', late: 2 });
  s = act(s, { t: 'play', seat: 2, card: 'b3' });
  s = act(s, { t: 'play', seat: 0, card: 'b1' });
  const h = s.history[0];
  assert.deepEqual(h.pen, [0, 3, 0]);
  assert.equal(h.penPts, 10);
  assert.deepEqual(h.delta, [20, -10, 30]);
  assert.deepEqual(s.pen, [0, 0, 0], 'neue Runde ohne Abzug');
});

test('Zugzeit „Computer spielt“: late wird nicht abgezogen; ungültige late-Werte werden abgelehnt', () => {
  let s = fixed(3, [['b1'], ['b2'], ['b3']], ['g7', ...rest('b1', 'b2', 'b3', 'g7')], { dealer: 0, opts: { bid: 'free', timer: { sec: 30, mode: 'auto', pen: 10 } } });
  for (const late of [-1, 1.5, 100, '2']) assert.throws(() => act(s, { t: 'bid', seat: 1, n: 0, late }), /Zeit/);
  s = act(s, { t: 'bid', seat: 1, n: 0, late: 2 });
  s = act(s, { t: 'bid', seat: 2, n: 1 });
  s = act(s, { t: 'bid', seat: 0, n: 0 });
  s = playRound(s, [[1, 'b2'], [2, 'b3'], [0, 'b1']]);
  assert.deepEqual(s.history[0].delta, [20, 20, 30]);
  assert.equal(s.history[0].penPts, 0);
});
