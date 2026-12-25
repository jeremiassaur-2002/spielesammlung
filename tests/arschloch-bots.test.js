import test from 'node:test';
import assert from 'node:assert/strict';
import { rules } from '../src/arschloch/rules.js';
import { byRule, moves } from '../src/arschloch/bots.js';
import { Host, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const H = (o) => { const h = new Int8Array(14); for (const [p, k] of Object.entries(o)) h[p] = k; return h; };
async function run(levels, rounds, { cfg = {}, seed = 1, samples = 60 } = {}) {
  const rnd = makeDice(makeRng(seed));
  const s = rules.create({ players: levels.map((lvl, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl })), cfg, rnd });
  const sum = levels.map(() => 0);
  for (let done = 0; done < rounds;) {
    const w = rules.turn(s);
    if (w.length) rules.act(s, w[0], await rules.bot(JSON.parse(JSON.stringify(rules.view(s, w[0]))), levels[w[0]], rnd, { samples, ms: 1e9 }), rnd);
    else {
      if (s.phase === 'ende') { done++; s.gain.forEach((g, i) => { sum[i] += g; }); }
      rules.act(s, -1, { t: 'weiter' }, rnd);
      assert.equal(s.hands.flat().length + s.seen.length, s.deck, 'keine Karte geht verloren');
    }
  }
  return sum.map((x) => x / rounds);
}
const avg = (sum, levels, l) => { const x = sum.filter((_, i) => levels[i] === l); return x.reduce((a, b) => a + b, 0) / x.length; };

test('Computer: spielen in jeder Besetzung und Einstellung nur gültige Züge', async () => {
  for (let n = 3; n <= 8; n++) for (const cfg of [{}, { equal: true, two: true }, { again: true, equal: true, start: 'koenig' }, { deck: 32, again: true }, { deck: 52 }]) {
    await run(Array.from({ length: n }, (_, i) => ['leicht', 'mittel', 'schwer'][i % 3]), 2, { cfg, seed: n, samples: 20 });
  }
});

test('Computer: mittel ist stärker als leicht', async () => {
  const l = ['mittel', 'leicht', 'mittel', 'leicht'];
  const r = await run(l, 500);
  assert.ok(avg(r, l, 'mittel') > avg(r, l, 'leicht') + 0.8, r.join());
});

test('Computer: schwer ist stärker als mittel', async () => {
  const l = ['schwer', 'mittel', 'schwer', 'mittel'];
  const r = (await Promise.all([1, 2, 3].map((seed) => run(l, 40, { seed })))).reduce((a, b) => a.map((x, i) => x + b[i] / 3), [0, 0, 0, 0]);
  assert.ok(avg(r, l, 'schwer') > avg(r, l, 'mittel') + 0.2, r.join());
});

test('Computer mittel: kommt niedrig heraus, bedient knapp, hält die Bombe zurück', () => {
  assert.deepEqual(byRule(H({ 5: 2, 7: 1, 12: 1 }), null, 8), [5, 2]);
  assert.deepEqual(byRule(H({ 5: 2, 7: 1, 9: 1, 12: 1 }), { p: 6, k: 1 }, 8), [7, 1]);
  assert.equal(byRule(H({ 5: 4, 7: 2, 9: 2, 12: 1 }), { p: 12, k: 2 }, 8), null);
  assert.deepEqual(byRule(H({ 5: 4, 7: 2, 9: 2, 12: 1 }), { p: 12, k: 2 }, 2), [5, 4]);
  assert.deepEqual(byRule(H({ 5: 1, 6: 2, 12: 1 }), null, 1), [6, 2]);
  assert.equal(moves(H({ 5: 4 }), { p: 3, k: 2 }).length, 2);
});

test('Partie mit Spielleitung: Computer spielen von allein bis zum Ende der letzten Runde, Neuladen inklusive', async () => {
  const roster = ['h0', 'b1', 'b2', 'b3'].map((id, i) => ({ id, name: id, bot: i > 0, lvl: 'mittel' }));
  let saved = null; let view = null;
  const room = { on: () => () => {}, sendGame() {}, sendTo() {}, isOnline: () => true };
  const ctx = { room, me: 'h0', host: 'h0', isHost: true, roster, gameId: 'g', cfg: { rounds: 5 }, save: (x) => { saved = JSON.stringify(x); }, load: () => JSON.parse(saved) };
  const open = () => new Host(ctx, rules, { onView: (v) => { view = v; } }, { delay: 0, rnd: makeDice(makeRng(4)) });
  let host = open(); let n = 0;
  const end = Date.now() + 20000;
  while (view.phase !== 'aus') {
    assert.ok(Date.now() < end, 'hängt in ' + view.phase);
    if (rules.turn(host.s).includes(0)) host.act(await rules.bot(view, 'mittel', host.rnd));
    if (++n === 60) { const s = JSON.stringify(host.s); host.stop(); host = open(); assert.equal(JSON.stringify(host.s), s); }
    await new Promise((r) => { setTimeout(r, 0); });
  }
  host.stop();
  assert.equal(view.round, 5);
  assert.equal(view.points.reduce((a, b) => a + b), 0);
});
