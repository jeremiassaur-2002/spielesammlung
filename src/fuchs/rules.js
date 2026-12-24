// Regeln des Fuchs-Würfelspiels. Der volle Stand (alle Würfel) bleibt beim Spielleiter, view() gibt jedem nur seine Sicht.
// Auf dem Würfel ist die Eins ein Fuchs. Er zählt bei jeder Zahl mit.
import { RuleError } from '../partie.js';
import { normalize } from './config.js';

export const FOX = 1;
const SHOW_MS = 16000; // so lange liegt alles offen, wenn nicht alle auf „Weiter“ tippen
const SHOW_BOTS_MS = 6000; // nur noch Computer am Tisch

// ---------- Gebote ----------
// Höher ist: mehr Würfel, oder gleich viele mit höherer Zahl. Füchse sind seltener und zählen doppelt:
// 3 Füchse liegen über 5 Sechsern und unter 6 Zweiern.
export const rankOf = (n, v) => (v === FOX ? 2 * n * 10 + 1 : n * 10 + v);
// Kleinste Anzahl, mit der die Zahl v das Gebot cur überbietet.
export function minCount(cur, v) {
  if (!cur) return 1;
  let n = 1;
  while (rankOf(n, v) <= rankOf(cur.n, cur.v)) n++;
  return n;
}
export const legalBid = (cur, n, v, total) => Number.isInteger(n) && Number.isInteger(v) && v >= 1 && v <= 6 && n >= 1 && n <= total && (!cur || rankOf(n, v) > rankOf(cur.n, cur.v));
export const matches = (d, v) => d === v || d === FOX;
export const lastBid = (s) => s.bids[s.bids.length - 1] || null;
export const totalOf = (p) => p.reduce((a, x) => a + x.n, 0);
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ---------- Ablauf ----------
// phase: wurf (alle würfeln) → bieten ⇄ nachwurf (einer würfelt neu) → offen (alles liegt da) → wurf … → ende
const alive = (s, i) => s.p[i].n > 0;
function next(s, i) { do { i = (i + 1) % s.p.length; } while (!alive(s, i)); return i; }
function newRound(s) {
  Object.assign(s, { phase: 'wurf', turn: null, bids: [], res: null, ready: [], until: 0 });
  s.dice = s.p.map(() => []); s.shown = s.p.map(() => []); s.rolled = s.p.map(() => false);
}
function newGame(s, starter) {
  s.p.forEach((p) => { p.n = s.cfg.dice; p.out = 0; });
  s.round = 1; s.starter = starter;
  newRound(s);
}
function resolve(s, doubter) {
  const b = lastBid(s);
  const count = sum(s.p.map((_, i) => [...s.dice[i], ...s.shown[i]].filter((d) => matches(d, b.v)).length));
  const diff = count - b.n;
  const loss = s.p.map(() => 0);
  const many = s.cfg.loss === 'daneben' ? Math.abs(diff) : 1;
  if (diff < 0) loss[b.seat] = many;
  else if (diff > 0) loss[doubter] = many;
  else s.p.forEach((_, i) => { if (alive(s, i) && i !== b.seat) loss[i] = 1; }); // genau getroffen
  s.need = s.p.map((p, i) => i).filter((i) => alive(s, i) && !s.p[i].bot);
  s.p.forEach((p, i) => {
    loss[i] = Math.min(loss[i], p.n);
    if (loss[i]) { p.n -= loss[i]; if (!p.n) p.out = s.round; }
  });
  const right = diff < 0 ? doubter : b.seat;
  s.res = { bidder: b.seat, doubter, n: b.n, v: b.v, count, loss, right };
  s.starter = right; // Wer recht hatte, verliert nichts und beginnt die nächste Runde.
  s.phase = 'offen'; s.turn = null; s.ready = [];
  s.until = Date.now() + (s.need.length ? SHOW_MS : SHOW_BOTS_MS);
}
function goOn(s) {
  const left = s.p.map((_, i) => i).filter((i) => alive(s, i));
  if (left.length > 1) { s.round++; newRound(s); return; }
  s.p[left[0]].wins++;
  s.phase = 'ende';
}
// Plätze am Ende: Wer später ausgeschieden ist, liegt vorn. Zugleich Ausgeschiedene teilen sich den Platz.
const places = (s) => s.p.map((p) => 1 + s.p.filter((q) => (q.n ? Infinity : q.out) > (p.n ? Infinity : p.out)).length);

