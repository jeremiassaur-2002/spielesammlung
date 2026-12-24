import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, waiting, seedRng, RuleError } from '../src/planet/engine.js';
import { graph } from '../src/planet/planet.js';
import { normalize, problems, sizeFor } from '../src/planet/config.js';
import { COST, sum, startSpots, roadSpots, domeSpots, stationSpots, freeSpot, points, allPoints, store, rate, atShip, network, kinds, yieldAt, victims, FIXED_GOALS, GOAL_POINTS } from '../src/planet/rules.js';
import { game, ready, main, act, people } from './planet-helpers.js';

const fails = (fn, re) => assert.throws(fn, (e) => e instanceof RuleError && (!re || re.test(e.message)));
const noGoals = (s) => { s.goals = []; return s; };

test('Einstellungen vertragen jeden Inhalt; ab 5 Spielern großer Planet', () => {
  for (const x of [null, 5, 'a', [], { target: '10', timer: -1, planet: '__proto__', goals: {}, world: 1 }]) assert.deepEqual(normalize(x), { planet: 'auto', target: 10, world: 'neu', goals: 'zufall', timer: 0, standIn: 'mittel' });
  assert.equal(sizeFor(normalize({}), 4), 'normal'); assert.equal(sizeFor(normalize({}), 5), 'gross'); assert.equal(sizeFor(normalize({ planet: 'normal' }), 6), 'normal');
  assert.equal(problems({}, 1).length, 1); assert.equal(problems({}, 7).length, 1); assert.equal(problems({}, 6).length, 0);
});

test('Planet und Meilensteine: jede Partie neu oder auf Wunsch immer gleich', () => {
  const a = game(3, {}, 1); const b = game(3, {}, 2);
  assert.notDeepEqual(a.b, b.b); assert.equal(new Set(a.goals.map((g) => g.id)).size, 3);
  const sets = new Set(Array.from({ length: 12 }, (_, i) => game(2, {}, i).goals.map((g) => g.id).sort().join()));
  assert.ok(sets.size > 4);
  const c = game(3, { world: 'fest', goals: 'fest' }, 1); const d = game(4, { world: 'fest', goals: 'fest' }, 2);
  assert.deepEqual(c.b, d.b); assert.deepEqual(c.goals.map((g) => g.id), FIXED_GOALS);
});

test('Aufbau: reihum hin und zurück, die zweite Kuppel bringt Rohstoffe, nie zwei Kuppeln nebeneinander', () => {
  let s = game(3); const order = [];
  const first = s.first;
  while (s.phase === 'setup') {
    order.push(s.turn);
    const node = startSpots(s)[0]; const edge = graph(s.b).nodeEdges[node].find((e) => s.road[e] < 0);
    fails(() => act(s, 'start', { node, edge }, (s.turn + 1) % 3), /nicht dran/);
    fails(() => act(s, 'start', { node, edge: s.b.edges.findIndex((e) => !e.includes(node)) }));
    const before = s; s = act(s, 'start', { node, edge });
    for (const k of graph(s.b).nodeNodes[node]) if (s.phase === 'setup') fails(() => act(s, 'start', { node: k, edge: graph(s.b).nodeEdges[k][0] }));
    const land = graph(s.b).nodeCells[node].filter((c) => s.b.cells[c].res >= 0).length;
    assert.equal(sum(s.res[before.turn]), order.length > 3 ? land : 0);
  }
  assert.deepEqual(order, [0, 1, 2, 2, 1, 0].map((i) => (i + first) % 3));
  assert.equal(s.turn, first); assert.equal(s.phase, 'roll'); assert.equal(s.round, 1);
});

test('Ertrag: Kuppel 1, Station 2, im Sturm nichts; in der ersten Runde nie eine 7', () => {
  for (let seed = 1; seed < 60; seed++) {
    const s = ready(2, {}, seed); s.lvl = s.lvl.map((l, k) => (s.own[k] === 0 ? 2 : l)); noGoals(s);
    const t = act(s, 'roll'); const k = t.dice[0] + t.dice[1];
    assert.notEqual(k, 7);
    for (let i = 0; i < 2; i++) {
      const want = s.res[i].slice();
      s.b.cells.forEach((c, x) => { if (c.num === k && x !== s.storm) want[c.res] += c.n.filter((q) => s.own[q] === i).length * (i === 0 ? 2 : 1); });
      assert.deepEqual(t.res[i], want);
    }
    assert.equal(t.ship, (s.ship + Math.min(...t.dice)) % s.b.rim.length, 'der Frachter fliegt den kleineren Würfel weit');
    fails(() => act(t, 'roll'));
  }
  const s = ready(2); s.round = 2; const c = s.b.cells.findIndex((x, i) => x.num && yieldAt(s, i)[0]);
  s.storm = c; let hit = false;
  for (let i = 0; i < 200 && !hit; i++) { s.rng = seedRng([i, 5, 6, 7]); const t = act(s, 'roll'); if (t.dice[0] + t.dice[1] === s.b.cells[c].num) { hit = true; const e = t.ev.find((x) => x.e === 'yield' && x.why === 'roll'); assert.ok(!e.cells.includes(c)); } }
  assert.ok(hit);
});

