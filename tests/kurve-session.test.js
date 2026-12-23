import test from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../src/kurve/session.js';
import { Referee, startPlaces, COUNT } from '../src/kurve/referee.js';
import { Trails, FIELD, POWER_IDS } from '../src/kurve/rules.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

// Mehrere Handys mit nachgestelltem Netz: Verzögerung, Verlust, falsche Reihenfolge.
class World {
  constructor(n, { delay = 60, jitter = 40, loss = 0, off = POWER_IDS, seed = 1 } = {}) {
    this.t = 0; this.wire = []; this.rnd = seeded(seed); this.hostSeat = 0;
    Object.assign(this, { n, delay, jitter, loss, off });
    this.dead = new Set();
    this.s = Array.from({ length: n }, (_, i) => this.make(i));
    this.steps = 0;
    this.bot = null;
  }
  make(i) {
    return new Session({ gameId: 'g', n: this.n, me: i, cfg: { off: this.off }, isHost: () => this.hostSeat === i, hostSeat: () => this.hostSeat, now: () => this.t, rnd: seeded(100 + i) });
  }
  step(k = 1) {
    while (k-- > 0) {
      this.t += 1000 / 60; this.steps++;
      this.wire = this.wire.filter((w) => {
        if (w.at > this.t) return true;
        if (!this.dead.has(w.to)) this.s[w.to].receive(w.from, JSON.parse(w.m));
        return false;
      });
      this.s.forEach((x, i) => {
        if (this.dead.has(i)) return;
        if (this.bot) this.bot(x, i);
        x.host(this.t);
        x.tick();
        if (this.steps % 2) return;
        for (let j = 0; j < this.n; j++) if (j !== i && this.rnd() >= this.loss) this.wire.push({ at: this.t + this.delay + this.rnd() * this.jitter, from: i, to: j, m: JSON.stringify(x.pack([j])) });
      });
    }
  }
  until(f, max = 6000) { let i = 0; while (!f()) { if (i++ > max) assert.fail('Zeit abgelaufen, Phase ' + this.s.map((x) => x.phase)); this.step(); } }
}
// einfacher Fahrer: weicht aus, damit Runden eine Weile dauern
function drive(x) {
  const h = x.head;
  if (!h || h.dead) { x.keys = { l: false, r: false }; return; }
  const free = (d) => { for (let k = 14; k < 130; k += 5) { const a = h.x + Math.cos(d) * k, b = h.y + Math.sin(d) * k; if (a < 25 || b < 25 || a > FIELD - 25 || b > FIELD - 25 || x.trails.hit(a, b, -1)) return k; } return 130; };
  const f = free(h.dir), l = free(h.dir - 0.7), r = free(h.dir + 0.7);
  x.keys = { l: f < 130 && l >= r, r: f < 130 && r > l };
}
const lines = (x) => x.trails.segs.map((s) => [s.seat, s.tick, Math.round(s.x1), Math.round(s.y1)].join()).sort();

test('Startplätze: Abstand untereinander und Platz nach vorn', () => {
  for (let s = 1; s < 60; s++) {
    const st = startPlaces(6, seeded(s));
    st.forEach(([x, y, d], i) => {
      assert.ok(x + Math.cos(d) * 200 > 10 && x + Math.cos(d) * 200 < FIELD - 10 && y + Math.sin(d) * 200 > 10 && y + Math.sin(d) * 200 < FIELD - 10, 'Wand ' + s);
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(x - st[j][0], y - st[j][1]) > 100, 'zu nah ' + s);
    });
  }
});

test('alle kommen in dieselbe Runde und starten nach dem Vorlauf', () => {
  const w = new World(3);
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  assert.deepEqual(w.s[1].S.st, w.s[0].S.st);
  assert.equal(w.s[1].next(), false, 'nur der Spielleiter darf weiter');
  w.step(20);
  assert.equal(w.s[0].phase, 'ready');
  assert.equal(w.s[0].next(), true);
  w.step(COUNT - 10);
  assert.ok(w.s.every((x) => x.phase === 'count'));
  w.step(30);
  assert.ok(w.s.every((x) => x.phase === 'run'));
});

