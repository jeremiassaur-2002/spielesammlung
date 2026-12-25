// Computergegner und Tipps des Fuchs-Würfelspiels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { normalize } from '../src/fuchs/config.js';
import { rulesFor } from '../src/fuchs/rules.js';
import { bot, react, think, safe, chance, tip } from '../src/fuchs/bots.js';
import { playGame, duel } from '../tools/fuchs-levels.mjs';

const rules = rulesFor(null);
function state(dice, bids = [], cfg = {}) {
  const s = rules.create({ players: dice.map((_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true })), cfg: normalize(cfg), rnd: makeDice(makeRng(1)) });
  s.p.forEach((p, i) => { p.n = dice[i].length; });
  s.dice = dice; s.phase = 'bieten';
  s.bids = bids.map(([seat, n, v]) => ({ seat, n, v, z: 0 }));
  s.turn = bids.length ? (bids.at(-1)[0] + 1) % dice.length : 0;
  return s;
}

test('Wahrscheinlichkeit eines Gebots stimmt mit der Rechnung von Hand überein', () => {
  const v = rules.view(state([[4, 1], [2, 2]]), 0);
  assert.equal(chance(v, 2, 4), 1);
  assert.ok(Math.abs(chance(v, 3, 4) - (1 - (2 / 3) ** 2)) < 1e-9);
  assert.ok(Math.abs(chance(v, 4, 4) - 1 / 9) < 1e-9);
  assert.equal(chance(v, 5, 4), 0);
  assert.ok(Math.abs(chance(v, 2, 1) - (1 - (5 / 6) ** 2)) < 1e-9, 'Füchse nur ein Sechstel');
});

test('Sicheres wird erkannt: Unmögliches anzweifeln, Wahres nicht', () => {
  const rnd = makeDice(makeRng(2));
  for (const lvl of ['mittel', 'schwer']) {
    assert.equal(bot(rules.view(state([[2, 3, 3], [5, 5, 5]], [[1, 5, 4]]), 0), lvl, rnd).t, 'zweifel', lvl);
    for (let i = 0; i < 30; i++) assert.equal(bot(rules.view(state([[4, 4, 1], [5, 5, 5]], [[1, 2, 4]]), 0), lvl, rnd).t, 'biete', lvl);
  }
});

test('Computer außer der Reihe zweifelt nur, wo es erlaubt ist, und nur mit eigenem Wissen', () => {
  const rnd = makeDice(makeRng(3));
  const wild = [[1, 6, 4]]; const dice = [[2, 3], [4, 4], [2, 3], [2, 5]];
  assert.equal(react(rules.view(state(dice, wild), 3), 'mittel', rnd), null);
  const hits = Array.from({ length: 40 }, () => react(rules.view(state(dice, wild, { doubt: 'jeder' }), 3), 'mittel', rnd)).filter(Boolean);
  assert.ok(hits.length > 10);
  assert.deepEqual(hits[0].a, { t: 'zweifel', k: 1 }); assert.ok(hits[0].ms >= 1000);
  assert.equal(react(rules.view(state(dice, wild, { doubt: 'jeder' }), 1), 'mittel', rnd), null, 'nie am eigenen Gebot');
  // Andere fremde Würfel, gleiche Entscheidung
  const other = [[6, 6], [6, 6], [6, 6], [2, 5]];
  for (let k = 0; k < 20; k++) assert.deepEqual(react(rules.view(state(dice, wild, { doubt: 'jeder' }), 3), 'schwer', makeDice(makeRng(k))), react(rules.view(state(other, wild, { doubt: 'jeder' }), 3), 'schwer', makeDice(makeRng(k))));
});

test('Notzug geht immer', () => {
  assert.equal(safe(rules.view(state([[2], [3]], [[1, 2, 1]]), 0)).t, 'zweifel');
  assert.deepEqual(safe(rules.view(state([[2], [3]]), 0)), { t: 'biete', n: 1, v: 2 });
  assert.equal(safe({ ...rules.view(state([[2], [3]]), 0), phase: 'wurf' }).t, 'wurf');
});

test('Tipp: nennt einen erlaubten Zug und die Chance, immer gleich', () => {
  const v = rules.view(state([[4, 4, 1, 2, 3], [5, 5, 5, 5, 5], [2, 2, 2, 2, 2]], [[2, 4, 4]]), 0);
  const a = tip(v);
  assert.deepEqual(a, tip(v));
  assert.ok(['biete', 'zweifel'].includes(a.a.t)); assert.ok(a.p >= 0 && a.p <= 1);
  assert.equal(tip({ ...v, turn: 1 }), null);
});

test('Würfeln geht schnell, Nachdenken dauert, bei „jeder darf zweifeln“ länger', () => {
  const rnd = makeDice(makeRng(4));
  const s = state([[2], [3]]); const u = state([[2], [3]], [[1, 1, 2]], { doubt: 'jeder' });
  assert.ok(think({ ...s, phase: 'wurf' }, 0, rnd) < 700);
  for (let i = 0; i < 20; i++) { assert.ok(think(s, 0, rnd) >= 900); assert.ok(think(u, 0, rnd) >= 2200); }
});

test('Ganze Partien mit allen Einstellungen: kein abgelehnter Zug, immer genau ein Sieger', () => {
  const rnd = makeDice(makeRng(11));
  for (const loss of ['eins', 'daneben']) for (const doubt of ['naechster', 'jeder']) for (const show of [false, true]) for (const n of [2, 5, 8]) {
    const lvls = Array.from({ length: n }, (_, i) => ['leicht', 'mittel', 'schwer'][i % 3]);
    const s = playGame(lvls, { loss, doubt, show, dice: 3 + (n % 4) }, rnd);
    assert.equal(s.p.filter((p) => p.n > 0).length, 1);
  }
});

test('Schwer schlägt Mittel, Mittel schlägt Leicht: zu zweit und zu viert', () => {
  const rnd = makeDice(makeRng(21));
  for (const [a, b, min] of [['schwer', 'mittel', 0.55], ['mittel', 'leicht', 0.6]]) for (const n of [2, 4]) {
    const w = duel(a, b, n, 200, {}, rnd);
    assert.ok(w > min, `${a} gegen ${b} zu ${n}: ${w}`);
  }
});
