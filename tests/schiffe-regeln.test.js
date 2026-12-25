// Schiffe: Felder, Aufstellung, Schüsse, Rundenende und was jeder sehen darf.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice, RuleError } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { FLEETS, N, SUNK, WATER, cellsOf, chart, clamp, clashes, fieldName, inside, randomFleet, spots, turned } from '../src/schiffe/wanne.js';
import { rules, normalize, looksRight, OPTIONS } from '../src/schiffe/rules.js';

const rnd = makeDice(makeRng(3));
const lies = (x, y, hoch = false) => ({ x, y, hoch });
// Fünf Boote, jedes in einer eigenen Zeile: A1–E1, A3–D3, A5–C5, A7–C7, A9–B9
const ROWS = [0, 2, 4, 6, 8].map((y) => lies(0, y));
const start = (cfg = {}, bots = [false, false]) => { const s = rules.create({ players: bots.map((bot, i) => ({ id: `p${i}`, bot })), cfg: { flotte: 'fuenf', ...cfg }, rnd }); s.first = 0; return s; };
const act = (s, seat, a) => rules.act(s, seat, a, rnd);
const playing = (cfg) => { const s = start(cfg); act(s, 0, { t: 'flotte', boats: ROWS }); act(s, 1, { t: 'flotte', boats: ROWS }); return s; };
const no = (f, re) => assert.throws(f, (e) => e instanceof RuleError && re.test(e.message));

test('Felder: Namen, Ränder, Drehen um das angetippte Teil', () => {
  assert.equal(fieldName(0), 'A 1'); assert.equal(fieldName(99), 'J 10'); assert.equal(fieldName(45), 'F 5');
  assert.deepEqual(cellsOf(3, lies(7, 9)), [97, 98, 99]); assert.deepEqual(cellsOf(3, lies(9, 7, true)), [79, 89, 99]);
  assert.ok(!inside(3, lies(8, 0)) && !inside(3, lies(0, 8, true)) && inside(3, lies(7, 9)));
  assert.deepEqual(turned(5, lies(2, 4), 2), lies(4, 2, true)); // das mittlere Teil bleibt liegen
  assert.deepEqual(turned(5, turned(5, lies(2, 4), 2), 2), lies(2, 4));
  for (const n of [2, 3, 4, 5]) for (const { boat } of spots(n)) for (let g = 0; g < n; g++) assert.ok(inside(n, turned(n, boat, g)));
  assert.deepEqual(clamp(4, lies(9, -3)), lies(6, 0));
  assert.deepEqual([2, 3, 4, 5].map((n) => spots(n).length), [180, 160, 140, 120]);
});

test('Abstand: über Eck zählt auch, ohne Abstand stört nur Übereinander', () => {
  const f = [3, 2];
  assert.deepEqual(clashes(f, [lies(0, 0), lies(3, 1)], true), [0, 1]); // über Eck
  assert.deepEqual(clashes(f, [lies(0, 0), lies(3, 1)], false), []);
  assert.deepEqual(clashes(f, [lies(0, 0), lies(0, 1)], false), []);
  assert.deepEqual(clashes(f, [lies(0, 0), lies(2, 0)], false), [0, 1]);
  assert.deepEqual(clashes(f, [lies(0, 0), lies(4, 0)], true), []);
});

test('Zufällige Aufstellungen sind immer erlaubt und verschieden', () => {
  for (const fleet of Object.values(FLEETS)) for (const gap of [true, false]) {
    const seen = new Set();
    for (let i = 0; i < 60; i++) { const b = randomFleet(fleet, gap, rnd); assert.equal(b.length, fleet.length); assert.ok(b.every((x, k) => inside(fleet[k], x))); assert.deepEqual(clashes(fleet, b, gap), []); seen.add(JSON.stringify(b)); }
    assert.ok(seen.size > 55);
  }
});

test('Einstellungen: Unsinn fällt auf die Voreinstellung zurück', () => {
  const d = { flotte: 'zehn', abstand: 'ja', nochmal: 'ja', tipps: 'aus' };
  for (const x of [null, 5, 'x', [], { flotte: '<b>', abstand: 1, nochmal: {}, tipps: '__proto__' }]) assert.deepEqual(normalize(x), d);
  assert.deepEqual(normalize({ flotte: 'fuenf', nochmal: 'nein' }), { ...d, flotte: 'fuenf', nochmal: 'nein' });
  assert.equal(FLEETS.zehn.reduce((a, b) => a + b), 30);
});

