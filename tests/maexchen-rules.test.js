// Mäxchen: Regeln, Sicht je Platz, Schutz gegen unerlaubte Züge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice, RuleError, Host } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { normalize, problems, chips } from '../src/maexchen/config.js';
import { rulesFor, ORDER, TOP, valueOf, beats, higher } from '../src/maexchen/rules.js';

const rnd = makeDice(makeRng(7));
const rules = rulesFor('h0'); // h0 leitet das Spiel
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'h' + i, name: 'H' + i, bot: false }));
// Partie, in der Platz 0 beginnt. fix: Diese Würfe kommen der Reihe nach.
function table(n, cfg = {}) {
  const s = rules.create({ players: people(n), cfg: normalize(cfg), rnd });
  s.turn = 0;
  return s;
}
const act = (s, seat, a, dice) => rules.act(s, seat, a, dice ? { ...rnd, dice: () => dice.slice() } : rnd);
const no = (s, seat, a, re) => { const before = JSON.stringify(s); assert.throws(() => act(s, seat, a), (e) => e instanceof RuleError && (!re || re.test(e.message)), JSON.stringify(a)); assert.equal(JSON.stringify(s), before, 'Stand unverändert'); };
const W = { t: 'wurf' }; const Z = { t: 'zweifel' }; const G = { t: 'glaub' };
const say = (v) => ({ t: 'sag', v });
// Platz i würfelt dice und sagt v an.
const go = (s, i, dice, v) => { act(s, i, W, dice); act(s, i, say(v)); };
const lives = (s) => s.p.map((p) => p.lives);

test('Einstellungen: Standard, fremder Inhalt und Kurzform', () => {
  assert.deepEqual(normalize(), { roll: 'beides', lives: 3, lie: 2, blind: false, time: 0 });
  assert.deepEqual(normalize({ roll: 7, lives: 99, lie: '<b>', blind: 'ja', time: -3 }), normalize());
  assert.deepEqual(normalize({ roll: 'knopf', lives: 5, lie: 1, blind: true, time: 60 }), { roll: 'knopf', lives: 5, lie: 1, blind: true, time: 60 });
  assert.equal(problems(normalize(), 1).length, 1); assert.deepEqual(problems(normalize(), 8), []); assert.equal(problems(normalize(), 9).length, 1);
  assert.ok(chips(normalize({ blind: true, time: 30, roll: 'knopf' })).length === 5);
});

test('Reihenfolge: 31 ist am kleinsten, dann bis 65, dann die Pasche, 21 schlägt alles', () => {
  assert.deepEqual(ORDER, [31, 32, 41, 42, 43, 51, 52, 53, 54, 61, 62, 63, 64, 65, 11, 22, 33, 44, 55, 66, 21]);
  assert.equal(TOP, 21);
  assert.equal(valueOf([3, 4]), 43); assert.equal(valueOf([1, 2]), 21); assert.equal(valueOf([5, 5]), 55);
  assert.ok(beats(11, 65)); assert.ok(beats(21, 66)); assert.ok(!beats(43, 43)); assert.ok(beats(31, null));
  assert.deepEqual(higher(55), [66, 21]); assert.deepEqual(higher(21), []); assert.equal(higher(null).length, 21);
});

test('Würfeln, ansagen, der Nächste glaubt und würfelt selbst', () => {
  const s = table(3);
  assert.equal(s.phase, 'wurf'); assert.deepEqual(rules.turn(s), [0]);
  no(s, 1, W, /nicht dran/); no(s, 0, say(31)); no(s, 0, Z); no(s, 0, G);
  act(s, 0, W, [3, 4]);
  assert.equal(s.phase, 'sagen');
  no(s, 0, W, /schon/); no(s, 1, say(43), /nicht dran/);
  act(s, 0, say(43));
  assert.equal(s.phase, 'wahl'); assert.deepEqual(rules.turn(s), [1]);
  no(s, 1, G); no(s, 1, say(51)); no(s, 2, Z, /nicht dran/); no(s, 0, Z, /nicht dran/);
  act(s, 1, W, [1, 3]);
  assert.equal(s.phase, 'sagen');
  for (const v of [43, 42, 31]) no(s, 1, say(v), /mehr/);
  for (const v of [12, 99, '51', null, 51.5, undefined, [51], { v: 51 }]) no(s, 1, say(v));
  act(s, 1, say(51));
  assert.deepEqual(s.claims.map((c) => [c.seat, c.v]), [[0, 43], [1, 51]]); assert.equal(s.turn, 2);
});

