// Vier Murmeln: Wie stark sind die Stufen gegeneinander? Aufruf: node tools/murmeln-levels.mjs [Partien] [Stellungen je Zug für Schwer] [nur diese Paarung, z. B. schwer-mittel]
import { createGame, applyAction } from '../src/murmeln/engine.js';
import { botMove, makeRand } from '../src/murmeln/bots.js';

const games = Number(process.argv[2] || 200);
const nodes = Number(process.argv[3] || 60000);
const only = process.argv[4];
const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
for (const [a, b] of [['mittel', 'leicht'], ['schwer', 'mittel'], ['schwer', 'leicht']]) {
  if (only && only !== `${a}-${b}`) continue;
  let win = 0; let draw = 0; let ms = 0; let n = 0;
  for (let k = 0; k < games; k++) {
    const rand = makeRand(k + 1);
    let s = createGame({ players, first: k % 2 });
    while (s.phase === 'play') {
      const t = performance.now();
      const col = botMove(s, s.turn, s.turn ? b : a, { nodes, rand });
      if (!s.turn) { ms += performance.now() - t; n++; }
      s = applyAction(s, { t: 'drop', seat: s.turn, col });
    }
    if (s.winner === 0) win++; else if (s.winner === null) draw++;
  }
  console.log(`${a} gegen ${b}: ${(100 * win / games).toFixed(1)} % gewonnen, ${(100 * draw / games).toFixed(1)} % unentschieden, ${(ms / n).toFixed(1)} ms je Zug`);
}
