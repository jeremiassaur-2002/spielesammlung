import test from 'node:test';
import assert from 'node:assert/strict';
import { isSkip, isJoker, numOf, handPoints } from '../src/phasen/cards.js';
import { play, next, goals, floorOf, skippable } from '../src/phasen/engine.js';
import { normalize, chips, DEFAULTS } from '../src/phasen/config.js';
import { cards, dice, game, table, run, allCards } from './phasen-helpers.js';

const rnd = dice(3);
const wrong = (f, re) => assert.throws(f, (e) => e.constructor.name === 'Wrong' && re.test(e.message));
const FULL = Array.from({ length: 108 }, (_, i) => i).join();

test('Einstellungen: Vorgaben, fremder Inhalt, Kurzform', () => {
  assert.deepEqual(normalize(null), DEFAULTS);
  assert.deepEqual(normalize({ mode: 'x', length: 99, order: 7, swap: 'ja', skip: {}, hint: 0, timer: -1 }), DEFAULTS);
  assert.equal(DEFAULTS.order, 'fest'); assert.equal(DEFAULTS.swap, false); assert.equal(DEFAULTS.skip, 'wahl'); assert.equal(DEFAULTS.hint, true);
  assert.equal(normalize({ mode: 'punkte', order: 'frei' }).order, 'fest');
  assert.deepEqual(chips({}), ['10 Stockwerke', 'Aufgaben der Reihe nach']);
  assert.ok(chips({ mode: 'punkte', swap: true, skip: 'naechster', hint: false, timer: 30, length: 5 }).length === 5);
});

test('Austeilen: zehn Karten, keine doppelt, links vom Geber beginnt', () => {
  for (let n = 2; n <= 6; n++) {
    const s = game(n, {}, n);
    assert.ok(s.hands.every((h) => h.length === 10));
    assert.equal(allCards(s).join(), FULL);
    if (!isSkip(s.pile[0])) assert.equal(s.turn, (s.dealer + 1) % n);
  }
  // Liegt „Aussetzen“ offen, ist der Zweite dran
  let seen = 0;
  for (let k = 0; k < 200; k++) { const s = game(4, {}, k); if (isSkip(s.pile[0])) { seen++; assert.equal(s.turn, (s.dealer + 2) % 4); assert.ok(s.skip.every((x) => !x)); } }
  assert.ok(seen > 0);
});

test('Ziehen: Stapel oder Ablage, nur einmal, „Aussetzen“ nie', () => {
  const s = table(game(3), { hands: ['r1 r2', 'b1', 'g1'], top: 'g9 y7', step: 'draw' });
  wrong(() => play(s, 1, { t: 'draw', from: 'deck' }, rnd), /nicht dran/);
  wrong(() => play(s, 0, { t: 'drop', card: s.hands[0][0] }, rnd), /Zieh zuerst/);
  play(s, 0, { t: 'draw', from: 'pile' }, rnd);
  assert.equal(numOf(s.drawn), 7); assert.equal(s.hands[0].length, 3); assert.equal(s.pile.length, 1);
  wrong(() => play(s, 0, { t: 'draw', from: 'deck' }, rnd), /schon gezogen/);
  play(s, 0, { t: 'drop', card: s.hands[0][0] }, rnd);
  assert.equal(s.turn, 1);
  const k = table(game(3), { hands: ['r1 r2', 'b1', 'g1'], top: 'g9 K', step: 'draw' });
  wrong(() => play(k, 0, { t: 'draw', from: 'pile' }, rnd), /Aussetzen/);
  const j = table(game(3), { hands: ['r1 r2', 'b1', 'g1'], top: 'g9 J', step: 'draw' });
  play(j, 0, { t: 'draw', from: 'pile' }, rnd);
  assert.ok(isJoker(j.drawn));
});

test('Auslegen: eigene Karten, richtige Aufgabe, nur einmal je Runde', () => {
  const s = table(game(2), { hands: ['r5 b5 g5 r9 b9 J y1', 'r1 r2 r3'] });
  const [h] = s.hands;
  wrong(() => play(s, 0, { t: 'lay', task: 1, cards: h.slice(0, 6) }, rnd), /nicht dran/);
  wrong(() => play(s, 0, { t: 'lay', task: 0, cards: h.slice(0, 5) }, rnd), /passt noch nicht/);
  wrong(() => play(s, 0, { t: 'lay', task: 0, cards: [...h.slice(0, 5), s.hands[1][0]] }, rnd), /hast du nicht/);
  wrong(() => play(s, 0, { t: 'lay', task: 0 }, rnd), /hast du nicht/);
  play(s, 0, { t: 'lay', task: 0, cards: h.slice(0, 6) }, rnd);
  assert.equal(s.hands[0].length, 1); assert.equal(s.laid[0].melds.length, 2); assert.equal(s.turn, 0);
  wrong(() => play(s, 0, { t: 'lay', task: 0, cards: h.slice(0, 6) }, rnd), /schon ausgelegt/);
  play(s, 0, { t: 'drop', card: s.hands[0][0] }, rnd);
  assert.equal(s.phase, 'end'); assert.equal(s.out, 0);
  assert.deepEqual(s.points, [0, 15]); assert.deepEqual(s.done, [[0], []]);
});

