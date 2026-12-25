// Ganze Partien mit Computern: Kein Chip verschwindet, jede Partie endet, und die Stufen sind verschieden stark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDeck } from '../src/deck.js';
import { rules, playGame, setup, dice, table } from './poker-helpers.js';
import { equity, startRank } from '../src/poker/bots.js';
import { inHand, options, toCall } from '../src/poker/rules.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);
test('Viele Partien: Chips bleiben erhalten, Töpfe stimmen, alles endet', () => {
  const lv = ['leicht', 'mittel', 'schwer']; let side = 0; let shared = 0;
  for (let g = 0; g < 42; g++) {
    const n = 2 + (g % 7); const cfg = { deck: g % 3 ? 52 : 36, step: [5, 10, 20][g % 3], buy: [0, 1, 3][g % 3], stack: [500, 1000, 2000][(g >> 1) % 3] };
    let hand = 0;
    const s = playGame(Array.from({ length: n }, (_, i) => lv[(i + g) % 3]), cfg, g + 1, { check(x) {
      const play = x.phase === 'spiel' || x.phase === 'karten';
      assert.equal(sum(x.chips) + (play ? sum(x.put) : 0), (n + sum(x.buys)) * x.cfg.stack, 'Chips');
      assert.ok(x.chips.every((c) => c >= 0 && c % 10 === 0) && x.bet.every((b, i) => b >= 0 && b <= x.put[i]));
      if (x.phase === 'spiel') { assert.ok(!x.folded[x.turn] && x.chips[x.turn] > 0); const o = options(x, x.turn); assert.ok(o.call || o.min !== null, 'wer dran ist, hat eine echte Wahl'); }
      if (x.phase === 'ende' && x.hand !== hand) {
        hand = x.hand; if (x.res.pots.length > 1) side++; if (x.res.pots.some((p) => p.win.length > 1)) shared++;
        assert.equal(sum(x.res.gain), 0); x.res.pots.forEach((p) => assert.equal(sum(p.each), p.amount));
        // Niemand verliert mehr, als er hatte, und niemand gewinnt mehr als seinen Einsatz mal Mitspieler
        x.res.gain.forEach((d, i) => { assert.ok(d >= -x.start[i]); if (d > 0) assert.ok(d <= x.start[i] * (n - 1)); });
      }
    } });
    assert.equal(s.chips.filter(Boolean).length, 1); assert.equal(s.rank[0].place, 1); assert.equal(s.chips[s.rank[0].seat], (n + sum(s.buys)) * s.cfg.stack);
  }
  assert.ok(side > 20 && shared > 5, `Nebentöpfe ${side}, geteilt ${shared}`);
});

test('Stark gegen schwach: jede Stufe gewinnt öfter als die darunter', () => {
  const duel = (a, b, N) => { let w = 0; for (let g = 0; g < N; g++) { const me = g % 2; const s = playGame(me ? [b, a] : [a, b], { step: 10 }, 1000 + g); if (s.rank[0].seat === me) w++; } return w / N; };
  assert.ok(duel('schwer', 'mittel', 160) > 0.5); assert.ok(duel('mittel', 'leicht', 160) > 0.55); assert.ok(duel('schwer', 'leicht', 120) > 0.6);
});

test('Der Computer spielt gleich, egal welche Karten die anderen haben', () => {
  for (const lvl of ['leicht', 'mittel', 'schwer']) for (let g = 1; g < 25; g++) {
    const s = table(4, {}, { seed: g }); const play = (x) => { const i = x.turn; return rules.bot(JSON.parse(JSON.stringify(rules.view(x, i))), lvl, dice(g)); };
    for (let k = 0; k < 14 && s.phase !== 'ende'; k++) {
      if (s.phase === 'karten') { rules.act(s, -1, { t: 'karten' }, dice(g)); continue; }
      const t = JSON.parse(JSON.stringify(s)); const pool = dice(g + 99).shuffle([...t.deck, ...t.cards.flatMap((c, i) => (i !== t.turn && c ? c : []))]);
      t.cards = t.cards.map((c, i) => (i === t.turn || !c ? c : [pool.pop(), pool.pop()])); t.deck = pool;
      const a = play(s); assert.deepEqual(play(t), a); rules.act(s, s.turn, a, dice(g));
    }
  }
});

test('Gewinnchancen stimmen mit bekannten Werten überein', () => {
  const any = (n) => Array.from({ length: n }, () => ({ cap: 100, bets: 0, calls: 0, wild: 1 })); const e = (c, b, n) => equity(c.split(' '), b ? b.split(' ') : [], any(n), dice(2), 12000, false);
  const near = (x, y) => assert.ok(Math.abs(x - y) < 0.015, `${x} statt ${y}`);
  near(e('hA rA', '', 1), 0.852); near(e('h7 r2', '', 1), 0.346); near(e('hA hK', '', 1), 0.670); near(e('hA rA', '', 4), 0.559);
  assert.equal(e('hA hK', 'hD hB h10', 3), 1);
  assert.deepEqual([startRank(['hA', 'rA']), startRank(['h2', 'r3']) > 90, startRank(['hA', 'hK']) < 3], [0, true, true]);
  assert.ok(startRank(['h7', 'r6'], true) > startRank(['hB', 'h10'], true));
  // Wer erhöht, hat meist etwas: Die eigene Chance sinkt
  assert.ok(equity(['hK', 'rB'], [], [{ cap: 10, bets: 0, calls: 0, wild: 1 }], dice(2), 6000, false) < e('hK rB', '', 1) - 0.08);
});

test('Computer: alles auf einmal gesetzt, mitten in der Hand, jeder Zug ist erlaubt', () => {
  const r = dice(8);
  for (let g = 0; g < 400; g++) {
    const n = 2 + r.int(7); const s = setup(Array.from({ length: n }, () => (1 + r.int(60)) * 10), { dealer: r.int(n), blinds: r.int(40), cfg: { step: 5, deck: g % 2 ? 36 : 52 } });
    for (let k = 0; k < 200 && s.phase !== 'ende'; k++) {
      if (s.phase === 'karten') rules.act(s, -1, { t: 'karten' }, r); else rules.act(s, s.turn, rules.bot(JSON.parse(JSON.stringify(rules.view(s, s.turn))), ['leicht', 'mittel', 'schwer'][r.int(3)], r), r);
    }
    assert.equal(s.phase, 'ende'); assert.equal(new Set([...s.board, ...s.cards.flat().filter(Boolean), ...s.deck]).size, makeDeck(s.cfg.deck).length);
    assert.ok(inHand(s).every((i) => toCall(s, i) >= 0));
  }
});
