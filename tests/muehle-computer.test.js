// Mühle: Der Computer kennt dieselben Regeln wie das Brett, sieht das Naheliegende und die Stufen sind verschieden stark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { legal, MILLS_OF, MILLS, keyOf } from '../src/muehle/brett.js';
import { rules } from '../src/muehle/rules.js';
import { Field, rank, botNow, botMove, tipFor, pack, unpack } from '../src/muehle/bots.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const players = [{ name: 'A' }, { name: 'B' }];
const rnd = makeDice(makeRng(5));
const start = (cfg = {}, first = 0) => ({ ...rules.create({ players, cfg, rnd }), first, turn: first });
const pos = (own, foe, more = {}, cfg = {}) => { const s = start(cfg); own.forEach((c) => { s.cells[c] = 0; }); foe.forEach((c) => { s.cells[c] = 1; }); return Object.assign(s, { hand: [0, 0] }, more); };
const seen = (s) => rules.view(s, s.turn);

test('Das schnelle Brett zieht genau wie das echte, vor und zurück', () => {
  for (let g = 0; g < 60; g++) {
    const s = start({ springen: g % 2 ? 'ja' : 'nein', doppel: g % 3 ? 'eins' : 'zwei' }, g % 2);
    const f = new Field(s); const list = new Int16Array(96); const marks = [];
    while (s.phase === 'play') {
      const n = f.moves(list);
      const mine = Array.from(list.subarray(0, n)).map((m) => JSON.stringify(unpack(m))).sort();
      assert.deepEqual(mine, legal(s).map((a) => JSON.stringify(a)).sort());
      const a = rnd.pick(legal(s));
      assert.deepEqual(unpack(pack(a)), a);
      marks.push([f.p[0], f.p[1], f.turn, f.take, f.quiet, f.hand.join(), f.key1, f.key2, f.path.length]);
      f.do(pack(a));
      rules.act(s, s.turn, a, rnd);
      if (s.phase !== 'play') break;
      assert.deepEqual([f.turn, f.take, f.quiet, f.hand], [s.turn, s.take, s.quiet, s.hand]);
      const fresh = new Field(s);
      assert.deepEqual([f.p, f.key1, f.key2], [fresh.p, fresh.key1, fresh.key2]);
    }
    while (marks.length) { f.back(); assert.deepEqual([f.p[0], f.p[1], f.turn, f.take, f.quiet, f.hand.join(), f.key1, f.key2, f.path.length], marks.pop()); }
  }
});

test('Mittel und Schwer schließen die Mühle, sperren die des anderen und gewinnen, wenn es geht', () => {
  for (const lvl of ['mittel', 'schwer']) for (let k = 0; k < 8; k++) {
    // 0, 1 liegen, 2 fehlt; der andere hat 20, 21 und wartet auf 22
    assert.deepEqual(botNow(pos([0, 1], [20, 21], { hand: [7, 7] }), lvl, rnd), { t: 'setz', to: 2 });
    const block = pos([0, 12], [20, 21], { hand: [7, 7] });
    assert.deepEqual(botNow(block, lvl, rnd), { t: 'setz', to: 22 });
    assert.deepEqual(botNow(pos([0, 1, 3, 13], [16, 18, 21]), lvl, rnd), { t: 'zug', from: 3, to: 2 });
  }
});

test('Schwer nimmt den gefährlichen Stein weg', () => {
  // 1 kann gleich mit 20, 21, 22 schließen (23 rutscht nach 22): einer dieser Steine muss weg.
  const s = pos([0, 1, 2, 11, 13], [20, 21, 23, 8, 6], { take: 1, last: { seat: 0, from: 3, to: 2, mills: [0], took: [] } });
  for (let k = 0; k < 6; k++) assert.ok([20, 21, 23].includes(botNow(s, 'schwer', rnd).at));
});

test('Schwer wiederholt sich nicht, wenn er vorn liegt', () => {
  const s = pos([0, 1, 2, 11, 13, 20, 6], [9, 16, 18, 4]);
  const back = rank(s, { nodes: 20000 })[0].a;
  const to = s.cells.slice(); to[back.from] = null; to[back.to] = 0;
  s.seen = [keyOf(to, 1), keyOf(s.cells, 0)];
  const now = rank(s, { nodes: 20000 });
  assert.notDeepEqual(now[0].a, back);
});

const cap = 1200;
function game(a, b, first, nodes = 6000) {
  const s = start({}, first);
  for (let k = 0; s.phase === 'play' && k < cap; k++) rules.act(s, s.turn, botNow(seen(s), s.turn ? b : a, rnd, nodes), rnd);
  return s;
}
test('Die stärkere Stufe gewinnt fast immer, jede Runde endet', () => {
  for (const [a, b, n] of [['mittel', 'leicht', 12], ['schwer', 'mittel', 8], ['schwer', 'leicht', 8]]) {
    let win = 0; let lose = 0;
    for (let g = 0; g < n; g++) { const s = game(a, b, g % 2); assert.equal(s.phase, 'end'); if (s.winner === 0) win++; if (s.winner === 1) lose++; }
    assert.ok(win >= n * 0.6 && lose <= n * 0.2, `${a} gegen ${b}: ${win} gewonnen, ${lose} verloren von ${n}`);
  }
});

test('Der Computer hält die Bedenkzeit ein und bricht auf Zuruf ab', async () => {
  const s = pos([0, 12, 14, 5, 9], [20, 21, 16, 3, 7], { hand: [4, 4] });
  const t = performance.now();
  const a = await botMove(s, 'schwer', rnd, { ms: 200 });
  assert.ok(performance.now() - t < 900);
  assert.ok(legal(s).some((x) => JSON.stringify(x) === JSON.stringify(a)));
  assert.equal(await botMove(s, 'schwer', rnd, { ms: 200, stop: () => true }), null);
});

test('Tipps: erlaubt und mit dem richtigen Grund', () => {
  assert.deepEqual(tipFor(pos([0, 1], [20, 21], { hand: [7, 7] }), 0, rnd), { from: null, to: 2, at: null, why: 'muehle' });
  assert.deepEqual(tipFor(pos([0, 12], [20, 21], { hand: [7, 7] }), 0, rnd), { from: null, to: 22, at: null, why: 'sperren' });
  assert.equal(tipFor(pos([0, 1, 2, 11], [20, 21, 23, 8], { take: 1 }), 0, rnd).why, 'nimm');
  const s = start({ tipps: 'immer' });
  for (let k = 0; k < 80 && s.phase === 'play'; k++) {
    const t = tipFor(s, s.turn, rnd);
    const a = t.at !== null ? { t: 'nimm', at: t.at } : t.from !== null ? { t: 'zug', from: t.from, to: t.to } : { t: 'setz', to: t.to };
    assert.ok(legal(s).some((x) => JSON.stringify(x) === JSON.stringify(a)));
    const shuts = a.t !== 'nimm' && MILLS_OF[a.to].some((k2) => MILLS[k2].every((c) => c === a.to || (s.cells[c] === s.turn && c !== a.from)));
    assert.equal(t.why === 'muehle', shuts);
    rules.act(s, s.turn, a, rnd);
  }
});
