import test from 'node:test';
import assert from 'node:assert/strict';
import { rules } from '../src/schummler/rules.js';
import { normalize, ranksOf } from '../src/schummler/config.js';
import { RuleError, makeDice, Host, Client } from '../src/partie.js';
import { rankOf } from '../src/deck.js';
import { makeRng } from '../src/rng.js';

const people = (n, bot = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot, lvl: 'mittel' }));
const fresh = (n = 4, cfg = {}, seed = 1, bot = false) => rules.create({ players: people(n, bot), cfg, rnd: makeDice(makeRng(seed)) });
// Stand mit festen Händen, Platz 0 kommt heraus.
const table = (hands, cfg = {}, turn = 0) => Object.assign(fresh(hands.length, cfg), { hands: hands.map((h) => h.split(' ').filter(Boolean)), turn, gone: [], out: [], phase: 'spiel', points: hands.map(() => 0) });
const rnd = makeDice(makeRng(9));
const leg = (s, seat, cards, rank) => rules.act(s, seat, { t: 'leg', cards: cards.split(' '), rank }, rnd);
const doubt = (s, seat, no = s.no) => rules.act(s, seat, { t: 'zweifel', no }, rnd);
const next = (s) => rules.act(s, -1, { t: 'weiter' }, rnd);
const no = (f, re) => assert.throws(f, (e) => e instanceof RuleError && (!re || re.test(e.message)));

test('Geben: alle Karten verteilt, Deck nach Spielerzahl, Vierlinge kommen gleich weg', () => {
  for (let n = 3; n <= 8; n++) for (let seed = 1; seed < 12; seed++) {
    const s = fresh(n, {}, seed);
    assert.equal(s.deck, n <= 4 ? 32 : 52);
    assert.equal(new Set(s.hands.flat()).size, s.deck - 4 * s.gone.length);
    for (const h of s.hands) for (const r of ranksOf(s.deck)) assert.ok(h.filter((c) => rankOf(c) === r).length < 4);
    if (s.phase === 'spiel') assert.deepEqual(rules.turn(s), [s.turn]);
  }
  assert.equal(fresh(3, { deck: 52, four: false }).hands.flat().length, 52);
  assert.equal(fresh(8, { deck: 32, four: false }).hands.flat().length, 32);
});

test('Legen: Der Erste sagt den Wert an, alle bleiben dabei, was wirklich liegt, bleibt geheim', () => {
  const s = table(['h7 k7 rK', 'p8 k8 h9 r10', 'pA kA hB']);
  no(() => leg(s, 0, 'h7'), /Sag einen Wert/);
  no(() => leg(s, 0, 'h7', '3'), /Sag einen Wert/);
  no(() => leg(s, 0, 'pA', '7'), /hast du nicht/);
  no(() => leg(s, 0, 'h7 h7', '7'));
  no(() => leg(s, 1, 'p8', '8'), /nicht dran/);
  no(() => doubt(s, 1), /Zu spät/);
  no(() => rules.act(s, 0, { t: 'leg', cards: 'h7', rank: '7' }, rnd));
  no(() => rules.act(s, 0, { t: 'leg', cards: [], rank: '7' }, rnd));
  leg(s, 0, 'h7 rK', '7');
  assert.equal(s.turn, 1);
  leg(s, 1, 'p8', '8'); // der eigene Wert zählt nicht
  assert.equal(s.rank, '7');
  for (const seat of [1, 2, null]) {
    const text = JSON.stringify(rules.view(s, seat));
    assert.ok(!/rK|h7/.test(text), 'Platz ' + seat);
  }
  assert.ok(!JSON.stringify(rules.view(s, 0)).includes('p8'));
  assert.deepEqual(rules.view(s, 0).pile, [{ seat: 0, k: 2, cards: ['h7', 'rK'] }, { seat: 1, k: 1 }]);
});

