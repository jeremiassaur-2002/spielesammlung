// Fuchs-Würfelspiel: Regeln, Sicht je Platz, Schutz gegen unerlaubte Züge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice, RuleError, Host } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { normalize, problems, chips } from '../src/fuchs/config.js';
import { rulesFor, rankOf, minCount, legalBid } from '../src/fuchs/rules.js';

const rnd = makeDice(makeRng(7));
const rules = rulesFor('h0'); // h0 leitet das Spiel
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'h' + i, name: 'H' + i, bot: false }));
// Partie mit festgelegten Würfeln, Platz 0 beginnt.
function table(dice, cfg = {}) {
  const s = rules.create({ players: people(dice.length), cfg: normalize(cfg), rnd });
  s.p.forEach((p, i) => { p.n = dice[i].length; });
  s.dice = dice.map((d) => d.slice()); s.shown = dice.map(() => []);
  s.phase = 'bieten'; s.turn = 0;
  return s;
}
const act = (s, seat, a) => rules.act(s, seat, a, rnd);
const no = (s, seat, a, re) => { const before = JSON.stringify(s); assert.throws(() => act(s, seat, a), (e) => e instanceof RuleError && (!re || re.test(e.message))); assert.equal(JSON.stringify(s), before, 'Stand unverändert'); };
const bid = (n, v, z) => ({ t: 'biete', n, v, ...(z ? { z } : {}) });
const doubt = (s) => ({ t: 'zweifel', k: s.bids.length });

test('Einstellungen: Standard, fremder Inhalt und Kurzform', () => {
  assert.deepEqual(normalize(), { roll: 'beides', dice: 5, loss: 'eins', doubt: 'naechster', show: false, tips: false, time: 0 });
  assert.deepEqual(normalize({ roll: 7, dice: 99, loss: '<b>', doubt: {}, show: 'ja', tips: 1, time: -3 }), normalize());
  assert.equal(normalize({ loss: 'daneben', show: true, time: 30 }).loss, 'daneben');
  assert.deepEqual(problems(normalize(), 1).length, 1);
  assert.deepEqual(problems(normalize(), 4), []);
  assert.ok(chips(normalize({ show: true, doubt: 'jeder' })).length >= 3);
});

test('Gebote: mehr Würfel oder höhere Zahl, Füchse zählen doppelt', () => {
  assert.ok(rankOf(5, 4) > rankOf(5, 3));
  assert.ok(rankOf(6, 2) > rankOf(5, 6));
  assert.ok(rankOf(3, 1) > rankOf(5, 6), '3 Füchse über 5 Sechsern');
  assert.ok(rankOf(3, 1) < rankOf(6, 2), '3 Füchse unter 6 Zweiern');
  const cur = { n: 5, v: 4 };
  assert.equal(minCount(cur, 5), 5); assert.equal(minCount(cur, 4), 6); assert.equal(minCount(cur, 3), 6); assert.equal(minCount(cur, 1), 3);
  assert.equal(minCount({ n: 3, v: 1 }, 2), 6); assert.equal(minCount({ n: 3, v: 1 }, 1), 4);
  assert.equal(minCount(null, 1), 1);
  assert.ok(legalBid(cur, 6, 2, 10)); assert.ok(!legalBid(cur, 5, 4, 10)); assert.ok(!legalBid(cur, 11, 4, 10));
});

test('Runde beginnt erst, wenn alle gewürfelt haben; jeder würfelt nur einmal', () => {
  const s = rules.create({ players: people(3), cfg: normalize(), rnd });
  assert.deepEqual(rules.turn(s), [0, 1, 2]);
  act(s, 1, { t: 'wurf' });
  assert.equal(s.dice[1].length, 5);
  assert.deepEqual(rules.turn(s), [0, 2]);
  no(s, 1, { t: 'wurf' }, /schon gewürfelt/);
  no(s, 0, bid(1, 3));
  act(s, 0, { t: 'wurf' }); act(s, 2, { t: 'wurf' });
  assert.equal(s.phase, 'bieten');
  assert.deepEqual(rules.turn(s), [s.turn]);
});

