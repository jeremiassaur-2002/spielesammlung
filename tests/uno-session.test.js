import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, cleanAction } from '../src/uno/session.js';
import { waiting, legalFor } from '../src/uno/engine.js';
import { botAction, makeRand } from '../src/uno/bots.js';

// Nachgebauter Raum: verlustbehaftet, mit geprüftem Absender nur bei sendTo.
class Net {
  constructor({ loss = 0, seed = 1 } = {}) { this.rooms = new Map(); this.log = []; this.loss = loss; this.r = makeRand(seed); this.off = new Set(); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const net = this;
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
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(fn, ms = 8000) { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await wait(5); } }

function table({ humans = 3, bots = 1, cfg = {}, loss = 0, delay = 0.004, quick = false, save, load } = {}) {
  // quick: Hier wird viel schneller gespielt als am Tisch, also laufen auch Pulsschlag und Nachrichten-Grenze schneller.
  const net = new Net({ loss });
  const roster = [...Array.from({ length: humans }, (_, i) => ({ id: 'h' + i, name: 'H' + i })), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: 'mittel' }))];
  const ctx = (i) => ({ room: net.room('h' + i), me: 'h' + i, host: 'h0', isHost: i === 0, roster, gameId: 'g1', cfg, save, load });
  const views = []; const errs = [];
  const host = new Host(ctx(0), 'h0', { onView: (v) => { views[0] = v; }, onStatus: (x) => x.err && errs.push([0, x.err]) }, { delay, ...(quick ? { pulse: 60, refill: 2 } : {}) });
  const clients = [];
  for (let i = 1; i < humans; i++) clients[i] = new Client(ctx(i), 'h0', { onView: (v) => { views[i] = v; }, onStatus: (x) => x.err && errs.push([i, x.err]) }, { resend: loss ? 40 : 1300, ...(quick ? { ask: 30 } : {}) });
  return { net, host, clients, views, errs, roster, ctx, stop() { host.stop(); clients.forEach((c) => c.stop()); } };
}
// Zug eines Menschen allein aus seiner Sicht.
function human(v, r) {
  const L = v.legal;
  if (!L || !L.act) return null;
  const pick = (a) => a[Math.floor(r() * a.length)];
  const cols = v.side ? ['p', 't', 'o', 'v'] : ['r', 'y', 'g', 'b'];
  const other = pick(v.players.map((p, i) => i).filter((i) => i !== v.me && !v.players[i].out && v.players[i].count));
  if (L.give) return { t: 'give', cards: v.hand.slice(0, L.give.n).map((c) => c.id) };
  if (L.press) return { t: 'press' };
  if (L.color) return { t: 'color', color: pick(cols) };
  if (L.believe) return { t: r() < 0.5 ? 'believe' : 'doubt' };
  if (L.place) return { t: 'place', card: pick(v.hand).id };
  if (L.judge) return L.judge.length && r() < 0.5 ? { t: 'accuse', target: pick(L.judge) } : { t: 'done' };
  if (L.plays.length) return { t: 'play', card: pick(L.plays), color: pick(cols), target: other };
  if (L.take) return { t: 'take' };
  if (L.pass) return { t: 'pass' };
  return { t: 'draw' };
}

for (const [variant, loss] of [['klassik', 0], ['liar', 0], ['klassik', 0.12], ['nomercy', 0], ['extreme', 0], ['flip', 0], ['wild', 0], ['teams', 0]]) {
  test(`Drei Handys und ein Computer spielen ${variant} über das Netz zu Ende${loss ? ' (mit Verlusten)' : ''}`, async () => {
    const T = table({ cfg: { variant }, loss, quick: true });
    const r = makeRand(4);
    const last = [];
    try {
      const t0 = Date.now();
      while (T.host.s.phase !== 'end') {
        assert.ok(Date.now() - t0 < 25000, 'hängt in ' + T.host.s.phase);
        for (let i = 0; i < 3; i++) {
          const v = T.views[i];
          if (!v || (i && T.clients[i].busy) || last[i] === v.seq) continue;
          const a = human(v, r);
          if (a) { last[i] = v.seq; (i ? T.clients[i] : T.host).act(a); }
        }
        await wait(2);
      }
      await until(() => T.views[1].phase === 'end' && T.views[2].phase === 'end', 12000);
      assert.deepEqual(T.views[1].winners, T.host.s.winners);
      // Nichts, was über das Netz ging, enthält eine fremde Hand: Jede Sicht hat nur die Karten des Empfängers.
      for (const m of T.net.log) {
        const d = JSON.parse(m.text);
        if (d.k === 'v') { assert.ok(m.priv); assert.equal(d.v.me, Number(m.to[1])); assert.ok(!m.text.includes('"hands"') && !m.text.includes('"faces"') && !m.text.includes('"rng"')); }
        if (!m.priv) assert.deepEqual(Object.keys(d).sort(), ['g', 'k', 'q', 'u']);
      }
    } finally { T.stop(); }
  });
}

