// Was ein Blatt wert ist: das beste aus fünf bis sieben Karten als eine Zahl, höher ist besser, gleich ist geteilt.
import { SUITS, SUIT_NAMES, RANKS, RANK_NAMES, rankName, suitOf, valueOf } from '../deck.js';

// Karte als Zahl: Wert (0 für 2 bis 12 für Ass) mal vier plus Farbe.
export const enc = (c) => (valueOf(c) - 2) * 4 + SUITS.indexOf(suitOf(c));

export const HIGH = 0; export const PAIR = 1; export const TWO = 2; export const TRIPS = 3; export const STRAIGHT = 4;
export const FLUSH = 5; export const FULL = 6; export const QUADS = 7; export const SF = 8;
// Mit 36 Karten sind fünf gleiche Farben seltener als ein Full House, deshalb tauschen die beiden den Platz.
const PLACE = [0, 1, 2, 3, 4, 5, 6, 7, 8]; const PLACE36 = [0, 1, 2, 3, 4, 6, 5, 7, 8];
export const catOf = (score, short) => (short ? PLACE36 : PLACE)[score >> 20];

// Höchster Wert (0 bis 12) einer Straße in dieser Wertemenge, sonst 0. Das Ass zählt auch unten: vor der 2, mit 36 Karten vor der 6.
function straightTop(m, low) {
  for (let t = 12; t >= low + 4; t--) if (((m >> (t - 4)) & 31) === 31) return t;
  return (m & 0x1000) && ((m >> low) & 15) === 15 ? low + 3 : 0;
}
const TOP = [new Uint8Array(8192), new Uint8Array(8192)];
for (let m = 0; m < 8192; m++) { TOP[0][m] = straightTop(m, 0); TOP[1][m] = straightTop(m, 4); }

const cnt = new Uint8Array(13); const mask = new Uint16Array(4); const num = new Uint8Array(4);
// Die k höchsten Werte einer Menge, je vier Bit.
function top(m, k) { let x = 0; for (let r = 12; r >= 0 && k; r--) if ((m >> r) & 1) { x = (x << 4) | (r + 2); k--; } return x; }

// h: Karten als Zahlen, n: wie viele davon zählen (5 bis 7, für den Computer auch weniger).
export function score(h, n = h.length, short = false) {
  cnt.fill(0); mask.fill(0); num.fill(0);
  let all = 0;
  for (let i = 0; i < n; i++) { const r = h[i] >> 2; const s = h[i] & 3; cnt[r]++; mask[s] |= 1 << r; num[s]++; all |= 1 << r; }
  const S = TOP[short ? 1 : 0];
  let fm = 0;
  for (let s = 0; s < 4; s++) if (num[s] >= 5) fm = mask[s];
  if (fm && S[fm]) return (8 << 20) | (S[fm] + 2);
  let q = -1; let t = -1; let t2 = -1; let p = -1; let p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const c = cnt[r];
    if (c === 4) { if (q < 0) q = r; } else if (c === 3) { if (t < 0) t = r; else if (t2 < 0) t2 = r; } else if (c === 2) { if (p < 0) p = r; else if (p2 < 0) p2 = r; }
  }
  if (q >= 0) return (7 << 20) | ((q + 2) << 4) | top(all & ~(1 << q), 1);
  if (t >= 0 && (t2 >= 0 || p >= 0)) return ((short ? 5 : 6) << 20) | ((t + 2) << 4) | (Math.max(t2, p) + 2);
  if (fm) return ((short ? 6 : 5) << 20) | top(fm, 5);
  if (S[all]) return (4 << 20) | (S[all] + 2);
  if (t >= 0) return (3 << 20) | ((t + 2) << 8) | top(all & ~(1 << t), 2);
  if (p2 >= 0) return (2 << 20) | ((p + 2) << 8) | ((p2 + 2) << 4) | top(all & ~(1 << p) & ~(1 << p2), 1);
  if (p >= 0) return (1 << 20) | ((p + 2) << 12) | top(all & ~(1 << p), 3);
  return top(all, 5);
}
export const scoreOf = (cards, short = false) => score(cards.map(enc), cards.length, short);

// Die fünf Karten, die zählen.
export function best5(cards, short = false) {
  const goal = scoreOf(cards, short); const n = cards.length;
  if (n <= 5) return cards.slice();
  for (let a = 0; a < n; a++) for (let b = n === 7 ? a + 1 : a; b < n; b++) {
    const five = cards.filter((_, i) => i !== a && i !== b);
    if (five.length === 5 && scoreOf(five, short) === goal) return five;
  }
  return cards.slice(0, 5);
}

const rankAt = (score, shift) => RANKS[((score >> shift) & 15) - 2];
const many = (r) => rankName(r, 2);
const one = (r) => RANK_NAMES[r] || r;
export const CATS = ['Höchste Karte', 'Paar', 'Zwei Paare', 'Drilling', 'Straße', 'Flush', 'Full House', 'Vierling', 'Straight Flush'];
// { cat, name: 'Straße', detail: '10 bis Ass', text: 'Straße, 10 bis Ass' }
export function describe(cards, short = false) {
  const x = scoreOf(cards, short); const cat = catOf(x, short); const at = (s) => rankAt(x, s);
  const from = () => { const t = x & 15; return `${t === (short ? 9 : 5) ? 'Ass' : one(RANKS[t - 6])} bis ${one(RANKS[t - 2])}`; };
  let name = CATS[cat]; let detail = '';
  if (cat === HIGH) detail = one(top1(x, cards.length));
  if (cat === PAIR) detail = many(at(12));
  if (cat === TWO) detail = `${many(at(8))} und ${many(at(4))}`;
  if (cat === TRIPS) detail = many(at(8));
  if (cat === STRAIGHT || cat === SF) detail = from();
  if (cat === FLUSH) detail = `${SUIT_NAMES[suitOf(best5(cards, short)[0])]}, höchste Karte ${one(at(16))}`;
  if (cat === FULL) detail = `drei ${many(at(4))}, zwei ${many(at(0))}`;
  if (cat === QUADS) detail = many(at(4));
  if (cat === SF && (x & 15) === 14) { name = 'Royal Flush'; detail = '10 bis Ass in einer Farbe'; }
  const text = cat === HIGH || cat === PAIR ? `${name} ${detail}` : cat === SF && name[0] === 'R' ? name : `${name}, ${detail}`;
  return { cat, name, detail, text };
}
// Bei weniger als fünf Karten steht der höchste Wert weiter rechts.
const top1 = (x, n) => RANKS[((x >> (4 * (Math.min(5, n) - 1))) & 15) - 2];