test('Anlegen: erst nach der eigenen Auslage, überall, bis zur letzten Karte', () => {
  const laid = { 0: [0, [{ k: 'set', num: 5, cards: 'r5 b5 g5' }, { k: 'set', num: 9, cards: 'r9 b9 g9' }]], 1: [3, [{ k: 'run', from: 2, cards: 'r2 b3 g4 y5 r6 b7 g8' }]] };
  const s = table(game(3), { hands: ['y5 r1 J', 'b1', 'g1'], laid });
  const [y5, r1, J] = s.hands[0];
  wrong(() => play(s, 0, { t: 'hit', card: r1, seat: 0, meld: 0 }, rnd), /passt dort nicht/);
  wrong(() => play(s, 0, { t: 'hit', card: r1, seat: 2, meld: 0 }, rnd), /liegt nichts/);
  wrong(() => play(s, 0, { t: 'hit', card: r1, seat: 1, meld: 1 }, rnd), /liegt nichts/);
  play(s, 0, { t: 'hit', card: y5, seat: 0, meld: 0 }, rnd);
  play(s, 0, { t: 'hit', card: r1, seat: 1, meld: 0 }, rnd);
  assert.equal(s.laid[1].melds[0].from, 1);
  play(s, 0, { t: 'hit', card: J, seat: 1, meld: 0 }, rnd);
  assert.equal(s.laid[1].melds[0].cards.length, 9); assert.equal(s.phase, 'end'); assert.equal(s.out, 0);
  const t = table(game(3), { hands: ['r1 y1', 'b1', 'g1'], laid: { 1: laid[1] } });
  wrong(() => play(t, 0, { t: 'hit', card: t.hands[0][0], seat: 1, meld: 0 }, rnd), /selbst ausgelegt/);
});

test('Joker tauschen: nur wenn eingeschaltet und die Karte genau passt', () => {
  const lay = () => ({ hands: ['y5 r1 g8', 'b1', 'g1'], laid: { 0: [0, [{ k: 'set', num: 9, cards: 'r9 b9 g9' }, { k: 'set', num: 8, cards: 'r8 b8 J' }]], 1: [3, [{ k: 'run', from: 2, cards: 'r2 b3 g4 J r6 b7 g8' }]] } });
  const off = table(game(3), lay());
  wrong(() => play(off, 0, { t: 'swap', card: off.hands[0][0], seat: 1, meld: 0 }, rnd), /ausgeschaltet/);
  const s = table(game(3, { swap: true }), lay());
  const [y5, r1, g8] = s.hands[0];
  wrong(() => play(s, 0, { t: 'swap', card: r1, seat: 1, meld: 0 }, rnd), /kein Joker/);
  play(s, 0, { t: 'swap', card: y5, seat: 1, meld: 0 }, rnd);
  assert.equal(s.laid[1].melds[0].cards[3], y5); assert.equal(s.hands[0].filter(isJoker).length, 1); assert.equal(s.hands[0].length, 3);
  play(s, 0, { t: 'swap', card: g8, seat: 0, meld: 1 }, rnd);
  assert.equal(s.hands[0].filter(isJoker).length, 2);
  const u = table(game(3, { swap: true }), { hands: ['y5 r1', 'b1', 'g1'], laid: { 1: lay().laid[1] } });
  wrong(() => play(u, 0, { t: 'swap', card: u.hands[0][0], seat: 1, meld: 0 }, rnd), /selbst ausgelegt/);
});

