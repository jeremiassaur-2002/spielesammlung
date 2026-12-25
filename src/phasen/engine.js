// Die Spielregeln, rein und ohne Netz. Der volle Stand liegt nur beim Spielleiter.
// Grundlage: https://service.mattel.com//instruction_sheets/HHR41-Eng.pdf (eigene Festlegungen stehen im README).
import { DECK, isCard, isSkip, handPoints } from './cards.js';
import { HAND, normalize } from './config.js';
import { TASKS, fit, ends, put, jokerFor } from './tasks.js';

export class Wrong extends Error {}
const no = (text) => { throw new Wrong(text); };
const log = (s, e) => { s.ev.push({ i: ++s.evn, ...e }); if (s.ev.length > 40) s.ev.shift(); };

export function createGame({ players, cfg, rnd }) {
  const s = { v: 1, cfg: normalize(cfg), n: players.length, players: players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, lvl: p.lvl })), dealer: rnd.int(players.length), ev: [], evn: 0 };
  return fresh(s, rnd);
}
function fresh(s, rnd) {
  Object.assign(s, { round: 0, done: s.players.map(() => []), points: s.players.map(() => 0), history: [], final: false, winners: [] });
  return deal(s, rnd);
}
function deal(s, rnd) {
  s.round++;
  s.dealer = (s.dealer + 1) % s.n;
  const deck = rnd.shuffle(Array.from({ length: DECK }, (_, i) => i));
  s.hands = s.players.map(() => deck.splice(0, HAND));
  Object.assign(s, { deck, pile: [deck.pop()], laid: s.players.map(() => null), skip: s.players.map(() => false), known: s.players.map(() => []), phase: 'play', out: null, drawn: null, turn: s.dealer });
  log(s, { e: 'deal', seat: s.dealer });
  // Liegt gleich „Aussetzen“ offen, trifft es den, der anfangen würde.
  if (isSkip(s.pile[0])) s.skip[(s.dealer + 1) % s.n] = true;
  pass(s, rnd);
  return s;
}

// Aufgaben, die ein Platz in dieser Runde auslegen darf.
export function goals(s, seat) {
  if (s.cfg.mode === 'punkte') return [Math.min(s.round, s.cfg.length) - 1];
  if (s.cfg.order === 'fest') return [Math.min(s.done[seat].length, s.cfg.length - 1)];
  return TASKS.map((_, t) => t).filter((t) => !s.done[seat].includes(t));
}
// Stockwerk, auf dem ein Platz gerade steht.
export const floorOf = (s, seat) => (s.cfg.mode === 'punkte' ? Math.min(s.round, s.cfg.length) : Math.min(s.done[seat].length + 1, s.cfg.length));

function pass(s, rnd) {
  do {
    s.turn = (s.turn + 1) % s.n;
    if (!s.skip[s.turn]) break;
    s.skip[s.turn] = false;
    log(s, { e: 'skipped', seat: s.turn });
  } while (true); // endet, weil jede Marke dabei verschwindet
  s.step = 'draw';
  s.drawn = null;
  refill(s, rnd);
  if (!s.deck.length && !canTake(s)) s.step = 'play'; // Es gibt nichts zu ziehen. Bei höchstens sechs Spielern kommt das nicht vor.
}
export const canTake = (s) => s.pile.length > 0 && !isSkip(s.pile[s.pile.length - 1]);
function refill(s, rnd) {
  if (s.deck.length || s.pile.length < 2) return;
  const top = s.pile.pop();
  s.deck = rnd.shuffle(s.pile);
  s.pile = [top];
  log(s, { e: 'mix' });
}

// Wen „Aussetzen“ treffen kann. Wer schon einmal aussetzen muss, zählt nicht noch einmal.
export const skippable = (s, seat) => s.players.map((_, i) => i).filter((i) => i !== seat && !s.skip[i] && (s.cfg.skip === 'wahl' || i === (seat + 1) % s.n));

const lose = (s, seat, c) => { s.hands[seat] = s.hands[seat].filter((x) => x !== c); s.known[seat] = s.known[seat].filter((x) => x !== c); };

