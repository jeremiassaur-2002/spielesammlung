// Entscheidungs-Duell: Lagen aus Partien nur mit Experten; an jeder Entscheidung eines Platzes wird der Zug des
// Kandidaten (Ultra mit Optionen) mit dem des Experten verglichen. Weichen sie ab, wird die Runde zweimal mit lauter
// Experten zu Ende gespielt (einmal nach jedem Zug) und der Unterschied der Rundenpunkte dieses Platzes gezählt.
// Das misst, ob der einzelne Zug besser ist, mit viel weniger Streuung als ganze Partien.
// Aufruf: node tools/decide.mjs [games=10] [start=0] [--n=4] [--extreme] [--house] [--o='{"sigma":0}'] [--json]
//         node tools/decide.mjs --merge a.json b.json
import { readFileSync } from 'node:fs';
import { createGame, applyAction, legal, botAction } from '../src/game.js';

const flag = (name, dflt) => {
  const a = process.argv.find((x) => x.startsWith('--' + name + '='));
  return a ? a.slice(name.length + 3) : dflt;
};
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const games = Number(args[0] || 10);
const start = Number(args[1] || 0);
const n = Number(flag('n', 4));
const extreme = process.argv.includes('--extreme');
const house = process.argv.includes('--house');
const json = process.argv.includes('--json');
const opts = JSON.parse(flag('o', '{}'));

if (process.argv.includes('--merge')) {
  console.log(summary(args.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')))));
  process.exit(0);
}

const options = extreme ? { game: 'extreme' } : house ? { house: ['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'] } : {};
const players = Array.from({ length: n }, (_, i) => ({ id: 'c' + i, name: 'E' + i, bot: true, lvl: 'experte' }));
const mod = extreme ? await import('../src/ai/xultra.js') : await import('../src/ai/ultra.js');
const cand = extreme
  ? (s, seat) => mod.xUltraAction(s, seat, { ...mod.X_ULTRA, ...opts })
  : (s, seat) => mod.ultraAction(s, seat, { ...mod.ULTRA, ...opts });
const PHASES = extreme ? ['predict', 'play', 'return'] : ['bid', 'play'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Runde mit lauter Experten zu Ende spielen; Punkte des Platzes am Rundenende (Extreme: Strafpunkte, negativ).
function finishRound(s, seat) {
  const rounds = s.history.length;
  while (s.phase !== 'over' && s.history.length === rounds) {
    const L = legal(s);
    s = applyAction(s, botAction(s, L.multi ? L.multi[0] : L.seat));
  }
  return extreme ? -s.scores[seat] : s.scores[seat];
}

const row = { x: extreme, decisions: 0, same: 0, diffs: [], phases: [], ms: 0, slow: 0 };
for (let g = start; g < start + games; g++) {
  const seat = g % n;
  let s = createGame({ seed: 50000 + g, players, options });
  while (s.phase !== 'over') {
    const L = legal(s);
    const who = L.multi ? L.multi[0] : L.seat;
    const ea = botAction(s, who);
    if (who === seat && PHASES.includes(L.phase)) {
      const t = performance.now();
      const ua = cand(s, seat);
      const dt = performance.now() - t;
      row.ms += dt; row.slow = Math.max(row.slow, dt); row.decisions++;
      if (same(ea, ua)) row.same++;
      else {
        row.diffs.push(finishRound(applyAction(s, ua), seat) - finishRound(applyAction(s, ea), seat));
        row.phases.push(L.phase);
      }
    }
    s = applyAction(s, ea);
  }
  process.stderr.write(`Partie ${g}: ${row.decisions} Entscheidungen, ${row.diffs.length} anders\n`);
}

if (json) console.log(JSON.stringify([row]));
else console.log(summary([row]));

function summary(rows) {
  const x = !!rows[0].x;
  const diffs = rows.flatMap((r) => r.diffs);
  const phases = rows.flatMap((r) => r.phases);
  const decisions = rows.reduce((a, r) => a + r.decisions, 0);
  const m = mean(diffs);
  const se = sd(diffs) / Math.sqrt(diffs.length);
  const perDecision = diffs.reduce((a, b) => a + b, 0) / decisions;
  const lines = [
    `${x ? 'Wizard Extreme' : 'Wizard'}: ${decisions} Entscheidungen, davon ${diffs.length} anders als Experte (${(100 * diffs.length / decisions).toFixed(1)} %)`,
    `Abweichende Züge: Ø ${m.toFixed(2)} ± ${se.toFixed(2)} ${x ? 'Strafpunkte weniger' : 'Punkte'} (${(m / se).toFixed(1)} Standardfehler)`,
    `Je Entscheidung: ${perDecision.toFixed(3)} ± ${(se * diffs.length / decisions).toFixed(3)}`,
  ];
  for (const ph of [...new Set(phases)]) {
    const d = diffs.filter((_, i) => phases[i] === ph);
    lines.push(`  ${ph}: ${d.length} anders, Ø ${mean(d).toFixed(2)} ± ${(sd(d) / Math.sqrt(d.length)).toFixed(2)}`);
  }
  const ms = rows.reduce((a, r) => a + r.ms, 0);
  lines.push(`Rechenzeit Kandidat: Ø ${(ms / decisions).toFixed(0)} ms, max ${Math.max(...rows.map((r) => r.slow)).toFixed(0)} ms`);
  return lines.join('\n');
}

function mean(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; }
function sd(a) { const mu = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - mu) ** 2, 0) / Math.max(1, a.length - 1)); }
