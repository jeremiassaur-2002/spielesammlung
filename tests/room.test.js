import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import aedesFactory from 'aedes';
import { WebSocketServer, createWebSocketStream } from 'ws';
import mqtt from 'mqtt';
import { createGame, applyAction, legal, slotFor } from '../src/engine.js';
import { botAction } from '../src/bot.js';
import { GameSync, RoomClient } from '../src/room.js';

const START = (n, bots = []) => ({
  gameId: 'g1', seed: 4242, v: 'zst-1.0.0', ts: 1,
  roster: Array.from({ length: n }, (_, i) => ({ id: 'dev' + i, name: 'P' + i, bot: bots.includes(i) })),
});

test('GameSync applies actions in slot order and buffers future slots', () => {
  const st = START(3);
  const ref = createGame({ seed: st.seed, players: st.roster });
  const a0 = botAction(ref, legal(ref).seat);
  const s1 = applyAction(ref, a0);
  const a1 = botAction(s1, legal(s1).seat);
  const g = new GameSync(st);
  assert.equal(g.ingest(1, a1, 'devX'), false, 'future slot only buffered');
  assert.equal(g.log.length, 0);
  assert.equal(g.ingest(0, a0, 'devY'), true);
  assert.equal(g.log.length, 2);
  assert.equal(g.ingest(0, a0, 'devY'), false, 'duplicate ignored');
});

test('GameSync: an action by the seat owner beats a takeover action for the same slot, in any arrival order', () => {
  const st = START(3);
  const ref = createGame({ seed: st.seed, players: st.roster });
  const L = legal(ref);
  const owner = st.roster[L.seat].id;
  // two different legal actions for the same slot
  let alt;
  if (L.phase === 'bid') alt = [{ t: 'bid', seat: L.seat, n: 0 }, { t: 'bid', seat: L.seat, n: 1 }].filter((a) => a.n !== L.bid.forbidden);
  else alt = [{ t: 'trump', seat: L.seat, suit: 'b' }, { t: 'trump', seat: L.seat, suit: 'r' }];
  const [mine, other] = [alt[0], alt[alt.length - 1]];
  assert.notDeepEqual(mine, other);
  const g1 = new GameSync(st); g1.ingest(0, other, 'devHelper'); g1.ingest(0, mine, owner);
  const g2 = new GameSync(st); g2.ingest(0, mine, owner); g2.ingest(0, other, 'devHelper');
  assert.deepEqual(g1.log[0], mine);
  assert.deepEqual(g2.log[0], mine);
  assert.deepEqual(g1.state, g2.state);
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
    assert.deepEqual(A.game.state, B.game.state);
    assert.equal(A.game.state.history.length, 15);
  } finally {
    A.close(); B.close(); await b.close();
  }
});

test('online: a player who drops out is covered by the computer and catches up after rejoining', async () => {
  const b = await startBroker();
  const A = new RoomClient(opts(b.url, 'devA', 'Anna'));
  const B = new RoomClient(opts(b.url, 'devB', 'Ben'));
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
    B2 = new RoomClient(opts(b.url, 'devB', 'Ben'));
    await B2.connect();
    await waitFor(() => B2.game && B2.game.state.actionCount >= A.game.state.actionCount - 1, 10000, 'B2 caught up');
    await waitFor(() => !A.takeover[bSeat], 5000, 'takeover cleared after return');
    autoplay(B2);
    await waitFor(() => A.game.state.phase === 'over' && B2.game.state.phase === 'over', 60000, 'game over');
    assert.deepEqual(A.game.state, B2.game.state);
  } finally {
    A.close(); B.close(); if (B2) B2.close(); await b.close();
  }
});

test('online: a player whose app is in the background stops driving the computer players', async () => {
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
    assert.equal(A.amDriver(), true);
    assert.equal(B.amDriver(), false);
    A.setAway(true);
    await waitFor(() => B.amDriver() && !A.amDriver(), 3000, 'driver handover');
    assert.equal(A.isOnline('devA'), true, 'away still counts as online');
    assert.equal(B.isAway('devA'), true);
    const aSeat = A.game.mySeat;
    B.setTakeover(aSeat, true);
    await waitFor(() => A.takeover[aSeat] === true, 3000, 'takeover reaches A');
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(B.takeover[aSeat], true, 'away player keeps the computer stand-in');
    A.setAway(false);
    await waitFor(() => A.amDriver() && !B.amDriver(), 3000, 'driver back');
    await waitFor(() => !B.takeover[aSeat], 3000, 'stand-in ends when A is back');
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
    assert.deepEqual(A.game.state, B.game.state);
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
    await waitFor(() => A.game.log.some((a, i) => a.seat === bSeat && a.auto === true && A.game.state.actionCount > i), 20000, 'computer plays for B');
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
    A.handle({ k: 'lobby', id: 'bot-alt', name: 'Alt', joinTs: 1, bot: true, ts: Date.now() });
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
    B.handle({ k: 'say', id: 'devA', g: 'zzzz', txt: 'alte Partie' });
    B.handle({ k: 'say', id: 'devX', g: A.game.gameId, txt: 'fremd' });
    B.handle({ k: 'say', id: A.game.roster.find((p) => p.bot).id, g: A.game.gameId, txt: 'Computer' });
    assert.equal(gotB.length, 2, 'fremde Partie, Unbekannte und Computer werden verworfen');
    for (let i = 0; i < 7; i++) B.handle({ k: 'say', id: 'devA', g: A.game.gameId, txt: 'Flut ' + i });
    assert.equal(gotB.length, 6, 'höchstens 6 je 10 s');
  } finally {
    A.close(); B.close(); await b1.close(); await b2.close();
  }
});
