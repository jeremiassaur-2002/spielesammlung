import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, waiting } from '../src/planet/engine.js';
import { viewFor } from '../src/planet/view.js';
import { looksRight } from '../src/planet/session.js';
import { botAction, botAnswer, makeRand, SKILL } from '../src/planet/bots.js';
import { graph } from '../src/planet/planet.js';
import { sum, allPoints, GOALS } from '../src/planet/rules.js';
import { playOut } from '../tools/planet-levels.mjs';
import { game, options, ready, main, act } from './planet-helpers.js';

function sound(s) {
  assert.ok(s.res.every((r) => r.every((x) => Number.isInteger(x) && x >= 0)), 'kein Lager wird negativ');
  const g = graph(s.b);
  s.own.forEach((o, k) => { if (o < 0) { assert.equal(s.lvl[k], 0); return; } assert.ok(s.lvl[k] === 1 || s.lvl[k] === 2); for (const q of g.nodeNodes[k]) assert.equal(s.own[q], -1, 'zwei Kuppeln nebeneinander'); });
  const all = [...s.deck, ...s.used, ...s.cards.flat()];
  assert.equal(all.length, s.b.cells.length === 24 ? 29 : 42, 'keine Fundkarte geht verloren');
  assert.ok(s.goals.every((x) => x.by === null || (x.by >= 0 && x.by < s.n && Object.hasOwn(GOALS, x.id))));
}

for (const n of [2, 3, 4, 6]) {
  test(`Zufällige erlaubte Züge zu ${n}: immer geht es weiter, nichts gerät durcheinander`, () => {
    for (let seed = 1; seed <= 4; seed++) {
      const rnd = makeRand(seed * 100 + n); const pick = (a) => a[Math.floor(rnd() * a.length)];
      let s = game(n, { target: 6 }, seed); let k = 0;
      while (s.phase !== 'over' && k++ < 6000) {
        const list = options(s, pick);
        assert.ok(list.length, 'kein Zug möglich in ' + s.phase);
        const build = list.filter((a) => ['dome', 'station', 'dig', 'card', 'deal'].includes(a.t));
        s = applyAction(s, build.length && rnd() < 0.7 ? pick(build) : pick(list));
        if (k % 10 === 0) sound(s);
      }
      sound(s); assert.equal(s.phase, 'over'); assert.ok(allPoints(s, s.winner) >= 6); assert.equal(s.winner, s.turn);
    }
  });
}

test('Die eigene Sicht verrät keine fremden Rohstoffe, Karten, Stapel oder Zufall', () => {
  let seen = 0;
  playOut({ seed: 3, levels: ['mittel', 'schwer', 'leicht'], onStep(s) {
    if (s.phase === 'over' || seen++ % 7) return;
    for (const seat of [0, 1, 2, null]) {
      const v = viewFor(s, seat);
      for (const k of ['rng', 'deck', 'used']) assert.ok(!(k in v));
      for (let i = 0; i < 3; i++) { if (i === seat) continue; assert.equal(v.res[i], null); assert.equal(v.cards[i], null); assert.equal(v.count[i], sum(s.res[i])); assert.equal(v.hands[i], s.cards[i].length); }
      for (const e of v.ev) { if (e.e === 'dig' && e.seat !== seat) assert.ok(!('card' in e)); if (e.e === 'steal' && e.seat !== seat && e.from !== seat) assert.ok(!('r' in e)); }
      assert.ok(looksRight({ ...JSON.parse(JSON.stringify(v)), left: null }));
      // Tauscht man alles Verdeckte aus, bleibt die Sicht gleich
      const t = { ...s, rng: [9, 9, 9, 9], deck: s.deck.slice().reverse(), used: s.used.slice().reverse(), res: s.res.map((r, i) => (i === seat ? r : [r[4], r[0], r[1], r[2], r[3]])), cards: s.cards.map((c, i) => (i === seat ? c : c.map(() => 'fossil'))) };
      assert.deepEqual(viewFor(t, seat), v);
    }
  } });
  const end = playOut({ seed: 3, levels: ['mittel', 'schwer', 'leicht'] }).s;
  assert.ok(viewFor(end, 0).cards.every(Array.isArray), 'am Ende liegt alles offen');
});

