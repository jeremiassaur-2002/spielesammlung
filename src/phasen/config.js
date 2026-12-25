// Einstellungen. Alles, was von außen kommt, läuft durch normalize.
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const HAND = 10;
export const MODES = ['stock', 'punkte']; // wer zuerst oben ist, oder alle steigen jede Runde und wenige Strafpunkte gewinnen
export const LENGTHS = [10, 7, 5];
export const ORDERS = ['fest', 'frei'];
export const SKIPS = ['wahl', 'naechster'];
export const TIMERS = [0, 30, 60, 90];
export const DEFAULTS = { mode: 'stock', length: 10, order: 'fest', swap: false, skip: 'wahl', hint: true, timer: 0 };

const one = (list, x, d) => (list.includes(x) ? x : d);
const flag = (x, d) => (typeof x === 'boolean' ? x : d);

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const mode = one(MODES, r.mode, DEFAULTS.mode);
  return {
    mode, length: one(LENGTHS, r.length, DEFAULTS.length),
    order: mode === 'punkte' ? 'fest' : one(ORDERS, r.order, DEFAULTS.order), // steigen alle zusammen, haben alle dieselbe Aufgabe
    swap: flag(r.swap, DEFAULTS.swap), skip: one(SKIPS, r.skip, DEFAULTS.skip), hint: flag(r.hint, DEFAULTS.hint), timer: one(TIMERS, r.timer, DEFAULTS.timer),
  };
}

export function problems(cfg, n) {
  if (n < MIN_PLAYERS) return ['Dafür braucht es mindestens 2 Spieler. Lade Freunde ein oder nimm Computer dazu.'];
  if (n > MAX_PLAYERS) return ['Hier können höchstens 6 mitspielen.'];
  return [];
}

export function chips(cfg) {
  const c = normalize(cfg);
  const out = [c.mode === 'stock' ? `${c.length} Stockwerke` : `${c.length} Runden, wenige Punkte gewinnen`];
  if (c.mode === 'stock') out.push(c.order === 'fest' ? 'Aufgaben der Reihe nach' : 'Aufgaben frei wählen');
  if (c.swap) out.push('Joker tauschen');
  if (c.skip === 'naechster') out.push('Aussetzen trifft den Nächsten');
  if (!c.hint) out.push('Ohne Hilfe');
  if (c.timer) out.push(`${c.timer} s Zugzeit`);
  return out;
}
