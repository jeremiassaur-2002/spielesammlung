// Durak: die Karten. Eine Karte ist eine Zahl von 0 bis 51: Farbe * 13 + (Wert − 2). Bube 11, Dame 12, König 13, Ass 14.
import { RANKS, rankName as named, cardName as fullName } from '../deck.js';

export const SUITS = ['c', 's', 'h', 'd'];
export const SUIT_NAMES = { c: 'Kreuz', s: 'Pik', h: 'Herz', d: 'Karo' };
export const DECKS = [24, 36, 52];

export const isCard = (id) => Number.isInteger(id) && id >= 0 && id < 52;
export const suitOf = (id) => SUITS[(id / 13) | 0];
export const rankOf = (id) => (id % 13) + 2;
export const cardOf = (suit, rank) => SUITS.indexOf(suit) * 13 + rank - 2;
// Kleinster Wert im Deck: 9 bei 24 Karten, 6 bei 36, 2 bei 52.
export const lowRank = (deck) => 15 - deck / 4;

export function deckIds(deck) {
  const out = [];
  for (let id = 0; id < 52; id++) if (rankOf(id) >= lowRank(deck)) out.push(id);
  return out;
}

// Schlägt b die Karte a? Höher in derselben Farbe, oder Trumpf auf Nicht-Trumpf.
export function beats(b, a, trump) {
  const sb = suitOf(b); const sa = suitOf(a);
  return sb === sa ? b > a : sb === trump;
}

// Schreibweise der gemeinsamen Karten (src/deck.js): 'h10', 'rB', 'kA'.
const SHORT = { c: 'k', s: 'p', h: 'h', d: 'r' };
export const cardKey = (id) => SHORT[suitOf(id)] + RANKS[rankOf(id) - 2];
export const cardId = (key) => cardOf(SUITS.find((s) => SHORT[s] === key[0]), RANKS.indexOf(key.slice(1)) + 2);
export const rankName = (r) => named(RANKS[r - 2]);
export const cardName = (id) => fullName(cardKey(id));
