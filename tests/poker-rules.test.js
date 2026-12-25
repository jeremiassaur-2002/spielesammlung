import test from 'node:test';
import assert from 'node:assert/strict';
import { RuleError } from '../src/partie.js';
import { makeDeck } from '../src/deck.js';
import { toCall, options, ranking, valid } from '../src/poker/rules.js';
import { normalize, BLINDS, levelOf } from '../src/poker/config.js';
import { rules, table, setup, moves, run, total, dice, clock, playGame } from './poker-helpers.js';

const act = (s, i, a) => rules.act(s, i, a, dice());
const bad = (s, i, a, re) => { const before = JSON.stringify(s); const t = JSON.parse(before); assert.throws(() => act(t, i, a), (e) => e instanceof RuleError && (!re || re.test(e.message)), JSON.stringify(a)); };
const pots = (s) => s.res.pots.map((p) => [p.amount, p.win, p.each]);

test('Anfang: jeder hat zwei verschiedene Karten, Pflichteinsätze liegen, links davon geht es los', () => {
  for (let n = 2; n <= 8; n++) for (const deck of [52, 36]) {
    const s = table(n, { deck }, { seed: n });
    const all = [...s.cards.flat(), ...s.deck];
    assert.equal(all.length, deck); assert.deepEqual([...all].sort(), makeDeck(deck).sort());
    assert.equal(s.bet[s.sb], 10); assert.equal(s.bet[s.bb], 20); assert.equal(total(s), n * 1000);
    if (n === 2) { assert.equal(s.dealer, s.sb); assert.equal(s.turn, s.dealer, 'zu zweit fängt der Geber an'); } else { assert.equal(s.sb, (s.dealer + 1) % n); assert.equal(s.bb, (s.sb + 1) % n); assert.equal(s.turn, (s.bb + 1) % n); }
  }
});

test('Eine Hand bis zum Schluss: Reihenfolge, Setzrunden, Tischkarten, Gewinn', () => {
  const s = setup([1000, 1000, 1000], { cards: ['hA rA', 'k7 r2', 'hK rK'], board: 'k3 p8 r9 hB p4' });
  assert.deepEqual([s.dealer, s.sb, s.bb, s.turn], [0, 1, 2, 0]);
  moves(s, 'mit', 'mit');
  assert.equal(s.turn, 2, 'wer den großen Einsatz gesetzt hat, darf noch erhöhen'); assert.deepEqual(options(s, 2), { call: 0, min: 40, max: 1000 });
  moves(s, 'hoch 60', 'mit', 'pass');
  assert.equal(s.phase, 'karten'); run(s);
  assert.deepEqual(s.board, ['k3', 'p8', 'r9']); assert.equal(s.turn, 2, 'ab jetzt fängt der Erste links vom Geber an');
  moves(s, 'schieb', 'hoch 100', 'mit'); run(s); assert.equal(s.board.length, 4);
  moves(s, 'schieb', 'schieb'); run(s); assert.equal(s.board.length, 5);
  assert.equal(rules.auto(s), null);
  moves(s, 'hoch 200', 'mit'); run(s);
  assert.equal(s.phase, 'ende'); assert.deepEqual(pots(s), [[740, [0], [740]]]); assert.deepEqual(s.chips, [1380, 980, 640]);
  assert.deepEqual(s.res.gain, [380, -20, -360]);
  assert.deepEqual(rules.view(s, 1).shown, [['rA', 'hA'], null, ['rK', 'hK']].map((x, i) => (x ? s.cards[i] : null)), 'gepasste Karten bleiben verdeckt');
});

test('Alle passen: Der Letzte gewinnt, ohne zu zeigen, und darf danach zeigen', () => {
  const s = setup([1000, 1000, 1000], {});
  moves(s, 'hoch 200', 'pass', 'pass');
  assert.equal(s.phase, 'ende'); assert.deepEqual(s.chips, [1030, 990, 980]); assert.ok(s.res.fold);
  for (const i of [1, 2, null]) assert.deepEqual(rules.view(s, i).shown, [null, null, null]);
  bad(s, 0, { t: 'zeig', h: s.hand - 1 }); act(s, 0, { t: 'zeig', h: s.hand });
  assert.deepEqual(rules.view(s, 1).shown[0], s.cards[0]);
});

