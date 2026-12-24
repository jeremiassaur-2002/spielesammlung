// Tic Tac Toe: Regeln der klassischen und der großen Fassung, Sicht je Platz, Abwehr kaputter Züge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rules, normalize, looksRight, legalCells, TIPS_PER_ROUND, PENS } from '../src/tictactoe/rules.js';
import { RuleError, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const rnd = () => makeDice(makeRng(1));
const people = (n = 2, bots = []) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: bots.includes(i), lvl: 'mittel' }));
const start = (cfg = {}, n = 2, bots = []) => ({ ...rules.create({ players: people(n, bots), cfg, rnd: rnd() }), first: 0, turn: 0 });
const play = (s, ...cells) => { for (const i of cells) rules.act(s, s.turn, { t: 'setz', i }, rnd()); return s; };
const no = (s, seat, a, re) => { const before = JSON.stringify(s); assert.throws(() => rules.act(s, seat, a, rnd()), (e) => e instanceof RuleError && re.test(e.message), JSON.stringify(a)); assert.equal(JSON.stringify(s), before); };

test('Klassisch: abwechselnd setzen, drei in einer Reihe gewinnen und zählen', () => {
  const s = play(start(), 0, 3, 1, 4);
  assert.equal(s.turn, 0);
  play(s, 2);
  assert.equal(s.phase, 'end');
  assert.equal(s.winner, 0);
  assert.deepEqual(s.line, [0, 1, 2]);
  assert.deepEqual(s.score, [1, 0]);
  assert.deepEqual(rules.turn(s), []);
});

test('Klassisch: alle acht Reihen werden erkannt', () => {
  for (const line of [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]) {
    const s = start();
    s.cells[line[0]] = 0; s.cells[line[1]] = 0;
    play(s, line[2]);
    assert.equal(s.winner, 0, line.join());
    assert.deepEqual(s.line, line);
  }
});

test('Klassisch: voll ohne Reihe ist unentschieden', () => {
  const s = play(start(), 0, 1, 2, 4, 3, 5, 7, 6, 8);
  assert.equal(s.phase, 'end');
  assert.equal(s.winner, null);
  assert.deepEqual(s.score, [0, 0]);
  assert.equal(s.draws, 1);
});

test('Unerlaubte und kaputte Züge ändern nichts', () => {
  const s = play(start({}, 3), 4);
  no(s, 0, { t: 'setz', i: 0 }, /nicht dran/);
  no(s, 2, { t: 'setz', i: 0 }, /schaust zu/);
  no(s, 1, { t: 'setz', i: 4 }, /schon besetzt/);
  for (const i of [-1, 9, 1.5, '1', null, undefined, NaN, {}, [0], 'length', '__proto__']) no(s, 1, { t: 'setz', i }, /gibt es nicht/);
  no(s, 1, { t: 'weiter' }, /läuft noch/);
  no(s, 1, { t: 'quatsch' }, /Ungültig/);
  no(s, 1, { t: 'constructor' }, /Ungültig/);
  no(s, -1, { t: 'setz', i: 0 }, /schaust zu/);
  play(s, 0, 3, 1, 5);
  assert.equal(s.phase, 'end');
  no(s, 1, { t: 'setz', i: 2 }, /vorbei/);
});

test('Nächste Runde: leeres Feld, der andere fängt an, Punkte und Farben bleiben', () => {
  const s = play(start({ tipps: 'drei' }, 3), 0, 3, 1, 4, 2);
  rules.act(s, 0, { t: 'stift', c: 5 }, rnd());
  s.tips = [0, 1];
  no(s, 2, { t: 'weiter' }, /schaust zu/);
  rules.act(s, 1, { t: 'weiter' }, rnd());
  assert.equal(s.round, 2);
  assert.equal(s.turn, 1);
  assert.equal(s.phase, 'play');
  assert.ok(s.cells.every((c) => c === null));
  assert.deepEqual([s.line, s.last, s.winner, s.score, s.pens, s.tips], [[], null, null, [1, 0], [5, 1], [TIPS_PER_ROUND, TIPS_PER_ROUND]]);
});

test('Wer anfängt, wird ausgelost', () => {
  const r = rnd();
  const firsts = Array.from({ length: 200 }, () => rules.create({ players: people(), cfg: {}, rnd: r }).turn);
  const n = firsts.filter(Boolean).length;
  assert.ok(n > 60 && n < 140, String(n));
});

test('Spielen nur Computer, geht die nächste Runde von selbst los', () => {
  const a = play(start({}, 3, [0, 1]), 0, 3, 1, 4, 2);
  assert.equal(rules.auto(a).a.t, 'weiter');
  rules.act(a, -1, rules.auto(a).a, rnd());
  assert.equal(a.round, 2);
  assert.equal(rules.auto(a), null);
  assert.equal(rules.auto(play(start({}, 3, [1]), 0, 3, 1, 4, 2)), null);
});

