// Durak für die gemeinsame Spielleitung (src/partie.js): prüft Züge von außen und verbindet Regeln, Sicht und Computer.
import { RuleError } from '../partie.js';
import { createGame, applyMut, waiting, stageOf, layable } from './engine.js';
import { viewFor, looksRight, fromView } from './view.js';
import { botThink } from './bots.js';
import { isCard } from './cards.js';

// Nur bekannte Felder mit bekannten Typen kommen von außen in die Regeln.
const TYPES = new Set(['lay', 'beat', 'shift', 'take', 'done', 'swap']);
export function cleanAction(a) {
  if (!a || typeof a !== 'object' || !TYPES.has(a.t)) return null;
  const out = { t: a.t };
  if (isCard(a.card)) out.card = a.card;
  if (isCard(a.on)) out.on = a.on;
  if (Array.isArray(a.cards) && a.cards.length <= 6 && a.cards.every(isCard)) out.cards = a.cards.slice();
  return out;
}
const seedOf = (rnd) => Array.from({ length: 8 }, () => rnd.int(4294967296));
const human = (s, i) => !s.players[i].bot;
// Menschen, die beim Nachlegen nichts Passendes haben. Sie müssen nichts tippen.
const idle = (s) => (stageOf(s) === 'more' ? waiting(s).filter((i) => human(s, i) && !layable(s, i).length) : []);

// host: Gerät des Spielleiters. Nur er startet die nächste Runde. budgetMs: Rechenzeit je Zug auf „Schwer“.
export function makeRules(host, { budgetMs = 350 } = {}) {
  return {
    create: ({ players, cfg, rnd }) => createGame({ seed: seedOf(rnd), players, cfg }),
    act(s, seat, a, rnd) {
      if (seat === -1) {
        if (a.t !== 'idle') throw new RuleError('Ungültiger Zug');
        for (const i of idle(s)) if (stageOf(s) === 'more' && waiting(s).includes(i)) applyMut(s, { t: 'done', seat: i });
        return;
      }
      if (a.t === 'next') {
        if (s.players[seat].id !== host) throw new RuleError('Die nächste Runde startet der Spielleiter.');
        applyMut(s, { t: 'next', seed: seedOf(rnd) });
        return;
      }
      const x = cleanAction(a);
      if (!x) throw new RuleError('Ungültiger Zug');
      // „Fertig“ gilt nur für den Tisch, den man gesehen hat. Sonst verpasst man neue Werte zum Nachlegen.
      if (x.t === 'done' && a.tab !== s.tab) throw new RuleError('Es ist gerade etwas dazugekommen.');
      applyMut(s, { ...x, seat });
    },
    view: (s, seat) => viewFor(s, seat),
    valid: looksRight,
    turn: waiting,
    over: (s) => s.phase === 'end',
    situation: (s) => [s.round, s.bout],
    clock: (s) => s.cfg.timer,
    // Die Pause ist jedes Mal anders lang und verrät deshalb nichts über die Hand.
    auto: (s) => (idle(s).length ? { ms: 900 + Math.random() * 1300, a: { t: 'idle' } } : null),
    think(s, seat, rnd) {
      const st = stageOf(s);
      const quick = s.players.some((p, i) => human(s, i) && !s.out[i]) ? 1 : 0.4; // Nur noch Computer dabei: zügig zu Ende.
      if (st !== 'more') return ((st === 'lead' ? 1100 : 750) + rnd.int(600)) * quick;
      // Der Angreifer legt zuerst nach, wenn er ein Mensch ist. Danach sagen die Computer schnell hintereinander Bescheid.
      if (s.done.some((d, i) => d && !human(s, i))) return (200 + rnd.int(300)) * quick;
      return ((human(s, s.att) && !s.done[s.att] && waiting(s).includes(s.att) ? 2400 : 700) + rnd.int(700)) * quick;
    },
    async bot(v, lvl, rnd, { stop } = {}) {
      const { seat, ...a } = await botThink(fromView(v), v.me, lvl, { budgetMs, stop, rand: () => rnd.int(4294967296) / 4294967296 });
      return { ...a, tab: v.tab };
    },
    safe: (v) => (v.stage === 'lead' ? { t: 'lay', cards: [v.hand[0]] } : v.stage === 'beat' ? { t: 'take' } : { t: 'done', tab: v.tab }),
  };
}
