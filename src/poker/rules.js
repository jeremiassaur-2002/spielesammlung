// Texas Hold’em ohne Obergrenze, nur mit Spielchips. Reine Regeln: kein Bildschirm, kein Netz.
// Regelquelle: https://www.pokertda.com/view-poker-tda-rules/ (kleine All-ins, übrige Chips beim Teilen, Einsätze zu zweit)
import { RuleError } from '../partie.js';
import { makeDeck, isCard } from '../deck.js';
import { normalize, BLINDS, levelOf, UNIT } from './config.js';
import { scoreOf } from './eval.js';
import { uncalled, makePots, payout } from './pots.js';
import { decide } from './bots.js';

const no = (text) => { throw new RuleError(text); };
const seats = (s) => Array.from({ length: s.n }, (_, i) => i);
const live = (s) => seats(s).filter((i) => s.chips[i] > 0);
export const inHand = (s) => seats(s).filter((i) => !s.folded[i]);
const canAct = (s, i) => !s.folded[i] && s.chips[i] > 0;
// Nächster bzw. voriger Platz ab i (ohne i selbst), für den f gilt.
const after = (s, i, f) => { for (let k = 1; k <= s.n; k++) { const j = (i + k) % s.n; if (f(j)) return j; } return -1; };
const before = (s, i, f) => { for (let k = 1; k <= s.n; k++) { const j = (i - k + s.n * 2) % s.n; if (f(j)) return j; } return -1; };

// Was Platz i noch dazulegen muss. Können alle anderen nichts mehr setzen, zählt nur, was sie wirklich gesetzt haben.
export function toCall(s, i) {
  const others = inHand(s).filter((j) => j !== i);
  const goal = others.some((j) => s.chips[j] > 0) ? s.cur : Math.max(0, ...others.map((j) => s.bet[j]));
  return Math.min(s.chips[i], Math.max(0, goal - s.bet[i]));
}
const pending = (s, i) => canAct(s, i) && (toCall(s, i) > 0 || (s.seen[i] === null && inHand(s).some((j) => j !== i && s.chips[j] > 0)));

// Was Platz i tun darf: { call, min, max }. min und max: Einsatz dieser Runde nach dem Erhöhen, null: Erhöhen geht nicht.
export function options(s, i) {
  const call = toCall(s, i); const max = s.bet[i] + s.chips[i];
  const others = inHand(s).some((j) => j !== i && s.chips[j] > 0);
  // Wer schon dran war, darf nur wieder erhöhen, wenn seitdem um einen vollen Schritt erhöht wurde.
  const open = s.seen[i] === null || s.cur - s.seen[i] >= s.raise;
  if (!others || !open || max <= s.cur) return { call, min: null, max: null };
  return { call, min: Math.min(max, s.cur + s.raise), max };
}

function put(s, i, amount) {
  const x = Math.min(amount, s.chips[i]);
  s.chips[i] -= x; s.bet[i] += x; s.put[i] += x;
  return x;
}

function deal(s, rnd) {
  const { n } = s; const on = seats(s).map((i) => s.chips[i] > 0);
  s.hand++;
  s.level = levelOf(s.hand, s.cfg.step);
  const [small, big] = BLINDS[s.level];
  // Der große Pflichteinsatz wandert immer genau einen Platz weiter, so zahlt ihn jeder gleich oft.
  s.bb = after(s, s.bb, (j) => on[j]);
  s.sb = before(s, s.bb, (j) => on[j]);
  s.dealer = live(s).length === 2 ? s.sb : before(s, s.sb, (j) => on[j]);
  const deck = rnd.shuffle(makeDeck(s.cfg.deck));
  s.cards = on.map((x) => (x ? [deck.pop(), deck.pop()] : null));
  s.deck = deck; s.board = []; s.street = 0;
  s.start = s.chips.slice();
  s.folded = on.map((x) => !x);
  s.shown = Array(n).fill(false); s.bet = Array(n).fill(0); s.put = Array(n).fill(0);
  s.seen = Array(n).fill(null); // Höhe des Einsatzes, als der Platz zuletzt dran war; null: war noch nicht dran
  s.last = Array(n).fill(null); s.acts = []; s.res = null; s.ask = []; s.ready = Array(n).fill(false);
  for (const i of live(s)) s.stat[i][0]++;
  s.phase = 'spiel'; s.k = 0;
  put(s, s.sb, small); put(s, s.bb, big);
  s.cur = big; s.raise = big;
  go(s, s.bb);
}

