import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, applyAction, legal, slotFor, setupRound, xTrickWinner, returnOptions, roundPoints, winnersOf,
  baseFor, chipPoints, SUPPLY,
} from '../src/extreme.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'S' + i }));
// Seed n−1 → Geber ist der letzte Platz, Platz 0 beginnt.
const game = (n = 3, options = {}, seed = n - 1) => createGame({ seed, players: P(n), options: { game: 'extreme', ...options } });
const act = (s, a) => applyAction(s, a);
const pred = (s, seat, take = {}, steal = [], extra = {}) => act(s, { t: 'predict', seat, take, steal, ...extra });
const chips = (o = {}) => ({ y: 0, b: 0, p: 0, g: 0, r: 0, w: 0, k: 0, ...o });
const play = (s, seat, card) => act(s, { t: 'play', seat, card });

test('Aufbau: 3/4/5 Personen, je 15 Karten, alle verschieden, Vorrat voll, links vom Geber beginnt', () => {
  for (const [n, k, rounds] of [[3, 9, 6], [4, 12, 4], [5, 15, 5]]) {
    const s = game(n);
    assert.equal(s.kind, 'extreme');
    assert.equal(s.maxValue, k);
    assert.equal(s.numRounds, rounds);
    assert.ok(s.hands.every((h) => h.length === 15));
    assert.equal(new Set(s.hands.flat()).size, 15 * n);
    assert.deepEqual(s.supply, SUPPLY);
    assert.deepEqual(SUPPLY, { y: 3, b: 3, p: 3, g: 3, r: 5, w: 4, k: 6 });
    assert.equal(s.phase, 'predict');
    assert.equal(s.dealer, n - 1);
    assert.equal(legal(s).seat, 0);
    assert.equal(slotFor(s, 0), 0);
    assert.equal(slotFor(s, 1), null);
    assert.equal(s.trumpSuit, 'r');
  }
  assert.throws(() => createGame({ seed: 1, players: P(6), options: { game: 'extreme' } }), /3 bis 5/);
});

test('Vorhersage reihum, Chips kommen aus dem Vorrat, danach spielt links vom Geber aus', () => {
  let s = game(3);
  s = pred(s, 0, { b: 2, r: 1 });
  assert.equal(legal(s).seat, 1);
  assert.deepEqual(s.chips[0], chips({ b: 2, r: 1 }));
  assert.equal(s.supply.b, 1);
  assert.equal(s.supply.r, 4);
  assert.deepEqual(s.events[0], { e: 'predict', seat: 0, take: { y: 0, b: 2, p: 0, g: 0, r: 1 }, steal: [], magician: false });
  assert.throws(() => pred(s, 1, { b: 2 }), /Vorrat/);
  assert.throws(() => pred(s, 1, { x: 1 }), /Ungültige Chips/);
  s = pred(s, 1);
  s = pred(s, 2, { y: 1 });
  assert.equal(s.phase, 'play');
  assert.equal(legal(s).seat, 0);
  assert.throws(() => pred(s, 0, { g: 1 }), /keine Vorhersage/);
});

test('Schwarzer Magier: nur einer pro Runde und ohne Chips', () => {
  let s = game(3);
  assert.equal(legal(s).magicianFree, true);
  assert.throws(() => pred(s, 0, { b: 1 }, [], { magician: true }), /keine Chips/);
  s = act(s, { t: 'predict', seat: 0, magician: true });
  assert.equal(s.magician, 0);
  assert.equal(legal(s).magicianFree, false);
  assert.equal(s.events[0].magician, true);
  assert.throws(() => act(s, { t: 'predict', seat: 1, magician: true }), /schon vergeben/);
});

