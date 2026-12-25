// Ländereroberung: Weltkarte, Aufträge, Regeln und was jeder sehen darf.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice, RuleError } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { AREAS, N, NEXT, ZONES, LANES, BORDERS, idOf, near } from '../src/laender/plan.js';
import { TASKS, TASK_IDS, tasksFor, needOf, missing, progress, done, areasOf, weakOf, chain, CAPE, EAST } from '../src/laender/auftrag.js';
import { create, act, turn, view, compare, income, zonesOf, reach, whyNot, countOf, flagsOf, NONE, CARDS, HAND, HELP, HOLD, START_MAX } from '../src/laender/engine.js';
import { normalize, problems, chips } from '../src/laender/config.js';
import { applyInput } from '../src/laender/settings.js';
import { looksRight } from '../src/laender/pruefen.js';
import { odds } from '../src/laender/chancen.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const rng = (seed) => makeDice(makeRng(seed));
const start = (n = 3, cfg = {}, seed = 1) => create({ players: people(n), cfg: { start: 'zufall', ...cfg }, rnd: rng(seed) });
// Würfel nach Plan, sonst Zufall
const loaded = (...rolls) => { const r = rng(5); return { ...r, dice: (n) => { const x = rolls.shift(); assert.equal(x.length, n, 'Zahl der Würfel'); return x.slice(); } }; };
const fails = (s, seat, a, re) => { const before = JSON.stringify(s); const c = JSON.parse(before); assert.throws(() => act(c, seat, a, rng(1)), (e) => e instanceof RuleError && (!re || re.test(e.message)), JSON.stringify(a)); assert.equal(JSON.stringify(s), before); };
// Eine Lage zum Ausprobieren: alles gehört Platz 1, Platz 0 bekommt list
function scene(list, { n = 3, phase = 'angriff', cfg = {} } = {}) {
  const s = start(n, { ziel: 'alles', ...cfg }); s.turn = 0; s.first = 0; s.phase = phase; s.pool = 0;
  s.own = Array(N).fill(1); s.fl = Array(N).fill(1); s.own[idOf.Outback] = 2; s.nebel = []; s.hand = s.hand.map(() => []);
  for (const [name, k] of list) { s.own[idOf[name]] = 0; s.fl[idOf[name]] = k; }
  return s;
}

test('Weltkarte: 36 Gebiete in neun Zonen, alles hängt zusammen', () => {
  assert.equal(N, 36); assert.equal(ZONES.length, 9);
  assert.ok(ZONES.every((z) => z.areas.length === 4 && z.bonus > 0));
  assert.equal(new Set(ZONES.flatMap((z) => z.areas)).size, N);
  for (let a = 0; a < N; a++) { assert.ok(NEXT[a].length >= 2, AREAS[a].name); for (const b of NEXT[a]) assert.ok(NEXT[b].includes(a) && a !== b); }
  const seen = new Set([0]); const q = [0]; while (q.length) for (const b of NEXT[q.pop()]) if (!seen.has(b)) { seen.add(b); q.push(b); }
  assert.equal(seen.size, N);
  assert.equal(BORDERS.length + LANES.length, NEXT.reduce((k, x) => k + x.length, 0) / 2);
  assert.ok(near(idOf.Yukon, idOf.Beringmeer), 'über den Rand der Karte');
  for (const z of ZONES) assert.ok(z.areas.some((a) => NEXT[a].some((b) => AREAS[b].zone !== z.id)), z.name + ' hat einen Zugang');
});

