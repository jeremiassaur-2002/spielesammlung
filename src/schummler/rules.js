// Spielregeln ohne Netz und ohne Anzeige (siehe docs/spiele-schnittstelle.md, Abschnitt „Partie“).
// Der Erste legt verdeckt eine bis vier Karten und sagt einen Wert an. Alle weiteren bleiben bei diesem Wert, bis einer
// zweifelt. Dann werden nur die zuletzt gelegten Karten aufgedeckt: Wer unrecht hat, nimmt den ganzen Stapel.
// Was verdeckt liegt, steht nie in einer fremden Sicht und auch nicht in den Ereignissen, und nichts an Zeit, Ton oder
// Text hängt davon ab, ob jemand lügt.
import { RuleError } from '../partie.js';
import { makeDeck, rankOf, isCard, sortHand } from '../deck.js';
import { normalize, deckOf, ranksOf, MAX } from './config.js';
import { chooseMove, chooseDoubt } from './bots.js';

const WAIT = 3000; const WAIT_LAST = 4500; // „Jeder darf zweifeln“: So lange kann nach dem Legen niemand weiterlegen.
const SHOW = 4200; const SHOW_END = 25000;
const QUICK = 0.45; // So viel der Zeit bleibt, wenn alle Menschen fertig sind und nur noch Computer spielen.
const fail = (t) => { throw new RuleError(t); };
const say = (s, e) => { s.evs.push({ i: ++s.evn, ...e }); if (s.evs.length > 16) s.evs.shift(); };
const sort = (h) => sortHand(h, { by: 'rank' });

const has = (s, i) => s.hands[i].length > 0;
// Der nächste Platz mit Karten nach from; skip setzt aus.
const nextOf = (s, from, skip = -1) => { for (let k = 1; k <= s.n; k++) { const i = (from + k) % s.n; if (i !== skip && has(s, i)) return i; } return skip; };
const last = (s) => s.pile[s.pile.length - 1] || null;
// Hat jemand gerade seine letzten Karten gelegt? Fertig ist er erst, wenn ihm keiner das Gegenteil beweist.
const pending = (s) => { const l = last(s); return !!l && !has(s, l.seat); };
// Endet die Runde, sobald man ihm glaubt? Dann bleibt dem Nächsten nur: glauben oder zweifeln.
const closing = (s) => s.phase === 'spiel' && pending(s) && (s.cfg.end === 'erster' || s.n - s.out.length <= 2);

const quick = (s) => s.phase !== 'ende' && s.bots.includes(false) && s.bots.every((b, i) => b || s.out.includes(i));
export const waitMs = (last, fast) => (last ? WAIT_LAST : WAIT) * (fast ? QUICK : 1);

function deal(s, rnd) {
  // Wer am meisten Karten übrig hatte, beginnt. In der ersten Runde entscheidet das Los.
  const start = s.left ? s.left.indexOf(Math.max(...s.left)) : rnd.int(s.n);
  const each = (f) => s.hands.map(f);
  Object.assign(s, { round: s.round + 1, phase: 'spiel', rank: null, pile: [], gone: [], out: [], show: null, wait: false, gain: null, know: each(() => ({})), ready: each(() => false), hands: each(() => []) });
  rnd.shuffle(makeDeck(s.deck)).forEach((c, i) => s.hands[(start + i) % s.n].push(c));
  s.hands = each(sort);
  say(s, { t: 'neu' });
  for (let i = 0; i < s.n; i++) fours(s, (start + i) % s.n);
  s.turn = has(s, start) ? start : nextOf(s, start);
  settle(s);
}

const done = (s, seat) => { s.out.push(seat); say(s, { t: 'fertig', seat, p: s.out.length - 1 }); };

// Alle vier Karten eines Werts kommen offen aus dem Spiel. Wer dadurch leer ist, ist fertig.
function fours(s, seat) {
  if (!s.cfg.four) return;
  const h = s.hands[seat];
  const full = ranksOf(s.deck).filter((r) => h.filter((c) => rankOf(c) === r).length === 4);
  if (!full.length) return;
  for (const r of full) { s.gone.push(r); say(s, { t: 'vier', seat, rank: r }); }
  s.hands[seat] = h.filter((c) => !full.includes(rankOf(c)));
  for (const m of s.know) for (const c of Object.keys(m)) if (full.includes(rankOf(c))) delete m[c];
  if (!has(s, seat)) done(s, seat);
}

