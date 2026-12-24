// Noch ein Wurf: die Regeln in der gemeinsamen Partie, mit Spielleiter und Mitspielern über ein nachgebautes Netz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rulesFor, looksRight, cleanAction } from '../src/wurf/rules.js';
import { LANES } from '../src/wurf/engine.js';
import { normalize } from '../src/wurf/config.js';

const next = makeRng(11);
const rnd = () => next() / 4294967296;
// Raum mit Verlusten; der Absender steht fest wie bei den unterschriebenen Nachrichten des echten Raums.
class Net {
  constructor(loss = 0) { this.rooms = new Map(); this.log = []; this.loss = loss; this.gone = new Set(); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const room = {
      subs, on: (e, f) => { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: (k) => !this.gone.has(k),
      sendGame: (o) => { for (const k of this.rooms.keys()) if (k !== id) this.pass(id, k, o, false); },
      sendTo: (to, o) => this.pass(id, to, o, true),
    };
    this.rooms.set(id, room);
    return room;
  }
  pass(from, to, data, priv) {
    const text = JSON.stringify(data);
    this.log.push({ from, to, text });
    if (this.gone.has(from) || this.gone.has(to) || rnd() < this.loss) return;
    setTimeout(() => { const r = this.rooms.get(to); if (r) for (const f of [...r.subs.game]) f({ from, data: JSON.parse(text), priv }); }, 1);
  }
  update() { for (const r of this.rooms.values()) for (const f of [...r.subs.update]) f(); }
}
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
async function until(fn, ms = 6000) { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await wait(4); } }

function table({ humans = 3, bots = 1, cfg = {}, loss = 0, delay = 0.004, first = 0, dice = null, save, load, lvl = 'mittel' } = {}) {
  const net = new Net(loss);
  const roster = [...Array.from({ length: humans }, (_, i) => ({ id: 'h' + i, name: 'H' + i })), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl }))];
  const ctx = (i) => ({ room: net.room('h' + i), me: 'h' + i, host: 'h0', isHost: i === 0, roster, gameId: 'g1', cfg: normalize(cfg), save, load });
  const views = []; const errs = []; const all = [];
  const hear = (i) => ({ onView: (v, m) => { views[i] = { v, m }; }, onStatus: (o) => { if (o.err) errs.push([i, o.err]); } });
  const real = makeDice(makeRng(4));
  const box = { dice };
  const fixed = { ...real, int: (n) => (n === roster.length ? first : real.int(n)), dice: (n) => (box.dice ? box.dice.slice() : real.dice(n)) };
  all[0] = new Host(ctx(0), rulesFor('h0'), hear(0), { delay, pulse: 60, refill: 2, rnd: fixed });
  for (let i = 1; i < humans; i++) all[i] = new Client(ctx(i), rulesFor('h0'), hear(i), { resend: loss ? 40 : 1300, ask: 30 });
  return { net, host: all[0], all, views, errs, ctx, hear, box, stop() { all.forEach((c) => c.stop()); } };
}

for (const loss of [0, 0.15]) {
  test(`Drei Handys und ein Computer spielen eine Partie zu Ende${loss ? ', auch wenn Nachrichten verloren gehen' : ''}`, async () => {
    const T = table({ loss, cfg: { peaks: 2 } });
    try {
      const t0 = Date.now();
      while (T.host.s.phase !== 'end') {
        assert.ok(Date.now() - t0 < 25000, 'hängt in ' + T.host.s.phase);
        T.views.forEach((x, i) => {
          if (!x || x.v.turn !== i || T.all[i].busy || !['start', 'pick'].includes(x.v.phase)) return;
          T.all[i].act({ t: x.v.phase === 'start' || rnd() < 0.7 ? 'roll' : 'camp', step: x.v.step, ...(x.v.phase === 'pick' ? { sel: Math.floor(rnd() * x.v.options.length) } : {}) });
        });
        await wait(3);
      }
      await until(() => T.views.length === 3 && T.views.every((x) => x.v.phase === 'end'));
      for (const x of T.views) { assert.ok(looksRight(x.v)); assert.deepEqual(x.v.winners, T.host.s.winners); }
    } finally { T.stop(); }
  });
}

test('Gewürfelt wird nur beim Spielleiter: Mitgeschickte Augen und fremde Züge zählen nicht', async () => {
  const T = table({ bots: 0, delay: 1000, first: 1, dice: [2, 3, 4, 5] });
  try {
    await until(() => T.views[1] && T.views[2]);
    const s0 = T.host.s; const q = T.host.seq;
    const msg = (o) => ({ u: 'p', g: 'g1', k: 'a', id: 'x' + rnd(), q, a: { t: 'roll', step: s0.step }, ...o });
    const hit = (from, data, priv = true) => T.host.receive({ from, data, priv });
    hit('h2', msg({}));
    hit('h2', msg({ a: { t: 'roll', step: s0.step, seat: 1 } }));
    hit('fremd', msg({}));
    hit('h1', msg({}), false);
    hit('h1', msg({ a: { t: 'next' } }));
    hit('h1', msg({ a: { t: 'neu' } }));
    hit('h1', msg({ a: { t: 'camp', step: s0.step, sel: 0 } }));
    hit('h1', msg({ a: { t: '__proto__' } }));
    assert.equal(T.host.s, s0);
    await wait(80);
    hit('h1', msg({ a: { t: 'roll', step: s0.step, dice: [6, 6, 6, 6], climbers: { 2: 3 } } }));
    assert.deepEqual(T.host.s.dice, [2, 3, 4, 5]);
    assert.deepEqual(T.host.s.climbers, {});
  } finally { T.stop(); }
});

