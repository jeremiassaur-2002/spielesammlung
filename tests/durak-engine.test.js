import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, legalFor, waiting, stageOf, layable, RuleError, inPlay } from '../src/durak/engine.js';
import { deckIds, beats, cardName, suitOf, rankOf, lowRank } from '../src/durak/cards.js';
import { normalize, DEFAULTS, chips, problems } from '../src/durak/config.js';
import { makeRng, randInt } from '../src/rng.js';
import { c, cs, seed, game, setup, randomAction, checkCards } from './durak-helpers.js';

const act = (s, seat, t, x = {}) => applyAction(s, { t, seat, ...x });
const lay = (s, seat, cards) => act(s, seat, 'lay', { cards: cs(cards) });
const beat = (s, seat, card, on) => act(s, seat, 'beat', { card: c(card), on: c(on) });
const no = (fn, text) => assert.throws(fn, (e) => e instanceof RuleError && (!text || text.test(e.message)));
const has = (s, i, cards) => assert.deepEqual(s.hands[i].slice().sort((a, b) => a - b), cs(cards).sort((a, b) => a - b));

test('Karten: drei Decks, Namen und Stechen', () => {
  assert.equal(deckIds(24).length, 24); assert.equal(deckIds(36).length, 36); assert.equal(deckIds(52).length, 52);
  assert.equal(Math.min(...deckIds(24).map(rankOf)), 9);
  assert.equal(lowRank(36), 6);
  assert.equal(cardName(c('dB')), 'Karo-Bube');
  assert.ok(beats(c('dD'), c('dB'), 'h')); assert.ok(!beats(c('d10'), c('dB'), 'h'));
  assert.ok(beats(c('h6'), c('dA'), 'h')); assert.ok(!beats(c('sA'), c('d6'), 'h'));
  assert.ok(beats(c('h7'), c('h6'), 'h')); assert.ok(!beats(c('h6'), c('h7'), 'h'));
});

test('Geben: sechs Karten, offener Trumpf unten, der niedrigste Trumpf beginnt', () => {
  for (let k = 1; k < 40; k++) for (const deck of [24, 36, 52]) for (let n = 2; n <= 6; n++) {
    const s = game(n, { deck }, k);
    checkCards(s);
    const size = Math.min(6, Math.floor(deck / n));
    assert.ok(s.hands.every((h) => h.length === size));
    assert.equal(suitOf(s.up), s.trump);
    if (s.deck.length) assert.equal(s.deck[0], s.up); else assert.ok(s.hands[s.dealer].includes(s.up));
    const low = s.hands.map((h) => Math.min(99, ...h.filter((id) => suitOf(id) === s.trump)));
    if (Math.min(...low) < 99) assert.equal(s.att, low.indexOf(Math.min(...low)));
    assert.equal(s.def, (s.att + 1) % n);
    assert.equal(stageOf(s), 'lead');
    assert.deepEqual(waiting(s), [s.att]);
  }
});

test('Angriff geschlagen: Der Verteidiger greift als Nächster an, gezogen wird in der richtigen Reihenfolge', () => {
  let s = setup(['d7 cK', 'dB s8', 's9 sD'], { deck: 'c6 c7 c8 c9 c10 cB cD dA h6' });
  s.size = 2;
  s = lay(s, 0, 'd7');
  assert.equal(stageOf(s), 'beat');
  no(() => beat(s, 1, 's8', 'd7'), /schlägt nicht/);
  no(() => beat(s, 2, 'sD', 'd7'), /nicht angegriffen/);
  s = beat(s, 1, 'dB', 'd7');
  assert.deepEqual(waiting(s), [0, 2]);
  s = act(s, 2, 'done');
  assert.equal(s.table.length, 1);
  no(() => act(s, 2, 'done'), /schon fertig/);
  s = act(s, 0, 'done');
  assert.equal(s.att, 1); assert.equal(s.def, 2);
  has(s, 0, 'cK c6'); has(s, 1, 's8 c7');
  assert.ok(s.gone.includes(c('d7')) && s.gone.includes(c('dB')));
  checkCards(s);
});

