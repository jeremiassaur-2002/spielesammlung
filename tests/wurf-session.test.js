// Noch ein Wurf: Spielleiter und Mitspieler über ein nachgebautes Netz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, cleanAction, looksRight, viewFor, throwDice } from '../src/wurf/session.js';
import { applyAction, createGame, LANES } from '../src/wurf/engine.js';
import { normalize } from '../src/wurf/config.js';

let x = 11;
const rnd = () => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return (x >> 8) / 0x800000; };
// Raum mit Verlusten; der Absender steht fest wie bei den unterschriebenen Nachrichten des echten Raums.
class Net {
  constructor(loss = 0) { this.rooms = new Map(); this.log = []; this.loss = loss; this.off = new Set(); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const net = this;
    const room = {
      subs, on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: (k) => !net.off.has(k),
      sendGame(o) { for (const k of net.rooms.keys()) if (k !== id) net.pass(id, k, o, false); },
      sendTo(to, o) { net.pass(id, to, o, true); },
    };
    this.rooms.set(id, room);
    return room;
  }
  pass(from, to, data, priv) {
    const text = JSON.stringify(data);
    this.log.push({ from, to, text });
    if (this.off.has(from) || this.off.has(to) || rnd() < this.loss) return;
    setTimeout(() => { const r = this.rooms.get(to); if (r) for (const f of [...r.subs.game]) f({ from, data: JSON.parse(text), priv }); }, 1);
  }
  update() { for (const r of this.rooms.values()) for (const f of [...r.subs.update]) f(); }
}
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
async function until(fn, ms = 6000) { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await wait(4); } }

function table({ humans = 3, bots = 1, cfg = {}, loss = 0, delay = 0.004, save, load } = {}) {
  const net = new Net(loss);
  const roster = [...Array.from({ length: humans }, (_, i) => ({ id: 'h' + i, name: 'H' + i })), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: 'mittel' }))];
  const ctx = (i) => ({ room: net.room('h' + i), me: 'h' + i, host: 'h0', isHost: i === 0, roster, gameId: 'g1', cfg, save, load });
  const views = []; const errs = []; const clients = [];
  const hear = (i) => ({ onView: (v) => { views[i] = v; }, onStatus: (o) => { if (o.err) errs.push([i, o.err]); } });
  const host = new Host(ctx(0), 'h0', hear(0), { delay, pulse: 60, refill: 2 });
  for (let i = 1; i < humans; i++) clients[i] = new Client(ctx(i), 'h0', hear(i), { resend: loss ? 40 : 1300, ask: 30 });
  return { net, host, clients, views, errs, ctx, stop() { host.stop(); clients.forEach((c) => c.stop()); } };
}
// Macht so lange Züge für den Platz, der dran ist, bis der Host einen bestimmten Stand hat.
const force = (T, fn) => { const s = JSON.parse(JSON.stringify(T.host.s)); fn(s); s.seq++; T.host.s = s; T.host.changed(); };

for (const loss of [0, 0.15]) {
  test(`Drei Handys und ein Computer spielen eine Partie zu Ende${loss ? ', auch wenn Nachrichten verloren gehen' : ''}`, async () => {
    const T = table({ loss, cfg: { peaks: 2 } });
    const last = [];
    try {
      const t0 = Date.now();
      while (T.host.s.phase !== 'end') {
        assert.ok(Date.now() - t0 < 25000, 'hängt in ' + T.host.s.phase);
        for (let i = 0; i < 3; i++) {
          const v = T.views[i];
          if (!v || v.turn !== i || (i && T.clients[i].busy) || last[i] === v.step || (v.phase !== 'start' && v.phase !== 'pick')) continue;
          last[i] = v.step;
          (i ? T.clients[i] : T.host).act({ t: v.phase === 'start' || rnd() < 0.7 ? 'roll' : 'camp', step: v.step, ...(v.phase === 'pick' ? { sel: Math.floor(rnd() * v.options.length) } : {}) });
        }
        await wait(2);
      }
      await until(() => T.views[1].phase === 'end' && T.views[2].phase === 'end', 12000);
      assert.deepEqual(T.views[1].winners, T.host.s.winners);
      assert.deepEqual(T.views[2].camps, T.host.s.camps);
    } finally { T.stop(); }
  });
}