test('Die Auswahl eines Mitspielers sehen alle sofort, sie bleibt änderbar und verlängert die Zugzeit nicht', async () => {
  const T = table({ bots: 0, delay: 1000, first: 1, dice: [2, 3, 4, 5], cfg: { timer: 20 } });
  try {
    await until(() => T.views[1] && T.views[2]);
    T.all[1].act({ t: 'roll', step: T.views[1].v.step });
    await until(() => T.views[1].v.phase === 'pick');
    const end = T.host.deadline;
    T.all[1].act({ t: 'sel', step: T.views[1].v.step, sel: 2 });
    await until(() => T.views[2].v.sel === 2 && !T.all[1].busy);
    assert.equal(T.host.deadline, end);
    T.all[1].act({ t: 'camp', step: T.views[1].v.step, sel: 0 });
    await until(() => T.views[2].v.turn === 2);
    assert.equal(T.views[2].v.camps[1][5], 1);
    assert.equal(T.views[2].v.camps[1][7], 0);
    assert.deepEqual(T.errs, []);
  } finally { T.stop(); }
});

test('Der Computer zeigt erst seine Wahl und macht dann weiter', async () => {
  const T = table({ humans: 1, bots: 1, first: 1, dice: [2, 3, 4, 5] });
  const seen = [];
  const show = T.host.onView; T.host.onView = (v, m) => { show(v, m); seen.push([v.turn, v.phase, v.sel === null ? 'offen' : 'gewählt', v.rolls].join()); };
  try {
    await until(() => T.host.s.rolls >= 2);
    assert.ok(seen.indexOf('1,pick,offen,1') >= 0);
    assert.equal(seen.indexOf('1,pick,gewählt,1'), seen.indexOf('1,pick,offen,1') + 1);
  } finally { T.stop(); }
});

test('Nach einem Absturz geht es von selbst weiter', async () => {
  const T = table({ humans: 2, bots: 0, dice: [4, 4, 4, 4] });
  try {
    Object.assign(T.host.s, { climbers: { 2: 1, 3: 1, 12: 1 }, rolls: 2, phase: 'pick', dice: [1, 2, 1, 1], options: [{ pair: 0, lanes: [3, 2] }], sel: 0 });
    T.host.act({ t: 'roll', step: T.host.s.step });
    assert.equal(T.host.s.phase, 'bust');
    await until(() => T.host.s.turn === 1 && T.host.s.phase === 'start');
    assert.ok(LANES.every((l) => T.host.s.camps[0][l] === 0));
  } finally { T.stop(); }
});

test('Läuft die Zugzeit ab, spielt der Computer diesen einen Zug zügig fertig', async () => {
  const T = table({ humans: 2, bots: 0, cfg: { timer: 20 }, delay: 0.001 });
  try {
    assert.ok(T.host.pack(0).m.left > 15000);
    T.host.deadline = Date.now(); T.host.plan();
    await until(() => T.host.s.rolls > 0 || T.host.s.turn === 1);
    for (let k = 0; T.host.s.turn === 0; k++) {
      assert.ok(k < 60);
      if (T.host.deadline !== null) { assert.ok(T.host.pack(0).m.left <= 2500, 'nicht jedes Mal die volle Zeit abwarten'); T.host.deadline = Date.now(); T.host.plan(); }
      await wait(70); // die Partie wartet mindestens 50 ms
    }
    assert.equal(T.host.s.stats[0].turns, 1);
    assert.ok(T.host.pack(0).m.left > 15000, 'der Nächste hat wieder die volle Zeit');
  } finally { T.stop(); }
});

test('Wer nach abgelaufener Zeit selbst weiterspielt, hat wieder die volle Zugzeit', () => {
  const r = rulesFor('h0'); const d = makeDice(makeRng(2));
  const s = r.create({ players: [{ id: 'h0', name: 'A' }, { id: 'h1', name: 'B' }], cfg: normalize({ timer: 40 }), rnd: { ...d, int: () => 0 } });
  const mine = { ...d, dice: () => [2, 3, 4, 5] };
  assert.equal(r.clock(s), 40);
  r.act(s, 0, r.bot(r.view(s, 0), 'mittel', d), mine);
  assert.ok(r.clock(s) < 3);
  r.act(s, 0, { t: 'roll', step: s.step, sel: 0 }, mine);
  assert.equal(r.clock(s), 40);
});

