// Französisches Kartendeck für die Kartenspiele. Eine Karte ist ein kurzer Text: Farbe + Wert, z. B. 'h10', 'pA'.
// Farben: k Kreuz, p Pik, h Herz, r Karo (c ist frei für Joker: 'j1', 'j2').
export const SUITS = ['k', 'p', 'h', 'r'];
export const SUIT_NAMES = { k: 'Kreuz', p: 'Pik', h: 'Herz', r: 'Karo' };
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'];
export const RANK_NAMES = { B: 'Bube', D: 'Dame', K: 'König', A: 'Ass' };
const RANK_PLURAL = { B: 'Buben', D: 'Damen', K: 'Könige', A: 'Asse', 2: 'Zweien', 3: 'Dreien', 4: 'Vieren', 5: 'Fünfen', 6: 'Sechsen', 7: 'Siebenen', 8: 'Achten', 9: 'Neunen', 10: 'Zehnen' };

// Größe → niedrigster Wert: 24 ab 9, 32 ab 7, 36 ab 6, 52 ab 2.
export const DECKS = { 24: '9', 32: '7', 36: '6', 52: '2' };

export const suitOf = (c) => c[0];
export const rankOf = (c) => c.slice(1);
export const isJoker = (c) => c[0] === 'j';
export const isRed = (c) => c[0] === 'h' || c[0] === 'r';
// Rang im normalen Sinn: 2 ist 2 … Ass ist 14, Joker 15.
export const valueOf = (c) => (isJoker(c) ? 15 : RANKS.indexOf(rankOf(c)) + 2);
export const isCard = (c) => typeof c === 'string' && (/^j[12]$/.test(c) || (SUITS.includes(c[0]) && RANKS.includes(c.slice(1))));

export function makeDeck(size = 52, { jokers = 0 } = {}) {
  const from = RANKS.indexOf(DECKS[size] || '2');
  const out = SUITS.flatMap((s) => RANKS.slice(from).map((r) => s + r));
  for (let i = 1; i <= Math.min(2, jokers); i++) out.push('j' + i);
  return out;
}
export const cardName = (c) => (isJoker(c) ? 'Joker' : SUIT_NAMES[suitOf(c)] + '-' + (RANK_NAMES[rankOf(c)] || rankOf(c)));
export const rankName = (r, n = 1) => (n === 1 ? RANK_NAMES[r] || r : RANK_PLURAL[r] || r);

// Sortiert eine Hand: nach Farbe (rot und schwarz im Wechsel) oder nach Wert. Trumpf steht rechts.
export function sortHand(hand, { by = 'suit', trump = null } = {}) {
  const order = { p: 0, h: 1, k: 2, r: 3 };
  const s = (c) => (isJoker(c) ? 9 : suitOf(c) === trump ? 8 : order[suitOf(c)]);
  return hand.slice().sort((a, b) => (by === 'rank' ? valueOf(a) - valueOf(b) || s(a) - s(b) : s(a) - s(b) || valueOf(a) - valueOf(b)));
}

// Kleines Deck bis 4 Spieler, ab 5 das große (gilt, solange der Spielleiter nichts anderes wählt).
export const deckFor = (n, sizes = [32, 52]) => (n <= 4 ? sizes[0] : sizes[sizes.length - 1]);