// Wer als Nächstes dran ist, sonst ist die Setzrunde zu Ende.
function go(s, from) {
  if (inHand(s).length === 1) { win(s); return; }
  s.turn = after(s, from, (j) => pending(s, j));
  if (s.turn < 0) close(s);
}
function giveBack(s) {
  const r = uncalled(s.put, s.folded);
  if (!r) return null;
  s.put[r.seat] -= r.amount; s.bet[r.seat] = Math.max(0, s.bet[r.seat] - r.amount); s.chips[r.seat] += r.amount;
  return r;
}
function close(s) {
  s.turn = -1; s.phase = 'karten';
  giveBack(s);
  // Kann höchstens noch einer setzen, liegen alle Karten offen, der Rest läuft von selbst.
  s.open = inHand(s).filter((i) => s.chips[i] > 0).length <= 1;
  if (s.open) for (const i of inHand(s)) s.shown[i] = true;
}
function street(s) {
  if (s.street === 3) { showdown(s); return; }
  s.street++;
  for (let k = s.street === 1 ? 3 : 1; k; k--) s.board.push(s.deck.pop());
  s.bet.fill(0); s.seen.fill(null); s.cur = 0; s.raise = BLINDS[s.level][1];
  for (const i of inHand(s)) if (s.chips[i] > 0) s.last[i] = null;
  if (s.open) return;
  s.phase = 'spiel'; s.k++;
  go(s, s.dealer);
}

function win(s) {
  giveBack(s);
  const w = inHand(s)[0]; const amount = s.put.reduce((a, b) => a + b, 0);
  finish(s, [{ amount, seats: [w], win: [w], each: [amount] }], true);
}
function showdown(s) {
  const scores = seats(s).map((i) => (s.folded[i] ? -1 : scoreOf([...s.cards[i], ...s.board], s.cfg.deck === 36)));
  for (const i of inHand(s)) s.shown[i] = true;
  const order = seats(s).map((k) => (s.dealer + 1 + k) % s.n);
  finish(s, payout(makePots(s.put, s.folded), scores, order, UNIT), false);
}
function finish(s, pots, fold) {
  for (const p of pots) p.win.forEach((i, k) => { s.chips[i] += p.each[k]; });
  s.res = { fold, pots, gain: s.chips.map((x, i) => x - s.start[i]) };
  s.phase = 'ende'; s.turn = -1; s.open = false; s.bet.fill(0);
  for (const i of seats(s)) if (s.start[i] > 0 && !s.chips[i]) { if (s.buys[i] < s.cfg.buy && !late(s)) s.ask.push(i); else s.bust[i] = [s.hand, s.start[i]]; }
}

const late = (s) => !!s.until && s.now >= s.until;
function gameOver(s) {
  const on = live(s);
  return on.length < 2 || late(s) || (s.bots.some((b) => !b) && on.every((i) => s.bots[i]));
}
function next(s, rnd) {
  if (!gameOver(s)) { deal(s, rnd); return; }
  s.phase = 'aus'; s.turn = -1;
  s.rank = ranking(s);
}
// Reihenfolge am Ende: [{ seat, place }]. Nach Zeit zählt, was nach Abzug der nachgekauften Chips übrig ist.
export function ranking(s) {
  const worth = (i) => s.chips[i] - s.buys[i] * s.cfg.stack;
  const key = (i) => { const b = s.bust[i]; return [...(s.cfg.end ? [worth(i)] : []), b ? 0 : 1, b ? b[0] : worth(i), b ? b[1] : 0]; };
  const cmp = (a, b) => { const x = key(a); const y = key(b); for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) return y[k] - x[k]; return 0; };
  const list = seats(s).sort(cmp);
  return list.map((seat) => ({ seat, place: list.findIndex((j) => cmp(j, seat) === 0) + 1 }));
}

