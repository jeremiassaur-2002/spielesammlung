// Spielwerte, Überreizen, Turnierzählung und Ramsch. Beispiele aus der Internationalen Skatordnung sind genannt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REIZ, abrechnen, mindestens, naechster, ramsch, spitzen, stufen, verteilen } from '../src/skat/wertung.js';
import { DECK, erlaubt, schlaegt, sieger, sortiert, summe } from '../src/skat/spiel.js';
import { cards } from './skat-helpers.js';

const spiel = (art, o = {}) => ({ art, hand: false, ouvert: false, schneider: false, schwarz: false, ...o });
const MIT2 = cards('kB pB rB kA k10 kK k7 hA h10 p9 r7 r8'); // mit 2
const calc = (o) => abrechnen({ cards: MIT2, sp: spiel('k'), augen: 70, stiche: 6, reiz: 18, ...o });

test('Karten: 120 Augen, Rangfolge im Farbspiel, Grand und Null', () => {
  assert.equal(DECK.length, 32); assert.equal(summe(DECK), 120);
  const order = (art, t) => { const c = cards(t); for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { assert.ok(schlaegt(c[i], c[j], art), `${art}: ${c[i]} schlägt ${c[j]}`); assert.ok(!schlaegt(c[j], c[i], art)); } };
  order('h', 'kB pB hB rB hA h10 hK hD h9 h8 h7'); order('h', 'pA p10 pK pD p9 p8 p7');
  order('grand', 'kB pB hB rB hA h10 hK'); order('null', 'hA hK hD hB h10 h9 h8 h7');
  assert.ok(schlaegt('h7', 'pA', 'h')); assert.ok(!schlaegt('h7', 'pA', 'grand')); assert.ok(!schlaegt('hA', 'p7', 'null'));
  assert.equal(sieger(['p10', 'hA', 'pA'], 'grand'), 2); assert.equal(sieger(['pA', 'h7', 'rB'], 'h'), 2); assert.equal(sieger(['p7', 'hA', 'kB'], 'null'), 0);
});

test('Bedienen: Buben gehören zum Trumpf, bei Null zu ihrer Farbe', () => {
  const hand = cards('hB h7 pA p9');
  assert.deepEqual(erlaubt(hand, 'hA', 'p'), ['h7']); assert.deepEqual(erlaubt(hand, 'p7', 'p'), ['hB', 'pA', 'p9']);
  assert.deepEqual(erlaubt(hand, 'kB', 'grand'), ['hB']); assert.deepEqual(erlaubt(hand, 'hA', 'null'), ['hB', 'h7']);
  assert.deepEqual(erlaubt(hand, 'k7', 'p'), hand); assert.deepEqual(erlaubt(hand, null, 'p'), hand);
});

test('Sortieren: Trumpf steht links', () => {
  assert.deepEqual(sortiert(cards('h7 kB pA hA rB p7 kK'), 'h'), cards('kB rB hA h7 kK pA p7'));
  assert.deepEqual(sortiert(cards('h7 kB kA kK'), 'null'), cards('kA kK kB h7'));
});

test('Spitzen: mit und ohne, bis alle elf Trümpfe', () => {
  const t = (c, art) => { const x = spitzen(cards(c), art); return `${x.mit ? 'mit' : 'ohne'} ${x.n}`; };
  assert.equal(t('kB', 'grand'), 'mit 1'); assert.equal(t('pB', 'grand'), 'ohne 1'); assert.equal(t('kB hB', 'k'), 'mit 1');
  assert.equal(t('kB pB hB rB', 'grand'), 'mit 4'); assert.equal(t('kB pB hB rB kA k10 kD', 'k'), 'mit 6');
  assert.equal(t('hA h10', 'h'), 'ohne 4'); assert.equal(t('hK hD', 'h'), 'ohne 6'); assert.equal(t('pA', 'h'), 'ohne 11'); assert.equal(t('pA', 'grand'), 'ohne 4');
  assert.equal(t('kB pB hB rB hA h10 hK hD h9 h8 h7', 'h'), 'mit 11');
});

test('Reizwerte: alle offiziellen Zahlen, 18 bis 264', () => {
  assert.deepEqual(REIZ, [18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60, 63, 66, 70, 72, 77, 80, 81, 84, 88, 90, 96, 99, 100, 108, 110, 117, 120, 121, 126, 130, 132, 135, 140, 143, 144, 150, 153, 154, 156, 160, 162, 165, 168, 170, 176, 180, 187, 192, 198, 204, 216, 240, 264]);
  assert.equal(naechster(0), 18); assert.equal(naechster(18), 20); assert.equal(naechster(264), null);
});

test('Spielwerte ohne Überreizen', () => {
  assert.deepEqual([calc({}).wert, calc({}).punkte, calc({}).won], [36, 36, true]);
  assert.equal(calc({ augen: 90, stiche: 9 }).wert, 48, 'Schneider'); assert.equal(calc({ augen: 89 }).wert, 36);
  assert.equal(calc({ augen: 120, stiche: 10 }).wert, 60, 'schwarz'); assert.equal(calc({ augen: 120, stiche: 9 }).wert, 48, 'Stich ohne Augen ist nicht schwarz');
  assert.deepEqual([calc({ augen: 60 }).won, calc({ augen: 60 }).punkte], [false, -72]); assert.equal(calc({ augen: 61 }).won, true);
  assert.equal(calc({ augen: 31 }).punkte, -72); assert.equal(calc({ augen: 30 }).punkte, -96, 'selbst Schneider'); assert.equal(calc({ augen: 5, stiche: 0 }).punkte, -120, 'selbst schwarz');
  assert.equal(calc({ sp: spiel('grand') }).wert, 72); assert.equal(calc({ sp: spiel('k', { hand: true }) }).wert, 48);
  assert.equal(calc({ sp: spiel('k', { hand: true }), augen: 50 }).punkte, -96, 'verlorene Handspiele zählen doppelt');
});

