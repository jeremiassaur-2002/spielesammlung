import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, cleanAction, OFFER_MS } from '../src/planet/session.js';
import { botAction, botAnswer, makeRand } from '../src/planet/bots.js';
import { waiting } from '../src/planet/engine.js';
import { roadSpots } from '../src/planet/rules.js';

// Nachgebauter Raum: verlustbehaftet, mit geprüftem Absender nur bei sendTo.
class Net {
  constructor({ loss = 0, seed = 1 } = {}) { this.rooms = new Map(); this.log = []; this.loss = loss; this.r = makeRand(seed); this.off = new Set(); }
  room(id) {
    const subs = { game: new Set(), update: new Set() }; const net = this;
    const room = {
      deviceId: id, subs,
      on(e, f) { subs[e].add(f); return () => subs[e].delete(f); },
      isOnline: (x) => !net.off.has(x),
      sendGame(o) { for (const k of net.rooms.keys()) if (k !== id) net.pass(id, k, o, false); },
      sendTo(to, o) { net.pass(id, to, o, true); },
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
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(fn, ms = 8000) { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await pause(5); } }

function table({ humans = 3, bots = 1, cfg = {}, loss = 0, delay = 0.004, save, load } = {}) {
  const net = new Net({ loss });
  const roster = [...Array.from({ length: humans }, (_, i) => ({ id: 'h' + i, name: 'H' + i })), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: 'mittel' }))];
  const ctx = (i) => ({ room: net.room('h' + i), me: 'h' + i, host: 'h0', isHost: i === 0, roster, gameId: 'g1', cfg, save, load });
  const views = []; const errs = [];
  const host = new Host(ctx(0), { onView: (v) => { views[0] = v; }, onStatus: (x) => x.err && errs.push([0, x.err]) }, { delay, pulse: 60, refill: 2 });
  const clients = [];
  for (let i = 1; i < humans; i++) clients[i] = new Client(ctx(i), { onView: (v) => { views[i] = v; }, onStatus: (x) => x.err && errs.push([i, x.err]) }, { resend: loss ? 40 : 1300, ask: 30 });
  return { net, host, clients, views, errs, roster, ctx, stop() { host.stop(); clients.forEach((c) => c && c.stop()); } };
}

for (const loss of [0, 0.12]) {
  test(`Drei Handys und ein Computer spielen über das Netz zu Ende${loss ? ' (mit Verlusten)' : ''}`, async () => {
    const T = table({ cfg: { target: 6 }, loss });
    const r = makeRand(4); const last = [];
    try {
      const t0 = Date.now();
      while (T.host.s.phase !== 'over') {
        assert.ok(Date.now() - t0 < 30000, 'hängt in ' + T.host.s.phase);
        for (let i = 0; i < 3; i++) {
          const v = T.views[i];
          if (!v || (i && T.clients[i].busy) || last[i] === v.seq) continue;
          let a = null;
          if (v.offer && v.turn !== i) { if (v.offer.answers[i] === undefined) a = botAnswer(v, 'mittel', r); } else if (v.phase === 'drop' ? v.drop[i] : v.turn === i) { if (!v.offer || Object.keys(v.offer.answers).length === 3) a = v.phase === 'over' ? null : botAction(v, 'mittel', r); }
          if (a) { last[i] = v.seq; (i ? T.clients[i] : T.host).act(a); }
        }
        await pause(2);
      }
      await until(() => T.views[1].phase === 'over' && T.views[2].phase === 'over', 12000);
      assert.equal(T.views[1].winner, T.host.s.winner);
      // Nichts, was über das Netz ging, enthält Fremdes: Jede Sicht zeigt nur das Lager des Empfängers.
      for (const m of T.net.log) {
        const d = JSON.parse(m.text);
        if (d.k === 'v') { const me = Number(m.to[1]); assert.ok(m.priv); assert.equal(d.v.me, me); assert.ok(!m.text.includes('"rng"') && !m.text.includes('"deck"')); if (d.v.phase !== 'over') d.v.res.forEach((x, i) => assert.equal(x === null, i !== me)); }
        if (!m.priv) assert.deepEqual(Object.keys(d).sort(), ['g', 'k', 'q', 'u']);
      }
    } finally { T.stop(); }
  });
}

test('Der Spielleiter nimmt Züge nur vom geprüften Absender und nur, wenn er dran ist', async () => {
  const T = table({ humans: 3, bots: 0 });
  try {
    await until(() => T.views[1] && T.views[2]);
    const s0 = T.host.s; const seat = s0.turn; const other = [1, 2].find((i) => i !== seat);
    const good = { ...botAction(T.host.view(seat), 'mittel', makeRand(1)) };
    const msg = (o) => ({ u: 'planet', g: 'g1', k: 'a', id: 'x' + Math.random(), q: s0.seq, ...o });
    const hit = (from, data, priv = true) => T.host.receive({ from, data, priv });
    hit('h' + (seat || 1), msg({ a: good }), false); // ungeprüft
    hit('fremd', msg({ a: good }));
    hit('h' + other, msg({ a: good }));
    hit('h' + other, msg({ a: { ...good, seat } }));
    hit('h' + other, { u: 'planet', g: 'anderes', k: 'a', id: 'y', q: s0.seq, a: good });
    for (const junk of [null, 5, 'a', [], { u: 'planet' }, msg({ a: null }), msg({ a: { t: '__proto__' } }), msg({ id: 'x'.repeat(5000), a: good })]) hit('h' + other, junk);
    assert.equal(T.host.s, s0);
  } finally { T.stop(); }
});

