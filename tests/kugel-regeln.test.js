// Kugelschieber: Scholle, Schübe, Randbruch, Ende, fremde Züge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice, RuleError } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { N, CELLS, RING, DIRS, NB, STARTS, QUIET, axisOf, startCells, shove, apply, allShoves, play, untilBreak } from '../src/kugel/scholle.js';
import { rules, normalize, looksRight, OPTIONS } from '../src/kugel/rules.js';

const at = (q, r) => CELLS.findIndex((c) => c[0] === q && c[1] === r);
const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const board = (mine, theirs) => { const c = Array(N).fill(null); mine.forEach(([q, r]) => { c[at(q, r)] = 0; }); theirs.forEach(([q, r]) => { c[at(q, r)] = 1; }); return c; };
const game = (o = {}, cfg = {}) => { const s = rules.create({ players, cfg, rnd: makeDice(makeRng(1)) }); return Object.assign(s, { turn: 0 }, o); };
const push = (s, seat, group, dir) => rules.act(s, seat, { t: 'schub', group: group.map(([q, r]) => at(q, r)), dir }, makeDice(makeRng(2)));

test('Scholle: 61 Felder, Nachbarn gelten in beide Richtungen, Drehung um 180 Grad ist 60 minus Feld', () => {
  assert.equal(N, 61);
  for (let i = 0; i < N; i++) {
    assert.ok(CELLS[60 - i].every((x, k) => x + CELLS[i][k] === 0));
    for (let d = 0; d < 6; d++) { const n = NB[i * 6 + d]; if (n >= 0) assert.equal(NB[n * 6 + ((d + 3) % 6)], i); else assert.equal(RING[i], 4); }
  }
  assert.equal(DIRS.length, 6);
});

test('Aufstellungen: beide gleich viele, genau gegenüber, niemand kann im ersten Zug etwas ins Wasser schieben', () => {
  for (const id of STARTS) {
    const c = startCells(id);
    assert.equal(c.filter((x) => x === 0).length, c.filter((x) => x === 1).length);
    c.forEach((x, i) => assert.equal(c[60 - i], x === null ? null : 1 - x));
    for (const seat of [0, 1]) assert.ok(allShoves(c, 4, seat).every((m) => shove(c, 4, seat, m.group, m.dir).fell < 0));
  }
});

test('Schieben: nur mit mehr Kugeln, nur längs, nur wenn dahinter Platz ist', () => {
  const g = (mine, theirs, group, dir) => shove(board(mine, theirs), 4, 0, group.map(([q, r]) => at(q, r)), dir);
  const two = [[0, 0], [1, 0]]; const three = [[-1, 0], ...two];
  assert.equal(g(two, [[2, 0]], two, 0).pushed, 1);
  assert.equal(g(two, [[2, 0], [3, 0]], two, 0).why, 'schwach');
  assert.equal(g(three, [[2, 0], [3, 0]], three, 0).pushed, 2);
  assert.equal(g(three, [[2, 0], [3, 0], [4, 0]], three, 0).why, 'schwach');
  assert.equal(g([[1, 0]], [[2, 0]], [[1, 0]], 0).why, 'schwach');
  assert.equal(g([...two, [3, 0]], [[2, 0]], two, 0).why, 'klemmt');
  assert.equal(g(three, [], two, 3).why, 'eigene');
  // Seitwärts nur auf freie Felder
  assert.equal(g(two, [], two, 1).moves.length, 2);
  assert.equal(g(two, [[0, 1]], two, 1).why, 'seite');
  // Am Rand: Gegner fällt, eigene nie
  const rim = [[2, 0], [3, 0]];
  assert.equal(g(rim, [[4, 0]], rim, 0).fell, at(4, 0));
  assert.equal(g([[4, 0]], [], [[4, 0]], 0).why, 'selbst');
  assert.equal(g([[0, 4], [-1, 4]], [], [[0, 4], [-1, 4]], 1).why, 'selbst');
});

