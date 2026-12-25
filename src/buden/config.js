// Budenbesitzer: Einstellungen der Partie. Alles, was von außen kommt, geht durch normalize.
import { normalizeRoll } from '../ui/dice.js';

export const ENDS = ['zeit', 'letzter']; // nach Zeit gewinnt der Reichste, sonst spielt man, bis einer übrig ist
export const MINUTES = [30, 45, 60, 90];
export const TIMERS = [0, 30, 60, 90];
export const START_CASH = [800, 1100, 1500];
export const AUCTIONS = ['verdeckt', 'offen', 'aus']; // alle einmal verdeckt, reihum höher, gar nicht
export const MIRRORS = ['rueck', 'aussetzen']; // Spiegellabyrinth: nächster Wurf rückwärts oder einmal aussetzen
export const SEATS = 6;
export const DEFAULTS = { end: 'zeit', minutes: 45, cash: 1100, hat: false, auction: 'verdeckt', mirror: 'rueck', timer: 0 };
const one = (x, list, d) => (list.includes(x) ? x : d);

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}; const D = DEFAULTS;
  return {
    end: one(r.end, ENDS, D.end),
    minutes: one(r.minutes, MINUTES, D.minutes),
    cash: one(r.cash, START_CASH, D.cash),
    hat: r.hat === true,
    auction: one(r.auction, AUCTIONS, D.auction),
    mirror: one(r.mirror, MIRRORS, D.mirror),
    timer: one(r.timer, TIMERS, D.timer),
    roll: normalizeRoll(r.roll),
  };
}
export const problems = (cfg, n) => (n > SEATS ? [`Höchstens ${SEATS} können mitspielen.`] : []);
export function chips(raw) {
  const c = normalize(raw); const D = DEFAULTS;
  return [
    c.end === 'zeit' ? `${c.minutes} Minuten` : 'Bis einer übrig ist',
    ...(c.cash !== D.cash ? [`${c.cash} Taler am Anfang`] : []),
    ...(c.hat ? ['Spendenhut'] : []),
    ...(c.auction === 'aus' ? ['Ohne Versteigern'] : c.auction === 'offen' ? ['Reihum versteigern'] : []),
    ...(c.mirror !== D.mirror ? ['Labyrinth: aussetzen'] : []),
    ...(c.timer ? [`${c.timer} s je Zug`] : []),
  ];
}
