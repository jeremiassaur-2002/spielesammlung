// Die Spielregeln (rein, ohne Netz und Oberfläche) und ihre Anbindung an die gemeinsame Partie (../partie.js).
// Acht Würfel, sechzehn Teller von 21 bis 36. Nach jedem Wurf legt man alle Würfel einer Sorte beiseite, jede Sorte nur
// einmal im Zug. Wer aufhört, nimmt den passenden Teller aus der Kammer oder klaut ihn jemandem vom Stapel.
import { RuleError } from '../partie.js';
import { normalize } from './config.js';

export const DICE = 8;
export const WORM = 6; // Die Sechs zeigt einen Wurm. Er zählt 5, und ohne ihn gibt es keinen Teller.
export const FACES = [1, 2, 3, 4, 5, 6];
export const PLATES = Array.from({ length: 16 }, (_, i) => 21 + i);
export const worth = (face) => (face === WORM ? 5 : face);
export const wormsIn = (plate) => 1 + Math.floor((plate - 21) / 4); // 21 bis 24: 1, dann alle vier Teller einer mehr
const TIRED = 2; // So viele Sekunden bekommt noch, wessen Zugzeit in diesem Zug schon einmal abgelaufen ist.

const no = (msg) => { throw new RuleError(msg); };

// ---------- Stand auswerten (geht mit dem vollen Stand und mit der Sicht) ----------
// row[i]: 0 steht offen in der Kammer, 1 ist unter einer Haube, 2 hat jemand. kept: [[Sorte, Anzahl], …] in der Reihenfolge des Zugs.
export const isOpen = (s, plate) => s.row[plate - 21] === 0;
export const openPlates = (s) => PLATES.filter((b) => isOpen(s, b));
export const topOf = (p) => (p.pile.length ? p.pile[p.pile.length - 1] : null);
export const wormsOf = (p) => p.pile.reduce((k, b) => k + wormsIn(b), 0);
export const countOf = (dice, face) => dice.reduce((k, d) => k + (d === face ? 1 : 0), 0);
export const sumOf = (kept) => kept.reduce((k, [f, n]) => k + worth(f) * n, 0);
export const leftOf = (kept) => DICE - kept.reduce((k, [, n]) => k + n, 0);
export const hasWorm = (kept) => kept.some(([f]) => f === WORM);
// Was beiseite läge, wenn man diese Sorte nimmt.
export const withFace = (s, face) => (face === null ? s.kept : [...s.kept, [face, countOf(s.dice, face)]]);
export const freeFaces = (s) => (s.dice ? FACES.filter((f) => s.dice.includes(f) && !s.kept.some(([k]) => k === f)) : []);
export const canRoll = (kept) => leftOf(kept) > 0 && kept.length < FACES.length;

// Teller, die man mit diesen Würfeln bekäme: genau die Summe vom Stapel eines anderen, sonst der höchste passende aus
// der Kammer. Steht die Summe selbst offen in der Kammer, ist das dieselbe Regel.
export function offers(s, kept, seat = s.turn) {
  if (!hasWorm(kept)) return [];
  const sum = sumOf(kept); const out = [];
  s.p.forEach((p, i) => { if (i !== seat && topOf(p) === sum) out.push({ plate: sum, from: i }); });
  for (let b = Math.min(sum, 36); b >= 21; b--) if (isOpen(s, b)) { out.push({ plate: b, from: null }); break; }
  return out;
}
// Chance, dass der nächste Wurf mindestens eine neue Sorte bringt.
export const chanceOf = (kept) => (canRoll(kept) ? 1 - (kept.length / 6) ** leftOf(kept) : 0);
// Die meisten Würmer gewinnen, bei Gleichstand der höchste einzelne Teller. Haben alle nichts, gewinnen alle.
export function winnersOf(s) {
  const key = (p) => wormsOf(p) * 100 + Math.max(0, ...p.pile);
  const best = Math.max(...s.p.map(key));
  return s.p.flatMap((p, i) => (key(p) === best ? [i] : []));
}

// ---------- Züge ----------
// phase: start (erster Wurf), wahl (Sorte wählen, dann weiter oder nehmen), patzer (alle sehen, was schiefging), ende.
const note = (s, e) => { s.ev.push({ i: ++s.evn, ...e }); if (s.ev.length > 24) s.ev.splice(0, s.ev.length - 24); };

function newGame(s, first) {
  for (const p of s.p) Object.assign(p, { pile: [], busts: 0, steals: 0 });
  Object.assign(s, { row: PLATES.map(() => 0), turn: first, phase: 'start', dice: null, sel: null, kept: [], res: null, winners: null });
}

function choose(s, f) {
  const face = f === undefined ? s.sel : f;
  if (s.phase !== 'wahl') no('Erst würfeln');
  if (!freeFaces(s).includes(face)) no('Such dir zuerst eine Sorte aus');
  s.sel = face;
}
function keep(s) {
  const n = countOf(s.dice, s.sel);
  note(s, { e: 'weg', seat: s.turn, face: s.sel, n });
  s.kept.push([s.sel, n]);
  s.dice = null; s.sel = null;
}

