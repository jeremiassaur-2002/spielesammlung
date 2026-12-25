// Schiffe: Computergegner. Erlaubte Züge, nur eigenes Wissen, drei verschieden starke Stufen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { FLEETS, clashes } from '../src/schiffe/wanne.js';
import { bestShot, botPlace } from '../src/schiffe/bots.js';
import { rules, normalize, looksRight } from '../src/schiffe/rules.js';

const L = ['leicht', 'mittel', 'schwer'];
function game(a, b, cfg, rnd, look = () => {}) {
  const s = rules.create({ players: [{ bot: true }, { bot: true }], cfg, rnd });
  while (s.phase !== 'end') { const i = rules.turn(s)[0]; const v = rules.view(s, i); look(v, i, s); rules.act(s, i, rules.bot(v, [a, b][i], rnd), rnd); }
  return s;
}

for (const flotte of Object.keys(FLEETS)) for (const abstand of ['ja', 'nein']) test(`Jede Stufe spielt fehlerfrei zu Ende: ${flotte}, Abstand ${abstand}`, () => {
  const rnd = makeDice(makeRng(11));
  for (const lvl of L) for (let i = 0; i < 12; i++) game(lvl, L[i % 3], { flotte, abstand, nochmal: i % 2 ? 'ja' : 'nein' }, rnd, (v) => assert.ok(looksRight(v)));
});

test('Der Computer entscheidet nur nach seiner Sicht: Andere Lage der fremden Boote, gleicher Schuss', () => {
  const rnd = makeDice(makeRng(4)); const cfg = normalize({ flotte: 'fuenf' }); let n = 0;
  game('schwer', 'mittel', cfg, rnd, (v, i, s) => {
    if (v.phase !== 'play') return;
    const hidden = s.boats[1 - i].filter((_, k) => !v.boats[1 - i][k]);
    const text = JSON.stringify(v);
    for (const b of hidden) assert.ok(!v.boats[1 - i].some((x) => x && JSON.stringify(x) === JSON.stringify(b)));
    for (const lvl of L) assert.deepEqual(rules.bot(JSON.parse(text), lvl, makeDice(makeRng(n))), rules.bot(v, lvl, makeDice(makeRng(n))));
    n++;
  });
  assert.ok(n > 20);
});

test('Nach zwei Treffern nebeneinander geht es in der Linie weiter', () => {
  const v = { cfg: normalize({}), boats: [null, FLEETS.zehn.map(() => null)], shots: [[[44, 1], [45, 1]], []], turn: 0 };
  for (let i = 0; i < 20; i++) { assert.ok([43, 46].includes(bestShot(v, 0, makeDice(makeRng(i))))); assert.ok([43, 46].includes(rules.bot({ ...v, phase: 'play' }, 'mittel', makeDice(makeRng(i))).c)); }
});

test('Aufstellungen des Computers sind erlaubt, auch wenn er für einen Menschen einspringt', () => {
  const rnd = makeDice(makeRng(8));
  for (const lvl of [...L, 'quatsch']) for (const cfg of [normalize({}), normalize({ flotte: 'fuenf', abstand: 'nein' })]) assert.deepEqual(clashes(FLEETS[cfg.flotte], botPlace({ cfg }, lvl, rnd), cfg.abstand === 'ja'), []);
  const s = rules.create({ players: [{}, {}], cfg: {}, rnd });
  rules.act(s, 0, rules.safe(rules.view(s, 0)), rnd); rules.act(s, 1, rules.safe(rules.view(s, 1)), rnd);
  for (let i = 0; i < 150 && s.phase === 'play'; i++) rules.act(s, s.turn, rules.safe(rules.view(s, s.turn)), rnd);
});

test('Die Stufen sind deutlich verschieden stark', () => {
  const rnd = makeDice(makeRng(21));
  for (const [a, b, min] of [['schwer', 'mittel', 0.65], ['mittel', 'leicht', 0.8]]) {
    let w = 0; for (let i = 0; i < 80; i++) w += game(a, b, {}, rnd).winner === 0;
    assert.ok(w / 80 >= min, `${a} gegen ${b}: ${w} von 80`);
  }
});
