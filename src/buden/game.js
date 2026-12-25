// Budenbesitzer: Anschluss an die gemeinsame Spielleitung (src/partie.js). Hier steht, welche Felder eines fremden Zugs
// überhaupt in die Regeln kommen, wie eine Sicht aussehen muss, bevor sie gezeichnet wird, und wie Computer ticken.
import { RuleError } from '../partie.js';
import { createGame, act, waiting } from './engine.js';
import { viewFor } from './view.js';
import { botAction, botAnswer, least } from './bots.js';
import { normalize } from './config.js';
import { CARDS } from './cards.js';
import { SIZE, GROUPS, FIELDS, OWNABLE } from './plan.js';

const int = Number.isInteger;
const nat = (x) => int(x) && x >= 0 && x < 1e7;
const TICK = 20000;

// ---------- Fremde Züge ----------
const TYPES = new Set(['roll', 'buy', 'pass', 'ticket', 'lot', 'ok', 'ride', 'build', 'sell', 'pawn', 'redeem', 'offer', 'answer', 'counter', 'cancel', 'bid', 'broke', 'end']);
export function cleanAction(a) {
  if (!a || typeof a !== 'object' || !TYPES.has(a.t)) return null;
  const out = { t: a.t };
  for (const k of ['f', 'n', 'i', 'id', 'to', 'gm', 'rm']) if (nat(a[k])) out[k] = a[k];
  for (const k of ['use', 'go', 'yes']) if (a[k] === true) out[k] = true;
  for (const k of ['give', 'get']) if (Array.isArray(a[k]) && a[k].length <= OWNABLE.length && a[k].every(nat)) out[k] = a[k].slice();
  return out;
}

// ---------- Regeln für openPartie ----------
// host: Gerät des Spielleiters, nur es startet eine neue Partie. napping(platz): ein Mensch, dessen Zugzeit abgelaufen ist.
export function makeRules({ host = null, napping = () => false, now = () => Date.now() } = {}) {
  return {
    create: ({ players, cfg, rnd }) => createGame({ players, cfg: normalize(cfg), rnd, now: now() }),
    act(s, seat, raw, rnd) {
      if (seat === -1) { act(s, -1, { t: raw.t }, rnd, now()); return; }
      if (raw.t === 'again') {
        if (s.phase !== 'over' || !s.players[seat] || s.players[seat].id !== host) throw new RuleError('Das kann nur der Spielleiter nach der Partie');
        const next = createGame({ players: s.players, cfg: s.cfg, rnd, now: now(), after: s });
        for (const k of Object.keys(s)) delete s[k];
        Object.assign(s, next);
        return;
      }
      const a = cleanAction(raw);
      if (!a || seat === null) throw new RuleError('Ungültiger Zug');
      act(s, seat, a, rnd, now());
    },
    view: (s, seat) => viewFor(s, seat, now()),
    valid: looksRight,
    turn: waiting,
    over: (s) => s.phase === 'over',
    // Gebote der anderen und die Uhr ändern die Lage nicht, auf die sich ein Zug bezieht.
    situation: (s) => [s.phase, s.turn, s.moves, s.offer ? s.offer.id : 0, s.auction ? [s.auction.f, s.auction.open ? s.auction.bids : 0] : 0, s.first],
    clock: (s) => s.cfg.timer,
    auto: (s) => (s.left && s.phase !== 'over' ? { ms: Math.min(TICK, s.left + 50), a: { t: 'tick' } } : null),
    bot: (v, lvl, rnd) => (napping(v.me) ? least(v) : botAction(v, lvl, rnd)),
    safe: least,
    think(s, seat, rnd) {
      const more = rnd.int(350);
      if (s.offer) return 1300 + more;
      if (s.phase === 'auction') return (s.auction.open ? 700 : 900) + rnd.int(s.auction.open ? 500 : 1200);
      // Erst sollen alle Wurf, Weg und Folgen gesehen haben (ui.js spielt das nacheinander ab).
      const tail = s.ev.slice(-7).map((e) => e.e); const last = tail[tail.length - 1]; const walk = tail.lastIndexOf('roll');
      const fresh = walk >= 0 && !tail.slice(walk).some((e) => ['buy', 'pass', 'sold', 'lot', 'free', 'ride', 'build', 'pawn', 'sell', 'redeem', 'turn'].includes(e));
      if (s.phase === 'card') return 4800 + more;
      if (fresh) return 2600 + more;
      if (s.phase === 'roll') return (last === 'turn' || last === 'again' ? 900 : 600) + more;
      if (['main', 'ride'].includes(s.phase) && ['pay', 'get', 'effect', 'taxed', 'sold', 'lot', 'mirror', 'ride', 'move'].includes(last)) return 1900 + more;
      return 850 + more;
    },
  };
}
export { botAnswer };

