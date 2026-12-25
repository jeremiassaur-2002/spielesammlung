// Computergegner: spielen ganze Partien nach den Regeln, schauen nicht in fremde Karten, und die Stufen sind verschieden stark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DECK } from '../src/skat/spiel.js';
import { dran, kopie, lege, legal, liste, loese, maske, punkte, spielstand, verteile, zahl } from '../src/skat/denk.js';
import { faktor, gefahr, grenze, paare, rat } from '../src/skat/bots.js';
import { mindestens } from '../src/skat/wertung.js';
import { rules, dice, playGame, table, act, moves, deal, cards } from './skat-helpers.js';

const json = (x) => JSON.parse(JSON.stringify(x));
const hand = (d, i, n) => d.slice(i, i + n).reduce((m, c) => m | (1 << c), 0);

test('Bitmasken: Karten, Augen, Spitzen', () => {
  assert.deepEqual(liste(maske(cards('kB h7 rA'))).sort(), cards('h7 kB rA')); assert.equal(zahl(-1), 32); assert.equal(punkte(-1), 120);
  const r = dice(4); for (let i = 0; i < 200; i++) { const m = hand(r.shuffle([...DECK.keys()]), 0, 12); ['k', 'p', 'h', 'r', 'grand'].forEach((art, a) => assert.equal(faktor(m, a) * [12, 11, 10, 9, 24][a], mindestens(liste(m), { art, hand: false }))); }
});

test('Endspiel: Die genaue Lösung stimmt mit stumpfem Durchprobieren überein', () => {
  const brute = (g) => {
    const p = dran(g); if (!g.t.length && !g.h[g.lead]) return g.a === 5 ? 1 : 0; if (g.a === 5 && g.won[g.solo]) return 0;
    let v = p === g.solo ? -1 : 999;
    for (const c of liste(legal(g.a, g.h[p], g.t.length ? g.t[0] : -1))) { const q = kopie(g); const b = q.pts[g.solo]; lege(q, p, DECK.indexOf(c)); const x = (g.a === 5 ? 0 : q.pts[g.solo] - b) + brute(q); v = p === g.solo ? Math.max(v, x) : Math.min(v, x); }
    return v;
  };
  const r = dice(5);
  for (let i = 0; i < 240; i++) { const d = r.shuffle([...DECK.keys()]); const k = 2 + (i % 3); const g = spielstand({ a: i % 6, solo: r.int(3), h: [0, 1, 2].map((j) => hand(d, j * k, k)), lead: r.int(3) }); if (i % 2) lege(g, dran(g), DECK.indexOf(liste(g.h[dran(g)])[0])); assert.equal(loese(g), brute(g), `Fall ${i}`); }
});

test('Verteilen: jede fremde Karte genau einmal, bekannte Lücken bleiben leer', () => {
  const r = dice(6);
  for (let i = 0; i < 200; i++) { const me = hand(r.shuffle([...DECK.keys()]), 0, 10); const w = verteile(~me, [0, 10, 10, 2], [0, 1 << (i % 4), 0], i % 5, r); assert.deepEqual([zahl(w[1]), zahl(w[2]), zahl(w[3]), w[1] | w[2] | w[3]], [10, 10, 2, ~me]); }
});

test('Drücken: nie Trumpf, solange anderes da ist; Null drückt die gefährlichen Karten', () => {
  assert.deepEqual(liste(paare(maske(cards('kB pB rB kA k10 kK k8 hA h10 hK p10 r7')), 0)[0]).sort(), cards('p10 r7'));
  assert.deepEqual(liste(paare(maske(cards('h7 h8 h9 p7 p8 p10 k7 k8 k9 r7 rA rK')), 5)[0]).sort(), cards('rA rK'));
  assert.equal(gefahr(maske(cards('h7 h9 hB'))), 0); assert.ok(gefahr(maske(cards('hA'))) > 5);
});

test('Reizen: starkes Blatt reizt, schwaches passt, nie über den Wert', () => {
  const V = cards('kB pB hB kA k10 kK kD pA hA r7'); const weak = cards('k7 k8 pD p9 p8 h9 hD r8 r9 rK');
  for (const l of ['leicht', 'mittel', 'schwer']) for (const pos of [0, 1, 2]) { assert.ok(grenze(V, pos, l, false).w >= 48, l); assert.equal(grenze(weak, pos, l, false).w, 0, l); }
  assert.ok(rat(V, 0).art); assert.equal(rat(weak, 0), null);
  const r = dice(9); for (let i = 0; i < 60; i++) { const h = r.shuffle(DECK).slice(0, 10); const g = grenze(h, i % 3, 'mittel', false); if (g.w && g.a < 5) assert.ok(g.w <= faktor(maske(h), g.a) * [12, 11, 10, 9, 24][g.a] * 2, 'viel zu hoch'); }
});

