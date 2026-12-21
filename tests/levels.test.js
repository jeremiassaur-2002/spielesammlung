import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, LEVEL_NAMES, LEVEL_HINTS, normalizeLevel, levelOf } from '../src/levels.js';
import { createGame } from '../src/game.js';

test('vier Stufen mit Namen und Erklärung; Unbekanntes wird Mittel', () => {
  assert.deepEqual(LEVELS, ['leicht', 'mittel', 'schwer', 'experte']);
  assert.deepEqual(LEVELS.map((l) => LEVEL_NAMES[l]), ['Leicht', 'Mittel', 'Schwer', 'Experte']);
  for (const l of LEVELS) assert.ok(LEVEL_HINTS[l].length > 10, l);
  assert.equal(normalizeLevel('experte'), 'experte');
  assert.equal(normalizeLevel('x'), 'mittel');
  assert.equal(normalizeLevel(undefined), 'mittel');
});

test('levelOf: Computer spielen ihre Stufe, Menschen die Vertretungs-Stufe des Spielleiters', () => {
  const players = [
    { id: 'h', name: 'Mensch', bot: false },
    { id: 'a', name: 'A', bot: true, lvl: 'experte' },
    { id: 'b', name: 'B', bot: true },
    { id: 'c', name: 'C', bot: true, lvl: 'quatsch' },
  ];
  const s = createGame({ seed: 5, players, options: { standIn: 'schwer' } });
  assert.deepEqual(s.players.map((p) => p.lvl), [undefined, 'experte', 'mittel', 'mittel']);
  assert.deepEqual([0, 1, 2, 3].map((i) => levelOf(s, i)), ['schwer', 'experte', 'mittel', 'mittel']);
  const x = createGame({ seed: 5, players: players.slice(0, 3), options: { game: 'extreme' } });
  assert.deepEqual([0, 1, 2].map((i) => levelOf(x, i)), ['mittel', 'experte', 'mittel']);
});

import { applyAction, legal, botAction } from '../src/game.js';
import { mittelAction } from '../src/bot.js';
import { leichtAction } from '../src/ai/leicht.js';
import { schwerAction } from '../src/ai/schwer.js';
import { experteAction } from '../src/ai/experte.js';
import { xBotAction } from '../src/xbot.js';

const L4 = ['leicht', 'mittel', 'schwer', 'experte'];
const roster = (lvls, humans = []) => lvls.map((lvl, i) => (humans.includes(i) ? { id: 'h' + i, name: 'H' + i, bot: false } : { id: 'c' + i, name: 'C' + i, bot: true, lvl }));

test('botAction spielt die Stufe des Platzes: Computer ihre eigene, Menschen die Vertretung', () => {
  let s = createGame({ seed: 31, players: roster(L4, [1]), options: { standIn: 'leicht' } });
  const fn = { leicht: leichtAction, mittel: mittelAction, schwer: schwerAction, experte: experteAction };
  const seen = new Set();
  while (s.phase !== 'over' && s.round <= 4) {
    const L = legal(s);
    const seat = L.multi ? L.multi[0] : L.seat;
    const want = seat === 1 ? 'leicht' : L4[seat];
    const a = botAction(s, seat);
    assert.deepEqual(a, fn[want](s, seat));
    seen.add(seat);
    s = applyAction(s, a);
  }
  assert.equal(seen.size, 4);
});

test('Extreme: botAction spielt ebenfalls die Stufe des Platzes, Vertretung nach Regel', async () => {
  const { xLeichtAction } = await import('../src/ai/xleicht.js');
  const { xSchwerAction } = await import('../src/ai/xschwer.js');
  const { xExperteAction } = await import('../src/ai/xexperte.js');
  const fn = { leicht: xLeichtAction, mittel: xBotAction, schwer: xSchwerAction, experte: xExperteAction };
  let x = createGame({ seed: 31, players: roster(L4, [2]), options: { game: 'extreme', standIn: 'experte' } });
  const seen = new Set();
  while (x.phase !== 'over' && x.actionCount < 40) {
    const seat = legal(x).seat;
    const want = seat === 2 ? 'experte' : L4[seat];
    const a = botAction(x, seat);
    assert.deepEqual(a, fn[want](x, seat));
    seen.add(seat);
    x = applyAction(x, a);
  }
  assert.equal(seen.size, 4);
});

