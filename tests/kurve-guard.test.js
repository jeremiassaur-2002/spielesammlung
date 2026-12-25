// Umgebaute Apps gegen den Prüfer des Spielleiters, und ehrliche Handys mit schlechter Leitung.
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, drive } from './kurve-world.js';
import { COUNT, WHY } from '../src/kurve/referee.js';
import { Clock, chance, GAP_PROB, SPEED } from '../src/kurve/rules.js';
import { BEHIND } from '../src/kurve/guard.js';

// Runde mit festen Startplätzen. Der Schummler hat Platz 2 und fährt nach oben, die anderen schlängeln weit weg nach rechts.
function round(o = {}, me = [500, 950, -Math.PI / 2]) {
  const st = [[60, 100, 0], [60, 250, 0], me];
  const w = new World(3, o);
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  w.s[0].ref.spawn = () => {};
  w.bot = (x, i) => { const r = (x.T + 13) % 52 < 26; x.keys = i === 2 ? { l: false, r: false } : { l: !r, r }; };
  Object.assign(w.s[0].S, { st, r: 2, v: w.s[0].S.v + 1 });
  w.s[0].sync();
  w.s[0].next();
  w.until(() => w.s.every((x) => x.phase === 'run'));
  return w;
}
// Umbau: Crashs werden übergangen.
const immortal = (x) => { x.crash = () => { x.head.dead = false; }; };
const patch = (x, f) => { const of = x.fx.of.bind(x.fx); x.fx.of = (seat, t) => (seat === x.me ? { ...of(seat, t), ...f(t) } : of(seat, t)); };
const wall = (w, y, from = 300, to = 700, at = 0) => { // Linie von Platz 1 quer vor dem Schummler, seit Schritt at beim Spielleiter
  for (const x of w.s) for (let k = from; k < to; k += 2) x.trails.add(1, 1, k, y, k + 2, y, 9.3);
  for (let k = from; k < to; k += 2) w.s[0].judge.add(1, 1, [k, y, 0], [k + 2, y, 9.3], at);
};
const circle = (w) => { const bot = w.bot; w.bot = (x, i) => { if (i === 2) x.keys = { l: false, r: true }; else bot(x, i); }; };
const out = (w, i = 2) => w.s[0].S.al[i] === 0;

test('unsterblich gemacht: durch eine Linie fahren beendet die Runde für den Schummler', () => {
  const w = round();
  wall(w, 600); immortal(w.s[2]);
  w.until(() => out(w), 200);
  assert.equal(w.s[0].S.why[2], WHY.line);
  const y = w.s[0].players[2].pts.at(-1)[1];
  assert.ok(y > 585 && y < 612, 'gestoppt an der Linie, nicht dahinter: ' + y);
  w.step(120);
  for (const x of w.s) assert.equal(x.players[2].have, w.s[0].S.dt[2], 'kein Handy zeichnet weiter');
  assert.ok(w.s[2].head.dead, 'auch die unveränderten Teile der umgebauten App hören auf');
});

test('unsterblich gemacht: Wand und eigene Linie zählen auch', () => {
  const w = round({}, [500, 120, -Math.PI / 2]);
  immortal(w.s[2]);
  w.until(() => out(w), 100);
  assert.equal(w.s[0].S.why[2], WHY.line);
  const c = round();
  immortal(c.s[2]); circle(c); // Vollkreis in die eigene Linie
  c.until(() => out(c), 200);
  assert.equal(c.s[0].S.why[2], WHY.line);
});

test('Wer nach dem Ausscheiden weitersendet, baut keine Hindernisse mehr', () => {
  const w = round();
  wall(w, 600); immortal(w.s[2]);
  const x = w.s[2], apply = x.apply.bind(x);
  x.apply = () => { apply(); if (x.head) { x.head.dead = false; x.players[2].dead = false; } }; // ignoriert auch den Schiedsrichter
  w.until(() => out(w), 200);
  const at = w.s[0].S.dt[2];
  w.step(200);
  assert.equal(w.s[0].players[2].have, at);
  assert.equal(w.s[1].players[2].have, at);
});

