// Die Karten: Zahlen von 0 bis 107. 0 bis 95 sind Türen (vier Farben, je zweimal 1 bis 12), dann 8 Joker und 4-mal Aussetzen.
export const DECK = 108;
export const COLORS = ['rot', 'blau', 'gruen', 'gelb'];
export const COLOR_NAMES = ['Rot', 'Blau', 'Grün', 'Gelb'];
export const TOP = 12; // höchste Zahl

export const isCard = (c) => Number.isInteger(c) && c >= 0 && c < DECK;
export const isJoker = (c) => c >= 96 && c < 104;
export const isSkip = (c) => c >= 104;
export const isNumber = (c) => c >= 0 && c < 96;
export const numOf = (c) => (c % 12) + 1;
export const colorOf = (c) => (c / 24) | 0;
export const cardOf = (color, num, copy = 0) => color * 24 + copy * 12 + num - 1;
export const JOKER = 96;
export const SKIP = 104;

// Strafpunkte für Karten, die am Ende der Runde auf der Hand bleiben.
export const pointsOf = (c) => (isJoker(c) ? 25 : isSkip(c) ? 15 : numOf(c) >= 10 ? 10 : 5);
export const handPoints = (cards) => cards.reduce((a, c) => a + pointsOf(c), 0);
export const cardName = (c) => (isJoker(c) ? 'Joker' : isSkip(c) ? 'Aussetzen' : `${COLOR_NAMES[colorOf(c)]} ${numOf(c)}`);

// Sortiert eine Hand nach Zahl oder nach Farbe. Joker und Aussetzen liegen rechts.
export function sortHand(hand, by = 'num') {
  const key = (c) => (isJoker(c) ? 9000 + c : isSkip(c) ? 9900 + c : by === 'color' ? colorOf(c) * 100 + numOf(c) : numOf(c) * 100 + colorOf(c));
  return hand.slice().sort((a, b) => key(a) - key(b) || a - b);
}
