// Einstellungen des Spiels. Alles hier gilt für die ganze Partie, der Spielleiter ändert es im Warteraum.
export const ENDS = [0, 15, 30, 60]; // Minuten; 0: bis einer alle Chips hat
export const STACKS = [500, 1000, 2000]; // Chips am Anfang
export const STEPS = [0, 5, 10, 20]; // nach so vielen Händen steigen die Pflichteinsätze; 0: nie
export const BUYS = [0, 1, 3]; // so oft darf jeder nachkaufen
export const DECKS = [52, 36];
export const TIMERS = [0, 20, 40, 60];
const DEFAULTS = { end: 0, stack: 1000, step: 10, buy: 0, deck: 52, timer: 0 };

const oneOf = (list, x, d) => (list.includes(x) ? x : d);
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    end: oneOf(ENDS, r.end, DEFAULTS.end),
    stack: oneOf(STACKS, r.stack, DEFAULTS.stack),
    step: oneOf(STEPS, r.step, DEFAULTS.step),
    buy: oneOf(BUYS, r.buy, DEFAULTS.buy),
    deck: oneOf(DECKS, r.deck, DEFAULTS.deck),
    help: r.help === true, // sagen, was das eigene Blatt wert ist
    timer: oneOf(TIMERS, r.timer, DEFAULTS.timer),
  };
}

// Kleinster Chip. Alle Beträge sind ein Vielfaches davon, auch geteilte Töpfe.
export const UNIT = 10;
// Pflichteinsätze: kleiner und großer.
export const BLINDS = [[10, 20], [20, 40], [30, 60], [50, 100], [80, 160], [120, 240], [200, 400], [300, 600], [500, 1000], [800, 1600], [1200, 2400], [2000, 4000], [3000, 6000], [5000, 10000]];
export const levelOf = (hand, step) => (step ? Math.min(BLINDS.length - 1, Math.floor((hand - 1) / step)) : 0);
