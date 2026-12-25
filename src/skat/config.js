// Einstellungen des Spiels. Alles hier gilt für die ganze Partie, der Spielleiter ändert es im Warteraum.
export const RUNDEN = [1, 2, 3, 4, 6, 12]; // eine Runde: Jeder gibt einmal
export const TIMERS = [0, 20, 40, 60];
export const JANEIN = ['hilfe', 'augen', 'ramsch', 'kontra', 'bock'];

const oneOf = (list, x, d) => (list.includes(x) ? x : d);
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    blatt: oneOf(['franz', 'deutsch'], r.blatt, 'franz'),
    runden: oneOf(RUNDEN, r.runden, 3),
    zaehl: oneOf(['einfach', 'turnier'], r.zaehl, 'einfach'),
    hilfe: r.hilfe !== false, // beim Reizen zeigen, wie weit das eigene Blatt reicht
    augen: r.augen !== false, // Augen mitzählen
    ramsch: r.ramsch === true, // passen alle, wird Ramsch gespielt
    kontra: r.kontra === true, // Kontra und Re
    bock: r.bock === true, // doppelt zählende Runden
    timer: oneOf(TIMERS, r.timer, 0),
  };
}
