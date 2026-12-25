// Misst die Computerstufen von Planetensiedler gegeneinander.
// Aufruf: node tools/planet-levels.mjs [Partien] [Stufen mit Komma, reihum auf die Plätze verteilt]
import { createGame, applyAction, waiting } from '../src/planet/engine.js';
import { viewFor } from '../src/planet/view.js';
import { botAction, botAnswer, makeRand } from '../src/planet/bots.js';
import { allPoints } from '../src/planet/rules.js';

export function playOut({ seed, levels, cfg = {}, max = 20000, onStep = null }) {
  const rand = makeRand(seed * 7919 + 13);
  let s = createGame({ seed: [seed, 1, 2, 3], players: levels.map((l, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: l })), cfg });
  let steps = 0;
  while (s.phase !== 'over' && steps++ < max) {
    if (s.offer) for (let i = 0; i < s.n; i++) if (i !== s.turn && s.offer.answers[i] === undefined) s = applyAction(s, { ...botAnswer(viewFor(s, i), levels[i], rand), seat: i });
    const i = waiting(s)[0];
    const a = { ...botAction(viewFor(s, i), levels[i], rand), seat: i };
    if (onStep) onStep(s, a);
    s = applyAction(s, a);
  }
  return { s, steps };
}

if (process.argv[1] && process.argv[1].endsWith('planet-levels.mjs')) {
  const games = Number(process.argv[2]) || 200;
  const names = (process.argv[3] || 'leicht,mittel,schwer').split(',');
  const wins = {}; const pts = {}; const seats = {}; let rounds = 0; let steps = 0; let stuck = 0; const t0 = Date.now(); const long = [];
  for (let g = 0; g < games; g++) {
    const levels = names.map((_, i) => names[(i + g) % names.length]);
    const { s, steps: k } = playOut({ seed: g + 1, levels, cfg: JSON.parse(process.argv[4] || '{}') });
    levels.forEach((l, i) => { seats[l] = (seats[l] || 0) + 1; pts[l] = (pts[l] || 0) + allPoints(s, i); });
    if (s.winner === null) stuck++; else wins[levels[s.winner]] = (wins[levels[s.winner]] || 0) + 1;
    rounds += s.round; steps += k; long.push(s.round);
  }
  long.sort((a, b) => a - b);
  console.log(`${games} Partien, im Schnitt ${(rounds / games).toFixed(1)} Runden (Mitte ${long[games >> 1]}, 90 % bis ${long[Math.floor(games * 0.9)]}), ${(steps / games).toFixed(0)} Schritte, ${stuck} ohne Ende, ${((Date.now() - t0) / games).toFixed(0)} ms je Partie`);
  for (const l of Object.keys(seats)) console.log(l.padEnd(8), `Siege je Platz ${((wins[l] || 0) / seats[l] * 100).toFixed(1)} %`, `Punkte ${(pts[l] / seats[l]).toFixed(2)}`);
}
