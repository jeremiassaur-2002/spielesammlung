// Wurmklau: Regeln, Schutz vor fremden Zügen und die gemeinsame Partie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, Host, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { normalize, problems, chips } from '../src/wurm/config.js';
import { PLATES, WORM, canRoll, chanceOf, cleanAction, freeFaces, wormsIn, wormsOf, offers, openPlates, rulesFor, sumOf, topOf, valid, winnersOf } from '../src/wurm/rules.js';
import { bot } from '../src/wurm/bots.js';

const R = rulesFor('h0', bot);
const ids = (n) => Array.from({ length: n }, (_, i) => ({ id: 'h' + i, name: 'N' + i }));
const make = (n = 3, cfg = {}, first = 0) => R.create({ players: ids(n), cfg, rnd: { int: () => first } });
// Legt Teller zu jemandem auf den Stapel (von unten nach oben).
const give = (s, seat, ...bags) => { for (const b of bags) { s.p[seat].pile.push(b); s.row[b - 21] = 2; } };
const shut = (s, ...bags) => { for (const b of bags) s.row[b - 21] = 1; };
const roll = (s, dice, a = {}) => R.act(s, s.turn, { t: 'wurf', ...a }, { dice: (n) => { assert.equal(n, dice.length, 'so viele Würfel sind übrig'); return dice.slice(); }, int: () => 0 });
const act = (s, a, seat = s.turn) => R.act(s, seat, a, { dice: () => assert.fail('hier wird nicht gewürfelt'), int: () => 0 });
const deny = (fn, re) => assert.throws(fn, (e) => e.name === 'Error' && re.test(e.message));

test('Teller: 21 bis 36, je vier mit 1 bis 4 Würmern', () => {
  assert.equal(PLATES.length, 16); assert.equal(PLATES[0], 21); assert.equal(PLATES[15], 36);
  assert.deepEqual(PLATES.map(wormsIn), [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4]);
});

test('Ein Zug: Sorte wählen, umentscheiden, weiter würfeln, Teller nehmen', () => {
  const s = make();
  deny(() => act(s, { t: 'sel', face: 6 }), /Erst würfeln/);
  roll(s, [6, 6, 6, 5, 5, 1, 2, 3]);
  assert.deepEqual(freeFaces(s), [1, 2, 3, 5, 6]); assert.equal(s.sel, null);
  deny(() => roll(s, [1]), /Sorte/);
  act(s, { t: 'sel', face: 5 }); assert.equal(s.sel, 5); assert.deepEqual(s.kept, []);
  act(s, { t: 'sel', face: 6 });
  deny(() => act(s, { t: 'sel', face: 4 }), /Sorte/);
  deny(() => act(s, { t: 'nimm', plate: 21 }), /bekommst du damit nicht/);
});

test('Summe: Würmer zählen 5, ohne Wurm gibt es keinen Teller', () => {
  assert.equal(sumOf([[6, 3], [4, 2]]), 23);
  const s = make();
  assert.deepEqual(offers(s, [[5, 4], [4, 1]]), []);
  assert.deepEqual(offers(s, [[6, 4], [4, 1]]), [{ plate: 24, from: null }]);
  assert.deepEqual(offers(s, [[6, 4]]), [], '20 reicht nicht');
  assert.deepEqual(offers(s, [[6, 8]]), [{ plate: 36, from: null }], 'mehr als 36 gibt die höchste');
});

test('Ist die Zahl weg oder zu, gibt es den nächstkleineren offenen aus der Kammer', () => {
  const s = make();
  give(s, 1, 27, 22); shut(s, 26);
  assert.deepEqual(offers(s, [[6, 4], [4, 1], [3, 1]]), [{ plate: 25, from: null }]);
  give(s, 0, 21, 23, 24, 25);
  assert.deepEqual(offers(s, [[6, 4], [1, 1]]), [], 'nichts Kleineres mehr da');
});

