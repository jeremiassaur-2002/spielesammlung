// Noch ein Wurf: Berg, Würfel, Sätze und Regelblatt ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, LANES, LEN } from '../src/wurf/engine.js';
import { normalize } from '../src/wurf/config.js';
import { viewFor } from '../src/wurf/session.js';
import { bergSVG, layersOf, dieSVG, badgeSVG, FIGURES, cx, cy } from '../src/wurf/board.js';
import { eventText, todoText, rulesHTML, listOf, esc } from '../src/wurf/text.js';

const broken = /undefined|NaN|null|\[object|Infinity/;
const sixes = () => [6, 6, 6, 6];
const start = (n = 3, cfg = {}) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })), cfg: normalize(cfg) });

test('Der Berg hat elf Wege, und jeder geht von unten nach oben', () => {
  const svg = bergSVG();
  assert.ok(!broken.test(svg));
  for (const l of LANES) { assert.ok(svg.includes(`>${l}</text>`)); for (let h = 2; h <= LEN[l]; h++) assert.ok(cy(h) < cy(h - 1), 'höhere Stufe liegt höher'); }
  assert.ok(cx(2) < cx(7) && cx(7) < cx(12));
});

test('Sechs Spieler haben sechs verschiedene Formen und Farben, keine davon ist pink', () => {
  assert.equal(FIGURES.length, 6);
  assert.equal(new Set(FIGURES.map((f) => f.shape)).size, 6);
  assert.equal(new Set(FIGURES.map((f) => f.color)).size, 6);
  for (let i = 0; i < 6; i++) assert.ok(!broken.test(badgeSVG(i)));
});

test('Stehen mehrere auf einer Stufe, bleibt jedes Lager sichtbar', () => {
  const s = start(6);
  for (let i = 0; i < 6; i++) s.camps[i][7] = 4;
  const { camps } = layersOf(viewFor(s, 0));
  const at = [...camps.matchAll(/translate\(([-\d.]+) ([-\d.]+)\)/g)].map((m) => m[1] + ',' + m[2]);
  assert.equal(at.length, 6);
  assert.equal(new Set(at).size, 6);
});

test('Der Berg zeichnet jeden Stand einer Partie ohne Lücken', () => {
  let s = start(2);
  s.camps[0][12] = 1;
  s = applyAction(s, { t: 'roll', seat: 0, step: s.step }, sixes);
  const l = layersOf(viewFor(s, 0));
  assert.deepEqual(l.climbers, [{ lane: 12, h: 3, from: 1 }], 'die einzige Paarung ist gleich gewählt');
  s = applyAction(s, { t: 'camp', seat: 0, step: s.step });
  const done = layersOf(viewFor(s, 0));
  assert.deepEqual(done.climbers, []);
  assert.ok(done.flags.includes(FIGURES[0].color));
  for (const x of [l, done]) for (const k of ['trail', 'camps', 'flags']) assert.ok(!broken.test(x[k]), k);
});

test('Jede Augenzahl hat ein Bild mit richtig vielen Punkten', () => {
  for (let n = 1; n <= 6; n++) assert.equal((dieSVG(n).match(/<circle/g) || []).length, n);
});

test('Aufzählungen klingen wie gesprochen', () => {
  assert.equal(listOf([6]), '6');
  assert.equal(listOf([6, 8]), '6 und 8');
  assert.equal(listOf([6, 7, 8]), '6, 7 und 8');
});

test('Jedes Ereignis hat einen Satz, für mich und für andere', () => {
  const v = viewFor(start(), 0);
  const all = [
    [{ e: 'roll', seat: 0, dice: [1, 2, 3, 4] }, 'Du würfelst 1, 2, 3 und 4.'],
    [{ e: 'climb', seat: 1, lanes: [6, 8] }, 'P1 steigt auf 6 und 8.'],
    [{ e: 'climb', seat: 0, lanes: [7, 7] }, 'Du steigst zweimal auf 7.'],
    [{ e: 'camp', seat: 1, n: 1 }, 'P1 schlägt ein Lager auf und sichert 1 Stufe.'],
    [{ e: 'camp', seat: 0, n: 5 }, 'Du schlägst ein Lager auf und sicherst 5 Stufen.'],
    [{ e: 'bust', seat: 1, n: 4 }, 'P1 rutscht ab und verliert 4 Stufen.'],
    [{ e: 'bust', seat: 0, n: 0 }, 'Kein Paar passt, dein Zug ist vorbei.'],
    [{ e: 'peak', seat: 1, lane: 7 }, 'P1 erobert den Gipfel 7.'],
    [{ e: 'win', seats: [0] }, 'Du gewinnst!'],
    [{ e: 'win', seats: [1, 2] }, 'P1 und P2 gewinnen gemeinsam!'],
  ];
  for (const [e, want] of all) assert.equal(eventText({ i: 1, ...e }, v), want);
});

test('Es steht immer da, was gerade zu tun ist', () => {
  let s = start(2);
  assert.equal(todoText(viewFor(s, 0)), 'Du bist dran.');
  assert.equal(todoText(viewFor(s, 1)), 'P0 ist dran.');
  s = applyAction(s, { t: 'roll', seat: 0, step: s.step }, () => [2, 3, 4, 5]);
  assert.equal(todoText(viewFor(s, 0)), 'Such dir ein Paar aus.');
  assert.equal(todoText(viewFor(s, 1)), 'P0 sucht ein Paar aus.');
  s = applyAction(s, { t: 'sel', seat: 0, step: s.step, sel: 1 });
  assert.equal(todoText(viewFor(s, 0)), 'Deine Kletterer stehen auf 6 und 8.');
  assert.equal(todoText(viewFor(s, 1)), 'P0 klettert auf 6 und 8.');
});

test('Regelblatt nennt die eingestellten Regeln, Namen werden maskiert', () => {
  assert.match(rulesHTML(normalize({ peaks: 2 })), /zwei Gipfel/);
  assert.ok(!/übersprungen/.test(rulesHTML(normalize({}))));
  assert.match(rulesHTML(normalize({ jump: true })), /übersprungen/);
  assert.equal(esc('<b>"&\''), '&lt;b&gt;&quot;&amp;&#39;');
});