test('Angesagt: erreicht, verfehlt und offen', () => {
  const h = spiel('k', { hand: true, schneider: true });
  assert.equal(calc({ sp: h, augen: 95, stiche: 9 }).wert, 72); // mit 2, Spiel 3, Hand 4, Schneider 5, angesagt 6
  assert.deepEqual([calc({ sp: h, augen: 89 }).won, calc({ sp: h, augen: 89 }).punkte, calc({ sp: h, augen: 89 }).warum], [false, -144, 'schneider']);
  assert.equal(calc({ sp: h, augen: 120, stiche: 10 }).wert, 84);
  const w = { ...h, schwarz: true };
  assert.equal(calc({ sp: w, augen: 120, stiche: 10 }).wert, 96); assert.deepEqual([calc({ sp: w, augen: 110, stiche: 9 }).punkte, calc({ sp: w, augen: 0, stiche: 0 }).punkte, calc({ sp: w, augen: 9, stiche: 1 }).warum], [-192, -192, 'schwarz']);
  // Beispiel der Skatordnung 2.5.8: Kreuz offen mit zwei = 9 × 12 = 108
  assert.equal(calc({ sp: { ...w, ouvert: true }, augen: 120, stiche: 10 }).wert, 108);
  // Höchster Grand: mit 4, offen = 11 × 24 = 264
  assert.equal(abrechnen({ cards: cards('kB pB hB rB kA k10 kK kD pA p10 hA rA'), sp: spiel('grand', { hand: true, schneider: true, schwarz: true, ouvert: true }), augen: 120, stiche: 10, reiz: 18 }).wert, 264);
  assert.equal(stufen(cards('kB pB hB rB kA k10 kK kD k9 k8 k7 hA'), { ...w, ouvert: true }).reduce((a, x) => a + x[1], 0), 18);
});

test('Überreizt: nächstes Vielfaches, immer verloren, doppelt', () => {
  const over = calc({ reiz: 40, sp: spiel('k') }); // Wert 36
  assert.deepEqual([over.won, over.ueber, over.wert, over.punkte, over.warum], [false, true, 48, -96, 'ueber']);
  // Beispiel der Skatordnung: Herz, gereizt 30 mit Wert 20, verloren 60
  const herz = cards('kB h10 hK hD h9 h8 kA k10 pA p10 r7 r8');
  assert.equal(abrechnen({ cards: herz, sp: spiel('h'), augen: 80, stiche: 7, reiz: 30 }).punkte, -60);
  // Schneider rettet: Wert 48 reicht für 48
  assert.deepEqual([calc({ reiz: 48, augen: 90 }).won, calc({ reiz: 48, augen: 89 }).punkte], [true, -96]);
  // Selbst Schneider verloren und trotzdem überreizt: erst das nächste Vielfache über dem Gebot
  assert.equal(calc({ reiz: 50, augen: 20 }).punkte, -120); assert.equal(calc({ reiz: 44, augen: 20 }).punkte, -96);
  assert.equal(calc({ reiz: 60, sp: spiel('grand') }).won, true); assert.equal(calc({ reiz: 77, sp: spiel('grand') }).punkte, -192);
});

test('Null: feste Werte, kein Stich erlaubt', () => {
  const n = (o, stiche = 0) => abrechnen({ cards: MIT2, sp: spiel('null', o), augen: 0, stiche, reiz: 18 }).punkte;
  assert.deepEqual([n({}), n({ hand: true }), n({ ouvert: true }), n({ hand: true, ouvert: true })], [23, 35, 46, 59]);
  assert.deepEqual([n({}, 1), n({ hand: true, ouvert: true }, 1)], [-46, -118]);
});

test('Bis wohin man reizen darf', () => {
  assert.equal(mindestens(MIT2, spiel('k')), 36); assert.equal(mindestens(MIT2, spiel('r')), 27); assert.equal(mindestens(MIT2, spiel('grand', { hand: true })), 96);
  assert.equal(mindestens(MIT2, spiel('null', { hand: true })), 35); assert.equal(mindestens(cards('hB h7'), spiel('h')), 30);
});

test('Kontra, Re und Bock vervielfachen; Turnierzählung', () => {
  assert.equal(calc({ mal: 4 }).punkte, 144); assert.equal(calc({ mal: 2, augen: 50 }).punkte, -144);
  assert.deepEqual(verteilen(3, 1, calc({}), 'einfach'), [0, 36, 0]);
  assert.deepEqual(verteilen(3, 1, calc({}), 'turnier'), [0, 86, 0]);
  assert.deepEqual(verteilen(3, 1, calc({ augen: 50 }), 'turnier'), [40, -122, 40]);
  assert.deepEqual(verteilen(4, 0, calc({ augen: 50 }), 'turnier'), [-122, 30, 30, 30]);
});

test('Ramsch: meiste Augen verlieren, Jungfrau verdoppelt, Durchmarsch', () => {
  assert.deepEqual(ramsch(4, [0, 1, 2], [50, 40, 30, 0], [4, 3, 3, 0]).punkte, [-50, 0, 0, 0]);
  assert.deepEqual(ramsch(3, [0, 1, 2], [50, 50, 20], [4, 3, 3]).punkte, [-50, -50, 0]);
  const j = ramsch(3, [0, 1, 2], [70, 50, 0], [6, 4, 0]); assert.deepEqual([j.punkte, j.jungfern], [[-140, 0, 0], [2]]);
  assert.deepEqual(ramsch(3, [0, 1, 2], [0, 120, 0], [0, 10, 0], 2).punkte, [0, 240, 0]);
});