test('Anzweifeln: Der Lügner verliert ein Leben, bei der Wahrheit der Zweifler. Wer verliert, beginnt', () => {
  const s = table(3);
  go(s, 0, [3, 4], 54);
  act(s, 1, Z);
  assert.equal(s.phase, 'offen'); assert.deepEqual(lives(s), [2, 3, 3]);
  assert.deepEqual(s.res, { t: 'zweifel', who: 0, by: 1, v: 54, dice: [3, 4], ok: false, loser: 0, cost: 1 });
  act(s, -1, { t: 'weiter' });
  assert.equal(s.turn, 0); assert.equal(s.phase, 'wurf'); assert.equal(s.round, 2); assert.deepEqual(s.claims, []);
  go(s, 0, [6, 5], 65); act(s, 1, Z);
  assert.deepEqual(lives(s), [2, 2, 3]); assert.equal(s.res.ok, true); assert.equal(s.res.loser, 1);
  act(s, -1, { t: 'weiter' });
  assert.equal(s.turn, 1);
  go(s, 1, [6, 5], 61); act(s, 2, Z); // weniger angesagt als gewürfelt ist keine Lüge
  assert.equal(s.res.loser, 2); assert.equal(s.res.ok, true);
});

test('Das 21er: glauben kostet ein Leben ohne Nachsehen, anzweifeln zwei, gelogen je nach Einstellung', () => {
  const s = table(3);
  go(s, 0, [1, 2], 21);
  no(s, 1, W, /geht nicht/);
  act(s, 1, G);
  assert.deepEqual(lives(s), [3, 2, 3]);
  assert.equal(s.res.t, 'glaub'); assert.equal(s.res.dice, null); assert.equal(s.res.ok, null);
  for (const i of [0, 1, 2, null]) assert.ok(!('dice' in rules.view(s, i)) && rules.view(s, i).res.dice === null, 'bleibt verdeckt');

  const t = table(3);
  go(t, 0, [2, 1], 21); act(t, 1, Z);
  assert.deepEqual(lives(t), [3, 1, 3]); assert.equal(t.res.cost, 2);

  for (const lie of [1, 2]) { const u = table(3, { lie }); go(u, 0, [6, 6], 21); act(u, 1, Z); assert.deepEqual(lives(u), [3 - lie, 3, 3]); }

  // Heimlich gewürfelt und kleiner angesagt: ein ganz normaler Zweifel
  const v = table(3); go(v, 0, [2, 1], 54); act(v, 1, Z);
  assert.deepEqual(lives(v), [3, 2, 3]);
});

test('Ungesehen weitergeben: nur wenn eingeschaltet, höher als vorher, dieselben Würfel', () => {
  const off = table(3); go(off, 0, [3, 4], 43); no(off, 1, { t: 'blind', v: 51 }, /ausgeschaltet/);
  const s = table(3, { blind: true });
  no(s, 0, { t: 'blind', v: 51 });
  go(s, 0, [6, 5], 43);
  no(s, 1, { t: 'blind', v: 43 }, /mehr/); no(s, 1, { t: 'blind', v: '51' });
  act(s, 1, { t: 'blind', v: 51 });
  assert.equal(s.turn, 2); assert.deepEqual(s.claims[1], { seat: 1, v: 51, blind: true });
  assert.equal(rules.view(s, 1).my, null, 'wer weitergibt, hat nichts gesehen'); assert.deepEqual(rules.view(s, 0).my, [6, 5]);
  act(s, 2, Z);
  assert.equal(s.res.loser, 2); assert.equal(s.res.who, 1);
  const t = table(2, { blind: true }); go(t, 0, [6, 5], 43); act(t, 1, { t: 'blind', v: 51 }); act(t, 0, { t: 'blind', v: 65 });
  assert.deepEqual(t.claims[2], { seat: 0, v: 65 }, 'wer selbst gewürfelt hat, hat nachgesehen');
  const m = table(2, { blind: true }); go(m, 0, [6, 6], 21); no(m, 1, { t: 'blind', v: 21 }, /mehr/);
});