test('Bieten geht reihum und muss höher sein; Unsinn wird abgelehnt', () => {
  const s = table([[4, 1, 5], [2, 2, 3], [6, 6, 1]]);
  no(s, 1, bid(1, 3), /nicht dran/);
  no(s, 0, { t: 'zweifel', k: 0 });
  act(s, 0, bid(3, 4));
  assert.equal(s.turn, 1);
  no(s, 1, bid(3, 4), /höher/); no(s, 1, bid(3, 2), /höher/); no(s, 1, bid(1, 1), /höher/);
  for (const [n, v] of [[10, 4], [4, 7], [4, 0], [4.5, 3], ['5', 3], [null, 3], [-1, 3], [5, '4']]) no(s, 1, bid(n, v));
  no(s, 1, bid(4, 4, [0]), /ausgeschaltet/);
  no(s, 1, { t: 'quatsch' }); no(s, 1, { t: 'nochmal' }); no(s, 1, { t: 'weiter' }); no(s, 1, { t: 'wurf' });
  act(s, 1, bid(2, 1)); assert.equal(s.turn, 2); act(s, 2, bid(4, 2)); assert.equal(s.turn, 0);
});

test('Zweifeln: Wer falsch liegt, verliert einen Würfel, wer recht hatte, beginnt', () => {
  const s = table([[4, 1, 5], [4, 2, 3], [6, 6, 1]]);
  act(s, 0, bid(5, 4)); // 4 vorhanden: zwei Vierer, zwei Füchse
  no(s, 0, doubt(s)); no(s, 2, doubt(s), /nur/i); no(s, 1, { t: 'zweifel', k: 7 }, /neues Gebot/);
  act(s, 1, doubt(s));
  assert.equal(s.phase, 'offen');
  assert.deepEqual({ count: s.res.count, bidder: s.res.bidder, doubter: s.res.doubter, loss: s.res.loss }, { count: 4, bidder: 0, doubter: 1, loss: [1, 0, 0] });
  assert.deepEqual(s.p.map((p) => p.n), [2, 3, 3]);
  act(s, -1, { t: 'weiter' });
  assert.equal(s.phase, 'wurf'); assert.equal(s.starter, 1); assert.equal(s.round, 2);
  const u = table([[4, 1, 5], [4, 2, 3], [6, 6, 1]]);
  act(u, 0, bid(3, 4)); act(u, 1, doubt(u));
  assert.deepEqual(u.res.loss, [0, 1, 0]); assert.equal(u.res.right, 0);
});

test('Füchse zählen bei jeder Zahl mit, bei Fuchs-Geboten zählen nur Füchse', () => {
  const s = table([[1, 1, 5], [4, 2, 3]]);
  act(s, 0, bid(3, 1)); act(s, 1, doubt(s));
  assert.equal(s.res.count, 2);
});

test('Verlust „so viele wie daneben“ geht nie unter null', () => {
  const s = table([[4, 3], [2, 2, 3]], { loss: 'daneben' });
  act(s, 0, bid(5, 6)); act(s, 1, doubt(s));
  assert.deepEqual(s.res.loss, [2, 0]);
  assert.equal(s.p[0].n, 0);
  const u = table([[4, 1, 4], [4, 2, 1]], { loss: 'daneben' });
  act(u, 0, bid(3, 4)); act(u, 1, doubt(u));
  assert.deepEqual(u.res.loss, [0, 2]);
});

test('Genau getroffen: Alle außer dem Bieter verlieren einen Würfel, und der Bieter beginnt', () => {
  for (const loss of ['eins', 'daneben']) {
    const s = table([[4, 1, 5], [4, 2, 3], [6, 6, 5], []], { loss });
    act(s, 0, bid(3, 4)); act(s, 1, doubt(s));
    assert.deepEqual(s.res.loss, [0, 1, 1, 0]); assert.equal(s.res.right, 0);
    act(s, -1, { t: 'weiter' }); assert.equal(s.starter, 0);
  }
});

