import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, applyMut, waiting, legalFor } from '../src/durak/engine.js';
import { botAction, botThink, policy, hiddenIds, guess, solve, options, makeRand, levelKind, LEVELS } from '../src/durak/bots.js';
import { rankOf, suitOf } from '../src/durak/cards.js';
import { c, cs, game, setup, checkCards, randomAction } from './durak-helpers.js';

const CFG = [{}, { shift: true }, { others: false }, { deck: 24, swap: true }, { deck: 52, shift: true, swap: true }];

test('Alle Stufen machen nur erlaubte Züge und bringen jede Partie zu Ende', () => {
  for (const lvl of LEVELS) for (let k = 0; k < (lvl === 'schwer' ? 10 : 80); k++) {
    const r = makeRand(k + 1);
    let s = game(2 + (k % 5), CFG[k % CFG.length], k + 1);
    for (let i = 0; s.phase !== 'end'; i++) {
      assert.ok(i < 3000, 'endet nicht');
      const w = waiting(s);
      const seat = w[Math.floor(r() * w.length)];
      s = applyAction(s, botAction(s, seat, lvl, { rounds: 3, rand: r }));
    }
    checkCards(s);
  }
});

// Eine Lage mitten im Spiel, in der viel verborgen ist.
function middle(k, cfg = {}) {
  const r0 = makeRand(k); const r = (n) => Math.floor(r0() * n);
  let s = game(2 + (k % 4), cfg, k + 3);
  for (let i = 0; i < 12 + (k % 20) && s.phase !== 'end'; i++) { const t = applyAction(s, randomAction(s, r)); if (t.phase === 'end') break; s = t; }
  return s;
}
// Verteilt alles neu, was der Platz nicht sehen kann.
function reshuffle(s, seat, r) { const t = guess(s, seat, hiddenIds(s, seat), r); t.quiet = undefined; t.ev = s.ev; return t; }

test('Kein Computer nutzt Karten, die er nicht kennen kann', () => {
  for (let k = 1; k <= 60; k++) {
    const s = middle(k, CFG[k % CFG.length]);
    const seat = waiting(s)[0];
    const t = reshuffle(s, seat, makeRand(k * 31));
    checkCards(t);
    for (const lvl of LEVELS) {
      const x = botAction(s, seat, lvl, { rounds: 6, rand: makeRand(k) });
      const y = botAction(t, seat, lvl, { rounds: 6, rand: makeRand(k) });
      assert.deepEqual(x, y, `${lvl} schaut in fremde Karten`);
    }
  }
});

test('Verborgen ist genau, was niemand am Platz gesehen hat', () => {
  let s = setup(['d7 cK', 's8 sA', 's7 sB'], { deck: 'c6 c8 h6' });
  s.gone = s.gone.slice();
  assert.deepEqual(hiddenIds(s, 0).sort((a, b) => a - b), cs('s8 sA s7 sB c6 c8').sort((a, b) => a - b));
  s = applyAction(applyAction(s, { t: 'lay', seat: 0, cards: cs('d7') }), { t: 'take', seat: 1 });
  s = applyAction(applyAction(s, { t: 'done', seat: 0 }), { t: 'done', seat: 2 });
  assert.ok(!hiddenIds(s, 2).includes(c('d7')), 'aufgenommene Karten hat jeder gesehen');
});

test('Mittel: klein und im Paar angreifen, billig schlagen, bei zu starkem Angriff aufnehmen', () => {
  let s = setup(['d7 c7 cK h6', 'd8 dA h9'], { deck: 'c6 c8 c9 c10 cB h7' });
  assert.deepEqual(policy(s, 0, 'mittel').cards.slice().sort(), cs('d7 c7').sort());
  s = applyAction(s, { t: 'lay', seat: 0, cards: cs('d7') });
  assert.deepEqual(policy(s, 1, 'mittel'), { t: 'beat', seat: 1, card: c('d8'), on: c('d7') });
  s = applyAction(setup(['hA', 'd8 dA h9'], { deck: 'c6 h7' }), { t: 'lay', seat: 0, cards: cs('hA') });
  assert.equal(policy(s, 1, 'mittel').t, 'take');
});

test('Schwer rechnet das Ende zu zweit genau aus', () => {
  let won = 0; let known = 0;
  for (let k = 1; k <= 150; k++) {
    let s = game(2, { deck: 24 }, k);
    const r = makeRand(k);
    while (s.phase !== 'end' && (s.deck.length || s.hands[0].length + s.hands[1].length > 8 || s.table.length)) s = applyAction(s, botAction(s, waiting(s)[0], 'mittel', { rand: r }));
    if (s.phase === 'end') continue;
    const seat = s.att;
    const a = solve(s, seat);
    if (!a) continue;
    known++;
    // Verspricht die Rechnung einen Sieg, hält sie ihn gegen jede Antwort des anderen.
    const play = (st, foeMove) => { let t = st; for (let i = 0; i < 200 && t.phase !== 'end'; i++) { const w = waiting(t)[0]; t = applyAction(t, w === seat ? botAction(t, w, 'schwer', { rounds: 5, rand: r }) : foeMove(t, w)); } return t.result ? t.result.durak : -1; };
    const best = play(s, (t, w) => botAction(t, w, 'schwer', { rounds: 5, rand: r }));
    if (best === 1 - seat) { won++; for (let j = 0; j < 4; j++) assert.equal(play(s, (t, w) => { const o = options(t, w); return o[Math.floor(r() * o.length)]; }), 1 - seat); }
  }
  assert.ok(known > 20 && won > 8, `${known} gelöst, ${won} gewonnen`);
});

function losses(a, b, n, games, rounds) {
  let lost = 0;
  for (let g = 0; g < games; g++) {
    const r = makeRand(g + 5); const me = g % n;
    const s = game(n, {}, g + 11);
    while (s.phase !== 'end') { const w = waiting(s)[0]; applyMut(s, botAction(s, w, w === me ? a : b, { rounds, rand: r })); }
    if (s.result.durak === me) lost++;
  }
  return lost / games;
}
test('Die Stufen sind spürbar verschieden stark', () => {
  assert.ok(losses('mittel', 'leicht', 2, 300, 1) < 0.3);
  assert.ok(losses('mittel', 'leicht', 4, 300, 1) < 0.12);
  assert.ok(losses('schwer', 'mittel', 2, 40, 20) < 0.36);
});

test('Trumpf wird getauscht, wenn es erlaubt ist', async () => {
  const s = setup(['h6 cK', 'c7 dA'], { deck: 'c9 hA', cfg: { swap: true } });
  assert.equal(botAction(s, 0, 'mittel').t, 'swap');
  assert.equal((await botThink(s, 0, 'schwer', { budgetMs: 20 })).t, 'swap');
  assert.equal(levelKind('quatsch'), 'mittel');
});

test('Nachdenken in Stücken: erlaubter Zug, Abbruch jederzeit', async () => {
  const s = middle(7);
  const seat = waiting(s)[0];
  const a = await botThink(s, seat, 'schwer', { budgetMs: 60 });
  assert.doesNotThrow(() => applyAction(s, a));
  assert.ok(await botThink(s, seat, 'schwer', { budgetMs: 5000, stop: () => true }));
  assert.ok(legalFor(s, seat).act);
  assert.ok(rankOf(s.up) && suitOf(s.up));
});
