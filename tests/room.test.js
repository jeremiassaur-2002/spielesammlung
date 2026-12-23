import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import aedesFactory from 'aedes';
import { WebSocketServer, createWebSocketStream } from 'ws';
import mqtt from 'mqtt';
import { legal, slotFor } from '../src/engine.js';
import { botAction } from '../src/bot.js';
import { roomKeys, seal, unseal, loadIdentity, sign } from '../src/net.js';
import { HostMatch, ViewMatch } from '../src/match.js';
import { viewFor } from '../src/view.js';
import { RoomClient } from '../src/room.js';

const START = (n, bots = []) => ({
  gameId: 'g1', seed: 4242, cfg: {},
  roster: Array.from({ length: n }, (_, i) => ({ id: 'dev' + i, name: 'P' + i, bot: bots.includes(i) })),
});

test('HostMatch: Züge gelten der Reihe nach, der erste gültige zählt, Vorgriffe nur bei gleichzeitigen Phasen', () => {
  const h = new HostMatch(START(3));
  const seat = legal(h.state).seat;
  const a0 = botAction(h.state, seat);
  assert.equal(h.offer(1, { ...a0, seat: (seat + 1) % 3 }), false, 'Vorgriff abgelehnt');
  assert.equal(h.offer(0, { ...a0, seat: (seat + 1) % 3 }), false, 'falscher Platz');
  assert.equal(h.offer(0, a0), true);
  assert.equal(h.offer(0, a0), false, 'schon gespielt');
  assert.deepEqual(h.log, [a0]);
});

test('HostMatch: verdeckte Ansagen in beliebiger Reihenfolge, nach Neuladen geht es weiter', () => {
  const st = { ...START(3), cfg: { bid: 'hidden', edition: 'klassik' } };
  let h = new HostMatch(st);
  while (h.state.phase !== 'bid') h.offer(h.log.length, botAction(h.state, legal(h.state).seat));
  const order = legal(h.state).multi;
  const bid = (seat, n) => h.offer(slotFor(h.state, seat), { t: 'bid', seat, n });
  bid(order[2], 1); bid(order[1], 0);
  assert.equal(h.state.bids.every((b) => b === null), true);
  h = new HostMatch(st, JSON.parse(JSON.stringify(h.dump())));
  assert.equal(h.waiting(slotFor(h.state, order[2]), order[2]), true);
  bid(order[0], 1);
  assert.equal(h.state.phase, 'play');
  assert.deepEqual(order.map((p) => h.state.bids[p]), [1, 0, 1]);
});

test('ViewMatch: Schritte ergeben dieselbe Sicht wie beim Spielleiter, auch verspätet und mit Lücke', () => {
  const h = new HostMatch(START(4));
  const v = new ViewMatch(); const late = new ViewMatch();
  v.full(0, h.views[2]); late.full(0, h.views[2]);
  for (let k = 0; k < 45; k++) {
    h.offer(h.log.length, botAction(h.state, legal(h.state).seat));
    for (const s of h.since(2, v.n)) v.step(JSON.parse(JSON.stringify(s)));
    assert.deepEqual(v.state, JSON.parse(JSON.stringify(viewFor(h.state, 2))));
  }
  const steps = h.since(2, 0);
  late.step(steps[1]);
  assert.equal(late.gap, true);
  late.step(steps[0]);
  assert.equal(late.n, 2);
  assert.equal(late.gap, false);
});

async function startBroker() {
  const broker = aedesFactory();
  const server = http.createServer();
  const wss = new WebSocketServer({ server, handleProtocols: (p) => p.values().next().value });
  wss.on('connection', (ws) => broker.handle(createWebSocketStream(ws)));
  await new Promise((r) => server.listen(0, r));
  const url = 'ws://127.0.0.1:' + server.address().port;
  return {
    url,
    async close() { for (const c of wss.clients) c.terminate(); await new Promise((r) => broker.close(r)); await new Promise((r) => server.close(r)); },
  };
}

const opts = (url, id, name) => ({
  code: 'TEST7', deviceId: id, name, brokers: [url], mqttLib: mqtt,
  botDelay: [2, 6], hbMs: 100, offlineMs: 500, syncDelayMs: 150,
});

