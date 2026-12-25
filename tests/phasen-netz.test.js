import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { makeRules } from '../src/phasen/rules.js';
import { botMove } from '../src/phasen/bots.js';
import { viewFor } from '../src/phasen/view.js';
import { settings, applyInput, formHTML } from '../src/phasen/settings.js';
import { DEFAULTS, normalize } from '../src/phasen/config.js';
import { eventText, rulesHTML, meldText, layText, winText } from '../src/phasen/text.js';
import { cardSVG, meldSVG } from '../src/phasen/art.js';
import { DECK, cardName, sortHand } from '../src/phasen/cards.js';
import { dice, game, run } from './phasen-helpers.js';

// Nachgebautes Netz: Jede Nachricht steht im Protokoll, manche gehen verloren.
function net(loss) {
  const rooms = new Map(); const log = []; const r = makeRng(5);
  const room = (id) => {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => {
      const text = JSON.stringify(data); log.push({ from: id, to, text });
      if (r() / 4294967296 < loss) return;
      setTimeout(() => { const x = rooms.get(to); if (x) for (const f of [...x.game]) f({ from: id, data: JSON.parse(text), priv }); }, 1);
    };
    rooms.set(id, subs);
    return { on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: () => true, sendGame: (o) => { for (const k of rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
  };
  return { room, log };
}

test('Drei Handys und ein Computer spielen über ein wackliges Netz zu Ende, niemand bekommt fremde Karten', async () => {
  const N = net(0.1); const views = []; const errs = [];
  const roster = [...['h0', 'h1', 'h2'].map((id) => ({ id, name: id })), { id: 'b', name: 'B', bot: true, lvl: 'schwer' }];
  const ctx = (id) => ({ room: N.room(id), me: id, host: 'h0', isHost: id === 'h0', roster, gameId: 'g', cfg: { length: 5, swap: true }, save() {}, load: () => null });
  const h = (i) => ({ onView: (v, m) => { views[i] = { v, m }; }, onStatus: (x) => { if (x.err) errs.push(x.err); } });
  const R = makeRules('h0');
  const host = new Host(ctx('h0'), R, h(0), { delay: 0.001, pulse: 60, refill: 1, rnd: makeDice(makeRng(3)) });
  const all = [host, ...[1, 2].map((i) => new Client(ctx('h' + i), R, h(i), { resend: 40, ask: 20 }))];
  const rnd = dice(8);
  try {
    const t0 = Date.now(); const done = new Map();
    while (host.s.round < 3 || host.s.phase !== 'end') {
      assert.ok(Date.now() - t0 < 60000, 'hängt');
      views.forEach((x, i) => {
        if (all[i].busy) return;
        const key = x.v.round + ':' + (x.v.ev.length ? x.v.ev[x.v.ev.length - 1].i : 0) + x.v.step;
        if (done.get(i) === key) return;
        if (x.v.phase === 'end') { if (i === 0 && x.v.round < 3) { done.set(i, key); all[0].act({ t: 'next' }); } return; }
        if (x.v.turn === i) { done.set(i, key); all[i].act(botMove(x.v, 'mittel', rnd)); }
      });
      await new Promise((r) => { setTimeout(r, 2); });
    }
    for (const { to, text } of N.log) {
      const d = JSON.parse(text);
      if (d.k !== 'v') { assert.ok(d.k === 'a' ? to === 'h0' : !/hand|deck|known/.test(text)); continue; }
      assert.equal(d.m.me, Number(to[1])); assert.equal(d.v.me, d.m.me);
      assert.ok(!('mem' in d.v) && !('hands' in d.v) && Number.isInteger(d.v.deck) && d.v.players.every((p) => Number.isInteger(p.count)));
      if (d.v.turn !== d.v.me) assert.equal(d.v.drawn, null);
    }
    assert.ok(N.log.length > 100);
    assert.ok(errs.every((e) => /Zu spät/.test(e)), errs.join());
  } finally { all.forEach((x) => x.stop()); }
});

test('Einstellungen: fremder Inhalt wird sauber, das Formular schaltet alles', () => {
  for (const raw of [null, 5, 'x', [], { length: '10', swap: 1, order: '<b>', timer: 99 }]) assert.deepEqual(settings.normalize(raw), DEFAULTS);
  assert.deepEqual(settings.problems(DEFAULTS, 4), []);
  assert.equal(settings.problems(DEFAULTS, 1).length, 1); assert.equal(settings.problems(DEFAULTS, 7).length, 1);
  let c = DEFAULTS;
  for (const [k, v] of [['length', '7'], ['order', 'frei'], ['skip', 'naechster'], ['flag', 'hint'], ['flag', 'swap'], ['timer', '60']]) c = applyInput(c, k, v);
  assert.deepEqual(c, { mode: 'stock', length: 7, order: 'frei', swap: true, skip: 'naechster', hint: false, timer: 60 });
  assert.ok(formHTML(c).includes('7 Stockwerke'));
  c = applyInput(c, 'mode', 'punkte');
  assert.equal(c.order, 'fest'); assert.ok(!formHTML(c).includes('Frei wählen'));
});

test('Texte und Zeichnungen: jedes Ereignis ergibt einen Satz, nichts bleibt leer', () => {
  const bad = /undefined|null|NaN/;
  for (let k = 0; k < 6; k++) {
    const s = game(2 + k % 5, { length: 5, swap: true, order: k % 2 ? 'frei' : 'fest' }, k, 'mittel');
    run(s, dice(k), { each: () => {
      const e = s.ev[s.ev.length - 1];
      for (const seat of [0, null]) { const v = viewFor(s, seat); const t = eventText(e, v); assert.ok(t && /^[A-ZÄÖÜ]/.test(t) && !bad.test(t), JSON.stringify(e) + t); }
    } });
    assert.ok(/gewinn/.test(winText(viewFor(s, 0))));
    for (const l of s.laid) if (l) { assert.ok(!bad.test(layText(l.melds))); for (const m of l.melds) { assert.ok(!bad.test(meldText(m))); assert.ok(!bad.test(meldSVG(m, 14))); } }
  }
  for (let c = 0; c < DECK; c++) assert.ok(!bad.test(cardSVG(c) + cardName(c)));
  for (const cfg of [{}, { order: 'frei', length: 7 }, { mode: 'punkte', length: 5 }, { swap: true, skip: 'naechster' }]) assert.ok(!bad.test(rulesHTML(normalize(cfg))));
  const all = Array.from({ length: DECK }, (_, i) => i);
  for (const by of ['num', 'color']) assert.equal(new Set(sortHand(all, by)).size, DECK);
});
