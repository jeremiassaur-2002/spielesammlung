import test from 'node:test';
import assert from 'node:assert/strict';
import { SUITS, deckFor } from '../src/cards.js';
import { createGame, applyAction, legal, setupRound, countCards } from '../src/engine.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Spieler ' + i, bot: false }));
const H = ['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'];

// Feste Hände, Geber 0 (Platz 1 spielt aus); trump wird die Trumpfkarte.
function fixed(hands, trump, opts = {}) {
  const s = createGame({ seed: 1, players: P(hands.length), options: { house: H, bid: 'free', ...opts } });
  s.dealer = 0;
  s.round = hands[0].length;
  const used = new Set([...hands.flat(), trump]);
  return setupRound(s, hands, [trump, ...deckFor('j30', H).filter((c) => !used.has(c))]);
}
function bidAll(s, bids) {
  while (legal(s).phase === 'bid') { const seat = legal(s).seat; s = applyAction(s, { t: 'bid', seat, n: bids[seat] }); }
  return s;
}
const play = (s, seat, card, x = {}) => applyAction(s, { t: 'play', seat, card, ...x });
const trickEvent = (s) => s.events.find((e) => e.e === 'trick');
const ready = (hands, trump = 'r9', opts) => bidAll(fixed(hands, trump, opts), hands.map(() => 0));

test('Eisblock: in diesem Stich zählt kein Trumpf', () => {
  let s = ready([['EIS', 'g1'], ['b5', 'g2'], ['r2', 'g3']]);
  s = play(play(play(s, 1, 'b5'), 2, 'r2'), 0, 'EIS');
  assert.deepEqual(s.tricks, [0, 1, 0]);
  assert.equal(trickEvent(s).eis, true);
  assert.equal(legal(s).seat, 1);
  let t = ready([['EIS', 'g1'], ['b5', 'g2'], ['r2', 'g3']]);
  t = play(play(play(t, 1, 'b5'), 2, 'r2'), 0, 'g1');
  assert.deepEqual(t.tricks, [0, 0, 1], 'ohne Eisblock sticht der Trumpf');
});

test('Kobold (6½): niedrigster Trumpf gewinnt, sonst die niedrigste ausgespielte Farbe', () => {
  const run = (cards, kob) => {
    let s = ready([['KOB', 'g1'], [cards[0], 'g2'], [cards[1], 'g3']]);
    s = play(play(play(s, 1, cards[0]), 2, cards[1]), 0, 'KOB', { suit: kob });
    assert.equal(trickEvent(s).kob, true);
    return s.tricks.indexOf(1);
  };
  assert.equal(run(['r5', 'r12'], 'b'), 1, 'niedrigster Trumpf r5');
  assert.equal(run(['r7', 'r12'], 'r'), 0, 'Kobold Rot 6½ ist der niedrigste Trumpf');
  assert.equal(run(['b9', 'b3'], 'g'), 2, 'ohne Trumpf: niedrigste Karte der ausgespielten Farbe');
  assert.equal(run(['b9', 'Z1'], 'b'), 2, 'Zauberer gewinnt wie immer');
  assert.equal(run(['b9', 'b6'], 'b'), 2, 'Blau 6 ist niedriger als 6½');
  assert.equal(run(['b9', 'b7'], 'b'), 0, '6½ ist niedriger als Blau 7');
});

test('Kobold mit Eisblock: kein Trumpf, niedrigste ausgespielte Farbe', () => {
  let s = ready([['EIS', 'g1'], ['b9', 'g2'], ['KOB', 'g3']]);
  s = play(play(play(s, 1, 'b9'), 2, 'KOB', { suit: 'r' }), 0, 'EIS');
  assert.deepEqual(s.tricks, [0, 1, 0]);
  let t = ready([['N1', 'g1'], ['b9', 'g2'], ['KOB', 'g3']]);
  t = play(play(play(t, 1, 'b9'), 2, 'KOB', { suit: 'r' }), 0, 'N1');
  assert.deepEqual(t.tricks, [0, 0, 1], 'ohne Eisblock: der Kobold ist der einzige Trumpf');
});

test('Kobold und Schatztruhe brauchen eine Farbe', () => {
  const s = ready([['KOB', 'SCH'], ['b9', 'g2'], ['b3', 'g3']]);
  let t = play(s, 1, 'b9');
  t = play(t, 2, 'b3');
  assert.equal(legal(t).needs.KOB, 'suit');
  assert.equal(legal(t).needs.SCH, 'suit');
  assert.throws(() => play(t, 0, 'KOB'));
});

