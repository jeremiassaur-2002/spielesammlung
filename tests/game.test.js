import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, slotFor, botAction, isExtreme, ENGINE_VERSION, REPLAYABLE } from '../src/game.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'S' + i, bot: true }));

test('game.js verteilt nach Spielart: Wizard und Extreme mit derselben Schnittstelle', () => {
  const w = createGame({ seed: 5, players: P(4), options: {} });
  const x = createGame({ seed: 5, players: P(4), options: { game: 'extreme' } });
  assert.equal(isExtreme(w), false);
  assert.equal(isExtreme(x), true);
  assert.equal(legal(x).phase, 'predict');
  assert.notEqual(legal(w).phase, 'predict');
  for (const s of [w, x]) {
    const seat = legal(s).seat;
    assert.equal(slotFor(s, seat), 0);
    const next = applyAction(s, botAction(s, seat));
    assert.equal(next.actionCount, 1);
  }
  assert.equal(ENGINE_VERSION, 'zst-3.0.0');
  assert.deepEqual(REPLAYABLE, ['zst-2.0.0', 'zst-2.1.0', 'zst-2.2.0', 'zst-2.3.0', 'zst-2.4.0', 'zst-2.5.0', 'zst-3.0.0']);
});
