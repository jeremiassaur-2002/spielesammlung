// Verbindung ohne Internet: Warteschlange, Wiederverbinden, neu gestarteter Vermittler. Dazu ganze Räume über den echten
// Server der Android-App: der Spielleiter über die App-Brücke, die Mitspieler per WebSocket.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { LanPool, wsLink, appLink } from '../src/lanpool.js';
import { RoomClient } from '../src/room.js';
import { legal } from '../src/engine.js';
import { botAction } from '../src/bot.js';
import { startLan, hasJava } from '../tools/lan.mjs';

const until = async (fn, ms = 20000, what = '') => { const end = Date.now() + ms; for (;;) { const x = fn(); if (x) return x; if (Date.now() > end) throw new Error('Zeit um ' + what); await new Promise((r) => setTimeout(r, 15)); } };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function fakeLink() {
  const l = { opens: 0, sent: [], open: null, closed: 0 };
  l.link = (on) => { l.opens++; l.sent = []; l.open = on; return { send: (x) => l.sent.push(x), close: () => { l.closed++; } }; };
  return l;
}

test('LanPool: wartet mit allem bis zur Begrüßung, meldet Kennung, Willen und Abos zuerst', () => {
  const l = fakeLink(); const got = [];
  const p = new LanPool({ link: l.link, will: { topic: 'r/p', payload: 'weg' }, onMessage: (t, x) => got.push([t, x]) });
  p.subscribe('r/+');
  p.connect();
  p.publish('r/lobby', 'ich', true);
  p.publish('r/p', 'hb');
  assert.deepEqual(l.sent, []);
  assert.equal(p.connectedCount(), 0);
  l.open.text('Habc');
  assert.deepEqual(l.sent, ['I' + p.id, 'Wr/p\nweg', 'Rr/lobby\nich', 'Sr/+', 'Pr/p\nhb']);
  assert.equal(p.connectedCount(), 1);
  l.open.text('Pr/x\nmit\nZeilen'); l.open.text('Rr/y\n'); l.open.text('T'); l.open.text('Unsinn');
  assert.deepEqual(got, [['r/x', 'mit\nZeilen']]);
  p.close();
  assert.equal(p.connectedCount(), 0);
});

test('LanPool: verbindet neu; nur ein neu gestarteter Vermittler bekommt das Eigene noch einmal', async () => {
  const l = fakeLink(); let status = 0;
  const p = new LanPool({ link: l.link, onMessage() {}, onStatus: () => { status++; } });
  p.connect(); l.open.text('Heins');
  p.publish('r/a', '1', true); p.publish('r/b', '1', true); p.publish('r/c', '1', true); p.publish('r/c', '', true);
  l.open.text('Rr/b\nneuer'); // jemand anderes hat b neu gesetzt
  l.open.down(); l.open.down();
  assert.equal(p.connectedCount(), 0);
  p.publish('r/x', 'unterwegs');
  await until(() => l.opens === 2);
  l.open.text('Heins');
  assert.deepEqual(l.sent, ['I' + p.id, 'Pr/x\nunterwegs']);
  l.open.down();
  await until(() => l.opens === 3);
  l.open.text('Hzwei');
  assert.deepEqual(l.sent, ['I' + p.id, 'Rr/a\n1']);
  assert.equal(status, 5);
  p.close();
});

test('LanPool: der Spielleiter bringt nach einem Neustart der App alles wieder mit', () => {
  let box = null;
  const keep = { get: () => (box ? JSON.parse(box) : null), set: (x) => { box = JSON.stringify(x); } };
  const start = (o = {}) => { const l = fakeLink(); const p = new LanPool({ link: l.link, onMessage() {}, scope: 'r', keep, ...o }); p.connect(); return { l, p }; };
  const a = start();
  a.l.open.text('Heins');
  a.p.publish('r/start', 'Partie', true); a.p.publish('r/cfg', 'alt', true); a.p.publish('r/hb', 'da');
  a.l.open.text('Rr/cfg\nvon jemand anderem');
  a.p.close();
  a.p.publish('r/spaet', 'zählt nicht mehr', true);
  // Seite neu geladen, Vermittler läuft noch: nichts noch einmal schicken.
  const b = start(); b.l.open.text('Heins');
  assert.deepEqual(b.l.sent, ['I' + b.p.id]);
  b.p.close();
  // App neu gestartet: Der Vermittler ist leer.
  const c = start(); c.l.open.text('Hzwei');
  assert.deepEqual(c.l.sent, ['I' + c.p.id, 'Rr/start\nPartie']);
  c.p.close();
  // Ein anderer Raum bekommt nichts davon.
  const d = start({ scope: 'x' }); d.l.open.text('Hdrei');
  assert.deepEqual(d.l.sent, ['I' + d.p.id]);
  d.p.close();
});