const no = (text) => { throw new RuleError(text); };
const acts = {
  wurf(s, i, a, rnd) {
    if (s.phase === 'nachwurf') {
      if (i !== s.turn) no('Du bist nicht dran');
      s.dice[i] = rnd.dice(s.dice[i].length);
      s.phase = 'bieten'; s.turn = next(s, i);
      return;
    }
    if (s.phase !== 'wurf' || !alive(s, i)) no('Jetzt wird nicht gewürfelt');
    if (s.rolled[i]) no('Du hast schon gewürfelt');
    s.dice[i] = rnd.dice(s.p[i].n);
    s.rolled[i] = true;
    if (s.p.every((p, k) => !p.n || s.rolled[k])) { s.phase = 'bieten'; s.turn = s.starter; }
  },
  biete(s, i, a) {
    if (s.phase !== 'bieten') no('Jetzt wird nicht geboten');
    if (i !== s.turn) no('Du bist nicht dran');
    const cur = lastBid(s); const total = totalOf(s.p);
    if (!legalBid(null, a.n, a.v, total)) no('So viele Würfel sind nicht im Spiel');
    if (!legalBid(cur, a.n, a.v, total)) no('Dein Gebot muss höher sein');
    const z = a.z === undefined ? [] : a.z;
    if (!Array.isArray(z)) no('Ungültiger Zug');
    if (z.length) {
      if (!s.cfg.show) no('Zeigen ist ausgeschaltet');
      const d = s.dice[i];
      if (!z.every((k) => Number.isInteger(k) && k >= 0 && k < d.length) || new Set(z).size !== z.length) no('Ungültiger Zug');
      if (z.length >= d.length) no('Mindestens ein Würfel muss unter den Becher');
      s.shown[i].push(...z.map((k) => d[k]));
      s.dice[i] = d.filter((_, k) => !z.includes(k));
    }
    s.bids.push({ seat: i, n: a.n, v: a.v, z: z.length });
    if (z.length) s.phase = 'nachwurf'; else s.turn = next(s, i);
  },
  zweifel(s, i, a) {
    const b = lastBid(s);
    if (s.phase !== 'bieten' || !b) no('Gerade gibt es nichts anzuzweifeln');
    if (!alive(s, i)) no('Du hast keine Würfel mehr');
    if (a.k !== s.bids.length) no('Zu spät, es gibt schon ein neues Gebot');
    if (i === b.seat) no('Das ist dein eigenes Gebot');
    if (s.cfg.doubt === 'naechster' && i !== s.turn) no('Zweifeln darf nur, wer dran ist');
    resolve(s, i);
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
const list = (a, ok, max = 200) => Array.isArray(a) && a.length <= max && a.every(ok);
const die = (x) => int(x, 1, 6);
function valid(v) {
  if (!v || typeof v !== 'object' || !list(v.p, (p) => p && typeof p.name === 'string' && int(p.n, 0, 6) && int(p.wins, 0, 1e6) && list(p.shown, die, 6), 8) || v.p.length < 2) return false;
  const N = v.p.length;
  const seat = (i) => int(i, 0, N - 1); const seatOr = (i) => i === null || seat(i);
  const r = v.res;
  return ['wurf', 'bieten', 'nachwurf', 'offen', 'ende'].includes(v.phase) && int(v.round, 1, 1e6) && seatOr(v.me) && seatOr(v.turn) && seatOr(v.host)
    && list(v.my, die, 6) && list(v.rolled, (x) => typeof x === 'boolean', N) && v.rolled.length === N && int(v.total, 0, 48)
    && list(v.bids, (b) => b && seat(b.seat) && int(b.n, 1, 48) && die(b.v) && int(b.z, 0, 6)) && list(v.ready, seat, N) && list(v.need, seat, N)
    && (v.dice === null || (list(v.dice, (d) => list(d, die, 6), N) && v.dice.length === N))
    && (v.places === null || (list(v.places, (x) => int(x, 1, N), N) && v.places.length === N))
    && (!['bieten', 'nachwurf'].includes(v.phase) || v.turn !== null) && (v.phase !== 'ende' || v.places !== null)
    && (v.phase !== 'offen' || (!!r && v.dice !== null && seat(r.bidder) && seat(r.doubter) && seat(r.right) && int(r.n, 1, 48) && die(r.v) && int(r.count, 0, 48) && list(r.loss, (x) => int(x, 0, 6), N) && r.loss.length === N))
    && !!v.cfg && typeof v.cfg === 'object';
}

// ---------- Für partie.js ----------
// host: Gerät des Spielleiters, nur er startet nach dem Ende neu.
export const rulesFor = (host) => ({
  create({ players, cfg, rnd }) {
    const at = players.findIndex((p) => p.id === host);
    const s = { cfg: normalize(cfg), host: at < 0 ? null : at, p: players.map((p) => ({ name: String(p.name), bot: !!p.bot, n: 0, out: 0, wins: 0 })), need: [] };
    newGame(s, rnd.int(players.length));
    return s;
  },
  act(s, seat, a, rnd) {
    if (!Object.prototype.hasOwnProperty.call(acts, a.t) || (seat < 0 && a.t !== 'weiter')) no('Ungültiger Zug');
    acts[a.t](s, seat, a, rnd);
  },
  view(s, seat) {
    const has = seat !== null && !!s.p[seat];
    const open = s.phase === 'offen';
    return {
      me: has ? seat : null, host: s.host, cfg: s.cfg, phase: s.phase, round: s.round, turn: s.turn,
      p: s.p.map((p, i) => ({ name: p.name, bot: p.bot, n: p.n, wins: p.wins, shown: s.shown[i] })),
      my: has ? s.dice[seat] : [], rolled: s.rolled, total: open ? sum(s.dice.map((d, i) => d.length + s.shown[i].length)) : totalOf(s.p), // beim Aufdecken noch die Zahl vor dem Verlust
      bids: s.bids,
      dice: open ? s.dice : null, res: s.res, ready: s.ready, need: s.need, places: s.phase === 'ende' ? places(s) : null,
    };
  },
  turn: (s) => (s.phase === 'wurf' ? s.p.map((_, i) => i).filter((i) => alive(s, i) && !s.rolled[i]) : s.turn === null ? [] : [s.turn]),
  over: (s) => s.phase === 'ende',
  auto: (s) => (s.phase === 'offen' ? { ms: Math.max(400, s.until - Date.now()), a: { t: 'weiter' } } : null),
  free: (a) => a.t === 'zweifel', // gilt auch außer der Reihe; ob das Gebot noch steht, prüft a.k
  situation: (s) => [s.round, s.phase, s.turn, s.bids.length],
  clock: (s) => s.cfg.time,
  valid,
});
