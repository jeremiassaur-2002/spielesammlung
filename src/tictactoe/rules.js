// Tic Tac Toe: Regeln für die gemeinsame Spielleitung (src/partie.js). Rein, ohne Oberfläche und Netz.
// Die Plätze 0 und 1 spielen, alle weiteren schauen zu. Platz 0 malt Kreuze, Platz 1 Kreise.
import { RuleError } from '../partie.js';
import { legalCells, place, isBig, openField } from './board.js';
import { botMove, tipFor } from './bots.js';

export { legalCells };
export const TIPS_PER_ROUND = 3;
export const WHYS = ['sieg', 'feld', 'sperren', 'gut'];
export const PENS = [['#1f4fa3', 'Blau'], ['#c22f2f', 'Rot'], ['#1d8a4e', 'Grün'], ['#7a3aa0', 'Lila'], ['#cc6806', 'Orange'], ['#d6438a', 'Pink'], ['#0f8f9c', 'Türkis'], ['#22304a', 'Schwarz']];

// ---------- Einstellungen ----------
export const OPTIONS = { fassung: ['klassisch', 'gross'], tipps: ['aus', 'drei', 'immer'], voll: ['remis', 'mehr'] };
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(Object.entries(OPTIONS).map(([k, list]) => [k, list.includes(r[k]) ? r[k] : list[0]]));
}

// ---------- Züge ----------
const fresh = (cfg) => ({
  phase: 'play', count: 0, cells: Array(cfg.fassung === 'gross' ? 81 : 9).fill(null), fields: cfg.fassung === 'gross' ? Array(9).fill(null) : null,
  target: null, last: null, line: [], winner: null, hint: null, tips: cfg.tipps === 'drei' ? [TIPS_PER_ROUND, TIPS_PER_ROUND] : null,
});
const need = (ok, text) => { if (!ok) throw new RuleError(text); };

const ACTS = {
  setz(s, seat, { i }) {
    need(s.phase === 'play', 'Die Runde ist vorbei');
    need(seat === s.turn, 'Du bist nicht dran');
    need(Number.isInteger(i) && i >= 0 && i < s.cells.length, 'Dieses Kästchen gibt es nicht');
    need(s.cells[i] === null, 'Das Kästchen ist schon besetzt');
    if (isBig(s)) {
      const f = Math.floor(i / 9);
      need(openField(s, f), 'Dieses Feld ist schon entschieden');
      need(s.target === null || s.target === f, 'Du musst ins gelbe Feld');
    }
    const end = place(s, seat, i);
    Object.assign(s, { last: { seat, i }, hint: null, count: s.count + 1 });
    if (!end) { s.turn = 1 - seat; return; }
    Object.assign(s, { phase: 'end', turn: null, target: null, winner: end.winner, line: end.line });
    if (end.winner === null) s.draws++; else s.score[end.winner]++;
  },
  tipp(s, seat, _, rnd) {
    need(s.cfg.tipps !== 'aus', 'Tipps sind ausgeschaltet');
    need(s.phase === 'play' && seat === s.turn, 'Du bist nicht dran');
    need(!s.hint, 'Den Tipp hast du schon');
    need(!s.tips || s.tips[seat] > 0, 'Du hast keinen Tipp mehr');
    if (s.tips) s.tips[seat]--;
    s.hint = { seat, ...tipFor(s, seat, rnd) };
  },
  stift(s, seat, { c }) {
    need(Number.isInteger(c) && c >= 0 && c < PENS.length, 'Diese Farbe gibt es nicht');
    need(s.pens[1 - seat] !== c || s.bots[1 - seat], 'Die Farbe hat schon der andere');
    if (s.pens[1 - seat] === c) s.pens[1 - seat] = s.pens[seat]; // Ein Computer tauscht gern
    s.pens[seat] = c;
  },
  weiter(s) {
    need(s.phase === 'end', 'Die Runde läuft noch');
    s.first = 1 - s.first;
    Object.assign(s, fresh(s.cfg), { round: s.round + 1, turn: s.first });
  },
};

// ---------- Prüfen, was vom Spielleiter kommt ----------
const inside = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
const count = (x) => inside(x, 1e6);
const pair = (a, ok) => Array.isArray(a) && a.length === 2 && a.every(ok);
const who = (x) => x === 0 || x === 1;
export function looksRight(v) {
  if (!v || typeof v !== 'object' || !v.cfg || typeof v.cfg !== 'object') return false;
  if (Object.entries(OPTIONS).some(([k, list]) => !list.includes(v.cfg[k]))) return false;
  const big = v.cfg.fassung === 'gross';
  const n = big ? 81 : 9;
  const list = (a, len, ok) => Array.isArray(a) && a.length === len && a.every(ok);
  return ['play', 'end'].includes(v.phase) && count(v.round) && count(v.count) && count(v.draws)
    && list(v.cells, n, (c) => c === null || who(c)) && (big ? list(v.fields, 9, (f) => f === null || f === 'voll' || who(f)) : v.fields === null)
    && (v.target === null || (big && inside(v.target, 9))) && (v.phase === 'play' ? who(v.turn) : v.turn === null) && (v.winner === null || who(v.winner))
    && pair(v.score, count) && pair(v.bots, (b) => typeof b === 'boolean') && pair(v.pens, (c) => inside(c, PENS.length)) && v.pens[0] !== v.pens[1] && (v.tips === null || pair(v.tips, count))
    && Array.isArray(v.line) && [0, 3].includes(v.line.length) && v.line.every((i) => inside(i, 9))
    && (v.last === null || (!!v.last && who(v.last.seat) && inside(v.last.i, n)))
    && (v.hint === null || (!!v.hint && who(v.hint.seat) && (v.hint.i === undefined || (inside(v.hint.i, n) && WHYS.includes(v.hint.why)))));
}

export const rules = {
  create({ players, cfg, rnd }) {
    const c = normalize(cfg);
    const first = rnd.int(2);
    return { cfg: c, bots: [0, 1].map((i) => !!players[i].bot), round: 1, first, turn: first, score: [0, 0], draws: 0, pens: [0, 1], ...fresh(c) };
  },
  act(s, seat, a, rnd) {
    need(Object.hasOwn(ACTS, a.t), 'Ungültiger Zug');
    need(seat === 0 || seat === 1 || (seat === -1 && a.t === 'weiter'), 'Du schaust zu');
    ACTS[a.t](s, seat, a, rnd);
  },
  // Alles liegt offen, nur der Tipp gehört dem, der ihn genommen hat.
  view: (s, seat) => ({ ...s, hint: s.hint && s.hint.seat !== seat ? { seat: s.hint.seat } : s.hint }),
  valid: looksRight,
  turn: (s) => (s.phase === 'play' ? [s.turn] : []),
  over: () => false,
  bot: async (v, lvl, rnd, ctl) => ({ t: 'setz', i: await botMove(v, v.turn, lvl, rnd, ctl) }),
  safe: (v) => ({ t: 'setz', i: legalCells(v)[0] }),
  auto: (s) => (s.phase === 'end' && s.bots[0] && s.bots[1] ? { ms: 4000, a: { t: 'weiter' } } : null),
  free: (a) => a.t === 'stift',
  situation: (s) => [s.round, s.phase, s.count],
  think: (s, seat, rnd) => 650 + rnd.int(650),
};
