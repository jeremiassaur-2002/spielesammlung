// Vier Murmeln: Regeln.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, openTubes, lines, viewFor, looksRight, RuleError, COLS, ROWS } from '../src/murmeln/engine.js';
import { normalize } from '../src/murmeln/config.js';

const two = [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Ben' }];
const game = (o = {}) => createGame({ players: two, first: 0, ...o });
// Spielt die Röhren der Reihe nach, abwechselnd ab dem, der dran ist.
const play = (s, cols) => { for (const c of cols) s = applyAction(s, { t: 'drop', seat: s.turn, col: c }); return s; };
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
  assert.throws(() => applyAction(s, { t: 'drop', seat: 1, col: 0 }), RuleError);
  assert.equal(applyAction(s, { t: 'drop', seat: 0, col: 0 }).turn, 1);
});

test('In eine volle Röhre passt nichts mehr', () => {
  const s = play(game(), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(openTubes(s), [1, 2, 3, 4, 5, 6]);
  assert.throws(() => applyAction(s, { t: 'drop', seat: s.turn, col: 0 }), RuleError);
});

test('Unsinnige Röhren und unbekannte Züge werden abgelehnt, der Stand bleibt', () => {
  const s = game();
  const before = JSON.stringify(s);
  for (const col of [-1, 7, 1.5, '3', null, undefined, NaN, {}]) assert.throws(() => applyAction(s, { t: 'drop', seat: 0, col }), RuleError);
  for (const a of [null, {}, { t: 'win', seat: 0 }, { t: 'constructor', seat: 0 }, { t: 'next', seat: 0 }]) assert.throws(() => applyAction(s, a), RuleError);
  assert.equal(JSON.stringify(s), before);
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
    assert.throws(() => applyAction(s, { t: 'drop', seat: 1, col: 6 }), RuleError);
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
  s = applyAction(s, { t: 'next', seat: 1 });
  assert.equal(s.round, 2); assert.equal(s.phase, 'play');
  assert.equal(s.turn, 1); assert.deepEqual(s.score, [1, 0]);
  assert.ok(s.tubes.every((t) => t.length === 0));
  assert.equal(s.last, null); assert.deepEqual(s.line, []);
  s = play(s, seq('1212121'));
  assert.deepEqual(s.score, [1, 1]);
  assert.equal(applyAction(s, { t: 'next', seat: 0 }).turn, 0);
});

test('Jede Änderung zählt den Stand weiter, der alte Stand bleibt unverändert', () => {
  const s = game(); const text = JSON.stringify(s);
  const t = applyAction(s, { t: 'drop', seat: 0, col: 3 });
  assert.equal(t.seq, s.seq + 1);
  assert.equal(JSON.stringify(s), text);
});

// ---------- Tipps ----------
test('Tipps sind anfangs aus', () => {
  assert.equal(normalize({}).tips, 'aus');
  assert.equal(normalize(null).tips, 'aus');
  for (const tips of ['viele', 3, null, 'constructor']) assert.equal(normalize({ tips }).tips, 'aus');
  assert.throws(() => applyAction(game(), { t: 'hint', seat: 0, col: 3, why: 'gut' }), RuleError);
});

test('Drei Tipps pro Runde und Spieler, in der nächsten Runde wieder drei', () => {
  let s = game({ cfg: { tips: 'drei' } });
  assert.deepEqual(s.hints, [3, 3]);
  s = applyAction(s, { t: 'hint', seat: 0, col: 3, why: 'gut' });
  assert.deepEqual(s.hints, [2, 3]);
  assert.deepEqual(s.hint, { seat: 0, col: 3, why: 'gut' });
  assert.throws(() => applyAction(s, { t: 'hint', seat: 0, col: 3, why: 'gut' }), RuleError, 'derselbe Tipp kostet nicht zweimal');
  assert.throws(() => applyAction(s, { t: 'hint', seat: 1, col: 3, why: 'gut' }), RuleError, 'nur wer dran ist');
  s = play(s, [3]);
  assert.equal(s.hint, null);
  for (let i = 0; i < 2; i++) { s = play(s, [6]); s = applyAction(s, { t: 'hint', seat: 0, col: 1, why: 'gut' }); s = play(s, [i]); }
  assert.deepEqual(s.hints, [0, 3]);
  s = play(s, [6]);
  assert.throws(() => applyAction(s, { t: 'hint', seat: 0, col: 1, why: 'gut' }), RuleError);
});

test('Bei „immer“ gibt es beliebig viele Tipps', () => {
  let s = game({ cfg: { tips: 'immer' } });
  for (const c of [0, 1, 0, 1, 2, 3, 2, 3, 5, 6]) { s = applyAction(s, { t: 'hint', seat: s.turn, col: c, why: 'gut' }); s = play(s, [c]); }
  assert.equal(s.hints, null);
});

test('Den Tipp sieht nur, wer ihn genommen hat, der andere sieht nur, dass es einen gab', () => {
  const s = applyAction(game({ cfg: { tips: 'drei' } }), { t: 'hint', seat: 0, col: 3, why: 'gut' });
  assert.deepEqual(viewFor(s, 0).hint, { seat: 0, col: 3, why: 'gut' });
  assert.deepEqual(viewFor(s, 1).hint, { seat: 0 });
  assert.deepEqual(viewFor(s, null).hint, { seat: 0 });
  assert.equal(viewFor(s, 1).me, 1);
  assert.equal(viewFor(s, null).me, null);
});

test('Eine Sicht wird geprüft, bevor sie gezeichnet wird', () => {
  const v = JSON.parse(JSON.stringify(viewFor(play(game({ cfg: { tips: 'drei' } }), [3, 3, 4]), 1)));
  assert.ok(looksRight(v));
  assert.ok(looksRight(JSON.parse(JSON.stringify(viewFor(play(game(), seq('1212121')), 0)))));
  for (const bad of [{ tubes: null }, { tubes: [[0]] }, { tubes: [[2], [], [], [], [], [], []] }, { tubes: [[0, 0, 0, 0, 0, 0, 0], [], [], [], [], [], []] },
    { turn: 2 }, { me: 5 }, { players: [] }, { players: [{ name: 1 }, { name: 'b' }] }, { phase: '<b>' }, { score: ['<b>', 1] }, { line: [[9, 9]] }, { line: 'x' },
    { last: { col: 9, row: 0, seat: 0 } }, { hint: { seat: 0, col: 8, why: 'gut' } }, { hint: { seat: 0, col: 1, why: '<b>' } }, { hints: 'viele' }, { winner: 7 }, { round: '1' }, { seq: null }]) {
    assert.ok(!looksRight({ ...v, ...bad }), JSON.stringify(bad));
  }
  for (const junk of [null, 5, 'x', [], {}]) assert.ok(!looksRight(junk));
});

// Ein volles Brett ohne vier in einer Reihe (Züge als Röhren ab 0).
const DRAW = [0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 2, 3, 2, 3, 3, 2, 3, 2, 2, 3, 2, 3, 4, 5, 4, 5, 5, 4, 5, 4, 4, 5, 4, 5, 6, 6, 6, 6, 6, 6];
