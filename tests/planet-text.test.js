import test from 'node:test';
import assert from 'node:assert/strict';
import { eventText, CARD_TEXT, GOAL_TEXT, rulesHTML, packText, packHTML, esc } from '../src/planet/text.js';
import { CARDS, GOALS, stormSpots } from '../src/planet/rules.js';
import { formHTML, applyInput, settings } from '../src/planet/settings.js';
import { normalize, TARGETS, PLANETS, WORLDS, GOAL_MODES, TIMERS } from '../src/planet/config.js';
import { land, cellPath, segment, swirl, shipAngle, cardSVG } from '../src/planet/art.js';
import { viewFor } from '../src/planet/view.js';
import { makePlanet } from '../src/planet/planet.js';
import { makeRand } from '../src/planet/bots.js';
import { playOut } from '../tools/planet-levels.mjs';

test('Jede Karte und jeder Meilenstein hat Name, Text und Bild', () => {
  for (const k of Object.keys(CARDS)) { assert.equal(CARD_TEXT[k].length, 2); assert.match(cardSVG(k), /<path|<circle/); }
  for (const k of Object.keys(GOALS)) assert.equal(GOAL_TEXT[k].length, 2);
  assert.equal(new Set([...Object.values(CARD_TEXT), ...Object.values(GOAL_TEXT)].map((x) => x[0])).size, Object.keys(CARDS).length + Object.keys(GOALS).length);
  assert.doesNotMatch(rulesHTML(normalize({})), /undefined|NaN/);
});

test('Jedes Ereignis einer ganzen Partie wird für jeden Platz zu einem sauberen Satz', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 4; seed++) playOut({ seed, levels: ['mittel', 'schwer', 'leicht', 'mittel'], onStep: (s) => {
    for (const seat of [0, 2, null]) { const v = viewFor(s, seat); for (const e of v.ev.slice(-4)) { seen.add(e.e); const t = eventText(e, v); assert.equal(typeof t, 'string'); assert.doesNotMatch(t, /undefined|NaN|null|\bDu hat\b|\?/); } }
  } });
  for (const k of ['turn', 'yield', 'steal', 'road', 'dome', 'dig', 'offer', 'deal']) assert.ok(seen.has(k), k);
});

test('Was andere nicht wissen dürfen, steht auch nicht im Text', () => {
  const v = { me: 2, players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] };
  assert.equal(eventText({ e: 'dig', seat: 0 }, v), 'A hat nach einer Fundkarte gegraben.');
  assert.equal(eventText({ e: 'steal', seat: 0, from: 1 }, v), 'A hat bei B etwas geklaut.');
  assert.equal(eventText({ e: 'steal', seat: 0, from: 2, r: 3 }, v), 'A hat dir 1 Erz geklaut.');
});

test('Mengen und fremde Namen', () => {
  assert.equal(packText([2, 0, 1, 0, 0]), '2 Eis, 1 Sand');
  assert.equal((packHTML([2, 0, 1, 0, 0]).match(/<b>/g) || []).length, 2);
  assert.equal(esc('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;');
});

test('Einstellungen: jede Wahl steht im Formular und wirkt', () => {
  const c = normalize({});
  for (const [k, l] of Object.entries({ target: TARGETS, planet: PLANETS, world: WORLDS, goals: GOAL_MODES, timer: TIMERS })) for (const x of l) {
    assert.ok(formHTML(c).includes(`data-k="${k}" data-v="${x}"`), k + x);
    assert.equal(applyInput(c, k, String(x))[k], x);
  }
  assert.deepEqual(applyInput(c, 'target', '7'), c);
  assert.equal(settings.problems(c, 7).length, 1); assert.equal(settings.problems(c, 1).length, 1); assert.deepEqual(settings.problems(c, 2), []);
  assert.ok(settings.chips(c).length);
});

test('Zeichnung: nur Zahlen, für jeden Planeten', () => {
  for (const size of ['normal', 'gross']) {
    const b = makePlanet(size, makeRand(3));
    const all = land(b) + b.cells.map((_, i) => cellPath(b, i) + swirl(b, i)).join('') + b.edges.map((_, e) => segment(b, e).d).join('') + b.rim.map((_, i) => shipAngle(b, i)).join();
    assert.doesNotMatch(all, /undefined|NaN|Infinity/);
    // Der Frachter fliegt immer rechtsherum: Die Winkel der Randfelder wachsen einmal rundum.
    const turn = b.rim.reduce((a, _, i) => a + ((shipAngle(b, (i + 1) % b.rim.length) - shipAngle(b, i)) % 360 + 360) % 360, 0);
    assert.equal(Math.round(turn), 360);
    assert.equal(stormSpots({ b, storm: b.pole }).length, b.cells.length - 1);
  }
});
