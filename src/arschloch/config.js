// Einstellungen des Spiels. Alles hier gilt für die ganze Partie, der Spielleiter ändert es im Warteraum.
import { deckFor } from '../deck.js';

export const DECKS = [0, 32, 52]; // 0: passend zur Spielerzahl
export const STARTS = ['letzter', 'koenig'];
export const ROUNDS = [0, 5, 10, 20]; // 0: offen, bis der Spielleiter beendet
export const TIMERS = [0, 20, 40, 60];
const DEFAULTS = { deck: 0, two: false, equal: false, again: false, start: 'letzter', rounds: 0, timer: 0 };

const oneOf = (list, x, d) => (list.includes(x) ? x : d);
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    deck: oneOf(DECKS, r.deck, DEFAULTS.deck),
    two: r.two === true,
    equal: r.equal === true,
    again: r.again === true,
    start: oneOf(STARTS, r.start, DEFAULTS.start),
    rounds: oneOf(ROUNDS, r.rounds, DEFAULTS.rounds),
    timer: oneOf(TIMERS, r.timer, DEFAULTS.timer),
  };
}
// Bis vier Spieler das kleine Deck, ab fünf das große.
export const deckOf = (cfg, n) => cfg.deck || deckFor(n);
