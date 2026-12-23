// Spruchkarten: Kennung = Stapel + Nummer, z. B. dh12 (Deutsch harmlos, Karte 12).
import dh from './stapel/de-harmlos.js';
import dd from './stapel/de-derb.js';
import eh from './stapel/en-harmlos.js';
import ed from './stapel/en-derb.js';

export const STAPEL = { dh, dd, eh, ed };

export function spruch(id) {
  const m = /^(dh|dd|eh|ed)(\d{1,4})$/.exec(typeof id === 'string' ? id : '');
  return (m && STAPEL[m[1]][Number(m[2])]) || null;
}

// Alle Karten der eingeschalteten Stapel; bei „nur selbst tippen“ gibt es keine.
export function karten(cfg) {
  if (cfg.tippen === 'nur') return [];
  return Object.keys(STAPEL).filter((k) => cfg.stapel[k]).flatMap((k) => STAPEL[k].map((_, i) => k + i));
}
