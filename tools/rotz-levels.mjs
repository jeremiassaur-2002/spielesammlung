// Misst die Computerstufen des Erziehungsspiels gegeneinander und zeigt typische Endstände.
// Aufruf: node tools/rotz-levels.mjs [Partien]
import { fileURLToPath } from 'node:url';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rules } from '../src/rotz/rules.js';
import { sum, winners } from '../src/rotz/grund.js';

export function playGame(lvls, cfg, rnd, look = () => {}) {
  const s = rules.create({ players: lvls.map((l, i) => ({ id: 'b' + i, name: l, bot: true })), cfg, rnd });
  if (s.phase === 'taufe') rules.act(s, 0, { t: 'los' }, rnd);
  for (let k = 0; !rules.over(s); k++) {
    if (k > 5000) throw new Error('Partie endet nicht');
    const w = rules.turn(s);
    if (!w.length) rules.act(s, -1, { t: 'weiter' }, rnd);
    else rules.act(s, w[0], rules.bot(JSON.parse(JSON.stringify(rules.view(s, w[0]))), lvls[w[0]], rnd), rnd);
    look(s);
  }
  return s;
}
// Anteil der Siege von a, wenn a und b abwechselnd am Tisch sitzen; fair wäre a's Anteil an den Plätzen.
export function duel(a, b, n, games, cfg, rnd) {
  let w = 0; let seats = 0;
  for (let g = 0; g < games; g++) {
    const lvls = Array.from({ length: n }, (_, i) => ((i + g) % 2 ? a : b));
    seats += lvls.filter((x) => x === a).length / n;
    const win = winners(playGame(lvls, cfg, rnd).kids);
    w += win.filter((i) => lvls[i] === a).length / win.length;
  }
  return { win: w / games, fair: seats / games };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const N = Number(process.argv[2]) || 1000;
  const rnd = makeDice(makeRng(99));
  for (const [a, b] of [['schwer', 'mittel'], ['mittel', 'leicht'], ['schwer', 'leicht']]) console.log(a, 'gegen', b, [3, 4, 6].map((n) => { const x = duel(a, b, n, N, {}, rnd); return `zu ${n}: ${(x.win * 100).toFixed(1)} % (fair ${(x.fair * 100).toFixed(0)})`; }).join('  '));
  for (const n of [3, 4, 5, 6]) {
    const t = []; const first = []; const steps = []; let empty = 0;
    const seat = Array(n).fill(0);
    for (let g = 0; g < N; g++) { let k = 0; const s = playGame(Array(n).fill('mittel'), {}, rnd, (x) => { k++; if (x.phase === 'zug' && !x.deck.length) empty++; }); const y = s.kids.map(sum).sort((p, q) => q - p); t.push(...y); first.push(y[0]); steps.push(k); for (const i of winners(s.kids)) seat[(i - s.start + 12 + n * 9) % n]++; }
    const avg = (a) => (a.reduce((p, q) => p + q, 0) / a.length).toFixed(1);
    console.log(`${n} Spieler: Schnitt ${avg(t)}, Sieger ${avg(first)}, Letzter ${Math.min(...t)}, Schritte ${avg(steps)}, Stapel leer ${empty}`);
  }
}
