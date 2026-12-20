import test from 'node:test';
import assert from 'node:assert/strict';
import { sparkKind, sparkParticles, isSpecialCard } from '../src/ui/effects.js';

test('Funken nur bei Zauberer (Gold) und Drache (Feuer)', () => {
  assert.equal(sparkKind('Z1'), 'gold');
  assert.equal(sparkKind('Z4'), 'gold');
  assert.equal(sparkKind('DRA'), 'fire');
  for (const id of ['b12', 'N2', 'HEX', 'FEE', 'y1', 'p15']) assert.equal(sparkKind(id), null, id);
});

test('Funken: Anzahl, Farben aus der Palette, Flugweite und Verzögerung begrenzt', () => {
  let x = 0.37;
  const rnd = () => { x = (x * 9301 + 0.49297) % 1; return x; };
  const gold = sparkParticles('gold', 16, rnd);
  assert.equal(gold.length, 16);
  for (const p of gold) {
    assert.ok(['#fff3c4', '#ffd76a', '#f3b13c'].includes(p.color), p.color);
    const d = Math.hypot(p.dx, p.dy + 10);
    assert.ok(d >= 38 && d <= 86, 'Weite ' + d);
    assert.ok(p.delay >= 0 && p.delay <= 120);
    assert.ok(p.size >= 4 && p.size <= 8);
  }
  const fire = sparkParticles('fire', 10, rnd);
  assert.equal(fire.length, 10);
  assert.ok(fire.every((p) => ['#ffe08a', '#ff9a3c', '#ff5a2a'].includes(p.color)));
  assert.deepEqual(sparkParticles('nichts', 8, rnd), []);
});

test('Sonderkarten erkennen (für das Leuchten im Stich)', () => {
  for (const id of ['Z1', 'N3', 'DRA', 'WOL', 'GES', 'HEX']) assert.equal(isSpecialCard(id), true, id);
  for (const id of ['b1', 'r13', 'g7', 'y10', 'p15']) assert.equal(isSpecialCard(id), false, id);
});
