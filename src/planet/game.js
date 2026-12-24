// Planetensiedler: Anschluss an die gemeinsame Spielleitung (src/partie.js). Hier steht, welche Felder eines fremden Zugs
// überhaupt in die Regeln kommen, wie eine Sicht aussehen muss, bevor sie gezeichnet wird, und wie Computer ticken.
import { RuleError } from '../partie.js';
import { createGame, applyAction, waiting, stir } from './engine.js';
import { viewFor } from './view.js';
import { botAction, botAnswer } from './bots.js';
import { normalize } from './config.js';
import { CARDS, GOALS, isPack } from './rules.js';

export const OFFER_MS = 10000; // so lange wartet ein Computer auf Antworten von Menschen
const WORD = 0x100000000;
const int = Number.isInteger;
const words = (rnd) => [rnd.int(WORD), rnd.int(WORD), rnd.int(WORD), rnd.int(WORD)];
const float = (rnd) => () => rnd.int(WORD) / WORD;

// ---------- Fremde Züge ----------
const TYPES = new Set(['start', 'roll', 'drop', 'storm', 'road', 'dome', 'station', 'dig', 'card', 'bank', 'offer', 'answer', 'deal', 'cancel', 'end']);
export function cleanAction(a) {
  if (!a || typeof a !== 'object' || !TYPES.has(a.t)) return null;
  const out = { t: a.t };
  for (const k of ['node', 'edge', 'cell', 'from', 'who', 'id', 'times']) if (int(a[k]) && a[k] >= 0 && a[k] < 1e9) out[k] = a[k];
  if (typeof a.card === 'string' && Object.hasOwn(CARDS, a.card)) out.card = a.card;
  if (a.yes === true) out.yes = true;
  if (isPack(a.res)) out.res = a.res.slice();
  for (const k of ['give', 'want']) { if (isPack(a[k])) out[k] = a[k].slice(); else if (int(a[k]) && a[k] >= 0 && a[k] < 5) out[k] = a[k]; }
  return out;
}

// ---------- Regeln für openPartie ----------
// host: Gerät des Spielleiters, nur es startet eine neue Partie. napping(platz): ein Mensch, dessen Zugzeit abgelaufen ist.
export function makeRules({ host = null, napping = () => false } = {}) {
  return {
    create: ({ players, cfg, rnd }) => createGame({ seed: words(rnd), players, cfg }),
    act(s, seat, raw, rnd) {
      stir(s, words(rnd));
      if (raw.t === 'again') {
        if (s.phase !== 'over' || !s.players[seat] || s.players[seat].id !== host) throw new RuleError('Das kann nur der Spielleiter nach der Partie');
        Object.assign(s, createGame({ seed: words(rnd), players: s.players, cfg: s.cfg, after: s }));
        return;
      }
      const a = cleanAction(raw);
      if (!a) throw new RuleError('Ungültiger Zug');
      Object.assign(s, applyAction(s, { ...a, seat }));
    },
    view: viewFor,
    valid: looksRight,
    turn: waiting,
    over: (s) => s.phase === 'over',
    free: (a) => a.t === 'answer',
    // Angebote, Antworten und Bauten ändern die Lage nicht, auf die sich ein Zug bezieht.
    situation: (s) => [s.phase, s.turn, s.round, s.placed, s.phase === 'over' ? s.seq : 0],
    clock: (s) => s.cfg.timer,
    bot: (v, lvl, rnd) => (napping(v.me) ? least(v, float(rnd)) : botAction(v, lvl, float(rnd))),
    safe: (v) => least(v, Math.random),
    react(s, seat, lvl, rnd) {
      if (!s.offer || seat === s.turn || s.offer.answers[seat] !== undefined) return null;
      return { ms: 500 + rnd.int(700), a: botAnswer(viewFor(s, seat), lvl, float(rnd)) };
    },
    think(s, seat, rnd) {
      if (s.offer) return s.players.some((_, i) => i !== s.turn && s.offer.answers[i] === undefined) ? OFFER_MS : 700;
      if (s.phase === 'setup') return 900 + rnd.int(300);
      if (s.phase === 'drop') return 700 + rnd.int(400);
      // Nach dem Würfeln Zeit zum Zuschauen, sonst zügig.
      const last = s.ev.length ? s.ev[s.ev.length - 1].e : '';
      return (['yield', 'roll', 'storm', 'steal', 'goal', 'dome', 'station'].includes(last) ? 1400 : 650) + rnd.int(350);
    },
  };
}
// Das Nötigste, ohne für jemanden etwas zu bauen oder zu tauschen
function least(v, rand) {
  if (v.phase === 'main') return { t: 'end' };
  if (v.phase === 'roll') return { t: 'roll' };
  return botAction(v, 'mittel', rand);
}

