// Wurmklau: Texte, Einstellungen und Zeichnungen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize } from '../src/wurm/config.js';
import { applyInput, formHTML } from '../src/wurm/settings.js';
import { PLATES, rulesFor, wormsIn } from '../src/wurm/rules.js';
import { plateG, die, animalSVG, spotOf, pantrySVG } from '../src/wurm/art.js';
import { bustText, esc, eventText, rulesHTML, sayText, takeLabel, winText } from '../src/wurm/text.js';

const V = (o = {}, piles = [[], [], []]) => {
  const s = rulesFor('a').create({ players: ['Ich', 'Ben', 'Cleo'].map((name, i) => ({ id: 'abc'[i], name })), cfg: o.cfg, rnd: { int: () => 0 } });
  piles.forEach((p, i) => { s.p[i].pile = p; for (const b of p) s.row[b - 21] = 2; });
  return { ...rulesFor('a').view(s, 0), ...o };
};

test('Ansage zur Lage', () => {
  assert.equal(sayText(V())[0], 'Du bist dran.'); assert.equal(sayText(V({ turn: 1 }))[0], 'Ben ist dran.');
  const w = (kept, dice, sel, piles) => sayText(V({ phase: 'wahl', kept, dice, sel }, piles));
  assert.deepEqual(w([], [1, 6], null), ['Welche Sorte legst du beiseite?', 'Jede Sorte geht nur einmal im Zug.']);
  assert.deepEqual(w([[5, 4]], [4, 4, 3, 3], 4), ['Du hast 28.', 'Für einen Teller brauchst du noch einen Wurm.']);
  assert.deepEqual(w([[6, 3]], [1, 2, 2, 3, 4], 1), ['Du hast 16.', 'Das reicht noch für keinen Teller.']);
  assert.deepEqual(w([[6, 4]], [4, 3, 2, 2], 4), ['Du hast 24.', 'Weiter oder nehmen?']);
  assert.deepEqual(w([[6, 5]], [4, 4, 4], 4), ['Du hast 37.', 'Weiter würfeln geht nicht mehr.']);
  assert.deepEqual(w([[5, 5], [4, 2]], [1], 1), ['Mit 34 ist hier Schluss.', 'Nimm lieber eine andere Sorte.']);
});

test('Ereignisse und Patzer in Worten', () => {
  const v = V();
  assert.equal(eventText({ e: 'weg', seat: 0, face: 6, n: 3 }, v), 'Du legst 3 Würmer beiseite.');
  assert.equal(eventText({ e: 'weg', seat: 1, face: 1, n: 1 }, v), 'Ben legt eine Eins beiseite.');
  assert.equal(eventText({ e: 'weg', seat: 0, face: 6, n: 1 }, v), 'Du legst einen Wurm beiseite.');
  assert.equal(eventText({ e: 'nimm', seat: 1, plate: 33, from: null }, v), 'Ben nimmt Teller 33 mit 4 Würmern.');
  assert.equal(eventText({ e: 'nimm', seat: 0, plate: 21, from: null }, v), 'Du nimmst Teller 21 mit 1 Wurm.');
  assert.equal(eventText({ e: 'nimm', seat: 1, plate: 27, from: 0 }, v), 'Ben klaut dir Teller 27!');
  assert.equal(eventText({ e: 'nimm', seat: 0, plate: 27, from: 2 }, v), 'Du klaust Cleo Teller 27!');
  const b = (seat, why, back, shut) => bustText({ seat, why, back, shut }, v);
  assert.deepEqual(b(0, 'doppelt', 24, 35), ['Patzer! Nur Sorten, die du schon hast.', 'Deine 24 geht zurück in die Kammer, auf die 35 kommt eine Haube.']);
  assert.deepEqual(b(1, 'ohne', null, null), ['Patzer! Ben fehlt ein Wurm.', 'Verloren geht nichts.']);
  assert.equal(b(1, 'wenig', 36, null)[1], 'Die 36 geht zurück in die Kammer.');
  assert.equal(b(0, 'wenig', 36, 36)[1], 'Deine 36 geht zurück und bekommt gleich eine Haube.');
  assert.equal(b(2, 'wenig', null, 36)[1], 'Auf die 36 kommt eine Haube.');
  assert.deepEqual(takeLabel({ plate: 27, from: 1 }, v), ['Die 27 klauen', '2 Würmer von Ben']); assert.deepEqual(takeLabel({ plate: 21, from: null }, v), ['Die 21 nehmen', '1 Wurm']);
  assert.equal(winText(v, [1]), 'Ben gewinnt!'); assert.equal(winText(v, [0, 2]), 'Du und Cleo gewinnt gemeinsam!');
});

test('Regeln folgen den Einstellungen, Namen werden maskiert', () => {
  assert.match(rulesHTML(normalize()), /Hast du noch keinen, passiert nichts/); assert.ok(!/passiert nichts/.test(rulesHTML(normalize({ shut: 'immer' }))));
  assert.equal(esc('<img src=x onerror="a">\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&#39;');
});

test('Formular: jede Wahl kommt an, Unsinn ändert nichts', () => {
  let c = normalize();
  c = applyInput(c, 'shut', 'immer'); c = applyInput(c, 'chance', ''); c = applyInput(c, 'timer', '40');
  assert.deepEqual([c.shut, c.chance, c.timer], ['immer', true, 40]);
  assert.deepEqual(applyInput(c, 'shut', 'constructor'), c); assert.equal(applyInput(c, 'timer', 'x').timer, 0); assert.equal(applyInput(c, 'quatsch', '1'), c);
  assert.match(formHTML(c), /data-k="shut" data-v="immer" class="on" aria-pressed="true"/);
});

test('Zeichnungen: jeder Teller zeigt seine Zahl und so viele Würmer, wie er wert ist; unter der Haube sieht man keine', () => {
  for (const b of PLATES) { assert.match(plateG(b), new RegExp(`>${b}</text>`)); assert.equal(plateG(b).split('r="1.15"').length - 1, 2 * wormsIn(b)); assert.ok(!plateG(b, { shut: true }).includes('r="1.15"')); const { x } = spotOf(b); assert.ok(x > 20 && x < 370); }
  assert.equal(pantrySVG().split('data-plate=').length, 17);
  assert.match(die(6), /aria-label="Wurm"/); assert.match(die(5), /Würfel 5/);
  assert.equal(new Set(Array.from({ length: 7 }, (_, i) => animalSVG(i))).size, 7);
});

test('Alle Klassen gehören dem Spiel oder dem gemeinsamen Würfel (styles.css gilt überall)', () => {
  const code = ['ui', 'art', 'text'].map((f) => readFileSync(new URL(`../src/wurm/${f}.js`, import.meta.url), 'utf8')).join('\n');
  const own = new Set([...code.matchAll(/class="([^"$]+)/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean));
  assert.deepEqual([...own].filter((c) => !/^wm(-|$)/.test(c)).sort(), ['die-box', 'roll-btn']);
});
