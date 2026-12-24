// Spielregeln ohne Netz und ohne Anzeige (siehe docs/spiele-schnittstelle.md, Abschnitt „Partie“).
// Man legt ein bis vier gleiche Karten, der Nächste muss gleich viele höhere legen oder passen. Vier gleiche sind eine
// Bombe und schlagen alles außer einer höheren Bombe. Wer zuerst leer ist, wird König, wer übrig bleibt, Letzter.
import { RuleError } from '../partie.js';
import { makeDeck, suitOf, isCard } from '../deck.js';
import { normalize, deckOf } from './config.js';
import { POINTS, titleOf, power, sortCards, beats, topOf } from './grund.js';
import { chooseMove } from './bots.js';

const SHOW_TRICK = 1300; const SHOW_SWAP = 2800; const SHOW_END = 25000;
const fail = (t) => { throw new RuleError(t); };
const say = (s, e) => { s.evs.push({ i: ++s.evn, ...e }); if (s.evs.length > 14) s.evs.shift(); };
const newTrick = (s, seat) => { s.trick = { plays: [], passed: s.hands.map(() => false), last: null, won: null }; s.turn = seat; };
const nextWithCards = (s, from) => { for (let k = 1; k <= s.n; k++) { const i = (from + k) % s.n; if (s.hands[i].length) return i; } return from; };

function deal(s, rnd) {
  s.round++;
  s.out = []; s.seen = []; s.first = null; s.ready = s.hands.map(() => false);
  const king = s.places ? s.places.indexOf(0) : rnd.int(s.n);
  s.hands = Array.from({ length: s.n }, () => []);
  // Reihum ab dem König: Bleiben Karten übrig, haben die Ersten eine mehr.
  rnd.shuffle(makeDeck(s.deck)).forEach((c, i) => s.hands[(king + i) % s.n].push(c));
  s.hands = s.hands.map((h) => sortCards(h, s.cfg.two));
  say(s, { t: 'neu' });
  if (!s.places) {
    // In der ersten Runde beginnt, wer das niedrigste Karo hat.
    const low = sortCards(makeDeck(s.deck).filter((c) => suitOf(c) === 'r'), s.cfg.two)[0];
    const seat = s.hands.findIndex((h) => h.includes(low));
    s.first = { seat, card: low };
    s.swap = [];
    s.phase = 'spiel';
    newTrick(s, seat);
    return;
  }
  // Tausch: Der Letzte gibt dem König seine zwei besten Karten, der Vorletzte dem Vize seine beste.
  const at = (p) => s.places.indexOf(p);
  s.swap = [{ hi: at(0), lo: at(s.n - 1), k: 2 }, ...(s.n >= 4 ? [{ hi: at(1), lo: at(s.n - 2), k: 1 }] : [])].map((x) => {
    const k = Math.min(x.k, s.hands[x.lo].length);
    const gave = s.hands[x.lo].splice(-k);
    s.hands[x.hi] = sortCards([...s.hands[x.hi], ...gave], s.cfg.two);
    return { ...x, k, gave, back: null };
  });
  s.phase = 'tausch';
  newTrick(s, s.cfg.start === 'koenig' ? at(0) : at(s.n - 1));
}

function checkCards(s, seat, cards, max) {
  if (!Array.isArray(cards) || !cards.length || cards.length > max || new Set(cards).size !== cards.length) fail('Diese Karten gehen nicht');
  if (!cards.every((c) => isCard(c) && s.hands[seat].includes(c))) fail('Diese Karten hast du nicht');
}

function giveBack(s, seat, cards) {
  const x = s.swap.find((y) => y.hi === seat && !y.back);
  if (!x) fail('Du musst gerade nichts zurückgeben');
  checkCards(s, seat, cards, 4);
  if (cards.length !== x.k) fail(x.k === 1 ? 'Such genau eine Karte aus' : `Such genau ${x.k} Karten aus`);
  x.back = sortCards(cards, s.cfg.two);
  s.hands[seat] = s.hands[seat].filter((c) => !cards.includes(c));
  s.hands[x.lo] = sortCards([...s.hands[x.lo], ...cards], s.cfg.two);
  say(s, { t: 'gib', seat, to: x.lo, k: x.k });
  if (s.swap.every((y) => y.back)) s.phase = 'zeigen';
}

function play(s, seat, cards) {
  if (seat !== s.turn || s.trick.won !== null) fail('Du bist nicht dran');
  checkCards(s, seat, cards, 4);
  const { two, equal } = s.cfg;
  const p = power(cards[0], two); const k = cards.length;
  if (cards.some((c) => power(c, two) !== p)) fail('Nur gleiche Karten zusammen');
  const top = topOf(s.trick, two);
  if (!beats(p, k, top, equal)) fail(top.k === 4 ? 'Darauf geht nur eine höhere Bombe' : k !== top.k ? `Leg genau ${top.k === 1 ? 'eine Karte' : top.k + ' Karten'} oder eine Bombe` : 'Das ist nicht hoch genug');
  s.hands[seat] = s.hands[seat].filter((c) => !cards.includes(c));
  s.trick.plays.push({ seat, cards: sortCards(cards, two) });
  s.trick.last = seat;
  if (s.cfg.again) s.trick.passed.fill(false);
  s.seen.push(...cards);
  say(s, { t: 'leg', seat, cards: sortCards(cards, two), bomb: k === 4 });
  if (!s.hands[seat].length) { s.out.push(seat); say(s, { t: 'fertig', seat, p: s.out.length - 1 }); }
  if (s.out.length === s.n - 1) { finish(s); return; }
  advance(s, !!top && equal && k !== 4 && p === top.p);
}