test('Der Spielleiter nimmt Züge nur vom geprüften Absender und nur, wenn er dran ist', async () => {
  const T = table({ humans: 3, bots: 0, cfg: { variant: 'klassik' } });
  try {
    await until(() => T.views[1] && T.views[2]);
    const s0 = T.host.s;
    const seat = s0.turn; const other = [1, 2].find((i) => i !== seat);
    const msg = (o) => ({ u: 'uno', g: 'g1', k: 'a', id: 'x' + Math.random(), q: s0.seq, ...o });
    const hit = (from, data, priv = true) => T.host.receive({ from, data, priv });
    hit('h' + (seat || 1), msg({ a: { t: 'draw' } }), false); // ungeprüft
    hit('fremd', msg({ a: { t: 'draw' } }));
    hit('h' + other, msg({ a: { t: 'draw' } }));
    hit('h' + other, msg({ a: { t: 'draw', seat } }));
    hit('h' + other, msg({ a: { t: 'next' } }));
    hit('h' + other, msg({ a: { t: 'play', card: s0.hands[seat][0] } }));
    hit('h' + other, { u: 'uno', g: 'anderes', k: 'a', id: 'y', q: s0.seq, a: { t: 'draw' } });
    for (const junk of [null, 5, 'a', [], { u: 'uno' }, msg({ a: null }), msg({ a: { t: '__proto__' } }), msg({ id: 'x'.repeat(5000), a: { t: 'draw' } })]) hit('h' + other, junk);
    assert.equal(T.host.s, s0);
  } finally { T.stop(); }
});

test('Doppelt zugestellte Züge zählen einmal, veraltete gar nicht', async () => {
  let checked = 0;
  for (let k = 0; k < 40 && checked < 5; k++) {
    const T = table({ humans: 2, bots: 0, cfg: { variant: 'klassik', until: false } });
    try {
      while (T.host.s.turn === 0 && T.host.s.phase !== 'end') T.host.act(botAction(T.host.s, 0, 'mittel'));
      const s0 = T.host.s;
      if (s0.turn !== 1 || s0.phase !== 'turn' || s0.pending) continue; // Hier geht es um einen gewöhnlichen Zug.
      checked++;
      const n = s0.hands[1].length;
      const m = { u: 'uno', g: 'g1', k: 'a', id: 'eins', q: s0.seq, a: { t: 'draw' } };
      T.host.receive({ from: 'h1', data: m, priv: true });
      const after = T.host.s;
      assert.equal(after.hands[1].length, n + 1);
      T.host.receive({ from: 'h1', data: m, priv: true });
      assert.equal(T.host.s, after);
      T.host.receive({ from: 'h1', data: { ...m, id: 'zwei' }, priv: true });
      assert.equal(T.host.s, after);
    } finally { T.stop(); }
  }
  assert.ok(checked >= 3);
});

test('Wer offline ist, wird vertreten und bekommt seinen Platz zurück; im Hintergrund wartet der Tisch länger', async () => {
  const T = table({ humans: 2, bots: 0, cfg: { variant: 'klassik' } });
  try {
    await until(() => T.views[1]);
    let clock = Date.now(); T.host.now = () => clock;
    const hidden = new Set(); T.host.room.isAway = (id) => hidden.has(id);
    hidden.add('h1'); T.net.update();
    clock += 9000; T.host.plan(); T.host.share();
    assert.equal(T.views[0].players[1].away, undefined);
    T.net.off.add('h1'); T.net.update();
    clock += 2000; T.host.plan(); T.host.share();
    assert.equal(T.views[0].players[1].away, 'offline');
    while (T.host.s.turn === 0 && T.host.s.phase !== 'end') T.host.act(botAction(T.host.s, 0, 'mittel'));
    const seq = T.host.s.seq;
    await until(() => T.host.s.seq > seq);
    T.net.off.delete('h1'); hidden.clear(); T.net.update();
    assert.equal(T.views[0].players[1].away, undefined);
  } finally { T.stop(); }
});

test('Zugzeit: Läuft sie ab, zieht der Computer für den Menschen', async () => {
  const T = table({ humans: 2, bots: 0, cfg: { variant: 'klassik', timer: 20 } });
  try {
    let clock = Date.now(); T.host.now = () => clock;
    T.host.dkey = null; T.host.plan(); T.host.poke();
    assert.ok(T.views[0].left > 19000 && T.views[0].left <= 20000);
    const seq = T.host.s.seq;
    clock += 19980; T.host.plan();
    await until(() => T.host.s.seq > seq);
  } finally { T.stop(); }
});

test('Neuladen beim Spielleiter: Es geht mit demselben Stand weiter, ein fremder Stand wird verworfen', () => {
  let box = null;
  const io = { save: (x) => { box = JSON.stringify(x); }, load: () => JSON.parse(box) };
  const A = table({ humans: 1, bots: 3, ...io, delay: 1000 }); A.stop();
  const s = JSON.stringify(A.host.s);
  const B = table({ humans: 1, bots: 3, ...io, delay: 1000 }); B.stop();
  assert.equal(JSON.stringify(B.host.s), s);
  box = JSON.stringify({ g: 'g1', s: { v: 1, players: [{ id: 'h0' }] } });
  const C = table({ humans: 1, bots: 3, ...io, delay: 1000 }); C.stop();
  assert.equal(C.host.s.players.length, 4);
});

test('cleanAction lässt nur bekannte Felder durch', () => {
  assert.equal(cleanAction({ t: 'next' }), null);
  assert.equal(cleanAction('draw'), null);
  assert.deepEqual(cleanAction({ t: 'play', card: 3, color: 'r', seat: 2, x: 1, target: 1.5, claim: 'x'.repeat(50) }), { t: 'play', card: 3, color: 'r' });
});

test('Zuschauer bekommen keine Handkarten', async () => {
  const T = table({ humans: 2, bots: 1, delay: 1000 });
  try {
    const before = T.net.log.length;
    T.host.receive({ from: 'gast', data: { u: 'uno', g: 'g1', k: 'h' }, priv: true });
    const m = T.net.log.slice(before).map((x) => JSON.parse(x.text));
    assert.equal(m.length, 1);
    assert.equal(m[0].v.me, null);
    assert.deepEqual(m[0].v.hand, []);
    assert.equal(m[0].v.legal, null);
  } finally { T.stop(); }
});
