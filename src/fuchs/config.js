// Einstellungen im Warteraum. Kommen über das Netz, deshalb wird alles auf bekannte Werte gebracht.
import { normalizeRoll, ROLL_NAMES } from '../ui/dice.js';

export const DICE = [3, 4, 5, 6]; // Würfel für jeden
export const LOSS = ['eins', 'daneben'];
export const EXACT = ['zweifler', 'alle'];
export const DOUBT = ['naechster', 'jeder'];
export const TIMES = [0, 30, 60, 90];

const one = (list, x) => (list.includes(x) ? x : null);
export function normalize(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  return {
    roll: normalizeRoll(c.roll),
    dice: one(DICE, c.dice) ?? 5,
    loss: one(LOSS, c.loss) ?? 'eins',
    exact: one(EXACT, c.exact) ?? 'zweifler',
    doubt: one(DOUBT, c.doubt) ?? 'naechster',
    show: c.show === true,
    tips: c.tips === true,
    time: one(TIMES, c.time) ?? 0,
  };
}
export const problems = (cfg, n) => (n < 2 ? ['Es braucht mindestens zwei Spieler.'] : n > 8 ? ['Höchstens acht Spieler.'] : []);
export function chips(c) {
  return [
    `${c.dice} Würfel für jeden`,
    c.loss === 'eins' ? 'Falsch kostet einen Würfel' : 'Falsch kostet so viele wie daneben',
    ...(c.exact === 'alle' ? ['Genau getroffen: alle anderen verlieren einen'] : []),
    ...(c.doubt === 'jeder' ? ['Jeder darf zweifeln'] : []),
    ...(c.show ? ['Zeigen und neu würfeln'] : []),
    ...(c.tips ? ['Tipps an'] : []),
    ...(c.time ? [`${c.time} s je Zug`] : []),
    ...(c.roll !== 'beides' ? ['Würfeln: ' + ROLL_NAMES[c.roll]] : []),
  ];
}
