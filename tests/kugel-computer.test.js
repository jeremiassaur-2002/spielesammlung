// Kugelschieber: Das schnelle Brett der Computer rechnet wie die Regeln, und die Stufen sind verschieden stark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { N, CELLS, allShoves, shove } from '../src/kugel/scholle.js';
import { rules } from '../src/kugel/rules.js';
import { botNow, botMove, checkField, toShove } from '../src/kugel/bots.js';

const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const at = (q, r) => CELLS.findIndex((c) => c[0] === q && c[1] === r);
const key = (m) => m.group.join() + ':' + m.dir;
const LEVELS = ['leicht', 'mittel', 'schwer'];

test('Schnelles Brett: gleiche Züge wie die Regeln, Rückgängig stimmt, Randbruch auch', () => {
  let breaks = 0;
  for (let g = 0; g < 24; g++) {
    const rnd = makeDice(makeRng(g + 1));
    const s = rules.create({ players, cfg: { start: 'los', ziel: g % 2 ? 'vier' : 'sechs' }, rnd });
    while (s.phase === 'play') {
      const f = checkField(s, s.turn); const buf = new Int32Array(300); const ms = [...buf.subarray(0, f.moves(buf))];
      assert.deepEqual(ms.map((m) => key(toShove(m))).sort(), allShoves(s.cells, s.size, s.turn).map(key).sort());
      const snap = () => JSON.stringify([[...f.b], f.k1, f.k2, f.size, f.quiet, f.out, f.turn]);
      const was = snap();
      for (const m of ms) { f.do(m); f.back(); }
      assert.equal(snap(), was);
      const near = new Int32Array(60);
      assert.equal(f.splashes(s.turn, near) > 0, allShoves(s.cells, s.size, s.turn).some((m) => shove(s.cells, s.size, s.turn, m.group, m.dir).fell >= 0));
      const m = rnd.pick(ms); f.do(m);
      const size = s.size;
      rules.act(s, s.turn, { t: 'schub', ...toShove(m) }, rnd);
      if (s.size !== size) breaks++;
      const now = checkField(s, 0);
      assert.deepEqual([[...f.b], f.k1, f.k2, f.size, f.out], [[...now.b], now.k1, now.k2, s.size, s.out]);
    }
  }
  assert.ok(breaks > 5);
});

test('Mittel und Schwer lassen keinen Sieg liegen', () => {
  const cells = Array(N).fill(null);
  for (const [q, r] of [[2, 0], [3, 0], [0, 0], [-1, 2]]) cells[at(q, r)] = 0;
  for (const [q, r] of [[4, 0], [0, 2], [1, 2], [-2, 0]]) cells[at(q, r)] = 1;
  const s = { ...rules.create({ players, cfg: {}, rnd: makeDice(makeRng(1)) }), cells, out: [5, 5], turn: 0 };
  for (const lvl of ['mittel', 'schwer']) for (let k = 1; k <= 10; k++) assert.equal(key(botNow(s, 0, lvl, makeDice(makeRng(k)), 3000)), key({ group: [at(2, 0), at(3, 0)], dir: 0 }));
});

const duel = (a, b, games, nodes) => {
  let win = 0;
  for (let k = 0; k < games; k++) {
    const rnd = makeDice(makeRng(100 + k));
    const s = rules.create({ players, cfg: { start: 'los', ziel: 'vier' }, rnd });
    while (s.phase === 'play' && s.count < 400) rules.act(s, s.turn, { t: 'schub', ...botNow(s, s.turn, s.turn === k % 2 ? a : b, rnd, nodes) }, rnd);
    if (s.winner === k % 2) win++;
  }
  return win;
};
test('Stufen: Mittel schlägt Leicht, Schwer schlägt Mittel', () => {
  assert.ok(duel('mittel', 'leicht', 10, 2000) >= 8);
  assert.ok(duel('schwer', 'mittel', 6, 12000) >= 5);
});

test('Bedenkzeit wird eingehalten, abgebrochen kommt kein Zug, unbekannte Stufe spielt Mittel', async () => {
  const rnd = makeDice(makeRng(3));
  const s = rules.create({ players, cfg: { start: 'gemischt' }, rnd });
  const legal = new Set(allShoves(s.cells, 4, s.turn).map(key));
  for (const lvl of [...LEVELS, 'quatsch']) assert.ok(legal.has(key(await botMove(s, s.turn, lvl, rnd, { ms: 60 }))));
  const t = performance.now();
  await botMove(s, s.turn, 'schwer', rnd, { ms: 150 });
  assert.ok(performance.now() - t < 1500);
  assert.equal(await botMove(s, s.turn, 'schwer', rnd, { stop: () => true }), null);
});
