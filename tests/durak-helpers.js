// Gemeinsames für die Durak-Tests: gestellte Lagen und zufällige, aber erlaubte Züge.
import assert from 'node:assert/strict';
import { createGame, legalFor, waiting, nextHolding } from '../src/durak/engine.js';
import { SUITS, suitOf, cardOf, deckIds } from '../src/durak/cards.js';

const RANK = { B: 11, D: 12, K: 13, A: 14 };
// 'h10' Herz-10, 'dB' Karo-Bube
export const c = (t) => cardOf(t[0], RANK[t.slice(1)] || Number(t.slice(1)));
export const cs = (t) => t.split(' ').filter(Boolean).map(c);
export const seed = (k) => [k, k + 1, k * 7, 4, 5, 6, 7, 8].map((x) => x >>> 0);
export const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
export const game = (n, cfg = {}, k = 1) => createGame({ seed: seed(k), players: people(n), cfg });

// Gestellte Lage: hands als Text, deck von oben nach unten, der letzte ist der offene Trumpf.
export function setup(hands, { deck = '', trump = 'h', att = 0, cfg = {} } = {}) {
  const s = game(hands.length, cfg);
  s.hands = hands.map(cs);
  s.deck = cs(deck).reverse();
  s.trump = trump;
  s.up = s.deck.length ? s.deck[0] : cardOf(trump, 14);
  assert.ok(SUITS.includes(trump) && suitOf(s.up) === trump);
  s.known = hands.map(() => []);
  const used = new Set([...s.hands.flat(), ...s.deck]);
  s.gone = deckIds(s.cfg.deck).filter((id) => !used.has(id));
  s.att = att; s.origin = att; s.def = nextHolding(s, att);
  s.limit = Math.min(6, s.hands[s.def].length);
  s.out = hands.map((h) => (h ? 0 : 1));
  s.table = []; s.taking = false; s.done = hands.map(() => false);
  return s;
}
const pick = (r, a) => a[r(a.length)];
export function randomAction(s, r) {
  const seat = pick(r, waiting(s));
  if (r(5) === 0) for (let i = 0; i < s.n; i++) { const L = legalFor(s, i); if (L.swap) return { t: 'swap', seat: i }; if (s.table.length && L.lay.length) return { t: 'lay', seat: i, cards: [pick(r, L.lay)] }; }
  const L = legalFor(s, seat);
  const opts = [];
  for (const id of L.lay) opts.push({ t: 'lay', seat, cards: [id] });
  for (const on of Object.keys(L.beat)) for (const id of L.beat[on]) opts.push({ t: 'beat', seat, card: id, on: Number(on) });
  for (const id of L.shift) opts.push({ t: 'shift', seat, cards: [id] });
  if (L.take && (!opts.length || r(6) === 0)) opts.push({ t: 'take', seat });
  if (L.done) opts.push({ t: 'done', seat });
  assert.ok(opts.length, 'kein Zug möglich');
  return pick(r, opts);
}
// Jede Karte des Decks ist genau einmal da.
export function checkCards(s) {
  const all = [...s.hands.flat(), ...s.deck, ...s.gone, ...s.table.flatMap((p) => (p.d === null ? [p.a] : [p.a, p.d]))].sort((a, b) => a - b);
  assert.deepEqual(all, deckIds(s.cfg.deck));
  s.known.forEach((k, i) => k.forEach((id) => assert.ok(s.hands[i].includes(id), 'bekannte Karte liegt woanders')));
}