test('Leere Farbe: vom Mitspieler nehmen, der bekommt Weiß; ohne Weiß nicht erhältlich', () => {
  let s = game(5);
  assert.throws(() => pred(s, 0, {}, [['y', 1]]), /erst, wenn die Farbe im Vorrat leer/);
  s = pred(s, 0, { b: 3 });
  assert.deepEqual(legal(s).steal.b, [0]);
  assert.throws(() => pred(s, 1, {}, [['b', 2]]), /keinen solchen Chip/);
  assert.throws(() => pred(s, 1, {}, [['b', 1]]), /Ungültiges Nehmen/);
  s = pred(s, 1, {}, [['b', 0], ['b', 0]]);
  assert.deepEqual(s.chips[1], chips({ b: 2 }));
  assert.deepEqual(s.chips[0], chips({ b: 1, w: 2 }));
  assert.equal(s.supply.w, 2);
  assert.deepEqual(s.events[0].steal, [['b', 0], ['b', 0]]);
  s = pred(s, 2, {}, [['b', 0], ['b', 1]]);
  assert.deepEqual(s.chips[0], chips({ w: 3 }));
  assert.deepEqual(s.chips[1], chips({ b: 1, w: 1 }));
  assert.equal(s.supply.w, 0);
  assert.deepEqual(legal(s).steal.b, []);
  assert.throws(() => pred(s, 3, {}, [['b', 1]]), /nicht mehr erhältlich/);
  s = pred(s, 3);
  assert.equal(legal(s).seat, 4);
});

test('Stichgewinner: höchste rote Karte, sonst höchste der ausgespielten Farbe', () => {
  const W = (...cards) => xTrickWinner(cards.map((card, seat) => ({ seat, card })));
  assert.equal(W('b5', 'b9', 'y12'), 1);
  assert.equal(W('b5', 'r1', 'r3'), 2);
  assert.equal(W('r2', 'b9', 'r1'), 0);
  assert.equal(W('g2', 'p9', 'y9'), 0);
  assert.equal(W('p7', 'p15', 'r1', 'p14'), 2);
});

test('Bedienpflicht: angespielte Farbe bedienen, sonst beliebig', () => {
  let s = setupRound(game(3), [['b5', 'y3'], ['b9', 'g1'], ['y12', 'r1']]);
  s = pred(pred(pred(s, 0), 1), 2);
  assert.deepEqual(legal(s).plays.slice().sort(), ['b5', 'y3']);
  s = play(s, 0, 'b5');
  assert.deepEqual(legal(s).plays, ['b9']);
  assert.throws(() => play(s, 1, 'g1'), /nicht spielen/);
  s = play(s, 1, 'b9');
  assert.deepEqual(legal(s).plays.slice().sort(), ['r1', 'y12']);
});

test('Rückgabe automatisch bei einer Möglichkeit, sonst Schwarz; Gewinner spielt aus; Rundenwertung', () => {
  let s = setupRound(game(3), [['b9', 'y3'], ['b5', 'g1'], ['y12', 'r1']]);
  s = pred(s, 0, { b: 1 });
  s = pred(pred(s, 1), 2);
  s = play(play(play(s, 0, 'b9'), 1, 'b5'), 2, 'y12');
  const t = s.events.find((e) => e.e === 'trick');
  assert.equal(t.winner, 0);
  assert.equal(t.ret, 'b');
  assert.equal(t.choose, false);
  assert.deepEqual(s.chips[0], chips());
  assert.equal(legal(s).seat, 0);
  s = play(play(play(s, 0, 'y3'), 1, 'g1'), 2, 'r1');
  const t2 = s.events.find((e) => e.e === 'trick');
  assert.equal(t2.winner, 2);
  assert.equal(t2.black, true);
  const h = s.history[0];
  assert.deepEqual(h.chips[2], chips({ k: 1 }));
  assert.deepEqual(h.points, [0, 0, 3]);
  assert.deepEqual(h.won, [1, 0, 1]);
  assert.deepEqual(s.scores, [0, 0, 3]);
  assert.ok(s.events.some((e) => e.e === 'roundEnd'));
});