// ---------- Prüfung einer Sicht ----------
// Zahlen dort, wo Zahlen hingehören, und keine Verweise ins Leere.
export function looksRight(v) {
  const num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e9;
  const nat = (x) => int(x) && x >= 0 && x < 1e9;
  if (!v || typeof v !== 'object' || !nat(v.seq) || !int(v.n) || v.n < 2 || v.n > 6) return false;
  const seat = (i) => int(i) && i >= 0 && i < v.n;
  const each = (a, k, f) => Array.isArray(a) && a.length === k && a.every(f);
  const pack = (a) => isPack(a);
  const b = v.b;
  if (!b || !Array.isArray(b.nodes) || !Array.isArray(b.edges) || !Array.isArray(b.cells) || b.cells.length > 60 || b.nodes.length > 130 || b.edges.length > 200) return false;
  const N = b.nodes.length; const C = b.cells.length;
  const node = (k) => int(k) && k >= 0 && k < N; const cell = (k) => int(k) && k >= 0 && k < C;
  if (!b.nodes.every((p) => each(p, 2, num)) || !b.edges.every((e) => each(e, 2, node))) return false;
  if (!b.cells.every((c) => c && Array.isArray(c.n) && c.n.length > 2 && c.n.length < 14 && c.n.every(node) && num(c.x) && num(c.y) && int(c.res) && c.res >= -1 && c.res < 5 && int(c.num) && c.num >= 0 && c.num <= 12)) return false;
  return Array.isArray(b.rim) && b.rim.length > 0 && b.rim.every(cell) && cell(b.pole) && b.cells[b.pole].res === -1
    && each(v.own, N, (o) => o === -1 || seat(o)) && each(v.lvl, N, (l) => l === 0 || l === 1 || l === 2) && each(v.road, b.edges.length, (o) => o === -1 || seat(o))
    && cell(v.storm) && int(v.ship) && v.ship >= 0 && v.ship < b.rim.length && seat(v.turn) && seat(v.first) && nat(v.round) && nat(v.placed) && nat(v.offers) && nat(v.pile)
    && ['setup', 'roll', 'drop', 'storm', 'main', 'over'].includes(v.phase) && (v.dice === null || each(v.dice, 2, (d) => int(d) && d >= 1 && d <= 6))
    && (v.me === null || seat(v.me)) && (v.winner === null || seat(v.winner)) && each(v.rolls, 13, nat)
    && each(v.players, v.n, (p) => p && typeof p.name === 'string') && each(v.count, v.n, nat) && each(v.hands, v.n, nat)
    && each(v.res, v.n, (r) => r === null || pack(r)) && each(v.cards, v.n, (c) => c === null || (Array.isArray(c) && c.length < 60 && c.every((x) => typeof x === 'string' && Object.hasOwn(CARDS, x))))
    && (v.me === null || (!!v.res[v.me] && !!v.cards[v.me]))
    && Array.isArray(v.goals) && v.goals.length <= 7 && v.goals.every((g) => g && Object.hasOwn(GOALS, g.id) && (g.by === null || seat(g.by)))
    && each(v.stat, v.n, (x) => x && nat(x.dug) && nat(x.ship) && nat(x.robbed))
    && !!v.drop && typeof v.drop === 'object' && Object.entries(v.drop).every(([k, x]) => seat(Number(k)) && nat(x))
    && (v.offer === null || (nat(v.offer.id) && pack(v.offer.give) && pack(v.offer.want) && !!v.offer.answers && typeof v.offer.answers === 'object'
      && Object.entries(v.offer.answers).every(([k, a]) => seat(Number(k)) && (a === 0 || a === 1 || (a && pack(a.give) && pack(a.want))))))
    && Array.isArray(v.ev) && v.ev.length <= 60 && v.ev.every((e) => e && int(e.i) && typeof e.e === 'string'
      && ['seat', 'from', 'who'].every((k) => e[k] === undefined || seat(e[k])) && (e.cell === undefined || cell(e.cell)) && (e.node === undefined || node(e.node)) && (e.edge === undefined || (nat(e.edge) && e.edge < b.edges.length))
      && (e.r === undefined || (int(e.r) && e.r >= 0 && e.r < 5)) && (e.card === undefined || Object.hasOwn(CARDS, e.card)) && (e.id === undefined || Object.hasOwn(GOALS, e.id))
      && (e.cells === undefined || (Array.isArray(e.cells) && e.cells.every(cell))) && (e.got === undefined || each(e.got, v.n, pack)) && (e.dice === undefined || each(e.dice, 2, (d) => int(d) && d >= 1 && d <= 6))
      && ['give', 'want', 'get'].every((k) => e[k] === undefined || pack(e[k]) || (int(e[k]) && e[k] >= 0 && e[k] < 5)));
}
