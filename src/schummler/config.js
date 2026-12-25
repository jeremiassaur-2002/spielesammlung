// Einstellungen des Spiels. Alles hier gilt für die ganze Partie, der Spielleiter ändert es im Warteraum.
import { deckFor, RANKS } from '../deck.js';

export const DECKS = [0, 32, 52]; // 0: passend zur Spielerzahl
export const DOUBTS = ['naechster', 'jeder']; // wer anzweifeln darf
export const ENDS = ['letzter', 'erster']; // Runde endet, wenn einer übrig bleibt oder schon, wenn der Erste fertig ist
export const ROUNDS = [0, 3, 5, 10]; // 0: offen, bis der Spielleiter beendet
export const TIMERS = [0, 20, 40, 60];
export const MAX = 4; // so viele Karten legt man höchstens auf einmal
const DEFAULTS = { deck: 0, doubt: 'naechster', end: 'letzter', rounds: 0, timer: 0 };

const oneOf = (list, x, d) => (list.includes(x) ? x : d);
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    deck: oneOf(DECKS, r.deck, DEFAULTS.deck),
    doubt: oneOf(DOUBTS, r.doubt, DEFAULTS.doubt),
    end: oneOf(ENDS, r.end, DEFAULTS.end),
    four: r.four !== false, // vier Gleiche kommen offen weg
    rounds: oneOf(ROUNDS, r.rounds, DEFAULTS.rounds),
    timer: oneOf(TIMERS, r.timer, DEFAULTS.timer),
  };
}
// Bis vier Spieler das kleine Deck, ab fünf das große.
export const deckOf = (cfg, n) => cfg.deck || deckFor(n);
// Werte im Deck, niedrigster zuerst: bei 32 Karten 7 bis Ass.
export const ranksOf = (deck) => RANKS.slice(RANKS.length - deck / 4);