test('Kaputte Sichten werden nicht gezeichnet', () => {
  const v = JSON.parse(JSON.stringify({ ...viewFor(main(3), 0), left: null }));
  assert.ok(looksRight(v));
  const bad = [(x) => { x.b.cells[0].n[0] = 999; }, (x) => { x.b.nodes[0] = ['<img>', 1]; }, (x) => { x.own[0] = 7; }, (x) => { x.b.cells[1].num = '<b>'; }, (x) => { x.res[0] = null; }, (x) => { x.players[0].name = {}; }, (x) => { x.goals[0].id = '__proto__'; },
    (x) => { x.ev.push({ i: 1, e: 'x', seat: 9 }); }, (x) => { x.dice = [1, '6']; }, (x) => { x.offer = { id: 1, give: [1], want: [1, 0, 0, 0, 0], answers: {} }; }, (x) => { x.cards[0] = ['constructor']; }, (x) => { x.ship = -1; }, (x) => { x.b.edges.length = 500; }, (x) => { x.phase = 'x'; }];
  for (const f of bad) { const x = JSON.parse(JSON.stringify(v)); f(x); assert.equal(looksRight(x), false, String(f)); }
  for (const x of [null, 5, [], {}, { n: 3 }]) assert.equal(looksRight(x), false);
});

test('Computer aller Stufen spielen von 2 bis 6 Plätzen regelgerecht zu Ende', () => {
  let seed = 50;
  for (const levels of [['leicht', 'leicht'], ['schwer', 'mittel'], ['mittel', 'leicht', 'schwer'], ['schwer', 'schwer', 'schwer', 'schwer'], ['mittel', 'leicht', 'schwer', 'mittel', 'leicht', 'schwer']]) {
    for (const cfg of [{}, { target: 6, planet: 'gross' }]) { const { s } = playOut({ seed: seed++, levels, cfg }); assert.equal(s.phase, 'over'); assert.ok(s.round < 60, 'dauert zu lange: ' + s.round); sound(s); }
  }
});

test('Computer raten nicht mit fremdem Wissen: gleiche Sicht, gleicher Zug', () => {
  let k = 0;
  playOut({ seed: 8, levels: ['schwer', 'schwer', 'schwer'], onStep(s) {
    if (k++ % 9 || s.offer) return;
    const i = waiting(s)[0];
    const t = { ...s, deck: s.deck.slice().reverse(), res: s.res.map((r, j) => (j === i ? r : [r[2], r[3], r[4], r[0], r[1]])), cards: s.cards.map((c, j) => (j === i ? c : c.map(() => 'fossil'))) };
    assert.deepEqual(botAction(viewFor(t, i), 'schwer', makeRand(1)), botAction(viewFor(s, i), 'schwer', makeRand(1)));
  } });
});

test('Schwer verkauft nichts an jemanden kurz vor dem Sieg', () => {
  const s = main(2); s.goals = [{ id: 'netz', by: s.turn }, { id: 'alle', by: s.turn }, { id: 'funde', by: s.turn }];
  const t = act(s, 'offer', { give: [3, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] });
  assert.equal(botAnswer(viewFor(t, 1 - s.turn), 'schwer', makeRand(1)).yes, false);
});

for (const [good, weak, min] of [['schwer', 'mittel', 0.55], ['mittel', 'leicht', 0.65]]) {
  test(`${good} gewinnt deutlich öfter als ${weak}`, () => {
    let wins = 0; const n = 60;
    for (let g = 0; g < n; g++) { const levels = g % 2 ? [good, weak] : [weak, good]; const { s } = playOut({ seed: 700 + g, levels, cfg: { target: 8 } }); if (levels[s.winner] === good) wins++; }
    assert.ok(wins / n >= min, `${wins} von ${n}`);
  });
}

test('Stufen: Leicht handelt nicht von sich aus, alle Aufbauzüge sind erlaubt', () => {
  assert.equal(SKILL.leicht.offers, 0);
  const s = ready(4); assert.equal(s.phase, 'roll');
});
