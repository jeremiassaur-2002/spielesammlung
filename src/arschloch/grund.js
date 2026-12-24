// Grundbegriffe des Spiels: Stärke der Karten, was worauf geht, Titel und Punkte.
import { rankOf, suitOf, RANKS } from '../deck.js';

export const POINTS = { koenig: 2, vize: 1, buerger: 0, vizeletzter: -1, letzter: -2 };
// Titel für Platz p (0 = zuerst fertig) bei n Spielern. Vizes gibt es ab vier.
export const titleOf = (p, n) => (p === 0 ? 'koenig' : p === n - 1 ? 'letzter' : n < 4 ? 'buerger' : p === 1 ? 'vize' : p === n - 2 ? 'vizeletzter' : 'buerger');
// Stärke eines Werts: 2 … Ass sind 0 … 12. Auf Wunsch ist die 2 die höchste Karte (13).
export const power = (c, two = false) => { const i = RANKS.indexOf(rankOf(c)); return two && i === 0 ? 13 : i; };
const ORDER = 'pkhr';
export const sortCards = (cards, two) => cards.slice().sort((a, b) => power(a, two) - power(b, two) || ORDER.indexOf(suitOf(a)) - ORDER.indexOf(suitOf(b)));

// Darf man k Karten der Stärke p auf top = { p, k } legen? top null: Man kommt heraus.
export function beats(p, k, top, equal = false) {
  if (!top) return k >= 1 && k <= 4;
  if (top.k === 4) return k === 4 && p > top.p;
  if (k === 4) return true;
  return k === top.k && (p > top.p || (equal && p === top.p));
}
export const topOf = (trick, two) => { const l = trick.plays[trick.plays.length - 1]; return l ? { p: power(l.cards[0], two), k: l.cards.length } : null; };
