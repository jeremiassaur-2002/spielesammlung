// Doppel-Duell: ein Kandidat (Ultra oder Allwissend, mit Optionen) gegen lauter Experten, auf denselben Verteilungen wie eine
// Partie mit nur Experten. Gemessen wird der Vorsprung des Kandidaten-Platzes gegenüber demselben Platz in der
// Experten-Partie (gepaart, daher wenig Streuung).
// Aufruf: node tools/duel.mjs [deals=20] [start=0] [--n=4] [--extreme] [--house] [--o='{"sigma":0}'] [--allwissend] [--json]
//         node tools/duel.mjs --merge a.json b.json
// Wizard: Punkte (mehr ist besser). Extreme: Strafpunkte (weniger ist besser, Vorsprung = gesparte Strafpunkte).
import { readFileSync } from 'node:fs';
import { createGame, applyAction, legal, botAction } from '../src/game.js';

const flag = (name, dflt) => {
  const a = process.argv.find((x) => x.startsWith('--' + name + '='));
  return a ? a.slice(name.length + 3) : dflt;
};
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const deals = Number(args[0] || 20);
const start = Number(args[1] || 0);
const n = Number(flag('n', 4));
const extreme = process.argv.includes('--extreme');
const house = process.argv.includes('--house');
const all = process.argv.includes('--allwissend');
const json = process.argv.includes('--json');
const opts = JSON.parse(flag('o', '{}'));

if (process.argv.includes('--merge')) {
  console.log(summary(args.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')))));
  process.exit(0);
}

const options = extreme ? { game: 'extreme' } : house ? { house: ['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'] } : {};
const players = Array.from({ length: n }, (_, i) => ({ id: 'c' + i, name: 'E' + i, bot: true, lvl: 'experte' }));
const mod = all ? { ...(await import('../src/ai/allwissend.js')), ...(await import('../src/ai/xallwissend.js')) } : extreme ? await import('../src/ai/xultra.js') : await import('../src/ai/ultra.js');
const cand = all
  ? (s, seat) => (extreme ? mod.xAllwissendAction(s, seat, { ...mod.X_ALLES, ...opts }) : mod.allwissendAction(s, seat, { ...mod.ALLES, ...opts }))
  : extreme
  ? (s, seat) => mod.xUltraAction(s, seat, { ...mod.X_ULTRA, ...opts })
  : (s, seat) => mod.ultraAction(s, seat, { ...mod.ULTRA, ...opts });

// Eine Partie; candSeat = -1: nur Experten. Liefert Punkte, Treffer je Platz und die Rechenzeit des Kandidaten.
function play(seed, candSeat) {
  let s = createGame({ seed, players, options });
  let ms = 0; let moves = 0; let slow = 0;
  while (s.phase !== 'over') {
    const L = legal(s);
    const seat = L.multi ? L.multi[0] : L.seat;
    let a;
    if (seat === candSeat) {
      const t = performance.now();
      a = cand(s, seat);
      const dt = performance.now() - t;
      ms += dt; moves++; slow = Math.max(slow, dt);
    } else a = botAction(s, seat);
    s = applyAction(s, a);
  }
  const hits = s.players.map((_, k) => (extreme
    ? s.history.filter((h) => h.magician === k).length
    : s.history.filter((h) => h.bids[k] === h.tricks[k]).length));
  return { scores: s.scores, hits, rounds: s.history.length, ms, moves, slow };
}

const rows = [];
const t0 = Date.now();
for (let d = start; d < start + deals; d++) {
  const seed = 70000 + d;
  const base = play(seed, -1);
  const row = { x: extreme, d, diffs: [], hitsC: 0, hitsB: 0, rounds: 0, ms: 0, moves: 0, slow: 0 };
  for (let k = 0; k < n; k++) {
    const c = play(seed, k);
    row.diffs.push(extreme ? base.scores[k] - c.scores[k] : c.scores[k] - base.scores[k]);
    row.hitsC += c.hits[k]; row.hitsB += base.hits[k];
    row.rounds += c.rounds; row.ms += c.ms; row.moves += c.moves; row.slow = Math.max(row.slow, c.slow);
  }
  rows.push(row);
  process.stderr.write(`Verteilung ${d}: ${row.diffs.map((x) => x.toFixed(0)).join(' ')}\n`);
}

if (json) console.log(JSON.stringify(rows));
else console.log(summary(rows, Date.now() - t0));

function summary(all, ms) {
  const x = !!all[0].x;
  const per = all.map((r) => r.diffs.reduce((a, b) => a + b, 0) / r.diffs.length);
  const m = mean(per);
  const se = per.length > 1 ? sd(per) / Math.sqrt(per.length) : NaN;
  const rounds = all.reduce((a, r) => a + r.rounds, 0);
  const moves = all.reduce((a, r) => a + r.moves, 0);
  return [
    `${x ? 'Wizard Extreme' : 'Wizard'}: ${all.length} Verteilungen × ${all[0].diffs.length} Plätze${ms ? `, ${(ms / 1000).toFixed(0)} s` : ''}`,
    `Vorsprung des Kandidaten: ${m.toFixed(1)} ± ${se.toFixed(1)} ${x ? 'Strafpunkte weniger' : 'Punkte'}/Partie (${(m / se).toFixed(1)} Standardfehler)`,
    `${x ? 'Magier' : 'Treffer'}: Kandidat ${(100 * all.reduce((a, r) => a + r.hitsC, 0) / rounds).toFixed(1)} %, Experte ${(100 * all.reduce((a, r) => a + r.hitsB, 0) / rounds).toFixed(1)} %`,
    `Rechenzeit Kandidat: Ø ${(all.reduce((a, r) => a + r.ms, 0) / moves).toFixed(0)} ms, max ${Math.max(...all.map((r) => r.slow)).toFixed(0)} ms`,
  ].join('\n');
}

function mean(a) { return a.reduce((x, y) => x + y, 0) / a.length; }
function sd(a) { const mu = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - mu) ** 2, 0) / (a.length - 1)); }