test('Klauen nur mit genau der obersten Zahl eines anderen, freiwillig', () => {
  const s = make(3, {}, 0);
  give(s, 1, 30, 27); give(s, 2, 24); give(s, 0, 21);
  assert.deepEqual(offers(s, [[6, 5], [2, 1]]), [{ plate: 27, from: 1 }, { plate: 26, from: null }]);
  assert.deepEqual(offers(s, [[6, 5], [5, 1]]), [{ plate: 29, from: null }], 'die 30 liegt unten im Stapel');
  assert.deepEqual(offers(s, [[6, 4], [1, 1]]), [], 'der eigene Teller zählt nicht');
  s.kept = [[6, 5]]; s.dice = [2, 3, 3]; s.phase = 'wahl';
  const t = structuredClone(s);
  act(s, { t: 'nimm', face: 2, plate: 27 });
  assert.deepEqual([s.p[0].pile, s.p[1].pile, s.p[0].steals, s.turn, s.phase], [[21, 27], [30], 1, 1, 'start']);
  assert.equal(s.row[27 - 21], 2);
  act(t, { t: 'nimm', face: 2, plate: 26 });
  assert.deepEqual([t.p[0].pile, t.p[1].pile, t.p[0].steals], [[21, 26], [30, 27], 0]);
});

test('Patzer: nur Sorten, die schon beiseite liegen', () => {
  const s = make(); give(s, 0, 25, 29);
  roll(s, [6, 6, 6, 4, 4, 1, 2, 3]);
  roll(s, [6, 6, 6, 6, 6], { face: 6 });
  assert.equal(s.phase, 'patzer');
  assert.deepEqual(s.res, { why: 'doppelt', back: 29, shut: 36 });
  assert.deepEqual([s.p[0].pile, s.row[29 - 21], s.row[15], s.p[0].busts], [[25], 0, 1, 1]);
  deny(() => act(s, { t: 'wurf' }), /nicht dran/);
  deny(() => act(s, { t: 'weiter' }), /Unbekannter Zug/);
  R.act(s, -1, { t: 'weiter' });
  assert.deepEqual([s.phase, s.turn, s.kept, s.dice, s.res], ['start', 1, [], null, null]);
});

test('Patzer, sobald keine Wahl mehr weiterführt', () => {
  // Der letzte Würfel bringt keinen Wurm.
  const run = (first, face, count, dice) => { const x = make(); give(x, 0, 23); Object.assign(x, { phase: 'wahl', kept: [first], dice: [...Array(count).fill(face), ...dice.map(() => 3)] }); roll(x, dice, { face }); return x; };
  assert.equal(run([5, 5], 4, 2, [2]).res.why, 'ohne');
  assert.equal(run([1, 4], 2, 3, [6]).res.why, 'wenig');
  const ok = run([5, 5], 4, 2, [6]);
  assert.deepEqual([ok.phase, ok.sel, offers(ok, [...ok.kept, [6, 1]])[0]], ['wahl', 6, { plate: 36, from: null }], 'eine einzige Sorte ist gleich gewählt');
  deny(() => roll(ok, [], { face: 6 }), /nicht weiter würfeln/);
  act(ok, { t: 'nimm', face: 6, plate: 36 });
  assert.deepEqual(ok.p[0].pile, [23, 36]);
});

test('Patzer-Regel Original: ohne eigenen Teller passiert nichts, der eigene höchste bleibt offen', () => {
  const bust = (cfg, own, closed = []) => { const s = make(3, cfg); give(s, 0, ...own); shut(s, ...closed); Object.assign(s, { phase: 'wahl', kept: [], dice: [1, 6, 6, 6, 6, 6, 6, 6] }); roll(s, [6], { face: 6 }); return s; };
  assert.deepEqual(bust({}, []).res, { why: 'doppelt', back: null, shut: null });
  assert.deepEqual(bust({}, [36]).res, { why: 'doppelt', back: 36, shut: null });
  assert.equal(bust({}, [36]).row[15], 0);
  assert.deepEqual(bust({}, [30], [36, 35]).res, { why: 'doppelt', back: 30, shut: 34 });
  assert.deepEqual(bust({ shut: 'immer' }, []).res, { why: 'doppelt', back: null, shut: 36 });
  const x = bust({ shut: 'immer' }, [36]);
  assert.deepEqual([x.res, x.row[15]], [{ why: 'doppelt', back: 36, shut: 36 }, 1]);
});

