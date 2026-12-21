import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal } from '../src/extreme.js';
import { xBotAction } from '../src/xbot.js';
import { makeRng, shuffle } from '../src/rng.js';
import { xExperteAction } from '../src/ai/xexperte.js';
import { X_ULTRA, xUltraAction, xUltraGen } from '../src/ai/xultra.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'S' + i, bot: true }));
const FAST = { ...X_ULTRA, predictBudget: 2500, minWorlds: 4, maxWorlds: 12 };

function runX(seed, n, onDecision, maxRound = 99, o = FAST) {
  let s = createGame({ seed, players: P(n), options: { game: 'extreme' } });
  while (s.phase !== 'over' && s.round <= maxRound) {
    const L = legal(s);
    let a;
    if (L.seat === 0) { a = xUltraAction(s, 0, o); if (onDecision) onDecision(s, L, a); } else a = xBotAction(s, L.seat);
    s = applyAction(s, a);
  }
  return s;
}

function scrambleX(s, me, seed) {
  const t = JSON.parse(JSON.stringify(s));
  const pool = shuffle(t.hands.filter((_, p) => p !== me).flat(), makeRng(seed));
  let k = 0;
  t.hands = t.hands.map((h, p) => (p === me ? h : pool.slice(k, (k += h.length))));
  return t;
}

test('Extreme-Ultra: gültige Züge mit 3–5 Personen in allen Phasen, gleiche Lage → gleicher Zug, liest keine fremden Karten', () => {
  let k = 0; const phases = new Set();
  for (let g = 0; g < 6; g++) {
    runX(9400 + g, 3 + (g % 3), (s, L, a) => {
      phases.add(L.phase);
      if (k++ % 3 === 0) {
        assert.deepEqual(xUltraAction(s, 0, FAST), a);
        assert.deepEqual(xUltraAction(scrambleX(s, 0, k), 0, FAST), a);
      }
    }, 2);
  }
  for (const ph of ['predict', 'play', 'return']) assert.ok(phases.has(ph), [...phases].join(','));
  assert.ok(k > 100, 'Entscheidungen: ' + k);
});

test('Extreme-Ultra spielt Karten und Chip-Rückgabe wie Experte, die Vorhersage sucht er selbst', () => {
  let plays = 0; let differs = 0;
  for (let g = 0; g < 6; g++) {
    runX(9550 + g, 4, (s, L, a) => {
      if (L.phase === 'predict') { if (JSON.stringify(a) !== JSON.stringify(xExperteAction(s, 0))) differs++; return; }
      assert.deepEqual(a, xExperteAction(s, 0));
      plays++;
    }, 1, X_ULTRA);
  }
  assert.ok(plays > 40, 'Züge: ' + plays);
  assert.ok(differs >= 1, 'mindestens einmal eine andere Vorhersage als Experte');
});

test('Extreme-Ultra: Frist sofort abgelaufen → trotzdem gültige Züge', () => {
  let s = createGame({ seed: 9600, players: P(4), options: { game: 'extreme' } });
  let n = 0;
  while (s.phase !== 'over' && s.round <= 1) {
    const L = legal(s);
    let a;
    if (L.seat === 0) {
      const g = xUltraGen(s, 0, X_ULTRA, { timeUp: () => true });
      let r = g.next();
      while (!r.done) r = g.next();
      a = r.value; n++;
    } else a = xBotAction(s, L.seat);
    s = applyAction(s, a);
  }
  assert.ok(n >= 5, 'Züge: ' + n);
});

test('Extreme-Ultra: Nachsuche um die beste Vorhersage bleibt gültig, reproduzierbar und fair', () => {
  const o = FAST;
  let n = 0;
  for (let g = 0; g < 4; g++) {
    runX(9700 + g, 3 + (g % 3), (s, L, a) => {
      if (L.phase !== 'predict') return;
      applyAction(s, a);
      assert.deepEqual(xUltraAction(s, 0, o), a);
      assert.deepEqual(xUltraAction(scrambleX(s, 0, n), 0, o), a);
      n++;
    }, 2, o);
  }
  assert.ok(n >= 6, 'Vorhersagen: ' + n);
});
