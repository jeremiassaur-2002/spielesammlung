// Schiffe über die gemeinsame Spielleitung: Handys, Computer, Zuschauer, Schummelversuche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { FLEETS, cellsOf, randomFleet } from '../src/schiffe/wanne.js';
import { rules, looksRight } from '../src/schiffe/rules.js';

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

const fleet = (cfg, n) => ({ t: 'flotte', boats: randomFleet(FLEETS[cfg.flotte], cfg.abstand === 'ja', makeDice(makeRng(n))) });
const fire = (v, r) => { const done = new Set(v.shots[v.turn].map((x) => x[0])); let c; do { c = r() % 100; } while (done.has(c)); return { t: 'schuss', c }; };
const placed = async (T) => { await until(() => T.views.h0 && T.views.h1); T.at.h0.act(fleet(T.views.h0.cfg, 1)); T.at.h1.act(fleet(T.views.h1.cfg, 2)); await until(() => T.views.h0.phase === 'play' && T.views.h1.phase === 'play'); };

for (const loss of [0, 0.15]) test(`Zwei Handys spielen eine Runde und stellen neu auf, ${loss * 100} % der Nachrichten gehen verloren`, async () => {
  const T = table({ roster: [A, B], cfg: { flotte: 'fuenf' }, loss });
  try {
    const r = makeRng(4);
    await until(() => {
      for (const [i, id] of ['h0', 'h1'].entries()) {
        const v = T.views[id]; const p = T.at[id];
        if (!v || p.busy) continue;
        assert.ok(looksRight(v));
        if (v.phase === 'place') { if (!v.ready[i]) p.act(fleet(v.cfg, v.round * 7 + i)); } else if (v.phase === 'end') { if (v.round === 1) p.act({ t: 'weiter' }); } else if (v.turn === i) p.act(fire(v, r));
      }
      return ['h0', 'h1'].every((id) => T.views[id] && T.views[id].round === 2 && T.views[id].phase === 'play');
    }, 60000);
    assert.equal(T.views.h0.score[0] + T.views.h0.score[1], 1);
    assert.equal(T.views.h1.boats[0].filter(Boolean).length, 0);
    assert.equal(T.views.h1.boats[1].filter(Boolean).length, 5);
  } finally { T.stop(); }
});

test('Über das Netz geht keine fremde Flotte: weder an den Gegner noch an Zuschauer', async () => {
  const T = table({ roster: [A, B, C] });
  try {
    const seen = { h1: [], h2: [] };
    for (const id of ['h1', 'h2']) T.rooms.get(id).on('game', (m) => seen[id].push(JSON.stringify(m.data)));
    await placed(T);
    await until(() => T.views.h2.phase === 'play');
    const anna = T.at.h0.s.boats[0]; const ben = T.at.h0.s.boats[1];
    const text = (b) => JSON.stringify(b);
    assert.ok(seen.h1.some((x) => x.includes(text(ben))));
    for (const x of seen.h1) assert.ok(!x.includes(text(anna)) && !x.includes(text(anna[0])) );
    for (const x of seen.h2) assert.ok(!x.includes('"hoch"'), 'Zuschauer bekommt ein Boot');
  } finally { T.stop(); }
});

