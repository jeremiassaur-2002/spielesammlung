// Anschluss an die gemeinsame Spielleitung (src/partie.js): prüft Züge von außen und verbindet Regeln, Sicht und Computer.
import { RuleError } from '../partie.js';
import { createGame, play, next, Wrong } from './engine.js';
import { viewFor, looksRight } from './view.js';
import { botMove, safeMove } from './bots.js';
import { isCard } from './cards.js';

// Nur bekannte Felder mit bekannten Typen kommen von außen in die Regeln.
const TYPES = new Set(['draw', 'lay', 'hit', 'swap', 'drop']);
const small = (x) => Number.isInteger(x) && x >= 0 && x < 12;
export function cleanAction(a) {
  if (!a || typeof a !== 'object' || !TYPES.has(a.t)) return null;
  const out = { t: a.t };
  if (a.from === 'deck' || a.from === 'pile') out.from = a.from;
  if (a.end === 'lo' || a.end === 'hi') out.end = a.end;
  if (isCard(a.card)) out.card = a.card;
  for (const k of ['task', 'seat', 'meld', 'to']) if (small(a[k])) out[k] = a[k];
  if (Array.isArray(a.cards) && a.cards.length > 0 && a.cards.length <= 11 && a.cards.every(isCard)) out.cards = a.cards.slice();
  return out.t === 'draw' && !out.from ? null : out;
}

// host: Gerät des Spielleiters. Nur er startet die nächste Runde.
export function makeRules(host) {
  return {
    create: createGame,
    act(s, seat, a, rnd) {
      try {
        if (seat < 0) throw new RuleError('Ungültiger Zug');
        if (a.t === 'next') {
          if (s.players[seat].id !== host) throw new RuleError('Die nächste Runde startet der Spielleiter.');
          next(s, rnd);
          return;
        }
        const x = cleanAction(a);
        if (!x) throw new RuleError('Ungültiger Zug');
        play(s, seat, x, rnd);
      } catch (e) { throw e instanceof Wrong ? new RuleError(e.message) : e; }
    },
    view: viewFor,
    valid: looksRight,
    turn: (s) => (s.phase === 'play' ? [s.turn] : []),
    over: (s) => s.phase === 'end',
    situation: (s) => [s.round, s.turn, s.step],
    clock: (s) => s.cfg.timer,
    think(s, seat, rnd) {
      const busy = s.players.some((p) => !p.bot) ? 1 : 0.4;
      const last = s.ev[s.ev.length - 1];
      if (s.step === 'draw') return (900 + rnd.int(500)) * busy;
      return ((last && last.e === 'hit' ? 550 : 850) + rnd.int(500)) * busy;
    },
    bot: (v, lvl, rnd) => botMove(v, lvl, rnd),
    safe: safeMove,
  };
}
