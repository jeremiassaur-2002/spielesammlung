// Hilfen für die Poker-Tests: feste Karten austeilen, Partien ohne Netz durchspielen.
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { makeDeck } from '../src/deck.js';
import { makeRules } from '../src/poker/rules.js';

export const clock = { t: 0 };
export const rules = makeRules({ now: () => clock.t });
export const dice = (seed = 1) => makeDice(makeRng(seed));
export const table = (n, cfg = {}, { seed = 1, bots = false } = {}) => rules.create({ players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: bots === true || (Array.isArray(bots) && bots[i]) })), cfg, rnd: dice(seed) });

// Neue Hand mit festen Stapeln und Karten. dealer: Geber, cards: ['hA rA', …] je Platz, board: 'h2 …' (fünf Karten).
export function setup(chips, { dealer = 0, cards = [], board = '', cfg = {}, blinds = 0 } = {}) {
  const n = chips.length; const s = table(n, { step: 0, ...cfg });
  s.chips = chips.slice(); s.hand = blinds; s.phase = 'ende'; s.ask = []; s.ready = Array(n).fill(false); s.bust = chips.map((x) => (x ? null : [0, 0])); s.buys.fill(0);
  s.stat = s.stat.map(() => [0, 0, 0, 0, 0, 0]);
  const on = (i) => chips[i] > 0; const live = chips.filter(Boolean).length;
  const step = (i) => { do { i = (i + 1) % n; } while (!on(i)); return i; };
  // Der vorige große Pflichteinsatz, sodass jetzt dealer gibt.
  s.bb = live === 2 ? dealer : step(dealer);
  const want = cards.map((c) => (c ? c.split(' ') : null)); const five = board ? board.split(' ') : [];
  const used = new Set([...want.flat().filter(Boolean), ...five]);
  const rest = makeDeck(s.cfg.deck).filter((c) => !used.has(c));
  const deck = [];
  for (let i = 0; i < n; i++) if (on(i)) deck.push(...(want[i] || rest.splice(0, 2)));
  deck.push(...five);
  const rnd = { ...dice(3), shuffle: (a) => (a.length === s.cfg.deck ? [...rest, ...deck.slice().reverse()] : a) };
  rules.act(s, -1, { t: 'weiter' }, rnd);
  return s;
}
export const total = (s) => s.chips.reduce((a, b) => a + b, 0) + (s.phase === 'ende' || s.phase === 'aus' ? 0 : s.put.reduce((a, b) => a + b, 0));
// Züge der Reihe nach: do_(s, 'mit', 'hoch 100', 'pass') für den, der dran ist.
export function moves(s, ...list) {
  for (const m of list) { const [t, to] = m.split(' '); rules.act(s, s.turn, to ? { t, to: Number(to) } : { t }, dice()); }
  return s;
}
// Läuft von selbst weiter, bis wieder jemand dran ist oder die Hand vorbei ist.
export function run(s) { while (s.phase === 'karten') rules.act(s, -1, { t: 'karten' }, dice()); return s; }

// Ganze Partie nur mit Computern. lvls: Stufe je Platz. check(s) nach jedem Schritt.
export function playGame(lvls, cfg, seed, { check = () => {}, max = 60000 } = {}) {
  const rnd = dice(seed); const s = table(lvls.length, cfg, { seed: seed * 31 + 7, bots: true });
  for (let k = 0; k < max; k++) {
    check(s);
    if (rules.over(s)) return s;
    const a = rules.auto(s);
    if (a) { rules.act(s, -1, a.a, rnd); continue; }
    const i = rules.turn(s)[0];
    rules.act(s, i, rules.bot(JSON.parse(JSON.stringify(rules.view(s, i))), lvls[i], rnd), rnd);
  }
  throw new Error('Partie endet nicht');
}
