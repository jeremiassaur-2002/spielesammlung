// Misst, wie stark die drei Stufen der Computergegner sind: node tools/phasen-levels.mjs [Partien] [Einstellungen als JSON]
import { createGame, play, next } from '../src/phasen/engine.js';
import { viewFor } from '../src/phasen/view.js';
import { botMove } from '../src/phasen/bots.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const games = Number(process.argv[2]) || 200;
const cfg = JSON.parse(process.argv[3] || '{}');
const duel = (lvls) => {
  const win = lvls.map(() => 0); let rounds = 0; const laid = lvls.map(() => 0);
  for (let g = 0; g < games; g++) {
    const rnd = makeDice(makeRng(g + 1)); const turn = g % lvls.length;
    const seats = lvls.map((_, i) => lvls[(i + turn) % lvls.length]);
    const s = createGame({ players: seats.map((lvl, i) => ({ id: 'c' + i, name: 'c' + i, bot: true, lvl })), cfg, rnd });
    while (!s.final) { if (s.phase === 'end') next(s, rnd); else play(s, s.turn, botMove(viewFor(s, s.turn), seats[s.turn], rnd), rnd); }
    rounds += s.round;
    for (const h of s.history) h.up.forEach((u, i) => { if (u) laid[(i + turn) % lvls.length]++; });
    for (const w of s.winners) win[(w + turn) % lvls.length] += 1 / s.winners.length;
  }
  console.log(lvls.map((l, i) => `${l} ${((win[i] / games) * 100).toFixed(0)} % (legt in ${((laid[i] / rounds) * 100).toFixed(0)} % der Runden aus)`).join(', '), `| ${(rounds / games).toFixed(1)} Runden je Partie`);
};
duel(['mittel', 'leicht']); duel(['schwer', 'mittel']); duel(['schwer', 'mittel', 'leicht']); duel(['schwer', 'mittel', 'mittel', 'mittel']);