test('Aussetzen: aussuchen, nicht doppelt, oder immer der Nächste', () => {
  const s = table(game(4), { hands: ['K K r1', 'b1 b2', 'g1 g2', 'y1 y2'] });
  const [K, K2] = s.hands[0];
  wrong(() => play(s, 0, { t: 'drop', card: K }, rnd), /Such aus/);
  wrong(() => play(s, 0, { t: 'drop', card: K, to: 0 }, rnd), /Such aus/);
  play(s, 0, { t: 'drop', card: K, to: 2 }, rnd);
  assert.equal(s.turn, 1); assert.deepEqual(skippable(s, 1), [0, 3]);
  play(s, 1, { t: 'draw', from: 'deck' }, rnd); play(s, 1, { t: 'drop', card: s.hands[1][0] }, rnd);
  assert.equal(s.turn, 3, 'Platz 2 setzt aus'); assert.ok(!s.skip[2]);
  const t = table(game(4, { skip: 'naechster' }), { hands: ['K r1', 'b1', 'g1', 'y1'] });
  play(t, 0, { t: 'drop', card: t.hands[0][0], to: 3 }, rnd);
  assert.equal(t.turn, 2); assert.ok(!t.skip[3]);
  const z = table(game(2), { hands: ['K r1', 'b1'] });
  play(z, 0, { t: 'drop', card: z.hands[0][0] }, rnd);
  assert.equal(z.turn, 0, 'zu zweit gleich noch einmal'); assert.equal(z.step, 'draw');
  const l = table(game(3), { hands: ['K', 'b1', 'g1'] });
  play(l, 0, { t: 'drop', card: l.hands[0][0] }, rnd);
  assert.equal(l.phase, 'end', 'als letzte Karte ohne Auswahl');
  assert.ok(K2 !== K);
});

test('Leerer Stapel: die Ablage wird gemischt, die oberste bleibt liegen', () => {
  const s = table(game(2), { hands: ['r1 r2', 'b1 b2'], top: 'r3 r4 r5', deck: '' });
  play(s, 0, { t: 'drop', card: s.hands[0][0] }, rnd);
  assert.equal(s.deck.length, 3); assert.equal(s.pile.length, 1); assert.equal(numOf(s.pile[0]), 1);
});

test('Aufgaben: der Reihe nach, frei oder alle zusammen', () => {
  const s = game(2); s.done = [[0, 1], []];
  assert.deepEqual(goals(s, 0), [2]); assert.equal(floorOf(s, 0), 3); assert.equal(floorOf(s, 1), 1);
  const f = game(2, { order: 'frei' }); f.done = [[0, 8], []];
  assert.deepEqual(goals(f, 0), [1, 2, 3, 4, 5, 6, 7, 9]);
  table(f, { hands: ['r1 b2 g3 y4 r5 b6 g7 y9', 'b1'] });
  play(f, 0, { t: 'lay', task: 3, cards: f.hands[0].slice(0, 7) }, rnd);
  assert.equal(f.laid[0].task, 3);
  const p = game(2, { mode: 'punkte', length: 5 }); p.round = 4;
  assert.deepEqual(goals(p, 1), [3]);
});

test('Ende: wenigste Punkte unter denen, die oben sind; bei Gleichstand, wer die Runde beendet', () => {
  const end = (points, laid) => {
    const s = game(3, { length: 5 }); s.done = s.done.map(() => [0, 1, 2, 3]); s.points = points;
    table(s, { hands: ['r1', '', ''], laid: Object.fromEntries(laid.map((i) => [i, [4, [{ k: 'run', from: 1, cards: 'r1 r2 r3 r4 r5 r6 r7 r8' }]]])) });
    s.hands[1] = []; s.hands[2] = [];
    play(s, 0, { t: 'drop', card: s.hands[0][0] }, rnd);
    return s;
  };
  assert.deepEqual(end([50, 20, 5], [0, 1]).winners, [1]);
  assert.deepEqual(end([20, 20, 5], [0, 1]).winners, [0]);
  assert.deepEqual(end([50, 20, 20], [0, 1, 2]).winners, [1, 2]);
  const n = end([0, 0, 0], [0]);
  assert.ok(n.final); next(n, rnd); assert.equal(n.round, 1); assert.deepEqual(n.done, [[], [], []]); assert.ok(!n.final);
  wrong(() => next(n, rnd), /läuft noch/);
});

test('Ganze Partien: Karten bleiben vollständig, Punkte stimmen, es endet immer', () => {
  const cfgs = [{}, { order: 'frei', swap: true }, { mode: 'punkte', length: 5, skip: 'naechster' }, { length: 5, swap: true }];
  for (let k = 0; k < 24; k++) {
    const n = 2 + (k % 5); const s = game(n, cfgs[k % 4], 100 + k, ['schwer', 'mittel', 'leicht', 'mittel', 'schwer', 'leicht'].slice(0, n));
    let round = 0;
    const { moves } = run(s, dice(k), { each: (x) => { if (x.round !== round) { round = x.round; } assert.equal(allCards(x).join(), FULL); } });
    assert.ok(s.winners.length > 0 && moves > 20);
    assert.ok(s.hands[s.out].length === 0);
    assert.deepEqual(s.points, s.history.reduce((a, h) => a.map((x, i) => x + h.got[i]), Array(n).fill(0)));
    assert.deepEqual(s.history[s.history.length - 1].got, s.hands.map(handPoints));
    if (cfgs[k % 4].mode === 'punkte') assert.equal(s.round, 5);
  }
});