function seven(s) { for (let i = 0; i < 400; i++) { s.rng = seedRng([i, 5, 6, 7]); const t = act(s, 'roll'); if (t.dice[0] + t.dice[1] === 7) return t; } throw new Error('keine 7'); }

test('Sturm: erst abgeben, was nicht ins Lager passt, dann überallhin schieben und klauen', () => {
  let s = noGoals(ready(3)); s.round = 2; s.res = [[9, 0, 0, 0, 0], [2, 2, 2, 0, 0], [3, 3, 1, 0, 0]];
  assert.equal(store(s, 0), 6);
  s = seven(s);
  assert.equal(s.phase, 'drop'); assert.deepEqual(s.drop, { 0: 3, 2: 1 }); assert.deepEqual(waiting(s), [0, 2]);
  fails(() => act(s, 'drop', { res: [2, 0, 0, 0, 0] }, 0), /genau 3/); fails(() => act(s, 'drop', { res: [0, 3, 0, 0, 0] }, 0)); fails(() => act(s, 'drop', { res: [1, 0, 0, 0, 0] }, 1)); fails(() => act(s, 'drop', { res: [4, -1, 0, 0, 0] }, 0));
  s = act(s, 'drop', { res: [0, 0, 1, 0, 0] }, 2); s = act(s, 'drop', { res: [3, 0, 0, 0, 0] }, 0);
  assert.equal(s.phase, 'storm'); assert.deepEqual(waiting(s), [s.turn]);
  fails(() => act(s, 'storm', { cell: s.storm }), /anderes Feld/); fails(() => act(s, 'storm', { cell: 99 }));
  const seat = s.turn; const other = (seat + 1) % 3;
  const cell = s.b.cells.findIndex((_, c) => c !== s.storm && yieldAt(s, c)[other]);
  const list = victims(s, cell, seat); const from = list[0];
  if (list.length > 1) fails(() => act(s, 'storm', { cell }), /klauen/);
  const t = act(s, 'storm', { cell, from });
  assert.equal(t.storm, cell); assert.equal(sum(t.res[seat]), sum(s.res[seat]) + 1); assert.equal(sum(t.res[from]), sum(s.res[from]) - 1); assert.equal(t.stat[from].robbed, 1); assert.equal(t.phase, 'main');
  const empty = s.b.cells.findIndex((_, c) => c !== s.storm && !victims(s, c, seat).length);
  assert.equal(sum(act(s, 'storm', { cell: empty }).res[seat]), sum(s.res[seat]));
});

test('Bauen kostet, braucht Anschluss und Abstand', () => {
  let s = noGoals(main(3)); const seat = s.turn;
  const edge = roadSpots(s, seat)[0];
  let t = act(s, 'road', { edge });
  assert.deepEqual(t.res[seat], s.res[seat].map((x, i) => x - COST.road[i])); assert.equal(t.road[edge], seat);
  fails(() => act(t, 'road', { edge })); fails(() => act(s, 'road', { edge: s.b.edges.findIndex((_, e) => s.road[e] < 0 && !roadSpots(s, seat).includes(e)) })); fails(() => act(s, 'road', { edge: 1e6 })); fails(() => act(s, 'road', { edge: 'length' }));
  for (let i = 0; i < 6 && !domeSpots(s, seat).length; i++) s = act(s, 'road', { edge: roadSpots(s, seat)[i % roadSpots(s, seat).length] });
  s.res[seat] = [9, 9, 9, 9, 9];
  const node = domeSpots(s, seat)[0]; assert.notEqual(node, undefined);
  t = act(s, 'dome', { node });
  assert.equal(points(t, seat), 3); assert.deepEqual(t.res[seat], [8, 8, 8, 9, 8]);
  for (const k of graph(s.b).nodeNodes[node]) assert.ok(!freeSpot(t, k));
  fails(() => act(s, 'dome', { node: startSpots(s).find((k) => !domeSpots(s, seat).includes(k)) }));
  const home = stationSpots(s, seat)[0]; t = act(s, 'station', { node: home });
  assert.equal(t.lvl[home], 2); assert.deepEqual(t.res[seat], [8, 8, 9, 7, 8]); fails(() => act(t, 'station', { node: home }));
  fails(() => act(s, 'station', { node: s.own.findIndex((o) => o >= 0 && o !== seat) }));
  s.res[seat] = [0, 0, 0, 9, 0];
  for (const [k, o] of [['road', { edge: roadSpots(s, seat)[0] }], ['dome', { node }], ['station', { node: home }], ['dig', { res: [1, 1, 1, 0, 0] }]]) fails(() => act(s, k, o), /fehlen/);
});

