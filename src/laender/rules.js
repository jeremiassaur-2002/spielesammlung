// Anschluss an die gemeinsame Spielleitung (src/partie.js).
import { RuleError, makeDice } from '../partie.js';
import { create, act, turn, view } from './engine.js';
import { botAction, least } from './bots.js';
import { looksRight } from './pruefen.js';

const rand = makeDice();
// host: Nur dieses Gerät startet eine neue Partie. napping(platz): ein Mensch, dessen Zugzeit abgelaufen ist.
export function rulesFor({ host = null, napping = () => false } = {}) {
  return {
    create: (o) => create(o),
    act(s, seat, a, rnd) {
      if (a.t === 'neu') {
        if (s.phase !== 'ende' || !s.players[seat] || s.players[seat].id !== host) throw new RuleError('Das kann nur der Spielleiter nach der Partie');
        const next = create({ players: s.players, cfg: s.cfg, rnd }, s);
        for (const k of Object.keys(s)) delete s[k];
        Object.assign(s, next);
        return;
      }
      act(s, seat, a, rnd);
    },
    view, turn, valid: looksRight,
    over: (s) => s.phase === 'ende',
    // Am Start verteilen alle gleichzeitig: Wer fertig ist, macht die Züge der anderen nicht ungültig.
    situation: (s) => [s.phase, s.games.reduce((a, b) => a + b, 0), s.phase === 'start' ? 0 : s.step],
    clock: (s) => (s.phase === 'start' ? s.cfg.timer * 2 : s.cfg.timer),
    bot: (v, lvl, rnd) => (napping(v.me) ? least(v, rnd) : botAction(v, lvl, rnd)),
    safe: (v) => least(v, rand),
    think(s, seat, rnd) {
      if (s.phase === 'start') return 500 + rnd.int(500);
      if (s.phase === 'abwehr') return 900;
      // Nach einem Wurf oder einer Karte Zeit zum Zuschauen, sonst zügig.
      const last = s.ev.length ? s.ev[s.ev.length - 1].e : '';
      return ({ wurf: 1900, erobert: 1900, raus: 2600, karte: 1700, zug: 1100, setzt: 1000, haelt: 2600 }[last] || 700) + rnd.int(250);
    },
  };
}
