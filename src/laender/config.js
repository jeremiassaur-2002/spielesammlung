// Einstellungen einer Partie. Kommen auch von anderen Geräten, also streng prüfen.
import { normalizeRoll } from '../ui/dice.js';

export const TIMERS = [0, 30, 60, 90];
export const ROUNDS = [0, 8, 12, 16];
const DEFAULT = { ziel: 'auftrag', sieg: 'halten', start: 'selbst', karten: true, abwehr: 'auto', runden: 0, timer: 0 };
const one = (list, x, d) => (list.includes(x) ? x : d);

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    ziel: one(['auftrag', 'alles'], r.ziel, DEFAULT.ziel),
    sieg: one(['sofort', 'halten'], r.sieg, DEFAULT.sieg),
    start: one(['selbst', 'zufall'], r.start, DEFAULT.start),
    karten: typeof r.karten === 'boolean' ? r.karten : DEFAULT.karten,
    abwehr: one(['auto', 'selbst'], r.abwehr, DEFAULT.abwehr),
    runden: one(ROUNDS, r.runden, DEFAULT.runden),
    timer: one(TIMERS, r.timer, DEFAULT.timer),
    roll: normalizeRoll(r.roll),
  };
}
export const problems = (cfg, n) => (n > 6 ? ['Höchstens sechs können mitspielen.'] : []);
export const chips = (c) => [c.ziel === 'auftrag' ? 'Geheime Aufträge' : 'Alles erobern', c.karten ? 'Mit Aktionskarten' : 'Ohne Karten', c.runden ? c.runden + ' Runden' : '', c.timer ? c.timer + ' s' : ''].filter(Boolean);
