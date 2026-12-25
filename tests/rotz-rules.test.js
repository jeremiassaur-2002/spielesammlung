import test from 'node:test';
import assert from 'node:assert/strict';
import { rules } from '../src/rotz/rules.js';
import { normalize, humorOf } from '../src/rotz/config.js';
import { sum, options, cleanName, lastTrick, winners, LOOKS } from '../src/rotz/grund.js';
import { cardOf, TRAITS } from '../src/rotz/karten.js';
import { RuleError, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const rnd = makeDice(makeRng(9));
const people = (n, bot = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot, lvl: 'mittel' }));
const act = (s, seat, a) => rules.act(s, seat, a, rnd);
const next = (s) => act(s, -1, { t: 'weiter' });
const no = (f, re) => assert.throws(f, (e) => e instanceof RuleError && (!re || re.test(e.message)));
const fresh = (n = 3, cfg = {}, seed = 1) => rules.create({ players: people(n), cfg, rnd: makeDice(makeRng(seed)) });
// Mitten im ersten Alter, Platz 0 ist dran, feste Hände und festes Ereignis.
function table(hands, { cfg = {}, event = 'h2t', seed = 1 } = {}) {
  const s = fresh(hands.length, { ...cfg, pick: 'zufall' }, seed);
  s.age = Number(event[1]); s.events = ['h0k', 'h1c', 'h2t', 'h3f'].map((x, a) => (a === s.age ? event : x));
  hands.forEach((_, i) => act(s, i, { t: 'los' }));
  s.start = 0; s.turn = 0;
  s.hands = hands.map((h) => h.split(' ').filter(Boolean));
  return s;
}
const play = (s, seat, c, to) => act(s, seat, { t: 'spiel', c, to });

test('Einstellungen: kaputte Werte fallen auf den Standard zurück, ein Humor ist immer an', () => {
  const std = { h: true, d: true, pick: 'selbst', rounds: 3, timer: 0 };
  for (const x of [null, undefined, 5, 'x', [], {}, { rounds: 99, timer: -1, pick: 'x', h: 'ja', d: 1 }]) assert.deepEqual(normalize(x), std);
  assert.deepEqual(humorOf(normalize({ h: false, d: false })), ['h']);
  assert.deepEqual(humorOf(normalize({ h: false })), ['d']);
  assert.deepEqual(humorOf(normalize({ d: false })), ['h']);
});

test('Taufe: jeder sucht Name und Gesicht aus, keines doppelt, danach geht es los', () => {
  const s = fresh(3);
  assert.equal(s.phase, 'taufe');
  assert.equal(new Set(s.kids.map((k) => k.look)).size, 3);
  assert.deepEqual(rules.turn(s), [0, 1, 2]);
  const want = s.kids[1].look; const mine = s.kids[0].look;
  act(s, 0, { t: 'los', name: '  Bruno\u202e  der\n Große und mehr ', look: want });
  assert.equal(s.kids[0].name, 'Bruno der Groß');
  assert.equal(s.kids[0].look, want);
  assert.equal(s.kids[1].look, mine, 'der Vorschlag wandert weiter');
  no(() => act(s, 1, { t: 'los', look: want }), /sieht schon/);
  no(() => act(s, 1, { t: 'los', name: ' \u200b ' }), /Namen/);
  for (const look of [-1, LOOKS, 1.5, '1', null]) no(() => act(s, 1, { t: 'los', look }), /Gesicht/);
  act(s, 1, { t: 'los' });
  act(s, 2, { t: 'los', name: '<b>x</b>' });
  assert.equal(s.phase, 'alter');
  assert.ok(s.hands.every((h) => h.length >= 4));
});

test('Zufällig verteilt: Die Taufe entfällt', () => {
  const s = fresh(4, { pick: 'zufall' });
  assert.equal(s.phase, 'alter');
  assert.equal(new Set(s.kids.map((k) => k.name)).size, 4);
});

test('Streich: zählt beim eigenen Kind, danach wird nachgezogen und der Nächste ist dran', () => {
  const s = table(['h2k0 h2c1 h2t0 noe-h1', 'h2k1 h2k2 h2k3 h2k4', 'h2c0 h2c2 h2c3 h2c4']);
  play(s, 0, 'h2k0', 0);
  assert.equal(s.phase, 'zeigen');
  assert.deepEqual(rules.turn(s), []);
  assert.equal(s.kids[0].v[0], 4);
  next(s);
  assert.equal(s.turn, 1);
  assert.equal(s.hands[0].length, 4);
  assert.ok(!s.hands[0].includes('h2k0'));
});