test('Wer schummelt, ändert nichts: umstellen nach dem Start, fremder Zug, doppelter Schuss, erfundener Stand', async () => {
  const T = table({ roster: [A, B, C] });
  try {
    await placed(T);
    if (T.at.h0.s.turn === 1) { const c = cellsFree(T.at.h0.s, 0); T.at.h1.act({ t: 'schuss', c }); await until(() => T.views.h1.turn === 0); }
    // Jetzt ist Anna (Spielleiterin) dran, Ben und die Zuschauerin versuchen alles Mögliche.
    const s = T.at.h0.s; const s0 = JSON.stringify(s); const q = T.metas.h1.q;
    const send = (id, o) => T.rooms.get(id).sendTo('h0', { u: 'p', g: 'g1', ...o });
    const tries = [{ ...fleet(s.cfg, 99) }, { t: 'zurueck' }, { t: 'schuss', c: 50 }, { t: 'schuss', c: 50, seat: 0, me: 0 }, { t: 'weiter' }, { t: 'schuss', c: 50, s: { score: [0, 9] } }];
    tries.forEach((a, i) => send('h1', { k: 'a', id: `a${i}`, q, a }));
    send('h1', { k: 'a', id: 'x', q: 99999, a: fleet(s.cfg, 98) });
    send('h2', { k: 'a', id: 'f', q, a: { t: 'schuss', c: 50 } });
    send('h1', { k: 'v', v: { ...s, score: [0, 9] }, m: { q: 99999, me: 1, away: [null, null, null] } });
    T.rooms.get('h1').sendTo('h2', { u: 'p', g: 'g1', k: 'v', v: { ...rules.view(s, null), score: [0, 9] }, m: { q: 99999, me: null, away: [null, null, null] } });
    await sleep(150);
    assert.equal(JSON.stringify(T.at.h0.s), s0);
    assert.deepEqual(T.views.h2.score, [0, 0]);
    T.at.h0.act({ t: 'schuss', c: cellsFree(s, 1) });
    await until(() => T.views.h1.turn === 1 && T.views.h2.turn === 1);
  } finally { T.stop(); }
});
// Ein Feld, auf dem beim anderen kein Boot liegt
function cellsFree(s, owner) { const full = new Set(s.boats[owner].flatMap((b, i) => cellsOf(FLEETS[s.cfg.flotte][i], b))); return Array.from({ length: 100 }, (_, c) => c).find((c) => !full.has(c) && !s.shots[1 - owner].some((x) => x[0] === c)); }

test('Wird der eine fertig, geht die Aufstellung des anderen trotzdem durch; „Doch noch ändern“ geht nur vorher', async () => {
  const T = table({ roster: [A, B] });
  try {
    await until(() => T.views.h1);
    const boats = fleet(T.views.h1.cfg, 5);
    const q = T.metas.h1.q;
    T.at.h0.act(fleet(T.views.h0.cfg, 6)); // Annas Meldung überholt Bens
    T.at.h0.act({ t: 'zurueck' }); T.at.h0.act(fleet(T.views.h0.cfg, 7));
    T.rooms.get('h1').sendTo('h0', { u: 'p', g: 'g1', k: 'a', id: 'spaet', q, a: boats });
    await until(() => T.views.h1.phase === 'play');
    assert.deepEqual(T.views.h1.boats[1], boats.boats);
    T.at.h1.act({ t: 'zurueck' });
    await until(() => T.errs.length);
    assert.match(T.errs[0], /liegen schon fest/);
  } finally { T.stop(); }
});

test('Der Spielleiter kann zwei andere spielen lassen; seine eigene Ansicht zeigt dann keine Boote', async () => {
  const T = table({ roster: [B, C, A] });
  try {
    await until(() => T.views.h1 && T.views.h2 && T.views.h0);
    assert.equal(T.metas.h0.me, 2);
    T.at.h1.act(fleet(T.views.h1.cfg, 1)); T.at.h2.act(fleet(T.views.h2.cfg, 2));
    await until(() => T.views.h0.phase === 'play');
    assert.deepEqual(T.views.h0.boats.flat().filter(Boolean), []);
    T.at.h0.act({ t: 'schuss', c: 0 });
    assert.equal(T.at.h0.s.shots.flat().length, 0);
  } finally { T.stop(); }
});

test('Der Computer stellt auf und schießt von selbst, nach einem Neuladen geht es dort weiter', async () => {
  const T = table({ roster: [A, bot('Kai', 'schwer')], seed: 2 });
  try {
    await until(() => T.views.h0 && T.views.h0.ready[1]);
    T.at.h0.act(fleet(T.views.h0.cfg, 3));
    const r = makeRng(1);
    await until(() => { const v = T.views.h0; if (v.turn === 0) T.at.h0.act(fire(v, r)); return v.shots[1].length > 5; });
    await until(() => T.views.h0.turn === 0);
    const x = JSON.stringify(T.views.h0);
    T.at.h0.stop(); T.views.h0 = null; T.openHost();
    assert.equal(JSON.stringify(T.views.h0), x);
  } finally { T.stop(); }
});

test('Zwei Computer spielen eine Runde ohne Fehler zu Ende und fangen von selbst die nächste an', async () => {
  const err = console.error; const seen = []; console.error = (...x) => seen.push(x.join(' '));
  try {
    const T = table({ roster: [bot('K', 'mittel'), bot('L', 'leicht'), A], cfg: { flotte: 'fuenf' } });
    try { await until(() => { assert.ok(looksRight(T.views.h0)); return T.views.h0.round === 2; }, 30000); } finally { T.stop(); }
    assert.deepEqual(seen, []);
  } finally { console.error = err; }
});
