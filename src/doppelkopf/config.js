// Einstellungen des Spiels. Alles hier gilt für die ganze Partie, der Spielleiter ändert es im Warteraum.
export const ROUNDS = [0, 4, 8, 16]; // 0: offen, bis der Spielleiter beendet
export const TIMERS = [0, 20, 40, 60];
// Schalter mit Voreinstellung.
export const FLAGS = {
  nines: true, // mit Neunen, 48 Karten; sonst 40
  second: false, // zweite Herz-10 schlägt die erste im selben Stich
  solos: true, // Soli zum Ansagen
  fuchs: true, karlchen: true, doko: true, // Sonderpunkte
  pigs: false, // Schweinchen: beide Karo-Asse in einer Hand sind die höchsten Trümpfe
  armut: false, // höchstens drei Trümpfe: abgeben und mit dem Nehmer zusammen spielen
  bock: false, // Bockrunden: nach besonderen Spielen zählen die nächsten vier doppelt
  augen: true, // Augen aller Spieler am Tisch zeigen
};
const oneOf = (list, x, d) => (list.includes(x) ? x : d);
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    ...Object.fromEntries(Object.entries(FLAGS).map(([k, d]) => [k, typeof r[k] === 'boolean' ? r[k] : d])),
    rounds: oneOf(ROUNDS, r.rounds, 0),
    timer: oneOf(TIMERS, r.timer, 0),
  };
}
