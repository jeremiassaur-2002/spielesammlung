// Mühle: Brett, Züge, Mühlen, Ende der Runde und was der Spielleiter ablehnt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, SPOT, NEAR, MILLS, MILLS_OF, LONG, legal, takeable, targets, keyOf, fromKey, inMill } from '../src/muehle/brett.js';
import { rules, normalize, looksRight, OPTIONS } from '../src/muehle/rules.js';
import { makeDice, RuleError } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const players = [{ name: 'Jeremias' }, { name: 'Anna' }, { name: 'Ben' }];
const rnd = makeDice(makeRng(1));
const start = (cfg = {}) => ({ ...rules.create({ players, cfg, rnd }), first: 0, turn: 0 });
const act = (s, seat, a) => rules.act(s, seat, a, rnd);
// Stellung zum Ziehen: own und foe sind Punkte, die Körbe sind leer.
const pos = (own, foe, more = {}, cfg = {}) => { const s = start(cfg); own.forEach((c) => { s.cells[c] = 0; }); foe.forEach((c) => { s.cells[c] = 1; }); return Object.assign(s, { hand: [0, 0] }, more); };
const refuses = (s, seat, a, re) => { const before = JSON.stringify(s); assert.throws(() => act(s, seat, a), (e) => e instanceof RuleError && re.test(e.message)); assert.equal(JSON.stringify(s), before); };

test('Brett: 24 Punkte, 32 Linien, 16 Mühlen, jeder Punkt liegt in genau zweien', () => {
  assert.equal(new Set(SPOT.map(String)).size, N);
  assert.equal(NEAR.flat().length / 2, 32);
  NEAR.forEach((l, c) => l.forEach((d) => { assert.ok(NEAR[d].includes(c)); assert.equal(SPOT[c].filter((x, k) => x !== SPOT[d][k]).length, 1); }));
  assert.equal(MILLS.length, 16);
  assert.ok(MILLS_OF.every((l) => l.length === 2));
  // Jede Mühle ist eine gerade Linie aus Nachbarn.
  for (const [a, b, c] of MILLS) { assert.ok(NEAR[b].includes(a) && NEAR[b].includes(c)); assert.ok([0, 1].some((k) => SPOT[a][k] === SPOT[b][k] && SPOT[b][k] === SPOT[c][k])); }
});

test('Stellung als Zahl: hin und zurück', () => {
  const s = pos([0, 5, 23], [1, 9, 22]);
  for (const turn of [0, 1]) assert.deepEqual(fromKey(keyOf(s.cells, turn)), { cells: s.cells, turn });
  assert.ok(Number.isSafeInteger(keyOf(Array(N).fill(1), 1)));
});

test('Setzen: abwechselnd auf freie Punkte, erst danach wird gezogen', () => {
  const s = start();
  assert.equal(legal(s).length, 24);
  act(s, 0, { t: 'setz', to: 0 });
  assert.deepEqual([s.turn, s.hand, s.cells[0]], [1, [8, 9], 0]);
  refuses(s, 1, { t: 'setz', to: 0 }, /besetzt/);
  refuses(s, 0, { t: 'setz', to: 5 }, /nicht dran/);
  act(s, 1, { t: 'setz', to: 9 });
  refuses(s, 0, { t: 'zug', from: 0, to: 1 }, /erst alle/);
  refuses(s, 0, { t: 'nimm', at: 9 }, /keine Mühle/);
});

test('Mühle beim Setzen: wegnehmen, dann ist der andere dran', () => {
  const s = start();
  for (const to of [0, 8, 1, 9, 2]) act(s, s.turn, { t: 'setz', to });
  assert.deepEqual([s.turn, s.take], [0, 1]);
  assert.deepEqual(s.last.mills.map((k) => MILLS[k]), [[0, 1, 2]]);
  refuses(s, 0, { t: 'setz', to: 20 }, /erst ein Brötchen weg/);
  refuses(s, 1, { t: 'setz', to: 20 }, /nicht dran/);
  refuses(s, 0, { t: 'nimm', at: 0 }, /nichts zum Wegnehmen/);
  refuses(s, 0, { t: 'nimm', at: 20 }, /nichts zum Wegnehmen/);
  act(s, 0, { t: 'nimm', at: 8 });
  assert.deepEqual([s.turn, s.take, s.cells[8], s.last.took], [1, 0, null, [8]]);
});

test('Steine in Mühlen sind geschützt, außer es gibt nur solche', () => {
  const s = pos([0, 1, 10], [16, 17, 18, 21], { take: 1 });
  assert.ok(inMill(s.cells, 16) && !inMill(s.cells, 21));
  assert.deepEqual(takeable(s.cells, 1), [21]);
  refuses(s, 0, { t: 'nimm', at: 17 }, /geschützt/);
  s.cells[21] = null;
  assert.deepEqual(takeable(s.cells, 1), [16, 17, 18]);
});