test('Schwarz-Vorrat leer: dann passiert nichts', () => {
  let s = setupRound(game(3), [['b9'], ['b5'], ['b1']]);
  s = pred(pred(pred(s, 0), 1), 2);
  s.supply.k = 0;
  s = play(play(play(s, 0, 'b9'), 1, 'b5'), 2, 'b1');
  const t = s.events.find((e) => e.e === 'trick');
  assert.equal(t.black, false);
  assert.equal(t.none, true);
  assert.deepEqual(s.history[0].points, [0, 0, 0]);
});

test('Rückgabe mit Wahl: ausgespielte Farbe oder Rot (gestochen) oder Weiß', () => {
  assert.deepEqual(returnOptions(chips({ b: 1, r: 1, w: 1 }), 'b', 'r5'), ['b', 'r', 'w']);
  assert.deepEqual(returnOptions(chips({ b: 1, r: 1 }), 'b', 'b9'), ['b']);
  assert.deepEqual(returnOptions(chips({ w: 1 }), 'g', 'g3'), ['w']);
  assert.deepEqual(returnOptions(chips({ r: 2 }), 'r', 'r9'), ['r']);
  assert.deepEqual(returnOptions(chips({ k: 2 }), 'b', 'b1'), []);
  let s = setupRound(game(3), [['b3', 'y1'], ['b9', 'y2'], ['r2', 'y3']]);
  s = pred(pred(s, 0), 1);
  s = pred(s, 2, { b: 1, r: 1 });
  s = play(play(play(s, 0, 'b3'), 1, 'b9'), 2, 'r2');
  assert.equal(s.phase, 'return');
  assert.deepEqual(legal(s), { phase: 'return', seat: 2, options: ['b', 'r'] });
  assert.equal(s.events.find((e) => e.e === 'trick').choose, true);
  assert.equal(slotFor(s, 2), s.actionCount);
  assert.throws(() => act(s, { t: 'return', seat: 2, chip: 'w' }), /nicht zurückgeben/);
  s = act(s, { t: 'return', seat: 2, chip: 'r' });
  assert.deepEqual(s.events[0], { e: 'return', seat: 2, chip: 'r' });
  assert.deepEqual(s.chips[2], chips({ b: 1 }));
  assert.equal(legal(s).seat, 2);
  s = play(play(play(s, 2, 'y3'), 0, 'y1'), 1, 'y2');
  assert.deepEqual(s.history[0].points, [0, 0, 5]);
});

test('Magier: gewonnene Stiche ohne Strafchip; Wertung Grundwert minus schwarze Chips der anderen, mindestens 0', () => {
  let s = setupRound(game(3), [['b9', 'y1'], ['b2', 'y2'], ['b3', 'y3']]);
  s = act(s, { t: 'predict', seat: 0, magician: true });
  s = pred(pred(s, 1), 2);
  s = play(play(play(s, 0, 'b9'), 1, 'b2'), 2, 'b3');
  const t = s.events.find((e) => e.e === 'trick');
  assert.equal(t.black, false);
  assert.equal(t.mag, true);
  assert.equal(s.supply.k, 6);
  assert.equal(legal(s).seat, 0);
  s = play(play(play(s, 0, 'y1'), 1, 'y2'), 2, 'y3');
  assert.deepEqual(s.history[0].points, [4 - 1, 0, 3]);
  assert.equal(s.history[0].magician, 0);
  assert.equal(s.history[0].base, 4);
  assert.deepEqual(roundPoints([chips(), chips({ k: 5 }), chips()], 0, 4), [0, 15, 0]);
  assert.deepEqual(roundPoints([chips({ k: 1 }), chips({ k: 2 }), chips({ k: 1 })], 0, 5), [3 + 2, 6, 3]);
  assert.equal(chipPoints(chips({ y: 1, b: 1, r: 1, w: 1, k: 1 })), 2 + 2 + 2 + 4 + 3);
});

