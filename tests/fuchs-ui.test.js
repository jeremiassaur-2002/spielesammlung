// Texte und Einstellungen des Fuchs-Würfelspiels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize } from '../src/fuchs/config.js';
import { bidText, claim, verdict, tipText, rulesHTML, listNames, turnText } from '../src/fuchs/text.js';
import { formHTML, applyInput, settings } from '../src/fuchs/settings.js';
import { startBid, stepBid, faceBid } from '../src/fuchs/ui.js';

const P = (names, me = 0) => ({ me, cfg: normalize(), p: names.map((name) => ({ name, n: 3, shown: [], wins: 0 })) });

test('Gebote lesen sich als ganze Wörter, auch in der Einzahl', () => {
  assert.equal(bidText(6, 4), '6 Vierer'); assert.equal(bidText(1, 1), '1 Fuchs'); assert.equal(bidText(3, 1), '3 Füchse');
  const v = P(['Ich', 'Ben']);
  assert.deepEqual(claim(v, { seat: 1, n: 6, v: 4 }), ['Ben behauptet: Unter allen Bechern sind', 'mindestens 6 Vierer']);
  assert.deepEqual(claim(v, { seat: 0, n: 1, v: 1 }), ['Du behauptest: Unter allen Bechern ist', 'mindestens 1 Fuchs']);
});

test('Urteil nach dem Zweifeln: Wer verliert, steht genau da', () => {
  const v = (res, me = 0) => ({ ...P(['Ich', 'Ben', 'Cleo'], me), res: { n: 5, v: 4, bidder: 1, doubter: 2, ...res } });
  assert.deepEqual(verdict(v({ count: 3, loss: [0, 1, 0] })), ['Ben hat geflunkert!', 'Ben verliert einen Würfel.']);
  assert.deepEqual(verdict(v({ count: 3, loss: [0, 2, 0] }, 1)), ['Du hast geflunkert!', 'Du verlierst zwei Würfel.']);
  assert.deepEqual(verdict(v({ count: 7, loss: [0, 0, 1] })), ['Ben hat die Wahrheit gesagt.', 'Cleo verliert einen Würfel.']);
  assert.deepEqual(verdict(v({ count: 5, loss: [1, 0, 1] })), ['Genau getroffen!', 'Alle außer Ben verlieren einen Würfel.']);
  assert.deepEqual(verdict(v({ count: 5, loss: [1, 0, 1] }, 1)), ['Genau getroffen!', 'Alle außer dir verlieren einen Würfel.']);
  assert.deepEqual(verdict(v({ count: 5, loss: [1, 0, 0] })), ['Genau getroffen!', 'Du verlierst einen Würfel.']);
  const out = v({ count: 3, loss: [0, 1, 0] }); out.p[1].n = 0;
  assert.equal(verdict(out)[1], 'Ben verliert den letzten Würfel und ist raus.');
});

test('Wer dran ist, und auf wen gewartet wird', () => {
  const v = { ...P(['Ich', 'Ben', 'Cleo']), phase: 'wurf', rolled: [true, false, false], turn: null, bids: [] };
  assert.equal(turnText(v), 'Ben und Cleo würfeln noch.');
  assert.equal(turnText({ ...v, rolled: [true, true, false] }), 'Cleo würfelt noch.');
  assert.equal(turnText({ ...v, phase: 'bieten', turn: 1 }), 'Ben überlegt …');
  assert.equal(turnText({ ...v, phase: 'nachwurf', turn: 1 }), 'Ben würfelt neu …');
  assert.equal(listNames(['A', 'B', 'C']), 'A, B und C');
});

test('Tipp in Worten', () => {
  const v = { ...P(['Ich', 'Ben']), bids: [{ seat: 1, n: 5, v: 3 }] };
  assert.equal(tipText(v, { a: { t: 'biete', n: 6, v: 5 }, p: 0.684 }), 'Tipp: 6 Fünfer bieten. Das stimmt zu etwa 68 Prozent.');
  assert.equal(tipText(v, { a: { t: 'zweifel', k: 1 }, p: 0.1 }), 'Tipp: Glaub es nicht. 5 Dreier stimmen nur zu etwa 10 Prozent.');
});

test('Regeln nennen, was gerade eingestellt ist', () => {
  assert.match(rulesHTML(normalize()), /verliert einen Würfel/);
  assert.match(rulesHTML(normalize({ loss: 'daneben' })), /so viele Würfel, wie/);
  assert.match(rulesHTML(normalize({ doubt: 'jeder' })), /Jeder darf/);
  assert.ok(!/neu geworfen/.test(rulesHTML(normalize()))); assert.match(rulesHTML(normalize({ show: true })), /neu geworfen/);
});

test('Formular: jede Wahl kommt an und bleibt gültig', () => {
  let c = normalize();
  for (const [k, x, want] of [['dice', '3', 3], ['loss', 'daneben', 'daneben'], ['doubt', 'jeder', 'jeder'], ['show', '1', true], ['tips', '1', true], ['time', '60', 60], ['show', '', false]]) { c = applyInput(c, k, x); assert.equal(c[k], want, k); }
  assert.deepEqual(normalize(c), c);
  assert.deepEqual(applyInput(c, 'dice', '99'), { ...c, dice: 5 });
  const h = formHTML(normalize({ dice: 4 }));
  assert.match(h, /data-k="dice" data-v="4" class="on" aria-pressed="true"/);
  assert.equal(typeof settings.normalize, 'function');
});

test('Gebot einstellen: Start, plus, minus und Zahl wechseln bleiben immer erlaubt', () => {
  assert.deepEqual(startBid(null, 20), { n: 5, v: 2 });
  assert.deepEqual(startBid({ n: 5, v: 4 }, 20), { n: 6, v: 4 });
  assert.deepEqual(startBid({ n: 4, v: 6 }, 4), { n: 3, v: 1 });
  assert.equal(startBid({ n: 4, v: 1 }, 4), null);
  const cur = { n: 5, v: 4 };
  assert.deepEqual(stepBid(cur, { n: 6, v: 4 }, -1, 20), { n: 6, v: 4 });
  assert.deepEqual(stepBid(cur, { n: 6, v: 4 }, 1, 20), { n: 7, v: 4 });
  assert.deepEqual(stepBid(cur, { n: 20, v: 4 }, 1, 20), { n: 20, v: 4 });
  assert.deepEqual(faceBid(cur, { n: 6, v: 4 }, 5, 20), { n: 5, v: 5 });
  assert.deepEqual(faceBid(cur, { n: 8, v: 4 }, 5, 20), { n: 7, v: 5 });
  assert.deepEqual(faceBid(cur, { n: 8, v: 4 }, 1, 20), { n: 3, v: 1 });
  assert.deepEqual(faceBid(null, { n: 5, v: 2 }, 1, 20), { n: 3, v: 1 });
  assert.equal(faceBid({ n: 4, v: 6 }, { n: 3, v: 1 }, 5, 4), null, 'geht nicht mehr');
});

test('Klassen des Tisches treffen keine allgemeinen Regeln der App (styles.css gilt überall)', () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const own = new Set([...read('../src/fuchs/ui.js').matchAll(/class="([^"$]+)/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean));
  assert.ok(own.has('mid') && own.has('tray'));
  const css = read('../styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const hit = [...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(',')).map((s) => (s.trim().match(/^\.([\w-]+)/) || [])[1]).filter((c) => own.has(c));
  assert.deepEqual([...new Set(hit)], ['die-box']); // der gemeinsame Würfel aus ui/dice.js
});
