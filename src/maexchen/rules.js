// Regeln: zwei Würfel unter dem Becher, höher ansagen oder lügen, der Nächste glaubt oder zweifelt.
// Der volle Stand (der Wurf) bleibt beim Spielleiter, view() gibt jedem nur seine Sicht.
import { RuleError } from '../partie.js';
import { nameOf } from '../names.js';
import { normalize } from './config.js';

const SHOW_MS = 14000; // so lange liegt alles offen, wenn nicht alle auf „Weiter“ tippen
const SHOW_BOTS_MS = 5000; // nur noch Computer am Tisch

// ---------- Werte ----------
// Vom kleinsten zum größten: gemischte Würfe, dann Pasche, dann die 21.
export const MIXED = [31, 32, 41, 42, 43, 51, 52, 53, 54, 61, 62, 63, 64, 65];
export const PAIRS = [11, 22, 33, 44, 55, 66];
export const TOP = 21;
export const ORDER = [...MIXED, ...PAIRS, TOP];
export const rank = (v) => ORDER.indexOf(v);
export const valueOf = ([a, b]) => Math.max(a, b) * 10 + Math.min(a, b);
// cur null: Es gibt noch keine Ansage.
export const beats = (v, cur) => rank(v) > (cur === null ? -1 : rank(cur));
export const higher = (cur) => ORDER.filter((v) => beats(v, cur));
export const lastClaim = (s) => s.claims[s.claims.length - 1] || null;

// ---------- Ablauf ----------
// phase: wurf (Runde beginnt) → sagen → wahl (glauben, zweifeln) → sagen … → offen (einer verliert) → wurf … → ende
const alive = (s, i) => s.p[i].lives > 0;
function next(s, i) { do { i = (i + 1) % s.p.length; } while (!alive(s, i)); return i; }
function newRound(s, starter) { Object.assign(s, { phase: 'wurf', turn: starter, claims: [], dice: null, roller: null, res: null, ready: [], need: [], until: 0 }); }
function newGame(s, starter) {
  s.p.forEach((p) => { p.lives = s.cfg.lives; p.out = 0; });
  s.round = 1;
  newRound(s, starter);
}
function claim(s, i, v, blind) {
  s.claims.push(blind ? { seat: i, v, blind: true } : { seat: i, v });
  s.phase = 'wahl'; s.turn = next(s, i);
}
// res: t zweifel | glaub, who hat angesagt, by hat entschieden, ok stimmte die Ansage (null: erfährt keiner)
function settle(s, res, loser, cost) {
  const p = s.p[loser];
  s.need = s.p.map((_, i) => i).filter((i) => alive(s, i) && !s.p[i].bot);
  cost = Math.min(cost, p.lives);
  p.lives -= cost;
  if (!p.lives) p.out = s.round;
  s.res = { ...res, loser, cost };
  s.phase = 'offen'; s.turn = null; s.ready = [];
  s.until = Date.now() + (s.need.length ? SHOW_MS : SHOW_BOTS_MS);
}
function goOn(s) {
  const left = s.p.map((_, i) => i).filter((i) => alive(s, i));
  if (left.length > 1) { s.round++; newRound(s, alive(s, s.res.loser) ? s.res.loser : next(s, s.res.loser)); return; }
  s.p[left[0]].wins++;
  s.phase = 'ende';
}
// Plätze am Ende: Wer später ausgeschieden ist, liegt vorn.
const places = (s) => s.p.map((p) => 1 + s.p.filter((q) => (q.lives ? Infinity : q.out) > (p.lives ? Infinity : p.out)).length);