test('Brave Karte: Der Getroffene darf sich wehren, sonst zählt sie', () => {
  const hands = ['h2k5 h2k6 h2k7 h2c5', 'noe-h0 h2k1 h2k2 h2k3', 'h2c0 h2c1 h2c2 h2c3'];
  const s = table(hands);
  play(s, 0, 'h2k5', 1);
  assert.equal(s.phase, 'abwehr');
  assert.deepEqual(rules.turn(s), [1]);
  no(() => act(s, 2, { t: 'gut' }), /getroffene/);
  no(() => act(s, 0, { t: 'gut' }), /getroffene/);
  no(() => act(s, 1, { t: 'nein', c: 'h2k1' }), /nicht wehren/);
  no(() => act(s, 1, { t: 'nein', c: 'noe-h1' }), /hast du nicht/);
  no(() => play(s, 1, 'h2k1', 1));
  const t = structuredClone(s);
  act(s, 1, { t: 'nein', c: 'noe-h0' });
  assert.equal(sum(s.kids[1]), 0);
  assert.equal(s.play.out, 'noe');
  next(s);
  assert.equal(s.hands[1].length, 4, 'auch der Verteidiger zieht nach');
  assert.equal(s.turn, 1);
  act(t, 1, { t: 'gut' });
  assert.equal(t.kids[1].v[0], -4, 'unter null ist erlaubt');
});

test('Selber: Die Karte kommt zurück, und der andere darf sich wieder wehren', () => {
  const s = table(['h2k5 selber-h0', 'selber-h1 h2k1', 'h2c0']);
  play(s, 0, 'h2k5', 1);
  act(s, 1, { t: 'nein', c: 'selber-h1' });
  assert.deepEqual([s.phase, s.play.from, s.play.to], ['abwehr', 1, 0]);
  no(() => act(s, 1, { t: 'gut' }));
  act(s, 0, { t: 'nein', c: 'selber-h0' });
  act(s, 1, { t: 'gut' });
  assert.deepEqual(s.kids.map(sum), [0, -4, 0]);
  const k = table(['klau-hc', 'selber-h1', 'h2c0']);
  k.kids[0].v[1] = 5;
  play(k, 0, 'klau-hc', 1); act(k, 1, { t: 'nein', c: 'selber-h1' }); act(k, 0, { t: 'gut' });
  assert.deepEqual(k.kids.map((x) => x.v[1]), [2, 3, 0]);
});

test('Petze, Mitläufer und Klau', () => {
  const s = table(['petze-h0 mit-h0 klau-hk', 'h2k0', 'h2c0']);
  no(() => play(s, 0, 'petze-h0', 1), /nichts angestellt/);
  no(() => play(s, 0, 'mit-h0', 2), /nichts angestellt/);
  no(() => play(s, 0, 'klau-hk', 0), /anderen/);
  s.kids[1].v[0] = 7; s.kids[1].hist = [['h2k1', 3, 1, 2, 0], ['h2k0', 4, 1, 2, 0], ['h2k5', -4, 0, 2, 0]];
  const p = structuredClone(s); const m = structuredClone(s);
  play(p, 0, 'petze-h0', 1); act(p, 1, { t: 'gut' });
  assert.equal(p.kids[1].v[0], 3);
  assert.equal(lastTrick(p.kids[1])[0], 'h2k1', 'der gepetzte Streich zählt nicht mehr');
  play(m, 0, 'mit-h0', 1);
  assert.equal(m.phase, 'zeigen', 'Nachmachen schadet niemandem');
  assert.equal(m.kids[0].v[0], 4);
  assert.equal(m.kids[1].v[0], 7);
  play(s, 0, 'klau-hk', 1); act(s, 1, { t: 'gut' });
  assert.deepEqual(s.kids.map((x) => x.v[0]), [3, 4, 0]);
});

test('Sturmfrei: zwei Karten nacheinander, nachgezogen wird danach', () => {
  const s = table(['frei-h0 h2k0 h2c0 h2t0', 'h2k1', 'h2c1']);
  play(s, 0, 'frei-h0');
  next(s);
  assert.deepEqual([s.turn, s.plays, s.hands[0].length], [0, 2, 3]);
  play(s, 0, 'h2k0', 0); next(s);
  assert.deepEqual([s.turn, s.hands[0].length], [0, 2]);
  play(s, 0, 'h2c0', 0); next(s);
  assert.deepEqual([s.turn, s.hands[0].length], [1, 4]);
  assert.equal(sum(s.kids[0]), 8);
});

