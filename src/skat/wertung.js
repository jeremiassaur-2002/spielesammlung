// Reizwerte, Spielwert und Abrechnung nach der Internationalen Skatordnung.
import { isFarbe } from './spiel.js';

export const GRUND = { r: 9, h: 10, p: 11, k: 12, grand: 24 };
export const nullWert = (hand, ouvert) => (ouvert ? (hand ? 59 : 46) : hand ? 35 : 23);

const SPITZEN = ['kB', 'pB', 'hB', 'rB'];
// Spitzen: Zahl der obersten Trümpfe ohne Lücke, die man hat (mit) oder die einem fehlen (ohne).
export function spitzen(cards, art) {
  const top = isFarbe(art) ? [...SPITZEN, ...['A', '10', 'K', 'D', '9', '8', '7'].map((r) => art + r)] : SPITZEN;
  const has = new Set(cards); const mit = has.has('kB');
  let n = 0;
  while (n < top.length && has.has(top[n]) === mit) n++;
  return { n, mit };
}

// Alle Zahlen, die beim Reizen vorkommen können.
export const REIZ = (() => {
  const out = new Set([23, 35, 46, 59]);
  for (const [art, g] of Object.entries(GRUND)) for (let k = 2; k <= (art === 'grand' ? 11 : 18); k++) out.add(k * g);
  return [...out].sort((a, b) => a - b);
})();
export const naechster = (w) => REIZ.find((x) => x > w) ?? null;

// Gewinnstufen eines Farb- oder Grandspiels als Liste [Text, Zahl]. sp: Angesagtes, schneider/schwarz: erreicht.
export function stufen(cards, sp, { schneider = false, schwarz = false } = {}) {
  const t = spitzen(cards, sp.art);
  const out = [[t.mit ? 'mit' : 'ohne', t.n], ['spiel', 1]];
  if (sp.hand) out.push(['hand', 1]);
  if (schneider || schwarz || sp.schneider || sp.schwarz) out.push(['schneider', 1]);
  if (sp.schneider || sp.schwarz) out.push(['schneiderAn', 1]);
  if (schwarz || sp.schwarz) out.push(['schwarz', 1]);
  if (sp.schwarz) out.push(['schwarzAn', 1]);
  if (sp.ouvert) out.push(['ouvert', 1]);
  return out;
}
const mal = (st) => st.reduce((a, [, n]) => a + n, 0);
// Was ein Spiel mindestens zählt, wenn es gewonnen wird: Bis hierhin darf man reizen.
export function mindestens(cards, sp) {
  return sp.art === 'null' ? nullWert(sp.hand, sp.ouvert) : mal(stufen(cards, sp)) * GRUND[sp.art];
}

// Rechnet ein Spiel ab. cards: die zwölf Karten des Alleinspielers samt Skat, augen/stiche: was er gemacht hat (Augen mit
// Skat), reiz: sein letztes Gebot. mal: Faktor aus Kontra, Re und Bock.
export function abrechnen({ cards, sp, augen, stiche, reiz, mal: x = 1 }) {
  if (sp.art === 'null') {
    const wert = nullWert(sp.hand, sp.ouvert); const won = stiche === 0;
    return { won, wert, stufen: [], grund: wert, faktor: 1, augen, ueber: false, warum: won ? '' : 'stich', punkte: (won ? wert : -2 * wert) * x };
  }
  const grund = GRUND[sp.art];
  const st = stufen(cards, sp, { schneider: augen >= 90 || augen <= 30, schwarz: stiche === 10 || stiche === 0 });
  let faktor = mal(st); const ueber = faktor * grund < reiz;
  const warum = sp.schwarz && stiche < 10 ? 'schwarz' : augen < 61 ? 'augen' : sp.schneider && augen < 90 ? 'schneider' : ueber ? 'ueber' : '';
  if (ueber) faktor = Math.ceil(reiz / grund);
  const wert = faktor * grund; const won = !warum;
  return { won, wert, stufen: st, grund, faktor, augen, ueber, warum, punkte: (won ? wert : -2 * wert) * x };
}

// Punkte für alle am Tisch. n: alle Plätze, auch wer aussetzt.
export function verteilen(n, solo, r, zaehl) {
  const out = Array(n).fill(0); out[solo] = r.punkte;
  if (zaehl === 'turnier') {
    out[solo] += r.won ? 50 : -50;
    if (!r.won) for (let i = 0; i < n; i++) if (i !== solo) out[i] = n === 3 ? 40 : 30;
  }
  return out;
}

// Ramsch: Wer die meisten Augen hat, verliert sie. Jeder Spieler ohne Stich verdoppelt, alle Stiche bringen 120.
export function ramsch(n, seats, pts, won, mal = 1) {
  const out = Array(n).fill(0); const all = seats.find((i) => won[i] === 10);
  if (all !== undefined) { out[all] = 120 * mal; return { punkte: out, durch: all, verlierer: [], jungfern: [] }; }
  const max = Math.max(...seats.map((i) => pts[i])); const verlierer = seats.filter((i) => pts[i] === max);
  const jungfern = seats.filter((i) => won[i] === 0);
  for (const i of verlierer) out[i] = -max * mal * (jungfern.length ? 2 : 1);
  return { punkte: out, durch: null, verlierer, jungfern };
}
