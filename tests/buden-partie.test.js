import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, RuleError, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { makeRules, cleanAction, looksRight } from '../src/buden/game.js';
import { viewFor } from '../src/buden/view.js';
import { act as play, waiting, hasSet, offerBlock } from '../src/buden/engine.js';
import { FIELDS, OWNABLE, members } from '../src/buden/plan.js';
import { botAction, least } from '../src/buden/bots.js';
import { game, act, goTo, deals, dice } from './buden-helpers.js';

const LEVELS = ['leicht', 'mittel', 'schwer'];
const copy = (x) => JSON.parse(JSON.stringify(x));
// Was nach jedem Zug stimmen muss
function sound(s) {
  assert.ok(s.cash.every((c) => Number.isInteger(c) && c >= 0), 'Geld ' + s.cash);
  for (const f of OWNABLE) {
    const o = s.own[f];
    assert.ok(o === -1 || !s.out[o]); if (o < 0) { assert.equal(s.lvl[f], 0); assert.equal(s.pawn[f], false); }
    if (s.lvl[f]) { assert.ok(hasSet(s, o, FIELDS[f].g)); assert.ok(members[FIELDS[f].g].every((x) => s.own[x] === o)); assert.equal(s.pawn[f], false); }
  }
  s.own.forEach((o, f) => { if (!FIELDS[f].price) assert.equal(o, -1); });
  assert.equal(s.deck.length + s.pile.length, 20);
  if (s.phase !== 'over') { const w = waiting(s); assert.ok(w.length); assert.ok(w.every((i) => !s.out[i])); }
  if (s.offer) assert.equal(offerBlock(s, s.offer.from, s.offer.to, s.offer), '');
}

for (const cfg of [{}, { auction: 'offen', hat: true, mirror: 'aussetzen' }, { end: 'letzter', auction: 'aus' }]) test(`Computer spielen Partien zu Ende, jeder Zug ist erlaubt: ${JSON.stringify(cfg)}`, () => {
  for (let k = 0; k < 14; k++) {
    const n = 2 + (k % 5); const rnd = dice(k + 1); const s = game(n, cfg, k + 1); let now = 0; let steps = 0;
    while (s.phase !== 'over') {
      assert.ok(steps++ < 6000, 'endet nicht'); now += 6500;
      const l = waiting(s); const i = l[rnd.int(l.length)]; const v = copy(viewFor(s, i, now));
      assert.ok(looksRight(v), 'Sicht'); assert.ok(looksRight(copy(viewFor(s, null, now))));
      play(s, i, cleanAction(botAction(v, LEVELS[(i + k) % 3], rnd)), rnd, now);
      sound(s);
    }
    assert.ok(s.winner !== null && !s.out[s.winner]);
  }
});

test('Zufällige, auch unsinnige Züge: abgelehnt oder gültig, nie ein kaputter Stand', () => {
  const T = ['roll', 'buy', 'pass', 'ticket', 'lot', 'ok', 'ride', 'build', 'sell', 'pawn', 'redeem', 'offer', 'answer', 'counter', 'cancel', 'bid', 'broke', 'end', 'tick', 'again', 'constructor'];
  let ok = 0; let bad = 0;
  for (let k = 0; k < 12; k++) {
    const rnd = dice(k + 77); const rules = makeRules({ now: () => 0 }); let s = game(2 + (k % 5), { auction: ['verdeckt', 'offen', 'aus'][k % 3] }, k);
    for (let j = 0; j < 2500 && s.phase !== 'over'; j++) {
      const list = () => Array.from({ length: rnd.int(3) }, () => (rnd.chance(0.9) ? rnd.pick(OWNABLE) : rnd.pick([-1, 0, 3, 99, '1', null])));
      const num = () => rnd.pick([0, 1, 2, 23, rnd.int(32), rnd.int(900), -5, 1.5, '7', null, 1e12, NaN]);
      const seat = rnd.chance(0.8) ? waiting(s)[0] : rnd.int(s.n);
      const a = rnd.chance(0.35) ? least(copy(viewFor(s, waiting(s)[0]))) : { t: rnd.pick(T), f: num(), n: num(), i: num(), id: rnd.chance(0.7) && s.offer ? s.offer.id : num(), to: rnd.int(s.n), gm: rnd.chance(0.6) ? 0 : num(), rm: rnd.chance(0.6) ? 0 : num(), give: list(), get: list(), yes: rnd.chance(0.5), use: rnd.chance(0.5), go: rnd.chance(0.5) };
      const next = copy(s);
      try { rules.act(next, seat, JSON.parse(JSON.stringify(a)), rnd); s = next; sound(s); assert.ok(looksRight(copy(viewFor(s, 0)))); ok++; } catch (e) { if (!(e instanceof RuleError)) throw e; bad++; }
    }
  }
  assert.ok(ok > 2000 && bad > 2000, ok + ' ' + bad);
});

test('Sicht: kein Stapel, keine fremden Gebote, bis alle geboten haben', () => {
  const s = game(3); goTo(s, 23); act(s, 'pass'); act(s, 'bid', { f: 23, n: 777 }, 1);
  for (const i of [0, 2, null]) { const t = JSON.stringify(viewFor(s, i)); assert.ok(!t.includes('777')); assert.ok(!('deck' in viewFor(s, i)) && !('pile' in viewFor(s, i))); assert.deepEqual(viewFor(s, i).auction.done, [false, true, false]); }
  assert.equal(viewFor(s, 1).auction.mine, 777);
  // Alles, was der Stand enthält, ist entweder bekannt öffentlich oder hier als geheim benannt.
  const v = viewFor(s, 0); const hidden = Object.keys(s).filter((k) => !(k in v)).sort();
  assert.deepEqual(hidden, ['at', 'deck', 'extra', 'offerNo', 'pile', 'evn'].sort());
  assert.ok(!JSON.stringify(v).includes('"p0"'), 'Geräte-Kennungen bleiben beim Spielleiter');
});

