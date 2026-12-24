// Computergegner beim Mäxchen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { normalize } from '../src/maexchen/config.js';
import { rulesFor, ORDER, higher, rank } from '../src/maexchen/rules.js';
import { bot, safe, think, trust, solve } from '../src/maexchen/bots.js';
import { playGame, duel } from '../tools/maexchen-levels.mjs';

const rules = rulesFor(null); const LVLS = ['leicht', 'mittel', 'schwer'];
function state(n, claims, dice, cfg = {}) {
  const s = rules.create({ players: Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true })), cfg: normalize(cfg), rnd: makeDice(makeRng(1)) });
  s.claims = claims.map(([seat, v, blind]) => (blind ? { seat, v, blind } : { seat, v })); s.dice = dice;
  return s;
}

test('Computer sieht nur seinen Platz: Ein anderer Wurf unter dem Becher ändert nichts', () => {
  for (const lvl of LVLS) for (let k = 0; k < 40; k++) {
    const see = (dice) => { const s = state(3, [[0, 43], [1, 61]], dice); s.phase = 'wahl'; s.turn = 2; s.roller = 1; return bot(rules.view(s, 2), lvl, makeDice(makeRng(k))); };
    assert.deepEqual(see([1, 2]), see([3, 1]));
  }
});

test('Ansagen sind immer höher als die letzte, auch direkt unter der 21', () => {
  const rnd = makeDice(makeRng(2));
  for (const lvl of LVLS) for (const cur of [null, ...ORDER.slice(0, -1)]) for (const dice of [[3, 1], [6, 6], [2, 1], [4, 3]]) {
    const s = state(3, cur === null ? [] : [[0, cur]], dice); s.phase = 'sagen'; s.turn = 1; s.roller = 1;
    const a = bot(rules.view(s, 1), lvl, rnd);
    assert.equal(a.t, 'sag'); assert.ok(higher(cur).includes(a.v), `${lvl} ${cur} ${a.v}`);
  }
});

test('Eigener Wurf, der ungesehen zurückkommt, wird erkannt; mit dem letzten Leben wird die 21 immer geprüft', () => {
  const rnd = makeDice(makeRng(3));
  for (const lvl of LVLS) for (let k = 0; k < 25; k++) {
    const s = state(2, [[0, 43], [1, 54, true]], [4, 3], { blind: true }); s.phase = 'wahl'; s.turn = 0; s.roller = 0;
    assert.equal(bot(rules.view(s, 0), lvl, rnd).t, 'zweifel');
    s.dice = [6, 6]; assert.notEqual(bot(rules.view(s, 0), lvl, rnd).t, 'zweifel');
    const u = state(3, [[0, 21]], [4, 3]); u.phase = 'wahl'; u.turn = 1; u.roller = 0; u.p[1].lives = 1;
    assert.equal(bot(rules.view(u, 1), lvl, rnd).t, 'zweifel');
  }
});

test('Schätzung: Hohe Ansagen über einer hohen sind öfter gelogen', () => {
  assert.ok(trust(null, 32) > 0.9); assert.ok(trust(65, 11) < 0.3); assert.ok(trust(43, 62) > trust(54, 62));
  for (const p of ORDER.slice(0, -1)) for (const v of higher(p)) assert.ok(trust(p, v) > 0 && trust(p, v) < 1);
});

test('Schwer: Der Plan ist vollständig, besteht aus Wahrscheinlichkeiten und ist schnell gerechnet', () => {
  const t = performance.now();
  for (const [n, lie] of [[2, 1], [2, 2], [5, 2], [8, 1]]) {
    const p = solve(n, lie);
    p.call.forEach((x, i) => x.forEach((row) => { assert.ok(Math.abs(row.reduce((a, b) => a + b, 0) - 1) < 1e-9); row.forEach((q, v) => assert.ok(q >= 0 && (v >= i || q === 0))); }));
    p.doubt.forEach((x) => x.forEach((q) => assert.ok(q >= 0 && q <= 1)));
    assert.ok(p.call[0][rank(21)][rank(21)] > 0.9, 'eine echte 21 wird angesagt');
  }
  assert.ok(performance.now() - t < 4000);
});

test('Bedenkzeit und Notzug', () => {
  const s = state(2, [], null);
  assert.equal(safe(rules.view(s, 0)).t, 'wurf'); assert.ok(think(s, 0, makeDice(makeRng(4))) >= 900);
  assert.equal(safe({ ...rules.view(s, 0), phase: 'wahl', claims: [{ seat: 1, v: 65 }] }).t, 'zweifel');
  assert.deepEqual(safe({ ...rules.view(s, 0), phase: 'sagen', claims: [{ seat: 1, v: 65 }] }), { t: 'sag', v: 11 });
});

test('Ganze Partien mit allen Einstellungen: kein abgelehnter Zug, immer genau ein Sieger', () => {
  const rnd = makeDice(makeRng(11));
  for (const lie of [1, 2]) for (const blind of [false, true]) for (const lives of [2, 6]) for (const n of [2, 3, 5, 8]) for (let k = 0; k < 4; k++) {
    const s = playGame(Array.from({ length: n }, (_, i) => LVLS[(i + k) % 3]), { lie, blind, lives }, rnd);
    assert.equal(s.p.filter((p) => p.lives > 0).length, 1);
  }
});

test('Schwer schlägt Mittel, Mittel schlägt Leicht: zu zweit und zu viert', () => {
  const rnd = makeDice(makeRng(21));
  for (const cfg of [{}, { lie: 1 }]) for (const [a, b] of [['schwer', 'mittel'], ['mittel', 'leicht'], ['schwer', 'leicht']]) for (const n of [2, 4]) {
    const w = duel(a, b, n, 500, cfg, rnd);
    assert.ok(w > 0.52, `${a} gegen ${b} zu ${n}: ${w}`);
  }
});