const no = (text) => { throw new RuleError(text); };
function mine(s, i, phases, text) {
  if (!phases.includes(s.phase)) no(text);
  if (i !== s.turn) no('Du bist nicht dran');
}
function checkValue(s, v) {
  if (!Number.isInteger(v) || rank(v) < 0) no('Diesen Wert gibt es nicht');
  const cur = lastClaim(s);
  if (!beats(v, cur ? cur.v : null)) no('Du musst mehr ansagen');
}
const acts = {
  // Am Anfang der Runde oder als Antwort auf eine Ansage: Wer würfelt, glaubt sie.
  wurf(s, i, a, rnd) {
    mine(s, i, ['wurf', 'wahl'], s.phase === 'sagen' ? 'Es ist schon gewürfelt' : 'Jetzt wird nicht gewürfelt');
    if (s.phase === 'wahl' && lastClaim(s).v === TOP) no(`Mehr als ${nameOf('maexchen')} geht nicht`);
    s.dice = rnd.dice(2); s.roller = i; s.phase = 'sagen';
  },
  sag(s, i, a) {
    mine(s, i, ['sagen'], 'Jetzt wird nicht angesagt');
    checkValue(s, a.v);
    claim(s, i, a.v, false);
  },
  blind(s, i, a) {
    mine(s, i, ['wahl'], 'Es gibt noch keine Ansage');
    if (!s.cfg.blind) no('Ungesehen weitergeben ist ausgeschaltet');
    checkValue(s, a.v);
    claim(s, i, a.v, i !== s.roller); // wer selbst gewürfelt hat, kennt den Wurf noch
  },
  zweifel(s, i) {
    mine(s, i, ['wahl'], 'Gerade gibt es nichts anzuzweifeln');
    const c = lastClaim(s);
    const ok = !beats(c.v, valueOf(s.dice));
    const cost = c.v !== TOP ? 1 : ok ? 2 : s.cfg.lie;
    settle(s, { t: 'zweifel', who: c.seat, by: i, v: c.v, dice: s.dice.slice(), ok }, ok ? i : c.seat, cost);
  },
  // Nur bei der 21: ein Leben abgeben, ohne nachzusehen. Was unter dem Becher lag, erfährt keiner.
  glaub(s, i) {
    mine(s, i, ['wahl'], 'Gerade gibt es nichts zu glauben');
    const c = lastClaim(s);
    if (c.v !== TOP) no('Wer glaubt, würfelt selbst');
    settle(s, { t: 'glaub', who: c.seat, by: i, v: c.v, dice: null, ok: null }, i, 1);
  },
  weiter(s, i) {
    if (s.phase !== 'offen') no('Jetzt nicht');
    if (i >= 0) {
      if (!s.need.includes(i) || s.ready.includes(i)) no('Gleich geht es weiter');
      s.ready.push(i);
      if (s.ready.length < s.need.length) return;
    }
    goOn(s);
  },
  nochmal(s, i, a, rnd) {
    if (s.phase !== 'ende') no('Die Partie läuft noch');
    if (i !== s.host) no('Das macht der Spielleiter');
    newGame(s, rnd.int(s.p.length));
  },
};

// ---------- Sicht prüfen, bevor sie gezeichnet wird ----------
const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const list = (a, ok, max) => Array.isArray(a) && a.length <= max && a.every(ok);
const pair = (d) => d === null || (list(d, (x) => int(x, 1, 6), 2) && d.length === 2);
function valid(v) {
  if (!v || typeof v !== 'object' || !list(v.p, (p) => p && typeof p.name === 'string' && int(p.lives, 0, 6) && int(p.wins, 0, 1e6), 8) || v.p.length < 2) return false;
  const N = v.p.length;
  const seat = (i) => int(i, 0, N - 1); const seatOr = (i) => i === null || seat(i);
  const r = v.res;
  return ['wurf', 'sagen', 'wahl', 'offen', 'ende'].includes(v.phase) && int(v.round, 1, 1e6) && seatOr(v.me) && seatOr(v.turn) && seatOr(v.host) && seatOr(v.roller)
    && !!v.cfg && typeof v.cfg === 'object' && pair(v.my) && list(v.ready, seat, N) && list(v.need, seat, N)
    && list(v.claims, (c) => c && seat(c.seat) && ORDER.includes(c.v), ORDER.length)
    && (v.places === null || (list(v.places, (x) => int(x, 1, N), N) && v.places.length === N))
    && (!['wurf', 'sagen', 'wahl'].includes(v.phase) || v.turn !== null) && (v.phase !== 'wahl' || v.claims.length > 0) && (v.phase !== 'ende' || v.places !== null)
    && (v.phase !== 'offen' || (!!r && ['zweifel', 'glaub'].includes(r.t) && seat(r.who) && seat(r.by) && seat(r.loser) && ORDER.includes(r.v) && int(r.cost, 1, 2) && pair(r.dice) && (r.t === 'glaub' || r.dice !== null)));
}

// ---------- Für partie.js ----------
// host: Gerät des Spielleiters, nur er startet nach dem Ende neu.
export const rulesFor = (host) => ({
  create({ players, cfg, rnd }) {
    const at = players.findIndex((p) => p.id === host);
    const s = { cfg: normalize(cfg), host: at < 0 ? null : at, p: players.map((p) => ({ name: String(p.name), bot: !!p.bot, lives: 0, out: 0, wins: 0 })) };
    newGame(s, rnd.int(players.length));
    return s;
  },
  act(s, seat, a, rnd) {
    if (!Object.prototype.hasOwnProperty.call(acts, a.t) || (seat < 0 && a.t !== 'weiter')) no('Ungültiger Zug');
    acts[a.t](s, seat, a, rnd);
  },
  view(s, seat) {
    const me = seat !== null && s.p[seat] ? seat : null;
    return {
      me, host: s.host, cfg: s.cfg, phase: s.phase, round: s.round, turn: s.turn,
      p: s.p.map((p) => ({ name: p.name, bot: p.bot, lives: p.lives, wins: p.wins })),
      claims: s.claims, roller: s.roller,
      my: me !== null && me === s.roller && s.dice ? s.dice.slice() : null,
      res: s.res, ready: s.ready, need: s.need, places: s.phase === 'ende' ? places(s) : null,
    };
  },
  turn: (s) => (s.turn === null || s.phase === 'ende' ? [] : [s.turn]),
  over: (s) => s.phase === 'ende',
  auto: (s) => (s.phase === 'offen' ? { ms: Math.max(400, s.until - Date.now()), a: { t: 'weiter' } } : null),
  clock: (s) => s.cfg.time,
  valid,
});
