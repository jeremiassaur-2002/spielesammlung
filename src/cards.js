// Kartendefinitionen. IDs: b/r/g/y + 1..13, Z1–Z4 (Zauberer), N1–N4 (Narren), Sonderkarten mit 3 Buchstaben.
export const SUITS = ['b', 'r', 'g', 'y'];
export const SUIT_NAMES = { b: 'Blau', r: 'Rot', g: 'Grün', y: 'Gelb', p: 'Lila' };
// Wizard Extreme: fünf Farben (Rot ist immer Trumpf), Werte 1…K je nach Personenzahl.
export const X_SUITS = ['y', 'b', 'p', 'g', 'r'];
export const xMaxValue = (n) => ({ 3: 9, 4: 12, 5: 15 }[n] || 15);
export const xDeck = (n) => X_SUITS.flatMap((s) => Array.from({ length: xMaxValue(n) }, (_, i) => s + (i + 1)));
export const SPECIALS = ['DRA', 'FEE', 'WER', 'JON', 'BOM', 'WOL', 'GES', 'VAM', 'HEX'];
// Hauskarten (eigene Erfindungen), einzeln zuschaltbar.
export const HOUSE = ['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'];
export const SPECIAL_NAMES = {
  DRA: 'Drache', FEE: 'Fee', WER: 'Werwolf', JON: 'Jongleur', BOM: 'Bombe',
  WOL: 'Wolke', GES: 'Gestaltenwandler', VAM: 'Vampir', HEX: 'Hexe',
  EIS: 'Eisblock', KOB: 'Kobold', SCH: 'Schatztruhe', ELS: 'Elster', SWR: 'Schwur', DIR: 'Dirigent',
};

export const BASE_DECK = [
  ...SUITS.flatMap((s) => Array.from({ length: 13 }, (_, i) => s + (i + 1))),
  'Z1', 'Z2', 'Z3', 'Z4', 'N1', 'N2', 'N3', 'N4',
];
export const DECK = [...BASE_DECK, ...SPECIALS];
// Alle Karten von Wizard in fester Reihenfolge (für Sortierung).
export const ALL_CARDS = [...DECK, ...HOUSE];

// Sonderkarten je Ausgabe (Klassik ohne, 20 Jahre 6, 25 Jahre 7, 30 Jahre 9).
export const EDITION_SPECIALS = {
  klassik: [],
  j20: ['DRA', 'FEE', 'WER', 'JON', 'BOM', 'WOL'],
  j25: ['DRA', 'FEE', 'WER', 'JON', 'BOM', 'WOL', 'GES'],
  j30: SPECIALS,
};

export function deckFor(edition, house = []) {
  return [...BASE_DECK, ...(EDITION_SPECIALS[edition] || SPECIALS), ...HOUSE.filter((h) => house.includes(h))];
}

export function cardInfo(id) {
  const c = id[0];
  if ((SUITS.includes(c) || c === 'p') && id.length <= 3 && /^\d+$/.test(id.slice(1))) {
    return { id, type: 'num', suit: c, value: Number(id.slice(1)) };
  }
  if (c === 'Z' && id.length === 2) return { id, type: 'wiz' };
  if (c === 'N' && id.length === 2) return { id, type: 'narr' };
  if (SPECIALS.includes(id) || HOUSE.includes(id)) return { id, type: id.toLowerCase() };
  throw new Error('Unbekannte Karte: ' + id);
}

export function cardName(id) {
  const i = cardInfo(id);
  if (i.type === 'num') return SUIT_NAMES[i.suit] + ' ' + i.value;
  if (i.type === 'wiz') return 'Zauberer';
  if (i.type === 'narr') return 'Narr';
  return SPECIAL_NAMES[id];
}