test('Start: gerechte Verteilung, verschiedene Aufträge, niemand ist schon fast fertig', () => {
  for (let n = 2; n <= 6; n++) for (let seed = 1; seed <= 25; seed++) {
    const s = start(n, {}, seed);
    const c = s.players.map((_, i) => countOf(s, i));
    assert.ok(Math.max(...c) - Math.min(...c) <= 1); assert.equal(s.own.filter((o) => o === NONE).length, n === 2 ? 12 : 0);
    assert.equal(new Set(s.task).size, n); assert.ok(s.task.every((t) => tasksFor(n).includes(t)));
    s.task.forEach((t, i) => assert.ok(missing(s.own, i, t, n) >= 2, `${n} ${seed} ${t}`));
    assert.ok(s.fl.every((f) => f >= 1 && f <= START_MAX));
    assert.equal(s.phase, 'setz'); assert.equal(s.turn, s.first); assert.equal(s.pool, income(s, s.turn));
  }
  // Zu zweit bekommt, wer nicht anfängt, zum Ausgleich mehr.
  const s = start(2); assert.equal(flagsOf(s, 1 - s.first) - flagsOf(s, s.first), 5);
});

test('Aufstellung: alle gleichzeitig, verdeckt, höchstens fünf auf ein Gebiet', () => {
  const s = create({ players: people(3), cfg: {}, rnd: rng(2) }); const r = rng(3);
  assert.equal(s.phase, 'start'); assert.deepEqual(turn(s), [0, 1, 2]);
  const plan = (i) => { const put = []; let left = s.rest[i]; for (let a = 0; a < N && left; a++) if (s.own[a] === i) { const k = Math.min(left, START_MAX - 1); put.push([a, k]); left -= k; } return put; };
  const foreign = s.own.findIndex((o) => o === 1); const mine = s.own.findIndex((o) => o === 0);
  fails(s, 0, { t: 'start', put: [[foreign, s.rest[0]]] }, /eigene/); fails(s, 0, { t: 'start', put: [[mine, s.rest[0]]] }, /höchstens/);
  fails(s, 0, { t: 'start', put: plan(0).slice(1) }, /alle/); fails(s, 0, { t: 'fertig' });
  act(s, 1, { t: 'start', put: plan(1) }, r);
  assert.deepEqual(turn(s), [0, 2]); assert.equal(view(s, 0).put[1], null); assert.deepEqual(view(s, 0).ready, [false, true, false]); assert.ok(view(s, 1).put[1]);
  assert.ok(s.fl.every((f) => f === 1), 'noch liegt nichts offen da');
  fails(s, 1, { t: 'start', put: plan(1) }, /schon/);
  act(s, 0, { t: 'start', put: plan(0) }, r); act(s, 2, { t: 'start', put: plan(2) }, r);
  assert.equal(s.phase, 'setz'); assert.equal(s.turn, s.first); assert.ok(s.fl.some((f) => f === START_MAX)); assert.ok(s.rest.every((x) => !x));
});

test('Nachschub: je drei Gebiete eins, mindestens drei, ganze Zonen extra', () => {
  const s = scene([['Nil', 1]]); assert.equal(income(s, 0), 3);
  ZONES[0].areas.concat(ZONES[1].areas, ZONES[2].areas).forEach((a) => { s.own[a] = 0; });
  assert.equal(countOf(s, 0), 13); assert.deepEqual(zonesOf(s, 0).map((z) => z.id), [0, 1, 2]);
  assert.equal(income(s, 0), 4 + ZONES[0].bonus + ZONES[1].bonus + ZONES[2].bonus);
  s.phase = 'setz'; s.pool = 5; const a = ZONES[0].areas[0];
  fails(s, 0, { t: 'setz', put: [[a, 6]] }, /So viele/); fails(s, 0, { t: 'setz', put: [[a, 2], [a, 2]] }); fails(s, 0, { t: 'setz', put: [[a, -1]] }); fails(s, 0, { t: 'setz', put: [[a, 1.5]] });
  fails(s, 0, { t: 'angriff', from: a, to: NEXT[a].find((b) => s.own[b] === 1) }, /Verteil/); fails(s, 1, { t: 'setz', put: [[idOf.Fuji, 1]] }, /nicht dran/);
  act(s, 0, { t: 'setz', put: [[a, 2]] }, rng(1)); assert.equal(s.pool, 3); assert.equal(s.phase, 'setz');
  act(s, 0, { t: 'setz', put: [[a, 3]] }, rng(1)); assert.equal(s.fl[a], 6); assert.equal(s.phase, 'angriff');
});

