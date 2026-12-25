// Schiffe: Sätze, Einstellungen, Zeichnungen. Ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rules, normalize } from '../src/schiffe/rules.js';
import { boatLabel, cellLabel, dryIn, esc, fleetLine, headline, news, notices, of, rulesHTML, seen, subline, sunkIn, tubName } from '../src/schiffe/text.js';
import { settings, formHTML } from '../src/schiffe/settings.js';
import { boat, chip, marks, miniSVG, tubSVG } from '../src/schiffe/art.js';

const rnd = makeDice(makeRng(2));
const ROWS = [0, 2, 4, 6, 8].map((y) => ({ x: 0, y, hoch: false }));
const players = [{ name: 'Anna' }, { name: 'Hans' }];
const game = (cfg = {}, placed = true) => { const s = rules.create({ players: [{}, {}], cfg: { flotte: 'fuenf', ...cfg }, rnd }); s.first = 0; if (placed) for (const i of [0, 1]) rules.act(s, i, { t: 'flotte', boats: ROWS }, rnd); return s; };
const see = (s, me, more = {}) => ({ ...rules.view(s, me), me, away: [null, null], players, ...more });
const fire = (s, seat, ...cs) => { for (const c of cs) rules.act(s, seat, { t: 'schuss', c }, rnd); };

test('Aufstellen: Wer was zu tun hat', () => {
  const s = game({}, false);
  assert.equal(headline(see(s, 0)).big, 'Stell deine Boote auf');
  assert.match(headline(see(s, 0), { clash: true }).small, /ein Feld frei bleiben, auch über Eck/);
  assert.match(headline({ ...see(s, 0), cfg: normalize({ abstand: 'nein' }) }, { clash: true }).big, /übereinander/);
  assert.equal(headline(see(s, null)).small, 'Anna und Hans stellen ihre Boote auf.');
  rules.act(s, 1, { t: 'flotte', boats: ROWS }, rnd);
  assert.equal(headline(see(s, 0)).big, 'Hans ist schon fertig');
  assert.equal(headline(see(s, 1)).big, 'Anna stellt noch auf');
  assert.equal(headline(see(s, null)).small, 'Anna stellt noch auf.');
  assert.equal(subline(see(s, 0), 0), 'Runde 1, aufstellen');
});

test('Schüsse: Jeder liest es aus seiner Sicht, und ein Treffer verrät nicht, welches Boot es war', () => {
  const s = game();
  assert.equal(headline(see(s, 0)).small, 'Tipp in Hans’ Wanne auf ein Feld.');
  assert.equal(headline(see(s, 1)).small, 'Du kannst schon mal zielen.');
  fire(s, 0, 20);
  assert.equal(news(see(s, 0)), 'Treffer auf A 3! Du darfst nochmal.');
  assert.equal(news(see(s, 1)), 'Anna hat auf A 3 deinen Vierer getroffen.');
  assert.equal(news(see(s, null)), 'Anna hat auf A 3 getroffen.');
  fire(s, 0, 21, 22, 23);
  assert.equal(news(see(s, 0)), 'Versenkt! Das war Hans’ Vierer. Du darfst nochmal.');
  assert.equal(news(see(s, 1)), 'Anna hat deinen Vierer versenkt.');
  assert.equal(news(see(s, null)), 'Anna hat Hans’ Vierer versenkt.');
  assert.equal(fleetLine(see(s, 0), 1), 'Hans hat noch 4 Boote'); assert.equal(fleetLine(see(s, 1), 1), 'Du hast noch 4 Boote');
  assert.deepEqual(sunkIn(see(s, 0), 1), [false, true, false, false, false]);
  fire(s, 0, 99);
  assert.equal(news(see(s, 0)), 'Daneben, auf J 10 ist nur Schaum.'); assert.equal(news(see(s, 1)), 'Anna hat auf J 10 danebengeschossen.');
  const t = game({ nochmal: 'nein' }); fire(t, 0, 0); assert.equal(news(see(t, 0)), 'Treffer auf A 1!');
});

test('Zielen und Tipps', () => {
  const s = game();
  assert.deepEqual(headline(see(s, 0), { aim: 45 }), { big: 'Ziel: F 5', small: 'Tipp auf „Feuer!“ oder noch einmal auf das Feld.' });
  assert.match(headline(see(s, 0), { aim: 45, tip: 45 }).small, /meisten Boote/);
  fire(s, 0, 20); assert.match(headline(see(s, 0), { aim: 21, tip: 21 }).small, /getroffene Boot/);
});