test('Groß: Das Kästchen bestimmt das Feld für den nächsten Zug', () => {
  const s = start({ fassung: 'gross' });
  assert.equal(s.cells.length, 81);
  assert.equal(legalCells(s).length, 81);
  play(s, 4 * 9 + 2);
  assert.equal(s.target, 2);
  assert.deepEqual(legalCells(s), [18, 19, 20, 21, 22, 23, 24, 25, 26]);
  no(s, 1, { t: 'setz', i: 0 }, /gelbe Feld/);
  play(s, 2 * 9 + 4);
  assert.equal(s.target, 4);
  assert.ok(!legalCells(s).includes(4 * 9 + 2));
});

test('Groß: Wer in ein fertiges Feld geschickt wird, darf frei wählen', () => {
  const s = start({ fassung: 'gross' });
  s.cells[0] = 0; s.cells[1] = 0;
  play(s, 2);
  assert.equal(s.fields[0], 0);
  play(s, 2 * 9 + 0);
  assert.equal(s.target, null);
  const free = legalCells(s);
  assert.ok(free.every((i) => i >= 9), 'im gewonnenen Feld geht nichts mehr');
  assert.equal(free.length, 71);
  no(s, 0, { t: 'setz', i: 5 }, /schon entschieden/);
});

test('Groß: Ein volles Feld ohne Reihe gehört keinem', () => {
  const s = start({ fassung: 'gross' });
  [0, 1, 0, 0, 1, 1, 1, 0].forEach((x, i) => { s.cells[i] = x; });
  play(s, 8);
  assert.equal(s.fields[0], 'voll');
  assert.equal(s.phase, 'play');
});

test('Groß: Drei Felder in einer Reihe gewinnen', () => {
  const s = start({ fassung: 'gross' });
  s.fields[0] = 0; s.fields[4] = 0;
  s.cells[72] = 0; s.cells[73] = 0;
  play(s, 74);
  assert.equal(s.winner, 0);
  assert.deepEqual(s.line, [0, 4, 8]);
  assert.deepEqual(s.score, [1, 0]);
});

test('Groß: Alle Felder fertig ohne Reihe, unentschieden oder mehr Felder', () => {
  for (const [voll, erstes, winner] of [['remis', 0, null], ['mehr', 0, 0], ['mehr', 'voll', null]]) {
    const s = start({ fassung: 'gross', voll });
    s.fields = [erstes, 1, 0, 0, 1, 1, 1, 0, null];
    s.cells[72] = 0; s.cells[73] = 0;
    play(s, 74);
    assert.equal(s.phase, 'end');
    assert.equal(s.winner, winner, voll + erstes);
    assert.deepEqual(s.line, []);
    assert.equal(s.draws, winner === null ? 1 : 0);
  }
  const s = start({ fassung: 'gross', voll: 'mehr' });
  s.fields = ['voll', 1, 0, 0, 1, 1, 1, 0, null];
  [0, 1, 0, 0, 1, 1, 1, 0].forEach((x, i) => { s.cells[72 + i] = x; });
  play(s, 80);
  assert.equal(s.winner, 1);
  assert.deepEqual(s.score, [0, 1]);
});

test('Tipps: aus, drei je Runde oder immer; nur wer dran ist, und je Zug einer', () => {
  no(start(), 0, { t: 'tipp' }, /ausgeschaltet/);
  const s = start({ tipps: 'drei' }, 3);
  no(s, 1, { t: 'tipp' }, /nicht dran/);
  no(s, 2, { t: 'tipp' }, /schaust zu/);
  rules.act(s, 0, { t: 'tipp' }, rnd());
  assert.deepEqual(s.tips, [2, 3]);
  assert.ok(legalCells(s).includes(s.hint.i));
  no(s, 0, { t: 'tipp' }, /schon/);
  play(s, s.hint.i);
  assert.equal(s.hint, null);
  s.tips = [3, 0];
  no(s, 1, { t: 'tipp' }, /keinen Tipp mehr/);
  const i = start({ tipps: 'immer' });
  assert.equal(i.tips, null);
  rules.act(i, 0, { t: 'tipp' }, rnd());
  assert.ok(i.hint);
});