test('Würfel: höchste gegen höchste, bei Gleichstand gewinnt die Abwehr', () => {
  assert.deepEqual(compare([6, 4, 2], [5, 3]), [0, 2]); assert.deepEqual(compare([6, 3], [6, 2]), [1, 1]); assert.deepEqual(compare([5], [5, 1]), [1, 0]);
  assert.deepEqual(compare([5, 3], [5, 3]), [2, 0]); assert.deepEqual(compare([5, 3], [5, 3], true), [0, 2]);
});

test('Angriff: nur auf Nachbarn, mit mindestens zwei Fähnchen, danach nachziehen', () => {
  const s = scene([['Nil', 6], ['Sahel', 1]]); const { Nil, Euphrat, Sahel, Atlas, Fuji, Donau } = idOf; s.fl[Euphrat] = 2;
  fails(s, 0, { t: 'angriff', from: Nil, to: Fuji }, /Nachbarn/); fails(s, 0, { t: 'angriff', from: Sahel, to: Atlas }, /zwei/); fails(s, 0, { t: 'angriff', from: Nil, to: Sahel }, /schon/); fails(s, 0, { t: 'angriff', from: Donau, to: Euphrat }, /eigenen/);
  fails(s, 0, { t: 'angriff', from: Nil, to: 99 }); fails(s, 0, { t: 'angriff', from: 'x', to: Euphrat }); fails(s, 1, { t: 'angriff', from: Euphrat, to: Nil }, /nicht dran/);
  act(s, 0, { t: 'angriff', from: Nil, to: Euphrat }, loaded([1, 5, 5], [5, 4]));
  assert.equal(s.fl[Nil], 5); assert.equal(s.fl[Euphrat], 1); assert.equal(s.phase, 'angriff');
  act(s, 0, { t: 'angriff', from: Nil, to: Euphrat }, loaded([6, 1, 1], [5]));
  assert.equal(s.own[Euphrat], 0); assert.equal(s.phase, 'zieh'); assert.deepEqual(s.take, { from: Nil, to: Euphrat, min: 3, max: 4 });
  fails(s, 0, { t: 'fertig' }, /Zieh/); fails(s, 0, { t: 'zieh', n: 2 }); fails(s, 0, { t: 'zieh', n: 5 });
  act(s, 0, { t: 'zieh', n: 4 }, rng(1)); assert.equal(s.fl[Nil], 1); assert.equal(s.fl[Euphrat], 4); assert.equal(s.phase, 'angriff');
});

test('Durchwürfeln hört auf, wenn erobert ist oder drei Würfel fehlen', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const s = scene([['Nil', 12]]); const { Nil, Euphrat } = idOf; s.fl[Euphrat] = 6;
    act(s, 0, { t: 'sturm', from: Nil, to: Euphrat }, rng(seed));
    if (s.own[Euphrat] === 0) assert.ok(s.phase === 'zieh' || s.fl[Nil] === 1); else { assert.ok(s.fl[Nil] <= 3); assert.ok(s.fl[Euphrat] > 0); }
    assert.ok(s.fl[Nil] >= 1);
    const w = s.ev.find((e) => e.e === 'wurf'); assert.equal(12 - w.x, s.fl[Nil] + (s.own[Euphrat] === 0 ? s.fl[Euphrat] : 0));
  }
});

test('Abwehr selbst würfeln: Der Angegriffene ist dran, sein Wurf kommt vom Spielleiter', () => {
  const s = scene([['Nil', 6]], { cfg: { abwehr: 'selbst' } }); const { Nil, Euphrat } = idOf; s.fl[Euphrat] = 3;
  fails(s, 0, { t: 'sturm', from: Nil, to: Euphrat }, /selbst/);
  act(s, 0, { t: 'angriff', from: Nil, to: Euphrat }, loaded([6, 5, 1]));
  assert.equal(s.phase, 'abwehr'); assert.deepEqual(turn(s), [1]); assert.equal(s.fl[Euphrat], 3);
  fails(s, 0, { t: 'angriff', from: Nil, to: Euphrat }); fails(s, 2, { t: 'abwehr' }, /nicht dran/); fails(s, 1, { t: 'fertig' });
  act(s, 1, { t: 'abwehr', d: [6, 6] }, loaded([2, 1])); assert.equal(s.fl[Euphrat], 1); assert.deepEqual(turn(s), [0]);
  s.players[1].bot = true; act(s, 0, { t: 'sturm', from: Nil, to: Euphrat }, rng(1)); assert.notEqual(s.phase, 'abwehr');
});