test('Nebentöpfe: drei verschiedene All-ins', () => {
  const s = setup([100, 300, 1000, 1000], { dealer: 3, cards: ['hA rA', 'hK rK', 'hD rD', 'k7 r2'], board: 'k3 p8 r9 hB p4' });
  // Geber 3, Pflicht: 0 und 1, es beginnt 2
  moves(s, 'hoch 600', 'pass', 'mit', 'mit');
  assert.equal(s.phase, 'karten'); assert.ok(s.open, 'niemand kann mehr setzen, alle Karten liegen offen');
  assert.deepEqual(s.shown, [true, true, true, false]); assert.equal(s.chips[2], 700, 'nicht mitgegangene 300 sind zurück');
  run(s);
  assert.deepEqual(pots(s), [[300, [0], [300]], [400, [1], [400]]]);
  assert.deepEqual(s.chips, [300, 400, 700, 1000]); assert.equal(total(s), 2400);
});

test('Nebentopf wird weitergespielt, während einer schon alles gesetzt hat', () => {
  const s = setup([100, 1000, 1000], { dealer: 0, cards: ['hA rA', 'hK rK', 'hD rD'], board: 'k3 p8 r9 hB pD' });
  moves(s, 'hoch 100', 'mit', 'mit'); assert.equal(s.open, false); run(s);
  assert.deepEqual(s.shown, [false, false, false]);
  assert.equal(s.turn, 1); moves(s, 'hoch 200', 'mit'); run(s); moves(s, 'schieb', 'schieb'); run(s); moves(s, 'schieb', 'hoch 500');
  assert.equal(s.turn, 1); assert.equal(toCall(s, 1), 500); moves(s, 'pass'); run(s);
  // 2 gewinnt den Nebentopf allein und mit drei Damen auch den Haupttopf
  assert.deepEqual(pots(s), [[300, [2], [300]], [400, [2], [400]]]); assert.deepEqual(s.chips, [0, 700, 1400]); assert.deepEqual(s.bust[0], [s.hand, 100]);
});

test('Geteilte Töpfe: gleiches Blatt, übrige Chips links vom Geber, Haupttopf anders als Nebentopf', () => {
  let s = setup([1000, 1000, 1000], { dealer: 1, cards: ['hA r2', 'pA k2', 'k7 r7'], board: 'k3 p8 r9 hB pD', blinds: 0 });
  // Pflicht: 2 und 0, es beginnt 1. 2 passt nach 10 Chips, Topf 210 für zwei Gleiche.
  moves(s, 'hoch 100', 'pass', 'mit'); run(s); moves(s, 'schieb', 'schieb'); run(s); moves(s, 'schieb', 'schieb'); run(s); moves(s, 'schieb', 'schieb'); run(s);
  assert.deepEqual(pots(s), [[210, [0, 1], [110, 100]]]); assert.deepEqual(s.chips, [1010, 1000, 990]);
  // Der Tisch selbst ist das beste Blatt: alle drei teilen
  s = setup([1000, 1000, 1000], { cards: ['h2 r3', 'k2 k3', 'p2 p3'], board: 'h10 pB kD rK hA' });
  moves(s, 'mit', 'mit', 'schieb'); for (let i = 0; i < 3; i++) { run(s); moves(s, 'schieb', 'schieb', 'schieb'); } run(s);
  assert.deepEqual(pots(s), [[60, [1, 2, 0], [20, 20, 20]]]); assert.deepEqual(s.chips, [1000, 1000, 1000]);
  // Haupttopf teilen sich 0 und 1 (gleiches Blatt), den Nebentopf bekommt 1 allein
  s = setup([200, 700, 900], { cards: ['hA rK', 'pA kK', 'k7 r7'], board: 'k3 p8 r9 hA p4' });
  moves(s, 'hoch 200', 'hoch 700', 'mit'); run(s);
  assert.deepEqual(pots(s), [[600, [1, 0], [300, 300]], [1000, [1], [1000]]]); assert.deepEqual(s.chips, [300, 1300, 200]);
});