test('Zeitstrafe: Überschreitungen zählen, am Rundenende Strafpunkte (nur im Modus Strafpunkte)', () => {
  let s = setupRound(game(3, { timer: { sec: 30, mode: 'penalty', pen: 3 } }), [['b1'], ['b2'], ['b3']]);
  assert.throws(() => pred(s, 0, {}, [], { late: -1 }), /Zeitüberschreitung/);
  s = pred(s, 0, {}, [], { late: 2 });
  assert.deepEqual(s.events[0], { e: 'late', seat: 0, n: 2 });
  assert.equal(s.pen[0], 2);
  s = pred(pred(s, 1), 2);
  s = play(play(play(s, 0, 'b1'), 1, 'b2'), 2, 'b3');
  assert.deepEqual(s.history[0].points, [6, 0, 3]);
  assert.equal(s.history[0].penPts, 3);
  let a = setupRound(game(3, { timer: { sec: 30, mode: 'auto' } }), [['b1'], ['b2'], ['b3']]);
  a = pred(a, 0, {}, [], { late: 1 });
  a = pred(pred(a, 1), 2);
  a = play(play(play(a, 0, 'b1'), 1, 'b2'), 2, 'b3');
  assert.deepEqual(a.history[0].points, [0, 0, 3]);
});

// Einfacher Durchlauf: nichts vorhersagen, erste erlaubte Karte, erste Rückgabe-Möglichkeit.
function autoplay(s) {
  let steps = 0;
  while (s.phase !== 'over' && steps++ < 5000) {
    const L = legal(s);
    if (L.phase === 'predict') s = pred(s, L.seat);
    else if (L.phase === 'play') s = play(s, L.seat, L.plays[0]);
    else s = act(s, { t: 'return', seat: L.seat, chip: L.options[0] });
  }
  return s;
}

test('Rundenwechsel, ganze Partie und Spielende', () => {
  let s = setupRound(game(3), [['b9'], ['b5'], ['b1']]);
  s = pred(pred(pred(s, 0), 1), 2);
  s = play(play(play(s, 0, 'b9'), 1, 'b5'), 2, 'b1');
  assert.equal(s.round, 2);
  assert.equal(s.dealer, 0);
  assert.equal(legal(s).seat, 1);
  assert.deepEqual(s.supply, SUPPLY);
  assert.ok(s.chips.every((c) => chipPoints(c) === 0));
  assert.equal(s.magician, null);
  assert.ok(s.hands.every((h) => h.length === 15));
  const end = autoplay(game(4));
  assert.equal(end.phase, 'over');
  assert.equal(end.history.length, 4);
  const sums = end.history.reduce((acc, h) => acc.map((x, i) => x + h.points[i]), [0, 0, 0, 0]);
  assert.deepEqual(end.scores, sums);
  assert.deepEqual(end.history[3].totals, end.scores);
  const over = end.events.find((e) => e.e === 'gameOver');
  assert.deepEqual(over.winners, winnersOf(end.scores));
  assert.deepEqual(winnersOf([7, 3, 3, 9]), [1, 2]);
});

test('Lange Partie: 8/10 Runden, Grundwert 5 ab der zweiten Hälfte', () => {
  const s = game(4, { xLong: true });
  assert.equal(s.numRounds, 8);
  assert.equal(baseFor(s), 4);
  assert.equal(baseFor({ ...s, round: 4 }), 4);
  assert.equal(baseFor({ ...s, round: 5 }), 5);
  assert.equal(game(5, { xLong: true }).numRounds, 10);
  assert.equal(baseFor(game(4, { xBase: 5 })), 5);
  assert.equal(game(3, { xLong: true }).numRounds, 6);
});

test('Deterministisch: gleiche Aktionen, gleicher Zustand', () => {
  assert.deepEqual(autoplay(game(5, {}, 99)), autoplay(game(5, {}, 99)));
});

test('legal bleibt robust, wenn niemand am Zug ist (Ansicht des letzten Stichs am Spielende)', () => {
  let s = game(3);
  s = { ...s, phase: 'play', turn: null };
  assert.doesNotThrow(() => legal(s));
  assert.deepEqual(legal(s).plays, []);
});