test('Nachrichten werden auf bekannte Felder gekürzt; Würfel und Platz kann niemand mitschicken', () => {
  assert.deepEqual(cleanAction({ t: 'roll', dice: [6, 6], seat: 2, rng: 1 }), { t: 'roll' });
  assert.deepEqual(cleanAction({ t: 'bank', give: 1, want: 7, times: -1 }), { t: 'bank', give: 1 });
  assert.deepEqual(cleanAction({ t: 'offer', give: [1, 0, 0, 0, 0], want: [1, 2, 3] }), { t: 'offer', give: [1, 0, 0, 0, 0] });
  assert.deepEqual(cleanAction({ t: 'card', card: 'constructor' }), { t: 'card' });
  for (const x of [null, 1, 'x', {}, { t: 'constructor' }, { t: ['roll'] }]) assert.equal(cleanAction(x), null);
});

test('Doppelt angekommene Züge zählen einmal, veraltete gar nicht', async () => {
  const T = table({ humans: 2, bots: 0 });
  try {
    await until(() => T.views[1]);
    const s = T.host.s;
    if (s.turn === 0) T.host.act(botAction(T.host.view(0), 'mittel', makeRand(2)));
    await until(() => T.host.s.turn === 1 && T.views[1].turn === 1);
    const q = T.host.s.seq; const a = botAction(T.host.view(1), 'mittel', makeRand(2));
    const m = { from: 'h1', priv: true, data: { u: 'planet', g: 'g1', k: 'a', id: 'eins', q, a } };
    T.host.receive(m); const after = T.host.s; assert.equal(after.seq, q + 1);
    T.host.receive(m); assert.equal(T.host.s, after);
    T.host.receive({ ...m, data: { ...m.data, id: 'zwei', q: 0, a: { t: 'end' } } }); assert.equal(T.host.s, after);
  } finally { T.stop(); }
});

test('Wer weg ist, wird vom Computer vertreten und kann zurückkommen', async () => {
  const T = table({ humans: 3, bots: 0, cfg: { target: 6 } });
  try {
    await until(() => T.views[1] && T.views[2]);
    T.net.off.add('h1'); T.net.off.add('h2'); T.net.update();
    await until(() => T.host.view(0).players[1].away === 'offline', 4000);
    const t0 = Date.now(); let done = -1;
    while (T.host.s.phase === 'setup' || T.host.s.round < 3) { assert.ok(Date.now() - t0 < 15000, 'hängt'); const s = T.host.s; if (s.seq !== done && !s.offer && waiting(s).includes(0)) { done = s.seq; T.host.act(botAction(T.host.view(0), 'leicht', makeRand(s.seq))); } else if (s.offer && s.turn !== 0 && s.offer.answers[0] === undefined) T.host.act({ t: 'answer', id: s.offer.id }); await pause(2); }
    T.net.off.clear(); T.net.update();
    assert.equal(T.host.view(0).players[1].away, undefined);
  } finally { T.stop(); }
});

test('Zugzeit: Wer nichts tut, dessen Zug läuft ohne Bauen weiter', async () => {
  const T = table({ humans: 2, bots: 0, cfg: { timer: 60 } });
  try {
    await until(() => T.views[1]);
    assert.ok(T.views[1].left > 50000);
    while (T.host.s.phase === 'setup') T.host.timeUp(T.host.s.turn);
    const s = T.host.s; T.host.timeUp(s.turn); assert.equal(T.host.s.phase, 'main');
    T.host.s.res[s.turn] = [9, 9, 9, 9, 9]; T.host.timeUp(s.turn);
    assert.equal(T.host.s.turn, 1 - s.turn); assert.equal(T.host.s.road.filter((x) => x >= 0).length, 4);
  } finally { T.stop(); }
});

test('Neu laden setzt fort, eine neue Partie zählt den Stand weiter', async () => {
  let box = null; const T = table({ humans: 2, bots: 0, save: (x) => { box = JSON.stringify(x); }, load: () => JSON.parse(box) });
  try {
    await until(() => T.views[1]);
    T.host.timeUp(T.host.s.turn); const before = T.host.s; T.host.stop();
    const again = new Host(T.ctx(0), { onView() {} });
    try {
      assert.deepEqual(again.s, JSON.parse(JSON.stringify(before)));
      again.again(); assert.deepEqual(again.s, JSON.parse(JSON.stringify(before)), 'mitten in der Partie nicht');
      again.s.phase = 'over'; const { seq } = again.s; again.again(); assert.equal(again.s.phase, 'setup'); assert.ok(again.s.seq > seq);
    } finally { again.stop(); }
  } finally { T.stop(); }
});

test('Angebote: Computer antworten, ein anbietender Computer wartet nicht ewig auf Menschen', async () => {
  const T = table({ humans: 1, bots: 2, delay: 0.02 });
  try {
    const h = T.host;
    const t0 = Date.now(); while (h.s.phase === 'setup') { assert.ok(Date.now() - t0 < 5000); if (h.s.turn === 0) h.act(botAction(h.view(0), 'mittel', makeRand(1))); await pause(2); }
    h.clear(); h.run++;
    h.s = { ...h.s, turn: 0, phase: 'main', dice: [1, 2], res: h.s.res.map(() => [5, 5, 5, 5, 5]) }; h.barrier = 0;
    h.act({ t: 'offer', give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }); assert.ok(h.s.offer);
    await until(() => Object.keys(h.s.offer.answers).length === 2);
    h.act({ t: 'road', edge: roadSpots(h.s, 0)[0] }); assert.equal(h.s.offer, null);
    h.clear(); h.run++;
    h.s = { ...h.s, turn: 1, offer: null }; assert.equal(h.apply({ t: 'offer', seat: 1, give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }), null); const { id } = h.s.offer;
    await until(() => !h.s.offer || h.s.offer.id !== id, OFFER_MS * 0.02 + 2000);
  } finally { T.stop(); }
});
