import test from 'node:test';
import assert from 'node:assert/strict';
import { EMOJIS, cleanSay, SayLimiter, SEND_GAP_MS } from '../src/say.js';

test('16 verschiedene Emojis zur Auswahl', () => {
  assert.equal(EMOJIS.length, 16);
  assert.equal(new Set(EMOJIS).size, 16);
  assert.equal(SEND_GAP_MS, 1200);
});

test('cleanSay: kürzt, fasst Leerraum zusammen, entfernt Steuer- und Richtungszeichen', () => {
  assert.equal(cleanSay('  Gut   gespielt!  '), 'Gut gespielt!');
  assert.equal(cleanSay('a\u0000b\u0007c\u202Ed\u2066e\u200Ff'), 'abcdef');
  assert.equal(cleanSay('Zeile 1\nZeile 2'), 'Zeile 1 Zeile 2');
  assert.equal(cleanSay('😂'), '😂');
  assert.equal(cleanSay('<b>hi</b>'), '<b>hi</b>', 'Text bleibt Text, eingesetzt wird er nie als HTML');
  const long = '😂'.repeat(100);
  assert.equal(Array.from(cleanSay(long)).length, 80);
  assert.equal(cleanSay('x'.repeat(200)).length, 80);
  assert.equal(cleanSay('   '), null);
  assert.equal(cleanSay(''), null);
  assert.equal(cleanSay(42), null);
  assert.equal(cleanSay(null), null);
});

test('SayLimiter: höchstens 6 Nachrichten je 10 s und Absender, Fenster rollt', () => {
  const L = new SayLimiter(6, 10000);
  for (let i = 0; i < 6; i++) assert.equal(L.allow('a', 1000 + i * 100), true);
  assert.equal(L.allow('a', 1700), false);
  assert.equal(L.allow('b', 1700), true, 'andere Absender sind unabhängig');
  assert.equal(L.allow('a', 11001), true, 'nach 10 s ist wieder Platz');
  assert.equal(L.allow('a', 11050), false);
});
