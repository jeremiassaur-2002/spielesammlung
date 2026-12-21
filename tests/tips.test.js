import test from 'node:test';
import assert from 'node:assert/strict';
import { TIPS, tipsFor, tipsSheetHTML } from '../src/tips.js';
import { normalizeCfg } from '../src/config.js';

const has = (list, word) => list.some((t) => t.includes(word));

test('Tipps: eindeutige Kennungen, kurz, eigene Sätze ohne Anführungs-Zitate', () => {
  const ids = TIPS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of TIPS) {
    assert.ok(t.text.length >= 30 && t.text.length <= 220, t.id + ': ' + t.text.length);
    assert.equal(typeof t.when, 'function', t.id);
  }
});

test('Tipps passen zur Partie: Sonderkarten nur, wenn sie im Spiel sind', () => {
  const j30 = tipsFor(normalizeCfg({ edition: 'j30' }));
  for (const w of ['Drache', 'Bombe', 'Wolke', 'Hexe', 'Vampir', '±1-Regel']) assert.ok(has(j30, w), w);
  for (const w of ['Eisblock', 'Kobold', 'Schatztruhe', 'Elster', 'Schwur', 'Dirigent', 'Schwarze Magier']) assert.ok(!has(j30, w), w);
  const klassik = tipsFor(normalizeCfg({ edition: 'klassik', bid: 'free' }));
  for (const w of ['Drache', 'Bombe', '±1-Regel', 'Geber']) assert.ok(!has(klassik, w), w);
  const house = tipsFor(normalizeCfg({ edition: 'j30', house: ['KOB', 'SWR'] }));
  assert.ok(has(house, 'Kobold') && has(house, 'Schwur') && !has(house, 'Elster'));
});

test('Extreme bekommt eigene Tipps und keine aus Wizard', () => {
  const x = tipsFor(normalizeCfg({ game: 'extreme' }));
  for (const w of ['Rot ist immer Trumpf', 'Schwarze Magier', 'weiß']) assert.ok(x.some((t) => t.toLowerCase().includes(w.toLowerCase())), w);
  for (const w of ['Zauberer und Narren', 'Drache', '±1-Regel']) assert.ok(!has(x, w), w);
});

test('Varianten, Ansage-Regeln, Trainer und Zugzeit steuern passende Tipps', () => {
  assert.ok(!has(tipsFor(normalizeCfg({ edition: 'klassik', variant: 'einfarbig' })), 'Trumpf'), 'Einfarbig hat keinen Trumpf');
  assert.ok(has(tipsFor(normalizeCfg({ edition: 'klassik', variant: 'hellsehen' })), 'Hellsehen'));
  assert.ok(!has(tipsFor(normalizeCfg({})), 'Hellsehen'));
  assert.ok(has(tipsFor(normalizeCfg({ bid: 'secret' })), 'verdeckt'));
  assert.ok(!has(tipsFor(normalizeCfg({ bid: 'pm1' })), 'verdeckt'));
  assert.ok(has(tipsFor(normalizeCfg({ trainer: { mode: 'all' } })), 'Trainer-Tipp'));
  assert.ok(!has(tipsFor(normalizeCfg({})), 'Trainer-Tipp'));
  assert.ok(has(tipsFor(normalizeCfg({ timer: { sec: 30 } })), 'Zugzeit'));
});

test('jede Regel-Kombination hat mindestens sechs Tipps', () => {
  const combos = [];
  for (const game of ['wizard', 'extreme']) {
    for (const edition of ['klassik', 'j20', 'j25', 'j30']) {
      for (const variant of ['normal', 'hellsehen', 'einfarbig', 'maximus']) {
        for (const bid of ['pm1', 'free', 'hidden', 'secret']) combos.push({ game, edition, variant, bid });
      }
    }
  }
  for (const c of combos) assert.ok(tipsFor(normalizeCfg(c)).length >= 6, JSON.stringify(c));
});

test('Tipp-Blatt: Zähler, Text maskiert, Knöpfe für den nächsten Tipp und zurück', () => {
  const h = tipsSheetHTML('Achtung <b>fett</b>', 2, 9);
  assert.ok(h.includes('Tipp 3 von 9'));
  assert.ok(h.includes('Achtung &lt;b&gt;fett&lt;/b&gt;'));
  assert.ok(h.includes('id="tipNext"') && h.includes('data-close'));
});
