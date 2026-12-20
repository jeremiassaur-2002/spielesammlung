import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, legal, applyAction } from '../src/extreme.js';
import {
  chipsHTML, supplyHTML, predictPanelHTML, returnPanelHTML, addChip, removeChip, draftAction, stealVictims, xEventText, EMPTY_DRAFT,
} from '../src/ui/xview.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: ['Jeremias', 'Lena', 'Tom', 'Mia', 'Kasimir'][i] }));
const game = (n) => createGame({ seed: n - 1, players: P(n), options: { game: 'extreme' } });
const count = (html, re) => (html.match(re) || []).length;

test('Chips am Platz: jede Marke einzeln, Magier als Figur', () => {
  const h = chipsHTML({ y: 0, b: 2, p: 0, g: 0, r: 0, w: 1, k: 3 });
  assert.equal(count(h, /<i class="chip /g), 6);
  assert.equal(count(h, /c-b/g), 2);
  assert.equal(count(h, /c-w/g), 1);
  assert.equal(count(h, /c-k/g), 3);
  assert.ok(!/mage/.test(h));
  assert.ok(/mage/.test(chipsHTML({ y: 0, b: 0, p: 0, g: 0, r: 0, w: 0, k: 0 }, { magician: true })));
});

test('Vorrat zeigt die Anzahl je Farbe und den Magier, solange er frei ist', () => {
  const s = game(3);
  const h = supplyHTML(s.supply, true);
  assert.ok(/data-c="r"[^>]*>.*?5</.test(h));
  assert.ok(/data-c="k"[^>]*>.*?6</.test(h));
  assert.ok(/mage/.test(h));
  assert.ok(!/mage/.test(supplyHTML(s.supply, false)));
});

test('Entwurf: erst aus dem Vorrat, bei leerer Farbe nur von Mitspielern mit der Farbe und nur mit Weiß', () => {
  let s = game(4);
  s = applyAction(s, { t: 'predict', seat: 0, take: { b: 3 } });
  let L = legal(s);
  let d = addChip(L, s, 1, EMPTY_DRAFT, 'y');
  d = addChip(L, s, 1, d, 'y');
  assert.deepEqual(draftAction(1, d), { t: 'predict', seat: 1, take: { y: 2, b: 0, p: 0, g: 0, r: 0 }, steal: [] });
  assert.deepEqual(stealVictims(L, s, 1, d, 'b'), [0]);
  assert.deepEqual(addChip(L, s, 1, d, 'b'), d, 'leere Farbe ohne Mitspieler-Wahl ändert nichts');
  d = addChip(L, s, 1, d, 'b', 0);
  d = addChip(L, s, 1, d, 'b', 0);
  d = addChip(L, s, 1, d, 'b', 0);
  assert.deepEqual(draftAction(1, d).steal, [['b', 0], ['b', 0], ['b', 0]]);
  assert.deepEqual(stealVictims(L, s, 1, d, 'b'), [], 'Lena hat keinen blauen Chip mehr übrig');
  d = removeChip(d, 'b');
  assert.deepEqual(draftAction(1, d).steal, [['b', 0], ['b', 0]]);
  d = removeChip(removeChip(d, 'y'), 'y');
  assert.deepEqual(draftAction(1, d).take, { y: 0, b: 0, p: 0, g: 0, r: 0 });
  // Panel: „+“ bei leerer Farbe gesperrt, Auswahl „nehmen von“ nur mit Weiß im Vorrat
  const html = predictPanelHTML(s, 1, EMPTY_DRAFT, L, (i) => s.players[i].name);
  assert.ok(/data-xplus="b" disabled/.test(html));
  assert.ok(/data-xfrom="b:0"/.test(html));
  assert.ok(/data-xmage/.test(html));
  s.supply.w = 0;
  L = legal(s);
  const none = predictPanelHTML(s, 1, EMPTY_DRAFT, L, (i) => s.players[i].name);
  assert.ok(!/data-xfrom/.test(none));
  assert.ok(/nicht mehr erhältlich/.test(none));
});

test('Rückgabe-Blatt zeigt genau die erlaubten Chips', () => {
  const h = returnPanelHTML(['b', 'r', 'w']);
  assert.equal(count(h, /data-xret=/g), 3);
  assert.ok(/data-xret="w"/.test(h) && /Joker/.test(h));
});

test('Texte zu Vorhersage, Rückgabe, Schwarz und Magier', () => {
  const s = game(3);
  const nm = (i) => (i === 0 ? 'Du' : s.players[i].name);
  assert.equal(xEventText({ e: 'predict', seat: 1, take: { y: 0, b: 2, p: 0, g: 0, r: 1 }, steal: [], magician: false }, s, 0, nm), 'Lena sagt vorher: 2 × Blau, 1 × Rot.');
  assert.equal(xEventText({ e: 'predict', seat: 2, take: { y: 0, b: 0, p: 0, g: 0, r: 0 }, steal: [['g', 1]], magician: false }, s, 0, nm), 'Tom sagt vorher: 1 × Grün. Tom nimmt Lena einen grünen Chip ab, Lena bekommt dafür einen weißen.');
  assert.equal(xEventText({ e: 'predict', seat: 0, take: {}, steal: [], magician: true }, s, 0, nm), 'Du nimmst den Schwarzen Magier.');
  assert.equal(xEventText({ e: 'predict', seat: 1, take: { y: 0, b: 0, p: 0, g: 0, r: 0 }, steal: [], magician: false }, s, 0, nm), 'Lena sagt keinen Stich vorher.');
  assert.equal(xEventText({ e: 'trick', winner: 1, ret: 'p', black: false, none: false, mag: false, choose: false }, s, 0, nm), 'Lena gibt einen lila Chip zurück.');
  assert.equal(xEventText({ e: 'trick', winner: 0, ret: null, black: true, none: false, mag: false, choose: false }, s, 0, nm), 'Du musst einen schwarzen Chip nehmen.');
  assert.equal(xEventText({ e: 'trick', winner: 2, ret: null, black: false, none: true, mag: false, choose: false }, s, 0, nm), 'Tom hätte einen schwarzen Chip nehmen müssen, es sind keine mehr da.');
  assert.equal(xEventText({ e: 'trick', winner: 2, ret: null, black: false, none: false, mag: true, choose: false }, s, 0, nm), 'Tom hat den Magier und legt den Stich ohne Strafchip beiseite.');
  assert.equal(xEventText({ e: 'trick', winner: 2, choose: true }, s, 0, nm), null);
  assert.equal(xEventText({ e: 'return', seat: 0, chip: 'w' }, s, 0, nm), 'Du gibst einen weißen Chip zurück.');
});
