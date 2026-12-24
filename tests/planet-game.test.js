import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { makeRules, cleanAction, looksRight, OFFER_MS } from '../src/planet/game.js';
import { botAction, botAnswer, makeRand } from '../src/planet/bots.js';
import { roadSpots } from '../src/planet/rules.js';
import { viewFor } from '../src/planet/view.js';
import { main } from './planet-helpers.js';

class Net {
  constructor() { this.rooms = new Map(); this.log = []; this.gone = new Set(); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => {
      const text = JSON.stringify(data); this.log.push({ from: id, to, text, priv });
      if (this.gone.has(id) || this.gone.has(to)) return;
      setTimeout(() => { const x = this.rooms.get(to); if (x) for (const f of [...x.subs.game]) f({ from: id, data: JSON.parse(text), priv }); }, 1);
    };
    const room = { subs, on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: (x) => !this.gone.has(x), sendGame: (o) => { for (const k of this.rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
    this.rooms.set(id, room);
    return room;
  }
}
const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
async function until(fn, ms = 8000) { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await pause(4); } }

function table({ humans = 3, bots = 1, cfg = {}, delay = 0.004, seed = 3 } = {}) {
  const net = new Net(); const views = []; const errs = []; const saved = {};
  const roster = [...Array.from({ length: humans }, (_, i) => ({ id: 'h' + i, name: 'H' + i })), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: 'mittel' }))];
  const ctx = (id) => ({ room: net.room(id), me: id, host: 'h0', isHost: id === 'h0', roster, gameId: 'g1', cfg, save: (x) => { saved.x = JSON.stringify(x); }, load: () => (saved.x ? JSON.parse(saved.x) : null) });
  const h = (i) => ({ onView: (v, m) => { views[i] = { v, m }; }, onStatus: (x) => { if (x.err) errs.push([i, x.err]); } });
  let host = null;
  const rules = makeRules({ host: 'h0', napping: (i) => !!host && !host.auto(i) });
  host = new Host(ctx('h0'), rules, h(0), { delay, pulse: 60, refill: 1, rnd: makeDice(makeRng(seed)) });
  const all = [host];
  for (let i = 1; i < humans; i++) all[i] = new Client(ctx('h' + i), rules, h(i), { resend: 200, ask: 20 });
  return { net, host, all, rules, views, errs, ctx, saved, stop: () => all.forEach((x) => x.stop()) };
}
// Was ein Mensch auf seinem Handy als Nächstes tut (hier: wie ein Computer), sonst null
function move(v, i, r) {
  if (v.phase === 'over') return null;
  if (v.offer) return v.turn === i ? (Object.keys(v.offer.answers).length === v.n - 1 ? botAction(v, 'mittel', r) : null) : v.offer.answers[i] === undefined ? botAnswer(v, 'mittel', r) : null;
  return (v.phase === 'drop' ? v.drop[i] : v.turn === i) ? botAction(v, 'mittel', r) : null;
}

test('Drei Handys und ein Computer spielen zu Ende, und nichts Fremdes geht über das Netz', async () => {
  const T = table({ cfg: { target: 6 } }); const r = makeRand(4); const last = [];
  try {
    await until(() => {
      T.views.forEach((x, i) => { if (last[i] === x.v.seq || T.all[i].busy) return; const a = move(x.v, i, r); if (a) { last[i] = x.v.seq; T.all[i].act(a); } });
      return T.views.length === 3 && T.views.every((x) => x && x.v.phase === 'over');
    }, 40000);
    assert.equal(T.views[1].v.winner, T.host.s.winner);
    for (const m of T.net.log) {
      const d = JSON.parse(m.text);
      if (d.k !== 'v') continue;
      const me = Number(m.to[1]);
      assert.ok(m.priv); assert.equal(d.v.me, me); assert.ok(looksRight(d.v));
      assert.ok(!/"rng"|"deck"|"used"/.test(m.text));
      if (d.v.phase === 'over') continue;
      d.v.res.forEach((x, i) => assert.equal(x === null, i !== me)); d.v.cards.forEach((x, i) => assert.equal(x === null, i !== me));
      for (const e of d.v.ev) { if (e.e === 'dig' && e.seat !== me) assert.equal(e.card, undefined); if (e.e === 'steal' && e.seat !== me && e.from !== me) assert.equal(e.r, undefined); }
    }
  } finally { T.stop(); }
});