test('LanPool: stumme Verbindung gilt als tot', async () => {
  const l = fakeLink();
  const p = new LanPool({ link: l.link, onMessage() {}, deadMs: 100 });
  p.connect(); l.open.text('Heins');
  await until(() => l.opens === 2);
  assert.equal(l.closed, 1);
  p.close();
});

const bridgeOf = (lan) => {
  const b = { onText: () => {}, lanJoin: () => lan.host.join(), lanSend: (t) => lan.host.send(t) };
  lan.host.onText = (t) => b.onText(t);
  return b;
};
const roomOpts = (id, name, link) => ({
  code: 'TEST7', deviceId: id, name, makePool: (o) => new LanPool({ ...o, link }), botDelay: [2, 6], hbMs: 200, offlineMs: 1500, syncDelayMs: 200,
});
const guestLink = (lan) => {
  const socks = [];
  const WS = function (u) { const w = new WebSocket(u, { origin: `http://127.0.0.1:${lan.port}` }); w.on('error', () => {}); socks.push(w); return w; };
  return { link: wsLink(`ws://127.0.0.1:${lan.port}/lan`, WS), socks };
};

test('Ganze Partie Wizard über den Server der App, mit Funkloch bei einem Mitspieler', { skip: hasJava() ? false : 'braucht javac', timeout: 110000 }, async (t) => {
  const lan = await startLan();
  t.after(() => lan.close());
  const wire = [];
  const ga = guestLink(lan); const gb = guestLink(lan);
  const host = new RoomClient(roomOpts('host0001', 'Anna-Lena', appLink(bridgeOf(lan))));
  t.after(() => host.close());
  await host.connect();
  await until(() => host.isAdmin && host.settled !== undefined);
  const mk = async (id, name, g) => {
    const r = new RoomClient({ ...roomOpts(id, name, g.link), joining: true });
    t.after(() => r.close());
    await r.connect();
    const take = r.pool.take.bind(r.pool);
    r.pool.take = (x) => { wire.push(x); take(x); };
    return r;
  };
  const b = await mk('gast0002', 'Ben', ga);
  const c = await mk('gast0003', 'Cleo', gb);
  const all = [host, b, c];
  await until(() => all.every((r) => r.lobby.filter((e) => e.online).length === 3 && r.adminId === 'host0001'), 20000, 'Warteraum');
  assert.equal(host.startGame(), true, String(host.startProblem));
  await until(() => all.every((r) => r.game), 20000, 'Start');
  let cut = false;
  const end = Date.now() + 90000;
  while (!all.every((r) => r.game && r.game.state.phase === 'over')) {
    assert.ok(Date.now() < end, 'hängt in Zug ' + host.host.log.length);
    const st = host.host.state;
    if (st.phase !== 'over') {
      const l = legal(st);
      const seat = l.seat;
      const r = all[seat];
      // Mitspieler ziehen nach ihrer eigenen Sicht, sobald sie so weit ist.
      if (r.game && r.sync.n === host.host.log.length && !r.outbox.size) r.act(botAction(st, seat));
      if (!cut && host.host.log.length > 40) { cut = true; ga.socks.at(-1).terminate(); }
    }
    await pause(1);
  }
  assert.ok(ga.socks.length > 1, 'hat neu verbunden');
  assert.deepEqual(b.game.state.totals, host.host.state.totals);
  // Was über die Leitung ging, verrät nichts: keine Karten, kein Startwert, nicht einmal der Raum-Code.
  // Der Bindestrich im Namen und die Grenze vor dem Code sind Absicht: In Millionen verschlüsselter Zeichen steht „Anna“ auch mal zufällig.
  const text = wire.join('\n');
  assert.ok(wire.length > 100);
  for (const secret of ['"hand"', '"seed"', '"k":', 'Anna-Lena']) assert.equal(text.includes(secret), false, secret);
  assert.equal(/(^|[^A-Za-z0-9+])TEST7/.test(text), false, 'Raum-Code');
});
