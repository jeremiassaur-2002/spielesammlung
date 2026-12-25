// Werwolf: Texte, Anordnung, Einstellungen und eine ganze Partie über das Netz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { NAMEN } from '../src/namen.js';
import { rulesFor, nightMove, secretOf, targetsOf } from '../src/werwolf/rules.js';
import { DEFAULTS, normalize, problems } from '../src/werwolf/config.js';
import { probe } from '../src/werwolf/probe.js';
import { HOUSE, LABEL, layout, seatOrder } from '../src/werwolf/layout.js';
import { ROLLEN, chronicle, didWin, esc, headline, mmss, newsLines, noseLine, panel, readAloud, reportTitle, rulesHTML, voteLine, voteList } from '../src/werwolf/text.js';
import { houseState, shorts, fitSize } from '../src/werwolf/ui.js';
import { applyInput, chips, formHTML, settings } from '../src/werwolf/settings.js';
import { badge, house, portrait } from '../src/werwolf/art.js';

const KAPUTT = /undefined|NaN|null|\[object|  |\.\./;
const flat = (x) => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(flat) : x && typeof x === 'object' ? Object.values(x).flatMap(flat) : []);

test('Texte: in 80 Partien steht für jeden Platz zu jeder Zeit ein sauberer Text da', () => {
  const heads = new Set();
  for (let k = 0; k < 80; k++) {
    const rnd = makeDice(makeRng(900 + k)); const clock = { t: 0 }; const R = rulesFor('g0', () => clock.t); const n = 5 + (k % 12); const b = () => rnd.chance(0.5);
    let cfg = normalize({ jaeger: b(), amor: b(), hexe: b(), zeigen: b(), blick: b() ? 'rolle' : 'wolf', wahl: b() ? 'geheim' : 'offen', tote: b() ? 'alles' : 'dorf', leiter: b() && n > 5 ? 'erzaehlt' : 'spielt' });
    if (problems(cfg, n).length) cfg = normalize({ hexe: false });
    const s = R.create({ players: Array.from({ length: n }, (_, i) => ({ id: 'g' + i, name: 'N' + i })), cfg, rnd });
    const look = () => {
      for (let i = -1; i < n; i++) {
        const v = JSON.parse(JSON.stringify(R.view(s, i < 0 ? null : i))); const x = secretOf(v); const can = targetsOf(v, x);
        for (const ui of [{}, { z: can[0] ?? -1, y: can[1] ?? -1, h: true }, { z: x.z ?? -1, y: x.y ?? -1, seen: true }]) {
          const p = panel(v, x, ui, i === 0);
          for (const t of flat([p, headline(v), readAloud(v), newsLines(v), reportTitle(v), voteLine(v), voteList(v)])) assert.doesNotMatch(t, KAPUTT, `${v.phase}: ${t}`);
          assert.ok(p.big || p.lines.length, v.phase);
          heads.add(p.big);
          v.p.forEach((_, j) => { const h = houseState(v, x, j, ui); assert.doesNotMatch(house(j, h), /undefined|NaN/); assert.ok(h.marks.every((m) => typeof m === 'string')); });
        }
        if (v.phase === 'ende') { for (const t of flat([chronicle(v), noseLine(v)])) assert.doesNotMatch(t, KAPUTT, t); assert.ok(chronicle(v).length); }
        // Wer nichts wissen darf, dem verrät auch das Bild nichts.
        if (i >= 0 && ['dorf', 'jaeger'].includes(x.r) && !x.alle && v.phase !== 'ende') v.p.forEach((p, j) => { const h = houseState(v, x, j, {}); assert.equal(h.wolf, false); if (!p.role) assert.ok(!h.marks.some((m) => m.includes('ww-c'))); });
      }
    };
    let steps = 0; look();
    while (!R.over(s) && steps++ < 3000) {
      const w = R.turn(s); const before = s.phase + s.n;
      if (w.length) { const i = rnd.pick(w); R.act(s, i, probe(R.view(s, i), 'mittel', rnd), rnd); } else { const a = R.auto(s); clock.t += a.ms; R.act(s, -1, a.a, rnd); }
      if (before !== s.phase + s.n || rnd.chance(0.1)) look();
    }
    assert.ok(R.over(s));
  }
  assert.ok(heads.size > 20, `${heads.size} verschiedene Überschriften`);
});

test('Wer gewinnt, und Namen können nichts einschleusen', () => {
  const p = ['wolf', 'dorf', 'leiter', 'hexe'].map((role, i) => ({ role, name: 'N' + i }));
  assert.deepEqual(p.map((_, i) => didWin({ win: 'dorf', p }, i)), [false, true, false, true]);
  assert.deepEqual(p.map((_, i) => didWin({ win: 'wolf', p }, i)), [true, false, false, false]);
  assert.deepEqual(p.map((_, i) => didWin({ win: 'liebe', couple: [0, 1], p }, i)), [true, true, false, false]);
  assert.equal(esc('<img src=x onerror="a(\'1\')">&'), '&lt;img src=x onerror=&quot;a(&#39;1&#39;)&quot;&gt;&amp;');
  assert.equal(mmss(0), '0:00'); assert.equal(mmss(61000), '1:01'); assert.equal(mmss(-5), '0:00');
});

