// Schach: Was eine Figur wert ist und wo sie gern steht, in Hundertsteln eines Bauern. Selbst aufgestellt, nicht aus einem
// anderen Programm übernommen: Die Mitte zählt mehr als der Rand, Bauern sollen laufen, der König versteckt sich am Anfang
// in der Ecke und geht im Endspiel in die Mitte. WERT_M gilt am Anfang, WERT_E im Endspiel, dazwischen wird gemischt.
const GRUND_M = [0, 88, 325, 340, 500, 985, 0];
const GRUND_E = [0, 112, 295, 315, 535, 960, 0];
// Wie viel Kraft noch auf dem Brett ist: am Anfang 24, ohne Figuren 0
export const MASSE = Int8Array.of(0, 0, 1, 1, 2, 4, 0);
export const VOLL = 24;

// Je Figur (r Reihe 0 bis 7 von der eigenen Seite aus, l Linie 0 bis 7, m Nähe zur Mitte 0 bis 3): [Anfang, Endspiel]
const RAND = [0, 1, 2, 3, 3, 2, 1, 0];
const PLATZ = [
  null,
  (r, l) => [[0, 0, 4, 12, 26, 48, 80, 0][r] + (r === 1 && (l === 3 || l === 4) ? -22 : 0) + (r > 1 && r < 5 ? [-8, -5, 4, 14, 14, 0, -6, -9][l] : 0), [0, 0, 6, 18, 38, 72, 120, 0][r]],
  (r, l, m) => [[-32, -10, 10, 20][m] + (r === 0 ? -14 : r > 2 && r < 6 ? 6 : 0), [-34, -14, 6, 16][m]],
  (r, l, m) => [[-8, 2, 8, 12][m] + (r === 0 ? -14 : 0) + (r === 1 && (l === 1 || l === 6) ? 8 : 0), [-8, -2, 3, 7][m]],
  (r, l) => [(r === 6 ? 16 : r === 0 ? [-6, -2, 4, 12, 12, 6, -4, -8][l] : -2), r === 6 ? 12 : r > 3 ? 6 : 0],
  (r, l, m) => [[-6, 0, 3, 4][m] + (r === 0 ? 0 : r < 3 ? 2 : 0), [-16, -4, 10, 20][m]],
  (r, l, m) => [r === 0 ? [16, 24, 12, -14, 0, -12, 30, 18][l] : r === 1 ? [-6, -8, -24, -36, -36, -24, -6, -4][l] : -40 - r * 8, [-36, -12, 14, 28][m] + (r === 0 ? -10 : 0)],
];

export const WERT_M = new Int16Array(16 * 128); export const WERT_E = new Int16Array(16 * 128);
for (let a = 1; a <= 6; a++) for (let r = 0; r < 8; r++) for (let l = 0; l < 8; l++) {
  const [m, e] = PLATZ[a](r, l, Math.min(RAND[r], RAND[l]));
  WERT_M[a * 128 + r * 16 + l] = GRUND_M[a] + m; WERT_E[a * 128 + r * 16 + l] = GRUND_E[a] + e;
  // Schwarz steht gespiegelt und zählt negativ
  WERT_M[(a | 8) * 128 + (7 - r) * 16 + l] = -GRUND_M[a] - m; WERT_E[(a | 8) * 128 + (7 - r) * 16 + l] = -GRUND_E[a] - e;
}
