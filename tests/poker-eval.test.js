import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDeck } from '../src/deck.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { enc, score, scoreOf, catOf, best5, describe } from '../src/poker/eval.js';
import { uncalled, makePots, split, payout } from '../src/poker/pots.js';

const H = (t) => t.split(' ');
// Zählt alle Fünferblätter eines Decks und vergleicht mit den bekannten Häufigkeiten.
function count(size, short) {
  const d = makeDeck(size).map(enc); const n = Array(9).fill(0); const h = [0, 0, 0, 0, 0]; const N = d.length;
  for (let a = 0; a < N; a++) { h[0] = d[a]; for (let b = a + 1; b < N; b++) { h[1] = d[b]; for (let c = b + 1; c < N; c++) { h[2] = d[c]; for (let e = c + 1; e < N; e++) { h[3] = d[e]; for (let f = e + 1; f < N; f++) { h[4] = d[f]; n[catOf(score(h, 5, short), short)]++; } } } } }
  return n;
}
test('Alle Fünferblätter: jede Art kommt genau so oft vor, wie sie muss', () => {
  assert.deepEqual(count(52, false), [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  assert.deepEqual(count(36, true), [122400, 193536, 36288, 16128, 6120, 480, 1728, 288, 24]);
});

test('Sieben Karten: so viel wert wie die besten fünf davon', () => {
  const r = makeDice(makeRng(7));
  for (const [size, short] of [[52, false], [36, true]]) for (let i = 0; i < 1500; i++) {
    const c = r.shuffle(makeDeck(size)).slice(0, 7);
    let best = 0;
    for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) best = Math.max(best, scoreOf(c.filter((_, j) => j !== a && j !== b), short));
    assert.equal(scoreOf(c, short), best, c.join(' '));
    const five = best5(c, short);
    assert.equal(five.length, 5); assert.equal(scoreOf(five, short), best);
    const six = c.slice(0, 6);
    assert.equal(scoreOf(best5(six, short), short), scoreOf(six, short));
  }
});

test('Reihenfolge und Beikarten', () => {
  const up = ['h2 p5 k7 r9 hB', 'h2 p5 k7 r9 hA', 'h2 p2 k7 r9 hA', 'hA pA k7 r9 h2', 'hA pA k7 r9 h3', 'h2 p2 k3 r3 hA', 'hA pA k2 r2 h3', 'hA pA k2 r2 hK', 'h2 p2 k2 r3 h4',
    'hA p2 k3 r4 h5', 'h2 p3 k4 r5 h6', 'h10 pB kD rK hA', 'h2 h4 h6 h8 h9', 'h2 h4 h6 h8 hA', 'h2 p2 k2 r3 h3', 'h3 p3 k3 r2 h2', 'h2 p2 k2 r2 h3', 'hA h2 h3 h4 h5', 'h10 hB hD hK hA'];
  up.forEach((t, i) => { if (i) assert.ok(scoreOf(H(t)) > scoreOf(H(up[i - 1])), `${t} schlägt ${up[i - 1]}`); });
  assert.equal(scoreOf(H('hA pK k9 r7 h2')), scoreOf(H('kA rK p9 h7 r2')), 'Farben entscheiden nie');
  // Zwei Drillinge sind ein Full House, drei Paare zählen nur als zwei
  assert.equal(scoreOf(H('h9 p9 k9 r4 h4 p4 kA')), scoreOf(H('h9 p9 k9 r4 h4')));
  assert.equal(scoreOf(H('h9 p9 k7 r7 h4 p4 kA')), scoreOf(H('h9 p9 k7 r7 kA')));
  // Straße und Flush auf dem Tisch, aber keine Straße in einer Farbe
  assert.equal(describe(H('h9 h8 h7 h6 p5 h2 kA')).cat, 5);
});

test('36 Karten: Flush schlägt Full House, das Ass steht auch vor der 6', () => {
  const f = H('h6 h8 h9 hB hA'); const full = H('hA pA kA rK hK');
  assert.ok(scoreOf(f, true) > scoreOf(full, true)); assert.ok(scoreOf(f) < scoreOf(full));
  assert.equal(describe(H('hA p6 k7 r8 h9'), true).text, 'Straße, Ass bis 9');
  assert.equal(describe(H('hA p6 k7 r8 h9')).text, 'Höchste Karte Ass');
  assert.equal(describe(f, true).cat, 5); assert.equal(describe(full, true).cat, 6);
});

test('Texte', () => {
  for (const [c, t] of [['hA rD', 'Höchste Karte Ass'], ['hD rD', 'Paar Damen'], ['hD rD k3 p4 h9', 'Paar Damen'], ['h10 r10 kK pK h9 h2', 'Zwei Paare, Könige und Zehnen'], ['h7 r7 k7 p2 h9', 'Drilling, Siebenen'],
    ['h10 pB hK k4 rD hA h2', 'Straße, 10 bis Ass'], ['hA p2 k3 r4 h5', 'Straße, Ass bis 5'], ['h2 h4 h6 h8 hA pA', 'Flush, Herz, höchste Karte Ass'], ['hD rD pD k7 r7', 'Full House, drei Damen, zwei Siebenen'],
    ['hA pA kA rA h2', 'Vierling, Asse'], ['p5 p6 p7 p8 p9', 'Straight Flush, 5 bis 9'], ['p10 pB pD pK pA h2', 'Royal Flush']]) assert.equal(describe(H(c)).text, t);
});

// ---------- Töpfe ----------
const no = (n) => Array(n).fill(false);
test('Töpfe: einfacher Topf, Nebentöpfe, Gepasste', () => {
  assert.deepEqual(makePots([100, 100, 100], no(3)), [{ amount: 300, seats: [0, 1, 2] }]);
  assert.deepEqual(makePots([50, 200, 200], no(3)), [{ amount: 150, seats: [0, 1, 2] }, { amount: 300, seats: [1, 2] }]);
  // Vier verschiedene Beträge, einer davon hat gepasst: Sein Geld liegt drin, gewinnen kann er nicht
  assert.deepEqual(makePots([30, 100, 60, 100], [false, false, true, false]), [{ amount: 120, seats: [0, 1, 3] }, { amount: 170, seats: [1, 3] }]);
  // Wer gepasst hat, macht keinen eigenen Topf auf
  assert.deepEqual(makePots([40, 20, 40], [false, true, false]), [{ amount: 100, seats: [0, 2] }]);
  assert.deepEqual(makePots([10, 20, 30, 40, 40], no(5)).map((p) => p.amount), [50, 40, 30, 20]);
  // Gepasst, aber mehr gesetzt als die Übrigen (kleiner Pflichteinsatz gegen einen, der nicht mehr so viel hat)
  assert.deepEqual(makePots([20, 10, 0], [true, false, false]), [{ amount: 30, seats: [1] }]);
});

test('Nicht mitgegangenes geht zurück', () => {
  assert.deepEqual(uncalled([500, 200, 200], no(3)), { seat: 0, amount: 300 });
  assert.equal(uncalled([200, 200, 50], no(3)), null);
  assert.deepEqual(uncalled([500, 200, 300], [false, false, true]), { seat: 0, amount: 200 }, 'auch gegen einen, der gepasst hat, zählt sein Einsatz');
  assert.deepEqual(uncalled([20, 0], [false, true]), { seat: 0, amount: 20 });
});

test('Teilen: übrige Chips gehen einzeln an die Ersten links vom Geber', () => {
  assert.deepEqual(split(100, [4, 1], 10), [50, 50]);
  assert.deepEqual(split(50, [4, 1], 10), [30, 20]);
  assert.deepEqual(split(100, [2, 0, 1], 10), [40, 30, 30]);
  assert.deepEqual(split(110, [2, 0, 1], 10), [40, 40, 30]);
  assert.deepEqual(split(10, [2, 0, 1], 10), [10, 0, 0]);
  // Haupttopf an 0, Nebentopf geteilt von 1 und 2; Platz 2 sitzt links vom Geber
  const r = payout(makePots([100, 350, 350], no(3)).concat({ amount: 50, seats: [1, 2] }), [9, 5, 5], [2, 0, 1], 10);
  assert.deepEqual(r.map((p) => [p.win, p.each]), [[[0], [300]], [[2, 1], [250, 250]], [[2, 1], [30, 20]]]);
});

test('Töpfe: zufällige Einsätze, kein Chip verschwindet oder entsteht', () => {
  const r = makeDice(makeRng(3));
  for (let k = 0; k < 4000; k++) {
    const n = 2 + r.int(7); const put = Array.from({ length: n }, () => r.int(12) * 10);
    const folded = put.map(() => r.chance(0.35)); folded[r.int(n)] = false;
    const back = uncalled(put, folded); const p2 = put.slice(); if (back) p2[back.seat] -= back.amount;
    const sum = put.reduce((a, b) => a + b); const pots = makePots(p2, folded);
    assert.equal(pots.reduce((a, p) => a + p.amount, 0) + (back ? back.amount : 0), sum);
    const scores = put.map(() => r.int(4));
    const res = payout(pots, scores, r.shuffle(put.map((_, i) => i)), 10);
    for (const p of res) {
      assert.equal(p.each.reduce((a, b) => a + b), p.amount); assert.ok(p.win.length);
      assert.ok(p.each.every((x) => x % 10 === 0) && Math.max(...p.each) - Math.min(...p.each) <= 10);
      for (const i of p.win) assert.ok(!folded[i] && p.seats.every((j) => scores[j] <= scores[i]));
    }
    // Niemand gewinnt von einem Gegner mehr, als er selbst gesetzt hat
    put.forEach((x, i) => { const got = res.reduce((a, p) => a + (p.win.includes(i) ? p.amount : 0), 0); const lim = p2.reduce((a, y) => a + Math.min(y, p2[i]), 0); if (!folded.some((f, j) => f && p2[j] > Math.max(...p2.filter((_, m) => !folded[m])))) assert.ok(got <= lim); });
  }
});