test('Ereignisse ändern die Karten: plus, streng, lieb, eine Karte mehr, ohne Abwehr', () => {
  const plus = table(['h2k0 h2c0', '', ''], { event: 'h2k' });
  play(plus, 0, 'h2k0', 0);
  assert.equal(plus.kids[0].v[0], 5);
  const streng = table(['h3k5', 'h3k0', ''], { event: 'h3f' });
  play(streng, 0, 'h3k5', 1); act(streng, 1, { t: 'gut' });
  assert.equal(streng.kids[1].v[0], -5);
  const lieb = table(['h2k7', 'h2k0', ''], { event: 'h2f' });
  play(lieb, 0, 'h2k7', 1); act(lieb, 1, { t: 'gut' });
  assert.equal(lieb.kids[1].v[0], -1);
  const hand = table(['h2k0 h2k1 h2k2 h2k3 h2k4', 'h2c0', 'h2c1'], { event: 'h2c' });
  play(hand, 0, 'h2k0', 0); next(hand);
  assert.equal(hand.hands[0].length, 5);
  const stumm = table(['h3k5', 'noe-h0', ''], { event: 'h3t' });
  play(stumm, 0, 'h3k5', 1);
  assert.equal(stumm.phase, 'zeigen');
  assert.equal(stumm.kids[1].v[0], -4);
});

test('Ende eines Alters: Urkunde für die Eigenschaft, Trostpunkte, danach neue Karten im nächsten Alter', () => {
  const s = table(['h2t0', 'h2t1', 'h2k5'], { event: 'h2t' });
  s.round = 3; s.moves = 2; s.turn = 2; s.start = 0;
  s.kids[0].v = [0, 0, 0, 4]; s.kids[1].v = [0, 0, 0, 4]; s.kids[2].v = [1, 0, 0, 0];
  play(s, 2, 'h2k5', 0); act(s, 0, { t: 'gut' });
  // Kind 0 hat jetzt 4 − 4 = 0 Punkte und ist damit das bravste.
  next(s);
  assert.equal(s.phase, 'urkunde');
  assert.deepEqual(s.award.seats, [0, 1]);
  assert.deepEqual(s.award.trost, [0]);
  assert.deepEqual(s.kids.map(sum), [8, 9, 1]);
  assert.deepEqual(rules.turn(s), [0, 1, 2]);
  act(s, 0, { t: 'los' }); act(s, 1, { t: 'los' }); act(s, 1, { t: 'los' });
  assert.equal(s.phase, 'urkunde');
  act(s, 2, { t: 'los' });
  assert.deepEqual([s.phase, s.age, s.round], ['alter', 3, 1]);
  assert.ok(s.hands.flat().every((c) => cardOf(c).age === undefined || cardOf(c).age === 3));
});

test('Keine Urkunde, wenn niemand im Plus ist', () => {
  const s = table(['h2k5', '', ''], { event: 'h2t' });
  Object.assign(s, { round: 3, moves: 2, turn: 0 });
  play(s, 0, 'h2k5', 1); act(s, 1, { t: 'gut' }); next(s);
  assert.deepEqual(s.award.seats, []);
});

test('Neue Karten holen kostet den Zug', () => {
  const s = table(['noe-h0 noe-h1 selber-h0 selber-h1', 'h2k0', 'h2c0']);
  assert.equal(options(s.kids, 0, s.hands[0]).length, 0);
  no(() => act(s, 1, { t: 'neu' }), /nicht dran/);
  act(s, 0, { t: 'neu' });
  assert.equal(s.turn, 1);
  assert.equal(s.hands[0].length, 4);
});

test('Schummeln geht nicht: fremde Karten, falscher Platz, kaputte Züge', () => {
  const s = table(['h2k0 noe-h0 h2k5', 'h2k1', 'h2c0']);
  const before = JSON.stringify(s);
  no(() => play(s, 1, 'h2k1', 1), /nicht dran/);
  no(() => play(s, 0, 'h2k1', 0), /hast du nicht/);
  no(() => play(s, 0, 'h9z9', 0));
  no(() => play(s, 0, ['h2k0'], 0));
  no(() => play(s, 0, 'noe-h0', 0), /wenn jemand/);
  no(() => play(s, 0, 'h2k5', 0), /anderen/);
  for (const to of [3, -1, 1.5, '1', null, undefined, {}]) no(() => play(s, 0, 'h2k0', to), /Kind/);
  no(() => act(s, 0, { t: 'weiter' }));
  no(() => act(s, 0, { t: 'los' }));
  no(() => act(s, 0, { t: 'gut' }));
  no(() => act(s, 0, { t: '__proto__' }));
  no(() => act(s, 7, { t: 'neu' }));
  no(() => act(s, null, { t: 'neu' }));
  assert.equal(JSON.stringify(s), before);
});

