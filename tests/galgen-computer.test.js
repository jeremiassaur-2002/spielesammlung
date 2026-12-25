// Computergegner und die Partie über ein nachgebautes Netz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rulesFor, valid } from '../src/galgen/rules.js';
import { withBots, bot, safe, candidates } from '../src/galgen/bots.js';
import { WORDS } from '../src/galgen/wort.js';
import { solo } from '../tools/galgen-levels.mjs';

const rules = withBots(rulesFor('h0'));
const LVL = ['leicht', 'mittel', 'schwer'];

test('Jede Stufe rät spürbar besser als die darunter', () => {
  const r = LVL.map((l) => solo(l, { n: 60 }).won);
  assert.ok(r[1] > r[0] + 0.15 && r[2] > r[1] + 0.1, r.join());
  const w = 'Hausboot Mondlandung Flaschenpost Gartenzwerg Kuscheltier Schaukelstuhl'.split(' ');
  assert.ok(solo('schwer', { n: 30, quelle: 'reihum', wort: w }).won > solo('leicht', { n: 30, quelle: 'reihum', wort: w }).won);
});

test('Nur Computer am Tisch: Jeder Zug ist erlaubt, jede Partie endet', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const rnd = makeDice(makeRng(seed));
    const cfg = { quelle: seed % 3 ? 'reihum' : 'computer', fehler: [5, 7, 10][seed % 3], weiter: seed % 2 ? 'nochmal' : 'naechster', schwere: LVL[seed % 3], anzahl: 3 };
    const n = 2 + (seed % 5);
    const s = rules.create({ players: Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true })), cfg, rnd });
    let k = 0;
    while (!rules.over(s)) {
      assert.ok(k++ < 2000);
      if (s.phase === 'offen') { rules.act(s, -1, rules.auto(s).a, rnd); continue; }
      const i = rules.turn(s)[0]; const v = JSON.parse(JSON.stringify(rules.view(s, i)));
      assert.ok(valid(v));
      if (seed % 4 === 0) rules.act(JSON.parse(JSON.stringify(s)), i, safe(v), rnd);
      rules.act(s, i, bot(v, LVL[k % 3], rnd), rnd);
    }
    assert.equal(s.nr, s.total);
  }
});

test('Der Computer denkt sich Wörter in seiner Stufe aus und nimmt keins zweimal', () => {
  const rnd = makeDice(makeRng(4)); const schon = [];
  for (let i = 0; i < 40; i++) { const a = bot({ phase: 'wort', schon }, 'leicht', rnd); assert.ok(!schon.includes(a.w)); assert.equal(WORDS.find((x) => x.w === a.w).lvl, 'leicht'); schon.push(a.w); }
});

test('Passende Wörter widersprechen nie dem, was aufgedeckt ist', () => {
  const v = { wort: ['', 'A', '', 'A', '', ''], ri: ['A'], fa: ['S'], fw: [], von: null, p: [], tipp: '' };
  const c = candidates(v, 'schwer');
  for (const w of c) assert.ok(w.length === 6 && w[1] === 'A' && w[3] === 'A' && !w.includes('S') && [...w].filter((x) => x === 'A').length === 2, w);
});

