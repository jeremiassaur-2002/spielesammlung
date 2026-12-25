import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRules, cleanAction } from '../src/phasen/rules.js';
import { viewFor, looksRight } from '../src/phasen/view.js';
import { botMove, safeMove, bestHit } from '../src/phasen/bots.js';
import { play } from '../src/phasen/engine.js';
import { isJoker, isSkip } from '../src/phasen/cards.js';
import { dice, game, table, run, people } from './phasen-helpers.js';

const rnd = dice(5);
const LVL = ['schwer', 'mittel', 'leicht', 'schwer', 'mittel', 'leicht'];

test('Sicht: nichts über fremde Hände und den Stapel, für jeden Platz und jeden Moment', () => {
  for (const n of [2, 4, 6]) {
    const s = game(n, { swap: n === 4, order: n === 6 ? 'frei' : 'fest' }, n, LVL.slice(0, n));
    for (const p of s.players) p.bot = false; // Menschen bekommen kein Computergedächtnis
    let k = 0;
    run(s, dice(n), { lvls: LVL, each: () => {
      if (k++ % 7) return;
      for (const seat of [...s.players.keys(), null]) {
        const v = JSON.parse(JSON.stringify(viewFor(s, seat)));
        assert.ok(looksRight(v));
        assert.equal(v.mem, undefined);
        const open = new Set([...(seat === null ? [] : s.hands[seat]), ...s.pile, ...s.laid.flatMap((l) => (l ? l.melds.flatMap((m) => m.cards) : []))]);
        // Jede Kartennummer in der Sicht muss offen liegen, dem Platz gehören oder schon offen über den Tisch gegangen sein.
        const was = new Set(s.ev.flatMap((e) => [e.card, e.got, ...(e.cards || [])]).filter((x) => x !== undefined));
        const shown = [...v.hand, v.top, v.drawn, ...v.laid.flatMap((l) => (l ? l.melds.flatMap((m) => m.cards) : [])), ...v.ev.flatMap((e) => [e.card, e.got, ...(e.cards || [])])].filter((x) => x !== null && x !== undefined);
        for (const c of shown) assert.ok(open.has(c) || was.has(c));
        for (const e of v.ev) if (e.e === 'draw' && e.from === 'deck') assert.deepEqual(Object.keys(e).sort(), ['e', 'from', 'i', 'seat']);
        assert.deepEqual(Object.keys(v).sort(), ['cfg', 'deck', 'drawn', 'dealer', 'done', 'ev', 'final', 'goals', 'hand', 'history', 'laid', 'me', 'n', 'out', 'phase', 'pile', 'players', 'round', 'step', 'top', 'turn', 'winners'].filter((x) => x !== 'done').sort());
        assert.ok(v.players.every((p) => !('hand' in p)));
        if (seat !== s.turn) assert.equal(v.drawn, null);
      }
    } });
  }
});

test('Sicht: verfälschte Nachrichten zeichnet der Tisch nicht', () => {
  const s = game(3); play(s, s.turn, { t: 'draw', from: 'deck' }, rnd);
  const good = JSON.stringify(viewFor(s, 0));
  assert.ok(looksRight(JSON.parse(good)));
  const bad = [(v) => { v.top = '<b>'; }, (v) => { v.hand[0] = 500; }, (v) => { v.n = 40; }, (v) => { v.players[1].count = '<img>'; }, (v) => { v.laid[1] = { task: 3, melds: [{ k: 'run', from: 9, cards: [1, 2, 3, 4, 5, 6, 7] }] }; }, (v) => { v.laid[0] = { task: 0, melds: [] }; }, (v) => { v.ev[0].seat = 9; }, (v) => { v.players[0].name = 3; }, (v) => { v.goals = [12]; }, (v) => { v.cfg = null; }, (v) => { v.history = [{ round: 1, out: 0, got: ['x'], up: [] }]; }, (v) => { v.turn = -1; }, (v) => { v.cfg.length = '<b>'; }];
  for (const f of bad) { const v = JSON.parse(good); f(v); assert.ok(!looksRight(v), f.toString()); }
  for (const x of [null, 3, 'a', [], {}]) assert.ok(!looksRight(x));
});