test('Pflichteinsatz größer als der Stapel: Es zählt nur, was da ist', () => {
  // Zu zweit, 1 hat nur 10: Geber 0 hat seine 10 schon gesetzt und muss nichts mehr tun
  let s = setup([500, 10], { dealer: 0, cards: ['hA rA', 'k7 r2'], board: 'k3 p8 r9 hB p4' });
  assert.equal(s.phase, 'karten'); assert.ok(s.open); run(s);
  assert.deepEqual(s.chips, [510, 0]);
  // 1 hat 60 bei Pflicht 50/100: Geber muss nur 10 nachlegen
  s = setup([500, 60], { dealer: 0, blinds: 15, cfg: { step: 5 }, cards: ['k7 r2', 'hA rA'], board: 'k3 p8 r9 hB p4' });
  assert.deepEqual([s.level, s.cur, s.turn, toCall(s, 0)], [3, 100, 0, 10]); assert.equal(options(s, 0).min, null);
  moves(s, 'mit'); run(s); assert.deepEqual(s.chips, [440, 120]);
  // Zu dritt mit kurzem großen Einsatz: Die anderen zahlen trotzdem den vollen, der Rest ist ein Nebentopf
  s = setup([500, 500, 10], { dealer: 0, cards: ['hK rK', 'k7 r2', 'hA rA'], board: 'k3 p8 r9 hB p4' });
  assert.equal(toCall(s, 0), 20); moves(s, 'mit', 'mit'); for (let i = 0; i < 3; i++) { run(s); moves(s, 'schieb', 'schieb'); } run(s);
  assert.deepEqual(pots(s), [[30, [2], [30]], [20, [0], [20]]]); assert.deepEqual(s.chips, [500, 480, 30]);
});

test('Erhöhen: kleinster Schritt, kleine All-ins öffnen das Setzen nicht wieder, zusammen schon', () => {
  let s = setup([1000, 1000, 1000, 1000], { dealer: 3 });
  assert.equal(s.turn, 2);
  bad(s, 2, { t: 'hoch', to: 30 }, /von 40 bis 1000/); bad(s, 2, { t: 'hoch', to: 45 }); bad(s, 2, { t: 'hoch', to: 1010 });
  for (const to of ['100', null, 100.5, NaN, -40, 1e12, [100]]) bad(s, 2, { t: 'hoch', to });
  moves(s, 'hoch 100'); assert.equal(options(s, 3).min, 180, 'mindestens noch einmal so viel');
  moves(s, 'hoch 300'); assert.equal(options(s, 0).min, 500);
  // 1 hat 130: All-in ist kein voller Schritt, 2 darf nur mitgehen oder passen
  s = setup([1000, 130, 1000, 1000], { dealer: 3 });
  moves(s, 'hoch 100', 'mit', 'mit', 'hoch 130');
  assert.deepEqual([s.turn, options(s, 2)], [2, { call: 30, min: null, max: null }]); bad(s, 2, { t: 'hoch', to: 300 }, /Erhöhen geht gerade nicht/);
  // Zwei kleine All-ins zusammen: 100 → 140 → 180 ist ein voller Schritt von 80
  s = setup([140, 180, 1000, 1000], { dealer: 3 });
  moves(s, 'hoch 100', 'mit', 'hoch 140', 'hoch 180');
  assert.equal(s.turn, 2); assert.deepEqual(options(s, 2), { call: 80, min: 260, max: 1000 });
  // Nach den Tischkarten: Setzen mindestens den großen Einsatz, außer es ist alles
  s = setup([1000, 1000, 30], { dealer: 0 }); moves(s, 'mit', 'mit', 'schieb'); run(s);
  assert.deepEqual([s.turn, options(s, 1).min], [1, 20]); moves(s, 'schieb'); assert.deepEqual(options(s, 2), { call: 0, min: 10, max: 10 });
  moves(s, 'hoch 10'); assert.equal(options(s, 0).min, 30); moves(s, 'mit'); assert.deepEqual(options(s, 1), { call: 10, min: null, max: null }, 'geschoben, dann kleines All-in: nur mitgehen');
});

