import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, chips, problems, jokerZahl } from '../src/meme/config.js';
import { karten, spruch, STAPEL } from '../src/meme/sprueche.js';

const VORGABE = {
  sieger: 'richter', stapel: { dh: true, dd: false, eh: false, ed: false }, tippen: 'j2',
  bilder: { eigene: true, frei: true, imgflip: false }, ziel: 5, zeit: 0, tausch: true,
};

test('Vorgaben: Sieger wird Richter, deutsch harmlos, 2 Joker, Imgflip aus', () => {
  assert.deepEqual(normalize(null), VORGABE);
  assert.deepEqual(normalize({}), VORGABE);
});

test('Unsinn in den Einstellungen wird zur Vorgabe, Gültiges bleibt', () => {
  assert.deepEqual(normalize({ sieger: 7, stapel: 'x', tippen: [], bilder: null, ziel: 4, zeit: -1, tausch: 'ja' }), VORGABE);
  const c = { sieger: 'abstimmung', stapel: { dh: false, dd: true, eh: true, ed: true }, tippen: 'immer', bilder: { eigene: false, frei: true, imgflip: true }, ziel: 10, zeit: 90, tausch: false };
  assert.deepEqual(normalize(c), c);
  assert.deepEqual(normalize({ ...c, fremd: 1 }), c);
});

test('Jokerzahl je Einstellung', () => {
  assert.deepEqual(['aus', 'j2', 'j5', 'immer', 'nur'].map((tippen) => jokerZahl(normalize({ tippen }))), [0, 2, 5, Infinity, Infinity]);
});

test('Probleme: zu wenige, zu viele, kein Stapel, keine Bildquelle', () => {
  const c = normalize(null);
  assert.deepEqual(problems(c, 3), []);
  assert.deepEqual(problems(c, 15), []);
  assert.match(problems(c, 2)[0], /mindestens 3/);
  assert.match(problems(c, 16)[0], /höchstens 15/);
  const ohne = { dh: false, dd: false, eh: false, ed: false };
  assert.match(problems(normalize({ stapel: ohne }), 4)[0], /Stapel/);
  assert.deepEqual(problems(normalize({ stapel: ohne, tippen: 'nur' }), 4), []);
  assert.match(problems(normalize({ bilder: { eigene: false, frei: false, imgflip: false } }), 4)[0], /Bildquelle/);
});

test('Chips nennen Siegerwahl, Stapel und Ziel', () => {
  const t = chips(normalize(null)).join('|');
  assert.match(t, /Sieger wird Richter/);
  assert.match(t, /Deutsch harmlos/);
  assert.match(t, /5 Bilder/);
});

test('jeder Stapel: genug Sprüche, keine Doppelten, gute Länge', () => {
  const alle = new Set();
  for (const [k, liste] of Object.entries(STAPEL)) {
    assert.ok(liste.length >= 150, `${k} hat nur ${liste.length}`);
    for (const s of liste) {
      assert.ok(s.length >= 3 && s.length <= 110, `${k}: Länge ${s.length}: ${s}`);
      assert.equal(s, s.trim());
      const n = s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      assert.ok(!alle.has(n), `doppelt: ${s}`);
      alle.add(n);
    }
  }
});

test('karten(cfg) nimmt nur eingeschaltete Stapel, spruch(id) liefert den Text', () => {
  const c = normalize({ stapel: { dh: false, dd: false, eh: true, ed: true } });
  const ids = karten(c);
  assert.equal(ids.length, STAPEL.eh.length + STAPEL.ed.length);
  assert.ok(ids.every((id) => /^e[hd]\d+$/.test(id)));
  assert.equal(spruch('eh0'), STAPEL.eh[0]);
  assert.equal(spruch('dh99999'), null);
  assert.equal(spruch('__proto__'), null);
  assert.equal(spruch(null), null);
  assert.deepEqual(karten(normalize({ tippen: 'nur' })), []);
});