test('Ausscheiden, überspringen, gewinnen, noch eine Partie', () => {
  const s = table(3);
  s.p[1].lives = 1;
  go(s, 0, [6, 5], 65); act(s, 1, Z);
  assert.equal(s.p[1].lives, 0);
  act(s, -1, { t: 'weiter' });
  assert.equal(s.turn, 2, 'Der Nächste beginnt, wenn der Verlierer raus ist');
  go(s, 2, [6, 5], 65);
  assert.equal(s.turn, 0);
  go(s, 0, [1, 2], 21); assert.equal(s.turn, 2, 'Platz 1 wird übersprungen');
  act(s, 2, Z); act(s, -1, { t: 'weiter' });
  assert.deepEqual(lives(s), [3, 0, 1]);
  s.turn = 0; go(s, 0, [1, 2], 21); act(s, 2, Z);
  assert.equal(s.res.cost, 1, 'mehr als da ist, kann man nicht verlieren');
  assert.ok(!rules.over(s)); act(s, -1, { t: 'weiter' });
  assert.ok(rules.over(s)); assert.deepEqual(rules.view(s, 0).places, [1, 3, 2]); assert.equal(s.p[0].wins, 1);
  assert.deepEqual(rules.turn(s), []);
  no(s, 1, { t: 'nochmal' }, /Spielleiter/); act(s, 0, { t: 'nochmal' });
  assert.deepEqual(lives(s), [3, 3, 3]); assert.equal(s.phase, 'wurf'); assert.equal(s.p[0].wins, 1); assert.equal(s.round, 1);
});

test('Weiter: sobald alle Menschen getippt haben, Unsinn wird abgelehnt', () => {
  const s = table(3); go(s, 0, [3, 4], 54); act(s, 1, Z);
  assert.ok(rules.auto(s).ms > 1000); assert.deepEqual(rules.turn(s), []);
  act(s, 0, { t: 'weiter' }); no(s, 0, { t: 'weiter' }); act(s, 2, { t: 'weiter' });
  assert.equal(s.phase, 'offen'); act(s, 1, { t: 'weiter' }); assert.equal(s.phase, 'wurf');
  for (const a of [{ t: 'weiter' }, { t: 'nochmal' }, { t: 'constructor' }, { t: '__proto__' }, { t: 'toString' }, { t: 'quatsch' }]) no(s, 0, a);
  for (const a of [W, Z, G, say(31), { t: 'nochmal' }]) no(s, -1, a);
});

test('Sicht: Den Wurf kennt nur, wer gewürfelt hat, auch nicht indirekt', () => {
  const s = table(4);
  act(s, 0, W, [3, 4]);
  for (const who of [1, 2, 3, null]) {
    const t = structuredClone(s); t.dice = [6, 6];
    assert.deepEqual(rules.view(s, who), rules.view(t, who), 'gleiche Sicht, egal was fiel'); assert.equal(rules.view(s, who).my, null);
  }
  assert.deepEqual(rules.view(s, 0).my, [3, 4]);
  act(s, 0, say(61));
  for (const who of [1, 2, 3, null]) { const t = structuredClone(s); t.dice = [6, 6]; assert.deepEqual(rules.view(s, who), rules.view(t, who)); }
  // Computer denken gleich lange, egal ob gelogen wird
  const long = (d) => rules.think ? rules.think({ ...s, dice: d }, 1, makeDice(makeRng(3))) : 0;
  assert.equal(long([1, 2]), long([6, 6]));
  act(s, 1, W, [5, 5]);
  assert.equal(rules.view(s, 0).my, null, 'der alte Wurf ist weg'); assert.deepEqual(rules.view(s, 1).my, [5, 5]);
  assert.equal(rules.view(s, 77).me, null);
});

