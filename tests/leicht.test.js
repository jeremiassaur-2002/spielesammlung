import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, countCards } from '../src/engine.js';
import { mittelAction } from '../src/bot.js';
import { leichtAction } from '../src/ai/leicht.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true }));
const SETUPS = [{}, { edition: 'j20', wolke: 'end' }, { edition: 'klassik', variant: 'hellsehen' }, { edition: 'klassik', variant: 'maximus' }, { bid: 'secret' }, { edition: 'klassik', variant: 'einfarbig' }];

test('Leicht: 100 Partien ohne ungültigen Zug, gleiche Lage → gleicher Zug', () => {
  for (let g = 0; g < 100; g++) {
    const options = SETUPS[g % SETUPS.length];
    const n = options.variant === 'einfarbig' ? 3 + (g % 2) : 3 + (g % 4);
    let s = createGame({ seed: 8800 + g, players: P(n), options });
    let k = 0;
    while (s.phase !== 'over') {
      const L = legal(s);
      const seat = L.multi ? L.multi[0] : L.seat;
      const a = leichtAction(s, seat);
      if (k++ % 7 === 0) assert.deepEqual(leichtAction(s, seat), a);
      s = applyAction(s, a);
    }
    assert.ok(countCards(s) > 0);
  }
});

test('Leicht weicht oft, aber nicht immer von Mittel ab', () => {
  let bids = 0; let bidDiff = 0; let plays = 0; let playDiff = 0;
  for (let g = 0; bids < 300; g++) {
    let s = createGame({ seed: 9100 + g, players: P(4) });
    while (s.phase !== 'over') {
      const L = legal(s);
      const a = leichtAction(s, L.seat);
      const m = mittelAction(s, L.seat);
      if (L.phase === 'bid') { bids++; if (a.n !== m.n) bidDiff++; }
      if (L.phase === 'play' && L.plays.length > 1) { plays++; if (a.card !== m.card) playDiff++; }
      s = applyAction(s, m);
    }
  }
  const b = bidDiff / bids; const p = playDiff / plays;
  assert.ok(b >= 0.25 && b <= 0.65, 'Ansagen anders: ' + b.toFixed(2));
  assert.ok(p >= 0.08 && p <= 0.5, 'Karten anders: ' + p.toFixed(2));
});