test('Nachlegen: nur Werte vom Tisch, und jede neue Karte öffnet das Nachlegen für alle wieder', () => {
  let s = setup(['d7 c7 cK', 'dB s8 h9 hK', 's7 sB sD'], { deck: 'c6 c8 h6' });
  s = lay(s, 0, 'd7');
  assert.deepEqual(layable(s, 2), cs('s7'));
  s = beat(s, 1, 'dB', 'd7');
  assert.deepEqual(layable(s, 2), cs('s7 sB'));
  no(() => lay(s, 2, 'sD'), /Nachlegen geht nur/);
  no(() => lay(s, 1, 's8'), /verteidigst/);
  s = act(s, 0, 'done');
  s = lay(s, 2, 'sB');
  assert.deepEqual(s.done, [false, false, false]);
  no(() => act(s, 0, 'done'), /Noch ist nicht alles geschlagen/);
  s = beat(s, 1, 'h9', 'sB');
  assert.deepEqual(waiting(s), [0, 2]);
});

test('Nachlegen durch die anderen ist abschaltbar', () => {
  let s = setup(['d7 c7', 'dB s8 hK', 's7 sB'], { deck: 'c6 c8 h6', cfg: { others: false } });
  s = beat(lay(s, 0, 'd7'), 1, 'dB', 'd7');
  assert.deepEqual(waiting(s), [0]);
  assert.deepEqual(legalFor(s, 2).lay, []);
  no(() => lay(s, 2, 'sB'), /Nachlegen darf nur der Angreifer/);
  no(() => act(s, 2, 'done'));
  s = act(s, 0, 'done');
  assert.equal(s.att, 1);
});

test('Höchstens sechs Angriffskarten und nie mehr, als der Verteidiger zu Beginn hatte', () => {
  let s = setup(['d7 c7 s7 h7', 'd8 c8', 's9 sD'], { deck: 'c6 cK c9 h6' });
  s.size = 2;
  no(() => lay(s, 0, 'd7 c7 s7'), /So viele/);
  s = lay(s, 0, 'd7 c7');
  assert.deepEqual(layable(s, 0), []);
  s = beat(beat(s, 1, 'd8', 'd7'), 1, 'c8', 'c7');
  assert.equal(s.att, 1, 'voll: Der Angriff endet von selbst');
  assert.equal(s.table.length, 0);
});

test('Aufnehmen: Die anderen dürfen noch nachlegen, dann ist der Übernächste dran', () => {
  let s = setup(['d7 c7 cK', 's8 s9 sA', 's7 sB sD'], { deck: 'c6 c8 c9 h6' });
  s.size = 3;
  s = act(lay(s, 0, 'd7'), 1, 'take');
  no(() => beat(s, 1, 's8', 'd7'), /nimmst schon auf/);
  assert.deepEqual(waiting(s), [0, 2]);
  s = act(lay(s, 0, 'c7'), 2, 'done');
  s = act(s, 0, 'done');
  has(s, 1, 's8 s9 sA d7 c7');
  assert.deepEqual(s.known[1], cs('d7 c7'));
  assert.equal(s.att, 2); assert.equal(s.def, 0);
  has(s, 0, 'cK c6 c8');
  checkCards(s);
});

test('Mehrere gleiche Karten eröffnen, verschiedene nicht; fremde und doppelte Karten nie', () => {
  const s = setup(['d7 c7 cK', 's8 s9 sA'], { deck: 'h6' });
  no(() => lay(s, 0, 'd7 cK'), /gleichen Wert/);
  no(() => lay(s, 0, 's8'), /hast du nicht/);
  no(() => lay(s, 0, 'd7 d7'), /hast du nicht/);
  no(() => lay(s, 0, ''), /Wähl/);
  no(() => lay(s, 1, 's8'), /greifst gerade nicht an/);
  no(() => act(s, 0, 'done')); no(() => act(s, 0, 'take')); no(() => act(s, 9, 'done')); no(() => act(s, 0, 'quatsch')); no(() => act(s, 0, 'next', { seed: seed(1) }), /läuft noch/);
  assert.equal(lay(s, 0, 'd7 c7').table.length, 2);
});