test('Ziehen: nur zum nächsten freien Punkt, mit drei Steinen darf man springen', () => {
  const s = pos([0, 3, 5, 12], [1, 9, 20, 22]);
  assert.deepEqual(targets(s, 0, 0), [7]);
  refuses(s, 0, { t: 'zug', from: 0, to: 2 }, /nächsten Punkt/);
  refuses(s, 0, { t: 'zug', from: 1, to: 2 }, /nicht dein/);
  refuses(s, 0, { t: 'zug', from: 0, to: 1 }, /besetzt/);
  refuses(s, 0, { t: 'setz', to: 6 }, /Korb ist leer/);
  act(s, 0, { t: 'zug', from: 0, to: 7 });
  assert.deepEqual([s.cells[0], s.cells[7], s.turn, s.quiet], [null, 0, 1, 1]);
  const three = pos([0, 3, 5], [1, 9, 20, 22]);
  assert.equal(targets(three, 0, 0).length, 24 - 7);
  act(three, 0, { t: 'zug', from: 0, to: 18 });
  assert.equal(three.cells[18], 0);
  const off = pos([0, 3, 5], [1, 9, 20, 22], {}, { springen: 'nein' });
  refuses(off, 0, { t: 'zug', from: 0, to: 18 }, /nächsten Punkt/);
});

test('Zwei Mühlen auf einmal: eins oder zwei wegnehmen, je nach Einstellung', () => {
  for (const [doppel, n] of [['eins', 1], ['zwei', 2]]) {
    const s = pos([0, 1, 3, 4, 10], [8, 13, 15, 20, 22], {}, { doppel });
    s.cells[10] = 0; // 10 liegt neben 9 und 11, 2 schließt oben und rechts
    s.hand = [1, 0];
    act(s, 0, { t: 'setz', to: 2 });
    assert.equal(s.last.mills.length, 2);
    assert.equal(s.take, n);
    act(s, 0, { t: 'nimm', at: 8 });
    if (n === 2) { assert.equal(s.turn, 0); act(s, 0, { t: 'nimm', at: 13 }); }
    assert.deepEqual([s.turn, s.take, s.last.took.length], [1, 0, n]);
  }
});

test('Ende: unter drei Steine, eingesperrt oder aufgegeben', () => {
  const s = pos([0, 1, 3], [8, 13, 20]);
  act(s, 0, { t: 'zug', from: 3, to: 2 });
  act(s, 0, { t: 'nimm', at: 8 });
  assert.deepEqual([s.phase, s.winner, s.why, s.turn, s.score], ['end', 0, 'steine', null, [1, 0]]);
  refuses(s, 1, { t: 'zug', from: 13, to: 14 }, /vorbei/);
  // Zwei gegen eingesperrte vier: 1 hat 0, 1, 7, 2 und kommt nirgends hin.
  const shut = pos([9, 6, 4, 15], [0, 1, 7, 2]);
  act(shut, 0, { t: 'zug', from: 4, to: 3 });
  assert.deepEqual([shut.phase, shut.winner, shut.why], ['end', 0, 'fest']);
  const g = start();
  refuses(g, 1, { t: 'auf', round: 2 }, /schon vorbei/);
  act(g, 1, { t: 'auf', round: 1 }); // auch wenn der andere dran ist
  assert.deepEqual([g.winner, g.why], [0, 'auf']);
});

test('Unentschieden: dreimal dieselbe Stellung oder 50 Züge je Seite ohne Mühle', () => {
  const s = pos([0, 3, 5, 12], [9, 20, 22, 18]);
  const loop = [[0, 0, 7], [1, 20, 21], [0, 7, 0], [1, 21, 20]];
  let k = 0;
  while (s.phase === 'play' && k < 40) { const [seat, from, to] = loop[k++ % 4]; act(s, seat, { t: 'zug', from, to }); }
  assert.deepEqual([s.phase, s.winner, s.why, s.draws], ['end', null, 'dreimal', 1]);
  assert.equal(k, 9);
  const l = pos([0, 3, 5, 12], [9, 20, 22, 18], { quiet: LONG - 1 });
  act(l, 0, { t: 'zug', from: 0, to: 7 });
  assert.deepEqual([l.winner, l.why], [null, 'lang']);
});

