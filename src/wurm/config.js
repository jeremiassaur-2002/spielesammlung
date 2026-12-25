// Einstellungen im Warteraum. Kommen über das Netz, deshalb wird alles auf bekannte Werte gebracht.
import { normalizeRoll } from '../ui/dice.js';

export const MIN = 2;
export const MAX = 7;
export const TIMERS = [0, 20, 40, 60];
// Was ein Patzer mit der Auslage macht.
export const SHUT = {
  original: { name: 'Wenn jemand einen Teller verliert', text: 'Dein oberster Teller geht zurück in die Kammer, und der höchste andere bekommt eine Haube. Hast du noch keinen Teller, passiert nichts.' },
  immer: { name: 'Bei jedem Patzer', text: 'Der höchste offene Teller bekommt immer eine Haube, auch wenn du noch keinen hast. Die Partie wird kürzer.' },
};

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    shut: r.shut === 'immer' ? 'immer' : 'original',
    chance: r.chance === true,
    roll: normalizeRoll(r.roll),
    timer: TIMERS.includes(r.timer) ? r.timer : 0,
  };
}

export function problems(cfg, n) {
  if (n < MIN) return ['Es braucht mindestens 2 Spieler. Lade Freunde ein oder nimm Computer dazu.'];
  if (n > MAX) return ['Mehr als 7 Tiere passen nicht in die Kammer.'];
  return [];
}

export function chips(cfg) {
  const c = normalize(cfg);
  const out = [{ schuetteln: 'Würfeln durch Schütteln', knopf: 'Würfeln per Knopf', beides: 'Schütteln oder Knopf' }[c.roll]];
  if (c.shut === 'immer') out.push('Jeder Patzer deckt einen Teller zu');
  if (c.chance) out.push('Chance sichtbar');
  if (c.timer) out.push(c.timer + ' s Zugzeit');
  return out;
}