test('Gewürfelt wird nur beim Spielleiter: Mitgeschickte Augen und fremde Züge zählen nicht', async () => {
  const T = table({ humans: 3, bots: 0, delay: 1000 });
  try {
    await until(() => T.views[1] && T.views[2]);
    force(T, (s) => { s.turn = 1; });
    const s0 = T.host.s;
    const msg = (o) => ({ u: 'wurf', g: 'g1', k: 'a', id: 'x' + rnd(), a: { t: 'roll', step: s0.step }, ...o });
    const hit = (from, data, priv = true) => T.host.receive({ from, data, priv });
    hit('h2', msg({}));
    hit('h2', msg({ a: { t: 'roll', step: s0.step, seat: 1 } }));
    hit('fremd', msg({}));
    hit('h1', msg({}), false);
    hit('h1', msg({ g: 'andere' }));
    hit('h1', msg({ a: { t: 'next' } }));
    hit('h1', msg({ a: { t: 'camp', step: s0.step, sel: 0 } }));
    for (const junk of [null, 5, 'a', [], { u: 'wurf' }, msg({ a: null }), msg({ a: { t: '__proto__' } }), msg({ id: 'x'.repeat(99) })]) hit('h1', junk);
    assert.equal(T.host.s, s0);
    await wait(80);
    T.host.roll4 = () => [2, 3, 4, 5];
    hit('h1', msg({ a: { t: 'roll', step: s0.step, dice: [6, 6, 6, 6], climbers: { 2: 3 } } }));
    assert.deepEqual(T.host.s.dice, [2, 3, 4, 5]);
    assert.deepEqual(T.host.s.climbers, {});
  } finally { T.stop(); }
});

test('Ein doppelt zugestellter Zug zählt einmal, ein veralteter gar nicht', async () => {
  const T = table({ humans: 2, bots: 0, delay: 1000 });
  try {
    await until(() => T.views[1]);
    force(T, (s) => { s.turn = 1; });
    T.host.roll4 = () => [2, 3, 4, 5];
    const m = { from: 'h1', priv: true, data: { u: 'wurf', g: 'g1', k: 'a', id: 'eins', a: { t: 'roll', step: T.host.s.step } } };
    T.host.receive(m);
    const s1 = T.host.s;
    T.host.receive(m);
    T.host.receive({ ...m, data: { ...m.data, id: 'zwei' } });
    assert.equal(T.host.s, s1);
    await until(() => T.views[1].step === s1.step);
  } finally { T.stop(); }
});

test('Die Auswahl eines Mitspielers sehen alle sofort, sie bleibt aber änderbar', async () => {
  const T = table({ humans: 3, bots: 0, delay: 1000 });
  try {
    await until(() => T.views[1] && T.views[2]);
    force(T, (s) => { s.turn = 1; });
    T.host.roll4 = () => [2, 3, 4, 5];
    await until(() => T.views[1].turn === 1);
    T.clients[1].act({ t: 'roll', step: T.views[1].step });
    await until(() => T.views[1].phase === 'pick');
    T.clients[1].act({ t: 'sel', step: T.views[1].step, sel: 2 });
    await until(() => T.views[2].sel === 2);
    await until(() => !T.clients[1].busy);
    T.clients[1].act({ t: 'camp', step: T.views[1].step, sel: 0 });
    await until(() => T.views[2].turn === 2);
    assert.equal(T.views[2].camps[1][5], 1);
    assert.equal(T.views[2].camps[1][7], 0);
  } finally { T.stop(); }
});

test('Überholt der Wurf die Auswahl unterwegs, hängt nichts', async () => {
  const T = table({ humans: 2, bots: 0, delay: 1000 });
  try {
    await until(() => T.views[1]);
    force(T, (s) => { s.turn = 1; });
    T.host.roll4 = () => [2, 3, 4, 5];
    await until(() => T.views[1].turn === 1);
    T.clients[1].act({ t: 'roll', step: T.views[1].step });
    await until(() => T.views[1].phase === 'pick' && !T.clients[1].busy);
    // Der Raum stellt die beiden nächsten Nachrichten in falscher Reihenfolge zu.
    const held = [];
    const room = T.net.rooms.get('h1');
    const send = room.sendTo;
    room.sendTo = (to, o) => held.push([to, o]);
    T.clients[1].act({ t: 'sel', step: T.views[1].step, sel: 1 });
    T.clients[1].act({ t: 'camp', step: T.views[1].step, sel: 1 });
    room.sendTo = send;
    // Dazu geht die erste Antwort verloren.
    const pass = T.net.pass.bind(T.net);
    let drop = 1;
    T.net.pass = (from, to, ...rest) => { if (from === 'h0' && drop-- > 0) return; pass(from, to, ...rest); };
    T.clients[1].resend = 40;
    for (const m of held.reverse()) send(...m);
    await until(() => T.views[1].turn === 0 && !T.clients[1].busy, 3000);
    assert.deepEqual(T.errs, []);
  } finally { T.stop(); }
});

test('Nach einem Absturz geht es von selbst weiter', async () => {
  const T = table({ humans: 2, bots: 0 });
  try {
    force(T, (s) => { s.turn = 0; s.climbers = { 2: 1, 3: 1, 12: 1 }; s.rolls = 2; s.phase = 'pick'; s.dice = [1, 2, 1, 1]; s.options = [{ pair: 0, lanes: [3, 2] }]; s.sel = 0; });
    T.host.roll4 = () => [4, 4, 4, 4];
    T.host.act({ t: 'roll', step: T.host.s.step });
    assert.equal(T.host.s.phase, 'bust');
    await until(() => T.host.s.turn === 1 && T.host.s.phase === 'start');
    assert.ok(LANES.every((l) => T.host.s.camps[0][l] === 0));
  } finally { T.stop(); }
});