test('Züge von außen: nur bekannte Felder, alles andere wird abgelehnt', () => {
  assert.equal(cleanAction(null), null); assert.equal(cleanAction({ t: 'next' }), null); assert.equal(cleanAction({ t: 'draw', from: 'hand' }), null);
  assert.deepEqual(cleanAction({ t: 'drop', card: 5, to: 2, hands: [1], turn: 3 }), { t: 'drop', card: 5, to: 2 });
  assert.deepEqual(cleanAction({ t: 'hit', card: '5', seat: -1, meld: 1.5, end: 'x' }), { t: 'hit' });
  assert.deepEqual(cleanAction({ t: 'lay', task: 1, cards: [1, 2, 'x'] }), { t: 'lay', task: 1 });
  const R = makeRules('p0');
  const s = game(3); const before = JSON.stringify(s);
  const me = s.turn; const other = (me + 1) % 3; const foreign = s.hands[other][0]; const own = s.hands[me].find((c) => !isSkip(c));
  const tries = [[-1, { t: 'draw', from: 'deck' }], [-1, { t: 'next' }], [other, { t: 'draw', from: 'deck' }], [me, { t: 'drop', card: own }], [me, { t: 'next' }], [0, { t: 'next' }], [me, { t: 'gewinnen' }], [me, {}], [me, { t: 'constructor' }], [me, { t: '__proto__' }]];
  for (const [seat, a] of tries) assert.throws(() => R.act(s, seat, a, rnd), (e) => e.constructor.name === 'RuleError', JSON.stringify(a));
  assert.equal(JSON.stringify(s), before);
  R.act(s, me, { t: 'draw', from: 'deck' }, rnd);
  const mid = JSON.stringify(s);
  const more = [{ t: 'drop', card: foreign }, { t: 'drop', card: s.deck[0] }, { t: 'drop', card: 999 }, { t: 'drop' }, { t: 'draw', from: 'pile' }, { t: 'draw', from: 'deck' }, { t: 'lay', task: 0, cards: [own, own, own, own, own, own] }, { t: 'lay', task: 9, cards: s.hands[me].slice(0, 8) }, { t: 'lay', task: 0, cards: s.hands[other].slice(0, 6) }, { t: 'hit', card: own, seat: 0, meld: 0 }, { t: 'hit', card: own, seat: 'melds', meld: 'cards' }, { t: 'swap', card: own, seat: other, meld: 0 }];
  for (const a of more) assert.throws(() => R.act(s, me, a, rnd), (e) => e.constructor.name === 'RuleError', JSON.stringify(a));
  assert.equal(JSON.stringify(s), mid, 'abgelehnte Züge ändern nichts');
});

test('Nächste Runde: nur der Spielleiter, nur nach dem Ende', () => {
  const R = makeRules('p1');
  const s = table(game(3), { hands: ['r1', 'b1', 'g1'] });
  assert.throws(() => R.act(s, 1, { t: 'next' }, rnd), /läuft noch/);
  R.act(s, 0, { t: 'drop', card: s.hands[0][0] }, rnd);
  assert.ok(R.over(s)); assert.deepEqual(R.turn(s), []);
  assert.throws(() => R.act(s, 0, { t: 'next' }, rnd), /Spielleiter/);
  R.act(s, 1, { t: 'next' }, rnd);
  assert.equal(s.round, 2); assert.ok(!R.over(s));
});