test('Nächste Runde: der andere fängt an, Punkte bleiben', () => {
  const s = start();
  refuses(s, 0, { t: 'weiter' }, /läuft noch/);
  act(s, 0, { t: 'auf', round: 1 });
  act(s, -1, { t: 'weiter' });
  assert.deepEqual([s.round, s.turn, s.first, s.score, s.phase, s.why, s.hand], [2, 1, 1, [0, 1], 'play', null, [9, 9]]);
});

test('Tipps: aus, drei pro Runde oder immer; nur wer dran ist', () => {
  refuses(start(), 0, { t: 'tipp' }, /ausgeschaltet/);
  const s = start({ tipps: 'drei' });
  refuses(s, 1, { t: 'tipp' }, /nicht dran/);
  act(s, 0, { t: 'tipp' });
  refuses(s, 0, { t: 'tipp' }, /schon/);
  assert.deepEqual(s.tips, [2, 3]);
  assert.equal(rules.view(s, 0).hint.why, 'gut');
  for (const x of [1, 2, null]) assert.deepEqual(rules.view(s, x).hint, { seat: 0 });
  act(s, 0, { t: 'setz', to: s.hint.to });
  assert.equal(s.hint, null);
  s.tips[1] = 0;
  refuses(s, 1, { t: 'tipp' }, /keinen Tipp mehr/);
});

test('Fremder Inhalt: Unsinn wird abgelehnt und ändert nichts', () => {
  const s = start();
  for (const x of [-1, 24, 1.5, '3', null, undefined, {}, [1], NaN, 1e9]) {
    refuses(s, 0, { t: 'setz', to: x }, /./);
    const p = pos([0, 3, 5, 12], [9, 20, 22, 18]);
    refuses(p, 0, { t: 'zug', from: x, to: 7 }, /./); refuses(p, 0, { t: 'zug', from: 0, to: x }, /./);
    p.take = 1;
    refuses(p, 0, { t: 'nimm', at: x }, /./);
  }
  for (const t of ['', 'toString', '__proto__', 'constructor', 'gewonnen']) refuses(s, 0, { t }, /Ungültig/);
  for (const seat of [2, 7, -1]) { refuses(s, seat, { t: 'setz', to: 0 }, /schaust zu/); refuses(s, seat, { t: 'auf', round: 1 }, /schaust zu/); }
});

test('Einstellungen kommen mit jedem Inhalt klar', () => {
  const std = { springen: 'ja', doppel: 'eins', tipps: 'aus' };
  for (const x of [undefined, null, 5, 'x', [], { springen: 'vielleicht', tipps: {} }]) assert.deepEqual(normalize(x), std);
  for (const [k, l] of Object.entries(OPTIONS)) for (const v of l) assert.equal(normalize({ [k]: v })[k], v);
});

test('Ganze Runden mit Zufallszügen: jeder Stand ist gültig, die Runde endet, Steine gehen nie verloren', () => {
  const why = new Set();
  for (let g = 0; g < 150; g++) {
    const s = start({ springen: g % 2 ? 'ja' : 'nein', doppel: g % 3 ? 'eins' : 'zwei' });
    let took = 0;
    for (let k = 0; s.phase === 'play'; k++) {
      assert.ok(k < 3000);
      assert.ok(looksRight(JSON.parse(JSON.stringify(rules.view(s, k % 3)))), JSON.stringify(s));
      const all = legal(s);
      assert.ok(all.length);
      const a = rnd.pick(all);
      if (a.t === 'nimm') took++;
      act(s, s.turn, a);
      assert.equal(s.cells.filter((c) => c !== null).length + s.hand[0] + s.hand[1] + took, 18);
    }
    assert.ok(looksRight(rules.view(s, 0)));
    why.add(s.why);
  }
  assert.ok(why.has('steine') && why.size >= 2, [...why].join());
});

test('Mitspieler nehmen keinen kaputten Stand an', () => {
  const s = start();
  act(s, 0, { t: 'setz', to: 4 });
  const good = rules.view(s, 0);
  assert.ok(looksRight(good));
  for (const bad of [{ cells: [] }, { cells: Array(24).fill(2) }, { cells: Array(24).fill(0) }, { hand: [9, 10] }, { turn: 5 }, { turn: null }, { take: 3 }, { cfg: {} }, { last: { seat: 0, from: 99, to: 1, mills: [], took: [] } }, { last: { seat: 0, from: null, to: 1, mills: [99], took: [] } }, { seen: ['x'] }, { why: 'x' }, { phase: '<b>' }, { hint: { seat: 0, why: 'x' } }, { score: ['<b>', 0] }, { tips: 5 }]) assert.equal(looksRight({ ...good, ...bad }), false, JSON.stringify(bad));
  for (const x of [null, 5, 'x', [], {}]) assert.equal(looksRight(x), false);
});
