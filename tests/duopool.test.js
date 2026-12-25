// Ein Raum, zugleich im WLAN (Server der App) und im Internet (Vermittler) offen: Der Spielleiter reicht zwischen beiden weiter.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import aedesFactory from 'aedes';
import mqtt from 'mqtt';
import { WebSocket, WebSocketServer, createWebSocketStream } from 'ws';
import { DuoPool } from '../src/duopool.js';
import { LanPool, wsLink, appLink } from '../src/lanpool.js';
import { door, knock } from '../src/door.js';
import { BrokerPool, roomKeys } from '../src/net.js';
import { RoomClient } from '../src/room.js';
import { legal } from '../src/engine.js';
import { botAction } from '../src/bot.js';
import { startLan, hasJava } from '../tools/lan.mjs';

const until = async (fn, ms = 20000, what = '') => { const end = Date.now() + ms; for (;;) { const x = fn(); if (x) return x; if (Date.now() > end) throw new Error('Zeit um ' + what); await new Promise((r) => setTimeout(r, 15)); } };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Zwei Verbindungen zum Anfassen: was hinausgeht, steht in out; what(...) lässt etwas hereinkommen.
function fakes() {
  const side = () => ({ out: [], subs: [], up: true, mine: new Map(), connect() { this.on = true; this.o.onStatus(); }, close() { this.closed = true; }, subscribe(t) { this.subs.push(t); }, connectedCount() { return this.up ? 1 : 0; }, publish(t, x, r = false) { this.out.push([t, x, r]); if (r) this.mine.set(t, x); } });
  const net = side(); const lan = side(); const got = [];
  const make = (s) => (o) => { s.o = o; return s; };
  const p = new DuoPool({ scope: 'r', will: { topic: 'r/p', payload: 'weg' }, onMessage: (t, x) => got.push([t, x]), onStatus() {} }, make(net));
  for (const t of ['r/lobby/+', 'r/cfg', 'r/p', 'r/x', 'r/m/ich']) p.subscribe(t);
  return { p, net, lan, got, makeLan: make(lan) };
}

test('DuoPool: ohne WLAN-Seite wie der Vermittler allein', () => {
  const { p, net, got } = fakes();
  p.connect();
  p.publish('r/cfg', 'a', true); p.publish('r/m/du', 'b');
  assert.deepEqual(net.out, [['r/cfg', 'a', true], ['r/m/du', 'b', false]]);
  net.o.onMessage('r/x', new TextEncoder().encode('hallo'));
  assert.deepEqual(got, [['r/x', 'hallo']]);
  assert.equal(p.connectedCount(), 1);
  p.close(); assert.equal(net.closed, true);
});

test('DuoPool: WLAN später dazu bekommt alles Aufgehobene, danach geht es in beide Richtungen, nichts doppelt', () => {
  const { p, net, lan, got, makeLan } = fakes();
  p.connect();
  p.publish('r/cfg', 'c1', true);
  net.o.onMessage('r/lobby/fern', 'F', true);
  p.openLan(makeLan);
  assert.deepEqual(lan.out, [['r/cfg', 'c1', true], ['r/lobby/fern', 'F', true]]);
  assert.ok(lan.subs.includes('r/m/+'));
  lan.out.length = 0; net.out.length = 0; got.length = 0;
  // Mitspieler im WLAN meldet sich an, schreibt allen und einem im Internet.
  lan.o.onMessage('r/lobby/nah', 'N', true);
  lan.o.onMessage('r/x', 'an alle', false);
  lan.o.onMessage('r/m/fern', 'Post', false);
  lan.o.onMessage('r/m/ich', 'für mich', false);
  assert.deepEqual(net.out, [['r/lobby/nah', 'N', true], ['r/x', 'an alle', false], ['r/m/fern', 'Post', false]]);
  assert.deepEqual(got, [['r/lobby/nah', 'N'], ['r/x', 'an alle'], ['r/m/ich', 'für mich']], 'fremde Post geht den Spielleiter nichts an');
  assert.ok(net.subs.includes('r/m/nah'), 'Post an ihn holt der Spielleiter ab');
  // Der Vermittler schickt das Weitergereichte zurück: nicht noch einmal ins WLAN.
  for (const x of [['r/lobby/nah', 'N'], ['r/x', 'an alle']]) { net.o.onMessage(...x, false); net.o.onMessage(...x, false); }
  assert.deepEqual(lan.out, []);
  // Und die andere Richtung.
  net.o.onMessage('r/x', 'von fern', false); net.o.onMessage('r/x', 'von fern', false); net.o.onMessage('r/m/nah', 'Antwort', false);
  net.o.onMessage('r/lobby/fern', 'F2', false); net.o.onMessage('r/lobby/fern', '', false);
  assert.deepEqual(lan.out, [['r/x', 'von fern', false], ['r/m/nah', 'Antwort', false], ['r/lobby/fern', 'F2', true], ['r/lobby/fern', '', true]]);
  assert.equal(got.filter(([, x]) => x === 'von fern').length, 1);
  assert.equal(got.some(([, x]) => x === 'Antwort'), false);
  // Abmelden im WLAN räumt auch beim Vermittler auf.
  net.out.length = 0;
  lan.o.onMessage('r/lobby/nah', '', true);
  assert.deepEqual(net.out, [['r/lobby/nah', '', true]]);
  // Eigene Post an ihn bleibt im WLAN, eigene an andere geht hinaus.
  net.out.length = 0; lan.out.length = 0;
  p.publish('r/m/nah', '1'); p.publish('r/m/fern', '2');
  assert.deepEqual(lan.out[0], ['r/m/nah', '1', false]);
  assert.deepEqual(net.out, [['r/m/fern', '2', false]]);
  // Der eigene letzte Wille kommt über das Internet zurück, wenn dort die Verbindung abreißt: Im WLAN bin ich noch da.
  lan.out.length = 0;
  net.o.onMessage('r/p', 'weg', false);
  assert.deepEqual(lan.out, []);
});

