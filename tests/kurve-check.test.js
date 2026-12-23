import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanState, cleanPacket, cleanWidth } from '../src/kurve/check.js';
import { Referee } from '../src/kurve/referee.js';
import { Session } from '../src/kurve/session.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const state = () => { const r = new Referee({ n: 3, seat: 0, cfg: {}, rnd: seeded(5) }); r.next([1, 1, 1]); r.S.ph = 'run'; for (let i = 0; i < 900; i++) r.tick(); const heads = [0, 1, 2].map((i) => ({ x: 100 * i, y: 5, dir: 1, have: 10 })); r.fire('b_clear', 1, heads); r.fire('r_swap', 1, heads); r.fire('g_fast', 2, heads); return JSON.parse(JSON.stringify(r.S)); };

test('echter Stand kommt unverändert durch', () => {
  const S = state();
  assert.ok(S.it.length && S.fx.length === 3);
  assert.deepEqual(cleanState(S, 3), S);
});

test('Text, falsche Längen, unbekannte Powerups und Unsinn werden abgelehnt', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const muts = [
    (S) => { S.no = evil; }, (S) => { S.sc[1] = evil; }, (S) => { S.sc = [1, 2]; }, (S) => { S.win = 7; }, (S) => { S.ph = evil; }, (S) => { S.ph = 'over'; },
    (S) => { S.st[0][0] = 1e9; }, (S) => { S.st[0] = null; }, (S) => { S.it = Array(5000).fill([1, 'g_fast', 5, 5]); }, (S) => { S.it[0][1] = 'constructor'; },
    (S) => { S.it[0][1] = '__proto__'; }, (S) => { S.fx[0][4] = null; }, (S) => { S.fx[1][4] = [9, [0, 0, 0], [0, 0, 0]]; }, (S) => { S.fx[2][2] = -1; }, (S) => { S.T = Infinity; }, (S) => { S.v = 1.5; }, (S) => { S.by = 3; }, (S) => { delete S.al; }, (S) => { S.why[0] = evil; }, (S) => { S.dt = [1]; }, (S) => { S.sd = -1; },
  ];
  muts.forEach((f, i) => { const S = state(); f(S); assert.equal(cleanState(S, 3), null, 'Fall ' + i); });
  for (const x of [null, 5, 'x', [], {}]) assert.equal(cleanState(x, 3), null);
});

test('Zusatzfelder werden weggeworfen', () => {
  const S = state(); S.evil = '<script>'; S.fx[2].push('mehr');
  const c = cleanState(S, 3);
  assert.equal('evil' in c, false);
  assert.equal(c.fx[2].length, 4);
});

test('Linienstücke quer übers Feld oder riesig dick zählen als Lücke', () => {
  assert.equal(cleanWidth([0, 0], [900, 900], 9), 0);
  assert.equal(cleanWidth([0, 0], [2, 1], 500), 0);
  assert.equal(cleanWidth([0, 0], [2, 1], 9.3), 9.3);
});

const make = (me, hostSeat) => { const w = { t: 0 }; w.s = new Session({ gameId: 'g', n: 3, me, cfg: {}, isHost: () => hostSeat === me, hostSeat: () => hostSeat, now: () => w.t, rnd: seeded(me + 1) }); return w; };

test('Mitspieler kann den Stand nicht fälschen, nur der Spielleiter bestimmt', () => {
  const S = state();
  const w = make(2, 0);
  w.s.receive(0, { g: 'g', sv: S.v, r: 0, S });
  assert.equal(w.s.S.sc[1], 0);
  const fake = { ...state(), v: S.v + 50, by: 1, sc: [0, 99, 0] };
  w.s.receive(1, { g: 'g', sv: fake.v, r: 0, S: fake });
  assert.equal(w.s.S.sc[1], 0);
  // Auch nicht als Erster, bevor der Spielleiter etwas geschickt hat, und nicht beim Spielleiter selbst.
  const early = make(2, 0);
  early.s.receive(1, { g: 'g', sv: fake.v, r: 0, S: fake });
  assert.equal(early.s.S, null);
  const h = make(0, 0);
  h.s.receive(1, { g: 'g', sv: fake.v, r: 0, S: fake });
  h.s.host(0);
  assert.deepEqual(h.s.S.sc, [0, 0, 0]);
  h.s.receive(1, { g: 'g', sv: fake.v, r: 0, S: fake });
  assert.deepEqual(h.s.S.sc, [0, 0, 0], 'einer allein genügt nie');
});

test('Powerup gibt es nur, wenn man wirklich dort war', () => {
  const w = make(0, 0);
  for (const i of [1, 2]) w.s.receive(i, { g: 'g', sv: 0, r: 0 });
  w.s.host(0); w.s.next();
  w.s.ref.S.cd = 1; w.s.tick();
  const [x, y] = w.s.S.st[1];
  const far = [x > 500 ? 60 : 940, y > 500 ? 60 : 940];
  w.s.S.it.push([777, 'g_fast', ...far], [778, 'g_fast', x, y]);
  const pk = (k) => ({ g: 'g', sv: 1, r: w.s.r, q: [[1, 0, 0, 0, []]], a: [0, 0, 0], k });
  w.s.receive(1, pk([777]));
  assert.ok(w.s.S.it.some((i) => i[0] === 777));
  w.s.receive(1, pk([778]));
  assert.ok(!w.s.S.it.some((i) => i[0] === 778));
});

test('Zufallsmüll bringt kein Handy zum Absturz', () => {
  const rnd = seeded(42);
  const junk = (d = 0) => { const k = Math.floor(rnd() * (d > 2 ? 7 : 9)); return [null, -1, 1e308, 'x', NaN, true, 7, Array.from({ length: 3 }, () => (d > 2 ? 1 : junk(d + 1))), { a: d > 2 ? 1 : junk(d + 1), length: 3 }][k]; };
  const w = make(0, 0);
  for (const i of [1, 2]) w.s.receive(i, { g: 'g', sv: 0, r: 0 });
  w.s.host(0); w.s.next(); w.s.ref.S.cd = 1; w.s.tick();
  const keys = ['sv', 'r', 'q', 'a', 'k', 'd', 'S', 'o'];
  for (let i = 0; i < 20000; i++) {
    const m = { g: 'g', sv: 1, r: w.s.r, q: [[1 + (i % 2), 0, 5, 0, [1, 2, 3]]], a: [0, 0, 0], k: [1] };
    if (rnd() < 0.5) m.q[0][Math.floor(rnd() * 5)] = junk();
    for (let j = 0; j < 2; j++) m[keys[Math.floor(rnd() * keys.length)]] = junk();
    if (rnd() < 0.3) { m.S = state(); const ks = Object.keys(m.S); m.S[ks[Math.floor(rnd() * ks.length)]] = junk(); }
    w.s.receive(1 + (i % 2), m);
    if (i % 50 === 0) w.s.tick();
  }
  assert.ok(w.s.players[1].pts.every((p) => p.every(Number.isFinite)));
  assert.equal(cleanPacket({ g: 'anderes' }, 3, 'g'), null);
});