// Was jeder am Tisch mitzählen könnte: Hände, davon freiwillig dabei, davon erhöht, danach gesetzt, mitgegangen, gepasst.
function note(s, seat, t) {
  const st = s.stat[seat];
  if (s.street) { const k = { hoch: 3, mit: 4, pass: 5 }[t]; if (k) st[k]++; return; }
  const mine = s.acts.filter((a) => a[0] === seat);
  if ((t === 'mit' || t === 'hoch') && !mine.some((a) => a[1] === 'mit' || a[1] === 'hoch')) st[1]++;
  if (t === 'hoch' && !mine.some((a) => a[1] === 'hoch')) st[2]++;
}

function play(s, seat, a) {
  if (s.phase !== 'spiel') no('Gerade kann niemand setzen');
  if (seat !== s.turn) no('Du bist nicht dran');
  const o = options(s, seat); let to = s.bet[seat];
  switch (a.t) {
    case 'pass':
      if (!o.call) no('Du musst nichts setzen, schieb einfach weiter');
      s.folded[seat] = true; break;
    case 'schieb': if (o.call) no(`Du musst ${o.call} mitgehen oder passen`); break;
    case 'mit': if (!o.call) no('Es gibt nichts mitzugehen'); put(s, seat, o.call); to = s.bet[seat]; break;
    case 'hoch': {
      if (o.min === null) no('Erhöhen geht gerade nicht');
      if (!Number.isInteger(a.to) || a.to > o.max || a.to < o.min || (a.to % UNIT && a.to !== o.max)) no(`Erhöhen geht von ${o.min} bis ${o.max}`);
      put(s, seat, a.to - s.bet[seat]); to = a.to;
      s.raise = Math.max(s.raise, to - s.cur); s.cur = to; break;
    }
    default: no('Diesen Zug gibt es nicht');
  }
  note(s, seat, a.t);
  s.seen[seat] = s.cur;
  s.last[seat] = { t: a.t, to, all: !s.folded[seat] && s.chips[seat] === 0 };
  s.acts.push([seat, a.t, to, s.street]);
  s.k++;
  go(s, seat);
}

// Ein Mensch, der im Spiel ist, will die nächste Hand. Computer und Zuschauer zählen nicht.
const wants = (s) => live(s).filter((i) => !s.bots[i]);

