// Ansagen und Abrechnung: Fristen, Siegbedingungen, Posten und Punkte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, levelsFor, cardsFor, share } from '../src/doppelkopf/score.js';

// Kurzform: Augen von Re, Stufen, dazu bei Bedarf Stiche und Sonderpunkte.
const run = (re, a = -1, b = -1, o = {}) => judge({ augen: { re, ko: 240 - re }, tricks: o.tricks || { re: 6, ko: 6 }, ann: { re: a, ko: b }, ...o });
const win = (...x) => run(...x).win;
const keys = (r) => r.items.map((i) => `${i.p}:${i.k}:${i.n}`);

test('Sieger ohne Absage: 121 für Re, 120 für Kontra, nur bei alleinigem Kontra andersherum', () => {
  assert.deepEqual([win(121), win(120), win(119)], ['re', 'ko', 'ko']);
  assert.deepEqual([win(121, 0), win(120, 0)], ['re', 'ko']);
  assert.deepEqual([win(121, 0, 0), win(120, 0, 0)], ['re', 'ko']);
  assert.deepEqual([win(120, -1, 0), win(119, -1, 0)], ['re', 'ko']);
});

test('Sieger mit Absage: 151, 181, 211 oder alle Stiche, sonst gewinnt die andere Seite', () => {
  for (const [l, need] of [[1, 151], [2, 181], [3, 211]]) {
    assert.deepEqual([win(need, l), win(need - 1, l)], ['re', 'ko'], 'Re Stufe ' + l);
    assert.deepEqual([win(240 - need, -1, l), win(241 - need, -1, l)], ['ko', 're'], 'Kontra Stufe ' + l);
  }
  assert.equal(win(240, 4, -1, { tricks: { re: 12, ko: 0 } }), 're');
  assert.equal(win(240, 4, -1, { tricks: { re: 11, ko: 1 } }), 'ko', 'ein Stich ohne Augen genügt');
  assert.equal(win(0, -1, 4, { tricks: { re: 1, ko: 11 } }), 're');
  assert.equal(win(0, -1, 4, { tricks: { re: 0, ko: 12 } }), 'ko');
});

test('Sagen beide etwas ab, gewinnt höchstens eine Seite, scheitern beide, gewinnt keiner', () => {
  assert.deepEqual([win(130, 1, 1), win(151, 1, 1), win(89, 1, 1), win(150, 1, 1), win(90, 1, 1)], [null, 're', 'ko', null, null]);
  for (let a = -1; a <= 4; a++) for (let b = -1; b <= 4; b++) for (let re = 0; re <= 240; re++) for (const t of [0, 1, 11, 12]) {
    if ((t === 0 && re) || (t === 12 && re < 240)) continue;
    const r = run(re, a, b, { tricks: { re: t, ko: 12 - t } });
    if (a < 1 || b < 1) assert.ok(r.win, `${re} ${a} ${b}`);
    assert.equal(r.items.filter((i) => i.k === 'gewonnen').length, r.win ? 1 : 0);
  }
});

test('Spielwert: einfache Spiele', () => {
  assert.equal(run(121).value, 1);
  assert.equal(run(120).value, -2, 'Kontra: gewonnen und gegen die Alten');
  assert.equal(run(151).value, 2);
  assert.equal(run(181).value, 3);
  assert.equal(run(211).value, 4);
  assert.equal(run(240, -1, -1, { tricks: { re: 11, ko: 1 } }).value, 4);
  assert.equal(run(240, -1, -1, { tricks: { re: 12, ko: 0 } }).value, 5);
  assert.equal(run(89).value, -3);
});

test('Spielwert: Beispiele von pagat.com', () => {
  // Beide haben angesagt, Kontra gewinnt: Spiel, gegen die Alten, Re, Kontra = 6
  assert.equal(run(110, 0, 0).value, -6);
  // Re angesagt, Kontra bekommt 24 Augen: Spiel, Re, unter 90, unter 60, unter 30 = 6
  assert.equal(run(216, 0).value, 6);
  // Re und keine 90 mit 172 Augen: Spiel, Re, unter 90, abgesagt = 5. Nur Re = 4.
  assert.equal(run(172, 1).value, 5);
  assert.equal(run(172, 0).value, 4);
});

