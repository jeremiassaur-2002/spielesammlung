// Einstellungen im Warteraum. Kommen über das Netz, deshalb wird alles auf bekannte Werte gebracht.
import { normalizeRoll, ROLL_NAMES } from '../ui/dice.js';
import { nameOf } from '../names.js';

export const LIVES = [2, 3, 4, 5, 6];
export const LIE = [1, 2]; // Leben, die ein aufgeflogenes gelogenes 21er kostet
export const TIMES = [0, 30, 60, 90];

const one = (list, x) => (list.includes(x) ? x : null);
export function normalize(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  return {
    roll: normalizeRoll(c.roll),
    lives: one(LIVES, c.lives) ?? 3,
    lie: one(LIE, c.lie) ?? 2,
    blind: c.blind === true,
    time: one(TIMES, c.time) ?? 0,
  };
}
export const problems = (cfg, n) => (n < 2 ? ['Es braucht mindestens zwei Spieler.'] : n > 8 ? ['Höchstens acht Spieler.'] : []);
export function chips(c) {
  return [
    `${c.lives} Leben`,
    `Gelogenes ${nameOf('maexchen')} kostet ${c.lie}`,
    ...(c.blind ? ['Ungesehen weitergeben'] : []),
    ...(c.time ? [`${c.time} s je Zug`] : []),
    ...(c.roll !== 'beides' ? ['Würfeln: ' + ROLL_NAMES[c.roll]] : []),
  ];
}
