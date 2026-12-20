import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal } from '../src/extreme.js';
import { xBotAction } from '../src/xbot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'S' + i, bot: true }));

// Einfacher Gegner: nimmt nie Chips, spielt die erste erlaubte Karte.
function naive(s, seat) {
  const L = legal(s);
  if (L.phase === 'predict') return { t: 'predict', seat, take: {} };
  if (L.phase === 'play') return { t: 'play', seat, card: L.plays[0] };
  return { t: 'return', seat, chip: L.options[0] };
}

function run(n, seed, policyFor) {
  let s = createGame({ seed, players: P(n), options: { game: 'extreme' } });
  let steals = 0; let mags = 0;
  while (s.phase !== 'over') {
    const seat = legal(s).seat;
    s = applyAction(s, policyFor(seat)(s, seat));
    for (const e of s.events) if (e.e === 'predict') { steals += e.steal.length; mags += e.magician ? 1 : 0; }
  }
  return { s, steals, mags };
}

test('Computer spielen je 20 Partien mit 3, 4 und 5 Personen fehlerfrei zu Ende', () => {
  let steals = 0; let mags = 0;
  for (const n of [3, 4, 5]) {
    for (let seed = 1; seed <= 20; seed++) {
      const r = run(n, seed * 7919 + n, () => xBotAction);
      assert.equal(r.s.phase, 'over');
      steals += r.steals; mags += r.mags;
    }
  }
  assert.ok(steals > 0, 'Nehmen bei leerer Farbe kommt vor');
  assert.ok(mags > 0, 'Der Magier wird manchmal genommen');
});

test('Computer schneidet besser ab als „nie Chips nehmen“', () => {
  let bot = 0; let botN = 0; let nai = 0; let naiN = 0;
  for (let g = 0; g < 40; g++) {
    const weak = g % 4;
    const { s } = run(4, 1000 + g, (seat) => (seat === weak ? naive : xBotAction));
    s.scores.forEach((x, i) => { if (i === weak) { nai += x; naiN++; } else { bot += x; botN++; } });
  }
  const b = bot / botN; const w = nai / naiN;
  assert.ok(b < w * 0.85, `Computer ${b.toFixed(1)} vs. nie Chips ${w.toFixed(1)}`);
});