test('Verschieben: einmal, über eigene Gebiete, dann ist der Nächste dran', () => {
  const s = scene([['Nil', 6], ['Euphrat', 1], ['Seidenstraße', 1], ['Fuji', 1]]); const { Nil, Euphrat, Seidenstraße: S, Fuji } = idOf;
  assert.deepEqual([...reach(s, 0, Nil)].sort((a, b) => a - b), [Euphrat, S].sort((a, b) => a - b));
  act(s, 0, { t: 'fertig' }, rng(1)); assert.equal(s.phase, 'umzug');
  fails(s, 0, { t: 'umzug', from: Nil, to: Fuji, n: 1 }, /Weg/); fails(s, 0, { t: 'umzug', from: Nil, to: S, n: 6 }, /stehen/); fails(s, 0, { t: 'angriff', from: Nil, to: idOf.Atlas });
  act(s, 0, { t: 'umzug', from: Nil, to: S, n: 5 }, rng(1)); assert.equal(s.fl[S], 6); assert.equal(s.turn, 1); assert.equal(s.phase, 'setz');
});

test('Wer kein Gebiet mehr hat, ist raus und gibt seine Karten ab', () => {
  const s = scene([['Sunda', 9]]); const { Sunda, Outback } = idOf; s.hand = [['wind'], [], ['nebel', 'hilfe']];
  act(s, 0, { t: 'angriff', from: Sunda, to: Outback }, loaded([6, 6, 6], [1]));
  assert.deepEqual(s.out, [2]); assert.deepEqual(s.hand, [['wind', 'nebel', 'hilfe'], [], []]); assert.equal(s.phase, 'zieh');
  act(s, 0, { t: 'zieh', n: 3 }, rng(1)); act(s, 0, { t: 'fertig' }, rng(1)); if (s.phase === 'umzug') act(s, 0, { t: 'fertig' }, rng(1));
  assert.equal(s.turn, 1); s.phase = 'umzug'; act(s, 1, { t: 'fertig' }, rng(1)); assert.equal(s.turn, 0, 'Platz 2 kommt nicht mehr dran');
  s.own.fill(0); s.own[Outback] = 1; s.fl[Sunda] = 5; s.fl[Outback] = 1; s.phase = 'angriff';
  act(s, 0, { t: 'angriff', from: Sunda, to: Outback }, loaded([6, 6, 6], [1])); assert.equal(s.phase, 'ende'); assert.deepEqual(s.winners, [0]); assert.equal(s.why, 'allein'); assert.equal(s.games[0], 1);
});