test('Ehrlich oder gelogen: Sicht, Ereignisse und Zeiten sind für alle anderen gleich', () => {
  for (const cfg of [{}, { doubt: 'jeder' }]) {
    const [a, b] = ['h7 k7', 'rK k7'].map((cards) => { const s = table(['h7 k7 rK', 'p8 k8 h9 r10', 'pA kA hB'], cfg); leg(s, 0, cards, '7'); return s; });
    for (const seat of [1, 2, null]) assert.deepEqual(rules.view(a, seat), rules.view(b, seat));
    assert.deepEqual(rules.auto(a), rules.auto(b));
    assert.equal(rules.think(a, 1, makeDice(makeRng(3))), rules.think(b, 1, makeDice(makeRng(3))));
  }
});

test('Zweifeln, gelogen: Nur die letzten Karten werden aufgedeckt, der Lügner nimmt den Stapel, der Zweifler beginnt', () => {
  const s = table(['h7 k7 rK', 'p8 k8 h9 r10', 'pA kA hB']);
  leg(s, 0, 'h7', '7'); leg(s, 1, 'p8');
  no(() => doubt(s, 0), /nur, wer als Nächster/);
  doubt(s, 2);
  assert.equal(s.phase, 'zeigen');
  const v = rules.view(s, 0);
  assert.deepEqual([v.show.cards, v.show.lie, v.show.take, v.show.k], [['p8'], true, 1, 2]);
  assert.ok(!JSON.stringify(rules.view(s, 2)).includes('h7'), 'ältere Karten bleiben verdeckt');
  assert.deepEqual(rules.turn(s), []);
  no(() => leg(s, 2, 'pA'), /geht gerade nicht/);
  next(s);
  assert.deepEqual(s.hands.map((h) => h.length), [2, 5, 3]);
  assert.equal(s.turn, 2);
  assert.equal(s.rank, null);
  assert.deepEqual(s.caught, [0, 1, 0]);
});

test('Zweifeln, ehrlich: Der Zweifler nimmt den Stapel und setzt aus', () => {
  const s = table(['h7 k7 rK', 'p8 k8 h9 r10', 'pA kA hB']);
  leg(s, 0, 'h7 k7', '7'); doubt(s, 1); next(s);
  assert.deepEqual(s.hands.map((h) => h.length), [1, 6, 3]);
  assert.equal(s.turn, 2);
  assert.deepEqual(s.caught, [0, 0, 0]);
});

test('Jeder darf zweifeln: erst eine kurze Wartezeit, dann legt der Nächste weiter, wer zuerst tippt, zählt', () => {
  const s = table(['h7 k7 rK', 'p8 k8 h9 r10', 'pA kA hB', 'h8 h10 hK'], { doubt: 'jeder' });
  leg(s, 0, 'rK', '7');
  assert.deepEqual(rules.turn(s), []);
  no(() => leg(s, 1, 'p8'), /Warte kurz/);
  assert.equal(rules.auto(s).a.t, 'weiter');
  next(s);
  assert.deepEqual(rules.turn(s), [1]);
  const old = s.no;
  leg(s, 1, 'p8');
  no(() => doubt(s, 3, old), /Zu spät/); // meinte noch die Karten davor
  no(() => doubt(s, 1), /kannst hier nicht/);
  doubt(s, 3);
  no(() => doubt(s, 2), /kannst hier nicht/);
  next(s);
  assert.equal(s.turn, 3);
  leg(s, 3, 'h8', '8'); doubt(s, 1); next(s); // ehrlich: der Nächste nach dem Verdächtigten
  assert.equal(s.turn, 0);
});

test('Letzte Karten: Gewonnen hat man erst, wenn der Nächste es glaubt oder es stimmt', () => {
  const hands = ['h7 k7', 'p8 k8 h9 r10', 'pA kA hB'];
  const first = { end: 'erster' };
  let s = table(hands, first);
  leg(s, 0, 'h7 k7', '7');
  assert.equal(s.phase, 'spiel');
  assert.ok(rules.view(s, 1).closing);
  no(() => leg(s, 1, 'p8'), /Glaubst du/);
  no(() => rules.act(s, 2, { t: 'glaub' }, rnd));
  rules.act(s, 1, { t: 'glaub' }, rnd);
  assert.equal(s.phase, 'ende');
  assert.deepEqual(s.points, [1, 0, 0]);

  s = table(hands, first);
  leg(s, 0, 'h7 k7', '7'); doubt(s, 1); next(s);
  assert.deepEqual([s.phase, s.points, s.hands[1].length], ['ende', [1, 0, 0], 6]);

  s = table(hands, first);
  leg(s, 0, 'h7 k7', '8'); doubt(s, 1); next(s);
  assert.deepEqual([s.phase, s.hands[0].length, s.turn, s.points], ['spiel', 2, 1, [0, 0, 0]]);
});