function advance(s, skip = false) {
  for (let i = 1; i <= s.n; i++) {
    const c = (s.turn + i) % s.n;
    if (c === s.trick.last) break;
    if (!s.hands[c].length || s.trick.passed[c]) continue;
    if (skip) { skip = false; say(s, { t: 'aussetzen', seat: c }); continue; }
    s.turn = c;
    return;
  }
  s.trick.won = s.trick.last;
  say(s, { t: 'stich', seat: s.trick.last });
}

function finish(s) {
  s.out.push(s.hands.findIndex((h) => h.length));
  s.places = s.hands.map((_, i) => s.out.indexOf(i));
  s.gain = s.places.map((p) => POINTS[titleOf(p, s.n)]);
  s.points = s.points.map((x, i) => x + s.gain[i]);
  s.phase = s.cfg.rounds && s.round >= s.cfg.rounds ? 'aus' : 'ende';
  say(s, { t: 'ende' });
}

export const rules = {
  create({ players, cfg, rnd }) {
    const c = normalize(cfg);
    const n = players.length;
    const s = { cfg: c, n, deck: deckOf(c, n), bots: players.map((p) => !!p.bot), round: 0, phase: 'spiel', hands: players.map(() => []), places: null, gain: null, points: players.map(() => 0), evs: [], evn: 0 };
    deal(s, rnd);
    return s;
  },

  act(s, seat, a, rnd) {
    if (seat === -1) {
      if (a.t !== 'weiter') fail('Unbekannter Zug');
      if (s.phase === 'ende') deal(s, rnd);
      else if (s.phase === 'zeigen') s.phase = 'spiel';
      else if (s.phase === 'spiel' && s.trick.won !== null) { const w = s.trick.won; newTrick(s, s.hands[w].length ? w : nextWithCards(s, w)); } else fail('Gerade nicht');
      return;
    }
    if (a.t === 'bereit') {
      if (s.phase !== 'ende' || a.r !== s.round || s.ready[seat]) fail('Es geht schon weiter');
      s.ready[seat] = true;
      if (s.ready.every((x, i) => x || s.bots[i])) deal(s, rnd);
      return;
    }
    if (a.t === 'gib' && s.phase === 'tausch') { giveBack(s, seat, a.cards); return; }
    if (s.phase !== 'spiel') fail('Das geht gerade nicht');
    if (a.t === 'leg') { play(s, seat, a.cards); return; }
    if (a.t !== 'pass') fail('Unbekannter Zug');
    if (seat !== s.turn || s.trick.won !== null) fail('Du bist nicht dran');
    if (!s.trick.plays.length) fail('Wer herauskommt, muss etwas legen');
    s.trick.passed[seat] = true;
    say(s, { t: 'pass', seat });
    advance(s);
  },

  // Fremde Karten stehen hier nie drin, auch nicht beim Tausch: Den sehen nur die beiden, die tauschen.
  view(s, seat) {
    const mine = seat !== null && !!s.hands[seat];
    return {
      me: mine ? seat : null, cfg: s.cfg, n: s.n, deck: s.deck, round: s.round, phase: s.phase,
      hand: mine ? s.hands[seat] : [], counts: s.hands.map((h) => h.length), turn: s.turn, trick: s.trick, out: s.out,
      places: s.places, gain: s.phase === 'ende' || s.phase === 'aus' ? s.gain : null, points: s.points, first: s.first,
      swap: s.swap.map((x) => ({ hi: x.hi, lo: x.lo, k: x.k, done: !!x.back, ...(mine && (seat === x.hi || seat === x.lo) ? { gave: x.gave, back: x.back } : {}) })),
      ready: s.ready, evs: s.evs,
      // Gedächtnis des Computers: was in dieser Runde schon offen lag.
      ...(mine && s.bots[seat] ? { seen: s.seen } : {}),
    };
  },
  turn(s) {
    if (s.phase === 'tausch') return s.swap.filter((x) => !x.back).map((x) => x.hi);
    return s.phase === 'spiel' && s.trick.won === null ? [s.turn] : [];
  },
  over: (s) => s.phase === 'aus',
  auto(s) {
    const ms = s.phase === 'spiel' && s.trick.won !== null ? SHOW_TRICK : s.phase === 'zeigen' ? SHOW_SWAP : s.phase === 'ende' ? SHOW_END : 0;
    return ms ? { ms, a: { t: 'weiter' } } : null;
  },
  free: (a) => a.t === 'bereit',
  situation: (s) => [s.round, s.phase, s.turn, s.seen.length, s.trick.passed, s.trick.won],
  think: (s, seat, rnd) => (s.phase === 'tausch' ? 1600 + rnd.int(1200) : 750 + rnd.int(650)),
  clock: (s) => (s.phase === 'ende' || s.phase === 'aus' ? 0 : s.cfg.timer),
  bot: (v, lvl, rnd, o) => chooseMove(v, lvl, rnd, o),
  safe(v) {
    const x = v.phase === 'tausch' && v.swap.find((y) => y.hi === v.me && !y.done);
    if (x) return { t: 'gib', cards: v.hand.slice(0, x.k) };
    return v.trick.plays.length ? { t: 'pass' } : { t: 'leg', cards: [v.hand[0]] };
  },
};
