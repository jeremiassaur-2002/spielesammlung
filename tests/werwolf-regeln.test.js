// Werwolf: Regeln, Ablauf und was jeder Platz sehen darf.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice, RuleError } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rulesFor, nightMove, secretOf, targetsOf, winnerOf, pass, SECRET_LEN } from '../src/werwolf/rules.js';
import { normalize, problems, deal, autoWolves, DEFAULTS, EXTRAS } from '../src/werwolf/config.js';
import { probe } from '../src/werwolf/probe.js';

// Dorf mit fester Rollenverteilung und gestellter Uhr. Platz 0 leitet.
function dorf(roles, cfg = {}, seed = 1) {
  const clock = { t: 1000 };
  const R = rulesFor('g0', () => clock.t);
  const rnd = makeDice(makeRng(seed));
  const s = R.create({ players: roles.map((_, i) => ({ id: 'g' + i, name: 'N' + i })), cfg: { ...cfg }, rnd });
  s.role = roles.slice(); s.teller = roles.indexOf('leiter'); s.alive = roles.map((r) => r !== 'leiter');
  const g = {
    R, s, clock, rnd,
    do(seat, a) { R.act(s, seat, a, rnd); return g; },
    no(seat, a, re) { const before = JSON.stringify(s); assert.throws(() => R.act(s, seat, a, rnd), (e) => e instanceof RuleError && (!re || re.test(e.message))); assert.equal(JSON.stringify(s), before, 'abgelehnter Zug ändert nichts'); return g; },
    tick() { clock.t = s.until; return g.do(-1, { t: 'zeit' }); },
    ready() { s.role.forEach((r, i) => { if (s.alive[i]) g.do(i, { t: 'rolle' }); }); return g.tick(); },
    // Nacht: { platz: ziel | [ziel, zweites, heilen] }, alle übrigen verschlafen
    night(moves = {}, hexe = {}) {
      for (const [phase, m] of [['nacht', moves], ['hexe', hexe]]) {
        if (s.phase !== phase) continue;
        for (let i = 0; i < roles.length; i++) if (s.alive[i]) { const x = [].concat(m[i] ?? -1); g.do(i, nightMove(x[0], x[1] ?? -1, !!x[2], true)); }
        g.tick();
      }
      return g;
    },
    vote(list) { for (let i = 0; i < roles.length; i++) if (s.alive[i]) g.do(i, { t: 'wahl', z: list[i] ?? -1 }); return g.tick(); },
    see: (i) => secretOf(R.view(s, i)),
  };
  return g;
}
const SIEBEN = ['wolf', 'wolf', 'seherin', 'heiler', 'hexe', 'dorf', 'dorf'];

test('Einstellungen: Unsinn fällt auf den Standard zurück, Rollen passen zur Spielerzahl', () => {
  for (const x of [null, 7, 'x', [], { woelfe: 99, tag: '3', leiter: '<b>', hexe: 'ja', wahl: {} }]) assert.deepEqual(normalize(x), DEFAULTS);
  assert.deepEqual(normalize(normalize({ woelfe: 2, amor: true })), normalize({ woelfe: 2, amor: true }));
  for (let n = 5; n <= 16; n++) {
    assert.deepEqual(problems(DEFAULTS, n), [], `${n}`);
    const d = deal(DEFAULTS, n);
    assert.equal(d.length, n); assert.equal(d.filter((r) => r === 'wolf').length, autoWolves(n));
    assert.ok(autoWolves(n) * 2 < n);
    for (const w of [1, 2, 3, 4]) { const all = { ...DEFAULTS, jaeger: true, amor: true, woelfe: w }; const x = deal(all, n); assert.equal(x.length, n); assert.ok(x.filter((r) => r === 'wolf').length * 2 < n); }
  }
  assert.match(problems({ ...DEFAULTS, woelfe: 3 }, 6)[0], /zu viele/);
  assert.match(problems({ ...DEFAULTS, jaeger: true, amor: true }, 5)[0], /Schalte/);
  assert.match(problems({ ...DEFAULTS, leiter: 'erzaehlt' }, 5)[0], /mindestens 6/);
  assert.deepEqual(problems({ ...DEFAULTS, leiter: 'erzaehlt' }, 6), []);
});

