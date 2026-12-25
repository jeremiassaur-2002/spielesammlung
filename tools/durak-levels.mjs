// Turnier der Durak-Stufen: ein Kandidat gegen lauter gleiche Gegner. Gezählt wird, wie oft er Durak wird.
// node tools/durak-levels.mjs [Partien] [Spieler] [Rechenrunden] [z. B. schwer-mittel] [Deck] [schieben: 0/1] [Startversatz]
import { createGame, applyMut, waiting } from '../src/durak/engine.js';
import { botAction, makeRand } from '../src/durak/bots.js';

const [, , games = '200', players = '4', rounds = '40', only = '', deck = '36', shift = '0', off = '0'] = process.argv;
const n = Number(players);
for (const [a, b] of [['mittel', 'leicht'], ['schwer', 'mittel'], ['schwer', 'leicht']].filter((p) => !only || p.join('-') === only)) {
  let lost = 0; let draw = 0; let ms = 0; let slow = 0; let calls = 0;
  for (let g = 0; g < Number(games); g++) {
    const k = g + 1000 * Number(off);
    const r = makeRand(k + 1);
    const me = g % n;
    const s = createGame({ seed: [k, 1, 2, 3, 4, 5, 6, 7], players: Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true })), cfg: { deck: Number(deck), shift: shift === '1' } });
    for (let i = 0; i < 5000 && s.phase !== 'end'; i++) {
      const w = waiting(s)[0];
      const t = performance.now();
      const x = botAction(s, w, w === me ? a : b, { rounds: Number(rounds), rand: r });
      if (w === me) { const d = performance.now() - t; ms += d; calls++; slow = Math.max(slow, d); }
      applyMut(s, x);
    }
    if (s.phase !== 'end') throw new Error('Partie endet nicht');
    if (s.result.durak === null) draw++; else if (s.result.durak === me) lost++;
  }
  const p = lost / games;
  console.log(`${n} Spieler, ${deck} Karten: ${a} gegen ${b} wird in ${(100 * p).toFixed(1)} % ± ${(196 * Math.sqrt(p * (1 - p) / games)).toFixed(1)} Durak (gleich stark: ${(100 * (1 - draw / games) / n).toFixed(1)} %), ${(ms / calls).toFixed(1)} ms je Zug, höchstens ${slow.toFixed(0)} ms`);
}