test('Weiterschieben: zuschaltbar, nur solange nichts geschlagen ist und der Nächste genug Karten hat', () => {
  const H = ['d7 cK', 'c7 s7 dA d8', 'd9 sB sD'];
  let s = lay(setup(H, { deck: 'h6' }), 0, 'd7');
  no(() => act(s, 1, 'shift', { cards: cs('c7') }), /Weiterschieben/);
  s = lay(setup(H, { deck: 'h6', cfg: { shift: true } }), 0, 'd7');
  assert.deepEqual(legalFor(s, 1).shift, cs('c7 s7'));
  no(() => act(s, 1, 'shift', { cards: cs('dA') }), /Weiterschieben/);
  no(() => act(beat(s, 1, 'd8', 'd7'), 1, 'shift', { cards: cs('c7') }));
  let t = act(s, 1, 'shift', { cards: cs('c7 s7') });
  assert.equal(t.att, 1); assert.equal(t.def, 2); assert.equal(t.limit, 3); assert.equal(t.origin, 0);
  assert.deepEqual(waiting(t), [2]);
  // Der Nächste hat nur eine Karte: zwei könnte er nie schlagen.
  s = lay(setup(['d7 cK', 'c7 dA', 'd9'], { cfg: { shift: true } }), 0, 'd7');
  assert.deepEqual(legalFor(s, 1).shift, []);
  no(() => act(s, 1, 'shift', { cards: cs('c7') }));
  // Zu zweit geht der Angriff zurück an den Angreifer.
  s = lay(setup(['d7 cK c9', 'c7 dA'], { deck: 'h6', cfg: { shift: true } }), 0, 'd7');
  t = act(s, 1, 'shift', { cards: cs('c7') });
  assert.equal(t.att, 1); assert.equal(t.def, 0);
});

test('Trumpftausch: zuschaltbar, nur mit der eigenen niedrigsten Trumpfkarte', () => {
  const H = ['h6 cK', 'c7 dA'];
  no(() => act(setup(H, { deck: 'c9 hA' }), 0, 'swap'), /Tauschen/);
  let s = setup(H, { deck: 'c9 hA', cfg: { swap: true } });
  assert.ok(legalFor(s, 0).swap); assert.ok(!legalFor(s, 1).swap);
  s = act(s, 0, 'swap');
  has(s, 0, 'hA cK'); assert.equal(s.up, c('h6')); assert.equal(s.deck[0], c('h6'));
  no(() => act(s, 0, 'swap'));
  checkCards(s);
  s = setup(H, { deck: 'c9 hA', cfg: { swap: true } });
  s.picked.push(c('h6'));
  no(() => act(s, 0, 'swap'), /Tauschen/);
});

test('Ende: Wer noch Karten hat, ist der Durak; sind alle leer, gibt es keinen', () => {
  let s = lay(setup(['d7', 'd8 cK']), 0, 'd7');
  s = beat(s, 1, 'd8', 'd7');
  assert.equal(s.phase, 'end'); assert.deepEqual(s.result, { durak: 1 }); assert.deepEqual(s.fools, [0, 1]);
  assert.deepEqual(waiting(s), []); assert.deepEqual(legalFor(s, 1).lay, []);
  no(() => act(s, 0, 'done'), /vorbei/);
  s = beat(lay(setup(['d7', 'd8']), 0, 'd7'), 1, 'd8', 'd7');
  assert.deepEqual(s.result, { durak: null }); assert.deepEqual(s.fools, [0, 0]); assert.equal(s.last, null);
  // Zu dritt: Der Angreifer ist fertig, die anderen spielen weiter.
  s = beat(lay(setup(['d7', 'd8 cK', 's9 sD']), 0, 'd7'), 1, 'd8', 'd7');
  s = act(s, 2, 'done');
  assert.ok(!inPlay(s, 0)); assert.equal(s.att, 1); assert.equal(s.def, 2);
});

