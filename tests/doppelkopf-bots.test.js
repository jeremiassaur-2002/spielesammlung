// Computergegner: gültige Züge in jeder Einstellung, Verteilungen passen zum Wissen, Stufen in der richtigen Reihenfolge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rules, mayBePoor } from '../src/doppelkopf/rules.js';
import { situation, deal, giveBack, decide } from '../src/doppelkopf/bots.js';
import { ALL } from '../src/doppelkopf/fast.js';
import { isRe, isTrump, classOf, augenOf } from '../src/doppelkopf/cards.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const dice = (seed) => makeDice(makeRng(seed));
const copy = (x) => JSON.parse(JSON.stringify(x));
// Spielt eine Partie nur unter Computern. look(s, seat, v) sieht jeden Zug vorher. cards: Zufall fürs Geben, brain: fürs Denken.
function play(levels, { cfg = {}, cards = dice(1), brain = dice(2), look = () => {} } = {}) {
  const s = rules.create({ players: levels.map((lvl, i) => ({ id: 'p' + i, name: 'P' + i, bot: true, lvl })), cfg: { rounds: 4, ...cfg }, rnd: cards });
  for (let k = 0; !rules.over(s); k++) {
    assert.ok(k < 900, 'Partie endet nicht');
    const a = rules.auto(s);
    if (a) { rules.act(s, -1, a.a, cards); continue; }
    const seat = rules.turn(s)[0]; const v = copy(rules.view(s, seat));
    look(s, seat, v);
    rules.act(s, seat, rules.bot(v, levels[seat], brain), cards);
  }
  return s;
}

test('Computer: spielen in jeder Einstellung und Besetzung nur gültige Züge, die Punkte heben sich auf', () => {
  const kinds = new Set(); let seed = 1;
  for (const nines of [true, false]) for (const armut of [true, false]) for (const pigs of [true, false]) for (const n of [4, 5, 7]) {
    const s = play(Array.from({ length: n }, (_, i) => ['leicht', 'mittel'][i % 2]), { cfg: { nines, armut, pigs, bock: pigs, second: armut, rounds: 8 }, cards: dice(seed), brain: dice(seed++), look: (x) => kinds.add(x.kind) });
    assert.equal(s.points.reduce((a, b) => a + b, 0), 0);
    assert.equal(augenOf(s.log.flatMap((t) => t.cards.map((x) => x.c))), 240);
  }
  assert.deepEqual([...kinds].sort(), ['armut', 'hochzeit', 'normal', 'solo']);
});

test('Computer: gedachte Verteilungen halten sich an alles, was am Tisch zu sehen war', () => {
  let looked = 0; const rnd = dice(77);
  for (let seed = 1; seed <= 6; seed++) play(['mittel', 'mittel', 'mittel', 'mittel'], { cfg: { armut: true }, cards: dice(seed * 31), look: (s, seat, v) => {
    if (v.phase !== 'spiel') return;
    const x = situation(v);
    for (let k = 0; k < 2; k++) {
      const d = deal(v, x, rnd); assert.ok(d, 'es gibt immer eine Verteilung');
      const hands = d.hands.map((h) => h.map((c) => ALL[c])); looked++;
      hands.forEach((h, p) => assert.equal(h.length, v.counts[v.play[p]]));
      assert.deepEqual(hands[v.play.indexOf(seat)].slice().sort(), v.hand.slice().sort());
      const out = [...v.log.flatMap((t) => t.cards), ...(v.phase === 'stich' ? [] : v.trick)].map((c) => c.c);
      assert.equal(new Set([...hands.flat(), ...out]).size, 48, 'keine Karte doppelt oder verloren');
      // Wer eine Klasse nicht bedient hat, bekommt sie auch in Gedanken nicht.
      for (const t of v.log) for (const c of t.cards.slice(1)) { const need = classOf(t.cards[0].c, v.mode); if (classOf(c.c, v.mode) !== need) assert.ok(!hands[v.play.indexOf(c.seat)].some((h) => classOf(h, v.mode) === need), 'freie Farbe'); }
      // Wer sicher zu Kontra gehört, hat keine Kreuz-Dame, wer sicher zu Re gehört, hat oder hatte eine.
      if (v.kind === 'normal') v.play.forEach((i, p) => { const had = hands[p].some(isRe) || v.queens.includes(i); if (v.party[i]) assert.equal(had, v.party[i] === 're'); assert.equal(d.re[p], had); });
    }
  } });
  assert.ok(looked > 1000, String(looked));
});