test('Ende: Sieger, Verlierer, Zuschauer, Stand der Runden', () => {
  const s = game(); fire(s, 0, 0, 1, 2, 3, 4, 20, 21, 22, 23, 40, 41, 42, 60, 61, 62, 80, 81);
  assert.deepEqual(headline(see(s, 0)), { big: 'Du gewinnst!', small: 'Alle Boote von Hans sind versenkt.' });
  assert.deepEqual(headline(see(s, 1)), { big: 'Anna gewinnt', small: 'Alle deine Boote sind versenkt.' });
  assert.equal(headline(see(s, null)).small, 'Anna hat alle Boote von Hans versenkt.');
  s.score = [2, 1]; assert.match(headline(see(s, 1)).small, /1 zu 2\.$/); assert.match(headline(see(s, 0)).small, /2 zu 1\.$/);
  assert.equal(fleetLine(see(s, 0), 1), 'Hans hat kein Boot mehr');
});

test('Punkte zeigen nur, was sich jeder denken kann', () => {
  const s = game(); fire(s, 0, 80);
  assert.deepEqual(dryIn(see(s, 0), 1), [71, 91]); // über Eck vom Treffer
  fire(s, 0, 81);
  assert.deepEqual(dryIn(see(s, 0), 1), [70, 71, 72, 82, 90, 91, 92]);
  const m = seen(see(s, 0), 1).m;
  assert.deepEqual([80, 72, 5].map((c) => cellLabel(see(s, 0), 1, c, m)), ['A 9, versenkt', 'C 8, hier liegt nichts', 'F 1, noch offen']);
  const t = game({ abstand: 'nein' }); fire(t, 0, 80, 81); assert.deepEqual(dryIn(see(t, 0), 1), []);
});

test('Namen: Genitiv, Bezeichnungen und fremder Text wird maskiert', () => {
  assert.deepEqual(['Anna', 'Hans', 'Max', 'Fritz', 'Voß'].map(of), ['Annas', 'Hans’', 'Max’', 'Fritz’', 'Voß’']);
  assert.equal(tubName(see(game(), 1), 0), 'Annas Wanne'); assert.equal(tubName(see(game(), 1), 1), 'Deine Wanne');
  assert.equal(boatLabel(5, { x: 1, y: 3, hoch: true }, true), 'Fünfer, hochkant, ab B 4, liegt zu dicht');
  assert.equal(esc('<img onerror="x">&\''), '&lt;img onerror=&quot;x&quot;&gt;&amp;&#39;');
  // Alles, was Namen enthalten kann, geht in ui.js durch esc.
  const ui = readFileSync('src/schiffe/ui.js', 'utf8');
  for (const m of ui.matchAll(/\$\{(?!esc\()[^}]*(players|tubName|fleetLine|\.name\b)[^}]*/g)) assert.ok(/esc\(/.test(ui.slice(Math.max(0, m.index - 120), m.index + m[0].length)), m[0]);
});

test('Hinweise, wenn jemand fehlt', () => {
  const s = game();
  assert.deepEqual(notices(see(s, 0)), []);
  assert.match(notices(see(s, 0), true)[0].text, /Spielleiter/);
  assert.match(notices(see(s, 0, { away: [null, 'offline'] }))[0].text, /Hans ist gerade nicht da/);
  assert.equal(notices(see(s, 1, { away: [null, 'computer'] }))[0].act, 'back');
});

test('Regeln und Warteraum passen zu den Einstellungen', () => {
  const a = rulesHTML(normalize({})); assert.match(a, /zehn Spielzeugboote/); assert.match(a, /ein Fünfer, zwei Vierer, drei Dreier und vier Zweier/); assert.match(a, /Feld frei/); assert.match(a, /darfst du nochmal/);
  const b = rulesHTML(normalize({ flotte: 'fuenf', abstand: 'nein', nochmal: 'nein' })); assert.match(b, /ein Fünfer, ein Vierer, zwei Dreier und ein Zweier/); assert.match(b, /dürfen sich berühren/); assert.ok(!/nochmal|Punkte/.test(b));
  assert.deepEqual(settings.chips(null), ['Zehn Boote', 'Mit Abstand', 'Nach Treffer nochmal', 'Ohne Tipps']);
  assert.equal((formHTML(normalize({})).match(/aria-pressed="true"/g) || []).length, 4);
});

test('Zeichnungen: gültige Zahlen, und die kleine Wanne zeigt nur bekannte Boote', () => {
  const s = game(); fire(s, 0, 80, 81, 99); const v = see(s, 0);
  const all = tubSVG() + marks(v.shots[0], { last: 99, dry: dryIn(v, 1) }) + [2, 3, 4, 5].map((n) => chip(n, n % 2) + boat(n, ROWS[0])).join('') + miniSVG([5, 4, 3, 3, 2], v.boats[1], v.shots[0], 99);
  assert.ok(!/NaN|undefined|null/.test(all));
  assert.equal((miniSVG([5, 4, 3, 3, 2], v.boats[1], v.shots[0], null).match(/class="bo /g) || []).length, 1);
});