test('Gegen lauter All-ins kann man nicht mehr erhöhen, auch wenn man mehr hat', () => {
  const s = setup([300, 1000, 1000], { dealer: 0 });
  moves(s, 'hoch 300', 'pass'); assert.deepEqual(options(s, 2), { call: 280, min: null, max: null }); moves(s, 'mit');
  assert.ok(s.open); run(s); assert.equal(total(s), 2300);
});

test('Unerlaubte Züge ändern nichts', () => {
  const s = setup([1000, 1000, 1000], {}); const t = s.turn;
  for (const i of [(t + 1) % 3, (t + 2) % 3]) for (const a of ['pass', 'mit', 'schieb', 'hoch']) bad(s, i, { t: a, to: 100 }, /nicht dran/);
  bad(s, t, { t: 'schieb' }, /20 mitgehen/);
  for (const a of [{ t: 'karten' }, { t: 'weiter' }]) for (const i of [0, 1, 2]) bad(s, i, a);
  for (const i of [null, -1, 3, 1.5, '1', undefined]) bad(s, i, { t: 'pass' });
  for (const a of [{ t: 'zeig', h: s.hand }, { t: 'bereit', h: s.hand }, { t: 'kauf' }, { t: 'nein' }, { t: 'constructor' }, { t: '' }, { t: '__proto__' }]) bad(s, t, a);
  moves(s, 'mit', 'mit'); bad(s, s.turn, { t: 'pass' }, /nichts setzen/); bad(s, s.turn, { t: 'mit' });
  moves(s, 'schieb'); assert.equal(s.phase, 'karten'); for (const i of [0, 1, 2]) bad(s, i, { t: 'schieb' });
});

test('Sicht: nie fremde Karten, nie der Stapel, und die Form stimmt', () => {
  const rnd = dice(5);
  playGame(['mittel', 'leicht', 'schwer', 'leicht', 'mittel'], { buy: 1 }, 5, { check(s) {
    if (rnd.chance(0.7)) return;
    const open = new Set([...s.board, ...s.cards.flatMap((c, i) => (s.shown[i] ? c : []))].filter(Boolean));
    for (const i of [0, 1, 2, 3, 4, null]) {
      const v = JSON.parse(JSON.stringify(rules.view(s, i))); const text = JSON.stringify(v);
      assert.ok(valid(v), text); assert.equal(v.deck, undefined);
      const mine = new Set((i !== null && s.cards[i]) || []);
      for (const c of makeDeck(52)) if (text.includes(`"${c}"`)) assert.ok(open.has(c) || mine.has(c), `Platz ${i} sieht ${c}`);
    }
    // Offen liegt nur, wer bis zum Schluss dabei war, und nur am Ende oder wenn niemand mehr setzen kann
    if (s.phase === 'spiel') assert.ok(s.shown.every((x) => !x));
    s.shown.forEach((x, i) => { if (x) assert.ok(!s.folded[i]); });
  } });
});

test('Sicht prüfen: Unsinn wird nicht gezeichnet', () => {
  const v = () => JSON.parse(JSON.stringify(rules.view(setup([1000, 1000, 1000], {}), 0)));
  assert.ok(valid(v()));
  for (const f of [(x) => { x.board = ['<img>']; }, (x) => { x.chips[1] = '<b>'; }, (x) => { x.n = 9; }, (x) => { x.pot = '1'; }, (x) => { x.last[0] = { t: '<b>', to: 1, all: false }; }, (x) => { x.shown[1] = ['hA']; }, (x) => { x.mine = 'hA'; },
    (x) => { x.cfg.stack = '<b>'; }, (x) => { x.cfg = null; }, (x) => { x.res = { fold: true, gain: [0, 0, 0], pots: [{ amount: '<b>', seats: [], win: [], each: [] }] }; }, (x) => { x.rank = [1, 2, 3]; }, (x) => { x.phase = 'x'; }, (x) => { delete x.bet; }]) { const x = v(); f(x); assert.equal(valid(x), false, f.toString()); }
});