test('Jeder darf zweifeln: außer der Reihe, aber nie am eigenen Gebot oder zu spät', () => {
  const s = table([[4, 1, 5], [4, 2, 3], [6, 6, 1], []], { doubt: 'jeder' });
  act(s, 0, bid(5, 4));
  no(s, 0, doubt(s), /eigenes/); no(s, 3, doubt(s));
  act(s, 1, bid(6, 4));
  no(s, 2, { t: 'zweifel', k: 1 }, /neues Gebot/);
  act(s, 2, doubt(s));
  assert.equal(s.res.doubter, 2); assert.equal(s.res.bidder, 1);
});

test('Zeigen und neu würfeln: gezeigte Würfel bleiben liegen, mindestens einer wird neu geworfen', () => {
  const s = table([[4, 1, 5, 2], [4, 2, 3, 3]], { show: true, doubt: 'jeder' });
  no(s, 0, bid(3, 4, [0, 1, 2, 3])); no(s, 0, bid(3, 4, [0, 0])); no(s, 0, bid(3, 4, [9])); no(s, 0, bid(3, 4, 'x')); no(s, 0, bid(3, 4, [0.5]));
  act(s, 0, bid(3, 4, [0, 1]));
  assert.deepEqual(s.shown[0], [4, 1]); assert.equal(s.dice[0].length, 2);
  assert.equal(s.phase, 'nachwurf'); assert.deepEqual(rules.turn(s), [0]);
  no(s, 1, doubt(s)); no(s, 1, bid(4, 4));
  act(s, 0, { t: 'wurf' });
  assert.equal(s.phase, 'bieten'); assert.equal(s.turn, 1);
  assert.deepEqual(s.shown[0], [4, 1]); assert.equal(s.dice[0].length, 2);
  s.dice[0] = [4, 6];
  act(s, 1, doubt(s));
  assert.equal(s.res.count, 4);
  act(s, 0, { t: 'weiter' }); act(s, 1, { t: 'weiter' });
  act(s, 0, { t: 'wurf' });
  assert.equal(s.dice[0].length, 4); assert.deepEqual(s.shown[0], []);
});

test('Weiter geht es, wenn alle Menschen getippt haben oder die Zeit um ist', () => {
  const s = table([[4, 1], [4, 2], [6, 6]]);
  s.p[2].bot = true;
  act(s, 0, bid(5, 4)); act(s, 1, doubt(s));
  assert.equal(rules.auto(s).a.t, 'weiter'); assert.ok(rules.auto(s).ms > 3000);
  act(s, 0, { t: 'weiter' }); assert.equal(s.phase, 'offen');
  act(s, 1, { t: 'weiter' }); assert.equal(s.phase, 'wurf');
  assert.equal(rules.auto(s), null);
});

test('Ausgeschiedene sind raus, der Letzte mit Würfeln gewinnt, nur der Spielleiter startet neu', () => {
  const s = table([[4], [2], [3]]);
  act(s, 0, bid(3, 4)); act(s, 1, doubt(s)); act(s, -1, { t: 'weiter' });
  assert.deepEqual(rules.turn(s), [1, 2]);
  no(s, 0, { t: 'wurf' });
  act(s, 1, { t: 'wurf' }); act(s, 2, { t: 'wurf' });
  s.dice = [[], [2], [3]]; assert.equal(s.turn, 1);
  act(s, 1, bid(1, 2)); assert.equal(s.turn, 2); act(s, 2, doubt(s)); act(s, -1, { t: 'weiter' });
  assert.ok(rules.over(s)); assert.deepEqual(rules.turn(s), []);
  assert.deepEqual(rules.view(s, 0).places, [3, 1, 2]);
  assert.equal(s.p[1].wins, 1);
  no(s, 1, { t: 'nochmal' });
  act(s, 0, { t: 'nochmal' });
  assert.equal(s.phase, 'wurf'); assert.deepEqual(s.p.map((p) => p.n), [5, 5, 5]); assert.equal(s.p[1].wins, 1);
});

