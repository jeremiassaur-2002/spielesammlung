// Schiffe: Regeln für die gemeinsame Spielleitung (src/partie.js).
// Die Plätze 0 und 1 spielen, alle weiteren schauen zu. shots[platz] sind die Schüsse, die dieser Platz abgegeben hat,
// boats[platz] ist seine eigene Flotte. Wo sie liegt, erfährt vor dem Ende niemand sonst.
import { RuleError, makeDice } from '../partie.js';
import { N, SIZE, FLEETS, cellsOf, clashes, inside, randomFleet } from './wanne.js';
import { botPlace, botShot } from './bots.js';

// ---------- Einstellungen (der erste Wert gilt am Anfang) ----------
export const OPTIONS = { flotte: Object.keys(FLEETS), abstand: ['ja', 'nein'], nochmal: ['ja', 'nein'], tipps: ['aus', 'an'] };
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(Object.entries(OPTIONS).map(([k, list]) => [k, list.includes(r[k]) ? r[k] : list[0]]));
}
export const fleetOf = (cfg) => FLEETS[cfg.flotte];
export const gapOf = (cfg) => cfg.abstand === 'ja';

// ---------- Züge ----------
const fresh = () => ({ phase: 'place', turn: null, winner: null, ready: [false, false], boats: [null, null], shots: [[], []], last: null });
const need = (ok, text) => { if (!ok) throw new RuleError(text); };
const inRange = (x, n, from = 0) => Number.isInteger(x) && x >= from && x < n;
const who = (x) => x === 0 || x === 1;
const isBoat = (b) => !!b && typeof b === 'object' && inRange(b.x, SIZE) && inRange(b.y, SIZE) && typeof b.hoch === 'boolean';
const hitsOn = (s, owner) => new Set(s.shots[1 - owner].filter((x) => x[1]).map((x) => x[0]));
const isSunk = (s, owner, i, hits = hitsOn(s, owner)) => !!s.boats[owner] && cellsOf(fleetOf(s.cfg)[i], s.boats[owner][i]).every((c) => hits.has(c));

const ACTS = {
  // Die eigene Aufstellung ist fertig.
  flotte(s, seat, { boats }) {
    need(s.phase === 'place', 'Die Boote liegen schon fest');
    need(!s.ready[seat], 'Du bist schon fertig');
    const fleet = fleetOf(s.cfg);
    need(Array.isArray(boats) && boats.length === fleet.length && boats.every((b, i) => isBoat(b) && inside(fleet[i], b)), 'So passt die Flotte nicht in die Wanne');
    need(!clashes(fleet, boats, gapOf(s.cfg)).length, gapOf(s.cfg) ? 'Um jedes Boot muss ein Feld frei bleiben' : 'Zwei Boote liegen übereinander');
    s.boats[seat] = boats.map(({ x, y, hoch }) => ({ x, y, hoch }));
    s.ready[seat] = true;
    if (s.ready[0] && s.ready[1]) { s.phase = 'play'; s.turn = s.first; }
  },
  // Doch noch umstellen, solange der andere nicht fertig ist.
  zurueck(s, seat) {
    need(s.phase === 'place', 'Die Boote liegen schon fest');
    need(s.ready[seat], 'Du stellst noch auf');
    s.ready[seat] = false;
  },
  schuss(s, seat, { c }) {
    need(s.phase !== 'place', 'Erst stellen beide ihre Boote auf');
    need(s.phase === 'play', 'Die Runde ist vorbei');
    need(seat === s.turn, 'Du bist nicht dran');
    need(inRange(c, N), 'Dieses Feld gibt es nicht');
    need(!s.shots[seat].some((x) => x[0] === c), 'Dahin hast du schon geschossen');
    const foe = 1 - seat; const fleet = fleetOf(s.cfg);
    const boat = s.boats[foe].findIndex((b, i) => cellsOf(fleet[i], b).includes(c));
    s.shots[seat].push([c, boat < 0 ? 0 : 1]);
    const hits = hitsOn(s, foe);
    const sunk = boat >= 0 && isSunk(s, foe, boat, hits);
    if (sunk) s.shots[seat].at(-1)[1] = 2;
    s.last = { seat, c, r: boat < 0 ? 0 : sunk ? 2 : 1 };
    if (sunk && fleet.every((_, i) => isSunk(s, foe, i, hits))) { s.phase = 'end'; s.winner = seat; s.turn = null; s.score[seat]++; } else if (boat < 0 || s.cfg.nochmal === 'nein') s.turn = foe;
  },
  weiter(s) {
    need(s.phase === 'end', 'Die Runde läuft noch');
    s.first = 1 - s.first;
    s.round++;
    Object.assign(s, fresh());
  },
};

