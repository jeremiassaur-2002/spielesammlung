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
