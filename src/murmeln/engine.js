// Vier Murmeln: Regeln. Rein, ohne Oberfläche und Netz.
// Platz 0 spielt Rot, Platz 1 Blau. tubes[röhre] listet die Plätze der Murmeln von unten nach oben.
import { normalize } from './config.js';

export const COLS = 7;
export const ROWS = 6;
export const TIPS_PER_ROUND = 3;
export const WHYS = ['sieg', 'sperren', 'gut'];
export class RuleError extends Error {}

const empty = () => Array.from({ length: COLS }, () => []);
const freshHints = (cfg) => (cfg.tips === 'drei' ? [TIPS_PER_ROUND, TIPS_PER_ROUND] : null);

export function createGame({ players, cfg, first = 0 }) {
  const c = normalize(cfg);
  return {
    v: 1, seq: 0, round: 1, cfg: c, players: players.map((p) => ({ ...p })),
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

const RULES = {
  drop(s, { seat, col }) {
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
  // Die Röhre sucht der Spielleiter aus (bots.js), hier wird nur gezählt.
  hint(s, { seat, col, why }) {
    if (s.cfg.tips === 'aus') throw new RuleError('Tipps sind ausgeschaltet');
    if (s.phase !== 'play' || seat !== s.turn) throw new RuleError('Du bist nicht dran');
    if (s.hint) throw new RuleError('Den Tipp hast du schon');
    if (s.hints && !s.hints[seat]) throw new RuleError('Du hast keinen Tipp mehr');
    if (!openTubes(s).includes(col) || !WHYS.includes(why)) throw new RuleError('Diese Röhre geht nicht');
    if (s.hints) s.hints[seat]--;
    s.hint = { seat, col, why };
  },
  next(s) {
    if (s.phase !== 'end') throw new RuleError('Die Runde läuft noch');
    s.round++;
    s.first = 1 - s.first;
    Object.assign(s, { turn: s.first, phase: 'play', tubes: empty(), last: null, line: [], winner: null, hints: freshHints(s.cfg), hint: null });
  },
};

export function applyAction(state, a) {
  if (!a || !Object.hasOwn(RULES, a.t)) throw new RuleError('Ungültiger Zug');
  const s = structuredClone(state);
  RULES[a.t](s, a);
  s.seq++;
  return s;
}

// Was ein Platz sieht. Alles liegt offen, nur der Tipp gehört dem, der ihn genommen hat.
export function viewFor(s, seat) {
  const { v, ...open } = s;
  return {
    ...structuredClone(open), me: seat,
    players: s.players.map((p) => ({ name: p.name, bot: !!p.bot })),
    hint: s.hint && s.hint.seat !== seat ? { seat: s.hint.seat } : s.hint && { ...s.hint },
  };
}

// Prüft eine Sicht aus dem Netz, bevor das Brett sie zeichnet.
const int = Number.isInteger;
const inside = (n, max) => int(n) && n >= 0 && n < max;
const seatOr = (x, none) => x === none || x === 0 || x === 1;
const cell = (c) => Array.isArray(c) && c.length === 2 && inside(c[0], COLS) && inside(c[1], ROWS);
const pair = (a, ok) => Array.isArray(a) && a.length === 2 && a.every(ok);
export function looksRight(v) {
  return !!v && typeof v === 'object' && int(v.seq) && int(v.round) && int(v.draws)
    && ['play', 'end'].includes(v.phase) && seatOr(v.turn, null) && seatOr(v.me, null) && seatOr(v.winner, null) && seatOr(v.first)
    && pair(v.players, (p) => !!p && typeof p.name === 'string') && pair(v.score, int)
    && Array.isArray(v.tubes) && v.tubes.length === COLS && v.tubes.every((t) => Array.isArray(t) && t.length <= ROWS && t.every((x) => x === 0 || x === 1))
    && Array.isArray(v.line) && v.line.every(cell)
    && (v.last === null || (!!v.last && cell([v.last.col, v.last.row]) && seatOr(v.last.seat)))
    && (v.away === undefined || pair(v.away, (x) => [null, 'offline', 'computer'].includes(x)))
    && (v.hints === null || pair(v.hints, int))
    && (v.hint === null || (!!v.hint && seatOr(v.hint.seat) && (v.hint.col === undefined || (inside(v.hint.col, COLS) && WHYS.includes(v.hint.why)))));
}