test('Aufstellen: beide gleichzeitig, nur erlaubte Flotten, danach liegen sie fest', () => {
  const s = start();
  assert.deepEqual(rules.turn(s), [0, 1]);
  const bad = [undefined, null, 'x', [], ROWS.slice(1), [...ROWS, lies(5, 5)], ROWS.map((b) => ({ ...b, x: 0.5 })), ROWS.map((b) => ({ ...b, hoch: 1 })), [lies(6, 0), ...ROWS.slice(1)], [lies(-1, 0), ...ROWS.slice(1)], [null, ...ROWS.slice(1)]];
  for (const boats of bad) no(() => act(s, 0, { t: 'flotte', boats }), /passt/);
  no(() => act(s, 0, { t: 'flotte', boats: [lies(0, 1), ...ROWS.slice(1)] }), /ein Feld frei/);
  no(() => act(s, 0, { t: 'schuss', c: 4 }), /Erst stellen/);
  no(() => act(s, 0, { t: 'zurueck' }), /noch auf/);
  act(s, 0, { t: 'flotte', boats: ROWS.map((b) => ({ ...b, extra: 'x'.repeat(50) })) });
  assert.deepEqual(s.boats[0], ROWS); // nur, was hineingehört
  assert.deepEqual(rules.turn(s), [1]);
  no(() => act(s, 0, { t: 'flotte', boats: ROWS }), /schon fertig/);
  act(s, 0, { t: 'zurueck' }); assert.deepEqual(rules.turn(s), [0, 1]);
  act(s, 0, { t: 'flotte', boats: ROWS });
  act(s, 1, { t: 'flotte', boats: ROWS });
  assert.equal(s.phase, 'play'); assert.deepEqual(rules.turn(s), [0]);
  for (const a of [{ t: 'zurueck' }, { t: 'flotte', boats: ROWS.map((b) => ({ ...b, x: 3 })) }]) no(() => act(s, 0, a), /liegen schon fest/);
  assert.deepEqual(s.boats, [ROWS, ROWS]);
});

test('Ohne Abstand dürfen sich Boote berühren, aber nicht übereinander liegen', () => {
  const s = start({ abstand: 'nein' });
  no(() => act(s, 0, { t: 'flotte', boats: [0, 0, 1, 2, 3].map((y) => lies(0, y)) }), /übereinander/);
  act(s, 0, { t: 'flotte', boats: [0, 1, 2, 3, 4].map((y) => lies(0, y)) });
  assert.ok(s.ready[0]);
});

test('Schießen: Treffer heißt nochmal, daneben ist der andere dran, versenkt wird gemeldet', () => {
  const s = playing();
  act(s, 0, { t: 'schuss', c: 80 }); assert.deepEqual(s.last, { seat: 0, c: 80, r: 1 }); assert.equal(s.turn, 0);
  no(() => act(s, 0, { t: 'schuss', c: 80 }), /schon geschossen/);
  no(() => act(s, 1, { t: 'schuss', c: 1 }), /nicht dran/);
  for (const c of [-1, 100, 1.5, '4', null, undefined, NaN]) no(() => act(s, 0, { t: 'schuss', c }), /gibt es nicht/);
  act(s, 0, { t: 'schuss', c: 81 }); assert.deepEqual(s.last, { seat: 0, c: 81, r: 2 }); assert.deepEqual(s.shots[0], [[80, 1], [81, 2]]);
  act(s, 0, { t: 'schuss', c: 99 }); assert.equal(s.last.r, 0); assert.equal(s.turn, 1);
  act(s, 1, { t: 'schuss', c: 99 }); assert.equal(s.turn, 0); // gleiches Feld, andere Wanne
});

test('Abgeschaltet: Auch nach einem Treffer ist der andere dran', () => {
  const s = playing({ nochmal: 'nein' });
  act(s, 0, { t: 'schuss', c: 0 }); assert.equal(s.last.r, 1); assert.equal(s.turn, 1);
});

test('Sind alle Boote versenkt, ist die Runde vorbei; danach fängt der andere an', () => {
  const s = playing();
  const all = ROWS.flatMap((b, i) => cellsOf(FLEETS.fuenf[i], b));
  no(() => act(s, 0, { t: 'weiter' }), /läuft noch/);
  for (const c of all) act(s, 0, { t: 'schuss', c });
  assert.equal(s.phase, 'end'); assert.equal(s.winner, 0); assert.deepEqual(s.score, [1, 0]); assert.deepEqual(rules.turn(s), []);
  no(() => act(s, 1, { t: 'schuss', c: 5 }), /vorbei/);
  act(s, 1, { t: 'weiter' });
  assert.deepEqual([s.phase, s.round, s.first, s.boats, s.shots, s.score], ['place', 2, 1, [null, null], [[], []], [1, 0]]);
  act(s, 0, { t: 'flotte', boats: ROWS }); act(s, 1, { t: 'flotte', boats: ROWS });
  assert.equal(s.turn, 1);
});