test('Vor dem Würfeln und außer der Reihe geht nichts', () => {
  const s = ready(3); s.res = s.res.map(() => [9, 9, 9, 9, 9]);
  for (const [t, o] of [['road', { edge: roadSpots(s, s.turn)[0] }], ['bank', { give: 0, want: 1 }], ['end', {}], ['offer', { give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }], ['dig', { res: [1, 1, 1, 0, 0] }]]) fails(() => act(s, t, o), /würfeln/);
  fails(() => act(s, 'roll', {}, (s.turn + 1) % 3), /nicht dran/);
  for (const t of ['constructor', '__proto__', 'toString', undefined, 5]) fails(() => act(s, t));
  for (const seat of [-1, 3, '0', null, undefined, 1.5]) fails(() => applyAction(s, { t: 'roll', seat }));
});

test('Bank 4 gegen 1, beim Frachter 2 gegen 1', () => {
  const s = noGoals(main(2)); const seat = s.turn; const g = graph(s.b);
  s.ship = s.b.rim.findIndex((c) => !s.b.cells[c].n.some((k) => s.own[k] === seat || g.nodeEdges[k].some((e) => s.road[e] === seat)));
  assert.equal(rate(s, seat), 4); let t = act(s, 'bank', { give: 0, want: 3, times: 2 }); assert.deepEqual(t.res[seat], [1, 9, 9, 11, 9]); assert.equal(t.stat[seat].ship, 0);
  fails(() => act(t, 'bank', { give: 0, want: 3 }), /4 gleiche/); fails(() => act(s, 'bank', { give: 1, want: 1 })); fails(() => act(s, 'bank', { give: 1, want: 7 })); fails(() => act(s, 'bank', { give: 1, want: 2, times: -3 })); fails(() => act(s, 'bank', { give: 1, want: 2, times: 0.5 }));
  // Ein Tunnel bis zum Randfeld genügt
  const e = g.edgeRim.findIndex((r, k) => r && s.road[k] < 0); s.road[e] = seat; s.ship = s.b.rim.indexOf(g.edgeCells[e][0]);
  assert.ok(atShip(s, seat)); assert.equal(rate(s, seat), 2);
  t = act(s, 'bank', { give: 0, want: 3 }); assert.deepEqual(t.res[seat], [7, 9, 9, 10, 9]); assert.equal(t.stat[seat].ship, 1);
  assert.equal(act(t, 'bank', { give: 0, want: 3 }).stat[seat].ship, 1, 'zählt einmal je Zug');
});

test('Handel: anbieten, antworten, Gegenangebot, abschließen; niemand gibt, was er nicht hat', () => {
  const s = noGoals(main(3)); const a = s.turn; const b = (a + 1) % 3; const c = (a + 2) % 3;
  s.res[c] = [0, 0, 0, 0, 1];
  const give = [2, 0, 0, 0, 0]; const want = [0, 0, 0, 1, 0];
  for (const o of [{ give, want: [1, 0, 0, 0, 0] }, { give, want: [0, 0, 0, 0, 0] }, { give: [0, 0, 0, 0, 0], want }, { give: [99, 0, 0, 0, 0], want }, { give: [1, 2], want }, { give: [-1, 2, 0, 0, 0], want }]) fails(() => act(s, 'offer', o));
  let t = act(s, 'offer', { give, want }); const id = t.offer.id;
  fails(() => act(t, 'answer', { id, yes: true }, a)); fails(() => act(t, 'answer', { id, yes: true }, c), /fehlen/); fails(() => act(t, 'answer', { id: id + 1, yes: true }, b)); fails(() => act(t, 'deal', { id, who: b }), /nicht zugesagt/);
  t = act(t, 'answer', { id, yes: true }, b); t = act(t, 'answer', { id, give: [0, 0, 0, 0, 1], want: [3, 0, 0, 0, 0] }, c);
  fails(() => act(t, 'deal', { id, who: b }, b));
  const x = act(t, 'deal', { id, who: b }); assert.deepEqual(x.res[a], [7, 9, 9, 10, 9]); assert.deepEqual(x.res[b], [11, 9, 9, 8, 9]); assert.equal(x.offer, null);
  const y = act(t, 'deal', { id, who: c }); assert.deepEqual(y.res[a], [6, 9, 9, 9, 10]); assert.deepEqual(y.res[c], [3, 0, 0, 0, 0]);
  assert.equal(act(t, 'road', { edge: roadSpots(t, a)[0] }).offer, null, 'wer weiterbaut, zieht das Angebot zurück');
  let z = s; for (let i = 0; i < 12; i++) z = act(z, 'offer', { give, want }); fails(() => act(z, 'offer', { give, want }), /Genug/);
});

