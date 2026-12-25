import test from 'node:test';
import assert from 'node:assert/strict';
import { rules } from '../src/schummler/rules.js';
import { chooseDoubt, chooseMove, hyper, lieChance, surelyLie } from '../src/schummler/bots.js';
import { Host, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

// Spielt Runden nur unter Computern und liefert die Punkte je Runde.
function run(levels, rounds, { cfg = {}, seed = 1 } = {}) {
  const rnd = makeDice(makeRng(seed));
  const s = rules.create({ players: levels.map((lvl, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl })), cfg, rnd });
  const sum = levels.map(() => 0); let plays = 0;
  const count = () => s.hands.flat().length + s.pile.reduce((x, p) => x + p.cards.length, 0) + 4 * s.gone.length;
  for (let done = 0; done < rounds;) {
    assert.equal(count(), s.deck, 'keine Karte geht verloren');
    assert.ok(plays < 1500, 'Runde endet nicht');
    const w = rules.turn(s);
    if (w.length) { rules.act(s, w[0], rules.bot(JSON.parse(JSON.stringify(rules.view(s, w[0]))), levels[w[0]], rnd), rnd); plays++; continue; }
    const r = s.wait ? levels.map((l, i) => ({ i, x: rules.react(s, i, l, rnd) })).filter((y) => y.x).sort((a, b) => a.x.ms - b.x.ms)[0] : null;
    if (r) { rules.act(s, r.i, r.x.a, rnd); continue; }
    if (s.phase === 'ende') { done++; plays = 0; s.gain.forEach((g, i) => { sum[i] += g; }); }
    rules.act(s, -1, { t: 'weiter' }, rnd);
  }
  return sum.map((x) => x / rounds);
}
const pair = (r) => r[0] + r[2] - r[1] - r[3];

test('Computer: spielen in jeder Besetzung und Einstellung nur gültige Züge, jede Runde endet', () => {
  for (let n = 3; n <= 8; n++) for (const doubt of ['naechster', 'jeder']) for (const end of ['erster', 'letzter']) for (const four of [true, false]) for (const deck of [32, 52]) {
    run(Array.from({ length: n }, (_, i) => ['leicht', 'mittel', 'schwer'][i % 3]), 3, { cfg: { doubt, end, four, deck }, seed: n });
  }
});

test('Computer: mittel ist stärker als leicht, schwer stärker als mittel', () => {
  for (const [a, b, d] of [['mittel', 'leicht', 0.25], ['schwer', 'mittel', 0.1]]) for (const doubt of ['naechster', 'jeder']) {
    const first = pair(run([a, b, a, b], 500, { cfg: { doubt, end: 'erster' }, seed: 5 }));
    const left = -pair(run([a, b, a, b], 500, { cfg: { doubt, end: 'letzter' }, seed: 6 }));
    assert.ok(first > d && left > d * 0.5, `${a} gegen ${b}, ${doubt}: ${first.toFixed(2)} ${left.toFixed(2)}`);
  }
});

const view = (o) => ({ me: 0, n: 3, deck: 32, cfg: { doubt: 'naechster' }, can: true, closing: false, gone: [], turn: 0, counts: [5, 9, 9], rank: '7', no: 3, hand: ['h7', 'k7', 'pA', 'hB', 'kK'], pile: [{ seat: 2, k: 1 }], know: {}, ...o });

test('Computer: rechnet Lügen aus, ohne verdeckte Karten zu kennen', () => {
  let p = 0; for (let j = 0; j <= 3; j++) p += hyper(j, 3, 8, 20);
  assert.ok(Math.abs(p - 1) < 1e-9);
  assert.ok(Math.abs(hyper(1, 1, 5, 20) - 0.25) < 1e-9);
  assert.ok(surelyLie(view({ pile: [{ seat: 2, k: 3 }] })));
  assert.equal(lieChance(view({ pile: [{ seat: 2, k: 3 }] })), 1);
  assert.ok(lieChance(view({ hand: ['pA'] })) < lieChance(view({})), 'je weniger ich habe, desto glaubhafter');
  const seen = (h, d = 0) => lieChance(view({ pile: [{ seat: 1, k: 1 }, { seat: 2, k: 1 }], know: { p7: { h, d } } }));
  assert.ok(seen(2, 1) < 0.2, 'hat die Sieben nehmen müssen');
  assert.ok(seen(1) > seen(2, 1));
  const rnd = makeDice(makeRng(2));
  assert.equal(chooseDoubt(view({ closing: true }), 'schwer', rnd), true);
  assert.equal(chooseDoubt(view({ can: false }), 'schwer', rnd), false);
  assert.deepEqual(chooseMove(view({ pile: [{ seat: 2, k: 4 }] }), 'mittel', rnd), { t: 'zweifel', no: 3 });
  const end = chooseMove(view({ pile: [], rank: null, hand: ['h9', 'k9'] }), 'leicht', rnd);
  assert.deepEqual(end, { t: 'leg', rank: '9', cards: ['h9', 'k9'] });
});

test('Partie mit Spielleitung: läuft allein bis zum Ende, Neuladen inklusive', async () => {
  const roster = ['h0', 'b1', 'b2', 'b3'].map((id, i) => ({ id, name: id, bot: i > 0, lvl: ['', 'leicht', 'mittel', 'schwer'][i] }));
  for (const doubt of ['naechster', 'jeder']) {
    let saved = null; let view0 = null;
    const room = { on: () => () => {}, sendGame() {}, sendTo() {}, isOnline: () => true };
    const ctx = { room, me: 'h0', host: 'h0', isHost: true, roster, gameId: 'g', cfg: { rounds: 3, doubt }, save: (x) => { saved = JSON.stringify(x); }, load: () => JSON.parse(saved) };
    const open = () => new Host(ctx, rules, { onView: (v) => { view0 = v; } }, { delay: 0.001, rnd: makeDice(makeRng(4)) });
    let host = open(); let n = 0; const end = Date.now() + 20000;
    while (view0.phase !== 'aus') {
      assert.ok(Date.now() < end, 'hängt in ' + view0.phase);
      if (rules.turn(host.s).includes(0)) host.act(rules.bot(view0, 'mittel', host.rnd));
      if (++n === 60) { const s = JSON.stringify(host.s); host.stop(); host = open(); assert.equal(JSON.stringify(host.s), s); }
      await new Promise((r) => { setTimeout(r, 0); });
    }
    host.stop();
    assert.equal(view0.round, 3);
    assert.equal(view0.points.reduce((a, b) => a + b), 3);
  }
});
