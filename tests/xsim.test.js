import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, roundPoints } from '../src/extreme.js';
import { xBotAction } from '../src/xbot.js';
import { makeRng } from '../src/rng.js';
import { xKnowledge } from '../src/ai/xknow.js';
import { xSample, xSimulate, xPenalty } from '../src/ai/xsim.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'S' + i, bot: true }));

function* states(games) {
  for (let g = 0; g < games; g++) {
    const n = 3 + (g % 3);
    let s = createGame({ seed: 3300 + g, players: P(n), options: { game: 'extreme' } });
    while (s.phase !== 'over' && s.round <= 2) {
      if (s.phase === 'play') yield s;
      s = applyAction(s, xBotAction(s, legal(s).seat));
    }
  }
}

test('Extreme-Wissen: ungesehen = genau die fremden Hände, Fehlfarben stimmen', () => {
  let k = 0;
  for (const s of states(30)) {
    const me = legal(s).seat;
    const K = xKnowledge(s, me);
    assert.deepEqual(K.own, s.hands[me]);
    assert.deepEqual([...K.unseen].sort(), s.hands.filter((_, p) => p !== me).flat().sort());
    for (let p = 0; p < K.n; p++) {
      assert.equal(K.sizes[p], s.hands[p].length);
      for (const c of s.hands[p]) assert.ok(!K.voids[p].has(c[0]), `Platz ${p} gilt als blank in ${c[0]}, hat ${c}`);
    }
    k++;
  }
  assert.ok(k > 1000, 'geprüft: ' + k);
});

test('Extreme-Stichproben: richtige Größen, alle ungesehenen Karten genau einmal, Fehlfarben eingehalten', () => {
  let k = 0;
  for (const s of states(12)) {
    const me = legal(s).seat;
    const K = xKnowledge(s, me);
    const hands = xSample(K, makeRng(k + 3));
    assert.deepEqual(hands, xSample(K, makeRng(k + 3)));
    assert.deepEqual(hands[me], s.hands[me]);
    assert.deepEqual(hands.filter((_, p) => p !== me).flat().sort(), [...K.unseen].sort());
    hands.forEach((h, p) => {
      assert.equal(h.length, s.hands[p].length);
      for (const c of h) assert.ok(!K.voids[p].has(c[0]));
    });
    k++;
  }
  assert.ok(k > 300);
});

test('Extreme-Simulation: Spur mit echten Händen läuft in der Engine gleich (Karten, Stiche, Chips)', () => {
  let k = 0;
  for (const s of states(16)) {
    const n = s.players.length;
    const trace = [];
    const w = { n, hands: s.hands, chips: s.chips, won: s.won, black: s.supply.k, magician: s.magician, leader: s.trick.leader, plays: s.trick.plays, trace };
    const res = xSimulate(w);
    assert.deepEqual(xSimulate({ ...w, trace: undefined }), res, 'gleiche Eingabe, gleiches Ergebnis');
    let e = s;
    for (const t of trace) {
      if (e.phase === 'return') e = applyAction(e, { t: 'return', seat: legal(e).seat, chip: legal(e).options[0] });
      const L = legal(e);
      assert.equal(L.phase, 'play');
      assert.equal(L.seat, t.seat);
      assert.ok(L.plays.includes(t.card), 'erlaubt: ' + t.card);
      e = applyAction(e, { t: 'play', seat: t.seat, card: t.card });
    }
    if (e.phase === 'return') e = applyAction(e, { t: 'return', seat: legal(e).seat, chip: legal(e).options[0] });
    const h = e.history[e.history.length - 1];
    assert.equal(h.round, s.round);
    assert.deepEqual(res.chips, h.chips, 'Chips am Rundenende');
    assert.deepEqual(res.won, h.won);
    for (let p = 0; p < n; p++) assert.equal(xPenalty(res.chips, s.magician, h.base, p), roundPoints(h.chips, s.magician, h.base)[p]);
    k++;
  }
  assert.ok(k > 400, 'geprüft: ' + k);
});