test('Karten: ziehen nach einer Eroberung, höchstens vier, jede Wirkung und jeder Riegel', () => {
  const { Nil, Euphrat, Outback, Atlas, Donau, Sahel, Fuji } = idOf; const play = (s, a) => act(s, 0, { t: 'karte', ...a }, rng(1));
  let s = scene([['Nil', 6], ['Fuji', 2]]);
  act(s, 0, { t: 'angriff', from: Nil, to: Euphrat }, loaded([6, 6, 6], [1])); act(s, 0, { t: 'zieh', n: 3 }, rng(1)); act(s, 0, { t: 'fertig' }, rng(1)); act(s, 0, { t: 'fertig' }, rng(1));
  assert.equal(s.hand[0].length, 1); assert.ok(s.hand[0][0] in CARDS);
  assert.equal(view(s, 1).hand[0], null); assert.equal(view(s, 1).cards[0], 1); assert.equal(view(s, 1).ev.find((e) => e.e === 'zieht').card, null); assert.ok(view(s, 0).ev.find((e) => e.e === 'zieht').card);
  s = scene([['Nil', 2]]); s.won = true; s.hand[0] = Array(HAND).fill('wind'); act(s, 0, { t: 'fertig' }, rng(1)); assert.equal(s.hand[0].length, HAND);
  s = scene([['Nil', 2]]); act(s, 0, { t: 'fertig' }, rng(1)); assert.equal(s.hand[0].length, 0, 'ohne Eroberung keine Karte');
  s = scene([['Nil', 2]], { cfg: { karten: false } }); s.won = true; act(s, 0, { t: 'fertig' }, rng(1)); assert.equal(s.hand[0].length, 0);

  s = scene([['Nil', 6], ['Fuji', 2]]); s.hand[0] = ['hilfe', 'ueber', 'ballon', 'nebel', 'wind', 'wagen']; s.fl[Euphrat] = 4;
  fails(s, 0, { t: 'karte', card: 'hilfe', a: Euphrat }, /eigenes/); fails(s, 0, { t: 'karte', card: 'toString' }, /nicht/); fails(s, 0, { t: 'karte', card: 'ballon', from: Nil, to: Euphrat }, /ohne Ballon/); fails(s, 0, { t: 'karte', card: 'ueber', from: Outback, to: Nil }); fails(s, 0, { t: 'karte', card: 'wagen', from: Nil, to: Fuji, n: 6 }, /stehen/); fails(s, 0, { t: 'karte', card: 'ueber', from: Atlas, to: Nil }, /bleibt/);
  play(s, { card: 'hilfe', a: Nil }); assert.equal(s.fl[Nil], 6 + HELP);
  fails(s, 0, { t: 'karte', card: 'hilfe', a: Nil }, /nicht/);
  play(s, { card: 'ueber', from: Euphrat, to: Nil }); assert.equal(s.fl[Nil], 11); assert.equal(s.fl[Euphrat], 2);
  play(s, { card: 'wagen', from: Nil, to: Fuji, n: 2 }); assert.equal(s.fl[Fuji], 4);
  play(s, { card: 'nebel', a: Euphrat }); assert.match(whyNot(s, 0, Nil, Euphrat), /Nebel/); fails(s, 0, { t: 'angriff', from: Nil, to: Euphrat }, /Nebel/);
  play(s, { card: 'ballon', from: Nil, to: Outback }); assert.equal(whyNot(s, 0, Nil, Outback), null); assert.ok(whyNot(s, 0, Fuji, Outback));
  play(s, { card: 'wind' }); assert.deepEqual(s.hand[0], []); assert.equal(s.heap.length, 6);
  act(s, 0, { t: 'angriff', from: Nil, to: Donau }, loaded([4, 4, 4], [4])); assert.equal(s.own[Donau], 0, 'Rückenwind gewinnt den Gleichstand');
  act(s, 0, { t: 'zieh', n: 3 }, rng(1)); act(s, 0, { t: 'fertig' }, rng(1)); if (s.phase === 'umzug') act(s, 0, { t: 'fertig' }, rng(1));
  assert.equal(s.wind, false); assert.equal(s.ballon, null); assert.equal(s.nebel.length, 1, 'Nebel bleibt, bis Platz 0 wieder dran ist');
  for (const seat of [1, 2]) { s.phase = 'umzug'; act(s, seat, { t: 'fertig' }, rng(1)); } assert.equal(s.turn, 0); assert.equal(s.nebel.length, 0);
  s.phase = 'umzug'; s.hand[0] = ['wind']; fails(s, 0, { t: 'karte', card: 'wind' }, /Verteilen/); assert.ok(Sahel >= 0);
});