test('Bis zum Letzten: Wer fertig ist, schaut zu, der Letzte bekommt einen Strich und beginnt', () => {
  const s = table(['h7', 'p7 k8', 'pA kA hB'], { end: 'letzter' });
  leg(s, 0, 'h7', '7');
  assert.equal(rules.view(s, 1).closing, false);
  leg(s, 1, 'p7'); // glaubt damit dem Ersten
  assert.deepEqual(s.out, [0]);
  leg(s, 2, 'pA');
  assert.equal(s.turn, 1, 'Platz 0 wird übersprungen');
  leg(s, 1, 'k8');
  assert.ok(rules.view(s, 2).closing);
  rules.act(s, 2, { t: 'glaub' }, rnd);
  assert.deepEqual([s.out, s.phase, s.points], [[0, 1], 'ende', [0, 0, 1]]);
  next(s);
  assert.equal(s.round, 2);
  if (s.phase === 'spiel') assert.equal(s.turn, 2);
});

test('Bis zum Letzten: Sind alle Menschen fertig, spielen die Computer den Rest schneller', () => {
  const s = table(['h7', 'p7 k8', 'pA kA hB'], { end: 'letzter', doubt: 'jeder' });
  s.bots = [false, true, true];
  leg(s, 0, 'h7', '7');
  const slow = rules.auto(s).ms; next(s);
  assert.equal(rules.view(s, 0).fast, false, 'er ist erst fertig, wenn der Nächste es glaubt');
  leg(s, 1, 'p7');
  assert.ok(rules.view(s, 0).fast && rules.auto(s).ms < slow / 2);
  s.bots = [true, true, true];
  assert.equal(rules.view(s, 0).fast, false);
});

test('Vierling: kommt nach dem Aufnehmen offen weg, der Wert ist gesperrt; wer dadurch leer ist, ist fertig', () => {
  // Platz 1 hat eine Sieben verdeckt gelegt, Platz 0 hat die anderen drei und zweifelt zu Unrecht.
  const make = (hand, cfg) => Object.assign(table([hand, 'k8 h9', 'pA kA hB'], cfg), { rank: '7', no: 5, pile: [{ seat: 1, cards: ['p7'] }] });
  let s = make('h7 k7 r7 p8');
  doubt(s, 0); next(s);
  assert.deepEqual([s.gone, s.hands[0], s.turn], [['7'], ['p8'], 2]);
  no(() => leg(s, 2, 'pA', '7'), /nicht mehr/);
  assert.ok(s.evs.some((e) => e.t === 'vier' && e.seat === 0 && e.rank === '7'));

  s = make('h7 k7 r7', { end: 'letzter' }); doubt(s, 0); next(s);
  assert.deepEqual([s.out, s.phase], [[0], 'spiel']);
  s = make('h7 k7 r7', { end: 'erster' }); doubt(s, 0); next(s);
  assert.deepEqual([s.out, s.phase, s.points], [[0], 'ende', [1, 0, 0]]);
  s = make('h7 k7 r7', { four: false }); doubt(s, 0); next(s);
  assert.deepEqual([s.gone, s.hands[0].length], [[], 4]);
});

test('Einstellungen: fremder Inhalt wird zurechtgerückt', () => {
  assert.deepEqual(normalize({ deck: 7, doubt: 'x', end: 1, rounds: '3', timer: -1, four: 0, x: 1 }), { deck: 0, doubt: 'naechster', end: 'letzter', four: true, rounds: 0, timer: 0 });
  for (const x of [null, 5, 'a', []]) assert.equal(normalize(x).doubt, 'naechster');
  assert.equal(normalize({ four: false }).four, false);
  assert.deepEqual(ranksOf(32), ['7', '8', '9', '10', 'B', 'D', 'K', 'A']);
  assert.equal(ranksOf(52).length, 13);
});

