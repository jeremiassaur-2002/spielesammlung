import test from 'node:test';
import assert from 'node:assert/strict';
import { plan, arrange, halfAt } from '../src/phasen/platz.js';
import { makeRng } from '../src/rng.js';
import { makeDice } from '../src/partie.js';

const SIZES = [[320, 235], [360, 270], [360, 330], [375, 345], [390, 430], [390, 520], [412, 580], [768, 640], [1200, 520], [430, 280], [470, 290]];

test('Mitspieler, Stapel und Auslagen überdecken sich auf keinem Handy', () => {
  for (const [W, H] of SIZES) for (let n = 2; n <= 6; n++) for (const others of [n - 1, n]) {
    const p = plan(others, n, W, H); const at = `${W}×${H}, ${others} Plätze`;
    const boxes = p.pts.map((q) => [q.x - p.w / 2, q.y - p.h / 2, q.x + p.w / 2, q.y + p.h / 2]);
    boxes.push([W / 2 - p.pile.w * 1.13, p.pile.y, W / 2 + p.pile.w * 1.13, p.pile.y + p.pile.w * 1.43]);
    for (const b of boxes) assert.ok(b[0] >= -1 && b[1] >= -1 && b[2] <= W + 1 && b[3] <= H + 1, `${at}: ragt hinaus ${b.map(Math.round)}`);
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(a[2] <= b[0] + 0.5 || b[2] <= a[0] + 0.5 || a[3] <= b[1] + 0.5 || b[3] <= a[1] + 0.5, `${at}: überdeckt ${a.map(Math.round)} und ${b.map(Math.round)}`)));
    assert.ok(p.area.top >= p.pile.y + p.pile.w * 1.43, at);
    assert.ok(p.pile.w >= 36);
  }
});

test('Auslagen: bis zu sechs passen immer in die Fläche, Zahlen bleiben lesbar', () => {
  const rnd = makeDice(makeRng(4));
  let small = 9;
  for (const [W, H] of SIZES) for (let n = 2; n <= 6; n++) for (let k = 0; k < 40; k++) {
    const p = plan(n - 1, n, W, H);
    const groups = Array.from({ length: 1 + rnd.int(n) }, (_, seat) => ({ seat, melds: rnd.pick([[{ k: 'set', n: 3 + rnd.int(3) }, { k: 'set', n: 3 + rnd.int(3) }], [{ k: 'set', n: 3 + rnd.int(3) }, { k: 'run', n: 4 + rnd.int(4) }], [{ k: 'run', n: 7 + rnd.int(6) }], [{ k: 'color', n: 7 + rnd.int(6) }]]) }));
    const L = arrange(groups, p.area, p.g);
    assert.equal(L.at.length, groups.length, `${W}×${H}, ${JSON.stringify(groups)}`);
    if (W >= 360 && H >= 330) small = Math.min(small, L.k);
    const boxes = L.at.flatMap((a) => a.melds);
    for (const b of boxes) {
      assert.ok(b.y >= p.area.top - 1 && b.y + b.h <= p.area.bottom + 1);
      const half = Math.min(halfAt(p.g, b.y), halfAt(p.g, b.y + b.h));
      assert.ok(b.x >= p.g.cx - half - 1 && b.x + b.w <= p.g.cx + half + 1, `${W}×${H}: ${JSON.stringify(b)} bei ${half}`);
    }
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5)));
  }
  assert.ok(small > 0.59, 'kleinste Größe ' + small);
});
