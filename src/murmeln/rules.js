// Vier Murmeln für die gemeinsame Spielleitung (src/partie.js).
import { create, act, openTubes, looksRight } from './engine.js';
import { botThink } from './bots.js';

export const rules = {
  create: ({ players, cfg, rnd }) => create({ players, cfg, first: rnd.int(2) }),
  act,
  view: (s) => s,
  valid: looksRight,
  turn: (s) => (s.turn === null ? [] : [s.turn]),
  over: () => false, // nach jeder Runde kann es weitergehen
  // So lange, dass man die letzte Murmel fallen sieht. Schwer rechnet danach noch.
  think: (s, seat, rnd) => 750 + rnd.int(450),
  async bot(v, lvl, rnd, { stop }) {
    const col = await botThink(v, v.turn, lvl, { stop });
    return col === null ? null : { t: 'drop', col };
  },
  safe: (v) => ({ t: 'drop', col: openTubes(v)[0] }),
};
