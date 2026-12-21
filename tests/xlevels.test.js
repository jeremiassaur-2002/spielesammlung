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
