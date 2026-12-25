// Misst die Computerstufen: zwei Stufen sitzen abwechselnd auf allen Plätzen.
// Aufruf: [SEED=7] node tools/doppelkopf-levels.mjs schwer mittel <Partien zu 4 Spielen> ['{"armut":true}']
import { rules } from '../src/doppelkopf/rules.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const [A = 'schwer', B = 'mittel', N = '20', CFG = '{}'] = process.argv.slice(2);
const rnd = makeDice(makeRng(Number(process.env.SEED || 7)));
const stat = { [A]: 0, [B]: 0 }; const kinds = {}; const calls = {}; const won = {}; let ms = 0; let moves = 0; let slow = 0;
for (let g = 0; g < Number(N); g++) {
  const how = (g >> 1) % 3; // Sitzordnung wechselt: abwechselnd, nebeneinander, außen und innen
  const lv = [0, 1, 2, 3].map((i) => ((how === 0 ? i % 2 : how === 1 ? i >> 1 : i % 3 ? 1 : 0) ^ (g & 1) ? B : A));
  const s = rules.create({ players: lv.map((lvl, i) => ({ id: 'p' + i, name: 'P' + i, bot: true, lvl })), cfg: { rounds: 4, ...JSON.parse(CFG) }, rnd });
  for (;;) {
    if (s.phase === 'ende' || s.phase === 'aus') {
      const k = s.result.silent ? 'still' : s.kind; kinds[k] = (kinds[k] || 0) + 1; won[s.result.win] = (won[s.result.win] || 0) + 1;
      for (const c of s.calls) { calls[c.l] = calls[c.l] || [0, 0]; calls[c.l][s.result.win === c.p ? 0 : 1]++; }
    }
    if (rules.over(s)) break;
    const a = rules.auto(s);
    if (a) { rules.act(s, -1, a.a, rnd); continue; }
    const seat = rules.turn(s)[0]; const t0 = performance.now();
    const m = rules.bot(JSON.parse(JSON.stringify(rules.view(s, seat))), lv[seat], rnd);
    const d = performance.now() - t0; if (lv[seat] === A) { ms += d; moves++; slow = Math.max(slow, d); }
    rules.act(s, seat, m, rnd);
  }
  s.points.forEach((x, i) => { stat[lv[i]] += x; });
}
console.log(stat, 'je Spiel und Platz:', (stat[A] / (Number(N) * 8)).toFixed(2), 'ms je Zug', (ms / moves).toFixed(1), 'max', slow.toFixed(0), kinds, 'Ansagen [gewonnen, verloren]', calls, won);