test('Nacht: Wölfe holen einen, der Heiler schützt, niemand zweimal hintereinander', () => {
  const g = dorf(SIEBEN).ready().night({ 0: 5, 1: 5, 3: 5 });
  assert.equal(g.s.phase, 'bericht'); assert.deepEqual(g.s.news, []);
  g.tick().vote({}).tick();
  assert.equal(g.s.phase, 'nacht'); assert.equal(g.s.n, 2);
  g.no(3, nightMove(5), /schon bewacht/).do(3, nightMove(3));
  g.no(0, nightMove(1)).no(0, nightMove(0)).no(5, nightMove(5)).no(2, nightMove(77));
  g.night({ 0: 5, 1: 5, 3: 6 });
  assert.deepEqual(g.s.news, [{ z: 5, how: 'nacht' }]);
  assert.equal(g.R.view(g.s, 6).p[5].role, 'dorf');
  g.tick();
  assert.equal(g.s.phase, 'tag');
  g.no(5, { t: 'wahl', z: 0 }, /Geister/);
});

test('Wölfe müssen sich einig sein, sonst entscheidet die Zeit', () => {
  const g = dorf(SIEBEN, { hexe: false }).ready(); const { s } = g;
  s.role[4] = 'dorf';
  for (let i = 2; i < 7; i++) g.do(i, nightMove(i === 6 ? 5 : 6, -1, false, true));
  g.do(0, nightMove(5, -1, false, true)).do(1, nightMove(6, -1, false, true));
  assert.equal(s.soon, false); assert.equal(g.see(0).u, true); assert.equal(g.R.view(s, 5).wait, 1);
  g.do(1, nightMove(5)); assert.equal(s.soon, false);
  g.do(1, nightMove(5, -1, false, true)); assert.equal(s.soon, true);
  assert.ok(s.until - g.clock.t < 4000);
  const h = dorf(SIEBEN, { hexe: false }).ready(); h.s.role[4] = 'dorf';
  h.do(0, nightMove(5)).do(1, nightMove(6)).tick();
  assert.equal(h.s.news.length, 1); assert.ok([5, 6].includes(h.s.news[0].z));
});

test('Seherin sieht Wolf oder nicht, auf Wunsch die Rolle, und kann nicht nachlegen', () => {
  const g = dorf(SIEBEN).ready().do(2, nightMove(0)); assert.deepEqual(g.see(2).seen, []);
  g.do(2, nightMove(0, -1, false, true)); assert.deepEqual(g.see(2).seen, [[0, 1]]);
  g.no(2, nightMove(1, -1, false, true), /fertig/);
  const h = dorf(SIEBEN, { blick: 'rolle' }).ready().do(2, nightMove(4, -1, false, true)); assert.deepEqual(h.see(2).seen, [[4, 'hexe']]);
  const k = dorf(SIEBEN).ready().do(2, nightMove(5)).tick(); assert.deepEqual(k.see(2).seen, [[5, 0]]);
});

test('Hexe: jeder Trank einmal, nicht retten und vergiften zugleich', () => {
  const g = dorf(SIEBEN).ready(); const { s } = g;
  g.no(4, nightMove(5, 6));
  for (const [i, z] of [[0, 5], [1, 5], [2, 0], [3, 3], [4, 0], [5, 0], [6, 0]]) g.do(i, nightMove(z, -1, false, true));
  g.tick();
  assert.equal(s.phase, 'hexe'); assert.equal(g.see(4).opfer, 5); assert.equal(g.see(5).opfer, undefined);
  g.no(4, nightMove(0, 5, true)).no(5, nightMove(0, 1)).no(5, nightMove(0, -1, true)).no(4, nightMove(0, 4));
  g.night({}, { 4: [0, 1, true] });
  assert.deepEqual(s.news, [{ z: 1, how: 'nacht' }]); assert.deepEqual(s.trank, { heil: false, gift: false });
  g.tick().vote({}).tick();
  g.night({ 0: 6 }, {});
  assert.deepEqual(s.news, [{ z: 6, how: 'nacht' }]);
});

test('Die Stunde der Hexe entfällt nur, wenn alle wissen, dass sie tot ist', () => {
  for (const zeigen of [true, false]) {
    const g = dorf(SIEBEN, { zeigen }).ready().night({ 0: 4, 1: 4 }).tick().vote({}).tick();
    for (let i = 0; i < 7; i++) if (g.s.alive[i]) g.do(i, nightMove(i === 5 ? 6 : 5, -1, false, true));
    g.tick();
    assert.equal(g.s.phase, zeigen ? 'bericht' : 'hexe');
  }
});