test('Wer offline ist, wird vom Computer vertreten und übernimmt danach wieder selbst', async () => {
  const T = table({ humans: 2, bots: 0, delay: 0.001 });
  try {
    await until(() => T.views[1]);
    T.host.now = () => Date.now() + 60000 * T.net.off.size;
    T.net.off.add('h1'); T.net.update();
    force(T, (s) => { s.turn = 1; });
    await until(() => T.host.s.stats[1].turns > 0 && T.host.s.turn === 0);
    assert.equal(T.host.view(0).players[1].away, 'offline');
    T.net.off.delete('h1'); T.net.update();
    assert.equal(T.host.view(0).players[1].away, undefined);
  } finally { T.stop(); }
});

test('Läuft die Zugzeit ab, spielt der Computer diesen einen Zug fertig', async () => {
  const T = table({ humans: 2, bots: 0, cfg: { timer: 20 }, delay: 0.001 });
  try {
    force(T, (s) => { s.turn = 0; });
    assert.ok(T.host.view(0).left > 15000);
    T.host.deadline = Date.now(); T.host.plan();
    await until(() => T.host.s.turn === 1);
    assert.equal(T.host.s.stats[0].turns, 1);
    assert.ok(T.host.s.phase === 'start' && T.host.view(0).left > 15000, 'der Nächste hat wieder die volle Zeit');
  } finally { T.stop(); }
});

test('Nach einem Neuladen macht der Spielleiter genau dort weiter', () => {
  let box = null;
  const T = table({ humans: 1, bots: 1, delay: 1000, save: (d) => { box = JSON.stringify(d); }, load: () => JSON.parse(box) });
  force(T, (s) => { s.turn = 0; s.camps[0][7] = 5; });
  const before = JSON.stringify(T.host.s);
  T.stop();
  const again = new Host(T.ctx(0), 'h0', { onView() {} }, { delay: 1000 });
  assert.equal(JSON.stringify(again.s), before);
  again.stop();
});

test('Aus dem Netz kommen nur bekannte Felder in die Regeln', () => {
  assert.deepEqual(cleanAction({ t: 'roll', step: 3, sel: 1, dice: [6, 6, 6, 6], seat: 2 }), { t: 'roll', step: 3, sel: 1 });
  for (const junk of [null, 'roll', { t: 'next' }, { t: 'toString' }, {}]) assert.equal(cleanAction(junk), null);
  assert.deepEqual(cleanAction({ t: 'camp', step: '3', sel: {} }), { t: 'camp' });
});

test('Eine verbogene Sicht wird nicht gezeichnet', () => {
  let s = createGame({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', bot: true, lvl: 'schwer' }], cfg: normalize({}) });
  assert.ok(looksRight(viewFor(s, 0)));
  s = applyAction(s, { t: 'roll', seat: 0, step: s.step }, () => [1, 1, 6, 6]);
  const good = viewFor(s, 1);
  assert.ok(looksRight(good));
  assert.ok(looksRight(viewFor(s, null)));
  const bend = (fn) => { const v = JSON.parse(JSON.stringify(good)); fn(v); return looksRight(v); };
  assert.equal(looksRight(null), false);
  for (const fn of [(v) => { v.turn = 7; }, (v) => { v.dice = [1, 2, 3, '<b>']; }, (v) => { v.camps[0][7] = 99; }, (v) => { v.camps[1] = null; }, (v) => { v.peaks[4] = 9; }, (v) => { v.climbers = { 13: 1 }; },
    (v) => { v.climbers = { 2: '<i>' }; }, (v) => { v.options = [{ pair: 0, lanes: ['x'] }]; }, (v) => { v.sel = 9; }, (v) => { v.phase = 'x'; }, (v) => { v.players[0].name = 5; }, (v) => { v.ev = [{ i: 1, seat: 44 }]; },
    (v) => { v.ev = [{ i: 1, e: 'roll', seat: 0, dice: ['<img>'] }]; }, (v) => { v.stats[0].busts = '9'; }, (v) => { v.winners = [5]; }, (v) => { v.players[0].lvl = 5; }]) assert.equal(bend(fn), false, String(fn));
});

test('Dass ein Computer eine Sonderstufe hat, steht in keiner Sicht', () => {
  const s = createGame({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', bot: true, lvl: 'allwissend' }], cfg: normalize({}) });
  assert.ok(!JSON.stringify(viewFor(s, 0)).includes('allwissend'));
});

test('Der Würfel ist fair', () => {
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 15000; i++) for (const d of throwDice()) n[d]++;
  assert.equal(n[0], 0);
  for (let d = 1; d <= 6; d++) assert.ok(Math.abs(n[d] - 10000) < 500, d + ': ' + n[d]);
});
