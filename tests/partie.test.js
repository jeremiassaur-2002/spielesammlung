import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, RuleError, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

// Mini-Spiel: Jeder hat geheime Karten und legt reihum eine ab, wer zuerst leer ist, gewinnt. 'ruf' geht immer.
const rules = {
  create: ({ players, rnd }) => { const d = rnd.shuffle(Array.from({ length: players.length * 6 }, (_, i) => i)); return { hands: players.map((_, i) => d.slice(i * 6, i * 6 + 6)), turn: 0, pile: [], calls: 0 }; },
  act(s, seat, a) {
    if (a.t === 'ruf') { s.calls++; return; }
    if (a.t !== 'leg') throw new RuleError('Unbekannt');
    if (seat !== s.turn) throw new RuleError('Du bist nicht dran');
    const i = s.hands[seat].indexOf(a.card);
    if (i < 0) throw new RuleError('Karte fehlt');
    s.pile.push(s.hands[seat].splice(i, 1)[0]);
    s.turn = (s.turn + 1) % s.hands.length;
  },
  view: (s, seat) => ({ hand: seat === null ? [] : s.hands[seat], counts: s.hands.map((h) => h.length), turn: s.turn, pile: s.pile, calls: s.calls }),
  turn: (s) => [s.turn],
  over: (s) => s.hands.some((h) => !h.length),
  bot: (v) => ({ t: 'leg', card: v.hand[0] }),
  free: (a) => a.t === 'ruf',
  situation: (s) => [s.pile.length],
};
class Net {
  constructor(loss = 0) { this.rooms = new Map(); this.log = []; this.loss = loss; this.gone = new Set(); this.r = makeRng(5); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => {
      const text = JSON.stringify(data); this.log.push({ from: id, to, text, priv });
      if (this.gone.has(id) || this.gone.has(to) || this.r() / 4294967296 < this.loss) return;
      setTimeout(() => { const x = this.rooms.get(to); if (x) for (const f of [...x.subs.game]) f({ from: id, data: JSON.parse(text), priv }); }, 1);
    };
    const room = { subs, on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: (x) => !this.gone.has(x), sendGame: (o) => { for (const k of this.rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
    this.rooms.set(id, room);
    return room;
  }
}
function table({ humans = 3, bots = 1, loss = 0, saved = {}, delay = 0.005 } = {}) {
  const net = new Net(loss); const views = []; const errs = [];
  const roster = [...Array.from({ length: humans }, (_, i) => ({ id: 'h' + i, name: 'H' + i })), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: 'mittel' }))];
  const ctx = (id) => ({ room: net.room(id), me: id, host: 'h0', isHost: id === 'h0', roster, gameId: 'g1', cfg: {}, save: (x) => { saved.x = JSON.stringify(x); }, load: () => (saved.x ? JSON.parse(saved.x) : null) });
  const h = (i) => ({ onView: (v, m) => { views[i] = { v, m }; }, onStatus: (x) => { if (x.err) errs.push([i, x.err]); } });
  const host = new Host(ctx('h0'), rules, h(0), { delay, pulse: 60, refill: 1, rnd: makeDice(makeRng(3)) });
  const all = [host];
  for (let i = 1; i < humans; i++) all[i] = new Client(ctx('h' + i), rules, h(i), { resend: 40, ask: 20 });
  return { net, host, all, views, errs, ctx, h, saved, stop: () => all.forEach((x) => x.stop()) };
}
const until = async (fn, ms = 8000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await new Promise((r) => { setTimeout(r, 4); }); } };

for (const loss of [0, 0.15]) test(`Partie: drei Handys und ein Computer spielen zu Ende (Verlust ${loss})`, async () => {
  const T = table({ loss });
  try {
    await until(() => {
      T.views.forEach((x, i) => { if (x && x.v.turn === i && x.v.hand.length && !T.all[i].busy && !rules.over({ hands: x.v.counts.map((c) => ({ length: c })) })) T.all[i].act({ t: 'leg', card: x.v.hand[0] }); });
      return T.views.length === 3 && T.views.every((x) => x && x.v.counts.some((c) => !c));
    }, 15000);
    const uniq = new Set(T.host.s.pile);
    assert.equal(uniq.size, T.host.s.pile.length);
  } finally { T.stop(); }
});

test('Partie: Fremde Karten verlassen das Handy des Spielleiters nie', async () => {
  const T = table({ bots: 1 });
  try {
    await until(() => T.views[1] && T.views[2]);
    for (const x of T.net.log.filter((l) => l.from === 'h0')) {
      const d = JSON.parse(x.text);
      if (d.k !== 'v') continue;
      assert.equal(x.priv, true);
      assert.deepEqual(d.v.hand, T.host.s.hands[Number(x.to[1])]);
    }
  } finally { T.stop(); }
});

test('Partie: falscher Zug, fremder Platz, veralteter Stand und kaputte Züge werden abgelehnt', async () => {
  const T = table({ bots: 0 });
  try {
    await until(() => T.views[1] && T.views[2]);
    T.all[1].act({ t: 'leg', card: T.views[1].v.hand[0] });
    await until(() => T.errs.length);
    assert.deepEqual(T.errs[0], [1, 'Du bist nicht dran']);
    const n = T.host.seq;
    const raw = (from, data, priv = true) => T.host.receive({ from, priv, data: { u: 'p', g: 'g1', ...data } });
    raw('h1', { k: 'a', id: 'x1', q: n, a: { t: 'leg', card: 99 } });
    raw('h1', { k: 'a', id: 'x2', q: n - 5, a: { t: 'leg' } });
    raw('h1', { k: 'a', id: 'x3', q: n, a: null });
    raw('h1', { k: 'a', id: 'x4', q: n, a: { t: 'x', y: 'z'.repeat(9000) } });
    raw('fremd', { k: 'a', id: 'x5', q: n, a: { t: 'ruf' } });
    raw('h1', { k: 'a', id: 'x6', q: n, a: { t: 'ruf' } }, false);
    assert.equal(T.host.seq, n);
    raw('h1', { k: 'a', id: 'x7', q: 0, a: { t: 'ruf' } });
    raw('h1', { k: 'a', id: 'x7', q: 0, a: { t: 'ruf' } });
    assert.equal(T.host.s.calls, 1);
  } finally { T.stop(); }
});

test('Partie: geht nach dem Neuladen weiter, Abwesende vertritt der Computer', async () => {
  const T = table({ bots: 0 });
  await until(() => T.views[2]);
  T.host.act({ t: 'leg', card: T.views[0].v.hand[0] });
  const pile = T.host.s.pile.slice(); const q = T.host.seq;
  T.host.stop();
  T.net.gone.add('h1');
  let t = 1000;
  const h2 = new Host(T.ctx('h0'), rules, T.h(0), { delay: 0.005, pulse: 60, refill: 1, now: () => t });
  try {
    assert.deepEqual(h2.s.pile, pile); assert.equal(h2.seq, q);
    h2.presence(); t += 5000; h2.presence(); h2.plan();
    assert.equal(h2.standIn(1), 'offline');
    await until(() => h2.s.pile.length === 2);
    assert.equal(h2.s.turn, 2);
  } finally { h2.stop(); T.stop(); }
});

test('Zufall: Würfel sind gleichmäßig, Mischen verliert nichts', () => {
  const r = makeDice();
  const c = [0, 0, 0, 0, 0, 0];
  for (const x of r.dice(60000)) c[x - 1]++;
  for (const x of c) assert.ok(Math.abs(x - 10000) < 500, c.join());
  assert.deepEqual(r.shuffle([1, 2, 3, 4]).sort(), [1, 2, 3, 4]);
});
