// Was ein Platz sehen darf. Nur das hier verlässt das Handy des Spielleiters: die eigene Hand, sonst Kartenzahlen, die
// oberste Karte der Ablage, die Auslagen und Ereignisse ohne verdeckt gezogene Karten.
// Computerplätze (sie laufen beim Spielleiter) bekommen dazu, was ein aufmerksamer Mensch sich merken würde.
import { isCard, isJoker, isSkip } from './cards.js';
import { goals, floorOf } from './engine.js';
import { TASKS } from './tasks.js';

export function viewFor(s, seat) {
  const has = Number.isInteger(seat) && seat >= 0 && seat < s.n;
  return {
    cfg: s.cfg, me: has ? seat : null, n: s.n, round: s.round, dealer: s.dealer, turn: s.turn, step: s.step, phase: s.phase,
    players: s.players.map((p, i) => ({ name: p.name, bot: p.bot, ...(p.bot ? { lvl: p.lvl } : {}), count: s.hands[i].length, points: s.points[i], floor: floorOf(s, i), done: s.done[i].slice(), skip: s.skip[i] })),
    laid: s.laid, deck: s.deck.length, top: s.pile.length ? s.pile[s.pile.length - 1] : null, pile: s.pile.length,
    hand: has ? s.hands[seat].slice() : [], drawn: has && s.turn === seat ? s.drawn : null, goals: has ? goals(s, seat) : [],
    out: s.out, final: s.final, winners: s.winners, history: s.history.slice(-10), ev: s.ev.slice(-24),
    ...(has && s.players[seat].bot ? { mem: { pile: s.pile.slice(), known: s.known.map((k) => k.slice()) } } : {}),
  };
}

// Prüft eine Sicht, bevor der Tisch sie zeichnet.
const int = Number.isInteger;
export function looksRight(v) {
  if (!v || typeof v !== 'object' || !int(v.n) || v.n < 2 || v.n > 6 || !v.cfg || typeof v.cfg !== 'object') return false;
  const seat = (i) => int(i) && i >= 0 && i < v.n;
  const none = (x) => x === null || x === undefined;
  const cards = (a, max = 108) => Array.isArray(a) && a.length <= max && a.every(isCard);
  const task = (t) => int(t) && t >= 0 && t < TASKS.length;
  const tasks = (a) => Array.isArray(a) && a.length <= TASKS.length && a.every(task);
  const num = (x) => int(x) && x >= 0;
  const meld = (m) => m && cards(m.cards, 40) && m.cards.length > 0 && !m.cards.some(isSkip) && !m.cards.every(isJoker)
    && ((m.k === 'set' && int(m.num) && m.num > 0 && m.num <= 12) || (m.k === 'color' && int(m.color) && m.color >= 0 && m.color < 4) || (m.k === 'run' && int(m.from) && m.from > 0 && m.from + m.cards.length <= 13));
  return ['round', 'deck', 'pile'].every((k) => num(v[k])) && seat(v.turn) && seat(v.dealer) && (v.me === null || seat(v.me)) && ['draw', 'play', 'end'].includes(v.step) && ['play', 'end'].includes(v.phase)
    && [10, 7, 5].includes(v.cfg.length) && Array.isArray(v.players) && v.players.length === v.n && v.players.every((p) => p && typeof p.name === 'string' && num(p.count) && num(p.points) && num(p.floor) && p.floor >= 1 && p.floor <= 10 && tasks(p.done))
    && Array.isArray(v.laid) && v.laid.length === v.n && v.laid.every((l) => l === null || (l && task(l.task) && Array.isArray(l.melds) && l.melds.length > 0 && l.melds.length < 3 && l.melds.every(meld)))
    && (v.top === null || isCard(v.top)) && cards(v.hand) && (none(v.drawn) || isCard(v.drawn)) && tasks(v.goals) && (none(v.out) || seat(v.out)) && Array.isArray(v.winners) && v.winners.every(seat)
    && Array.isArray(v.history) && v.history.every((h) => h && num(h.round) && seat(h.out) && Array.isArray(h.got) && h.got.length === v.n && h.got.every(num) && Array.isArray(h.up) && h.up.length === v.n)
    && Array.isArray(v.ev) && v.ev.length <= 40 && v.ev.every((e) => e && int(e.i) && typeof e.e === 'string' && ['seat', 'at', 'to'].every((k) => none(e[k]) || seat(e[k])) && ['card', 'got'].every((k) => none(e[k]) || isCard(e[k])) && (none(e.cards) || cards(e.cards, 40)) && (none(e.task) || task(e.task)) && (none(e.meld) || e.meld === 0 || e.meld === 1));
}