test('Schatztruhe (11⅞): der Stich zählt doppelt', () => {
  let s = ready([['SCH', 'g1'], ['b5', 'g2'], ['b7', 'g3']]);
  s = play(play(play(s, 1, 'b5'), 2, 'b7'), 0, 'SCH', { suit: 'b' });
  assert.deepEqual(s.tricks, [2, 0, 0]);
  assert.equal(trickEvent(s).count, 2);
  let t = ready([['SCH', 'g1'], ['b12', 'g2'], ['b11', 'g3']]);
  t = play(play(play(t, 1, 'b12'), 2, 'b11'), 0, 'SCH', { suit: 'b' });
  assert.deepEqual(t.tricks, [0, 2, 0], 'Blau 12 schlägt 11⅞, 11⅞ schlägt Blau 11');
  let u = ready([['SCH', 'g1'], ['b5', 'g2'], ['BOM', 'g3']]);
  u = play(play(play(u, 1, 'b5'), 2, 'BOM'), 0, 'SCH', { suit: 'b' });
  assert.deepEqual(u.tricks, [0, 0, 0], 'Bombe: niemand bekommt den Stich');
  assert.equal(legal(u).seat, 0);
});

test('Schatztruhe: man darf einen Stich mehr ansagen', () => {
  const s = fixed([['g1', 'g4'], ['b5', 'g2'], ['b7', 'g3']], 'r9');
  assert.equal(legal(s).bid.max, 3);
  const t = fixed([['g1', 'g4'], ['b5', 'g2'], ['b7', 'g3']], 'r9', { house: ['EIS'] });
  assert.equal(legal(t).bid.max, 2, 'ohne Schatztruhe wie immer');
});

test('Elster: nimmt den Stich, ausspielen bleibt beim Gewinner', () => {
  const base = () => {
    let s = ready([['ELS', 'g1'], ['b5', 'g2'], ['b7', 'g3']]);
    return play(play(play(s, 1, 'b5'), 2, 'b7'), 0, 'ELS');
  };
  const s = base();
  assert.equal(s.phase, 'elster');
  assert.deepEqual(legal(s), { phase: 'elster', seat: 0, from: 2, count: 1 });
  assert.deepEqual(s.tricks, [0, 0, 0], 'vor der Entscheidung gehört der Stich noch niemandem');
  assert.throws(() => applyAction(s, { t: 'elster', seat: 2, take: true }));
  const took = applyAction(s, { t: 'elster', seat: 0, take: true });
  assert.deepEqual(took.tricks, [1, 0, 0]);
  assert.deepEqual(took.events.find((e) => e.e === 'elster'), { e: 'elster', seat: 0, take: true, from: 2, count: 1 });
  assert.equal(legal(took).phase, 'play');
  assert.equal(legal(took).seat, 2);
  assert.ok(['b5', 'b7', 'ELS'].every((c) => took.taken[0].includes(c)));
  const left = applyAction(base(), { t: 'elster', seat: 0, take: false });
  assert.deepEqual(left.tricks, [0, 0, 1]);
  assert.equal(legal(left).seat, 2);
});

test('Elster mit Schatztruhe nimmt zwei Stiche; mit Wolke ändert die Elster die Ansage', () => {
  let s = ready([['ELS', 'g1'], ['b5', 'g2'], ['SCH', 'g3']]);
  s = play(play(play(s, 1, 'b5'), 2, 'SCH', { suit: 'b' }), 0, 'ELS');
  assert.deepEqual(legal(s), { phase: 'elster', seat: 0, from: 2, count: 2 });
  s = applyAction(s, { t: 'elster', seat: 0, take: true });
  assert.deepEqual(s.tricks, [2, 0, 0]);
  let w = ready([['ELS', 'g1'], ['b5', 'g2'], ['WOL', 'g3']]);
  w = play(play(play(w, 1, 'b5'), 2, 'WOL', { suit: 'b' }), 0, 'ELS');
  w = applyAction(w, { t: 'elster', seat: 0, take: true });
  assert.equal(legal(w).phase, 'wolke');
  assert.equal(legal(w).seat, 0);
});

