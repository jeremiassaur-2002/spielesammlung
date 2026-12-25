// Uno: Kartenbilder, Sätze, Regelblatt und Einstellungen ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDeck, CLAIMS } from '../src/uno/cards.js';
import { VARIANTS, normalize } from '../src/uno/config.js';
import { createGame, applyMut, waiting } from '../src/uno/engine.js';
import { viewFor } from '../src/uno/view.js';
import { cardSVG, backSVG, flipBackSVG, cardLabel, cardText } from '../src/uno/art.js';
import { eventText, winnerText, rulesHTML, esc } from '../src/uno/text.js';
import { formHTML, applyInput, settings } from '../src/uno/settings.js';
import { looksRight } from '../src/uno/session.js';
import { randomAction } from './uno-helpers.js';
import { makeRand } from '../src/uno/bots.js';

const broken = /undefined|NaN|null|\[object/;

test('Jede Karte jeder Version hat ein Bild, einen Namen und eine Erklärung', () => {
  for (const v of VARIANTS) {
    const d = buildDeck(v, 1);
    for (const [faces, side] of [[d.faces, 0], [d.dark || [], 1]]) for (const f of new Set(faces)) {
      for (const o of [{ side }, { side, mark: 'lie' }, { side, color: side ? 't' : 'g' }, { side, o: side ? 'r:7' : 't:d5' }]) assert.doesNotMatch(cardSVG(f, o), broken, f);
      assert.doesNotMatch(cardLabel(f, 'r') + cardText(f), broken, f);
    }
  }
  for (const f of CLAIMS) assert.doesNotMatch(cardSVG(f), broken);
  for (const x of [backSVG(), backSVG(1), flipBackSVG(0), flipBackSVG(1)]) assert.doesNotMatch(x, broken);
});

test('Jedes Ereignis wird für jeden Platz zu einem vollständigen Satz', () => {
  const kinds = new Set();
  for (const variant of VARIANTS) for (let g = 0; g < 14; g++) {
    const r = makeRand(g + 3); const pick = (n) => Math.floor(r() * n);
    const s = createGame({ seed: g, players: ['Anna', 'Ben', 'Cleo', 'Dana'].map((name) => ({ id: name, name })), cfg: { variant, uno: g % 2 === 0, seven0: true, jump: true } });
    for (let i = 0; i < 400 && s.phase !== 'end'; i++) {
      assert.ok(waiting(s).length);
      applyMut(s, randomAction(s, pick));
      const seat = i % 5 === 4 ? null : i % 4;
      const v = viewFor(s, seat);
      assert.ok(looksRight(JSON.parse(JSON.stringify(v))));
      for (const e of v.ev) { kinds.add(e.e); const t = eventText(e, v); if (t !== null) { assert.doesNotMatch(t, broken, e.e); assert.match(t, /[.!]$/, e.e); } }
    }
    if (s.phase === 'end') assert.match(winnerText(viewFor(s, 0)), /gewinn/);
  }
  for (const k of ['play', 'draw', 'press', 'skip', 'rev', 'all', 'flip', 'swap', 'rotate', 'give', 'claim', 'believe', 'reveal', 'doubt', 'placed', 'teamfail', 'color', 'out', 'uno', 'caught', 'pass']) assert.ok(kinds.has(k), 'nie vorgekommen: ' + k);
});

test('Regelblatt und Einstellungen für jede Version', () => {
  for (const variant of VARIANTS) {
    for (const length of ['runde', 'punkte']) assert.doesNotMatch(rulesHTML({ variant, length, seven0: true }), broken);
    assert.doesNotMatch(formHTML(normalize({ variant, length: 'punkte' })), broken);
  }
  let c = normalize({});
  c = applyInput(c, 'variant', 'nomercy'); assert.equal(c.seven0, true);
  c = applyInput(c, 'rule', 'stack'); assert.equal(c.stack, false);
  c = applyInput(c, 'length', 'punkte'); c = applyInput(c, 'target', '200'); assert.equal(c.target, 200);
  c = applyInput(c, 'timer', '40'); assert.equal(c.timer, 40);
  assert.deepEqual(applyInput(c, 'constructor', 'x'), c);
  assert.equal(settings.problems({ variant: 'teams' }, 5).length, 1);
  assert.ok(settings.chips(c).includes('Uno No Mercy'));
});

test('Fremde Namen werden entschärft, kaputte Sichten abgelehnt', () => {
  assert.equal(esc('<img src=x onerror="a">\'&'), '&lt;img src=x onerror=&quot;a&quot;&gt;&#39;&amp;');
  const s = createGame({ seed: 1, players: [{ id: 'a', name: '<b>' }, { id: 'b', name: 'B' }], cfg: {} });
  const v = viewFor(s, 0);
  assert.ok(looksRight(v));
  for (const bad of [{ top: '<svg onload=1>' }, { n: 3 }, { hand: [{ id: 1, f: 'r:"><script>' }] }, { me: 9 }, { players: null }, { ev: 'x' }, { color: '"><b>' }, { color: 'constructor' }, { turn: 7 }, { claim: { seat: 0, f: 'r:99', color: null } }, { ev: [{ i: 1, e: 'play', seat: 0, f: '<b>' }] }, { ev: [{ i: 1, e: 'draw', seat: 5, n: 1 }] }, { legal: {} }, { players: v.players.map((p) => ({ ...p, backs: ['<b>'] })) }, { players: v.players.map((p) => ({ ...p, backs: 'p:1' })) }, { history: [{ winners: [4] }] }]) assert.ok(!looksRight({ ...v, ...bad }));
});