test('Sicht: Fremde Würfel stehen erst nach dem Aufdecken darin', () => {
  const s = table([[4, 1, 5, 2], [4, 2, 3, 3], [6, 6, 6, 6]], { show: true });
  act(s, 0, bid(3, 4, [0])); act(s, 0, { t: 'wurf' });
  for (const seat of [0, 1, 2, null]) {
    const v = rules.view(s, seat);
    assert.deepEqual(v.my, seat === null ? [] : s.dice[seat]);
    assert.equal(v.dice, null);
    assert.deepEqual(v.p.map((p) => p.shown), [[4], [], []]);
    assert.ok(rules.valid(JSON.parse(JSON.stringify(v))));
    const text = JSON.stringify({ ...v, my: null });
    assert.ok(!text.includes('6,6,6'), 'nichts von Platz 2');
  }
  act(s, 1, doubt(s));
  assert.deepEqual(rules.view(s, null).dice[2], [6, 6, 6, 6]);
  assert.equal(rules.view(s, null).total, 12, 'Würfelzahl verrät nicht schon das Ergebnis');
});

test('Sicht: kaputter Inhalt wird nicht gezeichnet', () => {
  const v = JSON.parse(JSON.stringify(rules.view(table([[4, 1], [4, 2]]), 0)));
  assert.ok(rules.valid(v));
  for (const bad of [null, {}, { ...v, my: ['<img>'] }, { ...v, my: [9] }, { ...v, p: [] }, { ...v, turn: 5 }, { ...v, phase: 'x' }, { ...v, bids: [{ seat: 0, n: '<b>', v: 3 }] }, { ...v, dice: [[1], 'x'] }, { ...v, p: v.p.map((p) => ({ ...p, n: '<i>' })) }, { ...v, phase: 'offen' }]) assert.ok(!rules.valid(bad), JSON.stringify(bad));
});

test('Ganzer Tisch: Mitspieler können mit umgebauter App nichts erzwingen und nichts sehen', () => {
  const sent = [];
  let subs = null;
  const room = { on: (e, f) => { if (e === 'game') subs = f; return () => {}; }, sendGame: (o) => sent.push({ to: null, o }), sendTo: (to, o) => sent.push({ to, o }), isOnline: () => true };
  const ctx = { room, me: 'h0', host: 'h0', isHost: true, gameId: 'g', cfg: normalize(), roster: people(3), save() {}, load: () => null };
  const h = new Host(ctx, rules, { onView() {} }, { rnd: makeDice(makeRng(3)), pulse: 1e6 });
  try {
    const from = (id, a, n) => subs({ from: id, priv: true, data: { u: 'p', g: 'g', k: 'a', id: 'x' + n, q: h.seq, a } });
    h.act({ t: 'wurf' }); from('h1', { t: 'wurf' }, 1); from('h2', { t: 'wurf' }, 2);
    assert.equal(h.s.phase, 'bieten');
    h.s.turn = 0;
    const q = h.seq;
    from('h1', { t: 'biete', n: 1, v: 3 }, 3); from('h1', { t: 'weiter' }, 4); from('h1', { t: 'wurf', dice: [1, 1, 1, 1, 1] }, 5); from('fremd', { t: 'biete', n: 1, v: 3 }, 6);
    assert.equal(h.seq, q);
    for (const { to, o } of sent) if (o.k === 'v') { assert.ok(to); const i = Number(to[1]); if (o.v.my.length) assert.deepEqual(o.v.my, h.s.dice[i]); assert.equal(o.v.dice, null); }
  } finally { h.stop(); }
});
