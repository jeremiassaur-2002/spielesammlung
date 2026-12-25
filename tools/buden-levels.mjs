// Misst die Computerstufen des Jahrmarktspiels gegeneinander.
// Aufruf: node tools/buden-levels.mjs [Partien] [Stufen mit Komma, reihum auf die Plätze verteilt] ['{"end":"letzter"}']
import { createGame, act, waiting, worth, hasSet } from '../src/buden/engine.js';
import { GROUPS, members } from '../src/buden/plan.js';
import { viewFor } from '../src/buden/view.js';
import { botAction } from '../src/buden/bots.js';
import { normalize } from '../src/buden/config.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

export function playOut({ seed, levels, cfg = {}, max = 30000, stepMs = 6500, onStep = null }) {
  const rnd = makeDice(makeRng(seed * 7919 + 13)); let now = 0;
  const s = createGame({ players: levels.map((l, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: l })), cfg: normalize(cfg), rnd, now });
  let steps = 0;
  while (s.phase !== 'over' && steps++ < max) {
    const i = waiting(s)[0]; now += stepMs;
    const a = botAction(JSON.parse(JSON.stringify(viewFor(s, i, now))), levels[i], rnd);
    if (onStep) onStep(s, i, a);
    act(s, i, a, rnd, now);
  }
  return { s, steps };
}

if (process.argv[1] && process.argv[1].endsWith('buden-levels.mjs')) {
  const games = Number(process.argv[2]) || 200;
  const names = (process.argv[3] || 'leicht,mittel,schwer').split(',');
  const wins = {}; const sum = {}; const seats = {}; let steps = 0; let stuck = 0; const t0 = Date.now(); const long = []; const c = {}; let zelt = 0; let sets = 0; let lv = 0; let free = 0; let outs = 0; const lead = []; const firstOut = [];
  for (let g = 0; g < games; g++) {
    const levels = names.map((_, i) => names[(i + g) % names.length]);
    const { s, steps: k } = playOut({ seed: g + 1, levels, cfg: JSON.parse(process.argv[4] || '{}'), onStep: (st, i, a) => { c[a.t] = (c[a.t] || 0) + 1; if (a.t === 'answer' && a.yes) c.deal = (c.deal || 0) + 1; if (a.t === 'broke') { firstOut.push(st.round); } } });
    levels.forEach((l, i) => { seats[l] = (seats[l] || 0) + 1; sum[l] = (sum[l] || 0) + worth(s, i); });
    if (s.winner === null) stuck++; else wins[levels[s.winner]] = (wins[levels[s.winner]] || 0) + 1;
    steps += k; long.push(s.round); sets += Object.keys(GROUPS).filter((x) => hasSet(s, s.own[members[x][0]], x)).length; zelt += s.lvl.filter((x) => x === 4).length; lv += s.lvl.reduce((a, b) => a + b, 0); free += s.own.filter((o) => o < 0).length - 8; outs += s.out.filter(Boolean).length;
    const w = levels.map((_, i) => worth(s, i)).sort((a, b) => b - a); lead.push(w[0] / Math.max(1, w[1]));
  }
  long.sort((a, b) => a - b); lead.sort((a, b) => a - b); firstOut.sort((a, b) => a - b);
  console.log(`${games} Partien, Runden Mitte ${long[games >> 1]} (10 % ${long[Math.floor(games * 0.1)]}, 90 % ${long[Math.floor(games * 0.9)]}), ${(steps / games).toFixed(0)} Schritte, ${stuck} ohne Ende, ${((Date.now() - t0) / games).toFixed(0)} ms je Partie`);
  console.log('am Ende je Partie:', { Sorten: (sets / games).toFixed(1), Zelte: (zelt / games).toFixed(1), Stufen: (lv / games).toFixed(1), freieBuden: (free / games).toFixed(1), ausgeschieden: (outs / games).toFixed(2), Vorsprung: lead[games >> 1].toFixed(2), ersterRausRunde: firstOut[firstOut.length >> 1] });
  console.log('je Partie:', Object.fromEntries(Object.entries(c).map(([k, x]) => [k, Number((x / games).toFixed(1))])));
  for (const l of Object.keys(seats)) console.log(l.padEnd(8), `Siege je Platz ${((wins[l] || 0) / seats[l] * 100).toFixed(1)} %`, `Vermögen ${(sum[l] / seats[l]).toFixed(0)}`);
}
