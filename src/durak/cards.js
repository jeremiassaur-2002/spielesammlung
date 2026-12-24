// Durak: die Karten. Eine Karte ist eine Zahl von 0 bis 51: Farbe * 13 + (Wert − 2). Bube 11, Dame 12, König 13, Ass 14.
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

const RANK_NAMES = { 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass' };
const RANK_SHORT = { 11: 'B', 12: 'D', 13: 'K', 14: 'A' };
export const rankName = (r) => RANK_NAMES[r] || String(r);
export const rankShort = (id) => RANK_SHORT[rankOf(id)] || String(rankOf(id));
export const cardName = (id) => `${SUIT_NAMES[suitOf(id)]}-${rankName(rankOf(id))}`;