test('Wer offline ist, wird vom Computer vertreten', async () => {
  const T = table({ humans: 2, bots: 0, delay: 0.001, first: 1 });
  try {
    await until(() => T.views[1]);
    T.host.now = () => Date.now() + 60000 * T.net.gone.size;
    T.net.gone.add('h1'); T.net.update();
    T.host.plan();
    await until(() => T.host.s.turn === 0);
    assert.equal(T.host.s.stats[1].turns, 1);
    assert.equal(T.host.pack(0).m.away[1], 'offline');
  } finally { T.stop(); }
});

test('Noch eine Partie startet nur der Spielleiter und erst, wenn die alte vorbei ist', () => {
  const r = rulesFor('h1'); const d = makeDice(makeRng(2));
  const s = r.create({ players: [{ id: 'h0', name: 'A' }, { id: 'h1', name: 'B' }], cfg: normalize({}), rnd: d });
  assert.throws(() => r.act(s, 1, { t: 'neu' }, d));
  Object.assign(s, { phase: 'end', winners: [0] }); s.peaks[7] = 0; s.step = 90; s.evn = 40;
  assert.throws(() => r.act(s, 0, { t: 'neu' }, d));
  r.act(s, 1, { t: 'neu' }, d);
  assert.equal(s.phase, 'start'); assert.equal(s.winners, null); assert.equal(s.peaks[7], null);
  assert.ok(s.step > 90 && s.evn >= 40, 'Zähler laufen weiter, damit nichts Altes gilt');
  assert.ok(looksRight(r.view(s, 0)));
});

test('Nach einem Neuladen macht der Spielleiter genau dort weiter', () => {
  let box = 'null';
  const T = table({ humans: 1, bots: 1, delay: 1000, save: (d) => { box = JSON.stringify(d); }, load: () => JSON.parse(box) });
  T.host.act({ t: 'roll', step: T.host.s.step });
  const before = JSON.stringify(T.host.s);
  T.stop();
  const again = new Host(T.ctx(0), rulesFor('h0'), T.hear(0), { delay: 1000 });
  assert.equal(JSON.stringify(again.s), before);
  again.stop();
});

test('Aus dem Netz kommen nur bekannte Felder in die Regeln', () => {
  assert.deepEqual(cleanAction({ t: 'roll', step: 3, sel: 1, dice: [6, 6, 6, 6], seat: 2 }), { t: 'roll', step: 3, sel: 1 });
  for (const junk of [{ t: 'toString' }, { t: 'x' }, {}]) assert.equal(cleanAction(junk), null);
  assert.deepEqual(cleanAction({ t: 'camp', step: '3', sel: {}, pc: 'ja' }), { t: 'camp' });
});

test('Eine verbogene Sicht wird nicht gezeichnet', () => {
  const r = rulesFor('a');
  const s = r.create({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', bot: true, lvl: 'schwer' }], cfg: normalize({}), rnd: { int: () => 0 } });
  assert.ok(r.valid(r.view(s, 0)));
  r.act(s, 0, { t: 'roll', step: s.step }, { dice: () => [1, 1, 6, 6] });
  const good = JSON.parse(JSON.stringify(r.view(s, null)));
  assert.ok(looksRight(good));
  const bend = (fn) => { const v = JSON.parse(JSON.stringify(good)); fn(v); return looksRight(v); };
  assert.equal(looksRight(null), false);
  for (const fn of [(v) => { v.turn = 7; }, (v) => { v.dice = [1, 2, 3, '<b>']; }, (v) => { v.camps[0][7] = 99; }, (v) => { v.camps[1] = null; }, (v) => { v.peaks[4] = 9; }, (v) => { v.climbers = { 13: 1 }; },
    (v) => { v.climbers = { 2: '<i>' }; }, (v) => { v.options = [{ pair: 0, lanes: ['x'] }]; }, (v) => { v.sel = 9; }, (v) => { v.phase = 'x'; }, (v) => { v.players[0].name = 5; }, (v) => { v.ev = [{ i: 1, seat: 44 }]; }, (v) => { v.host = 9; }, (v) => { v.cfg = null; },
    (v) => { v.ev = [{ i: 1, e: 'roll', seat: 0, dice: ['<img>'] }]; }, (v) => { v.stats[0].busts = '9'; }, (v) => { v.winners = [5]; }, (v) => { v.players[0].lvl = 5; }]) assert.equal(bend(fn), false, String(fn));
});

test('Geräte-Kennungen und Sonderstufen stehen in keiner Sicht', () => {
  const r = rulesFor('geheim-a');
  const s = r.create({ players: [{ id: 'geheim-a', name: 'A' }, { id: 'geheim-b', name: 'B', bot: true, lvl: 'allwissend' }], cfg: normalize({}), rnd: { int: () => 1 } });
  assert.ok(!/allwissend|geheim/.test(JSON.stringify(r.view(s, 0))));
});
