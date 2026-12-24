import test from 'node:test';
import assert from 'node:assert/strict';
import { nameOf } from '../src/names.js';
import { setText, eventText, namesOf, rulesHTML, plus, pointsText, TITLES } from '../src/arschloch/text.js';
import { headSVG } from '../src/arschloch/art.js';
import { settings, formHTML, applyInput } from '../src/arschloch/settings.js';
import { normalize } from '../src/arschloch/config.js';

const name = (i) => ['Anna', 'Ben', 'Clara'][i];

test('Sätze zum Spielverlauf', () => {
  assert.equal(setText(['h9', 'k9']), 'zwei Neunen');
  assert.equal(setText(['hK']), 'einen König');
  assert.equal(setText(['hA']), 'ein Ass');
  const v = { me: 0, n: 3 };
  assert.equal(eventText({ t: 'leg', seat: 1, cards: ['hD', 'kD'] }, v, name), 'Ben hat zwei Damen gelegt.');
  assert.equal(eventText({ t: 'leg', seat: 0, cards: ['hD', 'kD', 'pD', 'rD'], bomb: true }, v, name), 'Du hast eine Bombe geworfen: vier Damen.');
  assert.equal(eventText({ t: 'fertig', seat: 0, p: 0 }, v, name), 'Du bist fertig: König.');
  assert.equal(eventText({ t: 'gib', seat: 1, to: 0, k: 2 }, v, name), 'Ben gibt dir zwei Karten.');
  assert.equal(namesOf(['h9', 'rA']), 'Herz-9 und Karo-Ass');
  assert.deepEqual([plus(2), plus(0), plus(-1), pointsText(1), pointsText(-3)], ['+2', '0', '−1', '1 Punkt', '−3 Punkte']);
});

test('Der Titel des Letzten kommt aus der Namensdatei, fremde Namen werden maskiert', () => {
  assert.equal(TITLES.letzter, nameOf('arschloch'));
  assert.ok(!headSVG('<img>', 0, 'koenig', 5).includes('<<'));
  assert.match(headSVG('', 7, null, 0), />\?</);
});

test('Regeltext und Einstellungen folgen der Auswahl', () => {
  const c = normalize({});
  assert.match(rulesHTML(c, 32), /7 ist am niedrigsten/);
  assert.match(rulesHTML({ ...c, two: true }, 52), /die 2 schlägt auch das Ass/);
  assert.ok(!rulesHTML({ ...c, two: true }, 32).includes('schlägt auch'));
  assert.match(rulesHTML({ ...c, equal: true, start: 'koenig' }, 52), /setzt der Nächste aus[\s\S]*der König heraus/);
  assert.equal(applyInput(c, 'rule', 'equal').equal, true);
  assert.equal(applyInput(c, 'deck', '52').deck, 52);
  assert.equal(applyInput(c, 'start', 'koenig').start, 'koenig');
  assert.deepEqual(settings.chips(c), ['Deck nach Spielerzahl', 'Offenes Ende']);
  assert.equal(formHTML(c).match(/aria-pressed="true"/g).length, 4);
});
