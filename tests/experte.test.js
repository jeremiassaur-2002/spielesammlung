import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, setupRound } from '../src/engine.js';
import { mittelAction } from '../src/bot.js';
import { DECK } from '../src/cards.js';
import { makeRng, shuffle } from '../src/rng.js';
import { experteAction } from '../src/ai/experte.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true }));
const SETUPS = [
  {}, { edition: 'j20', wolke: 'end' }, { edition: 'j25', bid: 'hidden' }, { bid: 'secret' },
  { edition: 'klassik', variant: 'hellsehen' }, { edition: 'klassik', variant: 'maximus' }, { edition: 'klassik', variant: 'einfarbig' }, { bid: 'free' },
];

// Experte auf Platz 0, die anderen Mittel; maxRound begrenzt die Laufzeit.
function run(seed, n, options, maxRound, onDecision) {
  let s = createGame({ seed, players: P(n), options });
  while (s.phase !== 'over' && s.round <= maxRound) {
    const L = legal(s);
    const seat = L.multi ? L.multi[0] : L.seat;
    let a;
    if (seat === 0) {
      const t0 = performance.now();
      a = experteAction(s, 0);
      if (onDecision) onDecision(s, L, a, performance.now() - t0);
    } else a = mittelAction(s, seat);
    s = applyAction(s, a);
  }
  return s;
}

test('Experte: in allen Ausgaben und Varianten nur gültige Züge, gleiche Lage → gleicher Zug', () => {
  let k = 0;
  SETUPS.forEach((options, i) => {
    const n = options.variant === 'einfarbig' ? 3 + (i % 2) : 3 + (i % 4);
    run(6100 + i, n, options, options.variant === 'maximus' ? 2 : 7, (s, L, a) => {
      if (k++ % 9 === 0) assert.deepEqual(experteAction(s, 0), a);
    });
  });
  assert.ok(k > 150, 'Entscheidungen: ' + k);
});

test('Experte braucht keinen Stich und spielt zuletzt: er nimmt die verlierende Karte', () => {
  const s0 = createGame({ seed: 2, players: P(3), options: { bid: 'free' } });
  s0.dealer = 2; s0.round = 2;
  const hands = [['b10', 'g1'], ['b3', 'g2'], ['b12', 'b2']];
  const used = new Set([...hands.flat(), 'r1']);
  let s = setupRound(s0, hands, ['r1', ...DECK.filter((c) => !used.has(c))]);
  for (const [seat, n] of [[0, 1], [1, 0], [2, 0]]) s = applyAction(s, { t: 'bid', seat, n });
  s = applyAction(s, { t: 'play', seat: 0, card: 'b10' });
  s = applyAction(s, { t: 'play', seat: 1, card: 'b3' });
  assert.equal(experteAction(s, 2).card, 'b2');
});

function scramble(s, me, seed) {
  const t = JSON.parse(JSON.stringify(s));
  const sizes = t.hands.map((h) => h.length);
  const pool = shuffle([...t.hands.filter((_, p) => p !== me).flat(), ...t.deck], makeRng(seed));
  let k = 0;
  t.hands = t.hands.map((h, p) => (p === me ? h : pool.slice(k, (k += sizes[p]))));
  t.deck = pool.slice(k);
  if (t.opts.bid === 'secret' || (t.opts.bid === 'hidden' && t.phase === 'bid')) t.bids = t.bids.map((b, p) => (p === me || b === null ? b : b + 1));
  return t;
}

test('Experte liest keine fremden Karten und keine geheimen Ansagen', () => {
  let checked = 0;
  for (const options of [{}, { bid: 'secret' }, { bid: 'hidden' }]) {
    run(6400 + checked, 4, options, 6, (s, L, a) => {
      if (L.phase !== 'play' && L.phase !== 'bid') return;
      assert.deepEqual(experteAction(scramble(s, 0, checked), 0), a);
      checked++;
    });
  }
  assert.ok(checked > 40, 'geprüft: ' + checked);
});

test('Experte rechnet schnell genug (Node): 95 % unter 60 ms, keine über 250 ms', () => {
  const times = [];
  for (let g = 0; g < 6; g++) run(6700 + g, 3 + (g % 4), g === 5 ? { edition: 'klassik', variant: 'maximus' } : {}, g === 5 ? 1 : 20, (s, L, a, ms) => times.push(ms));
  times.sort((a, b) => a - b);
  const p95 = times[Math.floor(times.length * 0.95)];
  assert.ok(p95 < 60, '95 %: ' + p95.toFixed(1) + ' ms');
  assert.ok(times[times.length - 1] < 250, 'Höchstwert: ' + times[times.length - 1].toFixed(1) + ' ms');
});