function throwAll(s, rnd) {
  s.dice = rnd.dice(leftOf(s.kept)).sort((a, b) => a - b);
  s.phase = 'wahl'; s.sel = null;
  note(s, { e: 'wurf', seat: s.turn, dice: s.dice });
  const free = freeFaces(s);
  if (!free.length) { bust(s, 'doppelt'); return; }
  // Führt keine Wahl mehr weiter, ist der Zug schon jetzt verloren.
  const ends = free.map((f) => withFace(s, f));
  if (ends.every((k) => !canRoll(k) && !offers(s, k).length)) { bust(s, ends.some(hasWorm) ? 'wenig' : 'ohne'); return; }
  if (free.length === 1) [s.sel] = free;
}

function bust(s, why) {
  const p = s.p[s.turn];
  const back = topOf(p);
  p.busts++;
  if (back !== null) { p.pile.pop(); s.row[back - 21] = 0; }
  const open = openPlates(s); const top = open.length ? open[open.length - 1] : null;
  const shut = s.cfg.shut === 'immer' ? top : back !== null && top !== back ? top : null;
  if (shut !== null) s.row[shut - 21] = 1;
  s.phase = 'patzer';
  s.res = { why, back, shut };
  note(s, { e: 'patzer', seat: s.turn, why, back, shut });
}

function take(s, plate) {
  const o = offers(s, s.kept).find((x) => x.plate === plate);
  if (!o) no('Diesen Teller bekommst du damit nicht');
  const p = s.p[s.turn];
  if (o.from === null) s.row[plate - 21] = 2; else { s.p[o.from].pile.pop(); p.steals++; }
  p.pile.push(plate);
  note(s, { e: 'nimm', seat: s.turn, plate, from: o.from });
  pass(s);
}

function pass(s) {
  Object.assign(s, { dice: null, sel: null, kept: [], res: null });
  if (openPlates(s).length) { s.turn = (s.turn + 1) % s.p.length; s.phase = 'start'; return; }
  s.phase = 'ende'; s.winners = winnersOf(s);
  note(s, { e: 'ende', seats: s.winners });
}

const acts = {
  wurf(s, a, rnd) {
    if (s.phase === 'wahl') { choose(s, a.face); if (!canRoll(withFace(s, s.sel))) no('Damit kannst du nicht weiter würfeln'); keep(s); } else if (s.phase !== 'start') no('Du kannst gerade nicht würfeln');
    throwAll(s, rnd);
  },
  sel(s, a) { choose(s, a.face); },
  nimm(s, a) { choose(s, a.face); keep(s); take(s, a.plate); },
};

// Nur bekannte Felder mit bekannten Typen kommen aus dem Netz in die Regeln.
export function cleanAction(a) {
  if (!Object.hasOwn(acts, a.t) && a.t !== 'neu') return null;
  const out = { t: a.t };
  if (FACES.includes(a.face)) out.face = a.face;
  if (PLATES.includes(a.plate)) out.plate = a.plate;
  if (a.pc === true) out.pc = true; // Ein Computer hat für diesen Menschen gezogen.
  return out;
}

