import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, slotFor } from '../src/game.js';
import { runSliced, think } from '../src/ai/think.js';
import { ultraAction } from '../src/ai/ultra.js';
import { xUltraAction } from '../src/ai/xultra.js';
import { RoomClient } from '../src/room.js';

const P = (n, lvl) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl }));

test('runSliced: gibt zwischendurch die Kontrolle ab und liefert das Ergebnis des Generators', async () => {
  function* g() { for (let i = 0; i < 50; i++) yield; return 42; }
  let t = 0; let defers = 0;
  const r = await runSliced(g(), { sliceMs: 5, now: () => (t += 1), defer: (f) => { defers++; f(); } });
  assert.equal(r, 42);
  assert.ok(defers >= 8, 'abgegeben: ' + defers);
});

test('runSliced: ein Fehler im Generator kommt als Ablehnung an', async () => {
  function* g() { yield; throw new Error('kaputt'); }
  await assert.rejects(runSliced(g(), {}), /kaputt/);
});

test('think ohne Worker (Node): ohne Frist derselbe Zug wie ultraAction, in Wizard und Extreme', async () => {
  let s = createGame({ seed: 31, players: P(4, 'ultra'), options: {} });
  for (let k = 0; k < 6; k++) {
    const L = legal(s); const seat = L.multi ? L.multi[0] : L.seat;
    const a = await think(s, seat, { budgetMs: Infinity });
    assert.deepEqual(a, ultraAction(s, seat));
    s = applyAction(s, a);
  }
  let x = createGame({ seed: 32, players: P(4, 'ultra'), options: { game: 'extreme' } });
  for (let k = 0; k < 3; k++) {
    const seat = legal(x).seat;
    const a = await think(x, seat, { budgetMs: Infinity });
    assert.deepEqual(a, xUltraAction(x, seat));
    x = applyAction(x, a);
  }
});

test('think: Frist 0 → trotzdem ein gültiger Zug', async () => {
  let s = createGame({ seed: 33, players: P(5, 'ultra'), options: {} });
  for (let k = 0; k < 12; k++) {
    const L = legal(s); const seat = L.multi ? L.multi[0] : L.seat;
    s = applyAction(s, await think(s, seat, { budgetMs: 0 }));
  }
});

// Raum ohne Netz: nur die Computer-Steuerung (driveBots) mit einer festen Partie.
function offlineRoom(state, opts = {}) {
  const rc = new RoomClient({ code: 'TEST7', deviceId: 'devA', name: 'Anna', brokers: [], botDelay: [5, 10], thinkMs: 60, ...opts });
  const published = [];
  rc.startMsg = { host: 'devA', gameId: 'g1', roster: state.players.map((p) => ({ ...p })) };
  rc.host = { state, waiting: () => false };
  rc.hostOffer = (slot, a) => published.push({ slot, a });
  return { rc, published };
}
const settle = (ms) => new Promise((r) => setTimeout(r, ms));

test('Raum: Ultra-Computer rechnet im Hintergrund und veröffentlicht genau einen gültigen Zug', async () => {
  const s = createGame({ seed: 34, players: P(4, 'ultra'), options: {} });
  const { rc, published } = offlineRoom(s);
  const seat = legal(s).seat;
  rc.driveBots(); rc.driveBots();
  await settle(400);
  assert.equal(published.length, 1);
  assert.equal(published[0].slot, slotFor(s, seat));
  applyAction(s, published[0].a);
  rc.close();
});

test('Raum: Ergebnis kommt nach einem Zustandswechsel oder einer neuen Partie an → wird verworfen', async () => {
  const s = createGame({ seed: 35, players: P(4, 'ultra'), options: {} });
  const seat = legal(s).seat;
  const moved = applyAction(s, ultraAction(s, seat));
  const a = offlineRoom(s, { thinkMs: 150 });
  a.rc.driveBots();
  a.rc.host = { ...a.rc.host, state: moved };
  const b = offlineRoom(s, { thinkMs: 150 });
  b.rc.driveBots();
  b.rc.startMsg = { ...b.rc.startMsg, gameId: 'g2' };
  await settle(500);
  assert.deepEqual(a.published.filter((p) => p.slot === slotFor(s, seat) && p.a.seat === seat), []);
  assert.deepEqual(b.published, []);
  a.rc.close(); b.rc.close();
});
