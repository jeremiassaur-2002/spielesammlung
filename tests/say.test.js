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

test('Reaktions-Blatt: Emojis, Textfeld, Verlauf (neueste oben, sicher eingesetzt), Ausschalten', async () => {
  const { sayFormHTML, bubbleKind, bubbleMs } = await import('../src/ui/sayview.js');
  const nm = (x) => (x.mine ? 'Du' : ['Ada', 'Ben'][x.seat]);
  const h = sayFormHTML([{ seat: 1, txt: '<img src=x onerror=alert(1)>', mine: false }, { seat: 0, txt: '😂', mine: true }], nm);
  for (const e of EMOJIS) assert.ok(h.includes(`data-emo="${e}"`), e);
  assert.match(h, /<input[^>]+id="sayInput"[^>]+maxlength="80"/);
  assert.ok(h.includes('data-sayoff'));
  assert.ok(!h.includes('<img'), 'Text wird maskiert');
  assert.ok(h.indexOf('<b>Du</b> 😂') > h.indexOf('data-emo="🍀"'), 'Verlauf nach den Emojis');
  assert.ok(h.indexOf('<b>Du</b>') < h.indexOf('<b>Ben</b>'), 'neueste zuerst');
  assert.ok(!sayFormHTML([], nm).includes('Zuletzt'));
  assert.equal(bubbleKind('😂'), 'emo');
  assert.equal(bubbleKind('👍🏽👍'), 'emo');
  assert.equal(bubbleKind('❤️'), 'emo');
  assert.equal(bubbleKind('🎉 Super'), 'txt');
  assert.equal(bubbleKind('Gut gespielt!'), 'txt');
  assert.equal(bubbleKind('😂😂😂😂'), 'txt', 'mehr als drei Emojis wie Text');
  assert.equal(bubbleMs('emo', '😂'), 3000);
  assert.ok(bubbleMs('txt', 'Gut gespielt!') >= 4000 && bubbleMs('txt', 'x'.repeat(80)) <= 8000);
});
