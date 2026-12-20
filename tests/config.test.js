import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CFG, normalizeCfg, cfgProblems, cfgChips, numRoundsFor } from '../src/config.js';
import { deckFor } from '../src/cards.js';

test('normalizeCfg: Standard ist 30 Jahre, ±1 ab Runde 1, Wolke sofort, ohne Zugzeit', () => {
  assert.deepEqual(normalizeCfg(), DEFAULT_CFG);
  assert.deepEqual(DEFAULT_CFG, { game: 'wizard', edition: 'j30', bid: 'pm1', pm1From: 1, variant: 'normal', wolke: 'trick', timer: { sec: 0, mode: 'auto', pen: 10 } });
});

test('normalizeCfg: Wolke-Standard je Ausgabe, ohne Wolke immer Rundenende', () => {
  assert.equal(normalizeCfg({ edition: 'j20' }).wolke, 'end');
  assert.equal(normalizeCfg({ edition: 'j25' }).wolke, 'end');
  assert.equal(normalizeCfg({ edition: 'j30' }).wolke, 'trick');
  assert.equal(normalizeCfg({ edition: 'j20', wolke: 'trick' }).wolke, 'trick');
  assert.equal(normalizeCfg({ edition: 'klassik', wolke: 'trick' }).wolke, 'end');
});

test('normalizeCfg: Varianten nur mit Klassik', () => {
  assert.equal(normalizeCfg({ edition: 'j30', variant: 'maximus' }).variant, 'normal');
  assert.equal(normalizeCfg({ edition: 'klassik', variant: 'maximus' }).variant, 'maximus');
  assert.equal(normalizeCfg({ edition: 'klassik', variant: 'quatsch' }).variant, 'normal');
});

test('normalizeCfg: Ansage-Regeln, altes pm1:false, ab-Runde begrenzt', () => {
  assert.equal(normalizeCfg({ pm1: false }).bid, 'free');
  assert.equal(normalizeCfg({ bid: 'hidden' }).bid, 'hidden');
  assert.equal(normalizeCfg({ bid: 'xyz' }).bid, 'pm1');
  assert.equal(normalizeCfg({ pm1From: 0 }).pm1From, 1);
  assert.equal(normalizeCfg({ pm1From: 18 }, 4).pm1From, 15);
  assert.equal(normalizeCfg({ pm1From: 7.6 }).pm1From, 7);
});

test('normalizeCfg: Zugzeit nur in erlaubten Stufen, Abzug 5…50 in Fünfern', () => {
  assert.deepEqual(normalizeCfg({ timer: { sec: 30, mode: 'penalty', pen: 17 } }).timer, { sec: 30, mode: 'penalty', pen: 15 });
  assert.deepEqual(normalizeCfg({ timer: { sec: 31, mode: 'x', pen: 500 } }).timer, { sec: 0, mode: 'auto', pen: 50 });
  assert.deepEqual(normalizeCfg({ timer: { sec: 120, pen: 1 } }).timer, { sec: 120, mode: 'auto', pen: 5 });
});

test('numRoundsFor: 60/n, Maximus 5, Einfarbig 12', () => {
  assert.deepEqual([3, 4, 5, 6].map((n) => numRoundsFor(normalizeCfg(), n)), [20, 15, 12, 10]);
  assert.equal(numRoundsFor(normalizeCfg({ edition: 'klassik', variant: 'maximus' }), 4), 5);
  assert.equal(numRoundsFor(normalizeCfg({ edition: 'klassik', variant: 'einfarbig' }), 3), 12);
});

test('cfgProblems: Einfarbig nur mit 3 oder 4 Personen', () => {
  const ef = normalizeCfg({ edition: 'klassik', variant: 'einfarbig' });
  assert.deepEqual(cfgProblems(ef, 4), []);
  assert.equal(cfgProblems(ef, 5).length, 1);
  assert.match(cfgProblems(ef, 5)[0], /Einfarbig/);
  assert.equal(cfgProblems(normalizeCfg(), 2).length, 1);
});

test('cfgChips beschreibt die Einstellungen in Worten', () => {
  const chips = cfgChips(normalizeCfg({ edition: 'j20', bid: 'pm1', pm1From: 3, timer: { sec: 30, mode: 'penalty', pen: 20 } }));
  assert.ok(chips.includes('20 Jahre: 6 Sonderkarten'));
  assert.ok(chips.includes('±1-Regel ab Runde 3'));
  assert.ok(chips.includes('Wolke am Rundenende'));
  assert.ok(chips.some((c) => /30 s/.test(c) && /20/.test(c)));
  assert.ok(cfgChips(normalizeCfg({ edition: 'klassik', variant: 'einfarbig' })).includes('Einfarbig'));
});

test('deckFor: Kartenzahl und Sonderkarten je Ausgabe', () => {
  assert.equal(deckFor('klassik').length, 60);
  assert.equal(deckFor('j20').length, 66);
  assert.equal(deckFor('j25').length, 67);
  assert.equal(deckFor('j30').length, 69);
  assert.ok(!deckFor('j20').includes('GES') && deckFor('j25').includes('GES'));
  assert.ok(!deckFor('j25').includes('VAM') && deckFor('j30').includes('HEX'));
  assert.equal(new Set(deckFor('j30')).size, 69);
});
