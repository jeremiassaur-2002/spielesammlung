import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLook, LOOK_DEFAULT, CARD_CHOICES, TABLE_CHOICES, CARD_HINT } from '../src/ui/look.js';
import { SKIN_IDS, SKIN_NAMES } from '../src/ui/cardart.js';

test('Aussehen: Standard ist Holztisch mit Karten passend zur Ausgabe', () => {
  assert.deepEqual(LOOK_DEFAULT, { table: 'holz', cards: 'auto' });
  assert.deepEqual(normalizeLook(null), LOOK_DEFAULT);
  assert.deepEqual(normalizeLook('kaputt'), LOOK_DEFAULT);
});

test('Aussehen: gültige Wahl bleibt, Unbekanntes fällt einzeln auf den Standard', () => {
  assert.deepEqual(normalizeLook({ table: 'kerze', cards: 'figuren' }), { table: 'kerze', cards: 'figuren' });
  assert.deepEqual(normalizeLook({ table: 'disco', cards: 'silber' }), { table: 'holz', cards: 'silber' });
  assert.deepEqual(normalizeLook({ table: 'kerze', cards: 'neon' }), { table: 'kerze', cards: 'auto' });
});

test('Kartenwahl: erst „Passend zur Ausgabe“, dann alle sieben Designs, jedes mit Namen und Hinweis', () => {
  assert.equal(CARD_CHOICES[0], 'auto');
  assert.equal(CARD_CHOICES.length, 8);
  assert.deepEqual([...CARD_CHOICES.slice(1)].sort(), [...SKIN_IDS].sort());
  for (const id of CARD_CHOICES) {
    assert.ok(SKIN_NAMES[id], 'Name ' + id);
    assert.ok(CARD_HINT[id], 'Hinweis ' + id);
  }
});

test('Tischwahl: Holztisch und Kerzenlicht', () => {
  assert.deepEqual(TABLE_CHOICES.map((t) => t.id), ['holz', 'kerze']);
  assert.ok(TABLE_CHOICES.every((t) => t.name && t.hint));
});