test('Abstimmung: Mehrheit, Stichwahl, Enthaltung, umentscheiden', () => {
  const start = (cfg) => { const g = dorf(SIEBEN, cfg).ready().night(); return g.tick(); };
  let g = start().vote({ 0: 5, 1: 5, 2: 0, 3: 0, 4: 0, 5: 0, 6: 5 });
  assert.equal(g.s.res.z, 0); assert.equal(g.s.alive[0], false);
  g = start().vote({ 0: 5, 1: 5, 2: 0, 3: 0 }); // 2 zu 2, drei enthalten sich: niemand
  assert.equal(g.s.phase, 'bericht'); assert.equal(g.s.res.z, -1);
  g = start().vote({ 0: 5, 1: 5, 2: 0, 3: 0, 4: 6 });
  assert.equal(g.s.phase, 'stich'); assert.deepEqual(g.s.tied, [0, 5]);
  assert.deepEqual(targetsOf(g.R.view(g.s, 0)), [5]);
  g.no(2, { t: 'wahl', z: 6 }).vote({ 0: 5, 1: 5, 2: 0, 3: 0 });
  assert.equal(g.s.phase, 'bericht'); assert.equal(g.s.res.z, -1); assert.equal(g.s.alive.filter(Boolean).length, 7);
  g = start();
  for (let i = 0; i < 7; i++) g.do(i, { t: 'wahl', z: i ? 0 : 1 });
  const { until } = g.s; g.clock.t += 2000; g.do(3, { t: 'wahl', z: 1 }); assert.equal(g.s.until, until + 2000);
  for (let k = 0; k < 9; k++) { g.clock.t += 1500; g.do(3, { t: 'wahl', z: k % 2 }); }
  assert.equal(g.s.until, until - 4000 + 12000, 'ständiges Umwählen hält den Tag nicht auf');
  g.no(3, { t: 'wahl', z: 3 }).no(3, { t: 'wahl', z: '1' }).no(3, { t: 'wahl', z: null }).no(3, { t: 'wahl' }).no(3, { t: 'wahl', z: 99 });
});

test('Offene und geheime Wahl', () => {
  for (const wahl of ['offen', 'geheim']) {
    const g = dorf(SIEBEN, { wahl }).ready().night().tick().do(2, { t: 'wahl', z: 0 });
    const v = g.R.view(g.s, 5);
    assert.equal(v.votes[2], wahl === 'offen' ? 0 : null); assert.equal(v.voted[2], true);
    assert.equal(g.R.view(g.s, 2).votes[2], 0);
    g.vote({ 0: 5, 1: 5, 2: 0, 3: 0, 4: 0, 5: 0 });
    assert.equal(!!g.s.res.votes, wahl === 'offen'); assert.equal(g.s.res.c[0], 4);
  }
});

test('Zeit: ohne Zeitgrenze wartet der Tag, der Spielleiter kann verlängern und beenden', () => {
  let g = dorf(SIEBEN, { tag: 0 }).ready().night().tick();
  assert.equal(g.R.auto(g.s), null); g.no(3, { t: 'weiter' }).no(0, { t: 'mehr' }).no(0, { t: 'zeit' }).do(0, { t: 'weiter' });
  assert.equal(g.s.phase, 'bericht');
  g = dorf(SIEBEN, { tag: 120 }).ready().night().tick(); const u = g.s.until;
  g.no(1, { t: 'mehr' }).do(0, { t: 'mehr' }); assert.equal(g.s.until, u + 60000);
  g.do(2, { t: 'wahl', z: 0 }).tick(); assert.equal(g.s.alive[0], true, 'wer nicht abstimmt, enthält sich');
});

test('Jäger: nimmt einen mit, nachts wie am Tag, und sieht vorher keine Rollen', () => {
  const roles = ['wolf', 'jaeger', 'dorf', 'dorf', 'dorf', 'dorf', 'wolf'];
  const g = dorf(roles, { zeigen: false, tote: 'alles' }).ready().night({ 0: 1, 6: 1 });
  assert.equal(g.R.view(g.s, 2).p[1].role, null); assert.equal(g.see(1).alle, undefined);
  g.tick();
  assert.equal(g.s.phase, 'schuss'); assert.equal(g.R.view(g.s, 2).p[1].role, 'jaeger'); assert.equal(g.see(1).alle, undefined);
  g.no(2, { t: 'schuss', z: 0 }).no(1, { t: 'schuss', z: 1 }).do(1, { t: 'schuss', z: 0 }).tick();
  assert.equal(g.s.alive[0], false); assert.deepEqual(g.see(1).alle, roles);
  g.tick(); assert.equal(g.s.phase, 'tag');
  const h = dorf(roles).ready().night().tick().vote({ 0: 1, 2: 1, 3: 1, 4: 1 }).tick();
  assert.equal(h.s.phase, 'schuss'); h.tick(); assert.equal(h.s.kind, 'schuss'); assert.deepEqual(h.s.news, []); h.tick(); assert.equal(h.s.phase, 'nacht');
});

