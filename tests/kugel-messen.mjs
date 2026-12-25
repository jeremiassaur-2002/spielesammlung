// Kugelschieber: Wie stark sind die Stufen, wie lang dauern Runden, wie fair sind die Aufstellungen?
// Aufruf: node tests/kugel-messen.mjs [Partien] [Stellungen je Zug für Schwer] [Paarung, z. B. schwer-mittel] [Aufstellung] [Ziel] [Rand]
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rules } from '../src/kugel/rules.js';
import { botNow } from '../src/kugel/bots.js';

const [games = 40, nodes = 100000, only = '', start = 'los', ziel = 'sechs', rand = 'bricht'] = process.argv.slice(2);
const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
for (const [a, b] of only ? [only.split('-')] : [['mittel', 'leicht'], ['schwer', 'mittel'], ['schwer', 'leicht']]) {
  let win = 0; let draw = 0; let firstWins = 0; let moves = 0; let longest = 0; let breaks = 0; let broken = 0; let ms = 0; let n = 0; let cut = 0;
  for (let k = 0; k < Number(games); k++) {
    const rnd = makeDice(makeRng(k + 1));
    const s = rules.create({ players, cfg: { start, ziel, rand }, rnd });
    while (s.phase === 'play' && s.count < 600) {
      const t = performance.now(); const size = s.size; const seat = s.turn;
      const m = botNow(s, seat, seat ? b : a, rnd, Number(nodes));
      if (!seat) { ms += performance.now() - t; n++; }
      rules.act(s, seat, { t: 'schub', ...m }, rnd);
      if (s.size !== size) breaks++;
    }
    if (s.phase === 'play') cut++;
    if (s.size < 4) broken++;
    moves += s.count; longest = Math.max(longest, s.count);
    if (s.winner === 0) win++; else if (s.winner === null) draw++;
    if (s.winner === s.first) firstWins++;
  }
  const pc = (x) => `${((100 * x) / games).toFixed(0)} %`;
  console.log(`${a} gegen ${b}: ${pc(win)} gewonnen, ${pc(draw)} unentschieden, wer anfängt gewinnt ${pc(firstWins)}, im Schnitt ${(moves / games).toFixed(0)} Züge (höchstens ${longest}), Rand bricht in ${pc(broken)} der Runden (${breaks} Mal), abgebrochen ${cut}, ${(ms / n).toFixed(0)} ms je Zug`);
}