export function makeRules({ now = () => Date.now() } = {}) {
  const rules = {
    create({ players, cfg, rnd }) {
      const c = normalize(cfg); const n = players.length;
      const s = { n, cfg: c, bots: players.map((p) => !!p.bot), now: now(), until: c.end ? now() + c.end * 60000 : 0, hand: 0, bb: rnd.int(n), chips: Array(n).fill(c.stack), buys: Array(n).fill(0), bust: Array(n).fill(null), open: false, rank: null,
        stat: Array.from({ length: n }, () => [0, 0, 0, 0, 0, 0]) }; // siehe note()
      deal(s, rnd);
      return s;
    },
    act(s, seat, a, rnd) {
      s.now = now();
      if (a.t === 'karten' || a.t === 'weiter') {
        if (seat !== -1) no('Diesen Zug gibt es nicht');
        if (a.t === 'karten' && s.phase === 'karten') street(s);
        else if (a.t === 'weiter' && s.phase === 'ende' && !s.ask.length) next(s, rnd);
        else no('Zu spät');
        return;
      }
      if (!Number.isInteger(seat) || seat < 0 || seat >= s.n) no('Du schaust nur zu');
      if (a.t === 'bereit' || a.t === 'zeig') {
        if (s.phase !== 'ende' || a.h !== s.hand) no('Dafür ist es zu spät');
        if (a.t === 'zeig') { if (!s.cards[seat]) no('Du hattest keine Karten'); s.shown[seat] = true; return; }
        s.ready[seat] = true;
        if (!s.ask.length && wants(s).every((i) => s.ready[i])) next(s, rnd);
        return;
      }
      if (a.t === 'kauf' || a.t === 'nein') {
        const k = s.ask.indexOf(seat);
        if (s.phase !== 'ende' || k < 0) no('Nachkaufen geht gerade nicht');
        s.ask.splice(k, 1);
        if (a.t === 'kauf') { s.chips[seat] += s.cfg.stack; s.buys[seat]++; } else s.bust[seat] = [s.hand, s.start[seat]];
        return;
      }
      play(s, seat, a);
    },
    view(s, seat) {
      const me = Number.isInteger(seat) ? seat : null; const [sb, bb] = BLINDS[s.level];
      const { step } = s.cfg; const up = step && s.level < BLINDS.length - 1 ? step - ((s.hand - 1) % step) : null;
      const over = s.phase === 'ende' || s.phase === 'aus';
      return {
        n: s.n, me, cfg: s.cfg, hand: s.hand, phase: s.phase, street: s.street, board: s.board, turn: s.turn, k: s.k,
        sb, bb, up, next: up ? BLINDS[s.level + 1] : null, rest: s.until ? Math.max(0, s.until - now()) : null, last: s.last, acts: s.acts, stat: s.stat,
        dealer: s.dealer, small: s.sb, big: s.bb, chips: s.chips, buys: s.buys, bust: s.bust.map((b) => !!b), bots: s.bots,
        folded: s.folded, dealt: s.cards.map((c) => !!c), bet: s.bet, cur: s.cur, open: s.open,
        pot: s.put.reduce((a, b) => a + b, 0) - s.bet.reduce((a, b) => a + b, 0), res: s.res, ask: s.ask, ready: s.ready, rank: s.rank,
        // Fremde Karten nur, wenn sie offen auf dem Tisch liegen.
        shown: s.cards.map((c, i) => (s.shown[i] ? c : null)),
        mine: me === null ? null : s.cards[me],
        opt: s.phase === 'spiel' && s.turn === me ? options(s, me) : null,
        zeig: over && me !== null && !!s.cards[me] && !s.shown[me],
      };
    },
    turn: (s) => (s.phase === 'spiel' ? [s.turn] : s.phase === 'ende' ? s.ask.slice() : []),
    over: (s) => s.phase === 'aus',
    auto(s) {
      if (s.phase === 'karten') return { ms: s.open ? 1900 : 900, a: { t: 'karten' } };
      if (s.phase !== 'ende' || s.ask.length) return null;
      if (s.ready.some(Boolean)) return { ms: 2500, a: { t: 'weiter' } };
      return { ms: s.res.fold ? 3200 : 7000 + 1500 * (s.res.pots.length - 1), a: { t: 'weiter' } };
    },
    free: (a) => a.t === 'bereit' || a.t === 'zeig',
    situation: (s) => (s.phase === 'ende' || s.phase === 'aus' ? [s.hand, s.phase] : [s.hand, s.phase, s.street, s.k]),
    clock: (s) => (s.phase === 'ende' && s.ask.length ? 25 : s.phase === 'spiel' ? s.cfg.timer : 0),
    // Die Bedenkzeit hängt nie von den Karten ab, sonst verrät sie etwas. Ohne Menschen am Tisch geht es schneller.
    think: (s, seat, rnd) => (wants(s).some((i) => !s.folded[i]) ? 900 + rnd.int(1300) : 450 + rnd.int(400)),
    safe: (v) => (v.phase === 'ende' ? { t: 'nein' } : v.opt && v.opt.call ? { t: 'pass' } : { t: 'schieb' }),
    bot(v, lvl, rnd) {
      if (v.phase === 'ende') return { t: v.bots[v.me] ? 'kauf' : 'nein' };
      return decide(v, lvl, rnd);
    },
    valid,
  };
  return rules;
}

