// Zehn Aufgaben: Gruppen prüfen, vorschlagen, Abstand zum Ziel. Gegengerechnet mit stumpfem Durchprobieren.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isJoker, isNumber, numOf, colorOf, isSkip, handPoints, DECK, sortHand } from '../src/phasen/cards.js';
import { TASKS, TASK_NAMES, fit, suggest, missing, ends, put, jokerFor, sizeOf } from '../src/phasen/tasks.js';
import { makeRng, shuffle } from '../src/rng.js';
import { cards } from './phasen-helpers.js';

const okMeld = (m, p) => {
  const nats = m.cards.filter(isNumber);
  if (m.k !== p.k || m.cards.length < p.n || !nats.length || m.cards.some(isSkip)) return false;
  if (m.k === 'set') return nats.every((c) => numOf(c) === m.num);
  if (m.k === 'color') return nats.every((c) => colorOf(c) === m.color);
  return m.from >= 1 && m.from + m.cards.length - 1 <= 12 && m.cards.every((c, i) => isJoker(c) || numOf(c) === m.from + i);
};
const okTask = (melds, t, from) => melds.length === TASKS[t].length && melds.every((m, i) => okMeld(m, TASKS[t][i])) && melds.flatMap((m) => m.cards).sort().join() === from.slice().sort().join();

test('Kartensatz: 108 Karten, jede Zahl in jeder Farbe zweimal, 8 Joker, 4-mal Aussetzen', () => {
  const all = Array.from({ length: DECK }, (_, i) => i);
  assert.equal(all.filter(isJoker).length, 8);
  assert.equal(all.filter(isSkip).length, 4);
  const n = {};
  for (const c of all.filter(isNumber)) n[colorOf(c) + '/' + numOf(c)] = (n[colorOf(c) + '/' + numOf(c)] || 0) + 1;
  assert.equal(Object.keys(n).length, 48);
  assert.ok(Object.values(n).every((x) => x === 2));
  assert.equal(handPoints(cards('r1 b9 g10 y12 K J')), 5 + 5 + 10 + 10 + 15 + 25);
  assert.equal(TASK_NAMES.length, TASKS.length);
  assert.deepEqual(sortHand(cards('J K y3 r12 b3')), cards('b3 y3 r12 J K'));
  assert.deepEqual(sortHand(cards('J K y3 r12 b3'), 'color'), cards('r12 b3 y3 J K'));
});

test('Auslegen: was passt und was nicht', () => {
  const yes = [
    [0, 'r5 b5 g5 y9 r9 J'], [0, 'r10 b10 g10 y10 r10 b10'], [0, 'r5 J J y9 J J'], [1, 'r5 b5 g5 y5 r6 b7 g8'], [1, 'r5 b5 J r3 J b5 y6'], [2, 'y5 r5 b5 g5 g7 b8 y9 J'],
    [3, 'r1 b2 g3 y4 r5 b6 g7'], [3, 'r6 b7 J y9 r10 b11 g12'], [3, 'r12 J J J J J J'], [4, 'r5 b6 g7 y8 r9 b10 g11 y12'], [5, 'r1 b2 g3 y4 r5 b6 g7 y8 J'],
    [6, 'r5 b5 g5 y5 r9 b9 g9 y9'], [7, 'r1 r1 r4 r7 r9 J J'], [8, 'r5 b5 g5 y5 r5 b2 g2'], [8, 'r5 b5 g5 y5 r5 b5 g5'], [9, 'r5 b5 g5 y5 J b2 g2 J'], [3, 'r1 b2 g3 y4 r5 b6 g7 y8'],
  ];
  for (const [t, x] of yes) { const c = cards(x); const m = fit(c, t); assert.ok(m && okTask(m, t, c), `${t}: ${x}`); assert.ok(suggest(c, t), 'Vorschlag ' + x); assert.equal(missing(c, t), 0, x); }
  const no = [
    [0, 'r5 b5 g5 y9 r9'], [0, 'J J J J J y9'], [1, 'r5 b5 g5 y6 r6 b7 g8'], [3, 'r1 b2 g3 y4 r5 b6 g8'], [3, 'r11 b12 g1 y2 r3 b4 g5'], [7, 'r1 r2 r3 r4 r5 r6 b7'],
    [8, 'r5 J J J J J J'], [0, 'r5 b5 g5 y9 r9 K'], [3, 'J J J J J J J'], [0, ''],
  ];
  for (const [t, x] of no) assert.equal(fit(cards(x), t), null, `${t}: ${x}`);
  assert.equal(fit([5, 5, 5, 6, 6, 6], 0), null, 'dieselbe Karte zweimal');
  assert.equal(fit(cards('r5 b5 g5 y9 r9 J'), 12), null);
});

