// Kugelschieber: Antippen, Wischen und Ziehen, dazu Sätze, Zeichnungen und Einstellungen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { NAMEN } from '../src/namen.js';
import { N, CELLS, STARTS, allShoves, axisOf, next } from '../src/kugel/scholle.js';
import { rules, normalize, WHY } from '../src/kugel/rules.js';
import { NONE, spot, cellAt, stroke, tap, ways, lead, middle } from '../src/kugel/wahl.js';
import { headline, preview, subline, notices, cellLabel, rulesHTML, esc } from '../src/kugel/text.js';
import { settings, formHTML } from '../src/kugel/settings.js';
import { animal, arrow, band, boardSVG, chunk, cracks, floeSVG, slots, startIcon, outline } from '../src/kugel/art.js';

const at = (q, r) => CELLS.findIndex((c) => c[0] === q && c[1] === r);
const board = (mine, theirs = []) => { const c = Array(N).fill(null); mine.forEach(([q, r]) => { c[at(q, r)] = 0; }); theirs.forEach(([q, r]) => { c[at(q, r)] = 1; }); return { cells: c, size: 4 }; };
const U = [0, 60, 120, 180, 240, 300].map((a) => ({ x: Math.cos((a * Math.PI) / 180), y: Math.sin((a * Math.PI) / 180) }));
const key = (m) => m.group.join() + ':' + m.dir;
const sight = (o = {}) => ({ ...rules.create({ players: [{ name: 'Anna' }, { name: 'Ben' }], cfg: {}, rnd: makeDice(makeRng(1)) }), me: 0, turn: 0, players: [{ name: 'Anna' }, { name: 'Ben' }], away: [null, null], ...o });

test('Jedes Feld wird an seiner Stelle getroffen, daneben ist Wasser', () => {
  for (let c = 0; c < N; c++) { const p = spot(c); assert.equal(cellAt(p.x, p.y), c); assert.equal(cellAt(p.x + 0.3, p.y - 0.3), c); }
  assert.equal(cellAt(5.2, 0), -1);
});

test('Jeder erlaubte Schub lässt sich antippen und ziehen', () => {
  for (const id of STARTS) for (const seat of [0, 1]) {
    const s = { ...rules.create({ players: [{}, {}], cfg: { start: id }, rnd: makeDice(makeRng(1)) }) };
    for (const m of allShoves(s.cells, 4, seat)) {
      let w = NONE;
      for (const c of m.group) w = tap(s, seat, w, c);
      assert.deepEqual(w.group, m.group);
      assert.ok(ways(s, seat, w.group).includes(m.dir));
      // Tipp auf den Pfeil: gleich neben der vordersten Kugel
      const p = spot(lead(m.group, m.dir)); const q = { x: p.x + U[m.dir].x * 0.68, y: p.y + U[m.dir].y * 0.68 };
      const c = cellAt(q.x, q.y);
      const t = tap(s, seat, w, c, q);
      assert.equal(key(t), key(m), 'antippen');
      assert.ok(tap(s, seat, t, c, q).go, 'zweiter Tipp schiebt');
      assert.equal(key(stroke(s, seat, m.group, m.group[0], U[m.dir].x, U[m.dir].y)), key(m), 'ziehen');
    }
  }
});

test('Wischen: über die Reihe wählt aus, darüber hinaus zeigt den Schub', () => {
  const s = board([[-1, 0], [0, 0], [1, 0]], [[2, 0]]);
  const from = at(-1, 0);
  assert.deepEqual(stroke(s, 0, [], from, 0.2, 0), { group: [from], dir: null, why: null });
  assert.equal(stroke(s, 0, [], from, 1, 0.1).group.length, 2);
  assert.equal(stroke(s, 0, [], from, 2.1, 0).group.length, 3);
  assert.equal(stroke(s, 0, [], from, 2.1, 0).dir, null);
  assert.equal(stroke(s, 0, [], from, 3, 0).dir, 0);
  const four = board([[-1, 0], [0, 0], [1, 0], [2, 0]]);
  assert.match(stroke(four, 0, [], from, 3, 0).why, /drei/);
  // Eine Zweiergruppe wächst zur dritten Kugel hin, statt zu schieben
  assert.equal(stroke(s, 0, [at(-1, 0), at(0, 0)], at(0, 0), 1, 0).group.length, 3);
});

