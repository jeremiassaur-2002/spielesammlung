// Noch ein Wurf in der gemeinsamen Partie (../partie.js): Was der Spielleiter prüft, was alle sehen, was von selbst
// geschieht. Geheimes gibt es in diesem Spiel nicht, deshalb bekommt jeder dieselbe Sicht.
import { createGame, applyAction, LANES, LEN } from './engine.js';
import { RuleError } from '../partie.js';
import { botAction } from './bots.js';
import { normalize } from './config.js';

// Tempo am Tisch in ms. Darin steckt jeweils die Zeit, die die Würfel zum Rollen brauchen.
const PACE = { start: 1000, pick: 2100, chosen: 1000, bust: 3200 };
const TIRED = 2; // So viele Sekunden bekommt noch, wessen Zugzeit in diesem Zug schon einmal abgelaufen ist.

// Nur bekannte Felder mit bekannten Typen kommen aus dem Netz in die Regeln.
const TYPES = new Set(['roll', 'sel', 'camp', 'neu']);
export function cleanAction(a) {
  if (!TYPES.has(a.t)) return null;
  const out = { t: a.t };
  if (Number.isInteger(a.step)) out.step = a.step;
  if (Number.isInteger(a.sel) && a.sel >= 0 && a.sel < 6) out.sel = a.sel;
  if (a.pc === true) out.pc = true; // ein Computer hat für diesen Menschen gezogen
  return out;
}

const fresh = (players, cfg, rnd) => createGame({ players, cfg, first: rnd.int(players.length) });

// host: Gerät des Spielleiters. Nur er darf eine neue Partie starten.
export const rulesFor = (host) => ({
  create({ players, cfg, rnd }) {
    return { ...fresh(players, normalize(cfg), rnd), host: players.findIndex((p) => p.id === host), tired: false };
  },
  act(s, seat, raw, rnd) {
    if (seat < 0) { Object.assign(s, applyAction(s, { t: 'next' }), { tired: false }); return; }
    const a = cleanAction(raw);
    if (!a) throw new RuleError('Unbekannter Zug');
    if (a.t === 'neu') {
      if (s.phase !== 'end' || seat !== s.host) throw new RuleError('Das kann nur der Spielleiter nach der Partie');
      Object.assign(s, fresh(s.players, s.cfg, rnd), { step: s.step + 1, evn: s.evn, tired: false });
      return;
    }
    const { turn } = s;
    Object.assign(s, applyAction(s, { ...a, seat }, () => rnd.dice(4)));
    s.tired = s.turn === turn && a.pc === true;
  },
  view: (s) => ({
    step: s.step, cfg: s.cfg, n: s.n, host: s.host,
    // Dass ein Computer eine Sonderstufe hat, erfährt am Tisch niemand.
    players: s.players.map((p) => ({ name: p.name, bot: !!p.bot, ...(p.bot && ['leicht', 'mittel', 'schwer'].includes(p.lvl) ? { lvl: p.lvl } : {}) })),
    turn: s.turn, phase: s.phase, dice: s.dice, options: s.options, sel: s.sel, climbers: s.climbers, rolls: s.rolls,
    camps: s.camps, peaks: s.peaks, winners: s.winners, stats: s.stats, ev: s.ev,
  }),
  valid: looksRight,
  turn: (s) => (s.phase === 'start' || s.phase === 'pick' ? [s.turn] : []),
  over: (s) => s.phase === 'end',
  auto: (s) => (s.phase === 'bust' ? { ms: PACE.bust, a: { t: 'next' } } : null),
  // Eine Auswahl allein macht nichts ungültig und verlängert auch die Zugzeit nicht.
  situation: (s) => [s.step],
  clock: (s) => (s.cfg.timer && s.tired ? TIRED : s.cfg.timer),
  // Erst die Wahl zeigen, dann weiterwürfeln oder Lager aufschlagen, damit alle mitkommen.
  bot(v, lvl, rnd) {
    const rand = () => rnd.int(65536) / 65536;
    const pc = v.players[v.turn].bot ? {} : { pc: true };
    if (v.phase === 'pick' && v.sel !== null) return { ...botAction({ ...v, options: [v.options[v.sel]] }, lvl, rand), sel: v.sel, step: v.step, ...pc };
    const a = botAction(v, lvl, rand);
    return { t: v.phase === 'pick' ? 'sel' : a.t, ...(v.phase === 'pick' ? { sel: a.sel } : {}), step: v.step, ...pc };
  },
  safe: (v) => (v.phase === 'start' ? { t: 'roll', step: v.step } : { t: 'camp', step: v.step, sel: v.sel === null ? 0 : v.sel }),
  think: (s) => PACE[s.phase === 'start' ? 'start' : s.sel === null || s.options.length === 1 ? 'pick' : 'chosen'] * (s.n > 4 ? 0.8 : 1),
});

const int = Number.isInteger;
const all = (a, n, fn) => Array.isArray(a) && (n === null || a.length === n) && a.every(fn);
const own = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const lane = (l) => int(l) && l >= 2 && l <= 12;
const diceOk = (d) => all(d, 4, (x) => int(x) && x >= 1 && x <= 6);
// Prüft einen Stand, bevor der Tisch ihn zeichnet: Zahlen dort, wo Zahlen hingehören, und nichts außerhalb des Bergs.
export function looksRight(v) {
  if (!own(v) || !own(v.cfg) || !int(v.n) || v.n < 2 || v.n > 6) return false;
  const seat = (i) => int(i) && i >= 0 && i < v.n;
  return int(v.step) && int(v.rolls) && seat(v.host) && seat(v.turn) && ['start', 'pick', 'bust', 'end'].includes(v.phase)
    && all(v.players, v.n, (p) => own(p) && typeof p.name === 'string' && (p.lvl === undefined || typeof p.lvl === 'string'))
    && all(v.camps, v.n, (c) => own(c) && LANES.every((l) => int(c[l]) && c[l] >= 0 && c[l] <= LEN[l]))
    && own(v.peaks) && LANES.every((l) => v.peaks[l] === null || seat(v.peaks[l]))
    && own(v.climbers) && Object.keys(v.climbers).length <= 3 && Object.entries(v.climbers).every(([l, h]) => lane(+l) && int(h) && h >= 1 && h <= LEN[l])
    && (v.dice === null || diceOk(v.dice)) && (v.phase === 'start' || v.phase === 'end' || diceOk(v.dice))
    && all(v.options, null, (o) => own(o) && int(o.pair) && o.pair >= 0 && o.pair < 3 && all(o.lanes, null, lane) && o.lanes.length >= 1 && o.lanes.length <= 2) && v.options.length <= 6
    && (v.sel === null || (int(v.sel) && v.sel >= 0 && v.sel < v.options.length)) && (v.phase === 'end' ? all(v.winners, null, seat) : v.winners === null)
    && all(v.stats, v.n, (x) => own(x) && int(x.turns) && int(x.busts) && int(x.best))
    && all(v.ev, null, (e) => own(e) && int(e.i) && typeof e.e === 'string' && (e.seat === undefined || seat(e.seat)) && (e.lane === undefined || lane(e.lane)) && (e.n === undefined || int(e.n))
      && (e.dice === undefined || diceOk(e.dice)) && (e.lanes === undefined || all(e.lanes, null, lane)) && (e.seats === undefined || all(e.seats, null, seat)));
}
