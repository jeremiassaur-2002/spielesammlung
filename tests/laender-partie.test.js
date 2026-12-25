// Ländereroberung in der gemeinsamen Partie: Spielleiter und Mitspieler über ein nachgebautes Netz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rulesFor } from '../src/laender/rules.js';
import { normalize } from '../src/laender/config.js';
import { view } from '../src/laender/engine.js';
import { botAction } from '../src/laender/bots.js';
import { looksRight } from '../src/laender/pruefen.js';
import { NEXT, N } from '../src/laender/plan.js';

const next = makeRng(11); const rnd = () => next() / 4294967296;
// Raum mit Verlusten; der Absender steht fest wie bei den unterschriebenen Nachrichten des echten Raums.
class Net {
  constructor(loss) { this.rooms = new Map(); this.log = []; this.loss = loss; this.gone = new Set(); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const room = { subs, on: (e, f) => { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: (k) => !this.gone.has(k), sendGame: (o) => { for (const k of this.rooms.keys()) if (k !== id) this.pass(id, k, o, false); }, sendTo: (to, o) => this.pass(id, to, o, true) };
    this.rooms.set(id, room); return room;
  }
  pass(from, to, data, priv) {
    const text = JSON.stringify(data); this.log.push({ from, to, text });
    if (this.gone.has(from) || this.gone.has(to) || rnd() < this.loss) return;
    setTimeout(() => { const r = this.rooms.get(to); if (r) for (const f of [...r.subs.game]) f({ from, data: JSON.parse(text), priv }); }, 1);
  }
  update() { for (const r of this.rooms.values()) for (const f of [...r.subs.update]) f(); }
}
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
async function until(fn, ms = 6000) { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await wait(4); } }

function table({ humans = 3, bots = 1, cfg = {}, loss = 0, delay = 0.002, watch = false, save, load } = {}) {
  const net = new Net(loss);
  const roster = [...Array.from({ length: humans }, (_, i) => ({ id: 'h' + i, name: 'H' + i })), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: 'mittel' }))];
  const ctx = (i) => ({ room: net.room('h' + i), me: 'h' + i, host: 'h0', isHost: i === 0, roster, gameId: 'g1', cfg: normalize(cfg), save, load });
  const views = []; const errs = []; const all = [];
  const hear = (i) => ({ onView: (v, m) => { views[i] = { v, m }; }, onStatus: (o) => { if (o.err) errs.push([i, o.err]); } });
  let host = null; const rules = rulesFor({ host: 'h0', napping: (i) => !!host && !host.auto(i) });
  host = new Host(ctx(0), rules, hear(0), { delay, pulse: 60, refill: 2, rnd: makeDice(makeRng(4)) }); all[0] = host;
  for (let i = 1; i < humans + (watch ? 1 : 0); i++) all[i] = new Client(ctx(i), rulesFor({ host: 'h0' }), hear(i), { resend: loss ? 40 : 1300, ask: 30 });
  return { net, host, all, views, errs, ctx, hear, stop() { all.forEach((c) => c.stop()); } };
}
const dice = makeDice(makeRng(77));
const due = (v) => (v.phase === 'ende' ? [] : v.phase === 'start' ? v.ready.flatMap((r, i) => (r ? [] : [i])) : v.phase === 'abwehr' ? [v.own[v.fight.to]] : [v.turn]);