test('Aufträge: Zählung, Kette und Markierung stimmen überein', () => {
  const r = rng(9);
  for (let k = 0; k < 400; k++) {
    const n = 2 + (k % 5); const own = Array.from({ length: N }, () => r.int(n));
    for (const t of TASK_IDS) {
      const m = missing(own, 0, t, n); const p = progress(own, 0, t, n);
      assert.equal(m === 0, p.n >= p.of, t); assert.equal(done(own, 0, t, n), m === 0); assert.ok(m >= 0 && m <= N);
      // So viele zusätzliche Gebiete genügen wirklich und weniger als eins hilft nie um mehr als eins.
      if (m) { const best = Math.min(...own.map((o, a) => { if (o === 0) return 99; const x = own.slice(); x[a] = 0; return missing(x, 0, t, n); })); assert.equal(best, m - 1, `${t} ${n}`); }
      assert.ok(areasOf(t, own, 0).every((a) => a >= 0 && a < N));
    }
  }
  const full = Array(N).fill(0); for (const t of TASK_IDS) for (let n = 2; n <= 6; n++) { assert.ok(done(full, 0, t, n)); if (TASKS[t].need) assert.ok(needOf(t, n) <= progress(full, 0, t, n).of); }
  const c = chain(full, 0); assert.equal(c.path[0], CAPE); assert.ok(EAST.includes(c.path.at(-1))); c.path.slice(1).forEach((a, i) => assert.ok(BORDERS.some(([x, y]) => (x === a && y === c.path[i]) || (y === a && x === c.path[i])), 'nur über Land'));
  assert.ok(!tasksFor(6).includes('landweg') && tasksFor(4).includes('landweg'));
});

test('Ausrufezeichen: Wer so ein Gebiet erobert, hält den Auftrag wirklich auf', () => {
  const r = rng(21); let single = 0; let several = 0;
  for (let k = 0; k < 4000; k++) {
    const n = 2 + (k % 5); const own = Array.from({ length: N }, () => (r.chance(0.35 + (k % 7) / 12) ? 0 : 1));
    for (const t of TASK_IDS) {
      if (!done(own, 0, t, n)) continue;
      const w = weakOf(t, own, 0, n); assert.ok(w.areas.length && w.areas.every((a) => own[a] === 0)); const without = (list) => own.map((o, a) => (list.includes(a) ? 1 : o));
      if (w.one) { single++; for (const a of w.areas) assert.ok(!done(without([a]), 0, t, n), t); for (const a of own.keys()) if (own[a] === 0 && !w.areas.includes(a)) assert.ok(done(without([a]), 0, t, n), t); } else { several++; if (t !== 'landweg') assert.ok(!done(without(w.areas), 0, t, n), t); }
    }
  }
  assert.ok(single > 50 && several > 50, `${single} ${several}`);
});

// Platz 0 fehlt nur noch der Euphrat für „Große Ströme“.
function almost(cfg = {}) {
  const s = scene([['Nil', 9]], { cfg: { ziel: 'auftrag', ...cfg } }); s.task = ['stroeme', 'norden', 'gipfel'];
  for (const a of TASKS.stroeme.areas) if (a !== idOf.Euphrat) s.own[a] = 0;
  const spare = TASKS.stroeme.areas.filter((a) => ![idOf.Euphrat, idOf.Nil].includes(a)).slice(needOf('stroeme', 3) - 2); for (const a of spare) s.own[a] = 2;
  s.fl[idOf.Nil] = 9; assert.equal(missing(s.own, 0, 'stroeme', 3), 1);
  return s;
}
const strike = (s) => { act(s, 0, { t: 'angriff', from: idOf.Nil, to: idOf.Euphrat }, loaded([6, 6, 6], [1])); };
const pass = (s, seat) => { if (s.phase === 'zieh') act(s, seat, { t: 'zieh', n: s.take.min }, rng(1)); if (s.phase === 'setz') { s.phase = 'umzug'; s.pool = 0; } act(s, seat, { t: 'fertig' }, rng(1)); if (s.phase === 'umzug' && s.turn === seat) act(s, seat, { t: 'fertig' }, rng(1)); };