test('Fundkarten: graben, jede Karte wirkt, höchstens eine je Zug', () => {
  const s = noGoals(main(3)); const seat = s.turn; const g = graph(s.b);
  fails(() => act(s, 'dig', { res: [2, 1, 0, 0, 0] })); fails(() => act(s, 'dig', { res: [1, 1, 1, 1, 0] }));
  let t = act(s, 'dig', { res: [1, 0, 1, 1, 0] }); assert.equal(t.cards[seat].length, 1); assert.equal(t.cards[seat][0], s.deck[s.deck.length - 1]); assert.deepEqual(t.res[seat], [8, 9, 8, 8, 9]);
  const give = (c, o = {}) => ({ ...s, cards: s.cards.map((l, i) => (i === seat ? [c, 'fossil', c] : l)), ...o });
  fails(() => act(s, 'card', { card: 'funk' }), /hast du nicht/); fails(() => act(give('funk'), 'card', { card: 'fossil' }), /hast du nicht/);
  fails(() => act(s, 'cancel', { id: 1 }));
  // Windmaschine
  const mine = s.b.cells.findIndex((x, c) => x.res >= 0 && yieldAt(s, c)[seat]);
  t = act(give('wind', { storm: mine }), 'card', { card: 'wind', cell: s.b.pole });
  assert.equal(t.storm, s.b.pole); assert.equal(sum(t.res[seat]), 45 + yieldAt(s, mine)[seat]); assert.deepEqual(t.cards[seat], ['fossil', 'wind']);
  fails(() => act(t, 'card', { card: 'wind', cell: mine }), /eine Fundkarte/);
  assert.equal(act(give('wind', { phase: 'roll' }), 'card', { card: 'wind', cell: mine }).phase, 'roll', 'geht auch vor dem Würfeln');
  // Nachtschicht
  t = act(give('nacht'), 'card', { card: 'nacht', cell: mine }); assert.equal(t.res[seat][s.b.cells[mine].res], 9 + yieldAt(s, mine)[seat]);
  fails(() => act(give('nacht', { storm: mine }), 'card', { card: 'nacht', cell: mine })); fails(() => act(give('nacht'), 'card', { card: 'nacht', cell: s.b.cells.findIndex((_, c) => !yieldAt(s, c)[seat]) }));
  // Landekapsel: überall, wo Platz ist, aber nicht umsonst
  const far = startSpots(s).find((k) => !domeSpots(s, seat).includes(k)); t = act(give('kapsel'), 'card', { card: 'kapsel', node: far }); assert.equal(t.own[far], seat); assert.equal(sum(t.res[seat]), 41);
  fails(() => act(give('kapsel'), 'card', { card: 'kapsel', node: g.nodeNodes[s.own.indexOf(0)][0] }));
  // Frachtfunk
  t = act(give('funk'), 'card', { card: 'funk' }); assert.equal(rate(t, seat), 2); assert.equal(rate(t, (seat + 1) % 3) <= 4, true); t = act(t, 'end'); assert.equal(t.funk, false);
  // Nachbarschaftshilfe
  fails(() => act(give('hilfe'), 'card', { card: 'hilfe' })); const b = (seat + 1) % 3;
  t = act(give('hilfe', { lvl: s.lvl.map((l, k) => (s.own[k] === b ? 2 : l)) }), 'card', { card: 'hilfe' }); assert.deepEqual([sum(t.res[seat]), sum(t.res[b])], [46, 44]); assert.equal(t.stat[b].robbed, 0);
  // Vorratskiste
  fails(() => act(give('kiste'), 'card', { card: 'kiste', res: [1, 1, 0, 0, 0] })); const poor = give('kiste', { res: s.res.map((r, i) => (i === seat ? [0, 0, 0, 3, 1] : r)) });
  t = act(poor, 'card', { card: 'kiste', res: [1, 0, 1, 0, 0] }); assert.deepEqual(t.res[seat], [1, 0, 1, 3, 1]); for (const res of [[2, 0, 0, 0, 0], [1, 0, 0, 1, 0], [1, 1, 1, 0, 0], [1, 0, 0, 0, 0]]) fails(() => act(poor, 'card', { card: 'kiste', res }));
  // Schnellbohrer
  const e = roadSpots(s, seat)[0]; t = act(give('bohrer'), 'card', { card: 'bohrer', edge: e }); assert.equal(t.road[e], seat); assert.equal(sum(t.res[seat]), 45);
  // Fossil: ein verdeckter Punkt
  assert.equal(points(give('funk'), seat), 2); assert.equal(allPoints(give('funk'), seat), 3);
  // Leerer Stapel: gespielte Karten kommen zurück, sonst ist Schluss
  assert.equal(act({ ...s, deck: [], used: ['wind'] }, 'dig', { res: [1, 1, 1, 0, 0] }).cards[seat][0], 'wind'); fails(() => act({ ...s, deck: [], used: [] }, 'dig', { res: [1, 1, 1, 0, 0] }), /nichts mehr/);
});

