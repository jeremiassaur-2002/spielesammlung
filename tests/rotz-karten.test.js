import test from 'node:test';
import assert from 'node:assert/strict';
import { allCards, cardOf, deckFor, drawEvents, eventOf, EREIGNISSE, KINDS, TEXTE, TRAITS, TWISTS } from '../src/rotz/karten.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

test('Karten: vollständig, jede mit eigenem Text, der auf die Karte passt', () => {
  for (const h of ['h', 'd']) for (let a = 0; a < 4; a++) for (const t of TRAITS) {
    assert.equal(TEXTE[h][a][t].length, 8, h + a + t);
    const [twist, title, text] = EREIGNISSE[h][a][t];
    assert.ok(TWISTS[twist](t) && title.length <= 30 && text.length <= 90, title);
  }
  const titles = allCards().map((id) => cardOf(id).title);
  assert.equal(titles.length, 300);
  assert.equal(new Set(titles).size, titles.length);
  for (const t of titles) {
    assert.ok(t.length <= 46, t);
    assert.ok(t.split(/[\s-]/).every((w) => w.length <= 20), t);
  }
});

test('Karten: unbekannte Kennungen gibt es nicht', () => {
  for (const x of [null, undefined, 7, {}, '', 'h0k8', 'x0k1', 'h4k1', '__proto__', 'constructor', 'noe-h9', ['h0k1']]) assert.equal(cardOf(x), null);
  for (const x of [null, 5, '', 'h4k', 'x0k', 'h0x', 'h00', 'h0k1', '__proto__']) assert.equal(eventOf(x), null);
});

test('Stapel: nur der gewählte Humor, nur das richtige Alter, keine Karte doppelt', () => {
  const rnd = makeDice(makeRng(2));
  for (const humor of [['h'], ['d'], ['h', 'd']]) for (let a = 0; a < 4; a++) for (const def of [true, false]) {
    const d = deckFor(a, humor, rnd, def);
    assert.equal(new Set(d).size, d.length);
    const cards = d.map(cardOf);
    assert.ok(cards.every((c) => humor.includes(c.h) && (c.age === undefined || c.age === a)));
    assert.equal(cards.filter((c) => c.kind === 'streich').length, 20 * humor.length);
    assert.equal(cards.filter((c) => c.kind === 'brav').length, 12 * humor.length);
    for (const [k, x] of Object.entries(KINDS)) assert.equal(cards.filter((c) => c.kind === k).length, x.def && !def ? 0 : x.n[humor.length - 1], k);
  }
});

test('Ereignisse: jede Eigenschaft einmal, im gewählten Humor', () => {
  const rnd = makeDice(makeRng(3)); const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const e = drawEvents(['d'], rnd);
    assert.deepEqual(e.map((x) => x[2]).sort(), ['c', 'f', 'k', 't']);
    assert.ok(e.every((x, a) => x[0] === 'd' && x[1] === String(a) && eventOf(x)));
    e.forEach((x) => seen.add(x));
  }
  assert.equal(seen.size, 16);
});
