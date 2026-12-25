import { cardOf } from '../src/phasen/cards.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { createGame, play, next } from '../src/phasen/engine.js';
import { viewFor } from '../src/phasen/view.js';
import { botMove } from '../src/phasen/bots.js';

// 'r5 b5 J K' zu Karten (Farben r b g y, J Joker, K Aussetzen); doppelte bekommen die nächste Kopie
export function cards(text, used = new Set()) {
  return text.split(' ').filter(Boolean).map((x) => {
    const from = x === 'J' ? 96 : x === 'K' ? 104 : cardOf('rbgy'.indexOf(x[0]), Number(x.slice(1)));
    let c = from;
    while (used.has(c)) c += from >= 96 ? 1 : 12;
    used.add(c);
    return c;
  });
}
export const dice = (seed) => makeDice(makeRng(seed));
export const people = (n, lvl) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Spieler ' + i, bot: !!lvl, lvl: Array.isArray(lvl) ? lvl[i] : lvl }));
export const game = (n = 3, cfg = {}, seed = 1, lvl) => createGame({ players: people(n, lvl), cfg, rnd: dice(seed) });
// Stellt eine Lage her: Platz 0 ist dran. hands: Texte, laid: { platz: [aufgabe, gruppen] }
export function table(s, { hands, top = 'r1', step = 'play', deck, laid = {} }) {
  const used = new Set();
  s.hands = hands.map((h) => cards(h, used));
  s.laid = s.players.map((_, i) => (laid[i] ? { task: laid[i][0], melds: laid[i][1].map((m) => ({ ...m, cards: cards(m.cards, used) })) } : null));
  s.pile = cards(top, used);
  const rest = Array.from({ length: 108 }, (_, i) => i).filter((c) => !used.has(c));
  s.deck = deck === undefined ? rest : cards(deck, used);
  s.gone = rest.filter((c) => !s.deck.includes(c));
  Object.assign(s, { turn: 0, step, phase: 'play', skip: s.players.map(() => false), known: s.players.map(() => []) });
  return s;
}
export const allCards = (s) => [...s.hands.flat(), ...s.deck, ...s.pile, ...s.laid.flatMap((l) => (l ? l.melds.flatMap((m) => m.cards) : []))].sort((a, b) => a - b);
// Lässt Computer eine Partie zu Ende spielen. each(s, zug) wird vor jedem Zug gerufen.
export function run(s, rnd, { each = () => {}, max = 60000, lvls } = {}) {
  let k = 0;
  while (!s.final) {
    if (++k > max) throw new Error('hängt in Runde ' + s.round);
    if (s.phase === 'end') { next(s, rnd); continue; }
    const a = botMove(viewFor(s, s.turn), lvls ? lvls[s.turn] : s.players[s.turn].lvl, rnd);
    each(s, a);
    play(s, s.turn, a, rnd);
  }
  return { s, moves: k };
}
