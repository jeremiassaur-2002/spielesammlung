// Vier Murmeln: Spielleiter und Mitspieler über einen nachgebauten Raum.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, cleanAction } from '../src/murmeln/session.js';
import { openTubes } from '../src/murmeln/engine.js';
import { makeRand } from '../src/murmeln/bots.js';

// Raum im Speicher: verliert auf Wunsch Nachrichten, Absender nur bei sendTo geprüft.
class Net {
  constructor(loss = 0, seed = 1) { this.rooms = new Map(); this.log = []; this.loss = loss; this.r = makeRand(seed); this.off = new Set(); this.away = new Set(); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const room = {
      subs, on: (e, f) => { subs[e].add(f); return () => subs[e].delete(f); },
      isOnline: (x) => !this.off.has(x), isAway: (x) => this.away.has(x),
      sendGame: (o) => { for (const k of this.rooms.keys()) if (k !== id) this.pass(id, k, o, false); },
      sendTo: (to, o) => this.pass(id, to, o, true),
    };
    this.rooms.set(id, room);
    return room;
  }
  pass(from, to, data, priv) {
    const text = JSON.stringify(data);
    this.log.push({ from, to, text, priv });
    if (this.off.has(from) || this.off.has(to) || this.r() < this.loss) return;
    setTimeout(() => { const x = this.rooms.get(to); if (x) for (const f of [...x.subs.game]) f({ from, data: JSON.parse(text), priv }); }, 1);
  }
  update() { for (const x of this.rooms.values()) for (const f of [...x.subs.update]) f(); }
}
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
async function until(fn, what = '', ms = 8000) { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen: ' + what); await wait(4); } }

const HUMANS = [{ id: 'h0', name: 'Anna' }, { id: 'h1', name: 'Ben' }];
const FAST = { delay: 0.01, pulse: 60, refill: 2, thinkMs: 5, first: 0 };
function table({ roster = HUMANS, cfg = {}, loss = 0, host = 'h0', opts = {}, store = {} } = {}) {
  const net = new Net(loss);
  const ctx = (me) => ({ room: net.room(me), me, host, isHost: me === host, roster, gameId: 'g1', cfg, save: (x) => { store.x = JSON.parse(JSON.stringify(x)); }, load: () => store.x });
  const views = {}; const errs = []; const lost = [];
  const on = (id) => ({ onView: (v) => { views[id] = v; }, onStatus: (x) => { if (x.err) errs.push([id, x.err]); if (x.lost !== undefined) lost.push([id, x.lost]); } });
  const h = new Host(ctx(host), on(host), { ...FAST, ...opts });
  const clients = {};
  for (const p of roster) if (!p.bot && p.id !== host) clients[p.id] = new Client(ctx(p.id), on(p.id), { resend: 40, ask: 30 });
  const seat = (i) => { const id = roster[i].id; return id === host ? h : clients[id]; };
  return { net, host: h, clients, views, errs, lost, ctx, on, seat, store, stop() { h.stop(); for (const c of Object.values(clients)) c.stop(); } };
}

for (const loss of [0, 0.2]) {
  test(`Zwei Handys spielen drei Runden zu Ende${loss ? ', auch wenn jede fünfte Nachricht verloren geht' : ''}`, async () => {
    const T = table({ loss });
    const r = makeRand(5);
    try {
      const t0 = Date.now();
      while (!(T.host.s.round === 3 && T.host.s.phase === 'end')) {
        assert.ok(Date.now() - t0 < 25000, 'hängt in Runde ' + T.host.s.round);
        for (const [i, id] of [[0, 'h0'], [1, 'h1']]) {
          const v = T.views[id];
          if (!v || T.seat(i).busy) continue;
          if (v.phase === 'end') { if (v.round < 3 && i === 1) T.seat(i).act({ t: 'next' }); } else if (v.turn === i) { const o = openTubes(v); T.seat(i).act({ t: 'drop', col: o[Math.floor(r() * o.length)] }); }
        }
        await wait(2);
      }
      await until(() => T.views.h1.phase === 'end' && T.views.h1.round === 3, 'Ende bei Ben');
      assert.deepEqual(T.views.h1.tubes, T.host.s.tubes);
      assert.deepEqual(T.views.h1.score, T.host.s.score);
      assert.deepEqual(T.errs, []);
    } finally { T.stop(); }
  });
}

test('Der Spielleiter nimmt Züge nur vom geprüften Absender, nur wenn er dran ist und nur für die eigene Farbe', async () => {
  const T = table();
  try {
    await until(() => T.views.h1);
    const s0 = T.host.s;
    const msg = (o) => ({ u: 'murmeln', g: 'g1', k: 'a', id: 'x' + Math.random(), q: s0.seq, a: { t: 'drop', col: 2 }, ...o });
    const hit = (from, data, priv = true) => T.host.receive({ from, data, priv });
    assert.equal(s0.turn, 0);
    hit('h1', msg()); // nicht dran
    hit('h1', msg({ a: { t: 'drop', col: 2, seat: 0 } })); // gibt sich als Anna aus
    hit('fremd', msg()); hit('h0', msg(), true); // Fremder; eigene Kennung von außen
    for (const junk of [null, 5, 'a', [], { u: 'murmeln' }, msg({ a: null }), msg({ a: { t: '__proto__' } }), msg({ id: 'x'.repeat(5000) }), msg({ g: 'anderes' }), msg({ a: { t: 'next' } })]) hit('h1', junk);
    assert.equal(T.host.s, s0);
    T.host.act({ t: 'drop', col: 3 });
    const s1 = T.host.s;
    hit('h1', msg({ q: s1.seq }), false); // Absender nicht geprüft
    assert.equal(T.host.s, s1);
    hit('h1', msg({ q: s1.seq, a: { t: 'drop', col: 3, seat: 0 } })); // Die Farbe bestimmt der Platz, nicht die Nachricht
    assert.deepEqual(T.host.s.tubes[3], [0, 1]);
  } finally { T.stop(); }
});

test('Doppelt zugestellte Züge zählen einmal, veraltete gar nicht', async () => {
  const T = table();
  try {
    T.host.act({ t: 'drop', col: 0 });
    const q = T.host.s.seq;
    const m = { u: 'murmeln', g: 'g1', k: 'a', id: 'eins', q, a: { t: 'drop', col: 1 } };
    T.host.receive({ from: 'h1', data: m, priv: true });
    const after = T.host.s;
    assert.deepEqual(after.tubes[1], [1]);
    T.host.receive({ from: 'h1', data: m, priv: true });
    assert.equal(T.host.s, after);
    T.host.act({ t: 'drop', col: 0 });
    const s = T.host.s;
    T.host.receive({ from: 'h1', data: { ...m, id: 'zwei' }, priv: true }); // alter Stand
    assert.equal(T.host.s, s);
  } finally { T.stop(); }
});

test('Nur bekannte Felder kommen aus dem Netz in die Regeln', () => {
  assert.deepEqual(cleanAction({ t: 'drop', col: 3, seat: 0, winner: 1 }), { t: 'drop', col: 3 });
  assert.deepEqual(cleanAction({ t: 'hint', col: 3, why: 'sieg' }), { t: 'hint' });
  assert.deepEqual(cleanAction({ t: 'next', x: 1 }), { t: 'next' });
  for (const a of [null, 'drop', {}, { t: 'drop' }, { t: 'drop', col: '3' }, { t: 'drop', col: 9 }, { t: 'win' }, { t: 'constructor' }]) assert.equal(cleanAction(a), null);
});

test('Gegen einen Computer: Er zieht von selbst, die neue Runde startet der Mensch', async () => {
  const T = table({ roster: [HUMANS[0], { id: 'b', name: 'Rosa', bot: true, lvl: 'schwer' }], opts: { first: 1 } });
  try {
    const r = makeRand(2);
    while (T.host.s.phase === 'play') {
      await until(() => T.host.s.turn !== 1, 'Computer zieht');
      if (T.host.s.phase !== 'play') break;
      const o = openTubes(T.host.s); T.host.act({ t: 'drop', col: o[Math.floor(r() * o.length)] });
    }
    assert.equal(T.host.s.phase, 'end');
    await wait(40);
    assert.equal(T.host.s.round, 1);
    T.host.act({ t: 'next' });
    assert.equal(T.host.s.round, 2);
  } finally { T.stop(); }
});

test('Tipp: Der Spielleiter sucht ihn aus, nur der Fragende sieht die Röhre, und er kostet einen von drei', async () => {
  const T = table({ cfg: { tips: 'drei' }, opts: { first: 1 } });
  try {
    await until(() => T.views.h1);
    T.clients.h1.act({ t: 'hint' });
    await until(() => T.views.h1.hint, 'Tipp kommt an');
    assert.ok(openTubes(T.views.h1).includes(T.views.h1.hint.col));
    assert.deepEqual(T.views.h1.hints, [3, 2]);
    assert.deepEqual(T.views.h0.hint, { seat: 1 });
    // Niemand kann sich einen Tipp für den anderen holen oder ihn ausspähen.
    for (const m of T.net.log.filter((x) => x.to !== 'h1')) assert.ok(!m.text.includes('"why"'), m.text);
    const s = T.host.s;
    T.host.act({ t: 'hint' });
    await wait(40);
    assert.equal(T.host.s, s);
    assert.equal(T.errs[0][0], 'h0');
  } finally { T.stop(); }
});

test('Tipps ausgeschaltet: Die Bitte wird abgelehnt', async () => {
  const T = table({ opts: { first: 1 } });
  try {
    await until(() => T.views.h1);
    T.clients.h1.act({ t: 'hint' });
    await until(() => T.errs.length, 'Ablehnung');
    assert.match(T.errs[0][1], /ausgeschaltet/);
    assert.equal(T.host.s.hint, null);
  } finally { T.stop(); }
});

test('Ist jemand weg, wartet das Spiel. Der Spielleiter kann einen Computer einspringen lassen, bis er zurück ist', async () => {
  const T = table({ opts: { first: 1 } });
  try {
    await until(() => T.views.h1);
    T.net.off.add('h1'); T.net.update();
    assert.deepEqual(T.views.h0.away, [null, 'offline']);
    await wait(60);
    assert.equal(T.host.s.seq, 0, 'niemand zieht ungefragt für ihn');
    T.host.setProxy(1, true);
    assert.deepEqual(T.views.h0.away, [null, 'computer']);
    await until(() => T.host.s.turn === 0, 'Computer springt ein');
    T.net.off.delete('h1'); T.net.update();
    assert.deepEqual(T.views.h0.away, [null, null]);
    T.host.act({ t: 'drop', col: 0 });
    const seq = T.host.s.seq;
    await wait(60);
    assert.equal(T.host.s.seq, seq, 'Ben ist wieder selbst dran');
    await until(() => T.views.h1.seq === seq, 'Ben hat den neuen Stand');
    T.clients.h1.act({ t: 'drop', col: 6 });
    await until(() => T.host.s.seq === seq + 1, 'Bens Zug');
    T.host.setProxy(1, true); // Für jemanden, der da ist, spielt kein Computer.
    assert.deepEqual(T.views.h0.away, [null, null]);
  } finally { T.stop(); }
});

test('Nach einem Neuladen geht es genau dort weiter, eine andere Partie fängt neu an', async () => {
  const store = {};
  const A = table({ store });
  A.host.act({ t: 'drop', col: 4 });
  A.stop();
  const B = table({ store });
  try { assert.deepEqual(B.host.s.tubes[4], [0]); } finally { B.stop(); }
  for (const x of [{ ...store.x, g: 'alt' }, { g: 'g1', s: { v: 1 } }, 'kaputt', null]) {
    const C = table({ store: { x } });
    try { assert.equal(C.host.s.seq, 0); } finally { C.stop(); }
  }
});

test('Der Spielleiter kann zwei andere spielen lassen und schaut dann zu', async () => {
  const T = table({ roster: [{ id: 'h1', name: 'Ben' }, { id: 'h2', name: 'Cleo' }], host: 'h0' });
  try {
    await until(() => T.views.h1 && T.views.h2);
    assert.equal(T.views.h0.me, null);
    T.host.act({ t: 'drop', col: 0 });
    assert.equal(T.host.s.seq, 0, 'Zuschauer ziehen nicht');
    T.clients.h1.act({ t: 'drop', col: 0 });
    await until(() => T.views.h2.seq === 1 && T.views.h0.seq === 1);
  } finally { T.stop(); }
});

test('Mitspieler glauben nur dem Spielleiter und nur einer brauchbaren Sicht', async () => {
  const T = table();
  try {
    await until(() => T.views.h1);
    const c = T.clients.h1; const v0 = T.views.h1;
    const v = (o) => ({ u: 'murmeln', g: 'g1', k: 'v', v: { ...JSON.parse(JSON.stringify(v0)), seq: 50, score: [9, 0], ...o } });
    c.receive({ from: 'fremd', data: v(), priv: true });
    c.receive({ from: 'h0', data: v(), priv: false });
    c.receive({ from: 'h0', data: v({ tubes: 'x' }), priv: true });
    c.receive({ from: 'h0', data: { ...v(), g: 'andere' }, priv: true });
    assert.equal(T.views.h1, v0);
    c.receive({ from: 'h0', data: v(), priv: true });
    assert.equal(T.views.h1.seq, 50);
  } finally { T.stop(); }
});