test('Antippen: dazunehmen, wieder abwählen, Enden einer Dreierreihe, neue Wahl', () => {
  const s = board([[-1, 0], [0, 0], [1, 0], [0, 2]], [[3, 0]]);
  const a = tap(s, 0, NONE, at(-1, 0));
  assert.deepEqual(tap(s, 0, a, at(1, 0)).group, [at(-1, 0), at(0, 0), at(1, 0)]);
  const all = tap(s, 0, a, at(1, 0));
  assert.deepEqual(tap(s, 0, all, at(1, 0)).group, [at(-1, 0), at(0, 0)]);
  assert.deepEqual(tap(s, 0, all, at(0, 0)).group, [at(0, 0)]);
  assert.deepEqual(tap(s, 0, a, at(-1, 0)).group, []);
  assert.deepEqual(tap(s, 0, all, at(0, 2)).group, [at(0, 2)]);
  assert.match(tap(s, 0, NONE, at(3, 0)).why, /eigene/);
  assert.deepEqual(tap(s, 0, all, at(-3, 3)).group, []);
  assert.equal(tap(s, 0, NONE, at(-3, 3)).why, null);
});

test('Geht ein Schub nicht, steht da warum', () => {
  const s = board([[2, 0], [0, 0]], [[3, 0]]);
  const w = stroke(s, 0, [], at(2, 0), 1, 0);
  assert.equal(w.dir, null); assert.match(w.why, /zwei Kugeln/);
  assert.match(headline(sight({ cells: s.cells }), w).small, /zwei Kugeln/);
  for (const f of Object.values(WHY)) for (const need of [2, 3, 4]) assert.match(f({ need }), /^[A-ZÄÖÜ].*\.$/);
});

