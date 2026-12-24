// Was ein Platz sehen darf. Nur das hier verlässt das Handy des Spielleiters: die eigene Hand, sonst nur Kartenzahlen,
// der Tisch, der offene Trumpf und Ereignisse ohne fremde Karten. Wer mit dem Nachlegen schon fertig ist, bleibt geheim,
// denn daran ließe sich ablesen, wer noch passende Karten hat.
// Computerplätze (sie laufen beim Spielleiter) bekommen dazu, was ein aufmerksamer Mensch sich merken würde.
import { legalFor, stageOf, lowTrump } from './engine.js';
import { isCard, SUITS } from './cards.js';
import { normalize, handSize } from './config.js';

export function eventsFor(s, seat, since = 0) {
  return s.ev.filter((e) => e.i > since).map((e) => {
    if (e.e !== 'draw') return e;
    const { ids, ...rest } = e;
    return seat !== null && e.seat === seat ? { ...rest, ids } : rest;
  });
}

export function viewFor(s, seat) {
  const has = Number.isInteger(seat) && seat >= 0 && seat < s.n;
  const st = stageOf(s);
  return {
    seq: s.seq, tab: s.tab, bout: s.bout, cfg: s.cfg, me: has ? seat : null, n: s.n, round: s.round, dealer: s.dealer, last: s.last,
    players: s.players.map((p, i) => ({ name: p.name, bot: p.bot, ...(p.bot ? { lvl: p.lvl } : {}), count: s.hands[i].length, out: s.out[i], fools: s.fools[i] })),
    stage: st, trump: s.trump, up: s.deck.length ? s.up : null, pile: s.deck.length, gone: s.gone.length,
    att: s.att, def: s.def, origin: s.origin, taking: s.taking, limit: s.limit, table: s.table.map((p) => ({ a: p.a, by: p.by, d: p.d })),
    waiting: st === 'lead' ? [s.att] : st === 'beat' ? [s.def] : [],
    hand: has ? s.hands[seat].slice() : [], done: has ? s.done[seat] : false, legal: has ? legalFor(s, seat) : null,
    result: s.result, final: s.final, history: s.history.slice(-20), ev: eventsFor(s, has ? seat : null, Math.max(0, s.evn - 24)),
    ...(has && s.players[seat].bot ? { mem: { gone: s.gone.slice(), known: s.known.map((k) => k.slice()) } } : {}),
  };
}

// Stand, mit dem ein Computer rechnet: aufgebaut allein aus seiner Sicht. Unbekannte Karten sind −1.
export function fromView(v) {
  const mem = v.mem || { gone: [], known: v.players.map(() => []) };
  const blank = (n) => Array(Math.max(0, n)).fill(-1);
  const s = {
    v: 1, seq: 0, cfg: normalize(v.cfg), n: v.n, players: v.players.map((p, i) => ({ id: i, name: '', bot: true })), round: v.round, last: v.last, dealer: v.dealer,
    fools: v.players.map((p) => p.fools), history: [], ev: [], evn: 0, quiet: true, bout: v.bout, tab: v.tab, size: handSize(v.cfg.deck, v.n),
    hands: v.players.map((p, i) => (i === v.me ? v.hand.slice() : [...mem.known[i], ...blank(p.count - mem.known[i].length)])),
    deck: v.pile ? [v.up, ...blank(v.pile - 1)] : [], up: v.up, trump: v.trump, known: mem.known.map((k) => k.slice()), picked: [], gone: mem.gone.slice(),
    out: v.players.map((p) => p.out), phase: v.stage === 'end' ? 'end' : 'play', result: v.result, final: v.final, table: v.table.map((p) => ({ ...p })),
    att: v.att, def: v.def, origin: v.origin, limit: v.limit, taking: v.taking, done: v.players.map((p, i) => i === v.me && v.done),
  };
  if (!v.legal || !v.legal.swap) s.picked.push(lowTrump(s));
  return s;
}

// Prüft eine Sicht, bevor der Tisch sie zeichnet: nur echte Karten, Zahlen dort, wo Zahlen hingehören.
const int = Number.isInteger;
export function looksRight(v) {
  if (!v || typeof v !== 'object' || !int(v.n) || v.n < 2 || v.n > 6) return false;
  const seat = (i) => int(i) && i >= 0 && i < v.n;
  const none = (x) => x === null || x === undefined;
  const cards = (a) => Array.isArray(a) && a.length <= 52 && a.every(isCard);
  const L = v.legal;
  return ['seq', 'tab', 'bout', 'round', 'pile', 'gone', 'limit'].every((k) => int(v[k]) && v[k] >= 0)
    && Array.isArray(v.players) && v.players.length === v.n && v.players.every((p) => p && typeof p.name === 'string' && int(p.count) && p.count >= 0 && p.count <= 52 && int(p.out) && int(p.fools))
    && (v.me === null || seat(v.me)) && seat(v.att) && seat(v.def) && seat(v.origin) && (none(v.last) || seat(v.last))
    && ['lead', 'beat', 'more', 'end'].includes(v.stage) && SUITS.includes(v.trump) && (v.up === null || isCard(v.up))
    && Array.isArray(v.table) && v.table.length <= 6 && v.table.every((p) => p && isCard(p.a) && seat(p.by) && (p.d === null || isCard(p.d)))
    && Array.isArray(v.waiting) && v.waiting.every(seat) && cards(v.hand)
    && (L === null || (!!L && cards(L.lay) && int(L.room) && cards(L.shift) && !!L.beat && typeof L.beat === 'object' && Object.keys(L.beat).every((k) => isCard(Number(k)) && cards(L.beat[k]))))
    && (v.result === null || (!!v.result && (v.result.durak === null || seat(v.result.durak))))
    && Array.isArray(v.history) && v.history.every((h) => h && int(h.round) && (h.durak === null || seat(h.durak)))
    && Array.isArray(v.ev) && v.ev.every((e) => e && int(e.i) && typeof e.e === 'string' && ['seat', 'to'].every((k) => none(e[k]) || seat(e[k]))
      && ['card', 'on', 'up', 'low'].every((k) => none(e[k]) || isCard(e[k])) && ['cards', 'ids'].every((k) => none(e[k]) || cards(e[k])) && (none(e.n) || int(e.n)));
}