test('Elster: keine Wahl bei Bombe oder wenn sie selbst gewinnt; als Vampir-Kopie wirkt sie auch', () => {
  let s = ready([['ELS', 'g1'], ['b5', 'g2'], ['BOM', 'g3']]);
  s = play(play(play(s, 1, 'b5'), 2, 'BOM'), 0, 'ELS');
  assert.equal(s.phase, 'play');
  assert.equal(legal(s).seat, 1);
  let t = ready([['N2', 'g1'], ['ELS', 'g2'], ['N1', 'g3']]);
  t = play(play(play(t, 1, 'ELS'), 2, 'N1'), 0, 'N2');
  assert.equal(t.phase, 'play');
  assert.deepEqual(t.tricks, [0, 1, 0]);
  let v = ready([['VAM', 'g1'], ['b5', 'g2'], ['b7', 'g3']], 'ELS');
  assert.equal(v.trumpSuit, null);
  v = play(play(play(v, 1, 'b5'), 2, 'b7'), 0, 'VAM');
  assert.deepEqual(legal(v), { phase: 'elster', seat: 0, from: 2, count: 1 });
});

test('Dirigent: bestimmt, wer ausspielt – auch nach einer Bombe, nicht nach dem letzten Stich', () => {
  let s = ready([['DIR', 'g1'], ['b5', 'g2'], ['b7', 'g3']]);
  s = play(play(play(s, 1, 'b5'), 2, 'b7'), 0, 'DIR');
  assert.deepEqual(s.tricks, [0, 0, 1]);
  assert.deepEqual(legal(s), { phase: 'dirigent', seat: 0, lead: [0, 1, 2], winner: 2 });
  assert.throws(() => applyAction(s, { t: 'dirigent', seat: 0, lead: 3 }));
  const d = applyAction(s, { t: 'dirigent', seat: 0, lead: 1 });
  assert.deepEqual(d.events.find((e) => e.e === 'dirigent'), { e: 'dirigent', seat: 0, lead: 1 });
  assert.equal(legal(d).phase, 'play');
  assert.equal(legal(d).seat, 1);
  assert.equal(d.trick.leader, 1);
  let b = ready([['DIR', 'g1'], ['b5', 'g2'], ['BOM', 'g3']]);
  b = play(play(play(b, 1, 'b5'), 2, 'BOM'), 0, 'DIR');
  assert.equal(legal(b).phase, 'dirigent');
  let l = bidAll(fixed([['DIR'], ['b5'], ['b7']], 'r9'), [0, 0, 0]);
  l = play(play(play(l, 1, 'b5'), 2, 'b7'), 0, 'DIR');
  assert.equal(l.history.length, 1, 'nach dem letzten Stich ist die Runde vorbei');
});

test('Elster vor Dirigent im selben Stich', () => {
  let s = ready([['ELS', 'g1', 'g4'], ['b5', 'g2', 'g5'], ['b7', 'g3', 'g6'], ['DIR', 'g7', 'g8']]);
  s = play(play(play(play(s, 1, 'b5'), 2, 'b7'), 3, 'DIR'), 0, 'ELS');
  assert.equal(legal(s).phase, 'elster');
  s = applyAction(s, { t: 'elster', seat: 0, take: true });
  assert.equal(legal(s).phase, 'dirigent');
  assert.equal(legal(s).seat, 3);
  s = applyAction(s, { t: 'dirigent', seat: 3, lead: 3 });
  assert.equal(legal(s).seat, 3);
  assert.deepEqual(s.tricks, [1, 0, 0, 0]);
});

test('Schwur: doppelte Punkte im Plus und im Minus, Zugzeit-Abzug nicht', () => {
  const round = (bid0, late) => {
    let s = bidAll(fixed([['SWR'], ['b5'], ['b7']], 'r9', { timer: { sec: 15, mode: 'penalty', pen: 10 } }), [bid0, 1, 0]);
    s = play(play(s, 1, 'b5'), 2, 'b7');
    s = applyAction(s, { t: 'play', seat: 0, card: 'SWR', ...(late ? { late } : {}) });
    return s;
  };
  const a = round(0);
  assert.deepEqual(a.history[0].delta, [40, -10, -10]);
  assert.deepEqual(a.history[0].oath, [true, false, false]);
  assert.deepEqual(round(1).history[0].delta, [-20, -10, -10]);
  assert.deepEqual(round(0, 1).history[0].delta, [30, -10, -10]);
  let e = ready([['SWR', 'g1'], ['b5', 'g2'], ['b7', 'g3']]);
  e = play(play(play(e, 1, 'b5'), 2, 'b7'), 0, 'SWR');
  assert.ok(e.events.some((x) => x.e === 'oath' && x.seat === 0));
  assert.deepEqual(e.oath, [true, false, false]);
});

