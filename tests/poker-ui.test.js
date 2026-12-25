import test from 'node:test';
import assert from 'node:assert/strict';
import { seatBox, seatPoints, tableGeo } from '../src/ui/tisch.js';
import { place, cardAt, seatBoxes } from '../src/poker/layout.js';
import { settings, applyInput, formHTML } from '../src/poker/settings.js';
import { normalize } from '../src/poker/config.js';
import { actText, resultLines, rulesHTML } from '../src/poker/text.js';
import { makeRules, patient, valid } from '../src/poker/rules.js';
import { rules, setup, moves, run, table, dice } from './poker-helpers.js';

const NAMES = ['Ich', 'Anna', 'Ben', 'Clara', 'Emil', 'Rike', 'Gus', 'Lore'];
const name = (i) => NAMES[i];
const hit = (a, b, gap = 0) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;

// Größe des Tischfelds auf kleinen Handys, normalen Handys, quer und am Rechner.
const SIZES = [[320, 236], [360, 330], [375, 360], [360, 460], [390, 464], [412, 560], [430, 600], [485, 300], [768, 600], [1280, 440]];

test('Tischkarten verdecken nie ein Schild und bleiben im Bild', () => {
  for (const [W, H] of SIZES) for (let others = 1; others <= 8; others++) {
    const box = seatBox(others, W, H); const full = !box.small && others > 4; const where = `${W}×${H}, ${others} Mitspieler`;
    const boxes = seatBoxes(seatPoints(others, W, H), box, W, full);
    const L = place(W, H, tableGeo(W, H, box.h), boxes, W > 700 ? 84 : 62);
    assert.ok(L.cw >= 22, `${where}: Karten nur ${L.cw} breit`);
    for (let i = 0; i < 5; i++) {
      const p = cardAt(L, i, W); const c = { x0: p.x, x1: p.x + L.cw, y0: p.y, y1: p.y + L.cw * 1.44 };
      assert.ok(c.x0 >= 0 && c.x1 <= W && c.y0 >= 0 && c.y1 <= H, `${where}: Karte ${i} ragt hinaus`);
      boxes.forEach((b, k) => assert.ok(!hit(c, { ...b, y0: b.y1 - 20 - box.h, y1: b.y1 - 20 }), `${where}: Karte ${i} verdeckt Schild ${k}`));
    }
    // Aufgedeckte Karten an engen Tischen stoßen an kein anderes Schild und nicht aneinander.
    // Acht rundum sieht nur, wer zuschaut: Dort darf es auf dem kleinsten Handy ein wenig enger sein.
    if (box.small) {
      const gap = others === 8 ? -8 : 0;
      const tile = (b) => ({ x0: b.tile.x - 33, x1: b.tile.x + 33, y0: b.tile.y - 14, y1: b.tile.y + 14 });
      boxes.forEach((a, i) => boxes.forEach((b, k) => { if (i !== k) assert.ok(!hit(tile(a), { ...b, y0: b.y1 - 20 - box.h, y1: b.y1 - 20 }, gap) && !hit(tile(a), tile(b), gap), `${where}: Karten von ${i} stoßen an ${k}`); }));
    }
  }
});

test('Einstellungen: jeder Knopf wirkt, Unsinn fällt auf den Vorschlag zurück', () => {
  let c = normalize(undefined); const keys = Object.keys(c);
  for (const [k, v] of [['end', '30'], ['stack', '500'], ['step', '0'], ['buy', '3'], ['deck', '36'], ['timer', '40']]) { c = applyInput(c, k, v); assert.equal(c[k], Number(v)); }
  c = applyInput(c, 'help', '1'); assert.equal(c.help, true);
  assert.equal(applyInput(c, 'help', '1').help, false);
  assert.deepEqual(settings.chips(c), ['30 Minuten', '500 Chips', 'Einsätze bleiben gleich', '3-mal nachkaufen', '36 Karten', 'Blatt ansagen', '40 s Zugzeit']);
  assert.deepEqual(settings.chips(), ['Bis einer alles hat', '1000 Chips', 'Einsätze steigen alle 10 Hände']);
  assert.deepEqual(normalize({ end: 7, stack: -1, step: '<b>', buy: 99, deck: 12, timer: 1e9, help: 'ja', extra: 1 }), normalize({}));
  for (const m of formHTML(c).matchAll(/data-k="(\w+)" data-v="(\w+)"/g)) assert.ok(keys.includes(m[1]));
});

