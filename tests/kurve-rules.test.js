import test from 'node:test';
import assert from 'node:assert/strict';
import { Effects, Trails, newHead, stepHead, POWERS, POWER_IDS, FIELD, SPEED, SIZE, HIT, BORDER, TURN, normalizeCfg, powersOn, goalFor } from '../src/kurve/rules.js';

const none = { l: false, r: false };
const never = () => 1; // keine Lücken
const run = (h, n, o = {}) => {
  const fx = o.fx || new Effects(), tr = o.tr || new Trails();
  let r, i = 0;
  for (; i < n; i++) { fx.step(i); r = stepHead(h, o.seat || 0, o.keys || none, fx, tr, i, o.rnd || never); if (r.dead) break; }
  return { r, i, fx, tr };
};

test('geradeaus: Tempo stimmt, die eigene Spitze ist kein Hindernis', () => {
  const h = newHead([200, 500, 0]);
  const { r, tr } = run(h, 100);
  assert.equal(r.dead, false);
  assert.ok(Math.abs(h.x - (200 + 100 * SPEED)) < 1e-6);
  assert.equal(tr.segs.length, 100);
});

test('lenken: rechts dreht im Uhrzeigersinn, beide Tasten heben sich auf', () => {
  const a = newHead([500, 500, 0]); run(a, 10, { keys: { l: false, r: true } });
  assert.ok(Math.abs(a.dir - 10 * TURN) < 1e-9);
  const b = newHead([500, 500, 0]); run(b, 10, { keys: { l: true, r: true } });
  assert.equal(b.dir, 0);
});

test('Vollkreis trifft die eigene Linie, enges Lenken allein nicht', () => {
  const h = newHead([500, 500, 0]);
  const { r, i } = run(h, 400, { keys: { l: true, r: false } });
  assert.equal(r.dead, true);
  assert.ok(i > 90 && i < 110, 'nach ' + i);
});

test('Vollkreis in jeder Dicke und jedem Tempo: nie sofort tot', () => {
  for (const pows of [[], ['r_thick'], ['r_thick', 'r_thick'], ['g_slow'], ['g_thin'], ['g_fast'], ['g_fast', 'g_fast'], ['r_thick', 'g_fast']]) {
    const fx = new Effects();
    for (const p of pows) fx.add(p, POWERS[p].who === 'self' ? 0 : 1, 0);
    const { i } = run(newHead([500, 500, 1]), 300, { fx, keys: { l: false, r: true } });
    assert.ok(i > 40, pows + ' starb nach ' + i);
  }
});

test('Wand tötet, offene Ränder nicht', () => {
  const h = newHead([900, 500, 0]);
  const { r } = run(h, 100);
  assert.equal(r.dead, true);
  assert.ok(h.x > FIELD - BORDER - HIT);
  const fx = new Effects(); fx.add('g_side', 0, 0);
  const g = newHead([900, 500, 0]);
  const res = run(g, 100, { fx });
  assert.equal(res.r.dead, false);
  assert.ok(g.x < 200);
  assert.ok(res.tr.segs.every((s) => Math.abs(s.x1 - s.x0) < 10), 'kein Strich quer übers Feld');
});

test('Seitenwechsel gilt nur für den, der ihn hat; Ränder offen gilt für alle', () => {
  const fx = new Effects(); fx.add('g_side', 1, 0);
  assert.equal(fx.of(0, 0).side, false);
  assert.equal(fx.of(1, 0).side, true);
  fx.add('b_sides', 1, 0);
  assert.equal(fx.of(0, 0).side, true);
  assert.equal(fx.sides, true);
});

test('fremde Linie tötet aus jedem Winkel, auch bei hohem Tempo und dünner Linie', () => {
  for (let k = 0; k < 40; k++) {
    const a = 0.3 + (k / 40) * (Math.PI - 0.6);
    for (const [w, pow] of [[SIZE, null], [SIZE / 2, null], [SIZE / 2, 'g_fast'], [SIZE / 4, 'fast4']]) {
      const tr = new Trails(), fx = new Effects();
      for (let i = 0; i < 300; i++) tr.add(1, i + 1, 100 + i * SPEED, 500, 100 + (i + 1) * SPEED, 500, w);
      if (pow === 'g_fast') fx.add('g_fast', 0, 0);
      if (pow === 'fast4') { fx.add('g_fast', 0, 0); fx.add('g_fast', 0, 0); }
      const h = newHead([500 - Math.cos(a) * 120, 500 - Math.sin(a) * 120, a]);
      const { r } = run(h, 90, { fx, tr });
      assert.equal(r.dead, true, 'Winkel ' + a.toFixed(2) + ' ' + pow);
      assert.ok(Math.abs(h.y - 500) < 25, 'zu spät: ' + h.y);
    }
  }
});

