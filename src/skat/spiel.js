// Karten, Trumpf und Stiche. Eine Karte ist ein kurzer Text (siehe src/deck.js), ein Spiel („Art“) ist eine Farbe
// (k, p, h, r), 'grand', 'null' oder 'ramsch'.
import { makeDeck, suitOf, rankOf } from '../deck.js';

export const DECK = makeDeck(32);
export const FARBEN = ['k', 'p', 'h', 'r'];
export const ARTEN = [...FARBEN, 'grand', 'null'];
const AUGEN = { A: 11, 10: 10, K: 4, D: 3, B: 2 };
const FARB = ['7', '8', '9', 'D', 'K', '10', 'A']; // in Farb- und Grandspielen, aufsteigend
const NULL = ['7', '8', '9', '10', 'B', 'D', 'K', 'A'];
const BUBEN = ['rB', 'hB', 'pB', 'kB'];

export const isFarbe = (art) => FARBEN.includes(art);
export const augen = (c) => AUGEN[rankOf(c)] || 0;
export const summe = (cards) => cards.reduce((a, c) => a + augen(c), 0);
export const isTrumpf = (c, art) => art !== 'null' && (rankOf(c) === 'B' || suitOf(c) === art);
// Wozu eine Karte beim Bedienen zählt: 't' Trumpf oder ihre Farbe.
export const klasse = (c, art) => (isTrumpf(c, art) ? 't' : suitOf(c));
export function rang(c, art) {
  if (art === 'null') return NULL.indexOf(rankOf(c));
  return rankOf(c) === 'B' ? 10 + BUBEN.indexOf(c) : FARB.indexOf(rankOf(c));
}
// Schlägt a die Karte b, wenn b schon liegt?
export function schlaegt(a, b, art) {
  const x = klasse(a, art); const y = klasse(b, art);
  return x === y ? rang(a, art) > rang(b, art) : x === 't';
}
export function erlaubt(hand, led, art) {
  if (!led) return hand.slice();
  const k = klasse(led, art); const f = hand.filter((c) => klasse(c, art) === k);
  return f.length ? f : hand.slice();
}
// Stelle der Karte, die den Stich macht.
export const sieger = (cards, art) => cards.reduce((w, c, i) => (i && schlaegt(c, cards[w], art) ? i : w), 0);

// Hand für die Anzeige: Trumpf links, dann die Farben, jeweils hoch nach niedrig.
export function sortiert(hand, art = 'grand') {
  const f = isFarbe(art) ? [art, ...FARBEN.filter((x) => x !== art)] : FARBEN;
  const o = (c) => (isTrumpf(c, art) ? 0 : 1 + f.indexOf(suitOf(c)));
  return hand.slice().sort((a, b) => o(a) - o(b) || rang(b, art) - rang(a, art));
}