// Ist die Runde vorbei? Dann abrechnen: „Erster gewinnt“ gibt dem Ersten einen Sieg, „bis zum Letzten“ dem Letzten
// einen Strich.
function settle(s) {
  const first = s.cfg.end === 'erster';
  if (first ? !s.out.length : s.n - s.out.length > 1) return false;
  s.left = s.hands.map((h) => h.length);
  const seat = first ? s.out[0] : s.hands.findIndex((_, i) => !s.out.includes(i));
  s.gain = s.hands.map((_, i) => (i === seat ? 1 : 0));
  s.points = s.points.map((x, i) => x + s.gain[i]);
  s.phase = s.cfg.rounds && s.round >= s.cfg.rounds ? 'aus' : 'ende';
  s.wait = false;
  say(s, { t: 'ende' });
  return true;
}

function lay(s, seat, a) {
  if (seat !== s.turn) fail('Du bist nicht dran');
  if (s.wait) fail('Warte kurz, vielleicht zweifelt noch jemand');
  if (closing(s)) fail('Glaubst du das oder nicht?');
  const { cards } = a;
  if (!Array.isArray(cards) || !cards.length || cards.length > MAX || new Set(cards).size !== cards.length) fail('Leg eine bis vier Karten');
  if (!cards.every((c) => isCard(c) && s.hands[seat].includes(c))) fail('Diese Karten hast du nicht');
  if (s.rank === null) {
    if (!ranksOf(s.deck).includes(a.rank)) fail('Sag einen Wert an');
    if (s.gone.includes(a.rank)) fail('Diesen Wert gibt es in dieser Runde nicht mehr');
    s.rank = a.rank;
  }
  if (pending(s)) done(s, last(s).seat); // Wer weiterlegt, glaubt dem Vorigen.
  s.hands[seat] = s.hands[seat].filter((c) => !cards.includes(c));
  s.pile.push({ seat, cards: sort(cards) });
  s.no++;
  for (const m of s.know) for (const x of Object.values(m)) if (x.h === seat) x.d += cards.length;
  say(s, { t: 'leg', seat, k: cards.length, rank: s.rank });
  s.turn = nextOf(s, seat, seat);
  s.wait = s.cfg.doubt === 'jeder';
}

const mayDoubt = (s, seat) => { const l = last(s); return s.phase === 'spiel' && !!l && seat !== l.seat && has(s, seat) && (s.cfg.doubt === 'jeder' || seat === s.turn); };

function doubt(s, seat, no) {
  if (no !== s.no || !s.pile.length) fail('Zu spät, es ist schon weitergegangen');
  if (!mayDoubt(s, seat)) fail(s.cfg.doubt === 'jeder' ? 'Du kannst hier nicht zweifeln' : 'Zweifeln darf nur, wer als Nächster dran ist');
  const l = last(s);
  const lie = l.cards.some((c) => rankOf(c) !== s.rank);
  s.show = { seat: l.seat, by: seat, cards: l.cards, rank: s.rank, lie, take: lie ? l.seat : seat, k: s.pile.reduce((x, p) => x + p.cards.length, 0) };
  s.phase = 'zeigen'; s.wait = false;
  if (lie) s.caught[l.seat]++;
  say(s, { t: 'zweifel', seat, to: l.seat, lie });
}

// Nach dem Aufdecken: Der Verlierer nimmt den Stapel. Hatte der Zweifler recht, beginnt er. Hatte er unrecht, setzt er
// aus, und der Nächste nach dem zu Unrecht Verdächtigten beginnt.
function collect(s) {
  const { seat, by, lie, take, k } = s.show;
  if (!lie && !has(s, seat)) done(s, seat);
  remember(s, take);
  s.hands[take] = sort([...s.hands[take], ...s.pile.flatMap((p) => p.cards)]);
  say(s, { t: 'nimm', seat: take, k });
  Object.assign(s, { pile: [], rank: null, show: null, phase: 'spiel' });
  if (settle(s)) return;
  fours(s, take);
  if (settle(s)) return;
  const want = lie ? by : nextOf(s, seat, by);
  s.turn = has(s, want) ? want : nextOf(s, want);
}

// Was jeder Platz sicher über fremde Karten weiß (Gedächtnis des Computers): Eigene Karten aus dem Stapel und alles
// Aufgedeckte hat jetzt der, der den Stapel nimmt. h: Platz, d: so viele Karten hat er seitdem verdeckt gelegt.
function remember(s, take) {
  s.know.forEach((m, i) => {
    for (const [c, x] of Object.entries(m)) if (x.d) { if (x.h === take) x.d = 0; else delete m[c]; }
    for (const p of s.pile) for (const c of p.cards) {
      if (i === take) delete m[c];
      else if (p.seat === i || s.show.cards.includes(c)) m[c] = { h: take, d: 0 };
    }
  });
}

