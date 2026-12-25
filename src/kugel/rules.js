// Kugelschieber: Regeln für die gemeinsame Spielleitung (src/partie.js).
// Die Plätze 0 und 1 spielen, alle weiteren schauen zu. Platz 0 hat die Pinguine, Platz 1 die Walrosse.
import { RuleError } from '../partie.js';
import { N, RADIUS, SMALLEST, STARTS, GOALS, axisOf, startCells, shove, play, allShoves } from './scholle.js';
import { botMove } from './bots.js';

// ---------- Einstellungen (der erste Wert gilt am Anfang) ----------
export const OPTIONS = { ziel: Object.keys(GOALS), start: [...STARTS, 'los'], rand: ['bricht', 'aus'] };
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(Object.entries(OPTIONS).map(([k, list]) => [k, list.includes(r[k]) ? r[k] : list[0]]));
}

// ---------- Züge ----------
const fresh = (cfg, rnd) => {
  const start = cfg.start === 'los' ? rnd.pick(STARTS) : cfg.start;
  return { phase: 'play', winner: null, count: 0, size: RADIUS, start, cells: startCells(start), out: [0, 0], quiet: 0, last: null, broke: null };
};
const need = (ok, text) => { if (!ok) throw new RuleError(text); };
export const WHY = {
  gruppe: () => 'Wähle ein bis drei Kugeln.',
  fremd: () => 'Das sind nicht deine Kugeln.',
  reihe: () => 'Die Kugeln müssen in einer Reihe direkt nebeneinander liegen.',
  selbst: () => 'Da ginge eine eigene Kugel baden.',
  seite: () => 'Seitwärts geht es nur auf freie Felder.',
  eigene: () => 'Da liegt schon eine eigene Kugel.',
  klemmt: () => 'Dahinter liegt eine eigene Kugel, da bewegt sich nichts.',
  schwach: ({ need: n }) => (n > 3 ? 'Drei gegnerische in einer Reihe kann keiner schieben.' : `Dafür brauchst du ${n === 3 ? 'drei' : 'zwei'} Kugeln in einer Reihe.`),
};
export const reason = (res) => WHY[res.why](res);

const ACTS = {
  schub(s, seat, { group, dir }) {
    need(s.phase === 'play', 'Die Runde ist vorbei');
    need(seat === s.turn, 'Du bist nicht dran');
    const res = play(s, seat, group, dir);
    need(res.moves, res.why && reason(res));
    if (s.phase === 'end') { if (s.winner === null) s.draws++; else s.score[s.winner]++; }
  },
  weiter(s, seat, _, rnd) {
    need(s.phase === 'end', 'Die Runde läuft noch');
    s.first = 1 - s.first;
    Object.assign(s, fresh(s.cfg, rnd), { round: s.round + 1, turn: s.first });
  },
};

// ---------- Prüfen, was vom Spielleiter kommt ----------
const inside = (x, n, from = 0) => Number.isInteger(x) && x >= from && x < n;
const num = (x) => inside(x, 1e6);
const who = (x) => x === 0 || x === 1;
const pair = (a, ok) => Array.isArray(a) && a.length === 2 && a.every(ok);
export function looksRight(v) {
  if (!v || typeof v !== 'object' || !v.cfg || typeof v.cfg !== 'object') return false;
  if (Object.entries(OPTIONS).some(([k, list]) => !list.includes(v.cfg[k]))) return false;
  return ['play', 'end'].includes(v.phase) && num(v.round) && num(v.count) && num(v.draws) && num(v.quiet) && inside(v.size, RADIUS + 1, SMALLEST)
    && STARTS.includes(v.start) && Array.isArray(v.cells) && v.cells.length === N && v.cells.every((c) => c === null || who(c))
    && (v.phase === 'play' ? who(v.turn) : v.turn === null) && who(v.first) && (v.winner === null || who(v.winner))
    && pair(v.score, num) && pair(v.out, (x) => inside(x, 31)) && pair(v.bots, (b) => typeof b === 'boolean')
    && (v.broke === null || (Array.isArray(v.broke) && v.broke.length <= 24 && v.broke.every((b) => pair(b, num) && b[0] < N && who(b[1]))))
    && (v.last === null || (!!v.last && who(v.last.seat) && inside(v.last.dir, 6) && inside(v.last.pushed, 3) && typeof v.last.fell === 'boolean' && Array.isArray(v.last.group) && inside(v.last.group.length, 4, 1) && v.last.group.every((c) => inside(c, N)) && axisOf(v.last.group) !== null));
}

export const rules = {
  create({ players, cfg, rnd }) {
    const c = normalize(cfg);
    const first = rnd.int(2);
    return { cfg: c, bots: [0, 1].map((i) => !!players[i].bot), round: 1, first, turn: first, score: [0, 0], draws: 0, ...fresh(c, rnd) };
  },
  act(s, seat, a, rnd) {
    need(Object.hasOwn(ACTS, a.t), 'Ungültiger Zug');
    need(who(seat) || (seat === -1 && a.t === 'weiter'), 'Du schaust zu');
    ACTS[a.t](s, seat, a, rnd);
  },
  view: (s) => s, // Alles liegt offen
  valid: looksRight,
  turn: (s) => (s.phase === 'play' ? [s.turn] : []),
  over: () => false,
  bot: async (v, lvl, rnd, ctl) => { const m = await botMove(v, v.turn, lvl, rnd, ctl); return m && { t: 'schub', group: m.group, dir: m.dir }; },
  safe: (v) => ({ t: 'schub', ...allShoves(v.cells, v.size, v.turn)[0] }),
  // Spielen zwei Computer gegeneinander, geht es von selbst weiter.
  auto: (s) => (s.phase === 'end' && s.bots[0] && s.bots[1] ? { ms: 6000, a: { t: 'weiter' } } : null),
  situation: (s) => [s.round, s.phase, s.count],
  think: (s, seat, rnd) => 500 + rnd.int(500),
};
