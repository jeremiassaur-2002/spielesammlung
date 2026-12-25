import test from 'node:test';
import assert from 'node:assert/strict';
import { rules } from '../src/rotz/rules.js';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { duel, playGame } from '../tools/rotz-levels.mjs';

test('Computer: in jeder Besetzung und Einstellung nur gültige Züge', () => {
  const rnd = makeDice(makeRng(5));
  for (let n = 3; n <= 6; n++) for (const cfg of [{}, { d: false }, { h: false, rounds: 4 }, { rounds: 2, pick: 'zufall' }]) for (let g = 0; g < 6; g++) playGame(Array.from({ length: n }, (_, i) => ['leicht', 'mittel', 'schwer'][(i + g) % 3]), cfg, rnd);
});

for (const [a, b, n] of [['mittel', 'leicht', 4], ['schwer', 'mittel', 4], ['schwer', 'mittel', 3]]) test(`Computer: ${a} ist stärker als ${b} (zu ${n})`, () => {
  const x = duel(a, b, n, 500, {}, makeDice(makeRng(11)));
  assert.ok(x.win > x.fair + 0.04, `${x.win} statt ${x.fair}`);
});

// Drei Handys mit nachgebautem Netz: Spielleiter, zwei Mitspieler, dazu ein Computer.
function table() {
  const rooms = new Map(); const log = [];
  const room = (id) => {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => { const text = JSON.stringify(data); log.push({ from: id, to, text, priv }); setTimeout(() => { const x = rooms.get(to); if (x) for (const f of [...x.game]) f({ from: id, data: JSON.parse(text), priv }); }, 0); };
    rooms.set(id, subs);
    return { on: (e, f) => { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: () => true, sendGame: (o) => { for (const k of rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
  };
  const roster = ['h0', 'h1', 'h2', 'b3'].map((id, i) => ({ id, name: id, bot: i === 3, lvl: 'schwer' }));
  let saved = null; const views = []; const errs = [];
  const ctx = (id) => ({ room: room(id), me: id, host: 'h0', isHost: id === 'h0', roster, gameId: 'g', cfg: { rounds: 2 }, save: (x) => { saved = JSON.stringify(x); }, load: () => JSON.parse(saved) });
  const h = (i) => ({ onView: (v, m) => { views[i] = { v, m }; }, onStatus: (x) => { if (x.err) errs.push(x.err); } });
  const open = () => new Host(ctx('h0'), rules, h(0), { delay: 0, refill: 1, pulse: 60, rnd: makeDice(makeRng(4)) });
  const all = [open(), new Client(ctx('h1'), rules, h(1), { resend: 40, ask: 20 }), new Client(ctx('h2'), rules, h(2), { resend: 40, ask: 20 })];
  return { all, views, errs, log, open, stop: () => all.forEach((x) => x.stop()) };
}

test('Partie auf drei Handys: läuft bis zum Ende, übersteht ein Neuladen, verrät keine fremden Karten', async () => {
  const T = table(); const rnd = makeDice(makeRng(8)); let n = 0;
  try {
    const end = Date.now() + 40000;
    while (!T.views[0] || T.views[0].v.phase !== 'aus') {
      assert.ok(Date.now() < end, 'hängt in ' + (T.views[0] && T.views[0].v.phase));
      for (let i = 0; i < 3; i++) {
        const x = T.views[i];
        if (x && !T.all[i].busy && rules.turn({ ...x.v, bots: [] }).includes(i)) T.all[i].act(rules.bot(x.v, 'mittel', rnd));
      }
      if (++n === 40) { const s = JSON.stringify(T.all[0].s); T.all[0].stop(); T.all[0] = T.open(); assert.equal(JSON.stringify(T.all[0].s), s); }
      await new Promise((r) => { setTimeout(r, 1); });
    }
    assert.ok(T.log.length > 100);
    for (const x of T.log.filter((l) => l.from === 'h0')) {
      const d = JSON.parse(x.text);
      if (d.k !== 'v') { assert.ok(!x.text.includes('hand')); continue; }
      assert.equal(x.priv, true);
      assert.equal(d.v.me, Number(x.to[1]));
      assert.ok(!('hands' in d.v) && !('deck' in d.v) && !('events' in d.v));
    }
  } finally { T.stop(); }
});
