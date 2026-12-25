// Lässt Computer gegeneinander würfeln und misst, wie oft welche Stufe gewinnt.
// Aufruf: node tools/maexchen-levels.mjs [Partien]
import { fileURLToPath } from 'node:url';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rulesFor } from '../src/maexchen/rules.js';
import { bot } from '../src/maexchen/bots.js';

const rules = rulesFor(null);
export function playGame(lvls, cfg, rnd, brain = bot) {
  const s = rules.create({ players: lvls.map((lvl, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl })), cfg, rnd });
  for (let k = 0; !rules.over(s); k++) {
    if (k > 5000) throw new Error('Partie endet nicht');
    if (s.phase === 'offen') { rules.act(s, -1, { t: 'weiter' }, rnd); continue; }
    const i = rules.turn(s)[0];
    rules.act(s, i, brain(rules.view(s, i), lvls[i], rnd), rnd);
  }
  return s;
}
// Anteil der Siege von a, wenn abwechselnd a und b am Tisch sitzen (n gerade: gleich viele).
export function duel(a, b, n, games, cfg, rnd, brain) {
  let w = 0;
  for (let g = 0; g < games; g++) {
    const lvls = Array.from({ length: n }, (_, i) => ((i + g) % 2 ? a : b));
    if (lvls[playGame(lvls, cfg, rnd, brain).p.findIndex((p) => p.lives > 0)] === a) w++;
  }
  return w / games;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const N = Number(process.argv[2]) || 4000;
  const rnd = makeDice(makeRng(99));
  for (const cfg of [{}, { lie: 1 }, { blind: true }, { lives: 6 }]) for (const [a, b] of [['schwer', 'mittel'], ['mittel', 'leicht'], ['schwer', 'leicht']]) {
    console.log(JSON.stringify(cfg), a, 'gegen', b, [2, 3, 4, 6, 8].map((n) => `zu ${n}: ${(duel(a, b, n, N, cfg, rnd) * 100).toFixed(1)} %`).join('  '));
  }
}
