// Mühle: das Brett. Punkte, Mühlen und erlaubte Züge, ohne Oberfläche und Netz.
// Drei Ringe mit je acht Punkten. Punkt = Ring × 8 + Stelle: Ring 0 liegt außen, Stelle 0 ist oben links, dann im Uhrzeigersinn.
export const N = 24;
export const STONES = 9;
export const LONG = 100; // so viele Züge (beide zusammen) ohne Mühle, dann unentschieden

const DIR = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
// Lage in Schritten von der Mitte aus, −3 bis 3
export const SPOT = Array.from({ length: N }, (_, c) => DIR[c % 8].map((d) => d * (3 - Math.floor(c / 8))));

export const NEAR = Array.from({ length: N }, (_, c) => {
  const r = Math.floor(c / 8); const i = c % 8;
  const out = [r * 8 + ((i + 1) % 8), r * 8 + ((i + 7) % 8)];
  if (i % 2) { if (r > 0) out.push(c - 8); if (r < 2) out.push(c + 8); }
  return out;
});
// Erst die zwölf Seiten der Ringe, dann die vier Querlinien
export const MILLS = [
  ...[0, 1, 2].flatMap((r) => [0, 2, 4, 6].map((i) => [r * 8 + i, r * 8 + i + 1, r * 8 + ((i + 2) % 8)])),
  ...[1, 3, 5, 7].map((i) => [i, i + 8, i + 16]),
];
export const MILLS_OF = Array.from({ length: N }, (_, c) => MILLS.flatMap((m, k) => (m.includes(c) ? [k] : [])));

export const count = (cells, seat) => cells.reduce((n, c) => n + (c === seat ? 1 : 0), 0);
export const left = (s, seat) => s.hand[seat] + count(s.cells, seat); // Steine, die noch im Spiel sind
export const inMill = (cells, c) => cells[c] !== null && MILLS_OF[c].some((k) => MILLS[k].every((x) => cells[x] === cells[c]));
export const jumps = (s, seat) => s.cfg.springen === 'ja' && s.hand[seat] === 0 && count(s.cells, seat) === 3;

// Punkte, die ein Stein von hier aus erreicht.
export function targets(s, seat, from) {
  if (s.hand[seat] > 0 || s.cells[from] !== seat) return [];
  const to = jumps(s, seat) ? s.cells.map((_, c) => c) : NEAR[from];
  return to.filter((c) => s.cells[c] === null);
}
// Steine von seat, die der andere wegnehmen darf: keine aus Mühlen, außer es gibt nur solche.
export function takeable(cells, seat) {
  const all = cells.flatMap((c, i) => (c === seat ? [i] : []));
  const open = all.filter((c) => !inMill(cells, c));
  return open.length ? open : all;
}
// Alle erlaubten Züge des Platzes, der dran ist, in der Form, in der sie an den Spielleiter gehen.
export function legal(s) {
  const seat = s.turn;
  if (s.phase !== 'play') return [];
  if (s.take) return takeable(s.cells, 1 - seat).map((at) => ({ t: 'nimm', at }));
  if (s.hand[seat] > 0) return s.cells.flatMap((c, to) => (c === null ? [{ t: 'setz', to }] : []));
  return s.cells.flatMap((c, from) => (c === seat ? targets(s, seat, from).map((to) => ({ t: 'zug', from, to })) : []));
}

// Stellung als Zahl (24 Stellen zur Basis 3, dazu wer dran ist). Passt genau in eine Gleitkommazahl.
export const keyOf = (cells, turn) => cells.reduce((k, c) => k * 3 + (c === null ? 0 : c + 1), 0) * 2 + turn;
export function fromKey(key) {
  const turn = key % 2; let k = (key - turn) / 2; const cells = Array(N).fill(null);
  for (let c = N - 1; c >= 0; c--) { const d = k % 3; if (d) cells[c] = d - 1; k = (k - d) / 3; }
  return { cells, turn };
}

// ---------- Ausführen (vorher geprüft) ----------
const finish = (s, winner, why) => Object.assign(s, { phase: 'end', turn: null, take: 0, winner, why });

// Der Platz seat ist fertig, der andere kommt dran. Kann er nicht mehr, ist die Runde vorbei.
function pass(s, seat) {
  const foe = 1 - seat;
  s.take = 0;
  s.turn = foe;
  if (!legal(s).length) { finish(s, seat, 'fest'); return; }
  if (s.hand[0] || s.hand[1]) return; // Beim Setzen wiederholt sich nichts
  const key = keyOf(s.cells, foe);
  s.seen.push(key);
  if (s.seen.filter((k) => k === key).length >= 3) finish(s, null, 'dreimal');
  else if (s.quiet >= LONG) finish(s, null, 'lang');
}
// Stein hinlegen oder ziehen (from null: aus dem Korb).
export function move(s, seat, from, to) {
  if (from === null) { s.hand[seat]--; s.quiet = 0; s.seen = []; } else { s.cells[from] = null; s.quiet++; }
  s.cells[to] = seat;
  const mills = MILLS_OF[to].filter((k) => MILLS[k].every((c) => s.cells[c] === seat));
  s.last = { seat, from, to, mills, took: [] };
  s.count++;
  if (mills.length) s.quiet = 0;
  s.take = Math.min(mills.length, s.cfg.doppel === 'zwei' ? 2 : 1, count(s.cells, 1 - seat));
  if (!s.take) pass(s, seat);
}
export function take(s, seat, at) {
  s.cells[at] = null;
  s.last.took.push(at);
  s.count++;
  s.take--;
  s.seen = [];
  if (left(s, 1 - seat) < 3) finish(s, seat, 'steine');
  else if (!s.take) pass(s, seat);
}