test('Auftrag geschafft: aufgedeckt, eine Runde halten, dann gewonnen', () => {
  const s = almost(); strike(s);
  assert.deepEqual(s.claim, { seat: 0, task: 'stroeme' }); assert.equal(view(s, 1).task[0], 'stroeme'); assert.equal(view(s, 1).task[2], null); assert.notEqual(s.phase, 'ende');
  pass(s, 0); pass(s, 1); assert.notEqual(s.phase, 'ende'); pass(s, 2);
  assert.equal(s.phase, 'ende'); assert.deepEqual(s.winners, [0]); assert.equal(s.why, 'auftrag'); assert.deepEqual(view(s, 1).task, s.task, 'am Ende sind alle offen');
});
test('Auftrag geschafft und wieder verloren: weiter geht es, der Auftrag ist wieder verdeckt', () => {
  const s = almost(); strike(s); pass(s, 0);
  const Nil = idOf.Nil; const from = NEXT[Nil].find((x) => s.own[x] === 1); s.phase = 'angriff'; s.pool = 0; s.fl[from] = 9;
  while (s.own[Nil] === 0) act(s, 1, { t: 'angriff', from, to: Nil }, loaded([6, 6, 6], s.fl[Nil] > 1 ? [1, 1] : [1]));
  assert.equal(s.claim, null); assert.equal(view(s, 1).task[0], null); assert.ok(s.ev.some((e) => e.e === 'verpasst')); pass(s, 1); pass(s, 2); assert.equal(s.turn, 0); assert.equal(s.phase, 'setz');
});
test('Sofort gewinnen: nach der achten Runde, in einer kurzen Partie nach der dritten', () => {
  for (const sieg of ['halten', 'kurz']) {
    let s = almost({ sieg }); s.round = HOLD[sieg]; strike(s); assert.notEqual(s.phase, 'ende');
    s = almost({ sieg }); s.round = HOLD[sieg] + 1; strike(s); assert.equal(s.phase, 'ende'); assert.deepEqual(s.winners, [0]);
  }
  assert.ok(HOLD.kurz < HOLD.halten);
});
test('Rundengrenze: die meisten Gebiete, dann die meisten Fähnchen, sonst geteilt', () => {
  const s = scene([['Nil', 9]], { cfg: { runden: 8 } }); s.round = 8;
  pass(s, 0); pass(s, 1); pass(s, 2); assert.equal(s.phase, 'ende'); assert.deepEqual(s.winners, [1]); assert.equal(s.why, 'runden'); assert.equal(s.round, 8);
  const t = scene([], { cfg: { runden: 8 } }); t.round = 8; t.own = t.own.map((_, a) => a % 3); t.fl.fill(1); pass(t, 0); pass(t, 1); pass(t, 2); assert.deepEqual(t.winners, [0, 1, 2]);
});

test('Sicht: niemand bekommt fremde Aufträge, Karten, Aufstellungen oder den Stapel', () => {
  const s = start(4, {}, 7); s.hand = [['hilfe'], ['ballon', 'nebel'], [], ['wind']];
  for (const seat of [0, 1, 2, 3, null]) {
    const v = view(s, seat); assert.ok(looksRight(v), 'Sicht ' + seat); assert.ok(!('deck' in v) && !('heap' in v));
    v.task.forEach((t, i) => assert.equal(t, i === seat ? s.task[i] : null)); v.hand.forEach((h, i) => assert.deepEqual(h, i === seat ? s.hand[i] : null)); assert.deepEqual(v.cards, [1, 2, 0, 1]);
  }
});

test('Unsinnige Züge ändern nichts', () => {
  const s = scene([['Nil', 6]]);
  for (const a of [{ t: 'neu' }, { t: '__proto__' }, { t: 'constructor' }, { t: 'zieh', n: 1 }, { t: 'abwehr' }, { t: 'umzug' }, { t: 'karte' }, { t: 'karte', card: ['hilfe'] }, { t: 'setz', put: 'x' }, { t: 'angriff' }, { t: 'sturm', from: {}, to: [] }, { t: 'start', put: [] }]) fails(s, 0, a);
  fails(s, -1, { t: 'fertig' }); fails(s, 5, { t: 'fertig' });
});

