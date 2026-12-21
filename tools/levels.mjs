// Turnier der Computer-Stufen: je eine Stufe pro Platz, jede Verteilung mit allen Platz-Rotationen.
// Aufruf: node tools/levels.mjs [deals=150] [start=0] [--extreme] [--house] [--json]   |   node tools/levels.mjs --merge a.json b.json
// --house: Wizard mit allen sechs Hauskarten.
// Wizard: Punkte (mehr ist besser). Extreme: Strafpunkte (weniger ist besser).
// Ausgabe: Mittel je Stufe (Punkte pro Partie), Trefferquote, gepaarte Differenzen benachbarter Stufen ± Standardfehler.
import { readFileSync } from 'node:fs';
import { createGame, applyAction, legal, botAction } from '../src/game.js';
import { LEVELS } from '../src/levels.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const deals = Number(args[0] || 150);
const start = Number(args[1] || 0);
const json = process.argv.includes('--json');
const extreme = process.argv.includes('--extreme');
const house = process.argv.includes('--house');
const n = LEVELS.length;

const rows = []; // je Partie: { scores: {lvl: Punkte}, hits: {lvl: [Treffer, Runden]} }
const t0 = Date.now();
if (process.argv.includes('--merge')) {
  const all = args.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')));
  console.log(summary(all, 0));
  process.exit(0);
}
for (let d = start; d < start + deals; d++) {
  for (let rot = 0; rot < n; rot++) {
    const lvls = LEVELS.map((_, i) => LEVELS[(i + rot) % n]);
    const players = lvls.map((lvl, i) => ({ id: 'c' + i, name: lvl, bot: true, lvl }));
    let s = createGame({ seed: 90000 + d, players, options: extreme ? { game: 'extreme' } : house ? { house: ['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'] } : {} });
    while (s.phase !== 'over') {
      const L = legal(s);
      s = applyAction(s, botAction(s, L.multi ? L.multi[0] : L.seat));
    }
    const row = { x: extreme, scores: {}, hits: {} };
    lvls.forEach((lvl, i) => {
      row.scores[lvl] = s.scores[i];
      row.hits[lvl] = extreme
        ? [s.history.filter((h) => h.magician === i).length, s.history.length]
        : [s.history.filter((h) => h.bids[i] === h.tricks[i]).length, s.history.length];
    });
    rows.push(row);
  }
}

if (json) {
  console.log(JSON.stringify(rows));
} else {
  console.log(summary(rows, Date.now() - t0));
}

function summary(all, ms) {
  const x = !!all[0].x;
  const out = [];
  out.push(`${x ? 'Wizard Extreme' : 'Wizard'}: ${all.length} Partien (${all.length / n} Verteilungen × ${n} Rotationen), ${n} Personen${ms ? `, ${(ms / 1000).toFixed(0)} s` : ''}`);
  for (const lvl of LEVELS) {
    const sc = all.map((r) => r.scores[lvl]);
    const hit = all.reduce((a, r) => a + r.hits[lvl][0], 0) / all.reduce((a, r) => a + r.hits[lvl][1], 0);
    out.push(`${lvl.padEnd(8)} Ø ${mean(sc).toFixed(1).padStart(7)} ${x ? 'Strafpunkte' : 'Punkte'}/Partie   ${x ? 'Magier' : 'Treffer'} ${(hit * 100).toFixed(1)} %`);
  }
  // Vorsprung der stärkeren Stufe (positiv = besser): Wizard mehr Punkte, Extreme weniger Strafpunkte.
  for (let i = 1; i < LEVELS.length; i++) {
    const a = LEVELS[i - 1]; const b = LEVELS[i];
    const diff = all.map((r) => (x ? r.scores[a] - r.scores[b] : r.scores[b] - r.scores[a]));
    const se = sd(diff) / Math.sqrt(diff.length);
    out.push(`Vorsprung ${b} vor ${a}: ${mean(diff).toFixed(1)} ± ${se.toFixed(1)} (${(mean(diff) / se).toFixed(1)} Standardfehler)`);
  }
  return out.join('\n');
}

function mean(a) { return a.reduce((x, y) => x + y, 0) / a.length; }
function sd(a) { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); }