// ---------- Netz ----------
class Net {
  constructor() { this.rooms = new Map(); this.log = []; this.gone = new Set(); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => {
      const text = JSON.stringify(data); this.log.push({ from: id, to, text, priv });
      setTimeout(() => { const x = this.rooms.get(to); if (x && !this.gone.has(to)) for (const f of [...x.subs.game]) f({ from: id, data: JSON.parse(text), priv }); }, 1);
    };
    const room = { subs, on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: (x) => !this.gone.has(x), sendGame: (o) => { for (const k of this.rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
    this.rooms.set(id, room);
    return room;
  }
}
const until = async (fn, ms = 8000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await new Promise((r) => { setTimeout(r, 4); }); } };

test('Drei Handys, ein Computer, ein Zuschauer: Das Wort geht vor der Auflösung an niemanden außer den, der es sich ausgedacht hat', async () => {
  const net = new Net(); const views = []; const errs = [];
  const roster = [{ id: 'h0', name: 'H0' }, { id: 'h1', name: 'H1' }, { id: 'h2', name: 'H2' }, { id: 'b0', name: 'B0', bot: true, lvl: 'mittel' }];
  const ctx = (id) => ({ room: net.room(id), me: id, host: 'h0', isHost: id === 'h0', roster, gameId: 'g1', cfg: {}, save() {}, load: () => null });
  const h = (i) => ({ onView: (v, m) => { views[i] = { v, m }; }, onStatus: (x) => { if (x.err) errs.push(x.err); } });
  const host = new Host(ctx('h0'), rules, h(0), { delay: 0.002, pulse: 60, refill: 1, rnd: makeDice(makeRng(3)) });
  const all = [host, ...['h1', 'h2', 'gast'].map((id, k) => new Client(ctx(id), rules, h(k + 1), { resend: 40, ask: 20 }))];
  const WORT = ['MONDLANDUNG', 'FLASCHENPOST', 'GARTENZWERG'];
  const history = []; let mark = 0; const leaks = [];
  try {
    await until(() => {
      // Alles, was seit dem letzten Blick verschickt wurde, gegen das Wort prüfen, das zu dem Zeitpunkt geheim war.
      for (; mark < net.log.length; mark++) {
        const l = net.log[mark]; const d = JSON.parse(l.text);
        if (l.from !== 'h0' || d.k !== 'v') continue;
        assert.equal(l.priv, true);
        const { v } = d;
        if (v.phase !== 'raten') continue;
        const own = v.me !== null && v.me === v.von;
        if (!own) { if (v.geheim !== null || v.schon.length || !v.wort.includes('') || WORT.concat(host.s.schon.slice(v.nr - 1)).some((w) => l.text.includes(w))) leaks.push(l); }
      }
      views.forEach((x, i) => {
        if (!x || i > 2 || all[i].busy) return;
        const { v } = x;
        if (v.phase === 'wort' && v.turn === i) all[i].act({ t: 'wort', w: WORT[i], h: 'etwas' });
        else if (v.phase === 'raten' && v.turn === i) all[i].act({ t: 'b', b: 'ENISRATDHULCGMOBWFKZPV'.split('').find((c) => !v.ri.includes(c) && !v.fa.includes(c)) });
        else if (v.phase === 'offen' && !v.ready.includes(i)) { history[v.nr] = v.wort.join(''); all[i].act({ t: 'weiter' }); }
      });
      return views.length === 4 && views.every((x) => x && x.v.phase === 'ende');
    }, 15000);
    assert.deepEqual(leaks, []);
    assert.ok(WORT.every((w) => history.includes(w)), history.join());
    assert.equal(views[3].v.me, null); // Der Gast schaut nur zu.
  } finally { all.forEach((x) => x.stop()); }
});

test('Ist weg, wer sich das Wort ausdenken soll, springt ein Computer ein', async () => {
  const net = new Net(); const views = [];
  const roster = [{ id: 'h0', name: 'H0' }, { id: 'h1', name: 'H1' }];
  const seed = [1, 2, 3, 4, 5, 6].find((x) => rules.create({ players: roster, cfg: {}, rnd: makeDice(makeRng(x)) }).turn === 1);
  let t = 1000;
  net.gone.add('h1'); net.room('h1');
  const host = new Host({ room: net.room('h0'), me: 'h0', host: 'h0', isHost: true, roster, gameId: 'g', cfg: {}, save() {}, load: () => null }, rules, { onView: (v) => { views.push(v); } }, { delay: 0.002, pulse: 50, refill: 1, now: () => t, rnd: makeDice(makeRng(seed)) });
  try {
    assert.equal(host.s.turn, 1);
    host.presence(); t += 5000; host.presence(); host.plan();
    await until(() => host.s.phase === 'raten');
    assert.ok(WORDS.some((x) => x.w === host.s.wort)); assert.equal(views.at(-1).geheim, null);
  } finally { host.stop(); }
});
