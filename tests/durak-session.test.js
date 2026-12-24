import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, cleanAction } from '../src/durak/session.js';
import { viewFor, looksRight } from '../src/durak/view.js';
import { waiting, stageOf, applyAction } from '../src/durak/engine.js';
import { makeRand } from '../src/durak/bots.js';
import { c, cs, game, setup } from './durak-helpers.js';

// Nachgebauter Raum: verlustbehaftet, mit geprüftem Absender nur bei sendTo.
class Net {
  constructor({ loss = 0, seed = 1 } = {}) { this.rooms = new Map(); this.log = []; this.loss = loss; this.r = makeRand(seed); this.off = new Set(); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const net = this;
    const room = {
      subs,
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
  const net = new Net({ loss });
  const roster = [...Array.from({ length: humans }, (_, i) => ({ id: 'h' + i, name: 'H' + i })), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: 'mittel' }))];
  const ctx = (i) => ({ room: net.room('h' + i), me: 'h' + i, host: 'h0', isHost: i === 0, roster, gameId: 'g1', cfg, save, load });
  const views = []; const errs = [];
  const host = new Host(ctx(0), { onView: (v) => { views[0] = v; }, onStatus: (x) => x.err && errs.push([0, x.err]) }, { delay, ...(quick ? { pulse: 60, refill: 2 } : {}) });
  const clients = [];
  for (let i = 1; i < humans; i++) clients[i] = new Client(ctx(i), { onView: (v) => { views[i] = v; }, onStatus: (x) => x.err && errs.push([i, x.err]) }, { resend: loss ? 40 : 1300, ...(quick ? { ask: 30 } : {}) });
  return { net, host, clients, views, errs, stop() { host.stop(); clients.forEach((x) => x.stop()); } };
}
// Zug eines Menschen allein aus seiner Sicht.
function human(v, r) {
  const L = v.legal;
  if (!L || !L.act) return null;
  const pick = (a) => a[Math.floor(r() * a.length)];
  if (L.swap) return { t: 'swap' };
  if (L.shift.length && r() < 0.5) return { t: 'shift', cards: [pick(L.shift)] };
  for (const on of Object.keys(L.beat)) return L.beat[on].length ? { t: 'beat', on: Number(on), card: pick(L.beat[on]) } : { t: 'take' };
  if (L.lay.length && (v.stage === 'lead' || r() < 0.5)) return { t: 'lay', cards: [pick(L.lay)] };
  return L.done ? { t: 'done' } : null;
}