test('Sätze: Vorschau, letzter Zug, Rand, Ende, Zuschauer', () => {
  const s = sight({ cells: board([[1, 0], [2, 0]], [[4, 0], [3, 0]]).cells });
  const three = sight({ cells: board([[0, 0], [1, 0], [2, 0]], [[4, 0], [3, 0]]).cells });
  assert.deepEqual(preview(three, 0, { group: [at(0, 0), at(1, 0), at(2, 0)], dir: 0 }), { big: 'Drei Pinguine schieben zwei Walrosse.', small: 'Das hintere fällt ins Wasser.' });
  assert.equal(preview(s, 0, { group: [at(1, 0)], dir: 1 }).big, 'Ein Pinguin rutscht weiter.');
  assert.match(headline(s).small, /Wische/);
  assert.equal(headline(sight({ last: { seat: 1, group: [0], dir: 0, pushed: 1, fell: true } })).small, 'Ben hat einen Pinguin ins Wasser geschubst.');
  assert.equal(headline(sight({ turn: 1, last: { seat: 0, group: [0], dir: 0, pushed: 1, fell: true } })).small, 'Du hast ein Walross ins Wasser geschubst.');
  assert.equal(headline(sight({ last: { seat: 0, group: [0], dir: 0, pushed: 0, fell: false } })).small, 'Ben kann nicht ziehen und setzt aus.');
  assert.match(headline(sight({ last: { seat: 1, group: [0], dir: 0, pushed: 0, fell: false }, broke: [[0, 0]] })).small, /Eine Kugel ging baden/);
  assert.match(headline(sight({ last: { seat: 1, group: [0], dir: 0, pushed: 0, fell: false }, broke: [] })).small, /Zum Glück/);
  assert.deepEqual(headline(sight({ phase: 'end', turn: null, winner: 1, out: [2, 6] })), { big: 'Ben gewinnt', small: 'Sechs Pinguine sind baden gegangen.' });
  assert.equal(headline(sight({ phase: 'end', turn: null, winner: 0, out: [6, 0] })).big, 'Du gewinnst!');
  assert.equal(headline(sight({ phase: 'end', turn: null, winner: null })).big, 'Unentschieden');
  assert.deepEqual(headline(sight({ me: null, turn: 1 })), { big: 'Ben ist dran', small: 'Du schaust zu.' });
  assert.equal(subline(sight({ quiet: 10 })).hot, false);
  assert.deepEqual(subline(sight({ quiet: 35 })), { text: 'Rand bricht in 5 Zügen', hot: true });
  assert.equal(subline(sight({ quiet: 39 })).text, 'Rand bricht beim nächsten Zug');
  assert.equal(subline(sight({ quiet: 39, cfg: normalize({ rand: 'aus' }) })).hot, false);
  assert.match(notices(sight({ away: [null, 'offline'] }))[0].text, /Ben ist gerade nicht da/);
  assert.equal(notices(sight({ away: ['computer', null] }))[0].act, 'back');
  assert.equal(notices(sight(), true).length, 1);
  assert.equal(cellLabel(sight(), 0, false), 'Reihe 1, Platz 1, Walross');
  assert.equal(cellLabel(sight(), 60, true), 'Reihe 1, Platz 1, Pinguin');
  assert.ok(!rulesHTML(normalize({ rand: 'aus' })).includes('bricht') && rulesHTML(normalize({ ziel: 'vier' })).includes('vier'));
  assert.equal(esc('<b a="1">'), '&lt;b a=&quot;1&quot;&gt;');
  for (const h of [rulesHTML(normalize({})), formHTML(normalize({}))]) assert.ok(!h.includes(NAMEN.kugel));
});

test('Zeichnungen: gültige Zahlen in jeder Größe, beide Ansichten verschieden', () => {
  const parts = [boardSVG(), ...['bunt', 'sw'].flatMap((l) => [animal(0, l), animal(1, l), slots(3, 6, 0, l)]), ...[1, 2, 3, 4].flatMap((n) => [floeSVG(n), outline(n)]), ...[2, 3, 4].flatMap((n) => [cracks(n, 0), cracks(n, 1)]), ...[0, 1, 2, 3, 4, 5].flatMap((d) => [arrow(30, false, d, true), arrow(30, true, d, false)]), chunk(0, true, 3), band([0, 1, 2], false, 'x'), ...[...STARTS, 'los'].map(startIcon)];
  for (const p of parts) assert.ok(!/NaN|undefined|Infinity/.test(p), p.slice(0, 200));
  assert.notEqual(animal(0, 'bunt'), animal(0, 'sw'));
  // Schwarz-Weiß bleibt wirklich ohne Farbe
  for (const seat of [0, 1]) for (const c of animal(seat, 'sw').match(/#[0-9a-f]{3,6}/g)) assert.ok(['#111', '#fff'].includes(c), c);
  assert.ok(Math.abs(middle([0, 1]).x - (spot(0).x + spot(1).x) / 2) < 1e-9 && axisOf([0, 1]) === 0 && next(0, 3, 4) === -1);
});

test('Warteraum: Kurzform und Formular', () => {
  assert.deepEqual(settings.chips({}), ['Sechs im Wasser', 'Aufstellung Kolonie', 'Rand bricht ab']);
  assert.deepEqual(settings.chips({ ziel: 'vier', start: 'los', rand: 'aus' }), ['Vier im Wasser', 'Aufstellung ausgelost', 'Rand bleibt']);
  assert.deepEqual(settings.problems({}), []);
  const h = formHTML(normalize({ start: 'fluegel' }));
  assert.match(h, /data-k="start" data-v="fluegel" class="on" aria-pressed="true"/);
  assert.equal(h.match(/aria-pressed="true"/g).length, 3);
});