// ---------- Für partie.js ----------
// Geheimes gibt es in diesem Spiel nicht, deshalb bekommt jeder dieselbe Sicht. bot kommt aus bots.js.
// host: Gerät des Spielleiters, nur er startet nach dem Ende neu.
export const rulesFor = (host, bot = null) => ({
  create({ players, cfg, rnd }) {
    const s = { cfg: normalize(cfg), host: players.findIndex((p) => p.id === host), tired: false, ev: [], evn: 0, p: players.map((p) => ({ name: String(p.name), bot: !!p.bot, lvl: p.lvl })) };
    newGame(s, rnd.int(players.length));
    return s;
  },
  act(s, seat, raw, rnd) {
    if (seat < 0) { if (raw.t !== 'weiter' || s.phase !== 'patzer') no('Ungültiger Zug'); pass(s); s.tired = false; return; }
    const a = cleanAction(raw);
    if (!a) no('Unbekannter Zug');
    if (a.t === 'neu') {
      if (s.phase !== 'ende' || seat !== s.host) no('Das kann nur der Spielleiter nach der Partie');
      newGame(s, rnd.int(s.p.length)); s.tired = false;
      return;
    }
    if (seat !== s.turn || s.phase === 'patzer' || s.phase === 'ende') no('Du bist nicht dran');
    const { turn } = s;
    acts[a.t](s, a, rnd);
    s.tired = s.turn === turn && a.pc === true;
  },
  view: (s, seat) => ({
    me: seat, host: s.host, cfg: s.cfg, phase: s.phase, turn: s.turn, row: s.row, dice: s.dice, sel: s.sel, kept: s.kept, res: s.res, winners: s.winners, ev: s.ev,
    // Dass ein Computer eine Sonderstufe hat, erfährt am Tisch niemand.
    p: s.p.map((p) => ({ name: p.name, bot: p.bot, ...(p.bot && ['leicht', 'mittel', 'schwer'].includes(p.lvl) ? { lvl: p.lvl } : {}), pile: p.pile, busts: p.busts, steals: p.steals })),
  }),
  valid,
  turn: (s) => (s.phase === 'start' || s.phase === 'wahl' ? [s.turn] : []),
  over: (s) => s.phase === 'ende',
  auto: (s) => (s.phase === 'patzer' ? { ms: 3800, a: { t: 'weiter' } } : null),
  // Eine Auswahl allein macht keinen wartenden Zug ungültig und verlängert auch die Zugzeit nicht.
  situation: (s) => [s.phase, s.turn, s.kept, s.dice, s.p.map((p) => p.pile.length)],
  clock: (s) => (s.cfg.timer && s.tired ? TIRED : s.cfg.timer),
  // Erst zeigen, was beiseite kommt, dann weiterwürfeln oder nehmen, damit alle mitkommen.
  bot(v, lvl, rnd) {
    const pc = v.p[v.turn].bot ? {} : { pc: true };
    if (v.phase === 'start') return { t: 'wurf', ...pc };
    const a = bot ? bot(v, lvl, rnd) : this.safe(v);
    return v.sel === a.face ? { ...a, ...pc } : { t: 'sel', face: a.face, ...pc };
  },
  // Geht immer: die erste Sorte, mit der es weitergeht.
  safe(v) {
    if (v.phase === 'start') return { t: 'wurf' };
    for (const face of freeFaces(v)) {
      const k = withFace(v, face); const [o] = offers(v, k);
      if (o) return { t: 'nimm', face, plate: o.plate };
      if (canRoll(k)) return { t: 'wurf', face };
    }
    return { t: 'wurf', face: freeFaces(v)[0] };
  },
  think: (s) => (s.phase === 'start' ? 900 : s.sel === null || freeFaces(s).length === 1 ? 1700 : 1000) * (s.p.length > 4 ? 0.8 : 1),
});

const int = Number.isInteger;
const all = (a, n, fn) => Array.isArray(a) && (n === null || a.length === n) && a.every(fn);
const own = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
// Prüft einen Stand, bevor der Tisch ihn zeichnet: Zahlen dort, wo Zahlen hingehören, und nichts außerhalb der Kammer.
export function valid(v) {
  if (!own(v) || !own(v.cfg) || !Array.isArray(v.p) || v.p.length < 2 || v.p.length > 7) return false;
  const seat = (i) => int(i) && i >= 0 && i < v.p.length;
  const plate = (b) => PLATES.includes(b); const face = (f) => FACES.includes(f); const maybe = (fn) => (x) => x === null || fn(x);
  const dice = (d) => all(d, null, face) && d.length >= 1 && d.length <= DICE;
  const why = (w) => ['doppelt', 'wenig', 'ohne'].includes(w);
  const EV = {
    wurf: (e) => seat(e.seat) && dice(e.dice), weg: (e) => seat(e.seat) && face(e.face) && int(e.n), nimm: (e) => seat(e.seat) && plate(e.plate) && maybe(seat)(e.from),
    patzer: (e) => seat(e.seat) && why(e.why) && maybe(plate)(e.back) && maybe(plate)(e.shut), ende: (e) => all(e.seats, null, seat),
  };
  const okEv = (e) => own(e) && int(e.i) && Object.hasOwn(EV, String(e.e)) && EV[e.e](e);
  if (!(maybe(seat)(v.me) && int(v.host) && seat(v.turn) && ['start', 'wahl', 'patzer', 'ende'].includes(v.phase)
    && all(v.row, 16, (x) => x === 0 || x === 1 || x === 2)
    && all(v.p, null, (p) => own(p) && typeof p.name === 'string' && typeof p.bot === 'boolean' && (p.lvl === undefined || ['leicht', 'mittel', 'schwer'].includes(p.lvl)) && all(p.pile, null, plate) && int(p.busts) && int(p.steals))
    && all(v.kept, null, (k) => Array.isArray(k) && k.length === 2 && face(k[0]) && int(k[1]) && k[1] >= 1) && maybe(dice)(v.dice) && maybe(face)(v.sel) && all(v.ev, null, okEv))) return false;
  const left = leftOf(v.kept);
  const piles = v.p.flatMap((p) => p.pile);
  return left >= 0 && new Set(v.kept.map(([f]) => f)).size === v.kept.length && new Set(piles).size === piles.length && piles.every((b) => v.row[b - 21] === 2)
    && ((v.phase !== 'wahl' && v.phase !== 'patzer') || (v.dice !== null && v.dice.length === left)) && (v.sel === null || (v.phase === 'wahl' && freeFaces(v).includes(v.sel)))
    && (v.phase === 'patzer' ? own(v.res) && why(v.res.why) && maybe(plate)(v.res.back) && maybe(plate)(v.res.shut) : v.res === null)
    && (v.phase === 'ende' ? all(v.winners, null, seat) && v.winners.length > 0 : v.winners === null);
}