test('Eine kaputte Sicht wird nicht gezeichnet, jede echte schon', () => {
  const s = table(3, { blind: true }); const all = [];
  const see = () => { for (const i of [0, 1, 2, null]) all.push(JSON.parse(JSON.stringify(rules.view(s, i)))); };
  see(); act(s, 0, W, [3, 4]); see(); act(s, 0, say(54)); see(); act(s, 1, { t: 'blind', v: 61 }); see(); act(s, 2, Z); see(); act(s, -1, { t: 'weiter' }); see();
  s.turn = 0; go(s, 0, [6, 6], 21); act(s, 1, G); see();
  s.p[1].lives = 0; s.p[2].lives = 0; act(s, -1, { t: 'weiter' }); see();
  for (const v of all) assert.ok(rules.valid(v), v.phase);
  const v = all[0];
  for (const bad of [null, 7, {}, { ...v, p: 'x' }, { ...v, p: [v.p[0]] }, { ...v, turn: 9 }, { ...v, turn: null }, { ...v, phase: '<b>' }, { ...v, my: [7, 1] }, { ...v, my: [1] }, { ...v, claims: [{ seat: 0, v: 99 }] }, { ...v, phase: 'offen', res: null }, { ...v, phase: 'ende' }, { ...v, phase: 'wahl', claims: [] }, { ...v, p: v.p.map((p) => ({ ...p, lives: 1e9 })) }, { ...v, cfg: null }, { ...v, p: v.p.map((p) => ({ ...p, name: { toString: 1 } })) }]) assert.ok(!rules.valid(bad), JSON.stringify(bad));
});

test('Beim Spielleiter: fremde Absender, falscher Platz und alte Züge kommen nicht durch', () => {
  const sent = []; let onGame = null;
  const room = { on: (k, f) => { if (k === 'game') onGame = f; return () => {}; }, sendGame() {}, sendTo: (id, d) => sent.push([id, d]), isOnline: () => true };
  const roster = people(3); let view = null;
  const h = new Host({ me: 'h0', host: 'h0', isHost: true, gameId: 'g', cfg: normalize(), roster, room }, rules, { onView: (v) => { view = v; } }, { rnd: { ...rnd, dice: () => [3, 4], int: () => 1 } });
  try {
    assert.equal(view.turn, 1);
    const from = (id, a, o = {}) => onGame({ from: id, priv: true, data: { u: 'p', g: 'g', k: 'a', id: String(Math.random()).slice(2, 12), q: h.seq, a, ...o } });
    from('h2', W); from('fremd', W); from('h1', W, { g: 'andere' }); onGame({ from: 'h1', priv: false, data: { u: 'p', g: 'g', k: 'a', id: 'x', q: h.seq, a: W } });
    assert.equal(h.s.phase, 'wurf');
    const old = h.seq; from('h1', W); assert.equal(h.s.phase, 'sagen');
    from('h1', say(65), { q: old }); assert.equal(h.s.phase, 'sagen', 'Zug zu einem alten Stand');
    // Nur h1 bekommt den Wurf geschickt.
    const last = (id) => sent.filter(([x]) => x === id).at(-1)[1].v;
    assert.deepEqual(last('h1').my, [3, 4]); assert.equal(last('h2').my, null); assert.equal(view.my, null);
    from('h1', say(65)); from('h1', Z); from('h0', Z);
    assert.equal(h.s.phase, 'wahl'); assert.equal(h.s.turn, 2);
    assert.ok(!sent.some(([id, d]) => id !== 'h1' && /"my":\[/.test(JSON.stringify(d))), 'kein anderes Gerät hat den Wurf je bekommen');
  } finally { h.stop(); }
});