test('Amor: Verliebte sterben zusammen und gewinnen als Paar aus Wolf und Dorf', () => {
  const roles = ['wolf', 'amor', 'dorf', 'dorf', 'dorf', 'dorf'];
  const g = dorf(roles).ready(); const { s } = g;
  g.no(1, nightMove(2, 2, false, true)).no(1, nightMove(2, -1, false, true)).no(2, nightMove(3, 4));
  g.night({ 1: [0, 2] });
  assert.deepEqual(s.couple, [0, 2]); assert.equal(g.see(0).lieb, 2); assert.equal(g.see(2).lieb, 0); assert.equal(g.see(3).lieb, undefined);
  s.alive = [true, false, true, true, false, false]; assert.equal(winnerOf(s), null);
  s.alive = [true, false, true, false, false, false]; assert.equal(winnerOf(s), 'liebe');
  s.alive = roles.map(() => true);
  g.tick().vote({ 1: 2, 3: 2, 4: 2 });
  assert.deepEqual(s.news, [{ z: 2, how: 'dorf' }, { z: 0, how: 'kummer' }]);
  g.tick(); assert.equal(s.win, 'dorf');
});

test('Sieg: Dorf, Wölfe, niemand', () => {
  const w = (roles, alive) => winnerOf({ role: roles, alive: alive || roles.map(() => true), couple: null });
  assert.equal(w(['wolf', 'dorf', 'dorf']), null); assert.equal(w(['wolf', 'dorf']), 'wolf');
  assert.equal(w(['wolf', 'dorf'], [false, true]), 'dorf'); assert.equal(w(['wolf', 'dorf'], [false, false]), 'niemand');
});

test('Erzähler: hat keine Rolle, sieht alles, stimmt nicht mit', () => {
  const R = rulesFor('g3'); const rnd = makeDice(makeRng(4));
  const s = R.create({ players: Array.from({ length: 6 }, (_, i) => ({ id: 'g' + i, name: 'N' + i })), cfg: { leiter: 'erzaehlt' }, rnd });
  assert.equal(s.teller, 3); assert.equal(s.role[3], 'leiter'); assert.equal(s.alive[3], false);
  assert.equal(s.role.filter((r) => r === 'wolf').length, 1);
  assert.deepEqual(secretOf(R.view(s, 3)).alle, s.role);
  assert.throws(() => R.act(s, 3, { t: 'rolle' }, rnd), RuleError);
  assert.ok(!R.turn(s).includes(3));
});

test('Noch eine Partie: neue Rollen, gleiche Leute, nur der Spielleiter', () => {
  const g = dorf(['wolf', 'dorf', 'dorf', 'dorf', 'dorf']).ready().night().tick().vote({ 1: 0, 2: 0, 3: 0 }).tick();
  assert.equal(g.s.phase, 'ende'); assert.equal(g.s.win, 'dorf'); assert.equal(g.R.auto(g.s), null);
  g.no(1, { t: 'neu' }).do(0, { t: 'neu' });
  assert.equal(g.s.phase, 'rolle'); assert.equal(g.s.game, 2); assert.deepEqual(g.s.names, ['N0', 'N1', 'N2', 'N3', 'N4']); assert.equal(g.s.host, 0);
});

