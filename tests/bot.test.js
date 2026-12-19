import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, countCards } from '../src/engine.js';
import { botAction } from '../src/bot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'Bot ' + i, bot: true }));

function playOut(seed, n) {
  let s = createGame({ seed, players: P(n) });
  const log = [];
  let guard = 0;
  while (s.phase !== 'over') {
    const a = botAction(s, legal(s).seat);
    log.push(a);
    s = applyAction(s, a);
    if (++guard > 20000) throw new Error('endless game');
  }
  return { s, log };
}

test('bots finish 300 games with 3–6 players without illegal moves', () => {
  for (let g = 0; g < 300; g++) {
    const { s } = playOut(5000 + g, 3 + (g % 4));
    assert.equal(s.phase, 'over');
    assert.equal(countCards(s), 69);
  }
});

test('bot decisions are deterministic: replaying the log gives the same final state', () => {
  const { s, log } = playOut(777, 5);
  let r = createGame({ seed: 777, players: P(5) });
  for (const a of log) r = applyAction(r, a);
  assert.deepEqual(r, s);
  const again = playOut(777, 5);
  assert.deepEqual(again.log, log);
});

test('bots hit their bid reasonably often', () => {
  let hit = 0; let total = 0;
  for (let g = 0; g < 80; g++) {
    const { s } = playOut(9000 + g, 3 + (g % 4));
    for (const h of s.history) for (let i = 0; i < h.bids.length; i++) { total++; if (h.bids[i] === h.tricks[i]) hit++; }
  }
  const rate = hit / total;
  assert.ok(rate > 0.35, 'hit rate ' + rate.toFixed(3));
});

test('bot as dealer respects the plus/minus-one rule', () => {
  for (let g = 0; g < 200; g++) {
    let s = createGame({ seed: 300 + g, players: P(4) });
    while (s.phase !== 'bid') s = applyAction(s, botAction(s, legal(s).seat));
    while (s.phase === 'bid') {
      const L = legal(s);
      const a = botAction(s, L.seat);
      assert.notEqual(a.n, L.bid.forbidden);
      s = applyAction(s, a);
    }
  }
});
