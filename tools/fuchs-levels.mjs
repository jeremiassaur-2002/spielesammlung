// Misst die Computerstufen des Fuchs-Würfelspiels gegeneinander.
// Aufruf: node tools/fuchs-levels.mjs [Partien]
import { fileURLToPath } from 'node:url';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { normalize } from '../src/fuchs/config.js';
import { rulesFor } from '../src/fuchs/rules.js';
import { bot, react } from '../src/fuchs/bots.js';

const rules = rulesFor(null);
export function playGame(lvls, cfg, rnd) {
  const s = rules.create({ players: lvls.map((l, i) => ({ id: 'b' + i, name: l, bot: true })), cfg: normalize(cfg), rnd });
  for (let k = 0; !rules.over(s); k++) {
    if (k > 5000) throw new Error('Partie endet nicht');
    if (s.phase === 'offen') { rules.act(s, -1, { t: 'weiter' }, rnd); continue; }
    const early = s.phase === 'bieten' && s.cfg.doubt === 'jeder' ? lvls.map((l, i) => (i === s.turn ? null : react(rules.view(s, i), l, rnd))).map((r, i) => r && { ...r, i }).filter(Boolean).sort((a, b) => a.ms - b.ms)[0] : null;
    if (early) { rules.act(s, early.i, early.a, rnd); continue; }
    const i = rules.turn(s)[0];
    rules.act(s, i, bot(rules.view(s, i), lvls[i], rnd), rnd);
  }
  return s;
}
// Anteil der Siege von a, wenn abwechselnd a und b am Tisch sitzen (n gerade: gleich viele).
export function duel(a, b, n, games, cfg, rnd) {
  let w = 0;
  for (let g = 0; g < games; g++) {
    const lvls = Array.from({ length: n }, (_, i) => ((i + g) % 2 ? a : b));
    if (lvls[playGame(lvls, cfg, rnd).p.findIndex((p) => p.n > 0)] === a) w++;
  }
  return w / games;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const N = Number(process.argv[2]) || 2000;
  const rnd = makeDice(makeRng(99));
  for (const cfg of [{}, { loss: 'daneben' }, { show: true }, { doubt: 'jeder' }]) for (const [a, b] of [['schwer', 'mittel'], ['mittel', 'leicht'], ['schwer', 'leicht']]) {
    console.log(JSON.stringify(cfg), a, 'gegen', b, [2, 4, 6].map((n) => `zu ${n}: ${(duel(a, b, n, N, cfg, rnd) * 100).toFixed(1)} %`).join('  '));
  }
}
