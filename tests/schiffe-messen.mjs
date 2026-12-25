// Misst die Computer: Wie viele Schüsse braucht jede Stufe, bis alles versenkt ist, und wer gewinnt?
// Aufruf: [N=300] [FLOTTE=zehn|fuenf] [ABSTAND=ja|nein] node tests/schiffe-messen.mjs
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rules } from '../src/schiffe/rules.js';

const n = Number(process.env.N || 300); const rnd = makeDice(makeRng(7));
const cfg = { flotte: process.env.FLOTTE, abstand: process.env.ABSTAND, nochmal: process.env.NOCHMAL };
const L = ['leicht', 'mittel', 'schwer'];
function game(a, b) {
  const s = rules.create({ players: [{ bot: true }, { bot: true }], cfg, rnd });
  while (s.phase !== 'end') { const i = rules.turn(s)[0]; rules.act(s, i, rules.bot(rules.view(s, i), [a, b][i], rnd)); }
  return s;
}
for (const l of L) { let sum = 0; let t = 0; const t0 = performance.now(); for (let i = 0; i < n; i++) { const s = game(l, l); sum += s.shots[s.winner].length; t += s.shots[0].length + s.shots[1].length; } console.log(l, 'gegen sich selbst: Sieger braucht', (sum / n).toFixed(1), 'Schüsse,', ((performance.now() - t0) / t).toFixed(2), 'ms je Schuss'); }
for (const [a, b] of [['mittel', 'leicht'], ['schwer', 'mittel'], ['schwer', 'leicht']]) { let w = 0; for (let i = 0; i < n; i++) w += game(a, b).winner === 0; console.log(a, 'schlägt', b, `${Math.round((w / n) * 100)} %`); }
