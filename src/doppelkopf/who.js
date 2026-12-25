// Wer gehört zu wem? Rechnet nur mit dem, was am Tisch offen liegt, dazu mit den eigenen Karten.
import { isRe } from './cards.js';

// Alle Verteilungen der beiden Kreuz-Damen, die noch möglich sind: Paare [Platz, Platz], gleich = stilles Solo.
// queens: Plätze, die schon eine gelegt haben. calls: Ansagen. mine: { seat, k } eigene Kreuz-Damen am Anfang.
export function holders({ play, queens, calls, mine = null }) {
  const out = [];
  play.forEach((a, i) => play.slice(i).forEach((b) => {
    const k = (seat) => (a === seat) + (b === seat);
    if (play.some((x) => queens.filter((q) => q === x).length > k(x))) return;
    if (calls.some((c) => (c.p === 're') !== k(c.seat) > 0)) return;
    if (mine && k(mine.seat) !== mine.k) return;
    out.push([a, b]);
  }));
  return out;
}
// Partei je Platz, soweit sie für diesen Platz feststeht: 're', 'ko' oder null. seat null: Zuschauer.
export function knownParties(s, seat) {
  const out = Array(s.n).fill(null);
  if (s.kind !== 'normal') {
    const all = s.kind === 'solo' || (s.kind === 'armut' && s.armut.taker !== null) || (s.kind === 'hochzeit' && s.clear > 0);
    for (const i of s.play) if (s.re.includes(i)) out[i] = 're'; else if (all) out[i] = 'ko';
    if (s.kind === 'armut' && s.armut.taker === null) return Array(s.n).fill(null);
    return out;
  }
  const mine = seat === null ? null : { seat, k: s.hands[seat].filter(isRe).length + s.queens.filter((q) => q === seat).length };
  const list = holders({ play: s.play, queens: s.queens, calls: s.calls, mine });
  for (const i of s.play) {
    const re = list.filter((h) => h.includes(i)).length;
    if (re === list.length) out[i] = 're'; else if (!re) out[i] = 'ko';
  }
  return out;
}