test('Lücke: kein Strich und man kommt durch', () => {
  const tr = new Trails();
  for (let i = 0; i < 300; i++) tr.add(1, i + 1, 100 + i * SPEED, 500, 100 + (i + 1) * SPEED, 500, SIZE);
  const h = newHead([500, 482, Math.PI / 2]);
  let first = true;
  const { r } = run(h, 14, { tr, rnd: () => { const v = first ? 0 : 1; first = false; return v; } });
  assert.equal(r.dead, false);
  assert.ok(h.y > 510);
  const own = tr.segs.filter((s) => s.seat === 0).length;
  assert.ok(own <= 3, own + ' Striche');
});

test('Geist: eigene Linie egal, fremde nicht', () => {
  const fx = new Effects(); fx.add('g_ghost', 0, 0);
  const a = run(newHead([500, 500, 0]), 300, { fx, keys: { l: true, r: false } });
  assert.equal(a.r.dead, false);
  const tr = new Trails();
  for (let i = 0; i < 300; i++) tr.add(1, i + 1, 100 + i * SPEED, 500, 100 + (i + 1) * SPEED, 500, SIZE);
  const fx2 = new Effects(); fx2.add('g_ghost', 0, 0);
  assert.equal(run(newHead([500, 400, Math.PI / 2]), 80, { fx: fx2, tr }).r.dead, true);
});

test('Wirkungen: Ziel, Dauer, Umkehren, Einfrieren', () => {
  const fx = new Effects();
  fx.add('r_reverse', 0, 0); fx.add('r_freeze', 0, 0); fx.add('r_thick', 0, 0);
  assert.equal(fx.of(0, 1).reverse, 0);
  assert.equal(fx.of(2, 1).reverse, 1);
  assert.equal(fx.of(2, 1).freeze, true);
  assert.equal(fx.of(2, 1).size, 2);
  fx.step(30); assert.equal(fx.of(2, 30).freeze, false);
  fx.step(300); assert.equal(fx.list.length, 0);
  const g = new Effects(); g.add('r_reverse', 1, 0);
  const h = newHead([500, 500, 0]); run(h, 5, { fx: g, keys: { l: false, r: true } });
  assert.ok(h.dir < 0);
});

test('Feld verkleinern schiebt den Rand langsam nach innen und wieder zurück', () => {
  const fx = new Effects(); fx.add('b_shrink', 0, 0);
  fx.step(1); assert.ok(fx.inset > 0 && fx.inset < 5);
  for (let i = 2; i < 60; i++) fx.step(i);
  assert.equal(Math.round(fx.inset), 80);
  for (let i = 480; i < 540; i++) fx.step(i);
  assert.equal(Math.round(fx.inset), 0);
});

test('Spur löschen: Schnitt je Platz', () => {
  const tr = new Trails();
  for (let i = 1; i <= 10; i++) { tr.add(0, i, i, 0, i + 1, 0, 4); tr.add(1, i, i, 50, i + 1, 50, 4); }
  tr.clear([10, 6]);
  assert.deepEqual(tr.segs.map((s) => [s.seat, s.tick]), [[1, 7], [1, 8], [1, 9], [1, 10]]);
  assert.equal(tr.hit(3.5, 50, 0), null);
  assert.ok(tr.hit(8.5, 50, 0));
});

test('Einstellungen und Ziel', () => {
  assert.equal(POWER_IDS.length, 20);
  assert.deepEqual(normalizeCfg(null), { off: [], direct: true });
  assert.deepEqual(normalizeCfg({ off: ['g_slow', 'quatsch'], direct: false }), { off: ['g_slow'], direct: false });
  assert.equal(powersOn({ off: POWER_IDS }).length, 0);
  assert.equal(goalFor(4), 30);
});
