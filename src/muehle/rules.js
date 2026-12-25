// Mühle: Regeln für die gemeinsame Spielleitung (src/partie.js).
// Die Plätze 0 und 1 spielen, alle weiteren schauen zu. Platz 0 hat die Weizenbrötchen, Platz 1 die Roggenbrötchen.
import { RuleError } from '../partie.js';
import { N, STONES, LONG, MILLS, NEAR, count, jumps, inMill, takeable, legal, move, take } from './brett.js';
import { botMove, tipFor } from './bots.js';

export const TIPS_PER_ROUND = 3;
export const WHYS = ['muehle', 'sperren', 'nimm', 'gut'];
export const ENDS = ['steine', 'fest', 'auf', 'dreimal', 'lang'];

// ---------- Einstellungen (der erste Wert gilt am Anfang) ----------
export const OPTIONS = { springen: ['ja', 'nein'], doppel: ['eins', 'zwei'], tipps: ['aus', 'drei', 'immer'] };
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(Object.entries(OPTIONS).map(([k, list]) => [k, list.includes(r[k]) ? r[k] : list[0]]));
}

// ---------- Züge ----------
const fresh = (cfg) => ({
  phase: 'play', count: 0, cells: Array(N).fill(null), hand: [STONES, STONES], take: 0, quiet: 0, seen: [], last: null, winner: null, why: null,
  hint: null, tips: cfg.tipps === 'drei' ? [TIPS_PER_ROUND, TIPS_PER_ROUND] : null,
});
const need = (ok, text) => { if (!ok) throw new RuleError(text); };
const spot = (c) => Number.isInteger(c) && c >= 0 && c < N;

const ACTS = {
  setz(s, seat, { to }) {
    myTurn(s, seat);
    need(!s.take, 'Nimm erst ein Brötchen weg');
    need(s.hand[seat] > 0, 'Dein Korb ist leer, jetzt wird gezogen');
    need(spot(to), 'Diesen Punkt gibt es nicht');
    need(s.cells[to] === null, 'Der Punkt ist besetzt');
    move(s, seat, null, to);
  },
  zug(s, seat, { from, to }) {
    myTurn(s, seat);
    need(!s.take, 'Nimm erst ein Brötchen weg');
    need(s.hand[seat] === 0, 'Leg erst alle Brötchen aufs Brett');
    need(spot(from) && spot(to), 'Diesen Punkt gibt es nicht');
    need(s.cells[from] === seat, 'Das ist nicht dein Brötchen');
    need(s.cells[to] === null, 'Der Punkt ist besetzt');
    need(NEAR[from].includes(to) || jumps(s, seat), 'Du darfst nur bis zum nächsten Punkt');
    move(s, seat, from, to);
  },
  nimm(s, seat, { at }) {
    myTurn(s, seat);
    need(s.take > 0, 'Du hast keine Mühle');
    need(spot(at) && s.cells[at] === 1 - seat, 'Da liegt nichts zum Wegnehmen');
    need(takeable(s.cells, 1 - seat).includes(at), 'Das liegt in einer Mühle und ist geschützt');
    take(s, seat, at);
  },
  tipp(s, seat, _, rnd) {
    need(s.cfg.tipps !== 'aus', 'Tipps sind ausgeschaltet');
    myTurn(s, seat);
    need(!s.hint, 'Den Tipp hast du schon');
    need(!s.tips || s.tips[seat] > 0, 'Du hast keinen Tipp mehr');
    if (s.tips) s.tips[seat]--;
    s.hint = { seat, ...tipFor(s, seat, rnd) };
  },
  auf(s, seat, { round }) {
    need(s.phase === 'play' && round === s.round, 'Die Runde ist schon vorbei');
    Object.assign(s, { phase: 'end', turn: null, take: 0, winner: 1 - seat, why: 'auf', hint: null });
  },
  weiter(s) {
    need(s.phase === 'end', 'Die Runde läuft noch');
    s.first = 1 - s.first;
    Object.assign(s, fresh(s.cfg), { round: s.round + 1, turn: s.first });
  },
};
function myTurn(s, seat) {
  need(s.phase === 'play', 'Die Runde ist vorbei');
  need(seat === s.turn, 'Du bist nicht dran');
}
// Führt einen Zug aus. Auch das Handy des Mitspielers rechnet damit schon vor, was der Spielleiter gleich bestätigt.
export function apply(s, seat, a, rnd) {
  need(Object.hasOwn(ACTS, a.t), 'Ungültiger Zug');
  need(seat === 0 || seat === 1 || (seat === -1 && a.t === 'weiter'), 'Du schaust zu');
  const before = s.phase;
  if (['setz', 'zug', 'nimm'].includes(a.t)) { ACTS[a.t](s, seat, a, rnd); s.hint = null; } else ACTS[a.t](s, seat, a, rnd);
  if (before === 'play' && s.phase === 'end') { if (s.winner === null) s.draws++; else s.score[s.winner]++; }
}

