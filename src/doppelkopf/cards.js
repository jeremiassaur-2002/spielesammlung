// Karten, Trümpfe und Stiche. Jede Karte gibt es zweimal, deshalb hängt am Kartennamen a oder b: 'kDa', 'h10b'.
// Spielarten: 'n' Normalspiel (Karo ist Trumpf), 'k' 'p' 'h' 'r' Farbsolo, 'D' Damensolo, 'B' Bubensolo, 'A' ohne Trumpf.
export const SUITS = ['k', 'p', 'h', 'r'];
export const SOLOS = ['D', 'B', 'k', 'p', 'h', 'r', 'A'];
const POINTS = { A: 11, 10: 10, K: 4, D: 3, B: 2, 9: 0 };
const RANKS = ['A', '10', 'K', 'D', 'B', '9'];
const HIGH = { A: 6, 10: 5, K: 4, D: 3, B: 2, 9: 1 };

export const base = (c) => c.slice(0, -1); // ohne a/b
export const suitOf = (c) => c[0];
export const rankOf = (c) => c.slice(1, -1);
export const isCard = (c) => typeof c === 'string' && /^[kphr](9|10|B|D|K|A)[ab]$/.test(c);
export const makeDeck = (nines) => SUITS.flatMap((s) => RANKS.filter((r) => nines || r !== '9').flatMap((r) => [s + r + 'a', s + r + 'b']));
export const augenOf = (cards) => cards.reduce((x, c) => x + POINTS[rankOf(c)], 0);
export const isRe = (c) => base(c) === 'kD';
export const isFox = (c) => base(c) === 'rA';

// Trumpffarbe der Spielart, null bei Damen, Buben und ohne Trumpf.
export const trumpSuit = (mode) => (mode === 'n' ? 'r' : SUITS.includes(mode) ? mode : null);
// Stärke als Trumpf, 0 = kein Trumpf. pigs: Die Karo-Asse sind Schweinchen.
export function trumpRank(c, mode, pigs = false) {
  const s = suitOf(c); const r = rankOf(c); const t = trumpSuit(mode); const by = 4 - SUITS.indexOf(s);
  if (!t) return r === mode ? 20 + by : 0;
  if (pigs && t === 'r' && s === 'r' && r === 'A') return 50;
  if (s === 'h' && r === '10') return 40;
  if (r === 'D') return 30 + by;
  if (r === 'B') return 20 + by;
  return s === t ? HIGH[r] : 0;
}
export const isTrump = (c, mode) => trumpRank(c, mode) > 0;
// Was bedient werden muss: 't' Trumpf oder die Fehlfarbe.
export const classOf = (c, mode) => (isTrump(c, mode) ? 't' : suitOf(c));
export const strength = (c, mode, pigs) => (isTrump(c, mode) ? 100 + trumpRank(c, mode, pigs) : HIGH[rankOf(c)]);

// Schlägt die später gelegte Karte b die bisher höchste a? Gleiche Karten: Die erste gewinnt. Ausnahme auf Wunsch: Herz-10.
export function beats(a, b, mode, { pigs = false, second = false } = {}) {
  const ca = classOf(a, mode); const cb = classOf(b, mode);
  if (ca !== cb) return cb === 't';
  const x = strength(a, mode, pigs); const y = strength(b, mode, pigs);
  return y > x || (y === x && second && cb === 't' && base(b) === 'h10');
}
// Stelle der höchsten Karte im Stich (0 = zuerst gelegt).
export const bestOf = (cards, mode, opt) => cards.reduce((w, c, i) => (i && beats(cards[w], c, mode, opt) ? i : w), 0);
export function legal(hand, trick, mode) {
  if (!trick.length) return hand.slice();
  const need = classOf(trick[0], mode);
  const same = hand.filter((c) => classOf(c, mode) === need);
  return same.length ? same : hand.slice();
}
// Trümpfe links, höchster zuerst, danach die Fehlfarben.
export function sortCards(hand, mode, pigs = false) {
  const place = { k: 3, h: 2, p: 1, r: 0 };
  const key = (c) => (isTrump(c, mode) ? 1000 + trumpRank(c, mode, pigs) : place[suitOf(c)] * 10 + HIGH[rankOf(c)]);
  return hand.slice().sort((a, b) => key(b) - key(a) || (a < b ? -1 : 1));
}
