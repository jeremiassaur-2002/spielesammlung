// Hilfen für die Skat-Tests: feste Karten austeilen, Partien ohne Netz durchspielen.
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rules } from '../src/skat/rules.js';
import { DECK } from '../src/skat/spiel.js';

export { rules };
export const dice = (seed = 1) => makeDice(makeRng(seed));
export const players = (n, bots = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: bots }));
export const table = (n = 3, cfg = {}, { seed = 1, bots = false, rnd = dice(seed) } = {}) => rules.create({ players: players(n, bots), cfg, rnd });
export const cards = (t) => (t ? t.split(' ') : []);

// Feste Verteilung: Vorhand, Mittelhand, Hinterhand (je bis zu zehn Karten), Skat. Der Rest wird aufgefüllt.
export function stack(v = '', m = '', h = '', skat = '') {
  const want = [v, m, h, skat].map(cards); const rest = DECK.filter((c) => !want.flat().includes(c));
  const deck = [10, 10, 10, 2].flatMap((k, i) => [...want[i], ...rest.splice(0, k - want[i].length)]);
  if (new Set(deck).size !== 32) throw new Error('Karten doppelt');
  return { ...dice(3), shuffle: () => deck.slice() };
}
export const deal = (n, cfg, ...hands) => table(n, cfg, { rnd: stack(...hands) });
export const act = (s, a, seat = s.turn, rnd = dice()) => { rules.act(s, seat, a, rnd); return s; };
// Züge in Kurzform für den, der dran ist: 'passe', 'ja', '18', 'nimm'
export function moves(s, text) {
  for (const m of text.split(' ')) act(s, /^\d+$/.test(m) ? { t: 'sag', w: Number(m) } : { t: m });
  return s;
}
export const weiter = (s, rnd) => act(s, { t: 'weiter' }, -1, rnd);
// Karten der Reihe nach legen; volle Stiche werden abgeräumt.
export function legen(s, text) {
  for (const c of cards(text)) { act(s, { t: 'karte', c }); if (s.phase === 'stich') weiter(s); }
  return s;
}
// Den Rest irgendwie zu Ende spielen: wahl(s) liefert eine Karte.
export function rest(s, wahl = (x) => rules.view(x, x.turn).legal[0]) {
  while (s.phase === 'stiche' || s.phase === 'stich') { if (s.phase === 'stich') weiter(s); else act(s, { t: 'karte', c: wahl(s) }); }
  return s;
}
// Ganze Partie nur mit Computern.
export async function playGame(lvls, cfg, seed, { check = () => {}, max = 60000, n = lvls.length } = {}) {
  const rnd = dice(seed); const s = table(n, cfg, { seed: seed * 31 + 7, bots: true });
  for (let k = 0; k < max; k++) {
    check(s);
    if (rules.over(s)) return s;
    const a = rules.auto(s);
    if (a) { rules.act(s, -1, a.a, rnd); continue; }
    const i = rules.turn(s)[0];
    rules.act(s, i, await rules.bot(JSON.parse(JSON.stringify(rules.view(s, i))), lvls[i], rnd), rnd);
  }
  throw new Error('Partie endet nicht');
}