// ---------- Prüfen, was vom Spielleiter kommt ----------
const inside = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
const num = (x) => inside(x, 1e6);
const who = (x) => x === 0 || x === 1;
const pair = (a, ok) => Array.isArray(a) && a.length === 2 && a.every(ok);
const list = (a, max, ok) => Array.isArray(a) && a.length <= max && a.every(ok);
export function looksRight(v) {
  if (!v || typeof v !== 'object' || !v.cfg || typeof v.cfg !== 'object') return false;
  if (Object.entries(OPTIONS).some(([k, o]) => !o.includes(v.cfg[k]))) return false;
  if (!['play', 'end'].includes(v.phase) || !num(v.round) || !num(v.count) || !num(v.draws) || !num(v.quiet) || !inside(v.take, 3)) return false;
  if (!list(v.cells, N, (c) => c === null || who(c)) || v.cells.length !== N || !pair(v.hand, (h) => inside(h, STONES + 1))) return false;
  if ([0, 1].some((i) => v.hand[i] + count(v.cells, i) > STONES)) return false;
  if (v.phase === 'play' ? !who(v.turn) || v.why !== null : v.turn !== null || !ENDS.includes(v.why)) return false;
  if (!(v.winner === null || who(v.winner)) || !who(v.first) || !pair(v.score, num) || !pair(v.bots, (b) => typeof b === 'boolean') || !(v.tips === null || pair(v.tips, num))) return false;
  if (!list(v.seen, 2 * LONG, (k) => Number.isSafeInteger(k) && k >= 0)) return false;
  const l = v.last; const h = v.hint;
  if (l !== null && !(l && who(l.seat) && (l.from === null || spot(l.from)) && spot(l.to) && list(l.mills, 2, (k) => inside(k, MILLS.length)) && list(l.took, 2, spot))) return false;
  if (h !== null && !(h && who(h.seat) && (h.why === undefined || (WHYS.includes(h.why) && [h.from, h.to, h.at].every((c) => c === null || spot(c)))))) return false;
  return v.phase === 'end' || (v.take > 0 ? l !== null && count(v.cells, 1 - v.turn) > 0 : true);
}

export const rules = {
  create({ players, cfg, rnd }) {
    const c = normalize(cfg);
    const first = rnd.int(2);
    return { cfg: c, bots: [0, 1].map((i) => !!players[i].bot), round: 1, first, turn: first, score: [0, 0], draws: 0, ...fresh(c) };
  },
  act: apply,
  // Alles liegt offen, nur der Tipp gehört dem, der ihn genommen hat.
  view: (s, seat) => ({ ...s, hint: s.hint && s.hint.seat !== seat ? { seat: s.hint.seat } : s.hint }),
  valid: looksRight,
  turn: (s) => (s.phase === 'play' ? [s.turn] : []),
  over: () => false,
  bot: (v, lvl, rnd, ctl) => botMove(v, lvl, rnd, ctl),
  safe: (v) => legal(v)[0],
  // Spielen zwei Computer gegeneinander, geht es von selbst weiter.
  auto: (s) => (s.phase === 'end' && s.bots[0] && s.bots[1] ? { ms: 6000, a: { t: 'weiter' } } : null),
  free: (a) => a.t === 'auf', // Aufgeben geht auch, wenn der andere dran ist
  situation: (s) => [s.round, s.phase, s.count],
  think: (s, seat, rnd) => (s.take ? 700 : 450) + rnd.int(450),
};
export { legal, takeable, inMill, jumps };
