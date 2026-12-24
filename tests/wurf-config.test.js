// Noch ein Wurf: Einstellungen im Warteraum.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, problems, chips } from '../src/wurf/config.js';
import { formHTML, applyInput } from '../src/wurf/settings.js';

test('So steht am Anfang alles', () => {
  assert.deepEqual(normalize(null), { peaks: 3, jump: false, chance: false, dice: 'beides', timer: 0, standIn: 'mittel' });
});

test('Fremder Inhalt wird auf bekannte Werte zurechtgestutzt', () => {
  for (const junk of [5, 'x', [], { peaks: 99, jump: 'ja', chance: 1, dice: '<b>', timer: -5, standIn: 'allwissend', x: 1 }]) assert.deepEqual(normalize(junk), normalize(null));
  const c = { peaks: 4, jump: true, chance: true, dice: 'schuetteln', timer: 40, standIn: 'schwer' };
  assert.deepEqual(normalize(c), c);
});

test('Zwei bis sechs Spieler', () => {
  assert.equal(problems({}, 1).length, 1);
  assert.equal(problems({}, 7).length, 1);
  for (let n = 2; n <= 6; n++) assert.deepEqual(problems({}, n), []);
});

test('Der Warteraum nennt nur, was vom Normalen abweicht oder wichtig ist', () => {
  assert.deepEqual(chips({}), ['Drei Gipfel gewinnen', 'Schütteln oder Knopf']);
  assert.deepEqual(chips({ peaks: 2, jump: true, chance: true, dice: 'knopf', timer: 20 }), ['Zwei Gipfel gewinnen', 'Würfeln per Knopf', 'Besetzte Stufen überspringen', 'Chance sichtbar', '20 s Zugzeit']);
});

test('Das Formular schaltet jede Einstellung um', () => {
  let c = normalize({});
  for (const [k, v, want] of [['peaks', '2', 2], ['dice', 'knopf', 'knopf'], ['timer', '60', 60], ['standIn', 'leicht', 'leicht']]) { c = applyInput(c, k, v); assert.equal(c[k], want); }
  for (const k of ['jump', 'chance']) { c = applyInput(c, 'rule', k); assert.equal(c[k], true); c = applyInput(c, 'rule', k); assert.equal(c[k], false); }
  assert.deepEqual(applyInput(c, 'rule', '__proto__'), c);
  assert.match(formHTML(normalize({})), /Besetzte Stufen überspringen: aus/);
  assert.match(formHTML(normalize({ jump: true })), /Besetzte Stufen überspringen: an/);
});