test('Sicht: fremde Karten, Stapel und kommende Ereignisse bleiben beim Spielleiter', () => {
  const s = fresh(3, { pick: 'zufall' });
  for (const i of [0, 1, 2]) act(s, i, { t: 'los' });
  for (const seat of [0, 1, 2, null]) {
    const v = rules.view(s, seat); const text = JSON.stringify(v);
    s.hands.forEach((h, i) => h.forEach((c) => assert.equal(text.includes(c), i === seat, `${c} bei ${seat}`)));
    for (const c of s.deck) assert.ok(!text.includes(c));
    s.events.forEach((e, a) => assert.equal(text.includes(`"${e}"`), a === s.age));
    assert.ok(rules.valid(JSON.parse(text)));
  }
  assert.equal(rules.view(fresh(3), 0).event, null);
});

test('Sicht und Bedenkzeit verraten nicht, ob jemand eine Abwehrkarte hat', () => {
  const a = table(['h2k5', 'noe-h0', '']); const b = table(['h2k5', 'h2k1', '']);
  for (const s of [a, b]) play(s, 0, 'h2k5', 1);
  assert.deepEqual(rules.view(a, 0), rules.view(b, 0));
  const t = (s) => { const r = makeDice(makeRng(4)); return Array.from({ length: 9 }, () => rules.think(s, 1, r)); };
  assert.deepEqual(t(a), t(b));
});

test('Namen: Steuerzeichen, Richtungstricks und Zeichenstapel fallen weg', () => {
  assert.equal(cleanName('A\u0000\u202eB\u200d'), 'AB');
  assert.equal(cleanName('Z' + '\u0301\u0301\u0301\u0301'.repeat(9)), 'Ź');
  assert.equal([...cleanName('😀'.repeat(50))].length, 14);
  for (const x of [null, 5, {}, [], '\n\t ']) assert.equal(cleanName(x), '');
});

test('Sieger: meiste Punkte, bei Gleichstand mehr Urkunden, Trostpunkte zählen nicht als Urkunde', () => {
  const k = (v, urk = []) => ({ v: [v, 0, 0, 0], urk });
  assert.deepEqual(winners([k(5), k(7), k(6)]), [1]);
  assert.deepEqual(winners([k(5, [[0, 'k', 5]]), k(10), k(3)]), [0]);
  assert.deepEqual(winners([k(7, [[0, '-', 3]]), k(10), k(3)]), [0, 1]);
  assert.deepEqual(winners([k(-5), k(-3), k(-3)]), [1, 2]);
});

test('Ganze Partien: Punkte stimmen immer mit dem Verlauf überein, keine Karte geht verloren', () => {
  for (let n = 3; n <= 6; n++) for (const cfg of [{}, { d: false, rounds: 4 }, { h: false, rounds: 2 }]) {
    const r = makeDice(makeRng(n * 7));
    const s = rules.create({ players: people(n, true), cfg: { ...cfg, pick: 'zufall' }, rnd: r });
    let size = s.deck.length + s.hands.flat().length; let turns = 0;
    while (!rules.over(s)) {
      const w = rules.turn(s);
      if (w.length) { if (s.phase === 'zug') turns++; rules.act(s, w[0], rules.bot(rules.view(s, w[0]), ['leicht', 'mittel', 'schwer'][w[0] % 3], r), r); } else rules.act(s, -1, { t: 'weiter' }, r);
      const all = [...s.deck, ...s.disc, ...s.hands.flat()];
      if (s.phase === 'alter') size = all.length;
      assert.equal(all.length, size); assert.equal(new Set(all).size, size);
      for (const k of s.kids) TRAITS.forEach((t, i) => assert.equal(k.v[i], k.hist.reduce((x, y) => x + (y[4] || cardOf(y[0]).t !== t ? 0 : y[1]), 0)));
    }
    assert.ok(turns >= n * 4 * normalize(cfg).rounds);
    assert.ok(JSON.stringify(rules.view(s, 0)).length < 9000);
  }
});