test('Sicht: Kaputtes vom Netz wird nicht gezeichnet', () => {
  const s = game(3); goTo(s, 23); const v = copy(viewFor(s, 0)); assert.ok(looksRight(v));
  for (const f of [(x) => { x.phase = 'x'; }, (x) => { x.own[3] = 1; }, (x) => { x.own[1] = 9; }, (x) => { x.cash[0] = '<b>'; }, (x) => { x.turn = 5; }, (x) => { x.lvl[1] = 7; }, (x) => { x.ev.push({ i: 1, e: 'buy', f: 0 }); }, (x) => { x.ev.push(null); }, (x) => { x.card = 'constructor'; }, (x) => { x.effect = { k: 'motto', g: 'x', by: 0 }; }, (x) => { x.phase = 'auction'; }, (x) => { x.phase = 'debt'; }, (x) => { x.offer = {}; }, (x) => { x.players = []; }, (x) => { x.pawn = null; }, (x) => { x.dice = [0, 9]; }]) { const w = copy(v); f(w); assert.equal(looksRight(w), false, String(f)); }
  for (const x of [null, 5, 'x', {}, []]) assert.equal(looksRight(x), false);
});

test('Neue Partie startet nur der Spielleiter, und erst am Ende', () => {
  const s = game(2); const rules = makeRules({ host: 'p0', now: () => 5 });
  assert.throws(() => rules.act(s, 0, { t: 'again' }, dice()), /nach der Partie/);
  s.phase = 'over'; s.winner = 1; assert.throws(() => rules.act(s, 1, { t: 'again' }, dice()), RuleError);
  const evn = s.evn; rules.act(s, 0, { t: 'again' }, dice()); assert.equal(s.phase, 'roll'); assert.equal(s.turn, 1); assert.ok(s.ev[0].i > evn); assert.equal(s.winner, null);
});

// ---------- Mit nachgebautem Netz ----------
class Net {
  constructor(loss) { this.rooms = new Map(); this.log = []; this.loss = loss; this.r = makeRng(5); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => { const text = JSON.stringify(data); this.log.push({ from: id, to, text, priv }); if (this.r() / 4294967296 < this.loss) return; setTimeout(() => { const x = this.rooms.get(to); if (x) for (const f of [...x.game]) f({ from: id, data: JSON.parse(text), priv }); }, 1); };
    this.rooms.set(id, subs);
    return { on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: () => true, sendGame: (o) => { for (const k of this.rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
  }
}
test('Drei Handys und ein Computer spielen übers Netz, auch mit Verlusten; fremde Gebote gehen nie hinaus', async () => {
  const net = new Net(0.1); let t = 0; const roster = [0, 1, 2].map((i) => ({ id: 'h' + i, name: 'H' + i })).concat({ id: 'b0', name: 'B', bot: true, lvl: 'schwer' });
  const ctx = (id) => ({ room: net.room(id), me: id, host: 'h0', isHost: id === 'h0', roster, gameId: 'g1', cfg: { minutes: 30 }, save() {}, load: () => null });
  const views = []; const errs = []; const h = (i) => ({ onView: (v, m) => { views[i] = { v, m }; }, onStatus: (x) => { if (x.err) errs.push(x.err); } });
  const rules = () => makeRules({ host: 'h0', now: () => (t += 900) });
  const host = new Host(ctx('h0'), rules(), h(0), { delay: 0.002, pulse: 40, refill: 0.5, rnd: makeDice(makeRng(3)) });
  const all = [host, new Client(ctx('h1'), rules(), h(1), { resend: 25, ask: 15 }), new Client(ctx('h2'), rules(), h(2), { resend: 25, ask: 15 })];
  const rnd = dice(4); const secret = new Set();
  const end = Date.now() + 50000; const seen = new Set();
  try {
    while (!views.every((x) => x && x.v.phase === 'over') || views.length < 3) {
      assert.ok(Date.now() < end, 'dauert zu lange');
      views.forEach((x, i) => { if (!x || all[i].busy || !waiting({ ...x.v, auction: x.v.auction && { ...x.v.auction, bids: x.v.auction.open ? x.v.auction.bids : x.v.auction.done.map((d) => (d ? 1 : null)) } }).includes(i)) return; const key = i + ':' + x.m.q; if (seen.has(key)) return; if (i === 0) seen.add(key); const a = botAction(x.v, 'mittel', rnd); if (a.t === 'bid' && a.n > 0) secret.add(a.n); all[i].act(a); });
      await new Promise((r) => { setTimeout(r, 3); });
      if (host.seq > 260 && host.s.left > 0) t += 40000;
    }
    assert.deepEqual(views[1].v.cash, host.s.cash); assert.equal(views[2].v.winner, host.s.winner);
    for (const l of net.log.filter((x) => x.from === 'h0')) { const d = JSON.parse(l.text); if (d.k !== 'v') continue; assert.equal(l.priv, true); if (d.v.auction && !d.v.auction.open) assert.ok(!('bids' in d.v.auction)); assert.ok(!('deck' in d.v)); }
  } finally { all.forEach((x) => x.stop()); }
});
