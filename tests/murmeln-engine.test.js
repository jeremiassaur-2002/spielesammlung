// Vier Murmeln: Regeln.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RuleError } from '../src/partie.js';
import { create, act, openTubes, lines, looksRight, COLS, ROWS } from '../src/murmeln/engine.js';
import { normalize } from '../src/murmeln/config.js';

const two = [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Ben' }];
const game = (o = {}) => create({ players: two, first: 0, ...o });
// Ein Zug auf einer Kopie, wie bei der gemeinsamen Spielleitung.
const move = (s, seat, a) => { const c = structuredClone(s); act(c, seat, a); return c; };
// Spielt die Röhren der Reihe nach, abwechselnd ab dem, der dran ist.
const play = (s, cols) => { for (const c of cols) s = move(s, s.turn, { t: 'drop', col: c }); return s; };
const seq = (text) => Array.from(text, (x) => Number(x) - 1);

test('Sieben Röhren mit je sechs Plätzen, und Murmeln fallen nach unten', () => {
  let s = game();
  assert.equal(COLS, 7); assert.equal(ROWS, 6);
  s = play(s, [3, 3, 2]);
  assert.deepEqual(s.tubes[3], [0, 1]);
  assert.deepEqual(s.tubes[2], [0]);
  assert.deepEqual(s.last, { col: 2, row: 0, seat: 0 });
});

test('Es geht abwechselnd, und wer nicht dran ist, wird abgelehnt', () => {
  const s = game();
  assert.equal(s.turn, 0);
  assert.throws(() => move(s, 1, { t: 'drop', col: 0 }), RuleError);
  assert.equal(move(s, 0, { t: 'drop', col: 0 }).turn, 1);
});

test('In eine volle Röhre passt nichts mehr', () => {
  const s = play(game(), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(openTubes(s), [1, 2, 3, 4, 5, 6]);
  assert.throws(() => move(s, s.turn, { t: 'drop', col: 0 }), RuleError);
});

test('Unsinnige Röhren und unbekannte Züge werden abgelehnt', () => {
  const s = game();
  for (const col of [-1, 7, 1.5, '3', null, undefined, NaN, {}]) assert.throws(() => move(s, 0, { t: 'drop', col }), RuleError);
  for (const a of [null, {}, { t: 'win' }, { t: 'constructor' }, { t: 'next' }]) assert.throws(() => move(s, 0, a), RuleError);
});

for (const [name, moves, cells] of [
  ['senkrecht', '1212121', [[0, 0], [0, 1], [0, 2], [0, 3]]],
  ['waagerecht', '1122334', [[0, 0], [1, 0], [2, 0], [3, 0]]],
  ['schräg nach oben', '12233434464', [[0, 0], [1, 1], [2, 2], [3, 3]]],
  ['schräg nach unten', '76655454424', [[3, 3], [4, 2], [5, 1], [6, 0]]],
]) {
  test(`Vier in einer Reihe gewinnen: ${name}`, () => {
    const s = play(game(), seq(moves));
    assert.equal(s.phase, 'end');
    assert.equal(s.winner, 0);
    assert.deepEqual(s.line, cells);
    assert.deepEqual(s.score, [1, 0]);
    assert.equal(s.turn, null);
    assert.throws(() => move(s, 1, { t: 'drop', col: 6 }), RuleError);
  });
}

test('Schließt eine Murmel mehrere Reihen, leuchten alle Murmeln, jede einmal', () => {
  // Unten liegen links und rechts je drei rote, die mittlere verbindet sie zu sieben.
  const tubes = [[0], [0], [0], [0], [0], [0], [0]];
  assert.equal(lines(tubes, 3, 0).length, 7);
  // Waagerecht und senkrecht zugleich
  const cross = [[0], [0], [0], [0, 0, 0, 0], [], [], []];
  assert.equal(lines(cross, 3, 3).length, 4);
  assert.equal(lines([[1, 1, 1, 0], [1, 1, 1, 0], [1, 1, 1, 0], [0, 0, 0, 0], [], [], []], 3, 3).length, 7);
  assert.equal(lines([[0], [0], [0], [], [], [], []], 2, 0).length, 0);
});

test('Volles Brett ohne Reihe ist unentschieden', () => {
  const s = play(game(), DRAW);
  assert.equal(s.phase, 'end');
  assert.equal(s.winner, null);
  assert.deepEqual(s.score, [0, 0]);
  assert.equal(s.draws, 1);
  assert.deepEqual(s.line, []);
});

test('Nächste Runde: leeres Brett, der andere fängt an, Punkte bleiben', () => {
  let s = play(game(), seq('1212121'));
  s = move(s, 1, { t: 'next' });
  assert.equal(s.round, 2); assert.equal(s.phase, 'play');
  assert.equal(s.turn, 1); assert.deepEqual(s.score, [1, 0]);
  assert.ok(s.tubes.every((t) => t.length === 0));
  assert.equal(s.last, null); assert.deepEqual(s.line, []);
  s = play(s, seq('1212121'));
  assert.deepEqual(s.score, [1, 1]);
  assert.equal(move(s, 0, { t: 'next' }).turn, 0);
});

test('Nur die ersten zwei Plätze spielen, wer zuschaut, kann nichts auslösen', () => {
  let s = create({ players: [...two, { id: 'c', name: 'Cleo' }], first: 0 });
  assert.deepEqual(s.players, [{ name: 'Anna', bot: false }, { name: 'Ben', bot: false }]);
  s = play(s, seq('1212121'));
  for (const seat of [2, -1]) assert.throws(() => move(s, seat, { t: 'next' }), RuleError);
  // Spielen zwei Computer, darf sie jemand vom Rand weiterspielen lassen.
  const bots = two.map((p) => ({ ...p, bot: true }));
  s = play(create({ players: [...bots, { id: 'c', name: 'Cleo' }], first: 0 }), seq('1212121'));
  assert.equal(move(s, 2, { t: 'next' }).round, 2);
});

// ---------- Tipps ----------
test('Tipps sind anfangs aus', () => {
  assert.equal(normalize({}).tips, 'aus');
  assert.equal(normalize(null).tips, 'aus');
  for (const tips of ['viele', 3, null, 'constructor']) assert.equal(normalize({ tips }).tips, 'aus');
  assert.throws(() => move(game(), 0, { t: 'tip' }), RuleError);
});

test('Drei Tipps pro Runde und Spieler, in der nächsten Runde wieder drei', () => {
  let s = game({ cfg: { tips: 'drei' } });
  assert.deepEqual(s.hints, [3, 3]);
  s = move(s, 0, { t: 'tip' });
  assert.deepEqual(s.hints, [2, 3]);
  assert.equal(s.hint, 0);
  assert.throws(() => move(s, 0, { t: 'tip' }), RuleError, 'derselbe Tipp kostet nicht zweimal');
  assert.throws(() => move(s, 1, { t: 'tip' }), RuleError, 'nur wer dran ist');
  s = play(s, [3]);
  assert.equal(s.hint, null);
  for (let i = 0; i < 2; i++) { s = play(s, [6]); s = move(s, 0, { t: 'tip' }); s = play(s, [i]); }
  assert.deepEqual(s.hints, [0, 3]);
  s = play(s, [6]);
  assert.throws(() => move(s, 0, { t: 'tip' }), RuleError);
  s = play(s, [5, 6]);
  assert.equal(s.winner, 1);
  assert.deepEqual(move(s, 0, { t: 'next' }).hints, [3, 3]);
});

test('Bei „immer“ gibt es beliebig viele Tipps', () => {
  let s = game({ cfg: { tips: 'immer' } });
  for (const c of [0, 1, 0, 1, 2, 3, 2, 3, 5, 6]) { s = move(s, s.turn, { t: 'tip' }); s = play(s, [c]); }
  assert.equal(s.hints, null);
});

test('Ein Stand aus dem Netz wird geprüft, bevor er gezeichnet wird', () => {
  const v = JSON.parse(JSON.stringify(play(game({ cfg: { tips: 'drei' } }), [3, 3, 4])));
  assert.ok(looksRight(v));
  assert.ok(looksRight(JSON.parse(JSON.stringify(play(game(), seq('1212121'))))));
  for (const bad of [{ tubes: null }, { tubes: [[0]] }, { tubes: [[2], [], [], [], [], [], []] }, { tubes: [[0, 0, 0, 0, 0, 0, 0], [], [], [], [], [], []] },
    { turn: 2 }, { turn: null }, { players: [] }, { players: [{ name: 1 }, { name: 'b' }] }, { phase: '<b>' }, { score: ['<b>', 1] }, { line: [[9, 9]] }, { line: 'x' },
    { last: { col: 9, row: 0, seat: 0 } }, { hint: 2 }, { hint: '<b>' }, { hints: 'viele' }, { winner: 7 }, { round: '1' }, { cfg: null }, { cfg: { tips: '<b>' } }]) {
    assert.ok(!looksRight({ ...v, ...bad }), JSON.stringify(bad));
  }
  for (const junk of [null, 5, 'x', [], {}]) assert.ok(!looksRight(junk));
});

// Ein volles Brett ohne vier in einer Reihe (Züge als Röhren ab 0).
const DRAW = [0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 2, 3, 2, 3, 3, 2, 3, 2, 2, 3, 2, 3, 4, 5, 4, 5, 5, 4, 5, 4, 4, 5, 4, 5, 6, 6, 6, 6, 6, 6];
