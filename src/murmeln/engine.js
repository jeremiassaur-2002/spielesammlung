// Vier Murmeln: Regeln. Rein, ohne Oberfläche und Netz.
// Platz 0 spielt Rot, Platz 1 Blau. tubes[röhre] listet die Plätze der Murmeln von unten nach oben.
import { RuleError } from '../partie.js';
import { TIPS, normalize } from './config.js';

export const COLS = 7;
export const ROWS = 6;
export const TIPS_PER_ROUND = 3;

const empty = () => Array.from({ length: COLS }, () => []);
const freshHints = (cfg) => (cfg.tips === 'drei' ? [TIPS_PER_ROUND, TIPS_PER_ROUND] : null);

// Alles liegt offen, deshalb sieht jeder den ganzen Stand. Nur die ersten zwei Plätze spielen.
export function create({ players, cfg, first = 0 }) {
  const c = normalize(cfg);
  return {
    round: 1, cfg: c, players: players.slice(0, 2).map((p) => ({ name: p.name, bot: !!p.bot })),
    first, turn: first, phase: 'play', tubes: empty(), last: null, line: [], winner: null,
    score: [0, 0], draws: 0, hints: freshHints(c), hint: null,
  };
}

export const openTubes = (s) => s.tubes.flatMap((t, i) => (t.length < ROWS ? [i] : []));

// Alle Felder der Reihen (vier oder mehr), die durch dieses Feld gehen, von links unten geordnet.
export function lines(tubes, col, row) {
  const seat = tubes[col] && tubes[col][row];
  if (seat === undefined) return [];
  const is = (c, r) => c >= 0 && c < COLS && r >= 0 && tubes[c][r] === seat;
  const out = new Map();
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    let c = col; let r = row;
    while (is(c - dc, r - dr)) { c -= dc; r -= dr; }
    const run = [];
    for (; is(c, r); c += dc, r += dr) run.push([c, r]);
    if (run.length >= 4) for (const [x, y] of run) out.set(x * ROWS + y, [x, y]);
  }
  return [...out.keys()].sort((a, b) => a - b).map((k) => out.get(k));
}

const MOVES = {
  drop(s, seat, { col }) {
    if (s.phase !== 'play') throw new RuleError('Die Runde ist vorbei');
    if (seat !== s.turn) throw new RuleError('Du bist nicht dran');
    if (!Number.isInteger(col) || col < 0 || col >= COLS) throw new RuleError('Diese Röhre gibt es nicht');
    const tube = s.tubes[col];
    if (tube.length >= ROWS) throw new RuleError('Die Röhre ist voll');
    tube.push(seat);
    s.last = { col, row: tube.length - 1, seat };
    s.hint = null;
    s.line = lines(s.tubes, col, tube.length - 1);
    if (s.line.length) { s.winner = seat; s.score[seat]++; } else if (openTubes(s).length) { s.turn = 1 - seat; return; } else s.draws++;
    s.phase = 'end';
    s.turn = null;
  },
  // Hier wird nur gezählt. Welche Röhre gut ist, rechnet das Handy aus, das den Tipp genommen hat: Es sieht ja alles.
  tip(s, seat) {
    if (s.cfg.tips === 'aus') throw new RuleError('Tipps sind ausgeschaltet');
    if (s.phase !== 'play' || seat !== s.turn) throw new RuleError('Du bist nicht dran');
    if (s.hint !== null) throw new RuleError('Den Tipp hast du schon');
    if (s.hints && !s.hints[seat]) throw new RuleError('Du hast keinen Tipp mehr');
    if (s.hints) s.hints[seat]--;
    s.hint = seat;
  },
  next(s, seat) {
    if (s.phase !== 'end') throw new RuleError('Die Runde läuft noch');
    // Zuschauer dürfen nur weiterschalten, wenn zwei Computer spielen.
    if (!s.players[seat] && !(seat >= 0 && s.players.every((p) => p.bot))) throw new RuleError('Du schaust gerade zu');
    s.round++;
    s.first = 1 - s.first;
    Object.assign(s, { turn: s.first, phase: 'play', tubes: empty(), last: null, line: [], winner: null, hints: freshHints(s.cfg), hint: null });
  },
};

// Ändert s oder wirft RuleError. a ist fremder Inhalt.
export function act(s, seat, a) {
  if (!a || !Object.hasOwn(MOVES, a.t)) throw new RuleError('Ungültiger Zug');
  MOVES[a.t](s, seat, a);
}

// Prüft einen Stand aus dem Netz, bevor das Brett ihn zeichnet.
const int = Number.isInteger;
const seat = (x) => x === 0 || x === 1;
const seatOrNone = (x) => x === null || seat(x);
const cell = (c) => Array.isArray(c) && c.length === 2 && int(c[0]) && c[0] >= 0 && c[0] < COLS && int(c[1]) && c[1] >= 0 && c[1] < ROWS;
const pair = (a, ok) => Array.isArray(a) && a.length === 2 && a.every(ok);
export function looksRight(v) {
  return !!v && typeof v === 'object' && int(v.round) && int(v.draws) && !!v.cfg && TIPS.includes(v.cfg.tips)
    && (v.phase === 'play' ? seat(v.turn) : v.phase === 'end' && v.turn === null) && seatOrNone(v.winner) && seat(v.first)
    && pair(v.players, (p) => !!p && typeof p.name === 'string') && pair(v.score, int)
    && Array.isArray(v.tubes) && v.tubes.length === COLS && v.tubes.every((t) => Array.isArray(t) && t.length <= ROWS && t.every(seat))
    && Array.isArray(v.line) && v.line.every(cell)
    && (v.last === null || (!!v.last && cell([v.last.col, v.last.row]) && seat(v.last.seat)))
    && (v.hints === null || pair(v.hints, int)) && seatOrNone(v.hint);
}