test('Nächste Runde: Wer beginnt, ist einstellbar; nach einem Unentschieden gibt der letzte Durak noch einmal', () => {
  const after = (start, last) => { const s = game(4, { start }); s.phase = 'end'; s.last = last; return applyAction(s, { t: 'next', seed: seed(9) }); };
  assert.equal(after('links', 2).att, 3); assert.equal(after('links', 2).dealer, 2);
  assert.equal(after('durak', 2).att, 1); assert.equal(after('durak', 2).def, 2);
  const s = after('trumpf', 2);
  const low = s.hands.map((h) => Math.min(99, ...h.filter((id) => suitOf(id) === s.trump)));
  assert.equal(s.att, low.indexOf(Math.min(...low)));
  assert.equal(s.round, 2);
});

test('Partie bis zur eingestellten Zahl, danach beginnt die Zählung neu', () => {
  let s = setup(['d7', 'd8 cK'], { cfg: { until: 3 } });
  s.fools = [1, 2];
  s = beat(lay(s, 0, 'd7'), 1, 'd8', 'd7');
  assert.ok(s.final); assert.deepEqual(s.fools, [1, 3]);
  s = applyAction(s, { t: 'next', seed: seed(3) });
  assert.deepEqual(s.fools, [0, 0]); assert.equal(s.round, 1); assert.ok(!s.final);
});

test('applyAction lässt den alten Stand unberührt; „fertig“ allein ist kein neuer Stand', () => {
  let s = lay(setup(['d7 c7', 'd8 cK sK', 's9 sD'], { deck: 'h6' }), 0, 'd7');
  s = beat(s, 1, 'd8', 'd7');
  const text = JSON.stringify(s);
  const t = act(s, 2, 'done');
  assert.equal(JSON.stringify(s), text);
  assert.equal(t.seq, s.seq);
  assert.ok(act(t, 0, 'done').seq > t.seq);
});

test('Zufällige Partien enden immer, und keine Karte geht verloren', () => {
  const r0 = makeRng(5); const r = (n) => randInt(r0, n);
  for (let k = 0; k < 400; k++) {
    const n = 2 + r(5);
    let s = game(n, { deck: [24, 36, 52][r(3)], shift: !!r(2), others: !!r(2), swap: !!r(2), start: ['links', 'durak', 'trumpf'][r(3)] }, k + 1);
    for (let round = 0; round < 2; round++) {
      let steps = 0;
      while (s.phase !== 'end') {
        s = applyAction(s, randomAction(s, r));
        checkCards(s);
        assert.ok(s.table.length <= Math.min(6, s.limit));
        assert.ok(s.table.filter((p) => p.d === null).length <= s.hands[s.def].length || s.taking || s.phase === 'end');
        assert.ok(++steps < 6000, 'endet nicht');
      }
      const left = s.hands.map((h, i) => (h.length ? i : -1)).filter((i) => i >= 0);
      assert.deepEqual(left, s.result.durak === null ? [] : [s.result.durak]);
      s = applyAction(s, { t: 'next', seed: seed(k + 77) });
    }
  }
});

test('Einstellungen: Unsinn wird zum Standard, Texte passen', () => {
  for (const junk of [null, 5, 'x', [], { deck: 32, shift: 1, start: '__proto__', until: '3', timer: -1 }]) assert.deepEqual(normalize(junk), DEFAULTS);
  assert.deepEqual(normalize({ deck: 24, shift: true, others: false }), { ...DEFAULTS, deck: 24, shift: true, others: false });
  assert.equal(DEFAULTS.deck, 36); assert.equal(DEFAULTS.shift, false); assert.equal(DEFAULTS.others, true); assert.equal(DEFAULTS.swap, false); assert.equal(DEFAULTS.start, 'links');
  assert.ok(chips({ shift: true }).includes('Weiterschieben'));
  assert.equal(problems({}, 1).length, 1); assert.equal(problems({}, 6).length, 0); assert.equal(problems({}, 7).length, 1);
});
