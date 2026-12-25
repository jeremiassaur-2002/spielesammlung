// Hilfen für die Tests des Jahrmarktspiels.
import { createGame, act as play } from '../src/buden/engine.js';
import { normalize } from '../src/buden/config.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

export const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
export const dice = (seed = 1) => makeDice(makeRng(seed));
// Würfel mit Ansage: rig([3, 4], [6, 6]) liefert diese Würfe nacheinander, sonst normaler Zufall.
export function rig(...rolls) { const r = dice(9); return { ...r, dice: (n) => rolls.shift() || r.dice(n), die: () => { const x = rolls.shift(); return x ? x[0] : r.die(); } }; }
export function game(n = 3, cfg = {}, seed = 1) { const s = createGame({ players: people(n), cfg: normalize(cfg), rnd: dice(seed) }); s.turn = 0; s.first = 0; return s; }
export const act = (s, t, o = {}, seat = s.turn, rnd = dice(7), now = 0) => { play(s, seat, { t, ...o }, rnd, now); return s; };
// Der, der dran ist, würfelt so, dass er auf Feld f landet (Entfernung 3 bis 11, kein Pasch).
export function goTo(s, f, rnd) { const d = 5; s.pos[s.turn] = (f - d + 32) % 32; return act(s, 'roll', {}, s.turn, rnd || rig([2, 3])); }
export const last = (s, e) => [...s.ev].reverse().find((x) => x.e === e);
export const deals = (s, seat, ...f) => { for (const x of f) s.own[x] = seat; return s; };