test('Runden: nach der letzten ist Schluss, „bereit“ gilt nur für die laufende Runde', () => {
  const s = table(['h7', 'p8 k8', 'pA kA'], { rounds: 3, end: 'erster' });
  s.round = 2; leg(s, 0, 'h7', '7'); rules.act(s, 1, { t: 'glaub' }, rnd);
  no(() => rules.act(s, 0, { t: 'bereit', r: 1 }, rnd));
  for (const i of [0, 1, 2]) rules.act(s, i, { t: 'bereit', r: 2 }, rnd);
  assert.equal(s.round, 3);
  Object.assign(s, { hands: [['h7'], ['p8'], ['pA']], turn: 0, phase: 'spiel', out: [], pile: [], rank: null });
  leg(s, 0, 'h7', '7'); rules.act(s, 1, { t: 'glaub' }, rnd);
  assert.ok(rules.over(s));
  no(() => next(s));
});

// Drei Handys mit nachgebautem Netz: Jede Nachricht des Spielleiters wird beim Absenden gegen den vollen Stand geprüft.
test('Netz: Verdeckte Karten verlassen das Handy des Spielleiters nur an ihren Besitzer', async () => {
  const rooms = new Map(); const views = {}; const errs = []; let host = null; let checked = 0; const leaks = [];
  const check = (to, text, priv) => {
    if (!host || !text.includes('"v"')) return;
    const me = Number(to[1]); const { s } = host; const open = s.show ? s.show.cards : [];
    const secret = [...s.hands.flatMap((h, i) => (i === me ? [] : h)), ...s.pile.flatMap((p) => (p.seat === me ? [] : p.cards))].filter((c) => !open.includes(c));
    if (!priv || secret.some((c) => text.includes(`"${c}"`))) leaks.push(text);
    checked++;
  };
  const room = (id) => {
    const subs = { game: new Set(), update: new Set() }; rooms.set(id, subs);
    const pass = (to, d, priv) => { const text = JSON.stringify(d); if (id === 'h0') check(to, text, priv); setTimeout(() => { for (const f of [...rooms.get(to).game]) f({ from: id, data: JSON.parse(text), priv }); }, 0); };
    return { on: (e, f) => { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: () => true, sendGame: (o) => { for (const k of rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
  };
  const roster = ['h0', 'h1', 'h2'].map((id) => ({ id, name: id }));
  const ctx = (id) => ({ room: room(id), me: id, host: 'h0', isHost: id === 'h0', roster, gameId: 'g', cfg: { doubt: 'jeder', end: 'letzter' }, save() {}, load: () => null });
  const on = (id) => ({ onView: (v) => { views[id] = v; }, onStatus: (x) => { if (x.err) errs.push(x.err); } });
  host = new Host(ctx('h0'), rules, on('h0'), { delay: 0.002, pulse: 50, refill: 0.01, rnd: makeDice(makeRng(4)) });
  const all = { h0: host }; for (const id of ['h1', 'h2']) all[id] = new Client(ctx(id), rules, on(id), { resend: 60, ask: 20 });
  const dice = makeDice(makeRng(8));
  try {
    const t0 = Date.now();
    while (views.h0.round < 3) {
      assert.ok(Date.now() - t0 < 20000, 'hängt in ' + JSON.stringify([views.h0.phase, views.h0.turn, errs.slice(-3)]));
      for (const id of Object.keys(all)) {
        const v = views[id];
        if (!v || all[id].busy) continue;
        if (v.phase === 'ende' && !v.ready[v.me]) all[id].act({ t: 'bereit', r: v.round });
        else if (v.phase === 'spiel' && !v.wait && v.turn === v.me) all[id].act(rules.bot(v, 'schwer', dice));
        else if (v.can && dice.chance(0.02)) all[id].act({ t: 'zweifel', no: v.no });
      }
      await new Promise((r) => { setTimeout(r, 1); });
    }
  } finally { for (const x of Object.values(all)) x.stop(); }
  assert.deepEqual(leaks, []);
  assert.ok(checked > 100, 'geprüft: ' + checked);
});
