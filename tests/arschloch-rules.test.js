import test from 'node:test';
import assert from 'node:assert/strict';
import { rules } from '../src/arschloch/rules.js';
import { beats, titleOf, power, sortCards, POINTS } from '../src/arschloch/grund.js';
import { normalize } from '../src/arschloch/config.js';
import { RuleError, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const people = (n, bot = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot, lvl: 'mittel' }));
const fresh = (n = 4, cfg = {}, seed = 1) => rules.create({ players: people(n), cfg, rnd: makeDice(makeRng(seed)) });
// Stand mit festen Händen, Platz turn kommt heraus.
const table = (hands, cfg = {}, turn = 0) => Object.assign(fresh(hands.length, cfg), { hands: hands.map((h) => h.split(' ').filter(Boolean)), turn, seen: [] });
const rnd = makeDice(makeRng(9));
const leg = (s, seat, cards) => rules.act(s, seat, { t: 'leg', cards: cards.split(' ') }, rnd);
const pass = (s, seat) => rules.act(s, seat, { t: 'pass' }, rnd);
const next = (s) => rules.act(s, -1, { t: 'weiter' }, rnd);
const no = (f, re) => assert.throws(f, (e) => e instanceof RuleError && (!re || re.test(e.message)));

test('Geben: alle Karten verteilt, Deck nach Spielerzahl, das niedrigste Karo beginnt', () => {
  for (let n = 3; n <= 8; n++) for (const two of [false, true]) {
    const s = fresh(n, { two }, n);
    const all = s.hands.flat();
    assert.equal(all.length, n <= 4 ? 32 : 52);
    assert.equal(new Set(all).size, all.length);
    const sizes = s.hands.map((h) => h.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.ok(s.hands[s.turn].includes(n <= 4 ? 'r7' : two ? 'r3' : 'r2'));
    assert.deepEqual(rules.turn(s), [s.turn]);
  }
  assert.equal(fresh(3, { deck: 52 }).hands.flat().length, 52);
  assert.equal(fresh(8, { deck: 32 }).hands.flat().length, 32);
});

test('Was worauf geht: gleiche Anzahl und höher, Bombe schlägt alles, nur eine höhere Bombe schlägt sie', () => {
  assert.ok(beats(5, 2, { p: 4, k: 2 }) && !beats(5, 1, { p: 4, k: 2 }) && !beats(5, 3, { p: 4, k: 2 }));
  assert.ok(!beats(4, 2, { p: 4, k: 2 }) && beats(4, 2, { p: 4, k: 2 }, true) && !beats(3, 2, { p: 4, k: 2 }, true));
  assert.ok(beats(0, 4, { p: 12, k: 1 }) && beats(0, 4, { p: 12, k: 3 }));
  assert.ok(beats(1, 4, { p: 0, k: 4 }) && !beats(0, 4, { p: 1, k: 4 }, true) && !beats(12, 1, { p: 0, k: 4 }));
  assert.ok(power('p2') < power('p3') && power('p2', true) > power('pA', true));
  assert.deepEqual(sortCards(['hA', 'k2', 'r9'], true), ['r9', 'hA', 'k2']);
});

test('Legen: nur eigene, gleiche, passende Karten und nur, wer dran ist', () => {
  const s = table(['r7 h7 k9', 'p8 k8 h9 r10', 'pA kA hA rA'], {}, 0);
  no(() => pass(s, 0), /herauskommt/);
  no(() => leg(s, 0, 'r7 k9'), /gleiche/);
  no(() => leg(s, 0, 'pA'), /hast du nicht/);
  no(() => leg(s, 0, 'r7 r7'));
  no(() => leg(s, 1, 'p8'), /nicht dran/);
  no(() => leg(s, 2, 'pA kA hA rA'), /nicht dran/); // Bombe nur, wenn man dran ist
  leg(s, 0, 'r7 h7');
  no(() => leg(s, 1, 'h9'), /genau 2/);
  leg(s, 1, 'p8 k8');
  leg(s, 2, 'pA kA hA rA');
  assert.equal(s.out[0], 2);
  assert.equal(s.turn, 0);
  no(() => leg(s, 0, 'k9'), /höhere Bombe/);
});

test('Ein Vierling dreht die Reihenfolge nicht um', () => {
  const s = table(['r7 h7 k7 p7 rK', 'p8 rA', 'p9 hA'], {}, 0);
  leg(s, 0, 'r7 h7 k7 p7'); pass(s, 1); pass(s, 2);
  assert.equal(s.trick.won, 0);
  next(s); // im echten Spiel nach kurzer Pause
  leg(s, 0, 'rK');
  assert.equal(s.turn, 1);
  leg(s, 1, 'rA');
});

test('Passen: raus bis zum Ende des Stichs, auf Wunsch darf man wieder einsteigen', () => {
  const hands = ['r7 hB kK', 'p8 kD hA', 'r9 rK k8'];
  const s = table(hands);
  leg(s, 0, 'r7'); pass(s, 1); leg(s, 2, 'r9'); leg(s, 0, 'hB');
  assert.equal(s.turn, 2, 'Platz 1 ist übersprungen');
  pass(s, 2);
  assert.equal(s.trick.won, 0);
  assert.deepEqual(rules.turn(s), []);
  assert.equal(rules.auto(s).a.t, 'weiter');
  const t = table(hands, { again: true });
  leg(t, 0, 'r7'); pass(t, 1); leg(t, 2, 'r9'); leg(t, 0, 'hB');
  assert.equal(t.turn, 1);
  leg(t, 1, 'kD'); pass(t, 2); pass(t, 0);
  assert.equal(t.trick.won, 1);
});

test('Gleich hoch legen: nur wenn eingestellt, dann setzt der Nächste aus', () => {
  const hands = ['r7 hB', 'p7 kD', 'r9 rK', 'k7 h8'];
  const s = table(hands);
  leg(s, 0, 'r7');
  no(() => leg(s, 1, 'p7'), /nicht hoch genug/);
  const t = table(hands, { equal: true });
  leg(t, 0, 'r7'); leg(t, 1, 'p7');
  assert.equal(t.turn, 3);
  assert.ok(t.evs.some((e) => e.t === 'aussetzen' && e.seat === 2));
  leg(t, 3, 'k7');
  assert.equal(t.turn, 1, 'Platz 0 setzt aus');
  const u = table(['r7 hB', 'p7 kD', ''], { equal: true }); // zu zweit: Wer gleich hoch legt, holt den Stich
  leg(u, 0, 'r7'); leg(u, 1, 'p7');
  assert.equal(u.trick.won, 1);
});

test('Ist der Gewinner des Stichs fertig, kommt der Nächste nach ihm heraus', () => {
  const s = table(['r7 h8', 'rA', 'p9 k9', 'h9 p7']);
  leg(s, 0, 'r7'); leg(s, 1, 'rA');
  assert.deepEqual(s.out, [1]);
  pass(s, 2); pass(s, 3); pass(s, 0);
  assert.equal(s.trick.won, 1);
  next(s);
  assert.equal(s.turn, 2);
  assert.equal(s.trick.plays.length, 0);
});

test('Titel und Punkte von 3 bis 8 Spielern', () => {
  const t = (n) => Array.from({ length: n }, (_, p) => titleOf(p, n)[0] + titleOf(p, n).length);
  assert.deepEqual(t(3), ['k6', 'b7', 'l7']);
  assert.deepEqual(t(4), ['k6', 'v4', 'v11', 'l7']);
  assert.deepEqual(t(6), ['k6', 'v4', 'b7', 'b7', 'v11', 'l7']);
  for (let n = 3; n <= 8; n++) assert.equal(Array.from({ length: n }, (_, p) => POINTS[titleOf(p, n)]).reduce((a, b) => a + b), 0);
});

const endRound = (cfg = {}) => { // Reihenfolge: 0 König, 1 Vize, 2 Vorletzter, 3 Letzter
  const s = table(['rA', 'rK', 'rD r8', 'rB r7'], cfg);
  leg(s, 0, 'rA'); pass(s, 1); pass(s, 2); pass(s, 3); next(s);
  leg(s, 1, 'rK'); pass(s, 2); pass(s, 3); next(s);
  leg(s, 2, 'rD'); pass(s, 3); next(s); leg(s, 2, 'r8');
  return s;
};

test('Rundenende, Tausch 2 und 1, danach beginnt der Letzte (oder der König)', () => {
  for (const start of ['letzter', 'koenig']) {
    const s = endRound({ start });
    assert.equal(s.phase, 'ende');
    assert.deepEqual(s.places, [0, 1, 2, 3]);
    assert.deepEqual(s.points, [2, 1, -1, -2]);
    no(() => rules.act(s, 1, { t: 'weiter' }, rnd));
    for (const i of [0, 1, 2]) rules.act(s, i, { t: 'bereit', r: 1 }, rnd);
    no(() => rules.act(s, 1, { t: 'bereit', r: 1 }, rnd));
    assert.equal(s.phase, 'ende');
    rules.act(s, 3, { t: 'bereit', r: 1 }, rnd);
    assert.equal(s.phase, 'tausch');
    assert.deepEqual(rules.turn(s), [0, 1]);
    assert.deepEqual(s.hands.map((h) => h.length), [10, 9, 7, 6]);
    const [big, small] = s.swap;
    assert.deepEqual([big.hi, big.lo, big.k, small.hi, small.lo, small.k], [0, 3, 2, 1, 2, 1]);
    const best = Math.max(...s.hands[3].map((c) => power(c)));
    assert.ok(big.gave.every((c) => power(c) >= best && s.hands[0].includes(c)), 'die zwei besten');
    no(() => rules.act(s, 3, { t: 'gib', cards: s.hands[3].slice(0, 2) }, rnd));
    no(() => rules.act(s, 0, { t: 'gib', cards: s.hands[0].slice(0, 1) }, rnd), /genau 2/);
    no(() => rules.act(s, 0, { t: 'gib', cards: s.hands[3].slice(0, 2) }, rnd));
    no(() => rules.act(s, 0, { t: 'leg', cards: s.hands[0].slice(0, 1) }, rnd));
    const one = s.hands[1][4]; const two = s.hands[0].slice(3, 5);
    rules.act(s, 1, { t: 'gib', cards: [one] }, rnd);
    assert.ok(s.hands[2].includes(one));
    rules.act(s, 0, { t: 'gib', cards: two }, rnd);
    assert.ok(two.every((c) => s.hands[3].includes(c)));
    assert.deepEqual(s.hands.map((h) => h.length), [8, 8, 8, 8]);
    assert.equal(s.phase, 'zeigen');
    next(s);
    assert.equal(s.phase, 'spiel');
    assert.equal(s.turn, start === 'koenig' ? 0 : 3);
  }
});

test('Zu dritt tauschen nur König und Letzter; nach der letzten Runde ist Schluss', () => {
  const s = table(['rA', 'rK r8', 'rB r7'], { rounds: 5 });
  leg(s, 0, 'rA'); pass(s, 1); pass(s, 2); next(s); leg(s, 1, 'rK'); pass(s, 2); next(s); leg(s, 1, 'r8');
  assert.equal(s.phase, 'ende');
  next(s);
  assert.equal(s.swap.length, 1);
  assert.deepEqual([s.swap[0].hi, s.swap[0].lo, s.swap[0].k], [0, 2, 2]);
  const t = endRound({ rounds: 5 });
  assert.ok(!rules.over(t));
  const u = Object.assign(table(['rA', 'rK', 'r7 r8'], { rounds: 5 }), { round: 5 });
  leg(u, 0, 'rA'); pass(u, 1); pass(u, 2); next(u); leg(u, 1, 'rK');
  assert.ok(rules.over(u));
  assert.equal(rules.auto(u), null);
  no(() => rules.act(u, -1, { t: 'weiter' }, rnd));
});

// Alle Karten, die irgendwo in einer Sicht vorkommen.
const cardsIn = (x) => new Set(JSON.stringify(x).match(/"[kphr](?:10|[2-9BDKA])"/g)?.map((c) => c.slice(1, -1)) || []);

test('Niemand sieht fremde Karten: in ganzen Partien steht in keiner Sicht eine Karte, die der Platz nicht kennen darf', async () => {
  for (const [n, cfg] of [[3, {}], [4, { deck: 52, equal: true }], [6, { again: true, two: true }], [8, { start: 'koenig' }]]) {
    const r = makeDice(makeRng(n));
    const s = rules.create({ players: people(n), cfg, rnd: r });
    for (let step = 0; step < 700; step++) {
      for (let seat = -1; seat < n; seat++) {
        const v = rules.view(s, seat < 0 ? null : seat);
        const may = new Set([...s.seen, ...(s.first ? [s.first.card] : []), ...s.trick.plays.flatMap((x) => x.cards), ...s.evs.flatMap((e) => (e.t === 'leg' ? e.cards : []))]);
        if (seat >= 0) { for (const c of s.hands[seat]) may.add(c); for (const x of s.swap) if (x.hi === seat || x.lo === seat) for (const c of [...x.gave, ...(x.back || [])]) may.add(c); }
        for (const c of cardsIn(v)) assert.ok(may.has(c), `${n} Spieler, Schritt ${step}, Platz ${seat} sieht ${c} in ${s.phase}`);
        if (seat >= 0) assert.equal(v.seen, undefined);
      }
      const w = rules.turn(s);
      if (w.length) rules.act(s, w[0], await rules.bot(JSON.parse(JSON.stringify(rules.view(s, w[0]))), 'mittel', r), r); else next(s);
    }
    assert.ok(s.round > 3);
  }
});

test('Kaputte und erfundene Züge ändern nichts und stürzen nicht ab', () => {
  const s = fresh(4, {}, 5);
  const before = JSON.stringify(s);
  const other = s.hands[(s.turn + 1) % 4];
  const junk = [{ t: 'leg' }, { t: 'leg', cards: null }, { t: 'leg', cards: 'r7' }, { t: 'leg', cards: [null] }, { t: 'leg', cards: [{}] }, { t: 'leg', cards: { length: 1, 0: 'r7' } }, { t: 'leg', cards: [] }, { t: 'leg', cards: s.hands[s.turn] },
    { t: 'leg', cards: [other[0]] }, { t: 'leg', cards: ['j1'] }, { t: 'leg', cards: ['__proto__'] }, { t: 'gib', cards: s.hands[s.turn].slice(0, 2) }, { t: 'weiter' }, { t: 'bereit', r: 1 }, { t: 'neu' }, { t: 'pass' }, { t: 'constructor' }];
  for (const a of junk) for (let seat = 0; seat < 4; seat++) { const c = JSON.parse(before); no(() => rules.act(c, seat, a, rnd)); }
  assert.equal(JSON.stringify(s), before);
});

test('Einstellungen: fremder Inhalt fällt auf den Standard zurück', () => {
  const std = normalize(null);
  assert.deepEqual(std, { deck: 0, two: false, equal: false, again: false, start: 'letzter', rounds: 0, timer: 0 });
  for (const x of [7, 'x', [], { deck: 99, two: 'ja', start: '<b>', rounds: -1, timer: 1e9 }]) assert.deepEqual(normalize(x), std);
  assert.deepEqual(normalize({ deck: 32, two: true, equal: true, again: true, start: 'koenig', rounds: 10, timer: 40, x: 1 }), { deck: 32, two: true, equal: true, again: true, start: 'koenig', rounds: 10, timer: 40 });
});
