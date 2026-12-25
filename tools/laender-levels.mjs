// Lässt Computer gegeneinander spielen: Stärke der Stufen, Dauer und wie oft jeder Auftrag gelingt.
// Aufruf: node tools/laender-levels.mjs [Partien] [Stufen, z. B. schwer,mittel,mittel] [Einstellungen als JSON]
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { create, act, turn, view } from '../src/laender/engine.js';
import { botAction } from '../src/laender/bots.js';

export function play(lvls, cfg, seed, maxRounds = 60) {
  const rnd = makeDice(makeRng(seed));
  const s = create({ players: lvls.map((lvl, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl })), cfg, rnd });
  const start = s.task.slice(); let steps = 0; let slow = 0;
  while (s.phase !== 'ende' && s.round <= maxRounds) {
    const i = turn(s)[0]; const t = performance.now();
    const a = botAction(view(s, i), lvls[i], rnd);
    slow = Math.max(slow, performance.now() - t);
    act(s, i, a, rnd); steps++;
  }
  return { s, start, steps, slow };
}
if (process.argv[1] && process.argv[1].endsWith('laender-levels.mjs')) {
  const games = Number(process.argv[2] || 60); const lvls = (process.argv[3] || 'schwer,mittel,mittel,leicht').split(','); const cfg = JSON.parse(process.argv[4] || '{}'); const from = Number(process.env.SEED || 1);
  const wins = {}; const seats = {}; const task = {}; const pos = {}; const rounds = []; let steps = 0; let slow = 0; let open = 0; const why = {}; let out = 0;
  const t0 = performance.now();
  for (let g = 0; g < games; g++) {
    const order = lvls.map((_, i) => lvls[(i + g) % lvls.length]);
    const r = play(order, cfg, from + g); const { s } = r;
    order.forEach((l) => { seats[l] = (seats[l] || 0) + 1; });
    r.start.forEach((t, i) => { if (t) { task[t] ||= [0, 0]; task[t][1]++; if (s.winners && s.winners.includes(i)) task[t][0]++; } });
    steps += r.steps; slow = Math.max(slow, r.slow); out += s.out.length;
    if (!s.winners) { open++; continue; }
    rounds.push(s.round); why[s.why] = (why[s.why] || 0) + 1;
    for (const w of s.winners) { wins[order[w]] = (wins[order[w]] || 0) + 1; const p = (w - s.first + s.n) % s.n; pos[p] = (pos[p] || 0) + 1; }
  }
  rounds.sort((a, b) => a - b);
  const pct = (a, b) => Math.round((a / b) * 100) + '%';
  console.log(`${games} Partien, ${lvls.length} Spieler, ${Math.round((performance.now() - t0) / games)} ms je Partie, längster Zug ${Math.round(slow)} ms, ${Math.round(steps / games)} Schritte`);
  console.log('Siege je Platz:', Object.entries(seats).map(([l, n]) => `${l} ${pct(wins[l] || 0, n)}`).join(', '), '| Reihenfolge:', JSON.stringify(pos));
  console.log('Runden: Mitte', rounds[rounds.length >> 1], 'schnellste', rounds[0], '90%', rounds[Math.floor(rounds.length * 0.9)], 'offen', open, 'Grund', JSON.stringify(why), 'raus je Partie', (out / games).toFixed(1));
  console.log('Aufträge:', Object.entries(task).map(([t, [w, n]]) => `${t} ${pct(w, n)}`).join(', '));
}
