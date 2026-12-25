// Kugelschieber über die gemeinsame Spielleitung: Handys, Computer, Zuschauer, Schummelversuche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { allShoves } from '../src/kugel/scholle.js';
import { rules, looksRight } from '../src/kugel/rules.js';

const sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const until = async (f, ms = 8000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await sleep(4); } };

// Kleines Netz mit Verlusten: Jedes Gerät hat einen Raum, Nachrichten gehen als Text hinüber.
function table({ roster, host = 'h0', cfg = {}, loss = 0, seed = 1 }) {
  const rooms = new Map(); const gone = new Set(); const r = makeRng(9);
  const room = (id) => {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => {
      const text = JSON.stringify(data);
      if (gone.has(id) || gone.has(to) || r() / 4294967296 < loss) return;
      setTimeout(() => { const x = rooms.get(to); if (x) for (const f of [...x.subs.game]) f({ from: id, data: JSON.parse(text), priv }); }, 1);
    };
    const x = { subs, on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: (k) => !gone.has(k), isAway: () => false, sendGame: (o) => { for (const k of rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
    rooms.set(id, x);
    return x;
  };
  const views = {}; const metas = {}; const errs = []; const at = {}; const saved = {};
  const ctx = (id) => ({ room: room(id), me: id, host, isHost: id === host, roster, gameId: 'g1', cfg, save: (x) => { saved.x = JSON.stringify(x); }, load: () => (saved.x ? JSON.parse(saved.x) : null) });
  const h = (id) => ({ onView: (v, m) => { views[id] = v; metas[id] = m; }, onStatus: (x) => { if (x.err) errs.push(`${id}: ${x.err}`); } });
  const openHost = () => { at[host] = new Host(ctx(host), rules, h(host), { delay: 0.003, pulse: 60, refill: 1, rnd: makeDice(makeRng(seed)) }); };
  openHost();
  for (const id of new Set([host, ...roster.filter((p) => !p.bot).map((p) => p.id)])) if (id !== host) at[id] = new Client(ctx(id), rules, h(id), { resend: 40, ask: 20 });
  return { at, views, metas, errs, rooms, gone, openHost, stop: () => Object.values(at).forEach((x) => x.stop()) };
}
const human = (id, name) => ({ id, name });
const A = human('h0', 'Anna'); const B = human('h1', 'Ben'); const C = human('h2', 'Cleo');
const bot = (id, lvl = 'leicht') => ({ id, name: id, bot: true, lvl });

const move = (v, r) => { const o = allShoves(v.cells, v.size, v.turn); return { t: 'schub', ...o[r() % o.length] }; };

for (const loss of [0, 0.15]) test(`Zwei Handys spielen zwei Runden, ${loss * 100} % der Nachrichten gehen verloren`, async () => {
  const T = table({ roster: [A, B], cfg: { ziel: 'vier', start: 'gemischt' }, loss });
  try {
    const r = makeRng(4);
    await until(() => {
      for (const id of ['h0', 'h1']) {
        const v = T.views[id]; const p = T.at[id];
        if (!v || p.busy) continue;
        if (v.phase === 'end') { if (v.round === 1) p.act({ t: 'weiter' }); } else if (v.turn === T.metas[id].me) p.act(move(v, r));
      }
      return ['h0', 'h1'].every((id) => T.views[id] && T.views[id].round === 2 && T.views[id].phase === 'end');
    }, 60000);
    assert.deepEqual(T.views.h0, T.views.h1);
    assert.equal(T.views.h0.score[0] + T.views.h0.score[1] + T.views.h0.draws, 2);
  } finally { T.stop(); }
});

test('Wer schummelt, ändert nichts: fremder Platz, fremde Kugeln, falsche Reihe, erfundener Stand', async () => {
  const T = table({ roster: [A, B, C] });
  try {
    await until(() => T.views.h1 && T.views.h2);
    if (T.at.h0.s.turn === 1) { T.at.h1.act(move(T.views.h1, makeRng(1))); await until(() => T.views.h1.turn === 0); }
    // Jetzt ist Anna (Spielleiterin) dran, Ben und die Zuschauerin versuchen alles Mögliche.
    const s0 = JSON.stringify(T.at.h0.s); const s = T.at.h0.s; const q = T.metas.h1.q;
    const annas = allShoves(s.cells, s.size, 0)[0]; const bens = allShoves(s.cells, s.size, 1)[0];
    const send = (id, o) => T.rooms.get(id).sendTo('h0', { u: 'p', g: 'g1', ...o });
    send('h1', { k: 'a', id: 'a', q, a: { t: 'schub', ...bens } });
    send('h1', { k: 'a', id: 'b', q, a: { t: 'schub', ...annas } });
    send('h1', { k: 'a', id: 'c', q, a: { t: 'schub', ...annas, seat: 0, me: 0 } });
    send('h1', { k: 'a', id: 'd', q, a: { t: 'weiter' } });
    send('h1', { k: 'a', id: 'e', q: 9999, a: { t: 'schub', ...annas, s: { score: [0, 9] } } });
    send('h2', { k: 'a', id: 'f', q, a: { t: 'schub', ...annas } });
    send('h1', { k: 'v', v: { ...s, score: [0, 9] }, m: { q: 99999, me: 1, away: [null, null, null] } });
    T.rooms.get('h1').sendTo('h2', { u: 'p', g: 'g1', k: 'v', v: { ...s, score: [0, 9] }, m: { q: 99999, me: null, away: [null, null, null] } });
    await sleep(150);
    assert.equal(JSON.stringify(T.at.h0.s), s0);
    assert.deepEqual(T.views.h2.score, [0, 0]);
    assert.match(T.at.h0.errs.get('h1').msg, /nicht dran/); // angekommen und abgelehnt
    // Danach geht es ganz normal weiter.
    T.at.h0.act({ t: 'schub', ...annas });
    await until(() => T.views.h1.turn === 1 && T.views.h2.turn === 1);
  } finally { T.stop(); }
});

test('Der Spielleiter kann zwei andere spielen lassen und schaut dann zu', async () => {
  const T = table({ roster: [B, C, A] });
  try {
    await until(() => T.views.h1 && T.views.h2 && T.views.h0);
    assert.equal(T.metas.h0.me, 2);
    const id = T.at.h0.s.turn ? 'h2' : 'h1';
    T.at.h0.act(move(T.views.h0, makeRng(1)));
    assert.equal(T.at.h0.s.count, 0);
    T.at[id].act(move(T.views[id], makeRng(1)));
    await until(() => T.views.h0.count === 1 && T.views.h1.count === 1 && T.views.h2.count === 1);
  } finally { T.stop(); }
});

test('Der Computer zieht von selbst, und nach einem Neuladen beim Spielleiter geht es dort weiter', async () => {
  const T = table({ roster: [A, bot('Kai', 'schwer')], seed: 2 });
  try {
    await until(() => T.views.h0.turn === 0);
    T.at.h0.act(move(T.views.h0, makeRng(1)));
    await until(() => T.views.h0.turn === 0);
    const n = T.views.h0.count; const cells = T.views.h0.cells.join();
    assert.ok(n === 2 || n === 3);
    T.at.h0.stop(); T.views.h0 = null; T.openHost();
    assert.equal(T.views.h0.count, n); assert.equal(T.views.h0.cells.join(), cells);
  } finally { T.stop(); }
});

test('Ist jemand weg, spielt ein Computer so lange weiter', async () => {
  const T = table({ roster: [A, B] });
  try {
    await until(() => T.views.h1);
    T.at.h0.setProxy(1, true);
    if (T.at.h0.s.turn === 0) T.at.h0.act(move(T.views.h0, makeRng(1)));
    await until(() => T.views.h0.turn === 0 && T.views.h0.count > 0);
    assert.equal(T.metas.h0.away[1], 'computer');
    T.at.h1.back();
    await until(() => T.metas.h0.away[1] === null);
  } finally { T.stop(); }
});

test('Zwei Computer spielen eine Runde ohne Fehler zu Ende und fangen von selbst die nächste an', async () => {
  const err = console.error; const seen = []; console.error = (...x) => seen.push(x.join(' '));
  try {
    const T = table({ roster: [bot('K', 'mittel'), bot('L', 'leicht'), A], cfg: { ziel: 'vier' } });
    try { await until(() => { assert.ok(looksRight(T.views.h0)); return T.views.h0.round === 2; }, 30000); } finally { T.stop(); }
    assert.deepEqual(seen, []);
  } finally { console.error = err; }
});