// Beide sehen denselben Tisch; Hände und Startwert unterscheiden sich je Sicht.
const sameTable = (A, B) => {
  const open = ({ hands, ...s }) => ({ ...s, sizes: hands.map((h) => h.length) });
  assert.deepEqual(open(B.game.state), JSON.parse(JSON.stringify(open(A.game.state))));
};

const memStore = () => { const m = new Map(); return { get: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), set: (k, v) => m.set(k, JSON.stringify(v)) }; };

const waitFor = async (fn, ms = 30000, what = 'condition') => {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) throw new Error('timeout waiting for ' + what);
    await new Promise((r) => setTimeout(r, 10));
  }
};

// Human player that always plays the bot's choice for its own seat.
function autoplay(rc) {
  const done = new Set();
  const tick = () => {
    const g = rc.game;
    if (!g || g.mySeat === null || g.state.phase === 'over') return;
    const slot = slotFor(g.state, g.mySeat);
    if (slot === null || done.has(slot)) return;
    done.add(slot);
    rc.act(botAction(g.state, g.mySeat));
  };
  rc.on('update', tick);
  tick();
}

test('online: 2 humans + 2 bots play a complete game over a local broker and end in the same state', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  try {
    await A.connect();
    await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    assert.equal(A.isAdmin, true);
    assert.equal(B.isAdmin, false);
    A.addBot(); A.addBot();
    await waitFor(() => B.lobby.length === 4, 5000, 'bots in lobby');
    autoplay(A); autoplay(B);
    A.startGame();
    await waitFor(() => A.game && B.game, 5000, 'start');
    await waitFor(() => A.game.state.phase === 'over' && B.game.state.phase === 'over', 60000, 'game over');
    sameTable(A, B);
    assert.equal(A.game.state.history.length, 15);
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('online: a player who drops out is covered by the computer and catches up after rejoining', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const store = memStore(); // dasselbe Handy: behält sein Schlüsselpaar
  const B = new RoomClient({ ...opts(b.url, 'devB', 'Ben'), store });
  let B2 = null;
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2, 5000, 'lobby');
    A.addBot(); A.addBot();
    await waitFor(() => B.lobby.length === 4, 5000, 'bots');
    autoplay(A); autoplay(B);
    A.startGame();
    await waitFor(() => A.game && A.game.state.actionCount > 40, 20000, 'some progress');
    const bSeat = B.game.mySeat;
    B.close();
    await waitFor(() => !A.isOnline('devB'), 5000, 'B offline');
    A.setTakeover(bSeat, true);
    const mark = A.game.state.actionCount;
    await waitFor(() => A.game.state.actionCount > mark + 60, 20000, 'game continues without B');
    B2 = new RoomClient({ ...opts(b.url, 'devB', 'Ben'), store });
    await B2.connect();
    await waitFor(() => B2.game && B2.game.state.actionCount >= A.game.state.actionCount - 1, 10000, 'B2 caught up');
    await waitFor(() => !A.takeover[bSeat], 5000, 'takeover cleared after return');
    autoplay(B2);
    await waitFor(() => A.game.state.phase === 'over' && B2.game.state.phase === 'over', 60000, 'game over');
    sameTable(A, B2);
  } finally {
    A.close(); B.close(); if (B2) B2.close(); await b.close();
  }
});