test('Pleite, Nachkaufen und Ende: einer hat alle Chips', () => {
  const lose = (cfg) => { const s = setup([100, 1000, 500], { dealer: 0, cards: ['k7 r2', 'hA rA', 'k8 r3'], board: 'k3 p9 r9 hB p4', cfg }); moves(s, 'hoch 100', 'mit', 'pass'); return run(s); };
  let s = lose({ buy: 0 }); assert.deepEqual(s.ask, []); assert.deepEqual(s.bust[0], [s.hand, 100]); bad(s, 0, { t: 'kauf' });
  act(s, -1, { t: 'weiter' }); assert.equal(s.cards[0], null); assert.equal(s.dealer, s.sb, 'jetzt zu zweit');
  s = lose({ buy: 1 }); assert.deepEqual(rules.turn(s), [0]); assert.equal(rules.auto(s), null); bad(s, -1, { t: 'weiter' }); bad(s, 1, { t: 'kauf' });
  act(s, 0, { t: 'kauf' }); assert.equal(s.chips[0], 1000); bad(s, 0, { t: 'kauf' }); act(s, -1, { t: 'weiter' }); assert.ok(s.cards[0]);
  s = lose({ buy: 1 }); act(s, 0, { t: 'nein' }); assert.ok(s.bust[0]); bad(s, 0, { t: 'kauf' });
  // Zu zweit ist sofort Schluss
  s = setup([400, 1000], { cards: ['k7 r2', 'hA rA'], board: 'k3 p9 r9 hB p4' }); moves(s, 'hoch 400', 'mit'); run(s); act(s, -1, { t: 'weiter' });
  assert.ok(rules.over(s)); assert.deepEqual(s.rank, [{ seat: 1, place: 1 }, { seat: 0, place: 2 }]); assert.deepEqual(rules.turn(s), []); assert.equal(rules.auto(s), null);
});

test('Ende nach Zeit: Die Hand wird fertig gespielt, dann gewinnt der Reichste', () => {
  clock.t = 1000;
  const s = setup([1000, 1000, 1000], { cfg: { end: 15 }, cards: ['hA rA', 'k7 r2', 'k8 r3'], board: 'k3 p9 r9 hB p4' });
  assert.equal(s.until, 1000 + 900000); assert.equal(rules.view(s, 0).rest, 900000);
  clock.t += 900000; assert.equal(rules.view(s, 0).rest, 0);
  moves(s, 'hoch 100', 'mit', 'pass'); run(s); moves(s, 'schieb', 'schieb'); run(s); moves(s, 'schieb', 'schieb'); run(s); moves(s, 'schieb', 'schieb'); run(s);
  act(s, -1, { t: 'weiter' }); assert.ok(rules.over(s)); assert.deepEqual(s.rank, [{ seat: 0, place: 1 }, { seat: 2, place: 2 }, { seat: 1, place: 3 }]);
  clock.t = 0;
});

test('Rangfolge am Ende: nachgekaufte Chips zählen nach Zeit nicht mit, gleich viel ist derselbe Platz', () => {
  const s = { n: 4, cfg: normalize({ end: 30, stack: 1000 }), chips: [2500, 1800, 0, 1800], buys: [1, 0, 0, 0], bust: [null, null, [4, 300], null] };
  assert.deepEqual(ranking(s).map((x) => [x.seat, x.place]), [[1, 1], [3, 1], [0, 3], [2, 4]]);
  const t = { n: 4, cfg: normalize({}), chips: [0, 0, 4000, 0], buys: [0, 0, 0, 0], bust: [[9, 200], [9, 500], null, [3, 900]] };
  assert.deepEqual(ranking(t).map((x) => [x.seat, x.place]), [[2, 1], [1, 2], [0, 3], [3, 4]], 'gleichzeitig raus: Wer mehr hatte, steht besser');
});

