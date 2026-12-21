import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStats, statsHTML } from '../src/stats.js';
import { createGame, applyAction, legal, botAction } from '../src/game.js';
import { makeEntry } from '../src/archive.js';

// Wizard-Partie von Hand: zwei Runden, Platz 0 ist dieses Gerät.
const roster = [
  { id: 'me', name: 'Jeremias', bot: false },
  { id: 'anna', name: 'Anna', bot: false },
  { id: 'c1', name: 'Rechner', bot: true, lvl: 'experte' },
];
const wiz = (id, ts, rounds, totals, winners) => ({
  id, ts, v: 'zst-2.4.0', seed: 1, cfg: { game: 'wizard' }, mySeat: 0, roster, log: [], totals, winners,
  history: rounds.map(([bids, tricks, delta], r) => ({ round: r + 1, bids, tricks, delta, totals: [0, 0, 0] })),
});

test('Statistik Wizard: Partien, Siege, Treffer, Ansage zu hoch/zu tief, Punkte', () => {
  const archive = [
    wiz('g1', 2, [[[1, 0, 1], [1, 1, 0], [30, -10, -10]], [[2, 1, 0], [1, 1, 0], [-10, 30, 20]]], [20, 20, 10], [0, 1]),
    wiz('g2', 1, [[[0, 0, 1], [0, 1, 0], [20, -10, -10]]], [20, -10, -10], [0]),
  ];
  const S = computeStats(archive, 'me');
  assert.equal(S.wizard.games, 2);
  const me = S.wizard.rows[0];
  assert.equal(me.me, true);
  assert.equal(me.name, 'Jeremias');
  assert.deepEqual([me.games, me.wins, me.rounds, me.hits, me.high, me.low], [2, 2, 3, 2, 1, 0]);
  assert.equal(me.avgGame, 20);
  assert.equal(me.avgRound, (30 - 10 + 20) / 3);
  assert.equal(me.best, 20);
  const anna = S.wizard.rows.find((r) => r.name === 'Anna');
  assert.deepEqual([anna.games, anna.wins, anna.hits, anna.high, anna.low], [2, 1, 1, 0, 2]);
  const bot = S.wizard.rows.find((r) => r.bot);
  assert.equal(bot.name, 'Computer (Experte)');
  assert.equal(S.wizard.rows.indexOf(bot), 2, 'Menschen zuerst, Computer danach');
  assert.equal(S.extreme.games, 0);
});

test('Statistik: Computer derselben Stufe zusammen, Menschen nach Gerät, neuester Name', () => {
  const r2 = roster.map((p) => (p.id === 'anna' ? { ...p, name: 'Anna B.' } : p.id === 'c1' ? { ...p, id: 'c9', name: 'Kiste' } : p));
  const a = wiz('g1', 1, [[[0, 0, 0], [0, 0, 1], [20, 20, -10]]], [20, 20, -10], [0, 1]);
  const b = { ...wiz('g2', 5, [[[0, 0, 0], [0, 0, 1], [20, 20, -10]]], [20, 20, -10], [0, 1]), roster: r2 };
  const S = computeStats([a, b], 'me');
  assert.equal(S.wizard.rows.filter((r) => r.bot).length, 1);
  assert.equal(S.wizard.rows.find((r) => r.bot).games, 2);
  assert.equal(S.wizard.rows.find((r) => r.key === 'h:anna').name, 'Anna B.');
});

test('Statistik Extreme: Strafpunkte, Siege, Magier-Anteil aus echten Partien', () => {
  const players = [
    { id: 'me', name: 'Jeremias', bot: false },
    { id: 'b1', name: 'B1', bot: true, lvl: 'mittel' },
    { id: 'b2', name: 'B2', bot: true, lvl: 'mittel' },
    { id: 'b3', name: 'B3', bot: true, lvl: 'leicht' },
  ];
  const entries = [];
  for (let g = 0; g < 2; g++) {
    let s = createGame({ seed: 70 + g, players, options: { game: 'extreme' } });
    const log = [];
    while (s.phase !== 'over') { const a = botAction(s, legal(s).seat); log.push(a); s = applyAction(s, a); }
    entries.push(makeEntry({ gameId: 'x' + g, seed: 70 + g, cfg: { game: 'extreme' }, roster: players, mySeat: 0, log, state: s, ts: g }));
  }
  const S = computeStats(entries, 'me');
  assert.equal(S.extreme.games, 2);
  const me = S.extreme.rows[0];
  assert.equal(me.me, true);
  assert.equal(me.rounds, entries.reduce((a, e) => a + e.history.length, 0));
  assert.equal(me.avgGame, (entries[0].totals[0] + entries[1].totals[0]) / 2);
  assert.equal(me.magician, entries.reduce((a, e) => a + e.history.filter((h) => h.magician === 0).length, 0));
  const mittel = S.extreme.rows.find((r) => r.key === 'c:mittel');
  assert.equal(mittel.games, 4, 'zwei Mittel-Computer je Partie zählen zusammen');
});

test('Statistik als HTML: Du zuerst, leere Liste mit Hinweis', () => {
  const html = statsHTML(computeStats([wiz('g1', 2, [[[1, 0, 1], [1, 1, 0], [30, -10, -10]]], [30, -10, -10], [0])], 'me'));
  assert.match(html, /<h3>Statistik<\/h3>/);
  assert.match(html, /Wizard/);
  assert.ok(html.indexOf('Du') < html.indexOf('Anna'));
  assert.match(html, /100 %/);
  assert.match(statsHTML(computeStats([], 'me')), /Noch keine Partien/);
});