test('Ausgang der Hand in Worten', () => {
  const done = (s, me) => rules.view(run(s), me);
  // Alle passen
  const a = rules.view(moves(setup([1000, 1000, 1000]), 'pass', 'pass'), 0); const w = a.res.pots[0].win[0];
  assert.deepEqual(resultLines(a, name), [`${name(w)} gewinnt ${a.res.pots[0].amount}`, 'Alle anderen haben gepasst.']);
  // Ein Sieger über mehrere Töpfe: eine Summe
  const b = done(moves(setup([100, 300, 1000], { cards: ['k9 r4', 'hA kA', 'hK pD'], board: 'h2 p3 k7 r10 pB' }), 'hoch 100', 'hoch 300', 'mit'), 1);
  assert.deepEqual(resultLines(b, name), ['Du gewinnst 700', 'mit Paar Asse']);
  // Kleinster Stapel gewinnt nur den Haupttopf
  const c = done(moves(setup([100, 300, 1000], { cards: ['hA kA', 'hK kK', 'k9 r4'], board: 'h2 p3 k7 r10 pB' }), 'hoch 100', 'hoch 300', 'mit'), 1);
  assert.deepEqual(resultLines(c, name), ['Haupttopf 300: Ich', 'Nebentopf 400: du']);
  // Geteilt
  const d = done(moves(setup([500, 500], { cards: ['hA k9', 'pA r9'], board: 'h2 p3 k7 r10 pB' }), 'hoch 500', 'mit'), 0);
  assert.deepEqual(resultLines(d, name), ['Du und Anna teilt 1000', 'mit höchster Karte Ass']);
});

test('Schilder sagen, was jemand getan hat', () => {
  const s = setup([1000, 1000, 1000, 1000]); const t = (i) => actText(rules.view(s, 0), i);
  const { small: sb, big: bb } = rules.view(s, 0); assert.equal(t(sb), 'kleiner Einsatz'); assert.equal(t(bb), 'großer Einsatz');
  const p = s.turn; moves(s, 'hoch 60'); assert.equal(t(p), 'erhöht auf 60');
  const q = s.turn; moves(s, 'pass'); assert.equal(t(q), 'gepasst');
  const r = s.turn; moves(s, 'mit'); assert.equal(t(r), 'geht mit');
  moves(s, 'pass'); run(s); const x = s.turn; moves(s, 'hoch 40'); assert.equal(t(x), 'setzt 40');
  const y = s.turn; moves(s, `hoch ${s.chips[y] + s.bet[y]}`); assert.equal(t(y), 'setzt alles');
});

test('Regeltext passt zu den Einstellungen', () => {
  assert.match(rulesHTML(normalize({ end: 30, buy: 3 })), /Nach 30 Minuten.*3-mal neue 1000 Chips.*abgezogen/s);
  assert.match(rulesHTML(normalize({})), /Wer alle Chips hat, gewinnt.*ist raus/s);
  const at = (deck) => { const h = rulesHTML(normalize({ deck })); return h.indexOf('<b>Flush</b>') < h.indexOf('<b>Full House</b>'); };
  assert.equal(at(36), true); assert.equal(at(52), false);
});

test('Läuft einem Menschen die Zeit ab, wird nur geschoben oder gepasst', () => {
  const away = new Set(); const r = patient(makeRules(), (i) => away.has(i)); const rnd = dice(4);
  const s = table(3, {}, { bots: [false, false, true] });
  for (let k = 0; k < 40 && s.phase === 'spiel'; k++) {
    const i = s.turn; const v = r.view(s, i); const a = r.bot(v, 'schwer', rnd);
    if (i !== 2) assert.deepEqual(a, v.opt.call ? { t: 'pass' } : { t: 'schieb' });
    r.act(s, i, a, dice());
  }
  // Ist der Mensch weg, spielt ein Computer richtig für ihn.
  away.add(0); let other = 0;
  for (let seed = 1; seed < 12; seed++) { const g = table(2, {}, { seed }); while (g.turn !== 0) moves(g, 'mit'); const v = r.view(g, 0); const a = r.bot(v, 'schwer', dice(seed)); if (a.t !== 'pass' && a.t !== 'schieb') other++; }
  assert.ok(other > 2);
});

test('Eine verfälschte Sicht wird nicht gezeichnet', () => {
  const s = setup([1000, 1000, 1000]); moves(s, 'mit'); const good = () => JSON.parse(JSON.stringify(rules.view(s, 0)));
  assert.equal(valid(good()), true);
  const evil = '<img src=x onerror=alert(1)>';
  for (const f of [(v) => { v.chips[1] = evil; }, (v) => { v.bet[0] = evil; }, (v) => { v.bb = evil; }, (v) => { v.board = [evil]; }, (v) => { v.mine = [evil, 'hA']; }, (v) => { v.acts[0][1] = evil; }, (v) => { v.phase = evil; }, (v) => { v.pot = evil; }, (v) => { v.shown[1] = [evil, evil]; }, (v) => { v.cfg.stack = evil; }, (v) => { v.opt = { call: evil }; }]) {
    const v = good(); f(v); assert.equal(valid(v), false, String(f));
  }
});
