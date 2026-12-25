// Einstellungen des Spiels. Alles hier gilt für die ganze Partie, der Spielleiter ändert es im Warteraum.
export const ROUNDS = [2, 3, 4]; // Runden je Alter
export const TIMERS = [0, 20, 40, 60];
export const PICKS = ['selbst', 'zufall']; // Wer sucht Namen und Gesicht des Kindes aus?
const oneOf = (list, x, d) => (list.includes(x) ? x : d);

// h: harmloser Humor, d: derber Humor ab 18. Einer von beiden ist immer an.
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const d = r.d !== false;
  return { h: r.h !== false || !d, d, pick: oneOf(PICKS, r.pick, 'selbst'), rounds: oneOf(ROUNDS, r.rounds, 3), timer: oneOf(TIMERS, r.timer, 0) };
}
export const humorOf = (cfg) => [...(cfg.h ? ['h'] : []), ...(cfg.d ? ['d'] : [])];
