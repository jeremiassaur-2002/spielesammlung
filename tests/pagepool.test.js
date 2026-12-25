import test from 'node:test';
import assert from 'node:assert/strict';
import { PagePool } from '../src/pagepool.js';
import { RoomClient } from '../src/room.js';

// Nachbau der Seite: jeder hört alle, höchstens 4096 Bytes je Sendung, ein Teil geht verloren.
function pages(loss = 0) {
  const all = [];
  return () => {
    const me = { fns: new Map(), peer: 'p' + all.length };
    all.push(me);
    return {
      on(t, f) { me.fns.set(t, f); return () => me.fns.delete(t); },
      async emit(t, data) {
        const text = JSON.stringify(data);
        assert.ok(text.length <= 4096, 'zu groß');
        for (const x of all) if (x === me || Math.random() >= loss) setTimeout(() => { const f = x.fns.get(t); if (f) f({ peer: me.peer, sameTab: x === me, data: JSON.parse(text) }); }, 1);
      },
    };
  };
}
// Verlorenes wiederholt die Seite erst nach 8 s, deshalb deutlich länger warten.
const wait = async (fn, ms = 20000) => { const t0 = Date.now(); while (!fn()) { assert.ok(Date.now() - t0 < ms, 'zu lange'); await new Promise((r) => setTimeout(r, 10)); } };

test('Testfassung: große Nachrichten kommen in Stücken an, Neue bekommen Aufgehobenes', async () => {
  const page = pages();
  const got = [];
  const a = new PagePool(page(), 'zst/a', { onMessage() {} });
  a.connect();
  a.publish('zst/a/start', 'x'.repeat(20000), true);
  await new Promise((r) => setTimeout(r, 600));
  const b = new PagePool(page(), 'zst/a', { onMessage: (t, p) => got.push([t, p.length]) });
  b.subscribe('zst/a/start');
  b.connect();
  await wait(() => got.length > 0);
  assert.deepEqual(got[0], ['zst/a/start', 20000]);
  a.close(); b.close();
});

test('Testfassung: zwei Geräte über die Seite, Raum, Start und Karten, auch mit Verlusten', async () => {
  const page = pages(0.05);
  const mk = (id, name) => { const p = page(); return new RoomClient({ code: 'TEST7', deviceId: id, name, brokers: [], solo: true, makePool: (o) => new PagePool(p, o.scope, o), hbMs: 200, offlineMs: 1500, syncDelayMs: 300 }); };
  const A = mk('devA', 'Anna'); const B = mk('devB', 'Ben');
  try {
    await A.connect();
    assert.equal(A.alone, true);
    await B.connect();
    await wait(() => A.lobby.length === 2 && B.lobby.length === 2);
    assert.equal(A.alone, false);
    A.addBot();
    await wait(() => A.lobby.length === 3);
    A.startGame();
    await wait(() => B.game && B.game.state.hands[B.game.mySeat].length === 1);
  } finally { A.close(); B.close(); }
});