test('Meilensteine: Wer es zuerst schafft, behält die Punkte', () => {
  let s = main(2); const a = s.turn; const b = 1 - a; s.goals = [{ id: 'netz', by: null }, { id: 'funde', by: null }, { id: 'stadt', by: null }];
  s.res[a] = [99, 99, 99, 99, 99]; s.res[b] = [99, 99, 99, 99, 99];
  while (network(s, a) < 8) { assert.equal(s.goals[0].by, null); const grow = roadSpots(s, a).find((e) => { const x = { ...s, road: s.road.slice() }; x.road[e] = a; return network(x, a) > network(s, a); }); s = act(s, 'road', { edge: grow }); }
  assert.equal(s.goals[0].by, a); assert.equal(points(s, a), 2 + GOAL_POINTS);
  s = act(s, 'end'); s.phase = 'main'; for (let i = 0; i < 12 && network(s, b) < 9; i++) { const grow = roadSpots(s, b).find((e) => { const x = { ...s, road: s.road.slice() }; x.road[e] = b; return network(x, b) > network(s, b); }); if (grow === undefined) break; s = act(s, 'road', { edge: grow }); }
  assert.equal(s.goals[0].by, a);
  for (let i = 0; i < 4; i++) s = act(s, 'dig', { res: [1, 1, 1, 0, 0] }); assert.equal(s.goals[1].by, b);
  assert.ok(kinds(s, a).size >= 1);
});

test('Gewonnen hat, wer in seinem Zug genug Punkte hat, Fossilien zählen mit', () => {
  const s = noGoals(main(2, { target: 6 })); const a = s.turn;
  s.cards[a] = ['fossil', 'fossil', 'fossil'];
  const node = stationSpots(s, a)[0]; const t = act(s, 'station', { node });
  assert.equal(t.phase, 'over'); assert.equal(t.winner, a); assert.deepEqual(waiting(t), []); fails(() => act(t, 'end'), /vorbei/);
  // Außerhalb des eigenen Zugs gewinnt niemand, erst wenn man wieder dran ist
  const u = noGoals(main(2, { target: 6 })); const b = 1 - u.turn; u.cards[b] = ['fossil', 'fossil', 'fossil', 'fossil'];
  const v = act(u, 'road', { edge: roadSpots(u, u.turn)[0] }); assert.equal(v.phase, 'main'); const w = act(v, 'end'); assert.equal(w.winner, b);
});

test('Aktionen verändern den alten Stand nicht', () => {
  const s = main(3); const text = JSON.stringify(s); const seat = s.turn;
  act(s, 'road', { edge: roadSpots(s, seat)[0] }); act(s, 'dig', { res: [1, 1, 1, 0, 0] }); act(s, 'offer', { give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }); act(s, 'end');
  assert.equal(JSON.stringify(s), text);
  assert.throws(() => createGame({ seed: 1, players: people(1), cfg: {} }), RuleError);
});