test('Offene Wahl als Liste, geheime Wahl verrät nichts', () => {
  const p = ['Ada', 'Ben', 'Cem', 'Dana'].map((name) => ({ name })); const v = { me: 1, p, phase: 'tag', cfg: { wahl: 'offen' }, votes: [1, 0, 1, -1] };
  assert.deepEqual(voteList(v), [{ titel: 'Gegen dich: 2', wer: 'Ada, Cem' }, { titel: 'Gegen Ada: 1', wer: 'Du' }, { titel: 'Enthalten: 1', wer: 'Dana' }]);
  assert.deepEqual(voteList({ ...v, cfg: { wahl: 'geheim' } }), []);
  assert.deepEqual(voteList({ ...v, phase: 'bericht', kind: 'urteil', votes: null, cfg: { wahl: 'geheim' }, res: { votes: null } }), []);
});

test('Dorf: Häuser und Schilder überlappen nirgends und bleiben im Bild', () => {
  for (const [W, H] of [[320, 232], [360, 330], [390, 520], [412, 560], [540, 320], [768, 640], [860, 690], [1100, 900]]) for (let n = 4; n <= 16; n++) {
    const L = layout(n, W, H); const box = L.slots.map(({ x, y }) => ({ l: x - L.cell / 2, r: x + L.cell / 2, t: y - L.h, b: y + LABEL }));
    assert.equal(L.slots.length, n);
    box.forEach((a, i) => {
      assert.ok(a.l >= -0.5 && a.r <= W + 0.5 && a.t >= -1 && a.b <= H + 0.5, `${n} in ${W}x${H}: Haus ${i} im Bild`);
      box.forEach((c, j) => { if (j > i) assert.ok(a.r <= c.l + 0.5 || c.r <= a.l + 0.5 || a.b <= c.t + 0.5 || c.b <= a.t + 0.5, `${n} in ${W}x${H}: ${i} und ${j}`); });
    });
    assert.ok(L.cell >= 48 && L.h > HOUSE.h * 0.29, `${n} in ${W}x${H}: antippbar`);
    assert.ok(L.slots.every((p) => p.y <= L.slots[0].y + 15), 'das eigene Haus steht unten');
  }
  assert.deepEqual(seatOrder(5, 2, -1), [2, 3, 4, 0, 1]); assert.deepEqual(seatOrder(5, 2, 4), [2, 3, 0, 1]); assert.deepEqual(seatOrder(5, 4, 4), [0, 1, 2, 3]); assert.deepEqual(seatOrder(3, null, -1), [0, 1, 2]);
  assert.deepEqual(shorts(['Anna', 'Ben', 'Anton', '']), ['An', 'B', 'An', '?']);
  assert.equal(fitSize('Jo', 60), 16); assert.equal(fitSize('Maximiliane-Sophie', 40), 11);
});

test('Einstellungen: jeder Knopf wirkt, Rollen lassen sich einzeln schalten', () => {
  assert.equal(settings.normalize(undefined).seherin, true);
  for (const [k, v] of [...formHTML(DEFAULTS).matchAll(/data-k="(\w+)" data-v="(\w+)"/g)].map((m) => m.slice(1))) {
    const c = applyInput(DEFAULTS, k, v); assert.deepEqual(normalize(c), c);
    assert.equal(String(c[k] === true ? 'ja' : c[k] === false ? 'nein' : c[k]), v, `${k}=${v}`);
    assert.match(formHTML(c), new RegExp(`data-k="${k}"[^>]*class="on"|data-k="${k}"`));
  }
  assert.equal(applyInput(DEFAULTS, 'amor', 'ja').amor, true); assert.equal(applyInput(DEFAULTS, 'hexe', 'nein').hexe, false);
  assert.deepEqual(chips({}), ['Werwölfe nach Spielerzahl', 'Seherin', 'Heiler', 'Hexe', '3 min am Tag']);
  assert.match(rulesHTML(normalize({ amor: true }), 8), /Amor/); assert.doesNotMatch(rulesHTML(DEFAULTS, 8), /Amor|Jäger/);
  for (const r of Object.keys(ROLLEN)) for (const svg of [portrait(r), badge(r)]) assert.doesNotMatch(svg, /undefined|NaN/);
  assert.ok(NAMEN.werwolf);
});