// ---------- Prüfung einer Sicht ----------
// Zahlen dort, wo Zahlen hingehören, und keine Verweise ins Leere.
const PHASES = ['roll', 'buy', 'auction', 'lots', 'ticket', 'debt', 'ride', 'main', 'card', 'over'];
export function looksRight(v) {
  if (!v || typeof v !== 'object' || !int(v.n) || v.n < 2 || v.n > 6 || !v.cfg || typeof v.cfg !== 'object') return false;
  const seat = (i) => int(i) && i >= 0 && i < v.n;
  const each = (a, k, f) => Array.isArray(a) && a.length === k && a.every(f);
  const bool = (x) => typeof x === 'boolean';
  const field = (f) => int(f) && f >= 0 && f < SIZE;
  const stall = (f) => OWNABLE.includes(f);
  const stalls = (l) => Array.isArray(l) && l.length <= OWNABLE.length && l.every(stall);
  const die = (d) => int(d) && d >= 1 && d <= 6;
  const effect = (e) => ['regen', 'ausfall', 'andrang', 'motto'].includes(e.k) && (e.k !== 'motto' || Object.hasOwn(GROUPS, e.g));
  const event = (e) => e && int(e.i) && typeof e.e === 'string' && (e.seat === undefined || (int(e.seat) && e.seat >= -1 && e.seat < v.n)) && (e.to === undefined || (int(e.to) && e.to >= -2 && e.to < SIZE))
    && (e.from === undefined || field(e.from)) && (e.f === undefined || stall(e.f)) && (e.n === undefined || nat(e.n)) && (e.l === undefined || (nat(e.l) && e.l <= 4)) && (e.dice === undefined || each(e.dice, 2, die)) && (e.d === undefined || die(e.d))
    && (e.card === undefined || Object.hasOwn(CARDS, e.card)) && (e.bids === undefined || each(e.bids, v.n, nat)) && (e.lots === undefined || (each(e.lots, 3, nat) && [0, 1, 2].includes(e.pick)))
    && ['give', 'get'].every((k) => e[k] === undefined || stalls(e[k])) && ['gm', 'rm'].every((k) => e[k] === undefined || nat(e[k])) && (e.e !== 'effect' || effect(e)) && (e.e !== 'calm' || typeof e.k === 'string');
  return PHASES.includes(v.phase) && seat(v.turn) && seat(v.first) && nat(v.round) && nat(v.moves) && (v.me === null || seat(v.me)) && (v.winner === null || seat(v.winner))
    && each(v.players, v.n, (p) => p && typeof p.name === 'string') && each(v.cash, v.n, nat) && each(v.pos, v.n, field)
    && ['out', 'back', 'skip'].every((k) => each(v[k], v.n, bool)) && ['tickets', 'vouchers'].every((k) => each(v[k], v.n, nat))
    && each(v.own, SIZE, (o) => o === -1 || seat(o)) && v.own.every((o, f) => o < 0 || !!FIELDS[f].price) && each(v.lvl, SIZE, (l) => int(l) && l >= 0 && l <= 4) && each(v.pawn, SIZE, bool)
    && (v.dice === null || each(v.dice, 2, die)) && (v.card === null || Object.hasOwn(CARDS, v.card)) && (v.effect === null || (v.effect && effect(v.effect) && seat(v.effect.by)))
    && nat(v.hat) && nat(v.offers) && (v.left === null || (typeof v.left === 'number' && v.left >= 0 && v.left < 1e8))
    && (v.debt === null || (v.debt && nat(v.debt.n) && int(v.debt.to) && v.debt.to >= -2 && v.debt.to < v.n)) && (v.phase !== 'debt' || !!v.debt) && (v.phase !== 'card' || !!v.card)
    && (v.auction === null || (v.auction && stall(v.auction.f) && (v.auction.open ? each(v.auction.bids, v.n, nat) && each(v.auction.in, v.n, bool) && seat(v.auction.turn) && (v.auction.by === -1 || seat(v.auction.by)) : each(v.auction.done, v.n, bool) && (v.auction.mine === null || nat(v.auction.mine))))) && (v.phase !== 'auction' || !!v.auction)
    && (v.offer === null || (v.offer && nat(v.offer.id) && seat(v.offer.from) && seat(v.offer.to) && nat(v.offer.depth) && stalls(v.offer.give) && stalls(v.offer.get) && nat(v.offer.gm) && nat(v.offer.rm)))
    && each(v.stat, v.n, (x) => x && nat(x.earned) && nat(x.paid) && nat(x.laps) && nat(x.best)) && Array.isArray(v.ev) && v.ev.length <= 60 && v.ev.every(event);
}
