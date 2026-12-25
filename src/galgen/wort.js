// Buchstaben, Wörter und Schwierigkeit. Reine Rechnung, ohne Netz und Anzeige.
import { LISTE } from './words.js';

export const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜß';
export const MIN = 3; // Buchstaben
export const MAX = 22;
const MAX_ALL = 26; // mit Leerzeichen und Bindestrichen
export const isLetter = (c) => typeof c === 'string' && c.length === 1 && ABC.includes(c);
export const letters = (w) => [...w].filter(isLetter);
export const letterCount = (w) => letters(w).length;

// Bringt eine Eingabe in Großbuchstaben (ß bleibt ß, é wird E). null: enthält etwas anderes als Buchstaben.
export function toWord(raw) {
  if (typeof raw !== 'string' || raw.length > 80) return null;
  let out = '';
  for (const ch of raw.normalize('NFC').replace(/[\u2010-\u2015]/g, '-').trim().replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ')) {
    const up = ch === 'ß' || ch === 'ẞ' ? 'ß' : ch.toUpperCase();
    if (ch === ' ' || ch === '-' || isLetter(up)) { out += up; continue; }
    const base = up.normalize('NFD').charAt(0);
    if (!/^[A-Z]$/.test(base) || up.normalize('NFD').length < 2) return null;
    out += base;
  }
  return out;
}
// Warum das Wort nicht geht, oder null.
export function wordProblem(w) {
  if (w === null) return 'Nur Buchstaben, Leerzeichen und Bindestriche';
  const n = letterCount(w);
  if (n < MIN) return `Das Wort braucht mindestens ${MIN} Buchstaben`;
  if (n > MAX || w.length > MAX_ALL) return `Höchstens ${MAX} Buchstaben`;
  if (/^-|-$|--/.test(w)) return 'Der Bindestrich gehört zwischen zwei Wörter';
  if (new Set(letters(w)).size < 2) return 'Das ist kein richtiges Wort';
  return null;
}
// Gleich trotz Leerzeichen, Bindestrich und ß/SS.
export const fold = (w) => letters(w).join('').replace(/ß/g, 'SS').replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE');
export const same = (a, b) => fold(a) === fold(b);
// Andere Schreibweisen desselben Worts: STRASSE und STRAßE, AEPFEL und ÄPFEL.
const PAIRS = [['SS', 'ß'], ['AE', 'Ä'], ['OE', 'Ö'], ['UE', 'Ü']];
export function spellings(w) {
  const all = new Set([w]);
  for (const x of all) {
    if (all.size > 200) break;
    for (const [a, b] of PAIRS) for (const [from, to] of [[a, b], [b, a]]) for (let i = x.indexOf(from); i >= 0; i = x.indexOf(from, i + 1)) all.add(x.slice(0, i) + to + x.slice(i + from.length));
  }
  return [...all];
}

// Passt w zu dem, was aufgedeckt ist? muster: Liste aus Buchstaben, '' für verdeckt, ' ' und '-'. geraten: alle geratenen Buchstaben.
export function fits(w, muster, geraten) {
  const c = [...w];
  if (c.length !== muster.length) return false;
  return muster.every((m, i) => (m ? c[i] === m : isLetter(c[i]) && !geraten.includes(c[i])));
}

// ---------- Liste ----------
// Schwierigkeit: So viele Fehler macht jemand, der stur nach Häufigkeit rät. Dazu zählen seltene Buchstaben.
const HAUFIG = 'ENISRATDHULCGMOBWFKZPVÜÄÖJßXQY';
export function misses(w) {
  const open = new Set(letters(w)); let miss = 0;
  for (const c of HAUFIG) { if (!open.size) break; if (!open.delete(c)) miss++; }
  return miss;
}
export const WORDS = Object.entries(LISTE).flatMap(([art, t]) => t.split(/\s+/).filter(Boolean).map((x) => { const w = toWord(x); return { w, art, m: misses(w) - letterCount(w) * 0.3 }; }));
{
  const by = WORDS.slice().sort((a, b) => a.m - b.m || (a.w < b.w ? -1 : 1));
  by.forEach((x, i) => { x.lvl = i < by.length / 3 ? 'leicht' : i < (2 * by.length) / 3 ? 'mittel' : 'schwer'; });
}
// Ein Wort aus der Liste, das noch nicht dran war.
export function pickWord(lvl, used, rnd) {
  const all = WORDS.filter((x) => x.lvl === lvl);
  const free = all.filter((x) => !used.includes(x.w));
  return rnd.pick(free.length ? free : all);
}