// ---------- Geheimnisse ----------
const PUBLIC_DIFF = ['me', 'x', 'votes'];
const ERLAUBT = { wolf: ['m', 'o', 'u'], seherin: ['seen', 'neu'], heiler: ['last'], hexe: ['trank', 'opfer', 'h'], amor: ['paar'], jaeger: [], dorf: [] };
function secretsOk(R, s) {
  const base = R.view(s, null); const len = new Set();
  assert.deepEqual(secretOf(base), {});
  s.role.forEach((r, i) => {
    const v = R.view(s, i); const x = secretOf(v);
    // Was offen ist, ist für alle genau gleich. Unterschiede gibt es nur im geheimen Teil.
    for (const k of Object.keys(base)) if (!PUBLIC_DIFF.includes(k)) assert.deepEqual(v[k], base[k], k);
    if (s.phase !== 'ende') {
      s.role.forEach((_, j) => { if (v.p[j].role) assert.ok(s.shown[j]); });
      assert.ok(!('log' in v) && !('couple' in v) && !('spur' in v));
      if (s.cfg.wahl === 'geheim' && v.votes) v.votes.forEach((z, j) => { if (j !== i) assert.equal(z, null); });
    }
    assert.equal(v.x.length, SECRET_LEN, 'geheimer Teil hat immer dieselbe Länge');
    len.add(JSON.stringify({ ...v, votes: 0, me: 0 }).length);
    if (r === 'leiter' || (!s.alive[i] && s.cfg.tote === 'alles')) return;
    for (const k of Object.keys(x)) assert.ok(['r', 'z', 'y', 'd', 'lieb', ...ERLAUBT[r]].includes(k), `${r} sieht ${k}`);
    if (x.lieb !== undefined) assert.ok(s.couple.includes(i));
  });
  assert.equal(len.size, 1, 'alle Sichten sind gleich lang');
}

test('300 zufällige Partien enden, und in keinem Moment sieht jemand mehr, als er darf', () => {
  const wins = {}; let max = 0;
  for (let k = 0; k < 300; k++) {
    const rnd = makeDice(makeRng(100 + k)); const clock = { t: 0 }; const R = rulesFor('g0', () => clock.t);
    const n = 5 + (k % 12); const b = () => rnd.chance(0.5);
    let cfg = normalize({ seherin: b(), heiler: b(), hexe: b(), jaeger: b(), amor: b(), zeigen: b(), blick: b() ? 'rolle' : 'wolf', wahl: b() ? 'geheim' : 'offen', tote: b() ? 'alles' : 'dorf', leiter: b() && n > 5 ? 'erzaehlt' : 'spielt' });
    if (problems(cfg, n).length) cfg = normalize({ hexe: false });
    const s = R.create({ players: Array.from({ length: n }, (_, i) => ({ id: 'g' + i, name: 'Spieler ' + i })), cfg, rnd });
    let steps = 0;
    while (!R.over(s)) {
      assert.ok(steps++ < 4000, 'Partie hängt');
      secretsOk(R, s);
      for (let i = 0; i < n; i++) max = Math.max(max, R.view(s, i).x.trimEnd().length);
      const w = R.turn(s);
      if (w.length && !rnd.chance(0.03)) { const i = rnd.pick(w); const v = R.view(s, i); R.act(s, i, rnd.chance(0.05) ? pass(v) : probe(v, 'mittel', rnd), rnd); } else { const a = R.auto(s); clock.t += a.ms; R.act(s, -1, a.a, rnd); }
    }
    secretsOk(R, s);
    wins[s.win] = (wins[s.win] || 0) + 1;
  }
  assert.ok(max <= SECRET_LEN * 0.8, `längster geheimer Teil: ${max}`);
  assert.ok(wins.dorf > 40 && wins.wolf > 40, JSON.stringify(wins));
});

test('Nachts schickt jeder gleich lange Züge', () => {
  assert.equal(new Set([nightMove(3), nightMove(-1), nightMove(12, 4, true, true), nightMove(0, -1, false, true)].map((a) => JSON.stringify(a).length)).size, 1);
  for (const w of ['3 -- 0 1', '03 -- 0 2', '03 04 0', '', null, 5, '03 -- 0 1\n', ['03 -- 0 1']]) {
    const g = dorf(SIEBEN).ready(); g.no(5, { t: 'nacht', w });
  }
});

test('Falsche Züge zur falschen Zeit werden abgelehnt', () => {
  const g = dorf(SIEBEN);
  g.no(1, nightMove(5)).no(1, { t: 'wahl', z: 0 }).no(1, { t: 'schuss', z: 0 }).no(1, { t: 'neu' }).no(1, { t: 'x' }).no(-1, { t: 'weiter' }).no(0, { t: 'weiter' });
  g.ready().no(1, { t: 'rolle' }).no(1, { t: 'wahl', z: 0 });
  assert.ok(EXTRAS.length === 5);
});