test('Gruppen: höchstens drei, lückenlos in einer Reihe', () => {
  assert.equal(axisOf([at(0, 0)]), -1);
  assert.equal(axisOf([at(1, 0), at(-1, 0), at(0, 0)]), 0);
  assert.equal(axisOf([at(0, 0), at(2, 0)]), null);
  assert.equal(axisOf([at(0, 0), at(1, 0), at(1, 1)]), null);
  const c = board([[-1, 0], [0, 0], [1, 0], [2, 0]], []);
  assert.equal(shove(c, 4, 0, [at(-1, 0), at(0, 0), at(1, 0), at(2, 0)], 0).why, 'gruppe');
  assert.equal(shove(c, 4, 0, [at(-1, 0), at(1, 0)], 0).why, 'reihe');
  assert.equal(shove(c, 4, 1, [at(-1, 0)], 1).why, 'fremd');
});

test('Zufällige Partien: Kugeln gehen nur ins Wasser verloren, jede Sicht ist gültig, jede Runde endet', () => {
  for (let k = 0; k < 40; k++) {
    const rnd = makeDice(makeRng(k + 1));
    const s = rules.create({ players, cfg: { start: 'los', ziel: k % 2 ? 'vier' : 'sechs' }, rnd });
    const total = s.cells.filter((x) => x !== null).length;
    while (s.phase === 'play') {
      const m = rnd.pick(allShoves(s.cells, s.size, s.turn));
      rules.act(s, s.turn, { t: 'schub', ...m }, rnd);
      assert.equal(s.cells.filter((x) => x !== null).length + s.out[0] + s.out[1], total);
      assert.ok(s.cells.every((x, i) => x === null || RING[i] <= s.size));
      assert.ok(looksRight(JSON.parse(JSON.stringify(s))));
      assert.ok(s.count < 400);
    }
    assert.equal(s.score[0] + s.score[1] + s.draws, 1);
  }
});

test('Wer das Ziel erreicht, gewinnt sofort; die nächste Runde beginnt der andere', () => {
  for (const [ziel, n] of [['sechs', 5], ['vier', 3]]) {
    const s = game({ first: 0, cells: board([[2, 0], [3, 0]], [[4, 0], [0, 2]]), out: [n, 0], quiet: 39 }, { ziel });
    push(s, 0, [[2, 0], [3, 0]], 0);
    assert.equal(s.phase, 'end'); assert.equal(s.winner, 0); assert.deepEqual(s.score, [1, 0]); assert.equal(s.broke, null); assert.equal(s.last.fell, true);
    assert.throws(() => push(s, 1, [[0, 2]], 0), RuleError);
    rules.act(s, 1, { t: 'weiter' }, makeDice(makeRng(1)));
    assert.equal(s.round, 2); assert.equal(s.turn, 1); assert.deepEqual(s.out, [0, 0]); assert.equal(s.size, 4);
  }
});

test('Randbruch: nach 40 ruhigen Zügen fällt der äußere Ring, das zählt für den anderen; abschaltbar', () => {
  const cells = () => board([[0, 0], [4, 0], [-4, 0]], [[1, 1], [0, 4]]);
  const s = game({ cells: cells(), quiet: QUIET - 2 });
  assert.equal(untilBreak(s), 2);
  push(s, 0, [[0, 0]], 0);
  assert.equal(untilBreak(s), 1); assert.equal(s.broke, null);
  rules.act(s, 1, { t: 'schub', group: [at(1, 1)], dir: 3 }, makeDice(makeRng(1)));
  assert.equal(s.size, 3); assert.equal(s.quiet, 0); assert.equal(s.broke.length, 3); assert.deepEqual(s.out, [1, 2]);
  assert.ok(looksRight(s));
  // Auf der kleineren Scholle ist der neue Rand das Ende
  assert.equal(shove(board([[3, 0]], []), 3, 0, [at(3, 0)], 0).why, 'selbst');
  const off = game({ cells: cells(), quiet: QUIET + 50 }, { rand: 'aus' });
  push(off, 0, [[0, 0]], 0);
  assert.equal(off.size, 4); assert.equal(untilBreak(off), null);
});