// ---------- Prüfen, was vom Spielleiter kommt ----------
const num = (x) => inRange(x, 1e6);
const pair = (a, ok) => Array.isArray(a) && a.length === 2 && a.every(ok);
export function looksRight(v) {
  if (!v || typeof v !== 'object' || !v.cfg || typeof v.cfg !== 'object') return false;
  if (Object.entries(OPTIONS).some(([k, list]) => !list.includes(v.cfg[k]))) return false;
  const fleet = fleetOf(v.cfg);
  const shot = (x) => pair(x, Number.isInteger) && inRange(x[0], N) && inRange(x[1], 3);
  return ['place', 'play', 'end'].includes(v.phase) && num(v.round) && who(v.first)
    && (v.phase === 'play' ? who(v.turn) : v.turn === null) && (v.phase === 'end' ? who(v.winner) : v.winner === null)
    && pair(v.score, num) && pair(v.bots, (b) => typeof b === 'boolean') && pair(v.ready, (b) => typeof b === 'boolean')
    && pair(v.shots, (l) => Array.isArray(l) && l.length <= N && l.every(shot) && new Set(l.map((x) => x[0])).size === l.length)
    && pair(v.boats, (l) => l === null || (Array.isArray(l) && l.length === fleet.length && l.every((b, i) => b === null || (isBoat(b) && inside(fleet[i], b)))))
    && (v.last === null || (!!v.last && who(v.last.seat) && inRange(v.last.c, N) && inRange(v.last.r, 3)));
}

export const rules = {
  create({ players, cfg, rnd }) {
    return { cfg: normalize(cfg), bots: [0, 1].map((i) => !!players[i].bot), round: 1, first: rnd.int(2), score: [0, 0], ...fresh() };
  },
  act(s, seat, a) {
    need(Object.hasOwn(ACTS, a.t), 'Ungültiger Zug');
    need(who(seat) || (seat === -1 && a.t === 'weiter'), 'Du schaust zu');
    ACTS[a.t](s, seat, a);
  },
  // Fremde Boote stehen nur drin, wenn sie versenkt sind oder die Runde vorbei ist. Zuschauer sehen auch nicht mehr.
  view(s, seat) {
    const boats = s.boats.map((list, owner) => {
      if (!list || owner === seat || s.phase === 'end') return list;
      if (s.phase === 'place') return null;
      const hits = hitsOn(s, owner);
      return list.map((b, i) => (isSunk(s, owner, i, hits) ? b : null));
    });
    const { cfg, bots, round, first, score, phase, turn, winner, ready, shots, last } = s;
    return { cfg, bots, round, first, score, phase, turn, winner, ready, shots, last, boats };
  },
  valid: looksRight,
  turn: (s) => (s.phase === 'place' ? [0, 1].filter((i) => !s.ready[i]) : s.phase === 'play' ? [s.turn] : []),
  over: () => false,
  bot: (v, lvl, rnd) => (v.phase === 'place' ? { t: 'flotte', boats: botPlace(v, lvl, rnd) } : { t: 'schuss', c: botShot(v, v.turn, lvl, rnd) }),
  safe(v) {
    if (v.phase === 'place') return { t: 'flotte', boats: randomFleet(fleetOf(v.cfg), gapOf(v.cfg), makeDice()) };
    const done = new Set(v.shots[v.turn].map((x) => x[0]));
    return { t: 'schuss', c: Array.from({ length: N }, (_, c) => c).find((c) => !done.has(c)) };
  },
  // Spielen zwei Computer gegeneinander, geht es von selbst weiter.
  auto: (s) => (s.phase === 'end' && s.bots[0] && s.bots[1] ? { ms: 8000, a: { t: 'weiter' } } : null),
  // Beide stellen gleichzeitig auf: Wird einer fertig, gilt der Zug des anderen trotzdem.
  situation: (s) => [s.round, s.phase, s.shots[0].length + s.shots[1].length],
  think: (s, seat, rnd) => (s.phase === 'place' ? 700 + rnd.int(900) : 1100 + rnd.int(700)),
};