test('Computer: Was jemand anderes auf der Hand hat, ändert den eigenen Zug nicht', () => {
  let n = 0;
  play(['mittel', 'leicht', 'mittel', 'leicht'], { cards: dice(4), look: (s, seat, v) => {
    if (v.phase !== 'spiel' || v.trick.length === 0 || ++n > 40) return;
    const other = copy(s); const foes = s.play.filter((i) => i !== seat);
    // Zwei fremde Hände tauschen ihre Karten ohne Kreuz-Damen: Der Computer merkt davon nichts.
    const [a, b] = foes; const free = (i) => other.hands[i].filter((c) => !isRe(c)); const x = free(a)[0]; const y = free(b)[0];
    if (!x || !y) return;
    other.hands[a][other.hands[a].indexOf(x)] = y; other.hands[b][other.hands[b].indexOf(y)] = x;
    for (const lvl of ['leicht', 'mittel']) assert.deepEqual(decide(copy(rules.view(other, seat)), lvl, dice(n)), decide(v, lvl, dice(n)));
  } });
  assert.ok(n > 40);
});

test('Armut: Zurück gehen gleich viele Karten, Trümpfe nur zur Not', () => {
  let seen = 0;
  for (let seed = 1; seed < 400 && seen < 25; seed++) {
    const rnd = dice(seed); const s = rules.create({ players: Array.from({ length: 4 }, (_, i) => ({ id: 'p' + i, name: 'P', bot: true, lvl: 'mittel' })), cfg: { armut: true }, rnd });
    const poor = s.play.find((i) => mayBePoor(s.hands[i], s.cfg)); if (poor === undefined) continue;
    for (const i of s.play.slice()) rules.act(s, i, { t: 'melde', w: i === poor ? 'armut' : 'gesund' }, rnd);
    const seat = s.turn; rules.act(s, seat, { t: 'nimm', ja: true }, rnd);
    if (s.phase !== 'geben') continue; // gar kein Trumpf zum Übergeben
    const v = copy(rules.view(s, seat)); const cards = giveBack(v); seen++;
    assert.equal(cards.length, v.armut.k); assert.ok(cards.every((c) => v.hand.includes(c)));
    if (v.hand.filter((c) => !isTrump(c, 'n')).length >= v.armut.k) assert.ok(!cards.some((c) => isTrump(c, 'n')));
    rules.act(s, seat, { t: 'gib', cards }, rnd);
    assert.deepEqual(s.play.map((i) => s.hands[i].length), [12, 12, 12, 12]);
  }
  assert.ok(seen >= 20, String(seen));
});

// Dieselben Karten zweimal, die Stufen tauschen die Plätze. Liefert den Vorsprung von A je Spiel und Platz.
function duel(A, B, deals, cfg = {}) {
  let sum = 0;
  for (let k = 1; k <= deals; k++) for (const flip of [0, 1]) {
    const lv = [0, 1, 2, 3].map((i) => ((k % 2 ? i % 2 : i >> 1) ^ flip ? B : A));
    play(lv, { cfg: { rounds: 4, ...cfg }, cards: dice(k * 1009), brain: dice(k * 7 + flip) }).points.forEach((p, i) => { if (lv[i] === A) sum += p; });
  }
  return sum / (deals * 2 * 4 * 2);
}
test('Computer: mittel ist stärker als leicht', () => {
  const a = duel('mittel', 'leicht', 40); const b = duel('mittel', 'leicht', 20, { nines: false, armut: true, pigs: true });
  assert.ok(a > 0.2 && b > 0.1, `${a.toFixed(2)} ${b.toFixed(2)}`);
});
test('Computer: schwer ist stärker als mittel', () => {
  const x = duel('schwer', 'mittel', 4);
  assert.ok(x > 0.1, x.toFixed(2));
});

test('Computer: rechnet auch auf langsamen Handys nicht ewig und lässt sich abbrechen', async () => {
  const rnd = dice(3); let views = [];
  play(['mittel', 'mittel', 'mittel', 'mittel'], { cards: dice(8), look: (s, seat, v) => { if (v.phase === 'spiel') views.push(v); } });
  views = views.filter((_, i) => i % 23 === 0);
  for (const v of views) { const t = Date.now(); const a = await decide(v, 'schwer', rnd, {}); assert.ok(Date.now() - t < 2500); assert.ok(['leg', 'ansage'].includes(a.t)); }
  // Auch eine Karte ohne Wahl dauert so lange wie eine schwere Entscheidung.
  const last = { ...views[0], hand: views[0].hand.slice(0, 1), can: [] }; const t = Date.now();
  await decide(last, 'leicht', rnd, {}); assert.ok(Date.now() - t >= 440);
  let k = 0;
  assert.equal(await decide(views[0], 'schwer', rnd, { stop: () => ++k > 0 }), null);
});
