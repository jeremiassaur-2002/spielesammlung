import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal } from '../src/extreme.js';
import { xBotAction } from '../src/xbot.js';
import { xLeichtAction } from '../src/ai/xleicht.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'S' + i, bot: true }));
const sameChoice = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Stufe `fn` auf Platz 0, die anderen Mittel.
export function runX(seed, n, fn, onDecision, maxRound = 99) {
  let s = createGame({ seed, players: P(n), options: { game: 'extreme' } });
  while (s.phase !== 'over' && s.round <= maxRound) {
    const L = legal(s);
    let a;
    if (L.seat === 0) { const t0 = performance.now(); a = fn(s, 0); if (onDecision) onDecision(s, L, a, performance.now() - t0); } else a = xBotAction(s, L.seat);
    s = applyAction(s, a);
  }
  return s;
}

test('Extreme-Leicht: 30 Partien ohne ungültigen Zug, gleiche Lage → gleicher Zug, oft andere Vorhersage als Mittel', () => {
  let preds = 0; let diff = 0; let k = 0;
  for (let g = 0; g < 30; g++) {
    runX(7100 + g, 3 + (g % 3), xLeichtAction, (s, L, a) => {
      if (k++ % 5 === 0) assert.deepEqual(xLeichtAction(s, 0), a);
      if (L.phase === 'predict') { preds++; if (!sameChoice(a, xBotAction(s, 0))) diff++; }
    });
  }
  assert.ok(diff / preds >= 0.2 && diff / preds <= 0.7, 'anders: ' + (diff / preds).toFixed(2));
});

import { xExperteAction } from '../src/ai/xexperte.js';
import { makeRng, shuffle } from '../src/rng.js';

// Fremde Karten neu verteilen (gleiche Größen) – öffentlich bleibt alles gleich.
function scrambleX(s, me, seed) {
  const t = JSON.parse(JSON.stringify(s));
  const pool = shuffle(t.hands.filter((_, p) => p !== me).flat(), makeRng(seed));
  let k = 0;
  t.hands = t.hands.map((h, p) => (p === me ? h : pool.slice(k, (k += h.length))));
  return t;
}

test('Extreme-Experte: gültige Züge mit 3–5 Personen, gleiche Lage → gleicher Zug, liest keine fremden Karten', () => {
  let k = 0; let phases = new Set();
  for (let g = 0; g < 9; g++) {
    runX(7400 + g, 3 + (g % 3), xExperteAction, (s, L, a) => {
      phases.add(L.phase);
      if (k++ % 4 === 0) {
        assert.deepEqual(xExperteAction(s, 0), a);
        assert.deepEqual(xExperteAction(scrambleX(s, 0, k), 0), a);
      }
    }, 2);
  }
  assert.ok(phases.has('predict') && phases.has('play'), [...phases].join(','));
  assert.ok(k > 150, 'Entscheidungen: ' + k);
});

test('Extreme-Experte wählt bei mehreren passenden Chips gültig, reproduzierbar und ohne fremde Karten', () => {
  let found = 0;
  for (let g = 0; g < 40 && found < 12; g++) {
    let s = createGame({ seed: 7900 + g, players: P(4), options: { game: 'extreme' } });
    while (s.phase !== 'over' && found < 12) {
      const L = legal(s);
      if (L.phase === 'return') {
        const a = xExperteAction(s, L.seat);
        assert.ok(L.options.includes(a.chip));
        assert.deepEqual(xExperteAction(s, L.seat), a);
        assert.deepEqual(xExperteAction(scrambleX(s, L.seat, found), L.seat), a);
        applyAction(s, a);
        found++;
      }
      s = applyAction(s, xBotAction(s, L.seat));
    }
  }
  assert.ok(found >= 12, 'Rückgaben: ' + found);
});

test('Extreme-Experte rechnet schnell genug (Node): 95 % unter 60 ms, keine über 250 ms', () => {
  const times = [];
  for (let g = 0; g < 6; g++) runX(7700 + g, 3 + (g % 3), xExperteAction, (s, L, a, ms) => times.push(ms), 2);
  times.sort((a, b) => a - b);
  const p95 = times[Math.floor(times.length * 0.95)];
  assert.ok(p95 < 60, '95 %: ' + p95.toFixed(1) + ' ms');
  assert.ok(times[times.length - 1] < 250, 'Höchstwert: ' + times[times.length - 1].toFixed(1) + ' ms');
});

import { xSchwerAction } from '../src/ai/xschwer.js';

test('Extreme-Schwer: gültige Züge, gleiche Lage → gleicher Zug, liest keine fremden Karten, sagt per Simulation voraus', () => {
  let k = 0; let preds = 0; let diff = 0;
  for (let g = 0; g < 20; g++) {
    runX(8200 + g, 3 + (g % 3), xSchwerAction, (s, L, a) => {
      if (L.phase === 'predict') { preds++; if (!sameChoice(a, xBotAction(s, 0))) diff++; }
      if (k++ % 3 === 0) {
        assert.deepEqual(xSchwerAction(s, 0), a);
        assert.deepEqual(xSchwerAction(scrambleX(s, 0, k), 0), a);
      }
    }, 3);
  }
  assert.ok(diff / preds >= 0.15, 'Vorhersage anders als Mittel: ' + (diff / preds).toFixed(2));
});