test('online: Vertretung – wer im Hintergrund ist, wird vertreten; wer da ist, bestimmt selbst', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    A.addBot();
    await waitFor(() => B.lobby.length === 3, 5000, 'bot');
    A.startGame();
    await waitFor(() => A.game && B.game, 5000, 'start');
    const bSeat = B.game.mySeat;
    A.send('tk/' + bSeat, { k: 'tk', g: A.game.gameId, seat: bSeat, on: true, ts: Date.now() });
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(!B.takeover[bSeat], 'B ist da');
    B.setAway(true);
    await waitFor(() => A.isAway('devB'), 3000, 'away');
    assert.equal(A.isOnline('devB'), true);
    A.setTakeover(bSeat, true);
    await waitFor(() => B.takeover[bSeat] === true, 3000, 'takeover reaches B');
    B.setAway(false);
    await waitFor(() => !A.takeover[bSeat], 3000, 'stand-in ends when B is back');
    A.setAway(true);
    await waitFor(() => B.hostGone, 3000, 'Spielleiter weg');
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('online: Sitzordnung des Spielleiters gilt für alle und für die Partie', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    A.addBot();
    await waitFor(() => B.lobby.length === 3, 5000, 'bot');
    const bot = A.lobby.find((e) => e.bot).id;
    assert.equal(B.setSeatOrder([bot, 'devB', 'devA']), false, 'nur der Spielleiter darf');
    assert.equal(A.setSeatOrder([bot, 'devB', 'devA']), true);
    await waitFor(() => B.lobby.map((e) => e.id).join() === [bot, 'devB', 'devA'].join(), 5000, 'order reaches B');
    assert.equal(A.isAdmin, true, 'Spielleiter bleibt der zuerst Beigetretene');
    A.startGame();
    await waitFor(() => A.game && B.game, 5000, 'start');
    assert.deepEqual(B.game.roster.map((p) => p.id), [bot, 'devB', 'devA']);
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('online: Einstellungen des Spielleiters erreichen alle und gelten für die Partie', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    assert.equal(B.setCfg({ edition: 'klassik' }), false, 'nur der Spielleiter');
    assert.equal(A.setCfg({ edition: 'j20', bid: 'hidden' }), true);
    await waitFor(() => B.cfg.edition === 'j20' && B.cfg.bid === 'hidden', 5000, 'cfg reaches B');
    A.addBot();
    await waitFor(() => B.lobby.length === 3, 5000, 'bot');
    A.startGame();
    await waitFor(() => B.game, 5000, 'start');
    assert.equal(B.game.state.opts.edition, 'j20');
    assert.equal(B.game.state.opts.bid, 'hidden');
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('online: Start mit unpassender Einstellung wird abgelehnt (Einfarbig mit 5 Personen)', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  try {
    await A.connect();
    await waitFor(() => A.lobby.length === 1, 5000, 'lobby');
    A.setCfg({ edition: 'klassik', variant: 'einfarbig' });
    for (let i = 0; i < 4; i++) A.addBot();
    await waitFor(() => A.lobby.length === 5, 5000, 'bots');
    assert.equal(A.startGame(), false);
    assert.match(A.startProblem, /Einfarbig/);
  } finally {
    A.close(); await b.close();
  }
});

test('online: verdeckte Ansage – 2 Menschen und 2 Computer spielen bis zum Ende gleich', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    A.setCfg({ bid: 'hidden', edition: 'j25' });
    A.addBot(); A.addBot();
    await waitFor(() => B.lobby.length === 4 && B.cfg.bid === 'hidden', 5000, 'bots + cfg');
    autoplay(A); autoplay(B);
    A.startGame();
    await waitFor(() => A.game && B.game, 5000, 'start');
    await waitFor(() => A.game.state.phase === 'over' && B.game.state.phase === 'over', 60000, 'game over');
    sameTable(A, B);
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('online: Zugzeit – ist ein Spieler weg, spielt nach Ablauf der Computer für ihn (auto)', async () => {
  const b = await startBroker();
  const fast = { timerScale: 0.02, timerGraceMs: 60 };
  const A = new RoomClient({ ...opts(b.url, 'devA', 'Anna'), ...fast });
  const B = new RoomClient({ ...opts(b.url, 'devB', 'Ben'), ...fast });
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    A.setCfg({ timer: { sec: 15, mode: 'auto' } });
    A.addBot();
    await waitFor(() => B.lobby.length === 3 && B.cfg.timer.sec === 15, 5000, 'bot + cfg');
    autoplay(A);
    A.startGame();
    await waitFor(() => B.game, 5000, 'start');
    const bSeat = B.game.mySeat;
    B.close();
    await waitFor(() => A.host.log.some((a, i) => a.seat === bSeat && a.auto === true && A.game.state.actionCount > i), 20000, 'computer plays for B');
    const mark = A.game.state.actionCount;
    await waitFor(() => A.game.state.actionCount > mark + 10, 20000, 'game goes on');
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('online: Computer-Stufen im Warteraum – wählen, ändern (nur Spielleiter), im Start-Kader', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    A.addBot('experte'); A.addBot();
    await waitFor(() => B.lobby.length === 4, 5000, 'bots');
    const bots = () => B.lobby.filter((e) => e.bot);
    assert.deepEqual(bots().map((e) => e.lvl).sort(), ['experte', 'mittel']);
    assert.equal(B.lobby.find((e) => !e.bot).lvl, undefined);
    const ex = bots().find((e) => e.lvl === 'experte');
    assert.equal(B.setBotLevel(ex.id, 'leicht'), false, 'nur der Spielleiter');
    assert.equal(A.setBotLevel(ex.id, 'leicht'), true);
    assert.equal(A.setBotLevel('devB', 'leicht'), false, 'nur Computer');
    await waitFor(() => bots().some((e) => e.lvl === 'leicht'), 5000, 'Stufe geändert');
    // Alter Eintrag ohne Stufe (älteres Gerät) gilt als Mittel.
    A.handle({ k: 'lobby', from: 'devA', id: 'bot-alt', name: 'Alt', joinTs: 1, bot: true, ts: Date.now() });
    assert.equal(A.lobby.find((e) => e.id === 'bot-alt').lvl, 'mittel');
    A.removeBot('bot-alt');
    A.startGame();
    await waitFor(() => A.game && B.game, 5000, 'start');
    assert.deepEqual(B.game.roster.filter((p) => p.bot).map((p) => p.lvl).sort(), ['leicht', 'mittel']);
    assert.deepEqual(B.game.state.players.filter((p) => p.bot).map((p) => p.lvl).sort(), ['leicht', 'mittel']);
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('Reaktionen: Emoji und Text kommen über zwei Broker genau einmal an, mit Platz des Absenders', async () => {
  const b1 = await startBroker();
  const b2 = await startBroker();
  const o = (id, name) => ({ ...opts(b1.url, id, name), brokers: [b1.url, b2.url], code: 'SAY01' });
  const A = new RoomClient(o('devA', 'Anna'));
  const B = new RoomClient(o('devB', 'Ben'));
  const gotA = []; const gotB = [];
  A.on('say', (x) => gotA.push(x)); B.on('say', (x) => gotB.push(x));
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    assert.equal(A.say('😂'), false, 'vor dem Start');
    A.addBot();
    await waitFor(() => B.lobby.length === 3, 5000, 'bot');
    A.startGame();
    await waitFor(() => A.game && B.game, 5000, 'start');
    const seatA = A.game.mySeat;
    assert.equal(A.say('😂'), true);
    assert.equal(A.say('zu schnell'), 'wait');
    await waitFor(() => gotB.length >= 1, 5000, 'say at B');
    await pause(400);
    assert.deepEqual(gotB, [{ id: 'devA', seat: seatA, txt: '😂', mine: false }]);
    assert.deepEqual(gotA, [{ id: 'devA', seat: seatA, txt: '😂', mine: true }]);
    assert.equal(A.say('   '), false, 'leerer Text');
    await pause(1250);
    assert.equal(A.say('  Gut\n gespielt!  '), true);
    await waitFor(() => gotB.length >= 2, 5000, 'text at B');
    await pause(300);
    assert.equal(gotB.length, 2);
    assert.equal(gotB[1].txt, 'Gut gespielt!');
    B.handle({ k: 'say', from: 'devA', id: 'devA', g: 'zzzz', txt: 'alte Partie' });
    B.handle({ k: 'say', from: 'devX', id: 'devX', g: A.game.gameId, txt: 'fremd' });
    B.handle({ k: 'say', from: A.game.roster.find((p) => p.bot).id, id: A.game.roster.find((p) => p.bot).id, g: A.game.gameId, txt: 'Computer' });
    assert.equal(gotB.length, 2, 'fremde Partie, Unbekannte und Computer werden verworfen');
    for (let i = 0; i < 7; i++) B.handle({ k: 'say', from: 'devA', id: 'devA', g: A.game.gameId, txt: 'Flut ' + i });
    assert.equal(gotB.length, 6, 'höchstens 6 je 10 s');
  } finally {
    A.close(); B.close(); await b1.close(); await b2.close();
  }
});


test('Kartenschutz: Mitspieler bekommen fremde Karten, Stapel und Startwert nie; der Raum-Code reicht nicht zum Mitlesen', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  // Lauscher mit Raum-Code: entschlüsselt alles, was der Raum-Schlüssel hergibt.
  const { topic, key } = await roomKeys('TEST7');
  const heard = [];
  const spy = mqtt.connect(b.url);
  const up = new Promise((r) => spy.on('connect', r));
  try {
    await up;
    await new Promise((r) => spy.subscribe(topic + '/#', r));
    spy.on('message', (t, p) => { if (p.length) heard.push(unseal(key, p.toString()).then((x) => (x.m ? x.m : JSON.stringify(x)))); });
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    A.addBot('allwissend');
    await waitFor(() => B.lobby.length === 3, 5000, 'bot');
    autoplay(A); autoplay(B);
    A.startGame();
    await waitFor(() => B.game && B.game.state.round >= 4, 20000, 'Runde 4');
    const st = B.game.state;
    const me = B.game.mySeat;
    st.hands.forEach((h, i) => { if (i !== me) assert.ok(h.every((c) => c === '?')); });
    assert.ok(st.deck.length && st.deck.every((c) => c === '?'));
    assert.equal(st.seed, 0);
    assert.equal(st.key, undefined);
    assert.equal(B.host, null);
    assert.equal(B.startMsg.seed, undefined);
    A.game.state.hands.forEach((h, i) => { if (i !== A.game.mySeat) assert.ok(h.every((c) => c === '?'), 'auch die Anzeige des Spielleiters'); });
    const texts = await Promise.all(heard);
    assert.ok(texts.length > 30);
    for (const t of texts) { const m = JSON.parse(t); assert.ok(!('seed' in m) && !('st' in m) && !('steps' in m) && !('a' in m), t.slice(0, 80)); }
  } finally {
    spy.end(true); A.close(); B.close(); await b.close();
  }
});

test('Sicherheit: gefälschte Absender, fremde Spielleiter und Raumnachrichten ohne Unterschrift zählen nicht', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  const evil = mqtt.connect(b.url);
  const up = new Promise((r) => evil.on('connect', r));
  const { topic, key } = await roomKeys('TEST7');
  const ident = await loadIdentity(null);
  const put = async (sub, msg) => {
    const m = JSON.stringify({ mid: Math.random().toString(36), pk: ident.pub, ts: Date.now() + 5000, ...msg });
    evil.publish(topic + '/' + sub, await seal(key, { m, s: await sign(ident, topic + m) }));
  };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    await up;
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    A.connectedAt -= 6000; B.connectedAt -= 6000;
    const got = [];
    B.on('game', (x) => got.push(x));
    await put('x', { k: 'x', from: 'devA', data: 'falsch' });
    await put('lobby/devA', { k: 'lobby', from: 'devA', id: 'devA', name: 'Falsch', joinTs: 1, bot: false });
    await put('lobby/devA', { k: 'bye', from: 'devA', id: 'devA' });
    await put('cfg', { k: 'cfg', from: 'devX', cfg: { edition: 'klassik' } });
    await put('start', { k: 'start', from: 'devX', host: 'devX', game: 'wizard', gameId: 'evil', roster: [{ id: 'devB', name: 'Ben' }], v: 'zst-3.0.0' });
    evil.publish(topic + '/lobby/devA', '', { retain: true });
    evil.publish(topic + '/x', await seal(key, { k: 'x', from: 'devA', data: 'ohne' }));
    await pause(300);
    assert.deepEqual(got, []);
    assert.equal(B.lobby.find((e) => e.id === 'devA').name, 'Anna');
    assert.equal(B.startMsg, null);
    assert.notEqual(B.cfg.edition, 'klassik');
    assert.equal(B.adminId, 'devA');
    A.sendGame({ hallo: 1 });
    A.sendTo('devB', { nur: 'du' });
    await waitFor(() => got.length === 2, 3000, 'echte Nachrichten');
    assert.deepEqual(got, [{ from: 'devA', data: { hallo: 1 }, priv: false }, { from: 'devA', data: { nur: 'du' }, priv: true }]);
  } finally {
    evil.end(true); A.close(); B.close(); await b.close();
  }
});

test('Spielleiter lädt neu: die Partie geht mit denselben Karten weiter', async () => {
  const b = await startBroker();
  const store = memStore();
  let A = new RoomClient({ ...opts(b.url, 'devA', 'Anna'), store, joinTs: 5 });
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    A.addBot();
    await waitFor(() => B.lobby.length === 3, 5000, 'bot');
    autoplay(A); autoplay(B);
    A.startGame();
    await waitFor(() => A.host && A.host.log.length > 25, 20000, 'Fortschritt');
    A.close();
    const mark = B.game.state.actionCount;
    A = new RoomClient({ ...opts(b.url, 'devA', 'Anna'), store, joinTs: 5 });
    await A.connect();
    autoplay(A);
    await waitFor(() => A.host && B.game.state.actionCount > mark + 40, 20000, 'weiter');
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('Raum für alle Spiele: Spiel wechseln, starten, beenden; Spielerzahl je Spiel', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.lobby.length === 2 && B.lobby.length === 2, 5000, 'lobby');
    A.setGame('kurve');
    A.setGameCfg('kurve', { runden: 5 });
    await waitFor(() => B.gameId === 'kurve' && B.gameCfg('kurve').runden === 5, 3000, 'Spiel');
    assert.equal(A.addBot(), false, 'ohne Computer');
    assert.equal(A.startGame(), true);
    await waitFor(() => B.match, 3000, 'Start');
    assert.equal(B.match.game, 'kurve');
    assert.equal(B.match.host, 'devA');
    assert.equal(B.match.cfg.runden, 5);
    assert.equal(B.game, null);
    A.saveMatch({ x: 1 });
    assert.equal(B.stopGame(), false);
    A.stopGame();
    await waitFor(() => !B.match, 3000, 'zurück');
    A.setGame('uno');
    for (let i = 0; i < 20; i++) A.addBot('mittel');
    assert.equal(A.lobby.length, 16);
    assert.equal(new Set(A.lobby.map((e) => e.name)).size, 16);
    A.startGame();
    await waitFor(() => B.match && B.match.game === 'uno', 3000, 'Uno');
    assert.equal(B.match.roster.length, 16);
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('Sicherheit: Mit einer erfundenen Beitrittszeit wird niemand Spielleiter; wer mit nachgehender Uhr beitritt, auch nicht', async () => {
  const b = await startBroker();
  const A = new RoomClient({ ...opts(b.url, 'devA', 'Anna'), settleMs: 300 });
  const B = new RoomClient({ ...opts(b.url, 'devB', 'Ben'), settleMs: 300 });
  const C = new RoomClient({ ...opts(b.url, 'devC', 'Cleo'), joinTs: 1 }); // umgebaute App
  const D = new RoomClient({ ...opts(b.url, 'devD', 'Dora'), joinTs: Date.now() - 600000, joining: true }); // Uhr geht nach
  try {
    await A.connect(); await B.connect();
    await waitFor(() => A.settled && B.settled && B.lobby.length === 2, 5000, 'lobby');
    await D.connect();
    await waitFor(() => [A, B, D].every((r) => r.lobby.length === 3), 5000, 'Dora');
    await waitFor(() => D.adminId === 'devA' && A.adminId === 'devA' && B.adminId === 'devA', 3000, 'Anna leitet');
    await C.connect();
    await waitFor(() => A.lobby.length === 4 && B.lobby.length === 4, 5000, 'Cleo');
    assert.equal(A.adminId, 'devA');
    assert.equal(B.adminId, 'devA');
  } finally {
    for (const r of [A, B, C, D]) r.close();
    await b.close();
  }
});
