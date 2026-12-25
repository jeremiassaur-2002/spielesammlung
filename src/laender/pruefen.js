// Prüft einen Stand, bevor der Tisch ihn zeichnet: alles an seinem Platz, Zahlen in ihren Grenzen, nichts Unbekanntes.
import { N, ZONES } from './plan.js';
import { TASKS } from './auftrag.js';
import { CARDS, NONE } from './engine.js';
import { normalize } from './config.js';

const int = Number.isInteger;
const obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const list = (a, n, f) => Array.isArray(a) && (n === null || a.length === n) && a.every(f);
const nat = (max) => (x) => int(x) && x >= 0 && x <= max;
const area = nat(N - 1); const flags = nat(9999); const many = nat(1e9);
const card = (c) => typeof c === 'string' && Object.hasOwn(CARDS, c);
const task = (t) => typeof t === 'string' && Object.hasOwn(TASKS, t);
const dice = (d) => Array.isArray(d) && d.length > 0 && d.length <= 3 && d.every((x) => int(x) && x >= 1 && x <= 6);
const pairs = (p) => list(p, null, (x) => list(x, 2, int) && area(x[0]) && flags(x[1])) && p.length <= N;
const PHASES = ['start', 'setz', 'angriff', 'abwehr', 'zieh', 'umzug', 'ende'];

// Was ein Eintrag im Verlauf enthalten muss, damit daraus ein Satz werden kann
const EVENT = {
  neu: () => true, los: () => true, zug: (e) => flags(e.n) && list(e.zones, null, nat(ZONES.length - 1)),
  setzt: (e) => pairs(e.put) && e.put.length > 0, greift: (e) => area(e.from) && area(e.to) && dice(e.a),
  wurf: (e, seat) => area(e.from) && area(e.to) && (seat(e.foe) || e.foe === NONE) && dice(e.a) && dice(e.d) && flags(e.x) && flags(e.y) && many(e.n),
  erobert: (e) => area(e.a), 'zieht nach': (e) => area(e.from) && area(e.to) && flags(e.n), umzug: (e) => area(e.from) && area(e.to) && flags(e.n),
  raus: (e, seat) => seat(e.by) && nat(200)(e.n), zieht: (e) => e.card === null || card(e.card), voll: () => true,
  karte: (e) => card(e.card) && ({ hilfe: () => area(e.a), nebel: () => area(e.a), wind: () => true, ballon: () => area(e.from) && area(e.to), ueber: () => area(e.from) && area(e.to) && flags(e.n), wagen: () => area(e.from) && area(e.to) && flags(e.n) })[e.card](),
  haelt: (e) => task(e.task), verpasst: (e) => task(e.task), ende: () => true,
};

export function looksRight(v) {
  if (!obj(v) || !int(v.n) || v.n < 2 || v.n > 6 || !obj(v.cfg)) return false;
  const seat = (i) => int(i) && i >= 0 && i < v.n;
  const cfg = normalize(v.cfg);
  if (Object.keys(cfg).some((k) => cfg[k] !== v.cfg[k])) return false;
  const pair = (o) => obj(o) && area(o.from) && area(o.to);
  return PHASES.includes(v.phase) && (v.me === null || seat(v.me)) && seat(v.turn) && seat(v.first) && many(v.round) && v.round > 0 && many(v.step) && flags(v.pool)
    && list(v.players, v.n, (p) => obj(p) && typeof p.name === 'string' && typeof p.bot === 'boolean' && (p.lvl === undefined || typeof p.lvl === 'string'))
    && list(v.own, N, (o) => o === NONE || seat(o)) && list(v.fl, N, flags)
    && list(v.task, v.n, (t) => t === null || task(t)) && list(v.hand, v.n, (h) => h === null || (list(h, null, card) && h.length <= 60)) && list(v.cards, v.n, nat(60))
    && (v.me === null || (Array.isArray(v.hand[v.me]) && (v.cfg.ziel !== 'auftrag' || v.task[v.me] !== null)))
    && list(v.rest, v.n, flags) && list(v.ready, v.n, (x) => typeof x === 'boolean') && list(v.put, v.n, (p) => p === null || pairs(p))
    && (v.fight === null || (pair(v.fight) && dice(v.fight.a))) && (v.phase !== 'abwehr' || (v.fight !== null && seat(v.own[v.fight.to])))
    && (v.take === null || (pair(v.take) && flags(v.take.min) && flags(v.take.max) && v.take.min <= v.take.max)) && (v.phase !== 'zieh' || v.take !== null)
    && (v.ballon === null || pair(v.ballon)) && typeof v.wind === 'boolean' && typeof v.won === 'boolean'
    && list(v.nebel, null, (x) => obj(x) && area(x.a) && seat(x.by)) && v.nebel.length <= N && list(v.out, null, seat) && v.out.length < v.n
    && (v.claim === null || (obj(v.claim) && seat(v.claim.seat) && task(v.claim.task)))
    && (v.phase === 'ende' ? list(v.winners, null, seat) && v.winners.length > 0 && ['auftrag', 'allein', 'runden'].includes(v.why) && (v.why !== 'auftrag' || v.task[v.winners[0]] !== null) : v.winners === null)
    && list(v.stat, v.n, (x) => obj(x) && many(x.won) && many(x.lost) && many(x.beat)) && list(v.games, v.n, many)
    && Array.isArray(v.ev) && v.ev.length <= 60 && v.ev.every((e) => obj(e) && many(e.i) && seat(e.seat) && typeof e.e === 'string' && Object.hasOwn(EVENT, e.e) && EVENT[e.e](e, seat));
}