test('DuoPool: Veraltetes beim Vermittler überschreibt nichts Neueres, und er bekommt es beim Verbinden nachgereicht', () => {
  const { p, net, lan, makeLan } = fakes();
  p.openLan(makeLan); p.connect();
  p.publish('r/cfg', 'neu', true);
  lan.o.onMessage('r/lobby/nah', 'N', true);
  lan.out.length = 0;
  net.o.onMessage('r/cfg', 'alt', true);
  assert.deepEqual(lan.out, []);
  assert.deepEqual(net.o.fresh(), [['r/cfg', 'neu'], ['r/lobby/nah', 'N']]);
  net.o.onMessage('r/lobby/fern', 'F', true);
  assert.deepEqual(lan.out, [['r/lobby/fern', 'F', true]]);
  assert.equal(net.o.fresh().length, 2, 'Fremdes von einem Vermittler geht nicht an die anderen');
});

test('DuoPool: nach dem Neuladen gelten schon weitergereichte Geräte nicht als im WLAN', () => {
  const { p, net, lan, makeLan } = fakes();
  lan.mine.set('r/lobby/fern', 'F');
  p.openLan(makeLan); p.connect();
  lan.o.onMessage('r/lobby/fern', 'F', true); lan.o.onMessage('r/lobby/nah', 'N', true);
  net.out.length = 0;
  p.publish('r/m/fern', '1'); p.publish('r/m/nah', '2');
  assert.deepEqual(net.out, [['r/m/fern', '1', false]]);
});

test('BrokerPool: mit fresh nichts anstauen, beim Verbinden nachreichen; Aufgehobenes ist erkennbar', () => {
  const made = [];
  const lib = { connect: () => { const c = { h: {}, sent: [], connected: false, on(e, f) { this.h[e] = f; }, subscribe() {}, publish(t, x, o) { this.sent.push([t, x, o.retain]); }, end() {} }; made.push(c); return c; } };
  const got = [];
  const p = new BrokerPool({ urls: ['ws://a', 'ws://b'], mqttLib: lib, clientId: 'c', onMessage: (...a) => got.push(a), fresh: () => [['r/cfg', 'neu']] });
  p.connect();
  p.publish('r/p', 'hb');
  assert.deepEqual(made.map((c) => c.sent.length), [0, 0]);
  made[1].connected = true; made[1].h.connect();
  p.publish('r/p', 'hb2');
  assert.deepEqual(made[1].sent, [['r/cfg', 'neu', true], ['r/p', 'hb2', false]]);
  assert.equal(made[0].sent.length, 0);
  made[1].h.message('r/x', 'y', { retain: true });
  assert.deepEqual(got, [['r/x', 'y', true]]);
});

const skip = hasJava() ? false : 'braucht javac';
const guestLink = (lan) => wsLink(`ws://127.0.0.1:${lan.port}/lan`, function (u) { const w = new WebSocket(u, { origin: `http://127.0.0.1:${lan.port}` }); w.on('error', () => {}); return w; });
const bridgeOf = (lan) => { const b = { onText() {}, onDown() {}, lanJoin: () => lan.host.join(), lanSend: (t) => lan.host.send(t) }; lan.host.onText = (t) => b.onText(t); return b; };

