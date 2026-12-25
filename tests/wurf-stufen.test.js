// Noch ein Wurf: Sind die drei Stufen wirklich verschieden stark? Eigene Datei, weil es viele Partien braucht.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction } from '../src/wurf/engine.js';
import { normalize } from '../src/wurf/config.js';
import { botAction } from '../src/wurf/bots.js';

function makeRand(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const make = (n, cfg = {}, first = 0) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: true })), cfg: normalize(cfg), first });
const dice = (r) => () => [0, 0, 0, 0].map(() => 1 + Math.floor(r() * 6));

function play(levels, seed, cfg = {}, first = 0) {
  const r = makeRand(seed);
  let s = make(levels.length, cfg, first);
  let k = 0;
  while (s.phase !== 'end') {
    assert.ok(++k < 20000, 'hängt');
    s = s.phase === 'bust' ? applyAction(s, { t: 'next' }) : applyAction(s, { ...botAction(s, levels[s.turn], r), seat: s.turn, step: s.step }, dice(r));
  }
  return s;
}

test('Die Stufen sind spürbar verschieden stark', () => {
  const duel = (a, b, games) => { let won = 0; for (let g = 0; g < games; g++) if (play([a, b], 1000 + g, {}, g % 2).winners[0] === 0) won++; return won / games; };
  const ml = duel('mittel', 'leicht', 400);
  const sm = duel('schwer', 'mittel', 160);
  assert.ok(ml > 0.68 && ml < 0.92, 'Mittel gegen Leicht: ' + ml);
  assert.ok(sm > 0.55, 'Schwer gegen Mittel: ' + sm);
});