test('Langlauf: gemischte Stufen in allen Ausgaben, Varianten, Ansage- und Wolke-Regeln ohne ungültigen Zug', () => {
  const setups = [
    {}, { wolke: 'end' }, { bid: 'free' }, { bid: 'hidden' }, { bid: 'secret' }, { edition: 'j20', wolke: 'trick' }, { edition: 'j25' },
    { edition: 'klassik' }, { edition: 'klassik', variant: 'hellsehen' }, { edition: 'klassik', variant: 'einfarbig' }, { edition: 'klassik', variant: 'maximus' },
  ];
  for (let g = 0; g < 60; g++) {
    const options = { ...setups[g % setups.length], standIn: L4[g % 4] };
    const n = options.variant === 'einfarbig' ? 3 + (g % 2) : 3 + (g % 4);
    const lvls = Array.from({ length: n }, (_, i) => L4[(g + i) % 4]);
    let s = createGame({ seed: 12000 + g, players: roster(lvls, g % 5 === 0 ? [0] : []), options });
    const stop = options.variant === 'maximus' ? 1 : 5;
    while (s.phase !== 'over' && s.round <= stop) {
      const L = legal(s);
      s = applyAction(s, botAction(s, L.multi ? L.multi[0] : L.seat));
    }
  }
});

// Duplikat: Stufe auf Platz i gegen 3× Mittel, verglichen mit 4× Mittel auf denselben Karten (erste 6 Runden).
function duel(lvl, deals) {
  let sum = 0; let k = 0;
  for (let d = 0; d < deals; d++) {
    const seed = 14000 + d;
    const play = (lvls) => {
      let s = createGame({ seed, players: roster(lvls) });
      while (s.phase !== 'over' && s.round <= 6) { const L = legal(s); s = applyAction(s, botAction(s, L.multi ? L.multi[0] : L.seat)); }
      return s.scores;
    };
    const base = play(['mittel', 'mittel', 'mittel', 'mittel']);
    for (let i = 0; i < 4; i++) {
      const lv = ['mittel', 'mittel', 'mittel', 'mittel'];
      lv[i] = lvl;
      sum += play(lv)[i] - base[i]; k++;
    }
  }
  return sum / k;
}

// Extreme: Strafpunkte, weniger ist besser (4 Personen, ganze Partie = 4 Runden).
function duelX(lvl, deals) {
  let sum = 0; let k = 0;
  for (let d = 0; d < deals; d++) {
    const play = (lvls) => {
      let s = createGame({ seed: 15000 + d, players: roster(lvls), options: { game: 'extreme' } });
      while (s.phase !== 'over') { const L = legal(s); s = applyAction(s, botAction(s, L.seat)); }
      return s.scores;
    };
    const base = play(['mittel', 'mittel', 'mittel', 'mittel']);
    for (let i = 0; i < 4; i++) {
      const lv = ['mittel', 'mittel', 'mittel', 'mittel'];
      lv[i] = lvl;
      sum += play(lv)[i] - base[i]; k++;
    }
  }
  return sum / k;
}

test('Extreme-Staffelung (kleine Stichprobe, feste Seeds): Leicht hat mehr, Experte weniger Strafpunkte als Mittel', () => {
  const easy = duelX('leicht', 6);
  const expert = duelX('experte', 3);
  assert.ok(easy > 0, 'Leicht gegen Mittel: ' + easy.toFixed(1));
  assert.ok(expert < 0, 'Experte gegen Mittel: ' + expert.toFixed(1));
});

test('Staffelung (kleine Stichprobe, feste Seeds): Leicht < Mittel < Experte', () => {
  const easy = duel('leicht', 8);
  const expert = duel('experte', 6);
  assert.ok(easy < 0, 'Leicht gegen Mittel: ' + easy.toFixed(1));
  assert.ok(expert > 0, 'Experte gegen Mittel: ' + expert.toFixed(1));
});