test('Ende: kein offener Teller mehr; die meisten Würmer, dann der höchste Teller', () => {
  const s = make(2);
  give(s, 0, 33); give(s, 1, 29, 21); shut(s, ...PLATES.filter((b) => ![33, 29, 21, 22].includes(b)));
  Object.assign(s, { phase: 'wahl', turn: 1, kept: [[6, 4]], dice: [1, 1, 3, 3] });
  act(s, { t: 'nimm', face: 1, plate: 22 });
  assert.deepEqual([s.phase, s.winners, wormsOf(s.p[1])], ['ende', [1], 5]);
  assert.ok(R.over(s)); assert.deepEqual(R.turn(s), []);
  const w = (a, b) => { const x = make(2); give(x, 0, ...a); give(x, 1, ...b); return winnersOf(x); };
  assert.deepEqual(w([36], [33]), [0]); assert.deepEqual(w([29, 21], [33]), [1]); assert.deepEqual(w([], []), [0, 1]);
  // Schließt ein Patzer die letzte, ist nach der Pause ebenfalls Schluss.
  const e = make(2, { shut: 'immer' }); shut(e, ...PLATES.slice(1)); Object.assign(e, { phase: 'wahl', dice: [1, 6, 6, 6, 6, 6, 6, 6] });
  roll(e, [6], { face: 6 }); assert.equal(e.phase, 'patzer'); R.act(e, -1, { t: 'weiter' }); assert.equal(e.phase, 'ende');
});

test('Chance und Weiterwürfeln', () => {
  assert.equal(chanceOf([]), 1); assert.equal(chanceOf([[1, 8]]), 0);
  assert.ok(Math.abs(chanceOf([[1, 3], [2, 4]]) - 2 / 3) < 1e-9);
  assert.equal(canRoll([[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]]), false, 'alle Sorten weg, zwei Würfel übrig');
});

test('Fremde Züge: nur bekannte Felder, nur wer dran ist, gewürfelt wird beim Spielleiter', () => {
  assert.deepEqual(cleanAction({ t: 'wurf', face: 6, dice: [6, 6], seat: 1, kept: [] }), { t: 'wurf', face: 6 });
  assert.deepEqual(cleanAction({ t: 'nimm', face: '6', plate: 99, pc: 1 }), { t: 'nimm' });
  for (const t of ['weiter', 'toString', '__proto__', 'constructor', '']) assert.equal(cleanAction({ t }), null, t);
  const s = make();
  for (const [seat, a] of [[1, { t: 'wurf' }], [0, { t: 'nimm', face: 6, plate: 36 }], [0, { t: 'neu' }], [0, { t: 'weiter' }], [-1, { t: 'wurf' }], [-1, { t: 'weiter' }]]) deny(() => act(s, a, seat), /./);
  assert.equal(s.phase, 'start');
});

test('Noch eine Partie startet nur der Spielleiter nach dem Ende', () => {
  const s = make(3); give(s, 1, 30); s.phase = 'ende'; s.winners = [1]; const { evn } = s;
  deny(() => act(s, { t: 'neu' }, 1), /Spielleiter/);
  R.act(s, 0, { t: 'neu' }, { int: () => 2 });
  assert.deepEqual([s.phase, s.turn, openPlates(s).length, topOf(s.p[1]), s.winners], ['start', 2, 16, null, null]);
  assert.ok(s.evn >= evn);
});

test('Ganze Partien: jeder Teller ist immer genau einmal da und die Sicht bleibt gültig', () => {
  const rnd = makeDice(makeRng(5));
  for (let g = 0; g < 60; g++) {
    const n = 2 + (g % 6); const s = R.create({ players: ids(n), cfg: { shut: g % 2 ? 'immer' : 'original' }, rnd });
    for (let k = 0; !R.over(s); k++) {
      assert.ok(k < 5000, 'endet');
      if (R.auto(s)) R.act(s, -1, R.auto(s).a, rnd);
      else { const [i] = R.turn(s); R.act(s, i, g % 3 ? R.bot(R.view(s, i), 'leicht', rnd) : R.safe(R.view(s, i)), rnd); }
      const owned = s.p.flatMap((p) => p.pile);
      assert.equal(new Set(owned).size, owned.length);
      assert.deepEqual(PLATES.filter((b) => s.row[b - 21] === 2), owned.slice().sort((a, b) => a - b));
      assert.ok(valid(JSON.parse(JSON.stringify(R.view(s, null)))), 'Sicht ' + s.phase);
    }
    assert.ok(s.winners.length >= 1);
  }
});