test('Tipp zeigt Gewinnen vor Sperren vor gutem Feld', () => {
  const tip = (cells, cfg = {}) => { const s = start({ tipps: 'immer', ...cfg }); Object.entries(cells).forEach(([i, x]) => { s.cells[i] = x; }); rules.act(s, 0, { t: 'tipp' }, rnd()); return s.hint; };
  assert.deepEqual(tip({ 0: 0, 1: 0, 3: 1, 4: 1 }), { seat: 0, i: 2, why: 'sieg' });
  assert.deepEqual(tip({ 0: 0, 3: 1, 4: 1 }), { seat: 0, i: 5, why: 'sperren' });
  assert.equal(tip({}).why, 'gut');
});

test('Den Inhalt eines Tipps sieht nur, wer ihn genommen hat', () => {
  const s = start({ tipps: 'immer' }, 3);
  rules.act(s, 0, { t: 'tipp' }, rnd());
  assert.deepEqual(rules.view(s, 0).hint, s.hint);
  for (const seat of [1, 2, null]) assert.deepEqual(rules.view(s, seat).hint, { seat: 0 });
  assert.ok(!JSON.stringify(rules.view(s, 1)).includes(`"why"`));
});

test('Stifte: jeder seine Farbe, eine vergebene nimmt kein anderer, Zuschauer keine', () => {
  const s = start({}, 3);
  assert.deepEqual(s.pens, [0, 1]);
  rules.act(s, 1, { t: 'stift', c: 4 }, rnd());
  assert.deepEqual(s.pens, [0, 4]);
  no(s, 0, { t: 'stift', c: 4 }, /schon/);
  no(s, 2, { t: 'stift', c: 5 }, /schaust zu/);
  for (const c of [-1, PENS.length, '1', null, 1.5, undefined]) no(s, 0, { t: 'stift', c }, /gibt es nicht/);
  assert.ok(rules.free({ t: 'stift' }) && !rules.free({ t: 'setz' }) && !rules.free({ t: 'tipp' }));
});

test('Ein Computer gibt seine Farbe ab, wenn ein Mensch sie will', () => {
  const s = start({}, 2, [1]);
  rules.act(s, 0, { t: 'stift', c: 1 }, rnd());
  assert.deepEqual(s.pens, [1, 0]);
  assert.ok(looksRight(rules.view(s, 0)));
});

test('Ein Farbwechsel lässt den wartenden Zug des anderen gelten, ein neuer Zug nicht', () => {
  const s = start();
  const a = JSON.stringify(rules.situation(s));
  rules.act(s, 1, { t: 'stift', c: 4 }, rnd());
  assert.equal(JSON.stringify(rules.situation(s)), a);
  play(s, 0);
  assert.notEqual(JSON.stringify(rules.situation(s)), a);
});

test('Einstellungen: kaputte Werte fallen auf den Standard zurück', () => {
  const std = { fassung: 'klassisch', tipps: 'aus', voll: 'remis' };
  for (const x of [null, undefined, 7, 'x', [], {}, { fassung: 'riesig', tipps: 3, voll: null }, { fassung: { toString: null } }]) assert.deepEqual(normalize(x), std);
  assert.deepEqual(normalize({ fassung: 'gross', tipps: 'immer', voll: 'mehr', extra: 1 }), { fassung: 'gross', tipps: 'immer', voll: 'mehr' });
});

test('Eine Sicht aus dem Netz wird geprüft, bevor sie gezeichnet wird', () => {
  for (const cfg of [{}, { fassung: 'gross', tipps: 'drei' }]) {
    const s = start(cfg, 3);
    for (let k = 0; k < 90 && s.phase === 'play'; k++) { assert.ok(looksRight(JSON.parse(JSON.stringify(rules.view(s, k % 3))))); play(s, legalCells(s)[0]); }
    const good = rules.view(s, 0);
    assert.ok(looksRight(good));
    const bad = (x) => assert.equal(looksRight({ ...good, ...x }), false, JSON.stringify(x));
    bad({ cells: [] }); bad({ cells: good.cells.map(() => '<img>') }); bad({ cells: null }); bad({ turn: 2 }); bad({ winner: 'x' });
    bad({ pens: [0, 99] }); bad({ pens: [0, 0] }); bad({ score: ['<b>', 0] }); bad({ score: [1] }); bad({ line: [99] }); bad({ line: 'abc' });
    bad({ phase: '<b>' }); bad({ last: { seat: 5, i: 0 } }); bad({ hint: { seat: 0, i: 200, why: 'gut' } }); bad({ hint: { seat: 0, i: 1, why: '<b>' } });
    bad({ round: 'x' }); bad({ tips: ['x', 1] }); bad({ target: 12 }); bad({ cfg: null }); bad({ cfg: { fassung: 'x' } }); bad({ fields: [1] }); bad({ bots: ['<b>', 0] });
  }
  for (const x of [null, 1, 'x', []]) assert.equal(looksRight(x), false);
});