for (const loss of [0, 0.15]) {
  test(`Drei Handys, ein Computer und ein Zuschauer spielen eine Partie zu Ende${loss ? ', auch wenn Nachrichten verloren gehen' : ''}`, async () => {
    const T = table({ loss, watch: true, cfg: loss ? { runden: 8 } : { abwehr: 'selbst' } });
    try {
      const t0 = Date.now();
      while (T.host.s.phase !== 'ende') {
        assert.ok(Date.now() - t0 < 60000, 'hängt in ' + T.host.s.phase + ' Runde ' + T.host.s.round);
        T.views.slice(0, 3).forEach((x, i) => { if (x && due(x.v).includes(i) && !T.all[i].busy) T.all[i].act(botAction(x.v, 'mittel', dice)); });
        await wait(2);
      }
      await until(() => T.views.length === 4 && T.views.every((x) => x.v.phase === 'ende'));
      for (const x of T.views) { assert.ok(looksRight(x.v)); assert.deepEqual(x.v.winners, T.host.s.winners); assert.deepEqual(x.v.own, T.host.s.own); }
      assert.equal(T.views[3].m.me, null);
      // Kein Handy hat je etwas Fremdes bekommen: weder Auftrag noch Karten, Aufstellung oder Stapel.
      let seen = 0;
      for (const { from, to, text } of T.net.log) {
        if (from !== 'h0') continue; const o = JSON.parse(text); if (o.k !== 'v') { assert.deepEqual(Object.keys(o).sort(), ['g', 'k', 'q', 'u']); continue; }
        seen++; const me = to === 'h3' ? null : Number(to[1]); assert.equal(o.v.me, me); assert.ok(!('deck' in o.v) && !('heap' in o.v));
        for (let i = 0; i < 4; i++) if (i !== me) { assert.equal(o.v.hand[i], null); assert.equal(o.v.put[i], null); if (o.v.phase !== 'ende' && !(o.v.claim && o.v.claim.seat === i)) assert.equal(o.v.task[i], null); }
        for (const e of o.v.ev) if (e.e === 'zieht' && e.seat !== me) assert.equal(e.card, null);
      }
      assert.ok(seen > 50);
    } finally { T.stop(); }
  });
}

test('Gewürfelt wird nur beim Spielleiter: Mitgeschickte Augen, fremde Züge und fremde Absender zählen nicht', async () => {
  const T = table({ bots: 0, delay: 1000, cfg: { start: 'zufall' } });
  try {
    await until(() => T.views[1] && T.views[2]);
    const s = T.host.s; s.turn = 1; s.phase = 'angriff'; s.pool = 0; const from = s.own.findIndex((o, a) => o === 1 && NEXT[a].some((b) => s.own[b] !== 1)); const to = NEXT[from].find((b) => s.own[b] !== 1); s.fl[from] = 5; s.fl[to] = 4;
    const s0 = T.host.s; const q = T.host.seq; const a = { t: 'angriff', from, to };
    const msg = (o) => ({ u: 'p', g: 'g1', k: 'a', id: 'x' + rnd(), q, a, ...o }); const hit = (who, data, priv = true) => T.host.receive({ from: who, data, priv });
    hit('h2', msg({})); hit('h2', msg({ a: { ...a, seat: 1 } })); hit('fremd', msg({})); hit('h1', msg({}), false); hit('h1', msg({ g: 'alt' })); hit('h1', msg({ q: -1 }));
    for (const x of [{ t: 'neu' }, { t: 'abwehr' }, { t: '__proto__' }, { t: 'setz', put: [[from, 9]] }, { t: 'zieh', n: 3 }, { t: 'karte', card: 'hilfe', a: from }, { ...a, from: to, to: from }, { t: 'umzug', from, to, n: 99 }]) hit('h1', msg({ a: x }));
    assert.equal(T.host.s, s0); await wait(80);
    T.host.rnd = { ...T.host.rnd, dice: (n) => [2, 1, 1].slice(0, n) };
    hit('h1', msg({ a: { ...a, a: [6, 6, 6], d: [1, 1], own: [], fl: [] } }));
    const w = T.host.s.ev.at(-1); assert.deepEqual([w.e, w.a, w.d], ['wurf', [2, 1, 1], [2, 1]]); assert.equal(T.host.s.fl[from], 3); assert.equal(T.host.s.fl[to], 4);
    hit('h1', msg({ q })); assert.equal(T.host.s.fl[from], 3, 'ein alter Zug gilt nicht noch einmal');
  } finally { T.stop(); }
});

test('Ein verbogener Stand vom Spielleiter wird nicht gezeichnet', async () => {
  const T = table({ humans: 2, bots: 0, delay: 1000 });
  try {
    await until(() => T.views[1]); const before = T.views[1]; const o = JSON.parse(JSON.stringify(T.host.pack(1)));
    o.m.q += 5; o.v.own = o.v.own.map(() => '<img src=x>'); T.all[1].receive({ from: 'h0', priv: true, data: { u: 'p', g: 'g1', k: 'v', ...o } }); assert.equal(T.views[1], before);
    const p = JSON.parse(JSON.stringify(T.host.pack(1))); p.m.q += 5; T.all[1].receive({ from: 'h0', priv: true, data: { u: 'p', g: 'g1', k: 'v', ...p } }); assert.notEqual(T.views[1], before);
  } finally { T.stop(); }
});