test('zu schnell, zu enge Kurven, zu dünn, Dauerlücke, Sprung: alles fällt auf', () => {
  const cheats = {
    'doppeltes Tempo': (x) => patch(x, () => ({ speed: 2 })),
    'halbes Tempo': (x) => patch(x, () => ({ speed: 0.5 })),
    '25 % schneller': (x) => patch(x, () => ({ speed: 1.25 })),
    'enge Kurven': (x) => patch(x, () => ({ turn: 1.6 })),
    'dünne Linie': (x) => patch(x, () => ({ size: 0.5 })),
    'Dauerlücke': (x) => patch(x, () => ({ invisible: true })),
    'steht still': (x) => patch(x, () => ({ speed: 0 })),
    Sprung: (x) => { x.head.x += 60; },
  };
  for (const [name, cheat] of Object.entries(cheats)) {
    const w = round();
    circle(w);
    cheat(w.s[2]);
    w.step(75);
    assert.ok(out(w), name + ' nicht erkannt');
    assert.equal(w.s[0].S.why[2], WHY.move, name);
    assert.deepEqual([w.s[0].S.why[0], w.s[0].S.why[1]], [0, 0]);
  }
});

test('Nachsicht nur bei Linien, die der Fahrer noch nicht gesehen haben kann', () => {
  // Alter der Linie beim Durchfahren in Schritten -> gestoppt?
  for (const [age, stopped] of [[15, false], [60, false], [110, true], [400, true]]) {
    const w = round();
    immortal(w.s[2]);
    w.until(() => w.s[2].T >= Math.max(1, 142 - age), 400);
    wall(w, 600, 300, 700, w.s[0].S.T);
    w.until(() => out(w) || w.s[0].players[2].pts.at(-1)[1] < 560, 400);
    assert.equal(out(w), stopped, 'Alter ' + age);
  }
  // Zweimal kurz hintereinander durch gut eine Sekunde alte Linien geht nicht als Aussetzer durch.
  const w = round(); immortal(w.s[2]);
  w.until(() => w.s[2].T >= 80, 400); wall(w, 600, 300, 700, w.s[0].S.T);
  w.until(() => w.s[2].T >= 120, 400); wall(w, 500, 300, 700, w.s[0].S.T);
  w.until(() => out(w), 200);
  assert.ok(w.s[0].players[2].pts.at(-1)[1] > 480);
});

test('erfundene Lücke hilft nicht durch eine Linie', () => {
  const w = round();
  wall(w, 600); immortal(w.s[2]);
  patch(w.s[2], () => ({ invisible: Math.abs(w.s[2].head.y - 600) < 30 }));
  w.until(() => out(w), 200);
  assert.equal(w.s[0].S.why[2], WHY.line);
});

test('ausgedachte Verzögerung hilft nicht: wer immer spät sendet, wird an denselben Linien gemessen', () => {
  const w = round({ delay: 30, jitter: 0 });
  wall(w, 600); immortal(w.s[2]);
  const hold = [];
  w.forge = (i, m) => { if (i !== 2) return m; hold.push(m); return { ...(hold.length > 45 ? hold.shift() : { ...m, q: [] }), a: [0, 0, 0] }; }; // 1,5 s alt, bestätigt nie etwas
  w.until(() => out(w), 400);
  const y = w.s[0].players[2].pts.at(-1)[1];
  assert.ok(y > 585 && y < 612, 'an der Linie gestoppt: ' + y);
});

test('stehen bleiben und nur noch melden, dass man da ist, geht nicht', () => {
  const w = round();
  const x = w.s[2]; x.tick = () => {};
  w.step(BEHIND + 90);
  assert.ok(out(w));
  assert.equal(w.s[0].S.why[2], WHY.gone);
});

test('im Zeitraffer fahren bringt nichts: mehr als eine Sekunde Vorsprung nimmt der Spielleiter nicht an', () => {
  const w = round();
  w.pace = (i) => (i === 2 ? 3 : 1);
  w.step(80);
  assert.ok(w.s[2].T > w.s[0].T + 100);
  assert.ok(w.s[0].players[2].have <= w.s[0].S.T + 60);
  assert.ok(w.s[1].players[2].have <= w.s[0].S.T + 60);
});

test('Mitspieler können einander keine Linien vorsetzen', () => {
  const w = round();
  const before = w.s[1].players[2].have, r = w.s[1].r;
  const p = []; for (let k = 0; k < 60; k++) p.push(8500 + k, 1500, 93);
  w.s[1].receive(2, { g: 'g', sv: 1, r, a: [0, 0, 0], q: [[2, before, before + 60, 0, p], [0, 0, 60, 0, p]] });
  assert.equal(w.s[1].players[2].have, before);
  // Beim Spielleiter zählt nur die eigene Linie des Absenders.
  const h = w.s[0].players[1].have;
  w.s[0].receive(2, { g: 'g', sv: 1, r, a: [0, 0, 0], q: [[1, h, h + 60, 0, p]] });
  assert.equal(w.s[0].players[1].have, h);
});

