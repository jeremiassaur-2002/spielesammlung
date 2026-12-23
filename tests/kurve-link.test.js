import test from 'node:test';
import assert from 'node:assert/strict';
import { Link } from '../src/kurve/link.js';
import { settings } from '../src/kurve/settings.js';
import { POWER_IDS } from '../src/kurve/rules.js';

const roster = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
function setup(me, direct = true, hub = 0) {
  const out = { made: 0, got: [], signals: [], cast: [] };
  let handler = null;
  class RTC {
    constructor() { out.made++; this.iceGatheringState = 'complete'; this.signalingState = 'stable'; }
    createDataChannel() { return { readyState: 'connecting', close() {} }; }
    async createOffer() { return { type: 'offer', sdp: 'o' }; }
    async createAnswer() { return { type: 'answer', sdp: 'w' }; }
    async setLocalDescription(d) { this.localDescription = d; }
    async setRemoteDescription(d) { this.remote = d; }
    addEventListener() {}
    close() {}
  }
  const room = { isOnline: () => true, on: (_, f) => { handler = f; return () => { handler = null; }; }, sendTo: (id, m) => out.signals.push([id, m]), sendGame: (m) => out.cast.push(m) };
  out.link = new Link({ room, roster, me, gameId: 'g', hub: () => hub, direct, RTC, onPacket: (i, m) => out.got.push([i, m]) });
  out.in = (from, data, priv = true) => handler && handler({ from, data, priv });
  return out;
}
const tick = () => new Promise((r) => setTimeout(r, 5));
const offer = (x = {}) => ({ rtc: { g: 'g', sid: 's1', sdp: { type: 'offer', sdp: 'x' }, ...x } });

test('der kleinere Platz bietet an, der größere antwortet nur dem Absender', async () => {
  const a = setup(0); await tick();
  assert.deepEqual(a.signals.map((s) => [s[0], s[1].rtc.sdp.type]), [['b', 'offer'], ['c', 'offer']]);
  a.link.close();
  const b = setup(1); await tick();
  assert.equal(b.made, 0, 'Mitspieler verbinden sich nicht untereinander');
  b.link.close();
  const c = setup(2); await tick();
  assert.equal(c.made, 0);
  c.in('a', offer()); await tick();
  assert.deepEqual(c.signals.map((s) => [s[0], s[1].rtc.sdp.type]), [['a', 'answer']]);
  c.link.close();
});

test('unerlaubte Verbindungswünsche bleiben ohne Wirkung', async () => {
  const c = setup(1);
  await tick();
  const before = c.made;
  c.in('a', offer(), false);                                  // nicht nur an mich gerichtet
  c.in('fremd', offer());                                     // spielt nicht mit
  c.in('c', offer());                                         // falsche Richtung
  const d = setup(2, true, 0); d.in('b', offer()); await tick(); assert.equal(d.made, 0, 'nur der Spielleiter'); d.link.close();
  c.in('a', offer({ g: 'anderes' }));
  c.in('a', offer({ sid: 5 }));
  c.in('a', offer({ sdp: { type: 'rollback', sdp: 'x' } }));
  c.in('a', offer({ sdp: { type: 'offer', sdp: 'x'.repeat(30000) } }));
  c.in('a', offer({ sdp: 'text' }));
  await tick();
  assert.equal(c.made, before);
  for (let i = 0; i < 50; i++) c.in('a', offer({ sid: 'n' + i })); // Flut
  await tick();
  assert.equal(c.made, before + 1);
  c.link.close();
});

test('abgeschaltet: keine direkte Verbindung, Pakete laufen über den Raum', async () => {
  const c = setup(1, false);
  c.in('a', offer()); await tick();
  assert.equal(c.made, 0);
  c.in('a', { kv: { x: 1 } }, false);
  c.in('b', { kv: { x: 2 } }, false); // eigenes Echo
  assert.deepEqual(c.got, [[0, { x: 1 }]]);
  c.link.sendRoom({ y: 1 });
  assert.deepEqual(c.cast, [{ kv: { y: 1 } }]);
  c.link.close();
  assert.equal(c.link.send(0, {}), false);
});

test('Einstellungen: Kurztext und Spielerzahl', () => {
  assert.deepEqual(settings.chips({}), ['Alle Powerups', '10 Punkte je Gegner', 'Handys direkt verbunden']);
  assert.equal(settings.chips({ off: POWER_IDS, direct: false })[0], 'Ohne Powerups');
  assert.equal(settings.problems({}, 1).length, 1);
  assert.equal(settings.problems({}, 7).length, 1);
  assert.equal(settings.problems({}, 2).length, 0);
});
