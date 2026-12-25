import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { makeRules, cleanAction } from '../src/durak/rules.js';
import { viewFor, looksRight, fromView } from '../src/durak/view.js';
import { waiting, stageOf, applyAction, legalFor } from '../src/durak/engine.js';
import { makeRand, botAction, hiddenIds } from '../src/durak/bots.js';
import { settings, formHTML, applyInput } from '../src/durak/settings.js';
import { DEFAULTS, normalize, foolName } from '../src/durak/config.js';
import { eventText, rulesHTML, theCard, taskText } from '../src/durak/text.js';
import { cardKey, cardId } from '../src/durak/cards.js';
import { replay, pairGrid } from '../src/durak/ui.js';
import { seatBox } from '../src/ui/tisch.js';
import { topPoints } from '../src/durak/platz.js';
import { makeDeck } from '../src/deck.js';
import { c, cs, game, setup, randomAction } from './durak-helpers.js';

// Nachgebauter Raum: verlustbehaftet, mit geprüftem Absender nur bei sendTo.
class Net {
  constructor(loss) { this.rooms = new Map(); this.log = []; this.loss = loss; this.r = makeRand(1); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => {
      const text = JSON.stringify(data);
      this.log.push({ to, text, priv });
      if (this.r() < this.loss) return;
      setTimeout(() => { const x = this.rooms.get(to); if (x) for (const f of [...x.subs.game]) f({ from: id, data: JSON.parse(text), priv }); }, 1);
    };
    const room = { subs, on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: () => true, sendGame: (o) => { for (const k of this.rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
    this.rooms.set(id, room);
    return room;
  }
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(fn, ms = 8000) { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await wait(4); } }

function table({ humans = 3, bots = 1, cfg = {}, loss = 0, delay = 0.004, lvl = 'mittel' } = {}) {
  const net = new Net(loss);
  const roster = [...Array.from({ length: humans }, (_, i) => ({ id: 'h' + i, name: 'H' + i })), ...Array.from({ length: bots }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl }))];
  const ctx = (i) => ({ room: net.room('h' + i), me: 'h' + i, host: 'h0', isHost: i === 0, roster, gameId: 'g1', cfg });
  const rules = makeRules('h0', { budgetMs: 4 });
  const views = []; const errs = [];
  const on = (i) => ({ onView: (v, m) => { views[i] = v; v.q = m.q; }, onStatus: (x) => { if (x.err) errs.push([i, x.err]); } });
  const host = new Host(ctx(0), rules, on(0), { delay, pulse: 60, refill: 2, rnd: makeDice(makeRng(7)) });
  const all = [host];
  for (let i = 1; i < humans; i++) all[i] = new Client(ctx(i), rules, on(i), { resend: 40, ask: 30 });
  return { net, host, all, views, errs, stop() { all.forEach((x) => x.stop()); } };
}
// Zug eines Menschen allein aus seiner Sicht.
function human(v, r) {
  const L = v.legal;
  if (!L || !L.act) return null;
  const pick = (a) => a[Math.floor(r() * a.length)];
  if (L.swap) return { t: 'swap' };
  if (L.shift.length && r() < 0.5) return { t: 'shift', cards: [pick(L.shift)] };
  for (const on of Object.keys(L.beat)) return L.beat[on].length ? { t: 'beat', on: Number(on), card: pick(L.beat[on]) } : { t: 'take' };
  if (L.lay.length && (v.stage === 'lead' || r() < 0.5)) return { t: 'lay', cards: [pick(L.lay)] };
  return L.done ? { t: 'done', tab: v.tab } : null;
}

for (const [name, o] of [['klassisch', {}], ['mit allem', { cfg: { shift: true, swap: true, deck: 52 }, lvl: 'schwer' }], ['mit Verlusten', { cfg: { shift: true }, loss: 0.12 }], ['nur der Angreifer', { cfg: { others: false, deck: 24 }, lvl: 'leicht' }]]) {
  test(`Drei Handys und ein Computer spielen über das Netz zu Ende: ${name}`, async () => {
    const T = table(o);
    const r = makeRand(4);
    const last = [];
    const bad = [];
    const old = console.error; console.error = (...x) => bad.push(x.join(' '));
    try {
      await until(() => {
        T.views.forEach((v, i) => {
          if (!v || (i && T.all[i].busy) || last[i] === v.q) return;
          const a = human(v, r);
          if (a) { last[i] = v.q; T.all[i].act(a); }
        });
        return T.host.s.phase === 'end' && T.views.length === 3 && T.views.every((v) => v.stage === 'end');
      }, 25000);
      assert.deepEqual(T.views[1].result, T.host.s.result);
      assert.deepEqual(bad, []);
      // Nichts, was über das Netz ging, enthält eine fremde Hand: Jede Sicht hat nur die Karten des Empfängers.
      for (const m of T.net.log) {
        const d = JSON.parse(m.text);
        if (d.k === 'v') { assert.ok(m.priv); assert.equal(d.v.me, Number(m.to[1])); assert.ok(!/"(hands|deck|known|picked|mem)":[[{]/.test(m.text)); }
        if (!m.priv) assert.deepEqual(Object.keys(d).sort(), ['g', 'k', 'q', 'u']);
      }
      // Die nächste Runde startet nur der Spielleiter.
      T.all[1].act({ t: 'next' });
      await until(() => T.errs.some(([i, e]) => i === 1 && /Spielleiter/.test(e)));
      assert.equal(T.host.s.round, 1);
      T.host.act({ t: 'next' });
      assert.equal(T.host.s.round, 2);
    } finally { console.error = old; T.stop(); }
  });
}

test('Die Sicht verrät weder fremde Karten noch, wer mit dem Nachlegen fertig ist', () => {
  let s = setup(['d7 c7 cK', 'dB s8 h9 hK', 's7 sB sD'], { deck: 'c6 c8 h6' });
  s = applyAction(applyAction(s, { t: 'lay', seat: 0, cards: cs('d7') }), { t: 'beat', seat: 1, card: c('dB'), on: c('d7') });
  const before = JSON.stringify(viewFor(s, 1));
  const t = applyAction(s, { t: 'done', seat: 2 });
  assert.equal(JSON.stringify(viewFor(t, 1)), before);
  assert.equal(viewFor(t, 2).done, true);
  assert.deepEqual(viewFor(t, 1).waiting, []);
  for (let seat = -1; seat < 3; seat++) {
    const v = viewFor(s, seat < 0 ? null : seat);
    assert.ok(looksRight(JSON.parse(JSON.stringify(v))));
    assert.equal(v.mem, undefined);
    const seen = new Set(); JSON.stringify(v, (k, x) => { if (['hand', 'ids', 'lay', 'cards'].includes(k) && Array.isArray(x)) x.forEach((id) => seen.add(id)); return x; });
    s.hands.forEach((h, i) => { if (i !== seat) h.forEach((id) => assert.ok(!seen.has(id))); });
    s.deck.slice(1).forEach((id) => assert.ok(!seen.has(id)));
  }
  const g = viewFor(s, null);
  assert.equal(g.me, null); assert.deepEqual(g.hand, []); assert.equal(g.legal, null);
});

test('Gezogene Karten sieht nur, wer sie zieht', () => {
  let s = setup(['d7 cK', 'dB s8'], { deck: 'c6 c7 c8 c9 c10 cB cD dA h6' });
  s = applyAction(applyAction(applyAction(s, { t: 'lay', seat: 0, cards: cs('d7') }), { t: 'beat', seat: 1, card: c('dB'), on: c('d7') }), { t: 'done', seat: 0 });
  const ev = (seat) => viewFor(s, seat).ev.filter((e) => e.e === 'draw');
  assert.deepEqual(ev(0).map((e) => !!e.ids), [true, false]);
  assert.deepEqual(ev(1).map((e) => !!e.ids), [false, true]);
  assert.deepEqual(ev(null).map((e) => !!e.ids), [false, false]);
});

test('Ein Computer rechnet mit seiner Sicht genauso wie mit dem vollen Stand', () => {
  const r = makeRng(5); const pick = (n) => r() % n;
  for (let k = 0; k < 40; k++) {
    let s = game(2 + (k % 5), { deck: [24, 36, 52][k % 3], shift: true, swap: true }, k + 1);
    s.players.forEach((p) => { p.bot = true; });
    for (let j = 0; j < 12 + k && s.phase !== 'end'; j++) s = applyAction(s, randomAction(s, pick));
    if (s.phase === 'end') continue;
    for (const i of waiting(s)) {
      const t = fromView(JSON.parse(JSON.stringify(viewFor(s, i))));
      assert.deepEqual(legalFor(t, i), legalFor(s, i));
      assert.deepEqual(hiddenIds(t, i), hiddenIds(s, i));
      for (const lvl of ['leicht', 'mittel']) assert.deepEqual(botAction(t, i, lvl, { rand: makeRand(k) }), botAction(s, i, lvl, { rand: makeRand(k) }));
    }
  }
});

test('Der Spielleiter nimmt nur erlaubte Züge an, „fertig“ nur für den Tisch, den man gesehen hat', () => {
  const R = makeRules('p0'); const rnd = makeDice(makeRng(2));
  let s = setup(['d7 c7 cK', 'dB s8 h9 hK', 's7 sB sD'], { deck: 'c6 c8 h6' });
  const no = (seat, a) => assert.throws(() => R.act(structuredClone(s), seat, a, rnd), /./);
  const good = { t: 'lay', cards: cs('d7') };
  no(1, good); no(2, good); no(1, { ...good, seat: 0 }); no(2, { t: 'lay', cards: cs('s7') });
  no(1, { t: 'next' }); no(0, { t: 'next' }); no(0, { t: 'idle' }); no(0, { t: '__proto__' }); no(-1, good); no(0, { t: 'lay', cards: ['x'] });
  R.act(s, 0, good, rnd);
  R.act(s, 1, { t: 'beat', card: c('dB'), on: c('d7') }, rnd);
  no(2, { t: 'done', tab: s.tab - 1 }); no(2, { t: 'done' });
  R.act(s, 2, { t: 'done', tab: s.tab }, rnd);
  assert.ok(s.done[2]);
});

test('Wer nichts nachlegen kann, muss nichts tippen; wer kann, wird gefragt', () => {
  const R = makeRules('p0'); const rnd = makeDice(makeRng(2));
  const s = setup(['d7 c7 cK', 'dB s8 h9 hK', 's9 sD'], { deck: 'c6 c8 h6' });
  R.act(s, 0, { t: 'lay', cards: cs('d7') }, rnd);
  assert.equal(R.auto(s), null);
  R.act(s, 1, { t: 'beat', card: c('dB'), on: c('d7') }, rnd);
  assert.deepEqual(R.auto(s).a, { t: 'idle' });
  R.act(s, -1, { t: 'idle' }, rnd);
  assert.deepEqual(waiting(s), [0]);
  assert.equal(R.auto(s), null);
  const { bout } = s;
  R.act(s, 0, { t: 'done', tab: s.tab }, rnd);
  assert.equal(s.bout, bout + 1);
});

test('cleanAction lässt nur bekannte Felder durch, looksRight nur saubere Sichten', () => {
  assert.equal(cleanAction({ t: 'next', seed: [1] }), null);
  assert.equal(cleanAction('take'), null);
  assert.deepEqual(cleanAction({ t: 'beat', card: 3, on: 99, seat: 2, cards: [1, 'x'], x: 1 }), { t: 'beat', card: 3 });
  const v = JSON.parse(JSON.stringify(viewFor(game(3), 0)));
  assert.ok(looksRight(v));
  for (const bad of [null, {}, { ...v, n: 9 }, { ...v, trump: '<b>' }, { ...v, hand: ['<img>'] }, { ...v, table: [{ a: 1, by: 7, d: null }] }, { ...v, players: [] }, { ...v, up: 99 }, { ...v, ev: [{ i: 1, e: 'x', seat: 'a' }] }]) assert.ok(!looksRight(bad));
});

test('Karten heißen wie im gemeinsamen Deck', () => {
  for (const size of [24, 36, 52]) for (const k of makeDeck(size)) assert.equal(cardKey(cardId(k)), k);
  assert.equal(theCard(c('dB')), 'den Karo-Buben');
  assert.equal(theCard(c('sA')), 'das Pik-Ass');
});

test('Wer verliert, heißt wie das Spiel in der Namensdatei, ohne Artikel', () => {
  assert.equal(foolName('Durak'), 'Durak');
  assert.equal(foolName('Der Dumme'), 'Dumme');
  assert.equal(foolName('Die'), 'Die');
});

test('Einstellungen: jeder fremde Inhalt wird sauber, das Formular schaltet jede Regel', () => {
  for (const raw of [null, 5, 'x', [], { deck: '36', shift: 1, start: '<b>', until: 99, timer: -1 }]) assert.deepEqual(settings.normalize(raw), DEFAULTS);
  assert.deepEqual(settings.problems(DEFAULTS, 4), []);
  assert.equal(settings.problems(DEFAULTS, 1).length, 1);
  let x = DEFAULTS;
  for (const [k, v] of [['deck', '24'], ['rule', 'shift'], ['rule', 'others'], ['rule', 'swap'], ['start', 'durak'], ['until', '3'], ['timer', '30']]) x = applyInput(x, k, v);
  assert.deepEqual(x, { deck: 24, shift: true, others: false, swap: true, start: 'durak', until: 3, timer: 30 });
  assert.ok(formHTML(x).includes('vier Karten'));
  assert.ok(settings.chips(x).includes('24 Karten'));
});

test('Texte: Jedes Ereignis und jede Aufgabe ergibt einen Satz, fremde Namen bleiben Text', () => {
  const r = makeRng(9); const pick = (n) => r() % n;
  for (let k = 0; k < 12; k++) {
    let s = game(2 + (k % 5), { shift: k % 2 === 0, swap: true }, k + 3);
    for (let j = 0; j < 400 && s.phase !== 'end'; j++) {
      for (const seat of [null, 0, 1]) { const v = viewFor(s, seat); const t = taskText(v); assert.ok(t.big && !/undefined|null|NaN/.test(t.big + t.small), JSON.stringify(t)); }
      s = applyAction(s, randomAction(s, pick));
    }
    const v = viewFor(s, 0);
    for (const e of s.ev) { const t = eventText(e, v); assert.ok(t === null || (/^[A-ZÄÖÜ]/.test(t) && !/undefined|null|NaN/.test(t)), e.e + ': ' + t); }
  }
  for (const start of ['links', 'durak', 'trumpf']) assert.ok(!/undefined/.test(rulesHTML(normalize({ start, swap: true, shift: true, until: 3 }), 6)));
});

test('Der letzte Zug eines Angriffs bleibt sichtbar, auch wenn gleich abgeräumt wird', () => {
  let s = setup(['d7 cK', 'dB s8'], { deck: 'c6 c7 c8 c9 c10 cB cD dA h6', cfg: { others: false } });
  s.limit = 1;
  s = applyAction(s, { t: 'lay', seat: 0, cards: cs('d7') });
  const old = viewFor(s, 0);
  s = applyAction(s, { t: 'beat', seat: 1, card: c('dB'), on: c('d7') });
  const now = viewFor(s, 0);
  assert.equal(now.table.length, 0);
  const evs = now.ev.filter((e) => e.i > old.ev.at(-1).i);
  assert.deepEqual(replay(old.table, evs.slice(0, evs.findIndex((e) => e.e === 'beaten'))), [{ a: c('d7'), by: 0, d: c('dB') }]);
  assert.equal(old.table[0].d, null);
});

test('Kartenpaare passen in jedes Feld', () => {
  for (const [w, h] of [[318, 190], [240, 110], [760, 200], [120, 200]]) for (let n = 1; n <= 6; n++) {
    const g = pairGrid(n, w, h);
    assert.ok(g.rows * g.cols >= n);
    assert.ok(g.cw === 26 || (g.cw * 1.36 * g.cols <= w + 1 && (g.cw * 1.92 + g.label) * g.rows <= h + 1), `${n} in ${w}x${h}`);
  }
});

test('Spieltisch mit Platz in der Mitte: Die Mitspieler sitzen oben, nichts überdeckt sich', () => {
  for (const [W, H] of [[320, 250], [320, 332], [320, 400], [360, 400], [390, 500], [430, 560], [768, 640], [1280, 460]]) for (let n = 1; n <= 5; n++) {
    const { w, h } = seatBox(n, W, H);
    const pts = topPoints(n, W, H);
    pts.forEach((p, i) => {
      assert.ok(p.x >= w / 2 && p.x <= W - w / 2 && p.y >= h / 2, `${n} auf ${W}x${H} im Bild`);
      if (n < 4 || H >= 400) assert.ok(p.y + h / 2 < H * 0.75, `${n} auf ${W}x${H} oben`); // auf niedrigen Tischen rücken viele etwas tiefer
      for (const q of pts.slice(0, i)) assert.ok(Math.abs(p.x - q.x) > w - 1 || Math.abs(p.y - q.y) > h - 1, `${n} auf ${W}x${H}`);
    });
  }
});