test('Tür zum Raum: Der Spielleiter hinterlegt den Schlüssel, nur er darf das, falscher Code wird gemeldet', { skip, timeout: 60000 }, async (t) => {
  const lan = await startLan();
  t.after(() => lan.close());
  const keys = await roomKeys('TEST7');
  const [topic, text] = await door('TEST7', keys.bits);
  assert.equal(text.includes('TEST7'), false);
  const host = new LanPool({ link: appLink(bridgeOf(lan)), onMessage() {} });
  t.after(() => host.close());
  // Wer vor dem Spielleiter da ist, wartet; ein Mitspieler kann keine falsche Tür hinstellen.
  const states = [];
  const k = knock('TEST7', (o) => new LanPool({ link: guestLink(lan), ...o }), { missMs: 300, onState: (s) => states.push(s) });
  const evil = new LanPool({ link: guestLink(lan), onMessage() {} });
  t.after(() => evil.close());
  evil.publish(topic, (await door('TEST7', new Uint8Array(64)))[1], true); evil.connect();
  await until(() => states.includes('fehlt'));
  host.publish(topic, text, true); host.connect();
  const got = await k.keys;
  assert.equal(got.topic, keys.topic); assert.deepEqual(got.bits, keys.bits);
  const wrong = knock('TEST8', (o) => new LanPool({ link: guestLink(lan), ...o }), { missMs: 200, onState: (s) => states.push('8' + s) });
  await until(() => states.includes('8fehlt'));
  wrong.close();
});

test('Partie mit einem Mitspieler im WLAN und einem im Internet, der Vermittler fällt zwischendurch aus', { skip, timeout: 110000 }, async (t) => {
  const lan = await startLan();
  t.after(() => lan.close());
  const broker = (aedesFactory.default || aedesFactory)();
  const web = http.createServer(); const live = new Set();
  new WebSocketServer({ server: web, handleProtocols: (p) => p.values().next().value }).on('connection', (ws) => { live.add(ws); broker.handle(createWebSocketStream(ws)); });
  await new Promise((r) => { web.listen(0, r); });
  t.after(() => { broker.close(); for (const w of live) w.terminate(); web.close(); });
  const mem = () => { const m = new Map(); return { get: (k) => (m.has(k) ? m.get(k) : null), set: (k, v) => m.set(k, v) }; };
  const opts = (deviceId, name, o) => ({ code: 'TEST7', deviceId, name, brokers: [`ws://127.0.0.1:${web.address().port}`], mqttLib: mqtt, store: mem(), botDelay: [1, 2], thinkMs: 0, hbMs: 300, offlineMs: 1500, syncDelayMs: 300, timerScale: 0.2, ...o });
  let duo = null;
  const host = new RoomClient(opts('host0001', 'Anna', { makePool: (o) => (duo = new DuoPool(o)) }));
  t.after(() => host.close());
  await host.connect();
  const far = new RoomClient(opts('fern0002', 'Ben', { joining: true }));
  t.after(() => far.close());
  await pause(400); await far.connect();
  await until(() => host.lobby.length === 2 && far.lobby.length === 2, 10000, 'Ben ist da');
  // Jetzt erst lädt Anna jemanden im selben WLAN ein.
  duo.openLan((o) => { const p = new LanPool({ ...o, link: appLink(bridgeOf(lan)) }); door('TEST7', o.bits).then(([a, b]) => p.publish(a, b, true)); return p; });
  const k = knock('TEST7', (o) => new LanPool({ link: guestLink(lan), ...o }));
  const near = new RoomClient(opts('nah00003', 'Cleo', { joining: true, keys: () => k.keys, makePool: (o) => new LanPool({ ...o, link: guestLink(lan) }) }));
  t.after(() => near.close());
  await near.connect();
  const all = [host, far, near];
  await until(() => all.every((r) => r.lobby.filter((e) => e.online).length === 3 && r.adminId === 'host0001'), 15000, 'alle drei im Warteraum');
  assert.equal(host.startGame(), true, String(host.startProblem));
  await until(() => all.every((r) => r.game), 20000, 'Start');
  let cut = false; const end = Date.now() + 80000;
  while (!all.every((r) => r.game && r.game.state.phase === 'over')) {
    assert.ok(Date.now() < end, 'hängt in Zug ' + host.host.log.length);
    const st = host.host.state;
    if (st.phase !== 'over') {
      const { seat } = legal(st); const r = all.find((x) => x.deviceId === host.game.roster[seat].id);
      if (r && r.game && (r === host || r.sync.n === host.host.log.length) && !r.outbox.size) r.act(botAction(st, seat));
      if (!cut && host.host.log.length > 40) { cut = true; for (const w of live) w.terminate(); }
    }
    await pause(1);
  }
  assert.deepEqual(near.game.state.totals, host.host.state.totals);
  assert.deepEqual(far.game.state.totals, host.host.state.totals);
  // Geht der im WLAN, verschwindet er auch für den im Internet.
  all.forEach((r) => r.stopGame && r.isAdmin && r.stopGame());
  await until(() => all.every((r) => !r.match), 10000, 'zurück im Warteraum');
  near.leave();
  await until(() => far.lobby.length === 2, 10000, 'Cleo ist abgemeldet');
});
