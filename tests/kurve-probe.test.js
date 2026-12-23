import test from 'node:test';
import assert from 'node:assert/strict';
import { Probe, probeRoster, steer } from '../src/kurve/probe.js';
import { Session } from '../src/kurve/session.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

test('Testfassung: allein im Raum gibt es drei simulierte Mitspieler dazu', () => {
  const r = probeRoster([{ id: 'ich', name: 'Jeremias' }]);
  assert.equal(r.length, 4);
  assert.ok(r.slice(1).every((p) => p.name.startsWith('Test-')));
});

test('Testfassung: Partie läuft ohne Netz über mehrere Runden bis zum Sieg', () => {
  let t = 0; const rnd = seeded(7), now = () => t;
  let probe;
  const me = new Session({ gameId: 'g', n: 4, me: 0, cfg: {}, isHost: () => true, hostSeat: () => 0, now, rnd });
  probe = new Probe({ n: 4, me: 0, gameId: 'g', cfg: {}, onPacket: (i, m) => me.receive(i, m), now, rnd });
  const step = () => { t += 1000 / 60; me.host(t); steer(me); me.tick(); probe.tick(); if (probe.t % 2 === 0) for (const i of [1, 2, 3]) probe.send(i, me.pack([i])); };
  const lengths = [];
  for (let i = 0; i < 400000 && me.phase !== 'over'; i++) {
    if (['ready', 'end'].includes(me.phase)) { if (me.T) lengths.push(me.T); me.next(); }
    step();
  }
  assert.equal(me.phase, 'over');
  const avg = lengths.reduce((a, b) => a + b) / lengths.length / 60;
  assert.ok(avg > 4 && avg < 90, 'Runden dauern im Schnitt ' + avg.toFixed(1) + ' s');
  assert.ok(me.S.sc.filter((p) => p > 5).length >= 2, 'alle haben eine Chance: ' + me.S.sc);
});
