// Durak: Einstellungen. Alles, was von außen kommt, läuft durch normalize.
import { DECKS } from './cards.js';
import { nameOf } from '../names.js';

// So heißt, wer verliert: der Name des Spiels aus namen.js ohne Artikel („Der Dumme“ wird „Dumme“). Beliebiger Text!
export const foolName = (name) => name.replace(/^(der|die|das)\s+(?=\S)/i, '');
export const FOOL = foolName(nameOf('durak'));

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const STARTS = ['links', 'durak', 'trumpf'];
export const UNTIL = [0, 3, 5];
export const TIMERS = [0, 15, 30, 60];

export const DEFAULTS = { deck: 36, shift: false, others: true, swap: false, start: 'links', until: 0, timer: 0 };

const one = (list, x, d) => (list.includes(x) ? x : d);
const flag = (x, d) => (typeof x === 'boolean' ? x : d);

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    deck: one(DECKS, r.deck, DEFAULTS.deck),
    shift: flag(r.shift, DEFAULTS.shift),
    others: flag(r.others, DEFAULTS.others),
    swap: flag(r.swap, DEFAULTS.swap),
    start: one(STARTS, r.start, DEFAULTS.start),
    until: one(UNTIL, r.until, DEFAULTS.until),
    timer: one(TIMERS, r.timer, DEFAULTS.timer),
  };
}

// Sechs Karten für jeden, solange das Deck reicht. Bei 24 Karten und fünf oder sechs Spielern sind es vier.
export const handSize = (deck, n) => Math.min(6, Math.floor(deck / n));

export function problems(cfg, n) {
  if (n < MIN_PLAYERS) return ['Dafür braucht es mindestens 2 Spieler. Lade Freunde ein oder nimm Computer dazu.'];
  if (n > MAX_PLAYERS) return ['Hier können höchstens 6 mitspielen.'];
  return [];
}

export function chips(cfg) {
  const c = normalize(cfg);
  const out = [`${c.deck} Karten`];
  if (c.shift) out.push('Weiterschieben');
  out.push(c.others ? 'Alle legen nach' : 'Nur der Angreifer legt nach');
  if (c.swap) out.push('Trumpf tauschen');
  out.push(c.until ? `Bis einer ${c.until}-mal ${FOOL} ist` : 'Offene Rundenzahl');
  if (c.timer) out.push(`${c.timer} s Zugzeit`);
  return out;
}