test('Zufällige Züge bringen nichts durcheinander', () => {
  const R = makeRules('p0');
  for (let g = 0; g < 6; g++) {
    const r = dice(900 + g); const s = game(2 + (g % 5), { swap: true, order: g % 2 ? 'frei' : 'fest' }, g);
    let ok = 0;
    for (let k = 0; k < 6000; k++) {
      const seat = r.chance(0.8) ? s.turn : r.int(s.n); const h = s.hands[seat];
      const a = r.pick([{ t: 'draw', from: r.pick(['deck', 'pile']) }, { t: 'drop', card: h.length ? r.pick(h) : 3, to: r.int(7) }, { t: 'drop', card: r.int(120) }, { t: 'lay', task: r.int(12), cards: r.shuffle(h.slice()).slice(0, r.int(11)) }, { t: 'hit', card: r.pick(h.length ? h : [1]), seat: r.int(7), meld: r.int(3), end: r.pick(['lo', 'hi', undefined]) }, { t: 'swap', card: r.pick(h.length ? h : [1]), seat: r.int(7), meld: r.int(3) }, { t: 'next' }]);
      try { R.act(s, seat, a, r); ok++; } catch (e) { assert.equal(e.constructor.name, 'RuleError', e.stack); }
      if (k % 50 === 0) { const all = [...s.hands.flat(), ...s.deck, ...s.pile, ...s.laid.flatMap((l) => (l ? l.melds.flatMap((m) => m.cards) : []))]; assert.equal(new Set(all).size, 108); assert.equal(all.length, 108); assert.ok(looksRight(viewFor(s, seat))); }
    }
    assert.ok(ok > 500);
  }
});

test('Computer: Vertretung und Notzug sind immer erlaubt', () => {
  for (let g = 0; g < 8; g++) {
    const r = dice(40 + g); const s = game(2 + (g % 5), { swap: g % 2 === 0, order: g % 3 ? 'fest' : 'frei', skip: g % 4 ? 'wahl' : 'naechster' }, g);
    let k = 0;
    // Für Menschen einspringen: ohne Gedächtnis. Dazwischen immer wieder der Notzug.
    while (s.phase === 'play' && k++ < 5000) { const v = JSON.parse(JSON.stringify(viewFor(s, s.turn))); assert.equal(v.mem, undefined); play(s, s.turn, k % 5 ? botMove(v, LVL[k % 3], r) : safeMove(v), r); }
    assert.equal(s.phase, 'end');
  }
});

test('Computer: findet die Folge, mit der alle Karten weggehen', () => {
  // Der Joker muss an die Reihe auf Platz 6, erst dann passt die 7.
  const s = table(game(3, {}, 1, 'schwer'), { hands: ['g7 J', 'b1', 'g1'], laid: { 0: [0, [{ k: 'set', num: 1, cards: 'r1 b1 g1' }, { k: 'set', num: 2, cards: 'r2 b2 g2' }]], 1: [1, [{ k: 'set', num: 9, cards: 'r9 b9 g9' }, { k: 'run', from: 2, cards: 'r2 r3 r4 r5' }]] } });
  const v = viewFor(s, 0);
  const a = bestHit(v);
  assert.ok(isJoker(a.card) && a.seat === 1 && a.meld === 1 && a.end === 'hi');
  play(s, 0, a, rnd); play(s, 0, botMove(viewFor(s, 0), 'schwer', rnd), rnd);
  assert.equal(s.phase, 'end');
});

test('Computer: rechnet schnell genug für ein Handy', () => {
  const s = game(6, { swap: true }, 3, people(6, 'schwer').map(() => 'schwer'));
  let worst = 0; let sum = 0; let n = 0;
  while (s.round < 12 && !s.final) {
    if (s.phase === 'end') { makeRules('p0').act(s, 0, { t: 'next' }, rnd); continue; }
    const v = viewFor(s, s.turn); const t = performance.now(); const a = botMove(v, 'schwer', rnd); const d = performance.now() - t;
    worst = Math.max(worst, d); sum += d; n++;
    play(s, s.turn, a, rnd);
  }
  assert.ok(sum / n < 15, `im Schnitt ${(sum / n).toFixed(1)} ms`); assert.ok(worst < 400, `längster Zug ${worst.toFixed(0)} ms`);
});

test('Computer: Schwer schlägt Mittel, Mittel schlägt Leicht', () => {
  for (const [a, b] of [['mittel', 'leicht'], ['schwer', 'mittel']]) {
    let won = 0; const N = 60;
    for (let g = 0; g < N; g++) { const lv = g % 2 ? [a, b] : [b, a]; const s = game(2, { length: 5 }, g, lv); run(s, dice(g)); won += s.winners.filter((w) => lv[w] === a).length / s.winners.length; }
    assert.ok(won > N * 0.55, `${a} gewinnt nur ${won} von ${N} gegen ${b}`);
  }
});