test('Randbruch: Erreichen beide zugleich das Ziel, gewinnt wer mehr hat, sonst unentschieden', () => {
  const run = (out, mine, theirs) => { const s = game({ cells: board([[0, 0], ...mine], [[0, 2], ...theirs]), quiet: QUIET - 1, out }); push(s, 0, [[0, 0]], 0); return s; };
  const a = run([5, 5], [[4, 0]], [[-4, 0], [0, 4]]);
  assert.equal(a.phase, 'end'); assert.deepEqual(a.out, [7, 6]); assert.equal(a.winner, 0);
  const b = run([5, 5], [[4, 0]], [[-4, 0]]);
  assert.equal(b.winner, null); assert.equal(b.draws, 1); assert.deepEqual(b.score, [0, 0]);
  // Auf den letzten sieben Feldern bricht nichts mehr, da entscheidet der Stand.
  const c = game({ cells: board([[0, 0]], [[0, 1]]), size: 1, quiet: QUIET - 1, out: [3, 2] });
  push(c, 0, [[0, 0]], 0);
  assert.equal(c.phase, 'end'); assert.equal(c.winner, 0);
});

test('Wer nicht ziehen kann, setzt aus', () => {
  // Platz 1 hat nur eine eingekeilte Kugel in der Ecke
  const s = game({ cells: board([[3, 0], [3, 1], [4, -1], [0, 0]], [[4, 0]]) });
  push(s, 0, [[0, 0]], 3);
  assert.equal(s.turn, 0); assert.equal(s.phase, 'play');
});

test('Fremde Züge ändern nichts: falscher Platz, Zuschauer, Unsinn', () => {
  const s = game(); const before = JSON.stringify(s); const rnd = makeDice(makeRng(1));
  const m = allShoves(s.cells, 4, 0)[0]; const his = allShoves(s.cells, 4, 1)[0];
  const no = (seat, a) => { const t = JSON.parse(before); assert.throws(() => rules.act(t, seat, a, rnd), RuleError, JSON.stringify(a)); assert.equal(JSON.stringify(t), before); };
  no(1, { t: 'schub', ...his }); no(null, { t: 'schub', ...m }); no(2, { t: 'schub', ...m }); no(-1, { t: 'schub', ...m });
  no(0, { t: 'schub', ...his }); no(0, { t: 'weiter' }); no(-1, { t: 'weiter' }); no(0, { t: 'constructor' }); no(0, { t: 'tipp' });
  for (const group of [null, undefined, 'abc', {}, [], [60, 60], [-1], [61], [1.5], ['56'], [null], [[56]], [56, 57, 58, 59], { length: 1, 0: 56 }]) no(0, { t: 'schub', group, dir: 5 });
  for (const dir of [null, undefined, -1, 6, 0.5, '0', NaN, {}]) no(0, { t: 'schub', group: m.group, dir });
});

test('Einstellungen und Stände von außen werden geprüft', () => {
  assert.deepEqual(normalize(null), { ziel: 'sechs', start: 'kolonie', rand: 'bricht' });
  assert.deepEqual(normalize({ ziel: '<b>', start: 'gemischt', rand: ['aus'], tipps: 'immer' }), { ziel: 'sechs', start: 'gemischt', rand: 'bricht' });
  const ok = JSON.parse(JSON.stringify(game()));
  assert.ok(looksRight(ok));
  for (const x of [{ cells: [] }, { cells: Array(61).fill('<img>') }, { size: 9 }, { size: 0 }, { turn: 2 }, { out: [1] }, { score: ['<b>', 0] }, { cfg: { ...ok.cfg, start: 'x' } }, { broke: [[99, 0]] }, { broke: 'x' }, { last: { seat: 0, dir: 0, group: [0, 0], pushed: 0, fell: false } }, { last: { seat: 0, dir: 0, group: ['<b>'], pushed: 0, fell: false } }, { round: '1' }]) assert.ok(!looksRight({ ...ok, ...x }), JSON.stringify(x));
  for (const k of Object.keys(OPTIONS)) assert.ok(!looksRight({ ...ok, cfg: { ...ok.cfg, [k]: 'x' } }));
});

test('play verändert bei einem verbotenen Schub nichts', () => {
  const s = game(); const before = JSON.stringify(s);
  assert.ok(play(s, 0, [0], 0).why); assert.equal(JSON.stringify(s), before);
  const c = startCells('kolonie'); const m = allShoves(c, 4, 0)[0]; apply(c, shove(c, 4, 0, m.group, m.dir));
  assert.equal(c.filter((x) => x === 0).length, 14);
});
