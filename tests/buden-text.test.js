// Jahrmarktspiel: Texte, Einstellungen und Zeichnungen passen zu den Regeln.
import test from 'node:test'; import assert from 'node:assert/strict';
import { EVENTS, eventText, CARD_TEXT, fieldText, effectText, rulesHTML, todoText, completes, bundle, esc } from '../src/buden/text.js';
import { fieldSVG, fieldG, balloonSpots, boardSVG, SEATS } from '../src/buden/art.js';
import { formHTML, applyInput } from '../src/buden/settings.js';
import { CARD_IDS } from '../src/buden/cards.js';
import { FIELDS, SIZE, cellOf } from '../src/buden/plan.js';
import { normalize, DEFAULTS, AUCTIONS, MIRRORS, ENDS, SEATS as MAX } from '../src/buden/config.js';
import { playOut } from '../tools/buden-levels.mjs';
import { viewFor } from '../src/buden/view.js';

const clean = (t, what) => { assert.equal(typeof t, 'string', what); assert.ok(!/undefined|NaN|null|\[object/.test(t), `${what}: ${t}`); };

test('Jede Durchsage hat Titel und Text, jedes Feld ein Bild und eine Erklärung', () => {
  assert.deepEqual(Object.keys(CARD_TEXT).sort(), [...CARD_IDS].sort());
  for (const [t, x] of Object.values(CARD_TEXT)) { clean(t, 'Titel'); clean(x, t); assert.ok(x.length > 20); }
  const icons = new Set();
  FIELDS.forEach((x, f) => { clean(fieldSVG(f), x.name); clean(fieldG(f, { own: f % 6, lvl: x.k === 'bude' ? f % 5 : 0, pawn: f % 2 === 0, here: true }), x.name); clean(fieldText(f, normalize({ hat: f % 2 === 0 })), x.name); if (x.k === 'bude') icons.add(fieldSVG(f)); });
  assert.equal(icons.size, 21, 'jede Bude hat ihr eigenes Bild');
  assert.equal(new Set(FIELDS.filter((x) => x.k !== 'ansage').map((x) => x.name)).size, SIZE - 4, 'kein Name doppelt');
  clean(boardSVG(), 'Plan');
});
test('Der Plan ist ein Quadrat ohne Lücken', () => {
  const seen = new Set(FIELDS.map((_, f) => cellOf(f).join())); assert.equal(seen.size, SIZE);
  for (let f = 0; f < SIZE; f++) { const [a, b] = cellOf(f); const [c, d] = cellOf((f + 1) % SIZE); assert.equal(Math.abs(a - c) + Math.abs(b - d), 1); }
});
test('Alles, was in ganzen Partien passiert, lässt sich für jeden Platz erzählen', () => {
  const told = new Set();
  for (const [k, cfg] of [{ auction: 'verdeckt', hat: true }, { auction: 'offen', mirror: 'aussetzen' }, { auction: 'aus', end: 'letzter' }, { cash: 800, hat: true }].entries()) {
    playOut({ seed: k + 3, cfg, levels: ['schwer', 'mittel', 'leicht', 'mittel', 'schwer'].slice(0, 2 + k), onStep: (s) => {
      for (const seat of [null, 0, s.n - 1]) {
        const v = viewFor(s, seat); clean(todoText(v), v.phase);
        for (const e of v.ev.slice(-6)) { told.add(e.e); assert.ok(Object.hasOwn(EVENTS, e.e), `kein Text für ${e.e}`); clean(eventText(e, v), e.e); }
        if (v.effect) clean(effectText(v.effect), v.effect.k);
        if (v.offer) { clean(bundle(v.offer.give, v.offer.gm), 'Angebot'); const c = completes(v, v.offer); assert.ok(Array.isArray(c.from) && Array.isArray(c.to)); }
      }
    } });
  }
  for (const e of ['roll', 'move', 'buy', 'pay', 'get', 'card', 'sold', 'build', 'pawn', 'broke', 'lot', 'ride', 'mirror']) assert.ok(told.has(e), `${e} kam nie vor`);
});
test('Regeln und Formular passen zu jeder Einstellung', () => {
  for (const end of ENDS) for (const auction of AUCTIONS) for (const mirror of MIRRORS) for (const hat of [true, false]) {
    const c = normalize({ end, auction, mirror, hat }); clean(rulesHTML(c), 'Regeln'); const h = formHTML(c); clean(h, 'Formular');
    assert.equal(rulesHTML(c).includes('Spendenhut'), hat);
    assert.ok(new RegExp(`data-k="auction" data-v="${auction}" class="on"`).test(h));
  }
  let c = normalize({});
  for (const [k, v, want] of [['hat', 'true', true], ['minutes', '90', 90], ['cash', '1500', 1500], ['timer', '60', 60], ['end', 'letzter', 'letzter'], ['mirror', 'aussetzen', 'aussetzen'], ['auction', 'quatsch', DEFAULTS.auction]]) { c = applyInput(c, k, v); assert.equal(c[k], want); }
});
test('Fremde Namen werden entschärft, Ballons liegen nie übereinander', () => {
  assert.equal(esc('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  assert.equal(SEATS.length, MAX);
  for (let n = 1; n <= MAX; n++) { const p = balloonSpots(Array(n).fill(16), Array(n).fill(false)); assert.equal(new Set(p.map((x) => `${x.x},${x.y}`)).size, n); }
  assert.deepEqual(balloonSpots([3, 3], [true, false])[0], null);
});
