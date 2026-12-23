// Turnier der Uno-Stufen: ein Kandidat gegen lauter gleiche Gegner.
// node tools/uno-levels.mjs [Version] [Partien] [Spieler] [Rechenrunden] [z. B. schwer-mittel] [Startversatz]
import { createGame, applyMut, waiting } from '../src/uno/engine.js';
import { botAction, botReaction, makeRand } from '../src/uno/bots.js';
import { VARIANTS } from '../src/uno/config.js';

const [, , v = 'alle', games = '200', players = '4', rounds = '30', only = '', off = '0'] = process.argv;
const PAIRS = [['mittel', 'leicht'], ['schwer', 'mittel'], ['allwissend', 'schwer'], ['allwissend', 'mittel']].filter((p) => !only || p.join('-') === only);
for (const variant of v === 'alle' ? VARIANTS : [v]) {
  for (const [a, b] of PAIRS) {
    const n = Number(players); let wins = 0; let ended = 0;
    for (let g = 0; g < Number(games); g++) {
      const r = makeRand(g + 1 + 1000 * Number(off));
      const me = g % n;
      const team = variant === 'teams' ? [me, (me + n / 2) % n] : [me];
      const lvl = (i) => (team.includes(i) ? a : b);
      const s = createGame({ seed: (g + 1000 * Number(off)) * 97 + 13, players: Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: lvl(i) })), cfg: { variant } });
      for (let i = 0; i < 3000 && s.phase !== 'end'; i++) {
        if (s.phase === 'claim') { const x = s.players.map((_, k) => k).filter((k) => k !== s.claim.seat).map((k) => botReaction(s, k, lvl(k), r)).find(Boolean); if (x) { applyMut(s, x); continue; } }
        const w = waiting(s)[0];
        applyMut(s, botAction(s, w, lvl(w), { rounds: Number(rounds), rand: r }));
      }
      if (s.phase === 'end') { ended++; if (s.winners.includes(me)) wins++; }
    }
    const p = wins / ended;
    const fair = variant === 'teams' ? 2 / n : 1 / n;
    console.log(`${variant.padEnd(8)} ${a} gegen ${b}: ${(100 * p).toFixed(1)} % ± ${(196 * Math.sqrt(p * (1 - p) / ended)).toFixed(1)} (gleich stark wären ${(100 * fair).toFixed(0)} %), ${ended}/${games} beendet`);
  }
}
