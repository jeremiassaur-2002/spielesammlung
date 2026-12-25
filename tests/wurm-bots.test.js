// Wurmklau: Computergegner spielen immer erlaubt, vernünftig und verschieden stark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { bot, botKind } from '../src/wurm/bots.js';
import { PLATES, rulesFor } from '../src/wurm/rules.js';
import { duel, playGame } from '../tools/wurm-levels.mjs';

const rnd = makeDice(makeRng(21));
const R = rulesFor(null, bot);
// Ein Stand mitten im Zug von Platz 0. piles: je Platz von unten nach oben.
const mid = (kept, dice, { piles = [[], []], shut = [], cfg = {} } = {}) => {
  const s = R.create({ players: piles.map((_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: 'schwer' })), cfg, rnd: { int: () => 0 } });
  piles.forEach((p, i) => { s.p[i].pile = p; for (const b of p) s.row[b - 21] = 2; }); for (const b of shut) s.row[b - 21] = 1;
  return R.view(Object.assign(s, { phase: 'wahl', kept, dice }), 0);
};

test('Stufen: Sonderstufen anderer Spiele spielen wie Schwer', () => {
  assert.deepEqual(['leicht', 'mittel', 'schwer', 'experte', 'allwissend', undefined].map(botKind), ['leicht', 'mittel', 'schwer', 'schwer', 'schwer', 'mittel']);
});

test('Alle Stufen spielen ganze Partien nur mit erlaubten Zügen', () => {
  for (const lvl of ['leicht', 'mittel', 'schwer']) for (const n of [2, 4, 7]) for (const shut of ['original', 'immer']) assert.equal(playGame(Array(n).fill(lvl), { shut }, rnd).phase, 'ende');
});

test('Der Computer zeigt erst seine Wahl und macht dann weiter; für Menschen ist der Zug gekennzeichnet', () => {
  const v = mid([], [1, 1, 2, 3, 6, 6, 6, 6]);
  const a = R.bot(v, 'schwer', rnd); assert.deepEqual(a, { t: 'sel', face: 6 });
  assert.deepEqual(R.bot({ ...v, sel: 6 }, 'schwer', rnd), { t: 'wurf', face: 6 });
  v.p[0].bot = false; assert.equal(R.bot(v, 'schwer', rnd).pc, true);
});

test('Schwer: klaut, was es gibt, hört rechtzeitig auf und nimmt den letzten Sieg mit', () => {
  // Genau 33 liegt beim Gegner oben, ein Würfel wäre noch übrig.
  assert.deepEqual(bot(mid([[6, 4], [5, 2]], [3, 4], { piles: [[], [33]] }), 'schwer', rnd), { t: 'nimm', face: 3, plate: 33 });
  // 26 mit zwei übrigen Würfeln und vier verbrauchten Sorten: aufhören.
  assert.equal(bot(mid([[6, 3], [1, 1], [2, 1]], [4, 4, 4].slice(0, 3), { piles: [[25], []] }), 'schwer', rnd).t, 'nimm');
  // Mit wenig Risiko und vielen Würfeln weiter.
  assert.equal(bot(mid([], [1, 1, 2, 3, 6, 6, 6, 6]), 'schwer', rnd).t, 'wurf');
  // Der letzte offene Teller bringt den Sieg.
  assert.deepEqual(bot(mid([[6, 4]], [1, 1, 3, 3], { piles: [[29], [33]], shut: PLATES.filter((b) => ![22, 29, 33].includes(b)) }), 'schwer', rnd).t, 'wurf', '22 reicht nicht zum Sieg, also weiter');
  assert.deepEqual(bot(mid([[6, 4]], [1, 1, 5, 5], { piles: [[33], [32]], shut: PLATES.filter((b) => ![22, 32, 33].includes(b)) }), 'schwer', rnd), { t: 'nimm', face: 1, plate: 22 });
});

test('Schwer rechnet schnell genug für ein Handy', () => {
  bot(mid([], [1, 2, 3, 4, 5, 6, 6, 6]), 'schwer', rnd);
  const t = performance.now();
  for (let i = 0; i < 5; i++) bot(mid([], [1, 2, 3, 4, 5, 6, 6, 6], { piles: [[21 + i], [30]] }), 'schwer', rnd);
  const ms = (performance.now() - t) / 5;
  assert.ok(ms < 250, ms + ' ms');
});

test('Die Stufen sind spürbar verschieden stark', () => {
  const ml = duel('mittel', 'leicht', 3, 500, {}, rnd); const sm = duel('schwer', 'mittel', 2, 240, {}, rnd);
  assert.ok(ml > 0.55, 'Mittel gegen Leicht: ' + ml); assert.ok(sm > 0.57, 'Schwer gegen Mittel: ' + sm);
});