test('Ganze Partien mit allen Stufen und Regeln: jeder Zug ist erlaubt, die Punkte stimmen', async () => {
  const lv = ['leicht', 'mittel', 'mittel']; const seen = new Set();
  await Promise.all(Array.from({ length: 10 }, async (_, g) => {
    const n = 3 + (g % 3); const cfg = { runden: 3, ramsch: g % 2 === 0, kontra: g % 3 > 0, bock: g % 4 < 2, zaehl: g % 5 ? 'einfach' : 'turnier', augen: g % 2 === 1 }; let last = 0; const sum = Array(n).fill(0);
    const s = await playGame(Array.from({ length: n }, (_, i) => lv[(i + g) % 3]), cfg, g + 1, { check(x) {
      const all = [...x.hands.flat().filter(Boolean), ...x.skat, ...x.hist.map((t) => t[1])]; assert.equal(new Set(all).size, 32); assert.equal(all.length, 32);
      if (x.phase !== 'ende' || x.game === last) return;
      last = x.game; x.res.punkte.forEach((p, i) => { sum[i] += p; }); assert.deepEqual(x.score, sum); seen.add(x.res.art);
      if (x.res.solo !== undefined && !['null'].includes(x.res.art) && x.hands[x.solo].length === 0) assert.equal(x.res.augen + x.act.filter((i) => i !== x.solo).reduce((a, i) => a + x.pts[i], 0), 120);
      if (x.res.art === 'ramsch') assert.equal(x.res.pts.reduce((a, b) => a + b), 120);
    } });
    assert.equal(s.game, 3 * n);
  }));
  for (const x of ['grand', 'null', 'ramsch', 'passe']) assert.ok(seen.has(x), x);
});

// Fremde Karten vertauschen: Der Computer muss genauso spielen wie vorher.
test('Der Computer spielt gleich, egal welche Karten die anderen haben', async () => {
  for (const [lvl, N] of [['leicht', 10], ['mittel', 10], ['schwer', 2]]) for (let g = 1; g <= N; g++) {
    const s = table(3, { kontra: true, ramsch: true }, { seed: g + 20, bots: true });
    const go = (x) => rules.bot(json(rules.view(x, x.turn)), lvl, dice(g), { ms: 1e9 }); let played = 0;
    for (let k = 0; k < 60 && s.phase !== 'ende'; k++) {
      if (s.phase === 'stich') { act(s, { t: 'weiter' }, -1); continue; }
      const t = json(s); const me = t.turn; const pool = dice(g + 99).shuffle([...t.hands.flatMap((h, i) => (i === me || (i === t.solo && t.sp && t.sp.ouvert) ? [] : h)), ...(me === t.solo && t.weg ? [] : t.skat)]);
      t.hands = t.hands.map((h, i) => (i === me || (i === t.solo && t.sp && t.sp.ouvert) ? h : pool.splice(0, h.length))); if (!(me === t.solo && t.weg)) t.skat = pool;
      const a = await go(s); if (lvl !== 'schwer' || k < 14) assert.deepEqual(await go(t), a, `${lvl}, ${s.phase}`); if (a.t === 'karte') played++; act(s, a);
    }
    if (lvl === 'schwer') assert.ok(played > 6);
  }
});

test('Ohne Verlauf (Vertretung für einen Menschen) spielt der Computer trotzdem erlaubt', async () => {
  for (let g = 1; g <= 8; g++) {
    const s = table(3, { ramsch: true, kontra: true }, { seed: g }); const r = dice(g); assert.equal(rules.view(s, 0).hist, undefined);
    for (let k = 0; k < 80 && s.phase !== 'ende'; k++) { if (s.phase === 'stich') act(s, { t: 'weiter' }, -1); else act(s, await rules.bot(json(rules.view(s, s.turn)), g % 4 ? 'mittel' : 'schwer', r)); }
    assert.equal(s.phase, 'ende');
  }
});

test('Zur Not gibt es immer einen erlaubten Zug', () => {
  const s = moves(deal(3, {}, 'kB pB hB kA'), 'passe passe 18'); const safe = () => act(s, rules.safe(json(rules.view(s, s.turn))));
  safe(); assert.equal(s.phase, 'druecken'); safe(); assert.equal(s.phase, 'stiche');
  while (s.phase !== 'ende') if (s.phase === 'stich') act(s, { t: 'weiter' }, -1); else safe();
  const t = table(3); act(t, rules.safe(rules.view(t, 1))); assert.equal(t.turn, 2);
});

// Zwei gleiche Gegner, einer anders; die Plätze wechseln reihum.
async function duell(a, b, N, off = 0) {
  let x = 0; let y = 0;
  await Promise.all(Array.from({ length: N }, async (_, g) => { const me = g % 3; const s = await playGame([0, 1, 2].map((i) => (i === me ? a : b)), { runden: 4 }, off + g + 1); s.score.forEach((p, i) => { if (i === me) x += p; else y += p / 2; }); }));
  return [x / N, y / N];
}
test('Mittel schlägt leicht deutlich', async () => { const [x, y] = await duell('leicht', 'mittel', 15); assert.ok(y > x + 30, `mittel ${y}, leicht ${x}`); });
test('Schwer schlägt mittel', async () => { const [x, y] = await duell('schwer', 'mittel', 3); assert.ok(x > y, `schwer ${x}, mittel ${y}`); });