test('Prüfung fremder Stände: echte gehen durch, kaputte nicht', () => {
  const good = () => JSON.parse(JSON.stringify(view(start(3, {}, 4), 1)));
  assert.ok(looksRight(good()));
  const broken = [(v) => { v.own[3] = 7; }, (v) => { v.own.pop(); }, (v) => { v.fl[0] = '<img>'; }, (v) => { v.phase = 'x'; }, (v) => { v.turn = 3; }, (v) => { v.players[0].name = { a: 1 }; }, (v) => { v.task[1] = 'toString'; }, (v) => { v.task[1] = null; }, (v) => { v.hand[1] = ['gibtsnicht']; }, (v) => { v.cfg.roll = '<b>'; }, (v) => { v.cfg = null; }, (v) => { v.ev = [{ i: 1, e: 'karte', seat: 0, card: 'x' }]; }, (v) => { v.ev = [{ i: 1, e: 'constructor', seat: 0 }]; }, (v) => { v.ev = [{ i: 1, e: 'wurf', seat: 0, from: 1, to: 2, foe: 1, a: [9], d: [1], x: 0, y: 1, n: 1 }]; }, (v) => { v.phase = 'zieh'; }, (v) => { v.phase = 'abwehr'; }, (v) => { v.phase = 'ende'; }, (v) => { v.claim = { seat: 9, task: 'norden' }; }, (v) => { v.nebel = [{ a: 99, by: 0 }]; }, (v) => { v.stat = []; }, (v) => { v.n = 9; }];
  broken.forEach((f, i) => { const v = good(); f(v); assert.equal(looksRight(v), false, 'Fall ' + i); });
  for (const x of [null, 1, 'x', [], {}]) assert.equal(looksRight(x), false);
});

test('Einstellungen: jeder Inhalt wird zu gültigen Werten', () => {
  const d = normalize(null); assert.deepEqual(d, { ziel: 'auftrag', sieg: 'halten', start: 'selbst', karten: true, abwehr: 'auto', runden: 0, timer: 0, roll: 'beides' });
  assert.deepEqual(normalize({ ziel: 'x', sieg: 1, start: [], karten: 'ja', abwehr: {}, runden: 9, timer: -1, roll: 'nie' }), d);
  const c = { ziel: 'alles', sieg: 'kurz', start: 'zufall', karten: false, abwehr: 'selbst', runden: 12, timer: 60, roll: 'knopf' }; assert.deepEqual(normalize(c), c); assert.deepEqual(normalize(normalize(c)), c);
  assert.deepEqual(problems(d, 6), []); assert.equal(problems(d, 7).length, 1); let f = applyInput(d, 'ziel', 'alles'); assert.equal(f.runden, 16); f = applyInput(f, 'runden', '0'); assert.equal(f.runden, 0); assert.equal(applyInput(applyInput(d, 'ziel', 'alles'), 'ziel', 'auftrag').runden, 0); assert.equal(applyInput(d, 'karten', 'um').karten, false); assert.deepEqual(applyInput(d, '__proto__', 'x'), d);
  assert.ok(chips(c).every((x) => typeof x === 'string' && x));
});

test('Chancen: Vergleich mit wirklich gewürfelten Kämpfen', () => {
  const r = rng(12); const { Nil, Euphrat } = idOf;
  for (const [a, d] of [[3, 1], [5, 3], [8, 6]]) {
    let won = 0; const G = 3000;
    for (let g = 0; g < G; g++) { let x = a; let y = d; while (x > 0 && y > 0) { const [p, q] = compare(r.dice(Math.min(3, x)).sort((m, n) => n - m), r.dice(Math.min(2, y)).sort((m, n) => n - m)); x -= p; y -= q; } if (!y) won++; }
    assert.ok(Math.abs(won / G - odds(a, d, false).p) < 0.035, `${a} gegen ${d}`);
  }
  assert.ok(odds(5, 3, true).p > odds(5, 3, false).p); assert.ok(Nil !== Euphrat);
});