test('Spielwert: verfehlte Absage zählt für die anderen', () => {
  // Re sagt keine 60 ab und holt 172: Kontra gewinnt, dazu Alte, Re, zwei Absagen und „unter 90“.
  const r = run(172, 2);
  assert.equal(r.win, 'ko');
  assert.deepEqual(keys(r).sort(), ['ko:ab-re-1:1', 'ko:ab-re-2:1', 'ko:alte:1', 'ko:an-re:2', 'ko:gewonnen:1', 'ko:unter90:1']);
  assert.equal(r.value, -7);
  // Kontra bricht „keine 90“ mit 120 Augen: ein Punkt mehr.
  assert.ok(keys(run(120, 1)).includes('ko:gegen-1:1'));
  assert.ok(!keys(run(121, 1)).includes('ko:gegen-1:1'));
  // Gegen „keine 60“: 90 Augen, gegen „keine 30“: 60, gegen „schwarz“: 30, jeweils alle niedrigeren Stufen dazu.
  assert.deepEqual(keys(run(120, 4)).filter((k) => k.includes('gegen')), ['ko:gegen-1:1', 'ko:gegen-2:1', 'ko:gegen-3:1', 'ko:gegen-4:1']);
  assert.deepEqual(keys(run(180, 4)).filter((k) => k.includes('gegen')), ['ko:gegen-3:1', 'ko:gegen-4:1']);
});

test('Gewinnt keiner, zählen nur unter 90, gebrochene Absagen und Sonderpunkte', () => {
  assert.deepEqual(keys(run(130, 1, 1)), ['re:gegen-1:1']);
  assert.deepEqual(keys(run(110, 1, 1, { special: [{ p: 're', k: 'fuchs' }] })), ['ko:gegen-1:1', 're:fuchs:1']);
  assert.equal(run(110, 1, 1, { special: [{ p: 're', k: 'fuchs' }] }).value, 0);
  const r = run(160, 2, 1); // Re verfehlt 181, Kontra 151; Kontra blieb unter 90
  assert.deepEqual([r.win, keys(r)], [null, ['re:unter90:1', 're:gegen-1:1']]);
});

test('Sonderpunkte werden gegeneinander verrechnet, im Solo gibt es keine', () => {
  const special = [{ p: 'ko', k: 'fuchs' }, { p: 'ko', k: 'doko' }, { p: 're', k: 'karlchen' }];
  assert.equal(run(130, -1, -1, { special }).value, 0);
  assert.equal(run(130, -1, -1, { special, solo: true }).value, 1);
  assert.equal(run(100, -1, -1, { solo: true }).value, -1, 'keine Alten im Solo');
  assert.equal(run(100, -1, -1, { old: false }).value, -1, 'keine Alten bei Armut');
});

test('Punkte je Platz ergeben immer null, der Alleinspieler zählt dreifach', () => {
  for (const v of [-7, -1, 0, 4]) {
    assert.equal(share(v, true, false) * 2 + share(v, false, false) * 2, 0);
    assert.equal(share(v, true, true) + share(v, false, true) * 3, 0);
  }
  assert.equal(share(4, true, true), 12);
});

test('Fristen: Re mit 11 Karten, dann je Stufe eine weniger; Hochzeit und Spiel ohne Neunen verschieben sie', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((l) => cardsFor(l, 12)), [11, 10, 9, 8, 7]);
  assert.deepEqual([0, 1, 2, 3, 4].map((l) => cardsFor(l, 10)), [9, 8, 7, 6, 5]);
  assert.deepEqual([0, 4].map((l) => cardsFor(l, 12, 2)), [9, 5]);
  const at = (cards, own, opp = -1, o = {}) => levelsFor({ cards, size: 12, own, opp, ...o });
  assert.deepEqual(at(12, -1), [0, 1, 2, 3, 4]);
  assert.deepEqual(at(11, -1), [0, 1, 2, 3, 4]);
  assert.deepEqual(at(10, -1), []);
  assert.deepEqual(at(10, 0), [1, 2, 3, 4]);
  assert.deepEqual(at(9, 0), [], 'keine 90 verpasst, dann geht auch keine 60 mehr');
  assert.deepEqual(at(9, 1), [2, 3, 4]);
  assert.deepEqual(at(7, 3), [4]);
  assert.deepEqual(at(12, 4), []);
  assert.deepEqual(at(10, -1, -1, { shift: 1 }), [0, 1, 2, 3, 4]);
});

test('Erwidern geht mit einer Karte weniger, danach darf diese Seite nichts mehr absagen', () => {
  const at = (cards, opp, own = -1, late = false) => levelsFor({ cards, size: 12, own, opp, late });
  assert.deepEqual([at(10, 0), at(9, 0)], [[0], []]);
  assert.deepEqual([at(9, 1), at(8, 1)], [[0], []]);
  assert.deepEqual([at(8, 2), at(6, 4), at(5, 4)], [[0], [0], []]);
  assert.deepEqual(at(10, 0, 0, true), []);
});
