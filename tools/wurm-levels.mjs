// Lässt Computer gegeneinander spielen und misst, wie oft welche Stufe gewinnt.
// Aufruf: node tools/wurm-levels.mjs [Partien]
import { fileURLToPath } from 'node:url';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rulesFor } from '../src/wurm/rules.js';
import { bot } from '../src/wurm/bots.js';

const rules = rulesFor(null, bot);
export function playGame(lvls, cfg, rnd, watch = () => {}) {
  const s = rules.create({ players: lvls.map((lvl, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl })), cfg, rnd });
  for (let k = 0; !rules.over(s); k++) {
    if (k > 20000) throw new Error('Partie endet nicht');
    if (s.phase === 'patzer') { rules.act(s, -1, { t: 'weiter' }, rnd); continue; }
    const v = rules.view(s, s.turn);
    rules.act(s, s.turn, rules.bot(v, lvls[s.turn], rnd), rnd);
    watch(s, k);
  }
  return s;
}
// Anteil der Siege von a, wenn abwechselnd a und b am Tisch sitzen. Geteilte Siege zählen anteilig.
export function duel(a, b, n, games, cfg, rnd) {
  let w = 0;
  for (let g = 0; g < games; g++) {
    const lvls = Array.from({ length: n }, (_, i) => ((i + g) % 2 ? a : b));
    const { winners } = playGame(lvls, cfg, rnd);
    w += winners.filter((i) => lvls[i] === a).length / winners.length;
  }
  return w / games;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const N = Number(process.argv[2]) || 400;
  const rnd = makeDice(makeRng(99));
  for (const cfg of [{}, { shut: 'immer' }]) {
    for (const [a, b] of [['schwer', 'mittel'], ['mittel', 'leicht'], ['schwer', 'leicht']]) console.log(JSON.stringify(cfg), a, 'gegen', b, [2, 4, 6].map((n) => `zu ${n}: ${(duel(a, b, n, N, cfg, rnd) * 100).toFixed(1)} %`).join('  '));
    for (const n of [2, 4, 7]) { let t = 0; let bad = 0; for (let g = 0; g < 100; g++) { let last = -1; const s = playGame(Array(n).fill('mittel'), cfg, rnd, (x) => { if (x.phase === 'start' && x.turn !== last) { t++; last = x.turn; } }); bad += s.p.reduce((k, p) => k + p.busts, 0); } console.log(' ', n, 'Mittlere: Züge je Partie', (t / 100).toFixed(1), 'Patzer', (bad / 100).toFixed(1)); }
  }
}