test('Joker in einer Reihe füllen erst Lücken, dann nach oben, dann nach unten', () => {
  const [a] = fit(cards('r3 b4 g6 y7 J J J'), 3);
  assert.equal(a.from, 3); assert.deepEqual(a.cards.map(isJoker), [false, false, true, false, false, true, true]);
  const [b] = fit(cards('r9 b10 g11 y12 J J J'), 3);
  assert.equal(b.from, 6);
});

test('Vorschlag und Abstand stimmen mit stumpfem Durchprobieren überein', () => {
  const rng = makeRng(5); const all = Array.from({ length: DECK }, (_, i) => i);
  const slow = (hand, t) => { // gibt es eine Teilmenge der richtigen Größe, die passt?
    const n = sizeOf(t); const h = hand.filter((c) => !isSkip(c));
    const go = (i, pick) => (pick.length === n ? !!fit(pick, t) : h.length - i >= n - pick.length && (go(i + 1, [...pick, h[i]]) || go(i + 1, pick)));
    return go(0, []);
  };
  let hit = 0;
  for (let k = 0; k < 260; k++) {
    const t = k % 10; const n = sizeOf(t);
    // Hände mit wenigen Zahlen und mehr Jokern, damit oft etwas geht
    const pool = all.filter((c) => (isNumber(c) ? (TASKS[t][0].k === 'color' ? colorOf(c) < 2 : numOf(c) > 2 && numOf(c) < (t > 2 && t < 6 ? 13 : 7)) : isJoker(c) ? c < 99 : c === 104));
    const hand = shuffle(pool, rng).slice(0, Math.min(11, n + 2));
    const s = suggest(hand, t); const want = slow(hand, t);
    assert.equal(!!s, want, `${t}: ${hand}`);
    assert.equal(missing(hand, t) === 0, want);
    if (s) { hit++; assert.equal(s.cards.length, n); assert.ok(okTask(s.melds, t, s.cards)); assert.ok(s.cards.every((c) => hand.includes(c))); }
  }
  assert.ok(hit > 60, 'mit Treffer: ' + hit);
});

test('Abstand: genau so viele richtige Karten fehlen', () => {
  assert.equal(missing([], 0), 6);
  assert.equal(missing(cards('J J J J J J'), 0), 2, 'zwei echte braucht es immer');
  assert.equal(missing(cards('r5 b5 g9'), 0), 3);
  assert.equal(missing(cards('r5 b5 g5 y5 r6 b7'), 1), 1);
  assert.equal(missing(cards('r1 r2 b3 J'), 7), 4);
  assert.equal(missing(cards('r1 b2 g3 r9 b10 g11 y12'), 3), 3);
  // Einen Schritt näher kommt man immer mit einer einzigen Karte
  const rng = makeRng(9); const all = Array.from({ length: DECK }, (_, i) => i);
  for (let k = 0; k < 200; k++) {
    const t = k % 10; const hand = shuffle(all, rng).slice(0, 10); const m = missing(hand, t);
    const next = Math.min(...all.filter((c) => !hand.includes(c)).map((c) => missing([...hand, c], t)));
    assert.equal(next, Math.max(0, m - 1), `${t}: ${hand}`);
  }
});

test('Anlegen: Zahl, Farbe, Reihe vorne und hinten, Joker', () => {
  const set = { k: 'set', num: 5, cards: cards('r5 b5 g5') }; const run = { k: 'run', from: 3, cards: cards('r3 J b5 g6') }; const col = { k: 'color', color: 1, cards: cards('b1 b2 J') };
  const [y5, r7, g2, b9, K, J] = cards('y5 r7 g2 b9 K J');
  assert.deepEqual(ends(set, y5), ['hi']); assert.deepEqual(ends(set, r7), []); assert.deepEqual(ends(set, K), []);
  assert.deepEqual(ends(run, r7), ['hi']); assert.deepEqual(ends(run, g2), ['lo']); assert.deepEqual(ends(run, y5), []); assert.deepEqual(ends(run, J), ['lo', 'hi']);
  assert.deepEqual(ends(col, b9), ['hi']); assert.deepEqual(ends(col, r7), []);
  put(run, g2, 'lo'); assert.equal(run.from, 2); assert.equal(numOf(run.cards[0]), 2);
  put(run, r7, 'hi'); assert.equal(run.cards.length, 6);
  assert.deepEqual(ends({ k: 'run', from: 1, cards: Array(12).fill(96) }, J), []);
  const [y4, b3] = cards('y4 b3');
  assert.equal(jokerFor(run, y4), 2); assert.equal(jokerFor(run, y5), -1); assert.equal(jokerFor(col, b3), 2); assert.equal(jokerFor(set, y5), -1); assert.equal(jokerFor(run, J), -1);
});