test('Platz tauschen verweigern geht nicht', () => {
  const w = round();
  const x = w.s[2], fire = x.fire.bind(x);
  x.fire = (f) => { if (f[1] !== 'r_swap') fire(f); };
  immortal(x);
  w.s[0].ref.fire('r_swap', 0, w.s[0].heads()); w.s[0].ref.S.fx[0][4][0] = 2; w.s[0].ref.bump(); w.s[0].sync();
  w.until(() => out(w), 400);
});

test('Spielleiter lädt neu: einer allein kann ihm keinen falschen Punktestand unterschieben', () => {
  const w = round();
  w.step(30);
  w.s[0].S.sc = [3, 2, 1]; w.s[0].ref.bump(); w.s[0].sync();
  w.step(20);
  w.forge = (i, m, x) => (i === 2 ? { ...m, sv: 5000, S: { ...x.S, v: 5000, by: 2, sc: [0, 2, 99] } } : m);
  w.s[0] = w.make(0);
  w.step(500);
  assert.deepEqual(w.s[0].S.sc, [3, 2, 1]);
  assert.deepEqual(w.s[1].S.sc, [3, 2, 1]);
  assert.equal(w.s[0].phase, 'pause', 'nach dem Neuladen wird angehalten');
  assert.equal(w.s[0].next(), true);
  w.step(COUNT + 30);
  assert.equal(w.s[1].phase, 'run');
  assert.deepEqual(w.s[0].S.why, [0, 0, 0]);
});

test('Lücken stehen durch den Startwert fest und sind so häufig wie vorher', () => {
  let c = 0;
  for (let t = 1; t <= 200000; t++) c += chance(12345, 2, t) < GAP_PROB;
  assert.ok(Math.abs(c / 200000 - GAP_PROB) < 0.0006, 'Anteil ' + c / 200000);
  assert.notEqual(chance(1, 0, 5), chance(1, 1, 5));
});

test('Uhr: nach einem Ruckler wird langsam aufgeholt, nichts geht verloren', () => {
  const c = new Clock(); let t = 1000, k = c.steps(t);
  t += 1200; k += c.steps(t);
  assert.ok(k <= 17);
  for (let i = 0; i < 700; i++) { t += 1000 / 60; const n = c.steps(t); assert.ok(n <= 2); k += n; }
  assert.ok(Math.abs(k - ((t - 1000) * 60) / 1000) < 2);
});

// ---------- Ehrliche Handys ----------
function fair(o, spoil = () => {}) {
  const w = new World(4, { off: [], ...o });
  w.bot = drive;
  w.until(() => w.s.every((x) => x.phase === 'ready'));
  for (let r = 0; r < 3; r++) {
    w.s[0].next();
    while (!['end', 'over'].includes(w.s[0].phase)) { spoil(w); w.step(); assert.ok(w.steps < 60000); }
    assert.deepEqual(w.s[0].S.why, [0, 0, 0, 0], JSON.stringify(o));
    w.step(120);
  }
}

test('ehrlich mit schlechter Leitung: niemand wird zu Unrecht gestoppt', () => {
  for (let seed = 1; seed <= 6; seed++) {
    fair({ seed });
    fair({ seed, delay: 120, jitter: 150, loss: 0.3 });
    fair({ seed, delay: 250, jitter: 150, loss: 0.05, every: 5 }); // über den Vermittler
  }
});

test('ehrlich mit Aussetzern: eine Leitung hängt immer wieder eine Sekunde', () => {
  for (let seed = 11; seed <= 16; seed++) fair({ seed }, (w) => { if (w.steps % 300 === 0) w.stall[1 + (w.steps / 300) % 3] = w.t + 1000; });
});

test('ehrlich mit Rucklern: Handys bleiben kurz stehen und holen auf', () => {
  for (let seed = 21; seed <= 26; seed++) {
    const owe = [0, 0, 0, 0], jam = [0, 0, 0, 0];
    fair({ seed }, (w) => {
      if (w.steps % 240 === 0) jam[(w.steps / 240) % 4] = 42; // 0,7 s
      w.s.forEach((x, i) => { x.owed = owe[i]; });
      w.pace = (i) => { if (jam[i] > 0) { jam[i]--; owe[i]++; return 0; } if (owe[i] && w.steps % 10 === 0) { owe[i]--; return 2; } return 1; };
    });
  }
});
