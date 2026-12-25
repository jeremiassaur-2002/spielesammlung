// Mühle: Wie stark sind die Stufen? Kein Test, zum Nachmessen von Hand.
// Aufruf: node tests/muehle-messen.mjs [Partien je Paarung, 30] [Stellungen je Zug für Schwer, 40000] [nur diese Paarung, zum Beispiel schwer-mittel]
import { legal } from '../src/muehle/brett.js';
import { rules } from '../src/muehle/rules.js';
import { botNow, rank } from '../src/muehle/bots.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const n = Number(process.argv[2] || 30); const nodes = Number(process.argv[3] || 40000);
const rnd = makeDice(makeRng(11));
const pick = (s, lvl) => (lvl === 'zufall' ? rnd.pick(legal(s)) : botNow(s, lvl, rnd, nodes));
let ms = 0; let moves = 0; const depths = [];
for (const [a, b] of [['leicht', 'zufall'], ['mittel', 'leicht'], ['schwer', 'mittel'], ['schwer', 'leicht'], ['leicht', 'leicht'], ['mittel', 'mittel'], ['schwer', 'schwer']].filter((p) => !process.argv[4] || p.join('-') === process.argv[4])) {
  const r = [0, 0, 0]; const why = {}; let len = 0; let starter = 0;
  for (let g = 0; g < n; g++) {
    const s = { ...rules.create({ players: [{}, {}], cfg: {}, rnd }), first: g % 2, turn: g % 2 };
    while (s.phase === 'play') {
      const lvl = s.turn ? b : a; const t = performance.now();
      const x = pick(rules.view(s, s.turn), lvl);
      if (lvl === 'schwer') { ms += performance.now() - t; moves++; if (moves % 50 === 0) depths.push(rank(s, { nodes }).depth); }
      rules.act(s, s.turn, x, rnd);
    }
    r[s.winner === null ? 2 : s.winner]++; why[s.why] = (why[s.why] || 0) + 1; len += s.count; if (s.winner === s.first) starter++;
  }
  console.log(`${a} gegen ${b}: ${r[0]} zu ${r[1]}, ${r[2]} unentschieden, im Schnitt ${Math.round(len / n)} Züge, wer anfängt gewinnt ${starter}`, JSON.stringify(why));
}
if (!moves) process.exit();
depths.sort((x, y) => x - y);
console.log(`Schwer: ${(ms / moves).toFixed(0)} ms je Zug, Tiefe im Mittel ${depths[depths.length >> 1]} (${depths[0]} bis ${depths[depths.length - 1]})`);
