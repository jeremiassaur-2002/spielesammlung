// Tic Tac Toe: das Spielfeld, rein gerechnet. Klassisch 9 Kästchen, groß 81 (Feld × 9 + Kästchen).
// Ein Kästchen ist null, 0 oder 1 (Platz). Ein kleines Feld ist null, 0, 1 oder 'voll' (gehört keinem).
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export const lineOf = (nine, seat) => LINES.find((l) => l.every((i) => nine[i] === seat)) || null;
export const isBig = (s) => s.cells.length === 81;
export const fieldCells = (s, f) => s.cells.slice(f * 9, f * 9 + 9);
export const openField = (s, f) => s.fields[f] === null;

// Alle Kästchen, in die der nächste Zug darf.
export function legalCells(s) {
  if (s.phase !== 'play') return [];
  const out = [];
  s.cells.forEach((c, i) => {
    if (c !== null) return;
    const f = Math.floor(i / 9);
    if (!isBig(s) || (openField(s, f) && (s.target === null || s.target === f))) out.push(i);
  });
  return out;
}

// Setzt ein Zeichen (der Zug ist schon geprüft). Liefert null, solange es weitergeht, sonst { winner, line }.
export function place(s, seat, i) {
  s.cells[i] = seat;
  if (!isBig(s)) {
    const line = lineOf(s.cells, seat);
    return line ? { winner: seat, line } : s.cells.includes(null) ? null : { winner: null, line: [] };
  }
  const f = Math.floor(i / 9);
  const small = fieldCells(s, f);
  if (lineOf(small, seat)) s.fields[f] = seat; else if (!small.includes(null)) s.fields[f] = 'voll';
  s.target = openField(s, i % 9) ? i % 9 : null;
  const line = lineOf(s.fields, seat);
  if (line) return { winner: seat, line };
  if (s.fields.includes(null)) return null;
  const n = (x) => s.fields.filter((y) => y === x).length;
  const d = s.cfg.voll === 'mehr' ? n(0) - n(1) : 0;
  return { winner: d > 0 ? 0 : d < 0 ? 1 : null, line: [] };
}