test('ganze Runden mit Verlust und Verzögerung: alle Handys zeigen dasselbe', () => {
  for (const o of [{}, { loss: 0.3, delay: 100, jitter: 150, seed: 4 }, { loss: 0.2, off: [], seed: 9 }, { loss: 0.2, off: [], seed: 12 }]) {
    const w = new World(4, o);
    w.bot = drive;
    w.until(() => w.s.every((x) => x.phase === 'ready'));
    for (let round = 0; round < 4; round++) {
      w.s[0].next();
      w.until(() => w.s[0].phase === 'end' || w.s[0].phase === 'over', 20000);
      w.step(150);
      const S = w.s[0].S;
      assert.equal(S.al.reduce((a, b) => a + b), 1);
      for (const x of w.s) {
        assert.equal(x.phase, S.ph);
        assert.deepEqual(x.S.sc, S.sc);
        assert.deepEqual(lines(x), lines(w.s[0]), 'Linien unterschiedlich bei ' + JSON.stringify(o));
      }
      assert.ok(w.s[0].T > 100);
    }
    assert.equal(w.s[0].S.sc.reduce((a, b) => a + b), 4 * (3 + 2 + 1), 'Punkte je Runde 3+2+1');
  }
});

test('Pause hält alle an, Weiter geht mit Vorlauf weiter', () => {
  const w = new World(2);
  w.bot = drive;
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  w.s[0].next();
  w.step(COUNT + 60);
  w.s[0].pause();
  w.step(30);
  const have = w.s.map((x) => x.players[x.me].have);
  w.step(120);
  assert.deepEqual(w.s.map((x) => x.phase), ['pause', 'pause']);
  assert.deepEqual(w.s.map((x) => x.players[x.me].have), have);
  w.s[0].next();
  w.step(COUNT + 30);
  assert.ok(w.s.every((x) => x.phase === 'run' && !x.head.dead));
  assert.ok(w.s[1].players[1].have > have[1]);
});

test('Powerup: wer zuerst da ist, bekommt es, nur einmal', () => {
  const w = new World(3, { off: ['o_random'] });
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  w.s[0].ref.spawn = () => {};
  w.s[0].next();
  w.step(COUNT + 20);
  const S = w.s[0].S;
  const h = w.s[2].head;
  S.it.push([S.id++, 'r_thick', h.x + Math.cos(h.dir) * 80, h.y + Math.sin(h.dir) * 80]);
  w.s[0].ref.bump(); w.s[0].sync();
  w.step(60);
  assert.equal(S.it.length, 0);
  assert.equal(S.fx.filter((f) => f[1] === 'r_thick').length, 1);
  assert.equal(S.fx[0][2], 2);
  assert.equal(w.s[0].fx.of(0, w.s[0].T).size, 2);
  assert.equal(w.s[1].fx.of(1, w.s[1].T).size, 2);
  assert.equal(w.s[1].fx.of(2, w.s[1].T).size, 1);
});

test('Platz tauschen: beide Köpfe wechseln den Ort und überleben den Wechsel', () => {
  const w = new World(2, { delay: 120, off: ['o_random'] });
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  w.s[0].ref.spawn = () => {};
  Object.assign(w.s[0].S, { st: [[200, 200, 0], [200, 800, 0]], v: w.s[0].S.v + 1, r: 2 });
  w.s[0].sync();
  w.s[0].next();
  w.step(COUNT + 60);
  w.s[0].ref.fire('r_swap', 0, w.s[0].heads()); w.s[0].ref.bump(); w.s[0].sync();
  w.step(60);
  assert.ok(w.s[0].head.y > 700 && w.s[1].head.y < 300);
  assert.ok(!w.s[0].head.dead && !w.s[1].head.dead);
  assert.ok(w.s[0].trails.segs.every((s) => Math.abs(s.y1 - s.y0) < 20), 'kein Strich quer');
});

