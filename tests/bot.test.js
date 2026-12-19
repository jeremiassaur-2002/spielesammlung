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

test('in the Jongleur pass phase a bot can choose for any seat that still has to pass', async () => {
  const { setupRound } = await import('../src/engine.js');
  const { DECK } = await import('../src/cards.js');
  const used = ['JON', 'b1', 'g2', 'b2', 'g3', 'b3', 'y5'];
  let s = createGame({ seed: 1, players: P(3) });
  s.dealer = 2; s.round = 2;
  s = setupRound(s, [['JON', 'b1'], ['g2', 'b2'], ['g3', 'b3']], ['y5', ...DECK.filter((c) => !used.includes(c))]);
  s = applyAction(s, { t: 'bid', seat: 0, n: 1 });
  s = applyAction(s, { t: 'bid', seat: 1, n: 0 });
  s = applyAction(s, { t: 'bid', seat: 2, n: 0 });
  s = applyAction(s, { t: 'play', seat: 0, card: 'JON', suit: 'g' });
  s = applyAction(s, { t: 'play', seat: 1, card: 'g2' });
  s = applyAction(s, { t: 'play', seat: 2, card: 'g3' });
  assert.equal(legal(s).phase, 'pass');
  const a = botAction(s, 2);
  assert.equal(a.t, 'pass');
  assert.equal(a.seat, 2);
  assert.ok(s.hands[2].includes(a.card));
});
