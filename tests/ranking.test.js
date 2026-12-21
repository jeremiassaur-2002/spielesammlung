import test from 'node:test';
import assert from 'node:assert/strict';
import { ranking, rankingHTML } from '../src/ranking.js';
import { createGame, applyAction, legal, botAction } from '../src/game.js';

// Wizard von Hand: drei Spieler, vier Runden. h: [bids, tricks, delta]
const rounds = [
  [[1, 0, 1], [1, 0, 0], [30, 20, -10]],
  [[2, 1, 0], [2, 1, 0], [40, 30, 20]],
  [[0, 2, 1], [1, 1, 1], [-10, -10, 30]],
  [[1, 0, 3], [1, 1, 2], [30, -10, -10]],
];
const history = rounds.map(([bids, tricks, delta], r) => ({ round: r + 1, bids, tricks, delta }));
const sum = (i) => rounds.reduce((a, x) => a + x[2][i], 0);

test('Rangliste Wizard: Plätze mit Gleichstand, Treffer, beste Runde, Serie, Stiche, höchste getroffene Ansage', () => {
  const totals = [sum(0), sum(1), sum(2)];
  assert.deepEqual(totals, [90, 30, 30]);
  const r = ranking({ kind: 'wizard', names: ['Ada', 'Ben', 'Cleo'], history, totals });
  assert.deepEqual(r.rows.map((x) => [x.name, x.place, x.total]), [['Ada', 1, 90], ['Ben', 2, 30], ['Cleo', 2, 30]]);
  const ada = r.rows[0];
  assert.deepEqual([ada.hits, ada.rounds, ada.streak, ada.tricks], [3, 4, 2, 5]);
  assert.deepEqual(ada.best, { delta: 40, round: 2 });
  assert.deepEqual(ada.bold, { bid: 2, round: 2 });
  const cleo = r.rows[2];
  assert.deepEqual([cleo.hits, cleo.streak, cleo.bold], [2, 2, { bid: 1, round: 3 }]);
  const aw = Object.fromEntries(r.awards.map((a) => [a.title, a]));
  assert.deepEqual(aw.Treffsicher.seats, [0]);
  assert.equal(aw.Treffsicher.text, '3 von 4 Ansagen getroffen');
  assert.deepEqual(aw['Längste Serie'].seats, [0, 1, 2], 'Gleichstand: alle');
  assert.equal(aw['Längste Serie'].text, '2 Runden in Folge getroffen');
  assert.equal(aw['Beste Runde'].text, '+40 in Runde 2');
  assert.deepEqual(aw.Stichsammler.seats, [0]);
  assert.equal(aw['Mutigste Ansage'].text, '2 Stiche angesagt und gemacht (Runde 2)');
});

test('Rangliste: Auszeichnungen nur ab ihrer Schwelle', () => {
  const h = [{ round: 1, bids: [1, 1, 1], tricks: [0, 0, 1], delta: [-10, -10, 30] }];
  const r = ranking({ kind: 'wizard', names: ['A', 'B', 'C'], history: h, totals: [-10, -10, 30] });
  const titles = r.awards.map((a) => a.title);
  assert.ok(!titles.includes('Längste Serie'), 'Serie erst ab 2');
  assert.ok(!titles.includes('Mutigste Ansage'), 'erst ab 2 angesagten Stichen');
  assert.deepEqual(r.rows.map((x) => x.place), [1, 2, 2]);
});

test('Rangliste Extreme: wenigste Strafpunkte vorn, Runden ohne Strafpunkte, Stiche, Magier', () => {
  const players = ['Ada', 'Ben', 'Cleo', 'Dora'].map((name, i) => ({ id: 'p' + i, name, bot: true, lvl: 'mittel' }));
  let s = createGame({ seed: 77, players, options: { game: 'extreme' } });
  while (s.phase !== 'over') s = applyAction(s, botAction(s, legal(s).seat));
  const r = ranking({ kind: 'extreme', names: players.map((p) => p.name), history: s.history, totals: s.scores });
  const sorted = r.rows.map((x) => x.total);
  assert.deepEqual(sorted, [...sorted].sort((a, b) => a - b));
  for (const row of r.rows) {
    assert.equal(row.total, s.scores[row.seat]);
    assert.equal(row.clean, s.history.filter((h) => h.points[row.seat] === 0).length);
    assert.equal(row.tricks, s.history.reduce((a, h) => a + h.won[row.seat], 0));
    assert.equal(row.magician, s.history.filter((h) => h.magician === row.seat).length);
    assert.equal(row.place, 1 + r.rows.filter((x) => x.total < row.total).length);
  }
  const titles = r.awards.map((a) => a.title);
  assert.ok(titles.includes('Stichsammler'));
  if (s.history.some((h) => h.magician !== null && h.magician !== undefined)) assert.ok(titles.includes('Bester Magier'));
});

test('Rangliste als HTML: Medaillen, „du“, Namen maskiert, Auszeichnungen', () => {
  const r = ranking({ kind: 'wizard', names: ['Ada', '<b>Ben</b>', 'Cleo'], history, totals: [90, 30, 30] });
  const h = rankingHTML(r, 1);
  assert.match(h, /<h4 class="sub">Rangliste<\/h4>/);
  assert.match(h, /🥇/);
  assert.equal((h.match(/🥈/g) || []).length, 2, 'zwei Zweite');
  assert.ok(!h.includes('🥉'), 'kein Dritter, wenn zwei Zweite');
  assert.ok(h.includes('&lt;b&gt;Ben&lt;/b&gt; (du)'));
  assert.ok(!h.includes('<b>Ben</b>'));
  assert.match(h, /Auszeichnungen/);
  assert.match(h, /🎯/);
  assert.match(h, /3\/4/);
  const x = rankingHTML(ranking({ kind: 'extreme', names: ['A', 'B', 'C'], history: [{ round: 1, points: [0, 4, 9], won: [2, 1, 3], magician: 2 }], totals: [0, 4, 9] }), null);
  assert.match(x, /Strafpunkte/);
  assert.match(x, /🧼/);
});