for (const [name, cfg, loss] of [['klassisch', {}, 0], ['mit allem', { shift: true, swap: true, deck: 52 }, 0], ['mit Verlusten', { shift: true }, 0.12], ['nur der Angreifer', { others: false, deck: 24 }, 0]]) {
  test(`Drei Handys und ein Computer spielen über das Netz zu Ende: ${name}`, async () => {
    const T = table({ cfg, loss, quick: true });
    const r = makeRand(4);
    const last = [];
    try {
      const t0 = Date.now();
      while (T.host.s.phase !== 'end') {
        assert.ok(Date.now() - t0 < 25000, 'hängt in ' + stageOf(T.host.s));
        for (let i = 0; i < 3; i++) {
          const v = T.views[i];
          if (!v || (i && T.clients[i].busy)) continue;
          const mark = v.seq + ':' + v.done;
          if (last[i] === mark) continue;
          const a = human(v, r);
          if (a) { last[i] = mark; (i ? T.clients[i] : T.host).act(a); }
        }
        await wait(2);
      }
      await until(() => T.views[1].stage === 'end' && T.views[2].stage === 'end', 12000);
      assert.deepEqual(T.views[1].result, T.host.s.result);
      // Nichts, was über das Netz ging, enthält eine fremde Hand: Jede Sicht hat nur die Karten des Empfängers.
      for (const m of T.net.log) {
        const d = JSON.parse(m.text);
        if (d.k === 'v') { assert.ok(m.priv); assert.equal(d.v.me, Number(m.to[1])); assert.ok(!/"(hands|deck|known|picked)":\[/.test(m.text)); }
        if (!m.priv) assert.deepEqual(Object.keys(d).sort(), ['g', 'k', 'q', 'u']);
      }
    } finally { T.stop(); }
  });
}

test('Die Sicht verrät weder fremde Karten noch, wer mit dem Nachlegen fertig ist', () => {
  let s = setup(['d7 c7 cK', 'dB s8 h9 hK', 's7 sB sD'], { deck: 'c6 c8 h6' });
  s = applyAction(applyAction(s, { t: 'lay', seat: 0, cards: cs('d7') }), { t: 'beat', seat: 1, card: c('dB'), on: c('d7') });
  const before = JSON.stringify(viewFor(s, 1));
  const t = applyAction(s, { t: 'done', seat: 2 });
  assert.equal(JSON.stringify(viewFor(t, 1)), before);
  assert.equal(viewFor(t, 2).done, true);
  assert.deepEqual(viewFor(t, 1).waiting, []);
  for (let seat = -1; seat < 3; seat++) {
    const v = viewFor(s, seat < 0 ? null : seat);
    assert.ok(looksRight(JSON.parse(JSON.stringify(v))));
    const seen = new Set(); JSON.stringify(v, (k, x) => { if (['hand', 'ids', 'lay', 'cards'].includes(k) && Array.isArray(x)) x.forEach((id) => seen.add(id)); return x; });
    s.hands.forEach((h, i) => { if (i !== seat) h.forEach((id) => assert.ok(!seen.has(id))); });
    s.deck.slice(1).forEach((id) => assert.ok(!seen.has(id)));
  }
});

test('Gezogene Karten sieht nur, wer sie zieht', () => {
  let s = setup(['d7 cK', 'dB s8'], { deck: 'c6 c7 c8 c9 c10 cB cD dA h6' });
  s = applyAction(applyAction(applyAction(s, { t: 'lay', seat: 0, cards: cs('d7') }), { t: 'beat', seat: 1, card: c('dB'), on: c('d7') }), { t: 'done', seat: 0 });
  const ev = (seat) => viewFor(s, seat).ev.filter((e) => e.e === 'draw');
  assert.deepEqual(ev(0).map((e) => !!e.ids), [true, false]);
  assert.deepEqual(ev(1).map((e) => !!e.ids), [false, true]);
  assert.deepEqual(ev(null).map((e) => !!e.ids), [false, false]);
});

test('Der Spielleiter nimmt Züge nur vom geprüften Absender und nur, wenn sie erlaubt sind', async () => {
  const T = table({ humans: 3, bots: 0, delay: 1000 });
  try {
    await until(() => T.views[1] && T.views[2]);
    T.host.s = setup(['d7 cK', 's8 sA', 's7 sB'], { deck: 'c6 c8 h6', att: 1 });
    T.host.s.players = T.views[0].players.map((p, i) => ({ id: 'h' + i, name: p.name, bot: false }));
    const s0 = T.host.s;
    const msg = (o) => ({ u: 'durak', g: 'g1', k: 'a', id: 'x' + Math.random(), b: s0.bout, q: s0.tab, ...o });
    const hit = (from, data, priv = true) => T.host.receive({ from, data, priv });
    const good = { t: 'lay', cards: cs('s8') };
    hit('h1', msg({ a: good }), false); // ungeprüft
    hit('fremd', msg({ a: good }));
    hit('h2', msg({ a: good })); // fremde Karte
    hit('h2', msg({ a: { ...good, seat: 1 } }));
    hit('h2', msg({ a: { t: 'lay', cards: cs('s7') } })); // nicht dran
    hit('h1', msg({ a: { t: 'next', seed: [1] } }));
    hit('h1', msg({ b: s0.bout - 1, a: good })); // veraltet
    hit('h1', { ...msg({ a: good }), g: 'anderes' });
    for (const junk of [null, 5, 'a', [], { u: 'durak' }, msg({ a: null }), msg({ a: { t: '__proto__' } }), msg({ id: 'x'.repeat(5000), a: good })]) hit('h1', junk);
    assert.equal(T.host.s, s0);
    hit('h1', msg({ a: good }));
    assert.equal(T.host.s.table.length, 1);
  } finally { T.stop(); }
});

test('Doppelt zugestellte Züge zählen einmal, und „fertig“ gilt nur für den Tisch, den man gesehen hat', async () => {
  const T = table({ humans: 3, bots: 0, delay: 1000 });
  try {
    await until(() => T.views[1] && T.views[2]);
    const put = (s) => { s.players = T.host.s.players; T.host.s = s; };
    let s = setup(['d7 c7 cK', 'dB s8 h9 hK', 's7 sB sD'], { deck: 'c6 c8 h6' });
    s = applyAction(applyAction(s, { t: 'lay', seat: 0, cards: cs('d7') }), { t: 'beat', seat: 1, card: c('dB'), on: c('d7') });
    put(s);
    const hit = (from, o) => T.host.receive({ from, priv: true, data: { u: 'durak', g: 'g1', k: 'a', b: s.bout, q: s.tab, ...o } });
    hit('h2', { id: 'alt', q: s.tab - 1, a: { t: 'done' } });
    assert.ok(!T.host.s.done[2]);
    hit('h2', { id: 'eins', a: { t: 'lay', cards: cs('sB') } });
    hit('h2', { id: 'eins', a: { t: 'lay', cards: cs('sB') } });
    assert.equal(T.host.s.table.length, 2);
    assert.equal(T.host.errs.get('h2'), null);
  } finally { T.stop(); }
});

test('Wer nichts nachlegen kann, muss nichts tippen; wer kann, wird gefragt', async () => {
  const T = table({ humans: 3, bots: 0, delay: 0.004 });
  try {
    await until(() => T.views[1] && T.views[2]);
    const s = setup(['d7 c7 cK', 'dB s8 h9 hK', 's9 sQ'.replace('sQ', 'sD')], { deck: 'c6 c8 h6' });
    s.players = T.host.s.players;
    T.host.s = applyAction(applyAction(s, { t: 'lay', seat: 0, cards: cs('d7') }), { t: 'beat', seat: 1, card: c('dB'), on: c('d7') });
    T.host.plan();
    await until(() => T.host.s.done[2]);
    await wait(30);
    assert.deepEqual(waiting(T.host.s), [0]);
    const bout = T.host.s.bout;
    T.host.act({ t: 'done' });
    assert.equal(T.host.s.bout, bout + 1);
  } finally { T.stop(); }
});

test('Ist jemand weg, spielt ein Computer weiter; kommt er zurück, spielt er wieder selbst', async () => {
  const T = table({ humans: 2, bots: 1, delay: 0.004 });
  try {
    await until(() => T.views[1]);
    T.net.off.add('h1'); T.net.update();
    await until(() => T.host.standIn(1) === 'offline', 4000);
    assert.equal(T.host.view(0).players[1].away, 'offline');
    T.net.off.delete('h1'); T.net.update();
    assert.equal(T.host.standIn(1), null);
    T.host.setProxy(1, true); assert.equal(T.host.standIn(1), 'computer');
    T.clients[1].back(); await until(() => T.host.standIn(1) === null);
  } finally { T.stop(); }
});

test('Zugzeit: Läuft sie ab, geht es ohne den Menschen weiter', async () => {
  const T = table({ humans: 2, bots: 0, cfg: { timer: 15 }, delay: 1000 });
  try {
    assert.ok(T.host.deadline > Date.now() + 14000);
    const s0 = T.host.s;
    T.host.expire(waiting(s0));
    assert.ok(T.host.s.seq > s0.seq);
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

test('cleanAction lässt nur bekannte Felder durch, looksRight nur saubere Sichten', () => {
  assert.equal(cleanAction({ t: 'next', seed: [1] }), null);
  assert.equal(cleanAction('take'), null);
  assert.deepEqual(cleanAction({ t: 'beat', card: 3, on: 99, seat: 2, cards: [1, 'x'], x: 1 }), { t: 'beat', card: 3 });
  const v = JSON.parse(JSON.stringify(viewFor(game(3), 0)));
  assert.ok(looksRight(v));
  for (const bad of [null, {}, { ...v, n: 9 }, { ...v, trump: '<b>' }, { ...v, hand: ['<img>'] }, { ...v, table: [{ a: 1, by: 7, d: null }] }, { ...v, players: [] }, { ...v, up: 99 }, { ...v, ev: [{ i: 1, e: 'x', seat: 'a' }] }]) assert.ok(!looksRight(bad));
});

test('Zuschauer bekommen keine Handkarten', async () => {
  const T = table({ humans: 2, bots: 1, delay: 1000 });
  try {
    const before = T.net.log.length;
    T.host.receive({ from: 'gast', data: { u: 'durak', g: 'g1', k: 'h' }, priv: true });
    const m = T.net.log.slice(before).map((x) => JSON.parse(x.text));
    assert.equal(m.length, 1);
    assert.equal(m[0].v.me, null); assert.deepEqual(m[0].v.hand, []); assert.equal(m[0].v.legal, null);
  } finally { T.stop(); }
});