export const rules = {
  create({ players, cfg, rnd }) {
    const c = normalize(cfg); const n = players.length; const zero = () => players.map(() => 0);
    const s = { cfg: c, n, deck: deckOf(c, n), bots: players.map((p) => !!p.bot), round: 0, no: 0, hands: players.map(() => []), left: null, points: zero(), caught: zero(), evs: [], evn: 0 };
    deal(s, rnd);
    return s;
  },

  act(s, seat, a, rnd) {
    if (seat === -1) {
      if (a.t !== 'weiter') fail('Unbekannter Zug');
      if (s.phase === 'ende') deal(s, rnd);
      else if (s.phase === 'zeigen') collect(s);
      else if (s.phase === 'spiel' && s.wait) s.wait = false;
      else fail('Gerade nicht');
      return;
    }
    if (a.t === 'bereit') {
      if (s.phase !== 'ende' || a.r !== s.round || s.ready[seat]) fail('Es geht schon weiter');
      s.ready[seat] = true;
      if (s.ready.every((x, i) => x || s.bots[i])) deal(s, rnd);
      return;
    }
    if (a.t === 'zweifel') { doubt(s, seat, a.no); return; }
    if (s.phase !== 'spiel') fail('Das geht gerade nicht');
    if (a.t === 'leg') { lay(s, seat, a); return; }
    if (a.t !== 'glaub') fail('Unbekannter Zug');
    if (seat !== s.turn || !closing(s)) fail('Das geht gerade nicht');
    if (s.wait) fail('Warte kurz, vielleicht zweifelt noch jemand');
    done(s, last(s).seat);
    settle(s);
  },

  // Vom Stapel sieht jeder nur, wer wie viele Karten gelegt hat, dazu die eigenen. Aufgedeckt (show) sind allein die
  // angezweifelten Karten, und erst, nachdem jemand gezweifelt hat.
  view(s, seat) {
    const mine = seat !== null && !!s.hands[seat];
    return {
      me: mine ? seat : null, cfg: s.cfg, n: s.n, deck: s.deck, round: s.round, no: s.no, phase: s.phase,
      hand: mine ? s.hands[seat] : [], counts: s.hands.map((h) => h.length), turn: s.turn, rank: s.rank, wait: s.wait, fast: quick(s),
      pile: s.pile.map((p) => ({ seat: p.seat, k: p.cards.length, ...(mine && p.seat === seat ? { cards: p.cards } : {}) })),
      closing: closing(s), can: mine && mayDoubt(s, seat), gone: s.gone, show: s.show, out: s.out,
      caught: s.caught, points: s.points, gain: s.gain, ready: s.ready, evs: s.evs,
      ...(mine && s.bots[seat] ? { know: s.know[seat] } : {}),
    };
  },
  turn: (s) => (s.phase === 'spiel' && !s.wait ? [s.turn] : []),
  over: (s) => s.phase === 'aus',
  auto(s) {
    const ms = s.phase === 'zeigen' ? SHOW * (quick(s) ? QUICK : 1) : s.phase === 'ende' ? SHOW_END : s.phase === 'spiel' && s.wait ? waitMs(pending(s), quick(s)) : 0;
    return ms ? { ms, a: { t: 'weiter' } } : null;
  },
  // Beide nennen selbst, worauf sie sich beziehen (no, r), und dürfen deshalb auch zu einem älteren Stand kommen.
  free: (a) => a.t === 'bereit' || a.t === 'zweifel',
  situation: (s) => [s.round, s.phase, s.no, s.turn],
  // Bedenkzeiten hängen nie von den Karten ab, sonst verrieten sie eine Lüge.
  think: (s, seat, rnd) => (1300 + rnd.int(1700)) * (quick(s) ? QUICK : 1),
  react(s, seat, lvl, rnd) {
    if (!s.wait || !mayDoubt(s, seat) || !chooseDoubt(rules.view(s, seat), lvl, rnd)) return null;
    return { ms: (900 + rnd.int(1700)) * (quick(s) ? QUICK : 1), a: { t: 'zweifel', no: s.no } };
  },
  clock: (s) => (s.phase === 'spiel' && !s.wait ? s.cfg.timer : 0),
  bot: (v, lvl, rnd) => chooseMove(v, lvl, rnd),
  safe(v) {
    if (v.closing) return { t: 'glaub' };
    return { t: 'leg', cards: [v.hand[0]], rank: v.rank || ranksOf(v.deck).find((r) => !v.gone.includes(r)) };
  },
};
