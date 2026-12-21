import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal } from '../src/engine.js';
import { mittelAction } from '../src/bot.js';
import { makeRng, shuffle } from '../src/rng.js';
import { ULTRA, ultraAction, ultraGen } from '../src/ai/ultra.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true }));
// Kleiner Rechenumfang, damit die Tests schnell bleiben (die Logik ist dieselbe).
const FAST = { ...ULTRA, budget: 2500, bidBudget: 2500, minWorlds: 4, maxWorlds: 12 };
const ALL_HOUSE = ['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'];

function run(seed, n, options, maxRound, onDecision, o = FAST) {
  let s = createGame({ seed, players: P(n), options });
  while (s.phase !== 'over' && s.round <= maxRound) {
    const L = legal(s);
    const seat = L.multi ? L.multi[0] : L.seat;
    let a;
    if (seat === 0) {
      a = ultraAction(s, 0, o);
      if (onDecision) onDecision(s, L, a);
    } else a = mittelAction(s, seat);
    s = applyAction(s, a);
  }
  return s;
}

test('Ultra: gültige Züge in allen Phasen und Ausgaben, gleiche Lage → gleicher Zug', () => {
  const setups = [
    {}, { house: ALL_HOUSE }, { house: ALL_HOUSE, bid: 'hidden' }, { edition: 'j20', wolke: 'end' }, { bid: 'secret' },
    { edition: 'klassik', variant: 'hellsehen' }, { edition: 'klassik', variant: 'einfarbig' }, { edition: 'klassik', variant: 'maximus' },
  ];
  const phases = new Set();
  let k = 0;
  setups.forEach((options, i) => {
    const n = options.variant === 'einfarbig' ? 3 : 3 + (i % 4);
    run(8100 + i, n, options, options.variant === 'maximus' ? 1 : 6, (s, L, a) => {
      phases.add(L.phase);
      if (k++ % 7 === 0) assert.deepEqual(ultraAction(s, 0, FAST), a);
    });
  });
  for (const ph of ['bid', 'play']) assert.ok(phases.has(ph), ph);
  assert.ok(k > 120, 'Entscheidungen: ' + k);
});

test('Ultra entscheidet auch Elster und Dirigent', () => {
  const phases = new Set();
  for (let g = 0; g < 8 && !(phases.has('elster') && phases.has('dirigent')); g++) {
    run(8300 + g, 4, { house: ALL_HOUSE }, 9, (s, L) => phases.add(L.phase));
  }
  assert.ok(phases.has('elster') && phases.has('dirigent'), [...phases].join(','));
});

function scramble(s, me, seed) {
  const t = JSON.parse(JSON.stringify(s));
  const sizes = t.hands.map((h) => h.length);
  const pool = shuffle([...t.hands.filter((_, p) => p !== me).flat(), ...t.deck], makeRng(seed));
  let k = 0;
  t.hands = t.hands.map((h, p) => (p === me ? h : pool.slice(k, (k += sizes[p]))));
  t.deck = pool.slice(k);
  if (t.opts.bid === 'secret' || (t.opts.bid === 'hidden' && t.phase === 'bid')) {
    const bump = (b) => (b === null || b === undefined ? b : b + 1);
    t.bids = t.bids.map((b, p) => (p === me ? b : bump(b)));
    if (t.bidsAt) t.bidsAt = t.bidsAt.map((b, p) => (p === me ? b : bump(b)));
  }
  return t;
}

test('Ultra liest keine fremden Karten und keine geheimen Ansagen', () => {
  let checked = 0;
  for (const options of [{}, { bid: 'secret' }, { bid: 'hidden' }, { house: ALL_HOUSE }]) {
    run(8400 + checked, 4, options, 5, (s, L, a) => {
      if (L.phase !== 'play' && L.phase !== 'bid') return;
      assert.deepEqual(ultraAction(scramble(s, 0, checked), 0, FAST), a);
      checked++;
    });
  }
  assert.ok(checked > 50, 'geprüft: ' + checked);
});

test('Ultra: Frist sofort abgelaufen → trotzdem ein gültiger Zug', () => {
  let s = createGame({ seed: 8600, players: P(5), options: {} });
  let n = 0;
  while (s.phase !== 'over' && s.round <= 4) {
    const L = legal(s);
    const seat = L.multi ? L.multi[0] : L.seat;
    let a;
    if (seat === 0) {
      const g = ultraGen(s, 0, ULTRA, { timeUp: () => true });
      let r = g.next();
      while (!r.done) r = g.next();
      a = r.value; n++;
    } else a = mittelAction(s, seat);
    s = applyAction(s, a);
  }
  assert.ok(n >= 10, 'Züge: ' + n);
});
