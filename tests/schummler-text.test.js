import test from 'node:test';
import assert from 'node:assert/strict';
import { nameOf } from '../src/names.js';
import { claim, namesOf, eventText, finalText, caughtText, pointsText, cardsText, rulesHTML } from '../src/schummler/text.js';
import { headSVG, faceSVG } from '../src/schummler/art.js';
import { settings, formHTML, applyInput } from '../src/schummler/settings.js';
import { normalize } from '../src/schummler/config.js';

const name = (i) => ['Anna', 'Ben', 'Clara'][i];

test('Ansagen und Sätze zum Spielverlauf', () => {
  assert.deepEqual([claim(1, 'B'), claim(1, 'B', true), claim(1, 'D', true), claim(3, 'K'), claim(4, '7')], ['ein Bube', 'einen Buben', 'eine Dame', 'drei Könige', 'vier Siebenen']);
  const v = { me: 0, n: 3 };
  assert.equal(eventText({ t: 'nimm', seat: 1, k: 6 }, v, name), 'Ben nimmt den Stapel, 6 Karten.');
  assert.equal(eventText({ t: 'nimm', seat: 0, k: 1 }, v, name), 'Du nimmst den Stapel, eine Karte.');
  assert.equal(eventText({ t: 'vier', seat: 2, rank: '9' }, v, name), 'Clara legt alle vier Neunen offen weg.');
  assert.equal(eventText({ t: 'fertig', seat: 0 }, v, name), 'Du bist alle Karten los.');
  // Wie viele Karten jemand legt, steht am Tisch. Welche es sind, darf in keinem Satz stehen.
  assert.equal(eventText({ t: 'leg', seat: 1, k: 2 }, v, name), '');
  assert.equal(namesOf(['h9', 'rA']), 'Herz-9 und Karo-Ass');
  assert.deepEqual([caughtText(0), caughtText(2), pointsText(1, 'erster'), pointsText(0, 'erster'), pointsText(1, 'letzter'), pointsText(2, 'letzter'), cardsText(1)],
    ['nie erwischt', '2-mal erwischt', '1 Sieg', '0 Siege', '1 Strich', '2 Striche', 'eine Karte']);
});

test('Überschrift am Ende der Partie', () => {
  const at = (points, end, me = 0) => finalText(points, end, me, name);
  assert.equal(at([2, 1, 0], 'erster'), 'Du gewinnst!');
  assert.equal(at([2, 1, 0], 'erster', 1), 'Anna gewinnt!');
  assert.equal(at([1, 0, 1], 'erster'), 'Clara und du gewinnt!');
  assert.equal(at([1, 0, 1], 'erster', null), 'Anna und Clara gewinnen!');
  assert.equal(at([1, 1, 1], 'erster'), 'Unentschieden!');
  assert.equal(at([0, 2, 1], 'letzter'), 'Du gewinnst!');
  const many = (me) => finalText([0, 3, 0, 0], 'letzter', me, (i) => ['Anna', 'Ben', 'Clara', 'Emil'][i]);
  assert.deepEqual([many(0), many(1)], ['Ben hat die meisten Striche!', 'Du hast die meisten Striche!']);
});

test('Regeltext folgt der Auswahl, der Name kommt aus der Namensdatei', () => {
  const c = normalize({});
  const a = rulesHTML(c, 32);
  assert.ok(a.includes(`<h3>${nameOf('schummler')}</h3>`));
  assert.match(a, /Zweifeln darf nur, wer als Nächster dran ist/);
  assert.match(a, /32 Karten, von der 7 bis zum Ass/);
  assert.match(a, /Vier Gleiche/);
  const b = rulesHTML({ ...c, doubt: 'jeder', end: 'letzter', four: false }, 52);
  assert.match(b, /Jeder darf zweifeln/);
  assert.match(b, /bekommt einen Strich/);
  assert.match(b, /52 Karten, von der 2/);
  assert.ok(!b.includes('Vier Gleiche'));
});

test('Einstellungen im Warteraum', () => {
  const c = normalize({});
  assert.deepEqual([c.doubt, c.deck], ['naechster', 0]);
  assert.equal(applyInput(c, 'doubt', 'jeder').doubt, 'jeder');
  assert.equal(applyInput(c, 'deck', '32').deck, 32);
  assert.equal(c.end, 'letzter');
  assert.equal(applyInput(c, 'end', 'erster').end, 'erster');
  assert.equal(applyInput(c, 'four', '1').four, !c.four);
  assert.equal(applyInput(c, 'timer', '40').timer, 40);
  assert.deepEqual(applyInput(c, 'doubt', '<b>'), c);
  assert.equal(formHTML(c).match(/aria-pressed="true"/g).length, 6);
  assert.deepEqual(settings.chips({ doubt: 'jeder', deck: 52, end: 'erster', four: false, rounds: 5, timer: 20 }),
    ['Jeder darf zweifeln', '52 Karten', 'Erster gewinnt', 'Vier Gleiche bleiben', '5 Runden', '20 s Zugzeit']);
  assert.deepEqual(settings.problems(c), []);
});

test('Die Nase wächst nur mit den aufgedeckten Lügen und bleibt im Rahmen', () => {
  const svg = (k) => headSVG(1, k);
  assert.notEqual(svg(0), svg(1));
  assert.equal(svg(50).includes('NaN'), false);
  assert.ok(faceSVG(7, 0).startsWith('<svg'));
});