test('Jeder sieht nur die eigene Flotte, Zuschauer gar keine, und nichts davon steckt woanders in der Sicht', () => {
  const s = start();
  const secret = [lies(5, 9), lies(9, 0, true), lies(0, 0), lies(0, 9), lies(4, 4)];
  act(s, 1, { t: 'flotte', boats: secret });
  for (const seat of [0, 2, 7, null]) { const v = rules.view(s, seat); assert.equal(v.boats[1], null); assert.deepEqual(v.ready, [false, true]); assert.ok(looksRight(v)); }
  assert.deepEqual(rules.view(s, 1).boats[1], secret);
  act(s, 0, { t: 'flotte', boats: ROWS });
  act(s, 0, { t: 'schuss', c: 44 }); // Treffer auf dem Zweier
  for (const seat of [0, 2, null]) { const v = rules.view(s, seat); assert.deepEqual(v.boats[1], [null, null, null, null, null]); assert.ok(!JSON.stringify({ ...v, boats: 0 }).includes('hoch')); }
  assert.deepEqual(rules.view(s, 0).last, { seat: 0, c: 44, r: 1 }); // verrät nicht, wie lang das Boot ist
  act(s, 0, { t: 'schuss', c: 45 });
  for (const seat of [0, 2, null]) assert.deepEqual(rules.view(s, seat).boats[1], [null, null, null, null, lies(4, 4)]);
  assert.deepEqual(rules.view(s, 2).boats[0], [null, null, null, null, null]);
  for (const [i, b] of secret.entries()) for (const c of cellsOf(FLEETS.fuenf[i], b)) if (![44, 45].includes(c)) act(s, 0, { t: 'schuss', c });
  for (const seat of [0, 1, 2, null]) assert.deepEqual(rules.view(s, seat).boats, [ROWS, secret]); // am Ende liegt alles offen
});

test('Zuschauer und erfundene Züge ändern nichts', () => {
  const s = playing(); const before = JSON.stringify(s);
  for (const seat of [2, 3, null, undefined, -1]) no(() => act(s, seat, { t: 'schuss', c: 1 }), /schaust zu/);
  for (const t of ['constructor', '__proto__', 'toString', '', 'x']) no(() => act(s, 0, { t }), /Ungültig/);
  assert.equal(JSON.stringify(s), before);
});

test('Kaputte Sichten vom Spielleiter werden verworfen', () => {
  const s = playing(); act(s, 0, { t: 'schuss', c: 0 });
  const v = JSON.parse(JSON.stringify(rules.view(s, 0)));
  assert.ok(looksRight(v));
  const wrong = [null, 5, {}, { ...v, phase: 'x' }, { ...v, turn: 2 }, { ...v, turn: null }, { ...v, winner: 0 }, { ...v, score: ['<b>', 0] }, { ...v, shots: [[[100, 0]], []] }, { ...v, shots: [[[1, 3]], []] }, { ...v, shots: [[[1, 0], [1, 0]], []] }, { ...v, shots: [[], 'x'] },
    { ...v, boats: [[{ x: 9, y: 9, hoch: true }, null, null, null, null], null] }, { ...v, boats: [['<img>', null, null, null, null], null] }, { ...v, last: { seat: 0, c: 'A', r: 0 } }, { ...v, cfg: { ...v.cfg, flotte: 'tausend' } }, { ...v, ready: [1, 0] }, { ...v, round: '1' }];
  for (const x of wrong) assert.ok(!looksRight(x), JSON.stringify(x));
});

test('Was der Schütze weiß: Rund um versenkte Boote und über Eck von Treffern liegt nichts', () => {
  const f = FLEETS.fuenf;
  const a = chart(f, [[44, 2], [45, 2]], [null, null, null, null, lies(4, 4)], true);
  assert.deepEqual(a.rest, [5, 4, 3, 3]); assert.equal(a.m[44], SUNK);
  assert.deepEqual([33, 34, 35, 36, 43, 46, 53, 54, 55, 56].filter((c) => a.m[c] !== WATER), []);
  const b = chart(f, [[0, 1]], null, true); assert.equal(b.m[11], WATER); assert.equal(b.m[1], 0);
  assert.equal(chart(f, [[0, 1]], null, false).m[11], 0);
});

test('Jede Einstellung hat eine Regel', () => { assert.deepEqual(Object.keys(OPTIONS), ['flotte', 'abstand', 'nochmal', 'tipps']); assert.equal(N, 100); });
