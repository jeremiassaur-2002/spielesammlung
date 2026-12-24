// Noch ein Wurf: Computergegner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, LANES } from '../src/wurf/engine.js';
import { normalize } from '../src/wurf/config.js';
import { botAction, botKind } from '../src/wurf/bots.js';

function makeRand(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const make = (n, cfg = {}, first = 0) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: true })), cfg: normalize(cfg), first });
const dice = (r) => () => [0, 0, 0, 0].map(() => 1 + Math.floor(r() * 6));

function play(levels, seed, cfg = {}, first = 0) {
  const r = makeRand(seed);
  let s = make(levels.length, cfg, first);
  let k = 0;
  while (s.phase !== 'end') {
    assert.ok(++k < 20000, 'hängt');
    s = s.phase === 'bust' ? applyAction(s, { t: 'next' }) : applyAction(s, { ...botAction(s, levels[s.turn], r), seat: s.turn, step: s.step }, dice(r));
  }
  return s;
}

test('Jede Stufe spielt nur erlaubte Züge und kommt ans Ziel', () => {
  for (const lvl of ['leicht', 'mittel', 'schwer']) for (const n of [2, 4, 6]) for (const cfg of [{}, { jump: true, peaks: 2 }, { peaks: 4 }]) play(Array(n).fill(lvl), n * 7 + lvl.length, cfg);
});

test('Stufen aus anderen Spielen werden übersetzt', () => {
  assert.deepEqual(['leicht', 'mittel', 'schwer', 'experte', 'ultra', 'allwissend', undefined, 'x'].map(botKind), ['leicht', 'mittel', 'schwer', 'schwer', 'schwer', 'schwer', 'mittel', 'mittel']);
});

test('Wer mit dem Lager gewinnt, würfelt nicht weiter', () => {
  for (const lvl of ['mittel', 'schwer']) {
    let s = make(2);
    s.peaks[3] = 0; s.peaks[4] = 0; s.camps[0][12] = 2;
    s = applyAction(s, { t: 'roll', seat: 0, step: s.step }, () => [6, 6, 3, 4]);
    const a = botAction(s, lvl, makeRand(1));
    assert.equal(a.t, 'camp');
    assert.deepEqual(s.options[a.sel].lanes, [12, 7]);
  }
});

test('Schwer riskiert mehr, wenn der Gegner sonst gleich gewinnt', () => {
  const at = (danger) => {
    let s = make(2);
    s.camps[0][7] = 9; s.peaks[2] = 0; s.peaks[3] = 0;
    if (danger) { s.peaks[11] = 1; s.peaks[12] = 1; s.camps[1][6] = 9; s.camps[1][8] = 9; s.camps[1][5] = 7; }
    s.climbers = { 6: 3, 8: 3 }; s.rolls = 4;
    s = applyAction(s, { t: 'roll', seat: 0, step: s.step }, () => [3, 4, 3, 4]);
    s = applyAction(s, { t: 'sel', seat: 0, step: s.step, sel: s.options.findIndex((o) => o.lanes.includes(7)) });
    return botAction(s, 'schwer', makeRand(3));
  };
  assert.equal(at(true).t, 'roll');
});

test('Der Computer entscheidet schnell genug fürs Handy', () => {
  const r = makeRand(5);
  let s = make(6);
  let worst = 0;
  for (let k = 0; k < 200 && s.phase !== 'end'; k++) {
    if (s.phase === 'bust') { s = applyAction(s, { t: 'next' }); continue; }
    const t = performance.now();
    const a = botAction(s, 'schwer', r);
    worst = Math.max(worst, performance.now() - t);
    s = applyAction(s, { ...a, seat: s.turn, step: s.step }, dice(r));
  }
  assert.ok(worst < 150, worst + ' ms');
  assert.ok(LANES.length === 11);
});
