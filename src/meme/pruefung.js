// Was von anderen Handys kommt, wird hier neu zusammengesetzt: nur bekannte Felder, richtige Arten, begrenzte Längen.
// Alles andere fällt weg. So kann ein gefälschter Stand weder HTML einschleusen noch die Anzeige abstürzen lassen.
import { bildOk, saubererText, HAND } from './engine.js';
import { spruch } from './sprueche.js';

const PHASEN = new Set(['bild', 'legen', 'lesen', 'wahl', 'ergebnis', 'ende']);
const QUELLE = { frei: 'frei', imgflip: 'imgflip', eigen: 'eigene' };
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const liste = (x, max) => (Array.isArray(x) ? x.slice(0, max) : []);
const zahl = (x, max) => (Number.isInteger(x) && x >= 0 ? Math.min(x, max) : 0);
const keyOk = (k) => typeof k === 'string' && /^[0-9a-z]{8}$/.test(k);

export function pruefeStand(s, ids, cfg) {
  if (!obj(s) || !PHASEN.has(s.phase) || !obj(s.punkte)) return null;
  const id = (x) => typeof x === 'string' && ids.has(x);
  const nurIds = (x) => [...new Set(liste(x, 64).filter(id))];
  const bild = (b) => { const x = bildOk(b); return x && cfg.bilder[QUELLE[x.src]] ? x : null; };
  if (!id(s.waehler) || (s.richter !== null && !id(s.richter))) return null;
  const spiel = (x) => (obj(x) && keyOk(x.key) ? { id: id(x.id) ? x.id : null, key: x.key, text: saubererText(x.text), stimmen: zahl(x.stimmen, 99) } : null);
  let ergebnis = null;
  if (s.phase === 'ergebnis') {
    if (!obj(s.ergebnis)) return null;
    ergebnis = { sieger: nurIds(s.ergebnis.sieger), keys: liste(s.ergebnis.keys, 64).filter(keyOk), spiele: liste(s.ergebnis.spiele, 64).map(spiel).filter(Boolean) };
  }
  let tafel = null;
  if (s.phase === 'ende') {
    if (!obj(s.tafel)) return null;
    tafel = {};
    for (const i of ids) tafel[i] = liste(s.tafel[i], 40).filter(obj).map((x) => ({ bild: bild(x.bild), text: saubererText(x.text) }));
  }
  return {
    runde: zahl(s.runde, 9999), phase: s.phase, richter: s.richter, waehler: s.waehler, bild: bild(s.bild),
    gelegt: nurIds(s.gelegt),
    anzahl: zahl(s.anzahl, 64),
    gezeigt: liste(s.gezeigt, 64).filter((x) => obj(x) && keyOk(x.key)).map((x) => ({ key: x.key, text: saubererText(x.text) })),
    gestimmt: nurIds(s.gestimmt),
    ergebnis,
    punkte: Object.fromEntries([...ids].map((i) => [i, zahl(s.punkte[i], 999)])),
    weg: nurIds(s.weg),
    gespielt: liste(s.gespielt, 3000).filter((k) => typeof k === 'string' && /^(frei|imgflip|eigen):[\w-]{1,40}$/.test(k)),
    sieger: s.phase === 'ende' ? nurIds(s.sieger) : null,
    tafel,
  };
}

export function pruefeHand(h) {
  if (!obj(h) || !Array.isArray(h.karten)) return null;
  const m = h.mein;
  return {
    karten: h.karten.slice(0, HAND).filter((k) => spruch(k)),
    joker: zahl(h.joker, 999),
    mein: obj(m) && keyOk(m.key) ? { key: m.key, text: saubererText(m.text), card: spruch(m.card) ? m.card : null } : null,
    stimme: keyOk(h.stimme) ? h.stimme : null,
  };
}