test('Eine verbogene Sicht wird nicht gezeichnet; Kennungen und Sonderstufen stehen nicht darin', () => {
  const s = R.create({ players: [{ id: 'geheim-a', name: 'A' }, { id: 'geheim-b', name: 'B', bot: true, lvl: 'allwissend' }], cfg: {}, rnd: { int: () => 0 } });
  give(s, 1, 24); roll(s, [1, 2, 3, 4, 5, 6, 6, 6]);
  const good = JSON.stringify(R.view(s, 0));
  assert.ok(!/geheim|allwissend/.test(good)); assert.ok(valid(JSON.parse(good)));
  const bent = [(v) => { v.turn = 7; }, (v) => { v.dice[0] = '<b>'; }, (v) => { v.dice.pop(); }, (v) => { v.row[0] = 3; }, (v) => { v.row.pop(); }, (v) => { v.p[1].pile = [24, 24]; }, (v) => { v.p[1].pile = [25]; }, (v) => { v.p[0].name = 5; }, (v) => { v.kept = [[6, 9]]; },
    (v) => { v.kept = [[1, 0]]; }, (v) => { v.sel = 7; }, (v) => { v.phase = 'x'; }, (v) => { v.phase = 'patzer'; }, (v) => { v.phase = 'ende'; }, (v) => { v.winners = [0]; }, (v) => { v.ev = [{ i: 1, e: 'nimm', seat: 0, plate: '<img>', from: null }]; }, (v) => { v.ev = [{ i: 1, e: 'constructor' }]; }, (v) => { v.p = [v.p[0]]; }, (v) => { v.me = 9; }, (v) => { v.cfg = null; }];
  for (const f of bent) { const v = JSON.parse(good); f(v); assert.equal(valid(v), false, String(f)); }
  assert.equal(valid(null), false);
});

test('Einstellungen: Unsinn fällt auf den Standard zurück', () => {
  assert.deepEqual(normalize(), { shut: 'original', chance: false, roll: 'beides', timer: 0 });
  assert.deepEqual(normalize({ shut: '__proto__', chance: 'ja', roll: 5, timer: 7 }), normalize(null));
  assert.equal(problems({}, 1).length, 1); assert.equal(problems({}, 7).length, 0); assert.equal(problems({}, 8).length, 1);
  assert.deepEqual(chips({}), ['Schütteln oder Knopf']);
  assert.equal(chips({ shut: 'immer', chance: true, timer: 40, roll: 'knopf' }).length, 4);
});

// ---------- Mit Netz ----------
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
async function until(fn, ms = 8000) { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await wait(3); } }
function table({ humans = 2, bots = 1, cfg = {}, loss = 0, delay = 0.002, rnd = makeDice(makeRng(4)) } = {}) {
  const next = makeRng(8); const rooms = new Map(); const log = [];
  const pass = (from, to, data, priv) => { const text = JSON.stringify(data); log.push({ from, to, text }); if (next() / 4294967296 < loss) return; setTimeout(() => { const r = rooms.get(to); if (r) for (const f of [...r]) f({ from, data: JSON.parse(text), priv }); }, 1); };
  const room = (id) => { const subs = new Set(); rooms.set(id, subs); return { on: (e, f) => { if (e === 'game') subs.add(f); return () => subs.delete(f); }, isOnline: () => true, sendGame: (o) => { for (const k of rooms.keys()) if (k !== id) pass(id, k, o, false); }, sendTo: (to, o) => pass(id, to, o, true) }; };
  const roster = [...ids(humans), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: 'mittel' }))];
  const views = []; const errs = [];
  const all = Array.from({ length: humans }, (_, i) => { const ctx = { room: room('h' + i), me: 'h' + i, host: 'h0', isHost: i === 0, roster, gameId: 'g', cfg: normalize(cfg) }; const on = { onView: (v, m) => { views[i] = { v, m }; }, onStatus: (o) => { if (o.err) errs.push(o.err); } }; return i ? new Client(ctx, R, on, { resend: loss ? 40 : 1300, ask: 30 }) : new Host(ctx, R, on, { delay, pulse: 60, refill: 2, rnd }); });
  return { all, host: all[0], views, errs, log, stop() { all.forEach((c) => c.stop()); } };
}