test('Sind alle Menschen raus, ist Schluss', () => {
  const s = setup([400, 1000, 1000], { cards: ['k7 r2', 'hA rA', 'k8 r3'], board: 'k3 p9 r9 hB p4' }); s.bots = [false, true, true];
  moves(s, 'hoch 400', 'mit', 'pass'); run(s); act(s, -1, { t: 'weiter' }); assert.ok(rules.over(s));
  assert.deepEqual(s.rank.map((x) => x.seat), [1, 2, 0]);
});

test('Weiter: sofort, wenn alle Menschen am Tisch bereit sind, sonst nach kurzer Zeit von selbst', () => {
  const s = setup([1000, 1000, 1000], {}); s.bots = [false, false, true]; moves(s, 'pass', 'pass');
  assert.equal(rules.auto(s).a.t, 'weiter'); const slow = rules.auto(s).ms; const { hand } = s;
  bad(s, 0, { t: 'bereit', h: hand + 1 }); act(s, 0, { t: 'bereit', h: hand }); assert.equal(s.hand, hand); assert.ok(rules.auto(s).ms < slow);
  act(s, 1, { t: 'bereit', h: hand }); assert.equal(s.hand, hand + 1); bad(s, 1, { t: 'bereit', h: hand }, /zu spät/);
});

test('Geber und Pflichteinsätze: Jeder zahlt den großen Einsatz reihum, auch wenn Leute ausscheiden', () => {
  let s = table(5, { step: 0 }, { seed: 4 }); const seen = [];
  for (let h = 0; h < 10; h++) { seen.push(s.bb); while (s.phase === 'spiel') moves(s, toCall(s, s.turn) ? 'pass' : 'schieb'); act(s, -1, { t: 'weiter' }); }
  seen.forEach((b, i) => { if (i) assert.equal(b, (seen[i - 1] + 1) % 5); });
  s = setup([1000, 1000, 0, 1000], { dealer: 0 }); assert.deepEqual([s.dealer, s.sb, s.bb], [0, 1, 3]);
  s = setup([1000, 0, 0, 1000], { dealer: 3 }); assert.deepEqual([s.dealer, s.sb, s.bb, s.turn], [3, 3, 0, 3]);
});

test('Pflichteinsätze steigen wie eingestellt', () => {
  assert.deepEqual([1, 10, 11, 20, 21, 999].map((h) => levelOf(h, 10)), [0, 0, 1, 1, 2, BLINDS.length - 1]); assert.equal(levelOf(500, 0), 0);
  const v = rules.view(setup([1000, 1000], { cfg: { step: 5 }, blinds: 5 }), 0); assert.deepEqual([v.sb, v.bb, v.up, v.next], [20, 40, 5, [30, 60]]);
  for (const [a, b] of BLINDS) assert.ok(a % 10 === 0 && b === 2 * a);
});

test('Einstellungen: fremder Inhalt wird zu gültigen Werten', () => {
  const d = normalize(null);
  assert.deepEqual(d, { end: 0, stack: 1000, step: 10, buy: 0, deck: 52, help: false, timer: 0 });
  for (const x of [undefined, 7, 'x', [], { end: 17, stack: '1000', step: -1, buy: 99, deck: 32, help: 'ja', timer: 1 }]) assert.deepEqual(normalize(x), d);
});

test('Zugzeit: 25 Sekunden fürs Nachkaufen, sonst wie eingestellt; sicherer Zug geht immer', () => {
  const s = setup([1000, 1000, 1000], { cfg: { timer: 40 } }); assert.equal(rules.clock(s), 40);
  for (let k = 0; k < 40 && s.phase !== 'ende'; k++) { if (s.phase === 'karten') act(s, -1, { t: 'karten' }); else act(s, s.turn, rules.safe(rules.view(s, s.turn))); }
  assert.equal(s.phase, 'ende'); assert.equal(rules.clock(s), 0); s.ask = [0]; assert.equal(rules.clock(s), 25);
});