test('Aufstellung: Wer gleichzeitig fertig wird, verliert seinen Zug nicht', async () => {
  const T = table({ bots: 1, delay: 1000 });
  try {
    await until(() => T.views[1] && T.views[2]);
    for (const i of [0, 1, 2]) T.all[i].act(botAction(T.views[i].v, 'mittel', dice));
    await until(() => T.host.s.put.slice(0, 3).every(Boolean)); assert.deepEqual(T.errs, []); assert.equal(T.host.s.phase, 'start');
    await until(() => T.views[1].v.ready.slice(0, 3).every(Boolean)); assert.equal(T.views[1].v.put[2], null);
  } finally { T.stop(); }
});

test('Läuft die Zugzeit ab, macht der Computer nur das Nötigste und greift nicht an', async () => {
  const T = table({ humans: 2, bots: 0, cfg: { timer: 30, start: 'zufall' }, delay: 1 });
  try {
    const me = T.host.s.turn; const other = 1 - me; const owned = T.host.s.own.slice();
    assert.ok(T.host.pack(0).m.left > 25000);
    for (let k = 0; T.host.s.turn === me; k++) { assert.ok(k < 20); T.host.deadline = Date.now(); T.host.plan(); await wait(70); }
    assert.equal(T.host.s.turn, other); assert.deepEqual(T.host.s.own, owned); assert.equal(T.host.s.hand[me].length, 0); assert.ok(T.host.pack(0).m.left > 25000);
  } finally { T.stop(); }
});

test('Wer offline ist, wird vom Computer vertreten', async () => {
  const T = table({ humans: 2, bots: 0, delay: 0.001, cfg: { start: 'zufall' } });
  try {
    await until(() => T.views[1]); Object.assign(T.host.s, { turn: 1, phase: 'setz', pool: 3 });
    T.host.now = () => Date.now() + 60000 * T.net.gone.size; T.net.gone.add('h1'); T.net.update(); T.host.plan();
    await until(() => T.host.s.turn === 0 || T.host.s.phase === 'ende'); assert.equal(T.host.pack(0).m.away[1], 'offline');
  } finally { T.stop(); }
});

test('Noch eine Partie startet nur der Spielleiter und erst, wenn die alte vorbei ist', () => {
  const r = rulesFor({ host: 'h1' }); const d = makeDice(makeRng(2)); const s = r.create({ players: [{ id: 'h0', name: 'A' }, { id: 'h1', name: 'B' }], cfg: normalize({ start: 'zufall' }), rnd: d });
  assert.throws(() => r.act(s, 1, { t: 'neu' }, d));
  Object.assign(s, { phase: 'ende', winners: [0], why: 'allein', games: [1, 0] }); const { evs } = s; const last = s.ev.at(-1).i;
  assert.throws(() => r.act(s, 0, { t: 'neu' }, d)); assert.throws(() => r.act(s, 0, { t: 'fertig' }, d));
  r.act(s, 1, { t: 'neu' }, d); assert.equal(s.phase, 'setz'); assert.equal(s.winners, null); assert.deepEqual(s.games, [1, 0]); assert.equal(s.own.length, N);
  assert.ok(s.evs > evs && s.ev[0].i > last, 'der Verlauf zählt weiter'); assert.ok(looksRight(view(s, 0)));
});

test('Nach einem Neuladen macht der Spielleiter genau dort weiter', () => {
  let box = 'null'; const T = table({ humans: 1, bots: 1, delay: 1000, save: (d) => { box = JSON.stringify(d); }, load: () => JSON.parse(box) });
  T.host.act(botAction(T.views[0].v, 'mittel', dice)); const before = JSON.stringify(T.host.s); T.stop();
  const again = new Host(T.ctx(0), rulesFor({ host: 'h0' }), T.hear(0), { delay: 1000 }); assert.equal(JSON.stringify(again.s), before); again.stop();
});
