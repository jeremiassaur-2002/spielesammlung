// Spielarchiv: beendete Partien zum Nachschauen (rein; Speichern übernimmt die Oberfläche).
import { createGame, applyAction, ENGINE_VERSION, REPLAYABLE } from './game.js';
import { playerEntry } from './levels.js';

export function makeEntry({ gameId, seed, cfg, roster, mySeat, log, state, ts = Date.now() }) {
  const totals = state.scores.slice();
  // Wizard: meiste Punkte gewinnen; Extreme: wenigste Strafpunkte.
  const best = state.kind === 'extreme' ? Math.min(...totals) : Math.max(...totals);
  return {
    id: gameId, ts, v: ENGINE_VERSION, seed, cfg, mySeat,
    roster: roster.map(playerEntry),
    log: log.slice(),
    history: state.history.map((h) => ({ ...h })),
    totals,
    winners: totals.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0),
  };
}

export function addEntry(list, entry, max = 100) {
  const rest = (list || []).filter((e) => e && e.id !== entry.id);
  return [entry, ...rest].sort((a, b) => b.ts - a.ts).slice(0, max);
}

// Stiche Runde für Runde durch Nachspielen; null, wenn die Partie mit einer unverträglichen Engine-Version lief.
export function tricksOf(entry) {
  if (!entry || !REPLAYABLE.includes(entry.v)) return null;
  let s = createGame({ seed: entry.seed, players: entry.roster, options: entry.cfg });
  const rounds = [];
  for (const a of entry.log) {
    const round = s.round;
    s = applyAction(s, a);
    for (const e of s.events) {
      if (e.e !== 'trick') continue;
      let r = rounds[rounds.length - 1];
      if (!r || r.round !== round) { r = { round, tricks: [] }; rounds.push(r); }
      r.tricks.push({ plays: e.plays, winner: e.winner, bomb: e.bomb });
    }
  }
  return rounds;
}