for (const loss of [0, 0.15]) test(`Zwei Handys und ein Computer spielen zu Ende${loss ? ', auch wenn Nachrichten verloren gehen' : ''}`, async () => {
  const T = table({ loss, cfg: { shut: 'immer' } });
  try {
    const t0 = Date.now();
    while (T.host.s.phase !== 'ende') {
      assert.ok(Date.now() - t0 < 30000, 'hängt in ' + T.host.s.phase);
      T.views.forEach((x, i) => { if (x && x.v.turn === i && !T.all[i].busy && ['start', 'wahl'].includes(x.v.phase)) T.all[i].act(R.safe(x.v)); });
      await wait(2);
    }
    await until(() => T.views.length === 2 && T.views.every((x) => x.v.phase === 'ende'));
    for (const x of T.views) assert.deepEqual(x.v.winners, T.host.s.winners);
  } finally { T.stop(); }
});

test('Über das Netz: mitgeschickte Würfel, fremde Absender und alte Züge zählen nicht', async () => {
  const real = makeDice(makeRng(4)); const T = table({ bots: 0, delay: 1000, rnd: { ...real, int: () => 1, dice: (n) => [1, 2, 3, 4, 5, 6, 6, 6].slice(0, n) } });
  try {
    await until(() => T.views[1]);
    const s0 = T.host.s; const q = T.host.seq; let k = 0;
    const hit = (from, a, o = {}) => T.host.receive({ from, data: { u: 'p', g: 'g', k: 'a', id: 'x' + k++, q, a, ...o }, priv: true });
    hit('fremd', { t: 'wurf' }); hit('h1', { t: 'weiter' }); hit('h1', { t: 'neu' }); hit('h1', { t: 'nimm', face: 6, plate: 36 }); hit('h1', { t: 'wurf' }, { q: q - 1 });
    T.host.receive({ from: 'h1', data: { u: 'p', g: 'g', k: 'a', id: 'y', q, a: { t: 'wurf' } }, priv: false });
    assert.equal(T.host.s, s0);
    await wait(40);
    hit('h1', { t: 'wurf', dice: [6, 6, 6, 6, 6, 6, 6, 6], face: WORM });
    assert.deepEqual(T.host.s.dice, [1, 2, 3, 4, 5, 6, 6, 6]);
    const stale = T.host.seq;
    hit('h1', { t: 'sel', face: 6 }, { q: stale }); hit('h1', { t: 'wurf', face: 6 }, { q: stale });
    assert.deepEqual(T.host.s.kept, [[6, 3]], 'die Auswahl macht den wartenden Zug nicht ungültig');
    hit('h1', { t: 'wurf', face: 1 }, { q: stale });
    assert.deepEqual(T.host.s.kept, [[6, 3]], 'ein zweites Mal gilt derselbe alte Stand nicht');
  } finally { T.stop(); }
});

test('Zugzeit: läuft sie ab, spielt der Computer den Zug zügig fertig, danach gilt wieder die volle Zeit', () => {
  const s = make(2, { timer: 40 }); const rnd = makeDice(makeRng(3));
  assert.equal(R.clock(s), 40);
  R.act(s, 0, R.bot(R.view(s, 0), 'mittel', rnd), { ...rnd, dice: () => [1, 2, 3, 4, 5, 6, 6, 6] });
  assert.ok(R.clock(s) < 3);
  R.act(s, 0, { t: 'sel', face: 6 }, rnd); assert.equal(R.clock(s), 40);
});