test('Spur löschen lässt auf allen Handys dasselbe übrig', () => {
  const w = new World(3, { delay: 150, loss: 0.2 });
  w.bot = drive;
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  w.s[0].next();
  w.step(COUNT + 90);
  w.s[0].ref.fire('b_clear', 0, w.s[0].heads()); w.s[0].ref.bump(); w.s[0].sync();
  w.step(20); w.s[0].pause(); w.step(120);
  assert.ok(lines(w.s[0]).length > 5 && lines(w.s[0]).length < 150);
  assert.deepEqual(lines(w.s[1]), lines(w.s[0]));
  assert.deepEqual(lines(w.s[2]), lines(w.s[0]));
});

test('Handy fällt aus: scheidet nach kurzer Zeit aus; zurück ist es nächste Runde dabei', () => {
  const w = new World(3);
  w.bot = drive;
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  w.s[0].next();
  w.step(COUNT + 60);
  w.dead.add(2);
  w.step(200);
  assert.equal(w.s[0].S.al[2], 0);
  w.dead.delete(2);
  w.s[2] = w.make(2); // App neu geladen: weiß nichts mehr
  w.step(60);
  assert.equal(w.s[2].S.r, w.s[0].S.r);
  assert.equal(w.s[2].head.dead, true);
  w.until(() => w.s[0].phase === 'end', 20000);
  w.step(60);
  // Nur die eigene Linie von vor dem Neuladen fehlt, die kannte allein das alte Fenster.
  const others = (x) => lines(x).filter((l) => !l.startsWith('2,'));
  assert.ok(others(w.s[0]).length > 100);
  assert.deepEqual(others(w.s[2]), others(w.s[0]), 'verpasste Linien nachgeholt');
  w.s[0].next();
  w.step(COUNT + 40);
  assert.equal(w.s[2].phase, 'run');
  assert.equal(w.s[2].head.dead, false);
});

test('Spielleiter fällt aus: der nächste führt mit demselben Punktestand weiter', () => {
  const w = new World(3);
  w.bot = drive;
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  w.s[0].next();
  w.until(() => w.s[0].phase === 'end', 20000);
  w.step(30);
  const sc = [...w.s[1].S.sc];
  w.dead.add(0);
  w.step(200);
  w.hostSeat = 1;
  w.step(5);
  assert.deepEqual(w.s[1].S.sc, sc);
  assert.equal(w.s[1].next(), true);
  w.step(COUNT + 30);
  assert.equal(w.s[2].phase, 'run');
  assert.equal(w.s[2].S.al[0], 0, 'wer fehlt, fährt nicht mit');
  // Der alte Spielleiter kommt neu geladen zurück und übernimmt den laufenden Stand statt eines leeren.
  w.dead.delete(0); w.s[0] = w.make(0); w.hostSeat = 0;
  w.step(120);
  assert.equal(w.s[0].S.no, 2);
  assert.ok(w.s[0].ref && !w.s[1].ref);
});

test('allein geht es nicht weiter', () => {
  const w = new World(2);
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  w.dead.add(1);
  w.step(240);
  assert.equal(w.s[0].next(), false);
});

test('Sieg: Ziel erreicht und zwei Punkte Vorsprung, danach beginnt Weiter eine neue Partie', () => {
  const mk = (sc) => { const r = new Referee({ n: 3, seat: 0, cfg: {}, rnd: seeded(3) }); r.next([1, 1, 1]); r.S.ph = 'run'; r.S.sc = sc; r.death(1); r.death(2); return r; };
  assert.equal(mk([18, 5, 5]).S.ph, 'over');
  assert.equal(mk([18, 5, 5]).S.win, 0);
  assert.equal(mk([18, 5, 18]).S.ph, 'end'); // 20 zu 19
  assert.equal(mk([17, 5, 5]).S.ph, 'end');
  const r = mk([18, 5, 5]);
  r.next([1, 1, 1]);
  assert.deepEqual(r.S.sc, [0, 0, 0]);
  assert.equal(r.S.no, 1);
});