// Läuft einem Menschen, der da ist, die Zeit ab, wird für ihn nur gepasst oder geschoben. Nur wer weg ist, bekommt einen
// Computer. standIn(platz): spielt dort gerade ein Computer für einen Menschen?
export const patient = (rules, standIn) => ({ ...rules, bot: (v, lvl, rnd, o) => (v.bots[v.me] || standIn(v.me) ? rules.bot(v, lvl, rnd, o) : rules.safe(v)) });

// Prüft die Form einer Sicht, bevor sie gezeichnet wird: Alles, was ins Bild kommt, ist eine Zahl, ein Ja/Nein oder eine Karte.
const num = (x) => Number.isInteger(x) && Math.abs(x) < 1e9;
const row = (n, f) => (a) => Array.isArray(a) && a.length === n && a.every(f);
const bool = (x) => typeof x === 'boolean';
const pair = (c) => c === null || (Array.isArray(c) && c.length === 2 && c.every(isCard));
const MOVES = ['pass', 'schieb', 'mit', 'hoch'];
export function valid(v) {
  if (!Number.isInteger(v.n) || v.n < 2 || v.n > 8 || !['spiel', 'karten', 'ende', 'aus'].includes(v.phase)) return false;
  const seat = (x) => Number.isInteger(x) && x >= 0 && x < v.n; const nums = row(v.n, num); const bools = row(v.n, bool);
  const some = (f) => (a) => Array.isArray(a) && a.length <= v.n && a.every(f);
  const pot = (p) => !!p && num(p.amount) && some(seat)(p.seats) && some(seat)(p.win) && some(num)(p.each) && p.win.length === p.each.length;
  return [v.hand, v.street, v.k, v.sb, v.bb, v.cur, v.pot].every(num) && (v.me === null || seat(v.me)) && (v.turn === -1 || seat(v.turn)) && [v.dealer, v.small, v.big].every(seat)
    && [v.chips, v.buys, v.bet].every(nums) && [v.bust, v.bots, v.folded, v.dealt, v.ready].every(bools) && [v.open, v.zeig].every(bool)
    && Array.isArray(v.board) && v.board.length <= 5 && v.board.every(isCard) && row(v.n, pair)(v.shown) && pair(v.mine) && some(seat)(v.ask)
    && (v.up === null || num(v.up)) && (v.next === null || row(2, num)(v.next)) && (v.rest === null || Number.isFinite(v.rest))
    && Array.isArray(v.acts) && v.acts.length < 1000 && v.acts.every((a) => Array.isArray(a) && seat(a[0]) && MOVES.includes(a[1]) && num(a[2]) && num(a[3]))
    && row(v.n, (x) => x === null || (!!x && MOVES.includes(x.t) && num(x.to) && bool(x.all)))(v.last)
    && (v.opt === null || (!!v.opt && num(v.opt.call) && [v.opt.min, v.opt.max].every((x) => x === null || num(x))))
    && (v.res === null || (!!v.res && bool(v.res.fold) && nums(v.res.gain) && Array.isArray(v.res.pots) && v.res.pots.length <= v.n && v.res.pots.every(pot)))
    && (v.rank === null || row(v.n, (x) => !!x && seat(x.seat) && num(x.place))(v.rank))
    && !!v.cfg && typeof v.cfg === 'object' && JSON.stringify(v.cfg) === JSON.stringify(normalize(v.cfg));
}