// Ein Zug. Ändert s oder wirft Wrong mit einem Text für den Spieler.
export function play(s, seat, a, rnd) {
  if (s.phase !== 'play') no('Die Runde ist vorbei.');
  if (seat !== s.turn) no('Du bist gerade nicht dran.');
  const hand = s.hands[seat];
  if (a.t === 'draw') {
    if (s.step !== 'draw') no('Du hast schon gezogen.');
    let c;
    if (a.from === 'pile') {
      if (!canTake(s)) no('„Aussetzen“ darf man nicht aufnehmen.');
      c = s.pile.pop();
      s.known[seat].push(c);
      log(s, { e: 'draw', seat, from: 'pile', card: c });
    } else {
      if (!s.deck.length) no('Der Stapel ist leer.');
      c = s.deck.pop();
      log(s, { e: 'draw', seat, from: 'deck' });
    }
    hand.push(c);
    s.drawn = c;
    s.step = 'play';
    return;
  }
  if (s.step !== 'play') no('Zieh zuerst eine Karte.');
  if (a.t === 'lay') {
    if (s.laid[seat]) no('Du hast in dieser Runde schon ausgelegt.');
    if (!goals(s, seat).includes(a.task)) no('Diese Aufgabe ist gerade nicht dran.');
    if (!Array.isArray(a.cards) || a.cards.some((c) => !hand.includes(c))) no('Diese Karten hast du nicht.');
    const melds = fit(a.cards, a.task);
    if (!melds) no('Das passt noch nicht zur Aufgabe.');
    s.laid[seat] = { task: a.task, melds };
    for (const c of a.cards) lose(s, seat, c);
    log(s, { e: 'lay', seat, task: a.task, cards: a.cards.slice() });
    if (!s.hands[seat].length) finish(s, seat);
    return;
  }
  if (!isCard(a.card) || !hand.includes(a.card)) no('Diese Karte hast du nicht.');
  if (a.t === 'drop') {
    let to = null;
    if (isSkip(a.card) && hand.length > 1) {
      const can = skippable(s, seat);
      if (can.length === 1) [to] = can;
      else if (can.length) { if (!can.includes(a.to)) no('Such aus, wer aussetzen soll.'); to = a.to; }
    }
    lose(s, seat, a.card);
    s.pile.push(a.card);
    if (to !== null) s.skip[to] = true;
    log(s, { e: 'drop', seat, card: a.card, ...(to === null ? {} : { to }) });
    if (s.hands[seat].length) pass(s, rnd); else finish(s, seat);
    return;
  }
  if (a.t !== 'hit' && a.t !== 'swap') no('Ungültiger Zug');
  if (!s.laid[seat]) no('Anlegen darfst du erst, wenn du selbst ausgelegt hast.');
  const m = Number.isInteger(a.seat) && s.laid[a.seat] && s.laid[a.seat].melds[a.meld];
  if (!m) no('Dort liegt nichts.');
  if (a.t === 'hit') {
    const can = ends(m, a.card);
    if (!can.length) no('Die Karte passt dort nicht.');
    const end = can.includes(a.end) ? a.end : can[can.length - 1];
    lose(s, seat, a.card);
    put(m, a.card, end);
    log(s, { e: 'hit', seat, card: a.card, at: a.seat, meld: a.meld });
    if (!s.hands[seat].length) finish(s, seat);
    return;
  }
  if (!s.cfg.swap) no('Joker tauschen ist ausgeschaltet.');
  const i = jokerFor(m, a.card);
  if (i < 0) no('Hier liegt kein Joker für diese Karte.');
  const j = m.cards[i];
  m.cards[i] = a.card;
  lose(s, seat, a.card);
  s.hands[seat].push(j);
  s.known[seat].push(j);
  log(s, { e: 'swap', seat, card: a.card, got: j, at: a.seat, meld: a.meld });
}

function finish(s, seat) {
  s.phase = 'end'; s.out = seat; s.step = 'end';
  const got = s.hands.map(handPoints);
  const up = s.laid.map(Boolean);
  got.forEach((p, i) => { s.points[i] += p; });
  up.forEach((x, i) => { if (x) s.done[i].push(s.laid[i].task); });
  s.history.push({ round: s.round, out: seat, got, up });
  const all = s.players.map((_, i) => i);
  const top = s.cfg.mode === 'punkte' ? (s.round >= s.cfg.length ? all : []) : all.filter((i) => s.done[i].length >= s.cfg.length);
  if (top.length) {
    const least = Math.min(...top.map((i) => s.points[i]));
    const w = top.filter((i) => s.points[i] === least);
    s.winners = w.includes(seat) ? [seat] : w; // bei Gleichstand gewinnt, wer die Runde beendet hat
    s.final = true;
  }
  log(s, { e: 'out', seat });
}

// Nächste Runde, oder nach dem Ende eine neue Partie am selben Tisch.
export function next(s, rnd) {
  if (s.phase !== 'end') no('Die Runde läuft noch.');
  return s.final ? fresh(s, rnd) : deal(s, rnd);
}
