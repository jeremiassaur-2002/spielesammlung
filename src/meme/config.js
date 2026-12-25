// Einstellungen der Meme-Runde und ihre Prüfung.
import { nameOf } from '../names.js';
export const MIN = 3;
export const MAX = 15;

export const SIEGER = { richter: 'Sieger wird Richter', reihum: 'Richter reihum', abstimmung: 'Alle stimmen ab' };
export const STAPEL_NAMEN = { dh: 'Deutsch harmlos', dd: 'Deutsch derb (ab 18)', eh: 'Englisch harmlos', ed: 'Englisch derb (ab 18)' };
export const TIPPEN = { aus: 'Nur Karten', j2: '2 Joker', j5: '5 Joker', immer: 'Karten oder selbst tippen', nur: 'Nur selbst tippen' };
export const QUELLEN = { eigene: 'Eigene Memes', frei: 'Freie Bilder', imgflip: 'Imgflip-Vorlagen' };
export const ZIELE = [3, 5, 7, 10];
export const ZEITEN = [0, 60, 90, 120];

const VORGABE = {
  sieger: 'richter', stapel: { dh: true, dd: false, eh: false, ed: false }, tippen: 'j2',
  bilder: { eigene: true, frei: true, imgflip: false }, ziel: 5, zeit: 0, tausch: true,
};

const eines = (v, liste, d) => (typeof v === typeof d && liste.includes(v) ? v : d);
const schalter = (o, d) => Object.fromEntries(Object.keys(d).map((k) => [k, o && typeof o === 'object' && typeof o[k] === 'boolean' ? o[k] : d[k]]));

export function normalize(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  return {
    sieger: eines(c.sieger, Object.keys(SIEGER), VORGABE.sieger),
    stapel: schalter(c.stapel, VORGABE.stapel),
    tippen: eines(c.tippen, Object.keys(TIPPEN), VORGABE.tippen),
    bilder: schalter(c.bilder, VORGABE.bilder),
    ziel: eines(c.ziel, ZIELE, VORGABE.ziel),
    zeit: eines(c.zeit, ZEITEN, VORGABE.zeit),
    tausch: typeof c.tausch === 'boolean' ? c.tausch : VORGABE.tausch,
  };
}

export const jokerZahl = (cfg) => ({ aus: 0, j2: 2, j5: 5 }[cfg.tippen] ?? Infinity);

const an = (o, namen) => Object.keys(namen).filter((k) => o[k]).map((k) => namen[k]);

export function chips(cfg) {
  const out = [SIEGER[cfg.sieger]];
  if (cfg.tippen !== 'nur') out.push(...an(cfg.stapel, STAPEL_NAMEN));
  out.push(TIPPEN[cfg.tippen], ...an(cfg.bilder, QUELLEN), `Ziel: ${cfg.ziel} Bilder`);
  if (cfg.zeit) out.push(`${cfg.zeit} Sekunden zum Legen`);
  return out;
}

export function problems(cfg, n) {
  const out = [];
  if (n < MIN) out.push(`Für ${nameOf('meme')} braucht ihr mindestens ${MIN} Leute.`);
  if (n > MAX) out.push(`${nameOf('meme')} geht mit höchstens ${MAX} Leuten.`);
  if (cfg.tippen !== 'nur' && !Object.values(cfg.stapel).some(Boolean)) out.push('Schaltet mindestens einen Stapel mit Sprüchen ein.');
  if (!Object.values(cfg.bilder).some(Boolean)) out.push('Schaltet mindestens eine Bildquelle ein.');
  return out;
}