test('Trumpfkarte: Eisblock, Elster, Schwur, Dirigent ohne Trumpf; Kobold und Schatztruhe: der Geber wählt', () => {
  for (const c of ['EIS', 'ELS', 'SWR', 'DIR']) {
    const s = fixed([['g1'], ['b5'], ['b7']], c);
    assert.equal(s.phase, 'bid', c);
    assert.equal(s.trumpSuit, null, c);
  }
  for (const c of ['KOB', 'SCH']) {
    const s = fixed([['g1'], ['b5'], ['b7']], c);
    assert.deepEqual(legal(s), { phase: 'trump', seat: 0, allowNone: false }, c);
  }
});

test('Vampir kopiert den Kobold mit Farbe', () => {
  let s = fixed([['VAM', 'g1'], ['r7', 'g2'], ['r12', 'g3']], 'KOB');
  s = applyAction(s, { t: 'trump', seat: 0, suit: 'r' });
  s = bidAll(s, [0, 0, 0]);
  s = play(play(s, 1, 'r7'), 2, 'r12');
  assert.equal(legal(s).needs.VAM, 'suit');
  s = play(s, 0, 'VAM', { suit: 'r' });
  assert.deepEqual(s.tricks, [1, 0, 0]);
});

function anyAction(s, pick) {
  const L = legal(s);
  const seat = L.seat;
  switch (L.phase) {
    case 'trump': return { t: 'trump', seat, suit: SUITS[pick % 4] };
    case 'bid': { let n = pick % (L.bid.max + 1); if (n === L.bid.forbidden) n = n === 0 ? 1 : n - 1; return { t: 'bid', seat, n }; }
    case 'play': {
      const c = L.plays[pick % L.plays.length];
      const need = L.needs[c];
      return { t: 'play', seat, card: c, ...(need === 'suit' ? { suit: SUITS[pick % 4] } : {}), ...(need === 'mode' ? { mode: pick % 2 ? 'wiz' : 'narr' } : {}) };
    }
    case 'vtrump': return { t: 'vtrump', seat, suit: SUITS[pick % 4] };
    case 'vcopy': return { t: 'vcopy', seat, ...(L.need === 'suit' ? { suit: SUITS[pick % 4] } : { mode: 'wiz' }) };
    case 'pass': return { t: 'pass', seat, card: s.hands[seat][pick % s.hands[seat].length] };
    case 'hexe': return { t: 'hexe', seat, give: L.give[pick % L.give.length], take: L.take[pick % L.take.length] };
    case 'wolke': return { t: 'wolke', seat, d: L.wolke[pick % L.wolke.length] };
    case 'elster': return { t: 'elster', seat, take: pick % 2 === 0 };
    case 'dirigent': return { t: 'dirigent', seat, lead: L.lead[pick % L.lead.length] };
    default: throw new Error('no action in phase ' + L.phase);
  }
}

test('Zufällige Partien mit allen Hauskarten laufen regelgerecht durch', () => {
  const seen = new Set();
  for (let g = 0; g < 24; g++) {
    const n = 3 + (g % 4);
    let s = createGame({ seed: 100 + g, players: P(n), options: { house: H, edition: ['klassik', 'j20', 'j25', 'j30'][g % 4], variant: g % 8 === 4 ? 'hellsehen' : 'normal' } });
    const total = deckFor(s.opts.edition, H).length;
    let k = 0;
    while (s.phase !== 'over') {
      s = applyAction(s, anyAction(s, (g * 31 + k++ * 17) % 101));
      seen.add(s.phase);
      for (const e of s.events) seen.add(e.e);
      assert.equal(countCards(s), total);
      assert.ok(k < 20000);
    }
    const sumTricks = s.history.map((h) => h.tricks.reduce((a, b) => a + b, 0));
    assert.ok(sumTricks.every((x, r) => x <= (r + 1) * 2 + 2));
  }
  for (const x of ['elster', 'dirigent', 'oath']) assert.ok(seen.has(x), x);
});

test('±1-Regel mit Schatztruhe: verboten bleibt, was die Summe auf die Kartenzahl bringt', () => {
  let s = fixed([['g1', 'g4'], ['b5', 'g2'], ['b7', 'g3']], 'r9', { bid: 'pm1' });
  s = applyAction(s, { t: 'bid', seat: 1, n: 1 });
  s = applyAction(s, { t: 'bid', seat: 2, n: 0 });
  assert.equal(legal(s).seat, 0);
  assert.deepEqual(legal(s).bid, { max: 3, forbidden: 1 });
});
