import test from 'node:test';
import assert from 'node:assert/strict';
import { playOut } from '../tools/buden-levels.mjs';
import { botAction, botAnswer, gains, horizon, least } from '../src/buden/bots.js';
import { viewFor } from '../src/buden/view.js';
import { waiting } from '../src/buden/engine.js';
import { game, act, goTo, deals, dice } from './buden-helpers.js';

test('Computerstufen: schwer schlägt mittel, mittel schlägt leicht', () => {
  for (const [a, b, min] of [['schwer', 'mittel', 0.52], ['mittel', 'leicht', 0.62]]) {
    let win = 0; const games = 160;
    for (let g = 0; g < games; g++) { const levels = g % 2 ? [a, b, a, b] : [b, a, b, a]; const { s } = playOut({ seed: g + 1, levels }); if (levels[s.winner] === a) win++; }
    assert.ok(win / games > min, `${a} gegen ${b}: ${win} von ${games}`);
  }
});

test('Computer lassen sich nicht über den Tisch ziehen', () => {
  for (const lvl of ['leicht', 'mittel', 'schwer']) {
    const s = game(3); deals(s, 1, 28, 30); deals(s, 0, 1, 31); s.offerNo = 0;
    act(s, 'offer', { to: 1, give: [1], gm: 0, get: [28], rm: 0 }); assert.ok(!botAnswer(viewFor(s, 1), lvl, dice()).yes, lvl);
    act(s, 'cancel', { id: s.offer.id }); act(s, 'offer', { to: 1, give: [], gm: 20, get: [30], rm: 0 }); assert.ok(!botAnswer(viewFor(s, 1), lvl, dice()).yes, lvl);
    act(s, 'cancel', { id: s.offer.id }); act(s, 'offer', { to: 1, give: [31], gm: 0, get: [], rm: 100 }); assert.ok(botAnswer(viewFor(s, 1), lvl, dice()).yes, 'ein Geschenk nimmt jeder: ' + lvl);
  }
});

test('Schwer: vervollständigen ist mehr wert als eine Einzelne, und der Gegner auch', () => {
  const s = game(3); deals(s, 0, 23, 25); deals(s, 1, 26, 14);
  const o = { from: 0, to: 1, give: [], gm: 295, get: [26], rm: 0 };
  const [me, him] = gains(viewFor(s, 0), o); assert.ok(me > 300 && him < me);
  const p = { ...o, get: [14], gm: 185 }; assert.ok(gains(viewFor(s, 0), p)[0] < me);
  assert.ok(horizon(viewFor(s, 0)) > 5);
});

test('Das Nötigste geht in jeder Lage', () => {
  for (let k = 0; k < 12; k++) {
    const s = game(2 + (k % 5), { auction: ['verdeckt', 'offen', 'aus'][k % 3] }, k); const rnd = dice(k);
    for (let j = 0; j < 900 && s.phase !== 'over'; j++) { const i = waiting(s)[0]; const { t, ...a } = rnd.chance(0.5) ? least(viewFor(s, i)) : botAction(viewFor(s, i), 'mittel', rnd); act(s, t, a, i, rnd, j * 100); }
  }
});

test('Schulden: Computer verpfänden Einzelne, bevor sie eine vollständige Sorte zerlegen', () => {
  const s = game(3); deals(s, 1, 28, 30, 31); s.lvl[31] = 1; deals(s, 0, 19, 20, 22, 13); s.lvl[19] = 2; s.cash[0] = 100; goTo(s, 31);
  assert.deepEqual(botAction(viewFor(s, 0), 'schwer', dice()), { t: 'pawn', f: 13 });
});