test('Kein Handy kann würfeln lassen, was es will, für andere ziehen oder die Partie neu starten', async () => {
  const T = table({ bots: 0 });
  try {
    await until(() => T.views[1] && T.views[2]);
    const seat = T.host.s.turn; const other = [1, 2].find((i) => i !== seat);
    const good = botAction(viewFor(T.host.s, seat), 'mittel', makeRand(1)); const n = T.host.seq;
    let k = 0; const hit = (from, a, o = {}, priv = true) => T.host.receive({ from, priv, data: { u: 'p', g: 'g1', k: 'a', id: 'x' + k++, q: T.host.seq, a, ...o } });
    hit('h' + (seat || 1), good, {}, false); hit('fremd', good); hit('h' + other, good); hit('h' + other, { ...good, seat }); hit('h' + other, good, { g: 'anderes' });
    hit('h' + other, { t: 'again' }); hit('h' + other, { t: '__proto__' }); hit('h' + other, { t: 'constructor' }); hit('h' + other, { ...good, node: 1e12 }); hit('h' + other, null);
    assert.equal(T.host.seq, n);
    assert.deepEqual(cleanAction({ t: 'roll', dice: [6, 6], seat: 2, rng: 1 }), { t: 'roll' });
    assert.deepEqual(cleanAction({ t: 'bank', give: 1, want: 7, times: -1 }), { t: 'bank', give: 1 });
    assert.deepEqual(cleanAction({ t: 'offer', give: [1, 0, 0, 0, 0], want: [1, 2, 3] }), { t: 'offer', give: [1, 0, 0, 0, 0] });
    assert.deepEqual(cleanAction({ t: 'card', card: 'constructor' }), { t: 'card' });
    for (const x of [null, 1, 'x', {}, { t: ['roll'] }]) assert.equal(cleanAction(x), null);
  } finally { T.stop(); }
});

test('Zugzeit abgelaufen: Es wird gewürfelt und beendet, aber nichts gebaut', () => {
  const rules = makeRules({ napping: () => true }); const rnd = makeDice(makeRng(1));
  const s = main(3); const v = viewFor(s, s.turn);
  assert.deepEqual(rules.bot(v, 'mittel', rnd), { t: 'end' });
  assert.deepEqual(rules.bot({ ...v, phase: 'roll' }, 'mittel', rnd), { t: 'roll' });
  assert.notDeepEqual(makeRules().bot(v, 'mittel', rnd), { t: 'end' });
});

test('Neue Partie: nur der Spielleiter, nur nach dem Ende, Zähler laufen weiter', async () => {
  const T = table({ humans: 2, bots: 0 });
  try {
    await until(() => T.views[1]);
    T.host.act({ t: 'again' }); assert.equal(T.errs.length, 1);
    T.host.s.phase = 'over'; const { seq, evn } = T.host.s;
    T.all[1].act({ t: 'again' }); await until(() => T.errs.length === 2); assert.equal(T.host.s.phase, 'over');
    T.host.act({ t: 'again' }); assert.equal(T.host.s.phase, 'setup'); assert.ok(T.host.s.seq > seq && T.host.s.evn > evn);
    // Neu laden setzt genau dort fort
    const again = new Host(T.ctx('h0'), T.rules, { onView() {} });
    try { assert.deepEqual(again.s, JSON.parse(JSON.stringify(T.host.s))); } finally { again.stop(); }
  } finally { T.stop(); }
});

test('Angebote: Computer antworten, und ein anbietender Computer wartet nicht ewig auf Menschen', async () => {
  const T = table({ humans: 1, bots: 2, delay: 0.02 });
  const h = T.host; const put = (o) => { h.clear(); h.run++; h.s = { ...h.s, ...o }; h.barrier = 0; };
  try {
    await until(() => { if (h.s.phase === 'setup' && h.s.turn === 0) h.act(botAction(viewFor(h.s, 0), 'mittel', makeRand(1))); return h.s.phase !== 'setup'; });
    put({ turn: 0, phase: 'main', dice: [1, 2], res: h.s.res.map(() => [5, 5, 5, 5, 5]) });
    h.act({ t: 'offer', give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }); assert.ok(h.s.offer);
    await until(() => Object.keys(h.s.offer.answers).length === 2);
    h.act({ t: 'road', edge: roadSpots(h.s, 0)[0] }); assert.equal(h.s.offer, null);
    put({ turn: 1, offer: null }); assert.equal(h.apply(1, { t: 'offer', give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }), null);
    const { id } = h.s.offer;
    await until(() => !h.s.offer || h.s.offer.id !== id, OFFER_MS * 0.02 + 3000);
  } finally { T.stop(); }
});

test('Eine kaputte Sicht wird nicht gezeichnet', () => {
  const v = JSON.parse(JSON.stringify(viewFor(main(4), 1)));
  assert.ok(looksRight(v));
  const bad = [(x) => { x.b.edges[0] = [0, 9999]; }, (x) => { x.own[3] = 9; }, (x) => { x.res[1] = ['<b>', 0, 0, 0, 0]; }, (x) => { x.ship = -1; }, (x) => { x.goals[0].id = 'toString'; }, (x) => { x.ev.push({ i: 1, e: 'dome', node: 'x' }); }, (x) => { x.cards[1] = ['__proto__']; }, (x) => { x.phase = 'x'; }, (x) => { delete x.stat; }, (x) => { x.dice = [7, 1]; }];
  for (const f of bad) { const x = JSON.parse(JSON.stringify(v)); f(x); assert.equal(looksRight(x), false, String(f)); }
});