// ---------- Ganze Partie über das Netz ----------
class Net {
  constructor(loss) { this.rooms = new Map(); this.log = []; this.loss = loss; this.r = makeRng(5); }
  room(id) {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => {
      const text = JSON.stringify(data); this.log.push({ from: id, to, text, priv });
      if (this.r() / 4294967296 < this.loss) return;
      setTimeout(() => { const x = this.rooms.get(to); if (x) for (const f of [...x.subs.game]) f({ from: id, data: JSON.parse(text), priv }); }, 1);
    };
    const room = { subs, on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: () => true, sendGame: (o) => { for (const k of this.rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
    this.rooms.set(id, room);
    return room;
  }
}
for (const loss of [0, 0.15]) test(`Netz: sieben Handys spielen zu Ende, keine fremde Rolle geht hinaus (Verlust ${loss})`, async () => {
  const net = new Net(loss); const N = 7; const views = []; const rnd = makeDice(makeRng(31)); const R = rulesFor('h0');
  const roster = Array.from({ length: N }, (_, i) => ({ id: 'h' + i, name: 'H' + i })); const saved = {};
  const ctx = (id) => ({ room: net.room(id), me: id, host: 'h0', isHost: id === 'h0', roster, gameId: 'g1', cfg: normalize({ wahl: 'geheim', zeigen: false }), save: (x) => { saved.x = x; }, load: () => null });
  const h = (i) => ({ onView: (v) => { views[i] = v; }, onStatus() {} });
  const host = new Host(ctx('h0'), R, h(0), { delay: 0.003, pulse: 60, refill: 1, rnd: makeDice(makeRng(8)) });
  const all = [host]; for (let i = 1; i < N; i++) all[i] = new Client(ctx('h' + i), R, h(i), { resend: 40, ask: 20 });
  const role = host.s.role.slice();
  try {
    const t = Date.now();
    while (host.s.phase !== 'ende') {
      if (Date.now() - t > 25000) throw new Error('Zeit abgelaufen in ' + host.s.phase);
      views.forEach((v, i) => { if (v && !all[i].busy && host.s.phase === v.phase && host.s.n === v.n && R.turn(host.s).includes(i)) all[i].act(probe(v, 'mittel', rnd)); });
      await new Promise((r) => { setTimeout(r, 4); });
    }
    const hidden = net.log.filter((l) => l.from === 'h0').map((l) => ({ ...l, d: JSON.parse(l.text) })).filter((l) => l.d.k === 'v');
    assert.ok(hidden.length > 100);
    for (const l of hidden) {
      const i = Number(l.to.slice(1)); assert.equal(l.priv, true); const { v } = l.d; const x = secretOf(v);
      assert.equal(x.r, role[i]); assert.equal(x.alle, undefined);
      if (v.phase === 'ende') continue;
      assert.ok(v.p.every((p) => p.role === null), 'keine Rolle im offenen Teil');
      if (role[i] !== 'wolf') assert.ok(!('m' in x) && !('o' in x));
    }
    // Was die Handys schicken, ist nachts für alle gleich lang.
    const moves = net.log.filter((l) => l.to === 'h0').map((l) => JSON.parse(l.text)).filter((d) => d.k === 'a' && d.a.t === 'nacht');
    assert.equal(new Set(moves.map((d) => JSON.stringify(d.a).length)).size, 1); assert.ok(moves.length > 10);
  } finally { all.forEach((x) => x.stop()); }
});

test('Netz: gefälschte Züge für fremde Plätze oder als Tote bewirken nichts', () => {
  const net = new Net(0); const R = rulesFor('h0'); const roster = Array.from({ length: 6 }, (_, i) => ({ id: 'h' + i, name: 'H' + i }));
  const host = new Host({ room: net.room('h0'), me: 'h0', host: 'h0', isHost: true, roster, gameId: 'g1', cfg: {}, save() {}, load: () => null }, R, { onView() {}, onStatus() {} }, { delay: 100, refill: 1, rnd: makeDice(makeRng(8)) });
  try {
    const raw = (from, a, priv = true) => host.receive({ from, priv, data: { u: 'p', g: 'g1', k: 'a', id: 'x' + net.log.length + Math.random(), q: host.seq, a } });
    for (let i = 0; i < 6; i++) host.apply(i, { t: 'rolle' });
    host.apply(-1, { t: 'zeit' }); assert.equal(host.s.phase, 'nacht');
    const dorf = host.s.role.findIndex((r, i) => r === 'dorf' && i > 0); const other = [1, 2, 3, 4, 5].find((i) => i !== dorf); const q = host.seq;
    raw('h' + dorf, { t: 'zeit' }); raw('h' + dorf, { t: 'weiter' }); raw('h' + dorf, { t: 'neu' }); raw('h' + dorf, { t: 'wahl', z: other }); raw('fremd', nightMove(other)); raw('h' + dorf, nightMove(other), false); raw('h' + dorf, { ...nightMove(other), seat: other, w: 'xx' });
    host.s.alive[dorf] = false; raw('h' + dorf, nightMove(other));
    assert.equal(host.seq, q);
  } finally { host.stop(); }
});
