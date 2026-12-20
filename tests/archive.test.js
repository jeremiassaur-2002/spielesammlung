import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, ENGINE_VERSION } from '../src/engine.js';
import { botAction } from '../src/bot.js';
import { makeEntry, addEntry, tricksOf } from '../src/archive.js';

const roster = (n) => Array.from({ length: n }, (_, i) => ({ id: 'd' + i, name: 'P' + i, bot: i > 0 }));

function finished(seed, n, cfg) {
  let s = createGame({ seed, players: roster(n), options: cfg });
  const log = [];
  while (s.phase !== 'over') { const a = botAction(s, legal(s).seat); log.push(a); s = applyAction(s, a); }
  return { s, log };
}

test('makeEntry: Punkteblock, Endstand, Sieger und alles zum Nachspielen', () => {
  const { s, log } = finished(41, 4, { edition: 'j25' });
  const e = makeEntry({ gameId: 'g1', seed: 41, cfg: s.opts, roster: roster(4), mySeat: 0, log, state: s, ts: 1000 });
  assert.equal(e.id, 'g1');
  assert.equal(e.v, ENGINE_VERSION);
  assert.equal(e.history.length, 15);
  assert.deepEqual(e.totals, s.scores);
  const best = Math.max(...s.scores);
  assert.deepEqual(e.winners, s.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0));
  assert.equal(e.log.length, log.length);
  assert.deepEqual(e.roster.map((p) => p.name), ['P0', 'P1', 'P2', 'P3']);
});

test('makeEntry: geteilter Sieg bei Gleichstand', () => {
  const e = makeEntry({ gameId: 'x', seed: 1, cfg: {}, roster: roster(3), mySeat: 1, log: [], state: { scores: [50, 70, 70], history: [] }, ts: 1 });
  assert.deepEqual(e.winners, [1, 2]);
});

test('addEntry: neueste zuerst, gleiche Partie ersetzt, höchstens 100', () => {
  let list = [];
  for (let i = 0; i < 105; i++) list = addEntry(list, { id: 'g' + i, ts: i });
  assert.equal(list.length, 100);
  assert.equal(list[0].id, 'g104');
  list = addEntry(list, { id: 'g50', ts: 500 });
  assert.equal(list.length, 100);
  assert.equal(list[0].id, 'g50');
  assert.equal(list.filter((e) => e.id === 'g50').length, 1);
});

test('tricksOf: Stiche je Runde wie im Spiel, bei anderer Version null', () => {
  const { s, log } = finished(42, 3, { bid: 'hidden' });
  const e = makeEntry({ gameId: 'g2', seed: 42, cfg: s.opts, roster: roster(3), mySeat: 0, log, state: s, ts: 1 });
  const rounds = tricksOf(e);
  assert.equal(rounds.length, 20);
  rounds.forEach((r, i) => {
    assert.equal(r.round, i + 1);
    assert.equal(r.tricks.length, i + 1, 'so viele Stiche wie Karten');
    const won = [0, 0, 0];
    for (const t of r.tricks) if (!t.bomb) won[t.winner]++;
    assert.deepEqual(won, s.history[i].tricks);
  });
  assert.equal(tricksOf({ ...e, v: 'zst-0.1.0' }), null);
});

test('Archiv Extreme: Sieger hat die wenigsten Strafpunkte, Stiche lassen sich nachspielen', async () => {
  const g = await import('../src/game.js');
  let s = g.createGame({ seed: 77, players: roster(3), options: { game: 'extreme' } });
  const log = [];
  while (s.phase !== 'over') { const a = g.botAction(s, g.legal(s).seat); log.push(a); s = g.applyAction(s, a); }
  const e = makeEntry({ gameId: 'x1', seed: 77, cfg: s.opts, roster: roster(3), mySeat: 0, log, state: s, ts: 5 });
  const best = Math.min(...s.scores);
  assert.deepEqual(e.winners, s.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0));
  const rounds = tricksOf(e);
  assert.equal(rounds.length, 6);
  assert.ok(rounds.every((r) => r.tricks.length === 15));
});

test('Archiv: Wizard-Partien der Version 2.0.0 bleiben nachspielbar, fremde Versionen nicht', () => {
  const { s, log } = finished(43, 3, {});
  const e = makeEntry({ gameId: 'old', seed: 43, cfg: s.opts, roster: roster(3), mySeat: 0, log, state: s, ts: 1 });
  assert.ok(tricksOf({ ...e, v: 'zst-2.0.0' }));
  assert.equal(tricksOf({ ...e, v: 'zst-1.0.0' }), null);
});

test('Archiv-Kader behält die Stufe der Computer', () => {
  const r = [{ id: 'h', name: 'Ich', bot: false }, { id: 'a', name: 'A', bot: true, lvl: 'experte' }, { id: 'b', name: 'B', bot: true }];
  const e = makeEntry({ gameId: 'y', seed: 1, cfg: {}, roster: r, mySeat: 0, log: [], state: { scores: [1, 2, 3], history: [] }, ts: 1 });
  assert.deepEqual(e.roster, [{ id: 'h', name: 'Ich', bot: false }, { id: 'a', name: 'A', bot: true, lvl: 'experte' }, { id: 'b', name: 'B', bot: true, lvl: 'mittel' }]);
});
