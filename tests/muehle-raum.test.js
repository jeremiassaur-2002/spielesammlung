// Mühle im Raum: Spielleiter, Mitspieler und Zuschauer über ein nachgebautes Netz. Schummeln wird abgewehrt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rules, legal } from '../src/muehle/rules.js';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

function table(cfg, ids = ['h0', 'h1', 'h2'], bots = {}) {
  const subs = new Map(); const log = []; const views = {}; const errs = [];
  const room = (id) => {
    const my = new Set(); subs.set(id, my);
    const pass = (to, data, priv) => { const text = JSON.stringify(data); log.push({ from: id, to, text }); setTimeout(() => { for (const f of subs.get(to) || []) f({ from: id, data: JSON.parse(text), priv }); }, 1); };
    return { on: (e, f) => { if (e === 'game') my.add(f); return () => my.delete(f); }, isOnline: () => true, sendGame: (o) => { for (const k of subs.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
  };
  const roster = ids.map((id) => ({ id, name: id, bot: !!bots[id], lvl: bots[id] }));
  const open = (id) => {
    const ctx = { room: room(id), me: id, host: ids[0], isHost: id === ids[0], roster, gameId: 'g', cfg };
    const on = { onView: (v, m) => { views[id] = { v, m }; }, onStatus: (x) => { if (x.err) errs.push([id, x.err]); } };
    return ctx.isHost ? new Host(ctx, rules, on, { delay: 0.01, pulse: 60, refill: 1, rnd: makeDice(makeRng(3)) }) : new Client(ctx, rules, on, { resend: 40, ask: 20 });
  };
  const all = ids.filter((id) => !bots[id]).map(open);
  return { all, host: all[0], views, errs, log, stop: () => all.forEach((x) => x.stop()) };
}
const until = async (fn, ms = 15000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await new Promise((r) => { setTimeout(r, 3); }); } };

test('Raum: Zwei Handys spielen zwei Runden, ein drittes schaut zu', async () => {
  const T = table({ doppel: 'zwei' }); const rnd = makeDice(makeRng(8));
  try {
    await until(() => T.views.h1 && T.views.h2);
    await until(() => {
      ['h0', 'h1'].forEach((id, seat) => {
        const { v } = T.views[id];
        if (T.all[seat].busy) return;
        if (v.phase === 'end' && v.round === 1) T.all[seat].act({ t: 'weiter' });
        else if (v.phase === 'play' && v.turn === seat) T.all[seat].act(rnd.pick(legal(v)));
      });
      return ['h0', 'h1', 'h2'].every((id) => T.views[id].v.round === 2 && T.views[id].v.phase === 'end');
    });
    for (const id of ['h1', 'h2']) assert.deepEqual(T.views[id].v, T.views.h0.v);
    const { score, draws } = T.views.h0.v;
    assert.equal(score[0] + score[1] + draws, 2);
  } finally { T.stop(); }
});

test('Raum: Wer nicht dran ist, zuschaut, fremd ist oder alte Züge schickt, ändert nichts', async () => {
  const T = table({});
  try {
    await until(() => T.views.h1 && T.views.h2);
    if (T.host.s.turn === 1) { T.all[1].act({ t: 'setz', to: 0 }); await until(() => T.host.s.count === 1); }
    const before = JSON.stringify(T.host.s); const q = T.host.seq; let n = 0;
    const raw = (from, a, at = q, priv = true) => T.host.receive({ from, priv, data: { u: 'p', g: 'g', k: 'a', id: 'x' + n++, q: at, a } });
    raw('h1', { t: 'setz', to: 5 }); raw('h1', { t: 'setz', to: 5, seat: 0 }); raw('h1', { t: 'nimm', at: 0 }); raw('h1', { t: 'weiter' }); raw('h1', { t: 'auf', round: 7 });
    raw('h2', { t: 'setz', to: 5 }); raw('h2', { t: 'weiter' }); raw('h2', { t: 'auf', round: 1 });
    raw('fremd', { t: 'setz', to: 5 }); raw('fremd', { t: 'auf', round: 1 }); raw('h1', { t: 'auf', round: 1 }, q, false);
    assert.equal(JSON.stringify(T.host.s), before);
    // Der Spielleiter zieht, danach gilt ein Zug nicht mehr, der noch vom alten Stand ausgeht.
    T.host.act({ t: 'setz', to: 10 });
    const now = JSON.stringify(T.host.s);
    raw('h1', { t: 'setz', to: 8 }, q);
    assert.equal(JSON.stringify(T.host.s), now);
    raw('h1', { t: 'setz', to: 8 }, T.host.seq);
    assert.equal(T.host.s.cells[8], 1);
    // Zweimal hintereinander geht auch nicht.
    raw('h1', { t: 'setz', to: 9 }, T.host.seq);
    assert.equal(T.host.s.cells[9], null);
  } finally { T.stop(); }
});

test('Raum: Der Tipp geht nur an das Handy, das ihn geholt hat', async () => {
  const T = table({ tipps: 'immer' });
  try {
    await until(() => T.views.h1 && T.views.h2);
    if (T.host.s.turn === 0) { T.host.act({ t: 'setz', to: 4 }); await until(() => T.views.h1.v.count === 1); }
    T.all[1].act({ t: 'tipp' });
    await until(() => T.views.h1.v.hint && T.views.h2.v.hint);
    assert.ok(legal(T.views.h1.v).some((a) => a.to === T.views.h1.v.hint.to));
    assert.deepEqual(T.views.h0.v.hint, { seat: 1 });
    assert.deepEqual(T.views.h2.v.hint, { seat: 1 });
    assert.ok(T.log.filter((l) => l.text.includes('"why":"')).every((l) => l.to === 'h1'));
  } finally { T.stop(); }
});

test('Raum: Aufgeben geht auch, wenn der andere dran ist', async () => {
  const T = table({});
  try {
    await until(() => T.views.h1);
    if (T.host.s.turn === 1) { T.all[1].act({ t: 'setz', to: 0 }); await until(() => T.host.s.count === 1); }
    T.all[1].act({ t: 'auf', round: 1 });
    await until(() => T.host.s.phase === 'end');
    assert.deepEqual([T.host.s.winner, T.host.s.why, T.host.s.score], [0, 'auf', [1, 0]]);
  } finally { T.stop(); }
});

test('Raum: Gegen den Computer läuft eine Runde ohne abgelehnte Züge, zwei Computer machen von selbst weiter', async () => {
  const T = table({}, ['h0', 'b1'], { b1: 'mittel' });
  try {
    await until(() => T.host.s.count >= 1 || T.host.s.turn === 0);
    const rnd = makeDice(makeRng(2));
    await until(() => { const { v } = T.views.h0; if (v.phase === 'play' && v.turn === 0) T.host.act(rnd.pick(legal(v))); return v.phase === 'end'; });
    assert.equal(T.errs.length, 0);
    assert.equal(rules.auto({ phase: 'end', bots: [true, true] }).a.t, 'weiter');
    assert.equal(rules.auto({ phase: 'end', bots: [false, true] }), null);
  } finally { T.stop(); }
});
