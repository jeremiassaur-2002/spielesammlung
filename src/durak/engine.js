// Durak: die Regeln. Rein, ohne Netz und ohne Uhr. Der volle Stand liegt nur beim Spielleiter.
//
// Ablauf eines Angriffs: Der Angreifer legt eine oder mehrere gleiche Karten. Der Verteidiger schlägt jede einzeln
// (beat), schiebt weiter (shift) oder nimmt auf (take). Nachgelegt werden darf jeder Wert, der schon auf dem Tisch
// liegt. Ist alles geschlagen oder wird aufgenommen, endet der Angriff, sobald alle Angreifer fertig sind (done).
import { chachaRng, shuffle, randInt } from '../rng.js';
import { deckIds, suitOf, rankOf, beats, cardOf, lowRank } from './cards.js';
import { normalize, handSize } from './config.js';
import { RuleError } from '../partie.js';

export { RuleError };
const fail = (text) => { throw new RuleError(text); };
const MAX_ATTACK = 6;
const KEEP_EVENTS = 60;

// ---------- Aufbau ----------
// seed: 8 Zufallswörter. Sie stehen nicht im Spielstand, aus ihm lässt sich also nichts vorhersagen.
export function createGame({ seed, players, cfg }) {
  const n = players.length;
  const s = {
    v: 1, seq: 0, cfg: normalize(cfg), n, players: players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, lvl: p.lvl })),
    round: 0, last: null, fools: Array(n).fill(0), history: [], ev: [], evn: 0, bout: 0, tab: 0,
  };
  deal(s, seed);
  return s;
}

function deal(s, seed) {
  const n = s.n;
  s.round++;
  const rng = chachaRng(seed.map((x) => x >>> 0), s.round);
  const ids = shuffle(deckIds(s.cfg.deck), rng);
  const dealer = s.last === null ? randInt(rng, n) : s.last;
  s.size = handSize(s.cfg.deck, n);
  s.dealer = dealer;
  s.hands = Array.from({ length: n }, () => []);
  for (let k = 0; k < s.size; k++) for (let j = 1; j <= n; j++) s.hands[(dealer + j) % n].push(ids.pop());
  s.deck = ids; // Gezogen wird hinten, ganz unten (vorn) liegt der offene Trumpf.
  s.known = Array.from({ length: n }, () => []); // Karten, von denen jeder am Tisch weiß, wer sie hat
  s.picked = []; // vom Tisch aufgenommen: zählt nicht zum Tauschen
  // Sind alle Karten verteilt, zeigt der Geber seine letzte Karte.
  s.up = s.deck.length ? s.deck[0] : s.hands[dealer][s.size - 1];
  if (!s.deck.length) s.known[dealer].push(s.up);
  s.trump = suitOf(s.up);
  s.gone = [];
  s.out = Array(n).fill(0);
  s.phase = 'play';
  s.result = null;
  s.final = false;
  s.table = [];
  event(s, { e: 'deal', round: s.round, up: s.up, seat: dealer });
  let att;
  let show;
  if (s.last === null || s.cfg.start === 'trumpf') {
    let best = null;
    s.hands.forEach((h, i) => h.forEach((id) => { if (suitOf(id) === s.trump && (best === null || id < best)) { best = id; att = i; } }));
    if (best === null) att = (dealer + 1) % n; else { show = best; if (!s.known[att].includes(best)) s.known[att].push(best); }
  } else att = s.cfg.start === 'durak' ? (s.last + n - 1) % n : (s.last + 1) % n;
  startBout(s, att);
  event(s, { e: 'start', seat: att, card: show });
}

function startBout(s, att) {
  s.bout++;
  s.tab++;
  s.att = att;
  s.origin = att;
  s.table = [];
  s.taking = false;
  s.def = nextHolding(s, att);
  s.limit = Math.min(MAX_ATTACK, s.hands[s.def].length);
  s.done = Array(s.n).fill(false);
}

// ---------- Abfragen ----------
export const inPlay = (s, i) => !s.out[i];
function nextIn(s, i) { for (let k = 1; k <= s.n; k++) { const j = (i + k) % s.n; if (!s.out[j]) return j; } return i; }
// Nächster im Uhrzeigersinn, der noch Karten hat.
export function nextHolding(s, i) { for (let k = 1; k <= s.n; k++) { const j = (i + k) % s.n; if (!s.out[j] && s.hands[j].length) return j; } return i; }

export const openCards = (s) => s.table.filter((p) => p.d === null).map((p) => p.a);
const anyOpen = (s) => s.table.some((p) => p.d === null);

// 'lead' Angriff eröffnen, 'beat' schlagen, 'more' nachlegen oder fertig sein, 'end' Runde vorbei
export function stageOf(s) {
  if (s.phase === 'end') return 'end';
  if (!s.table.length) return 'lead';
  return anyOpen(s) && !s.taking ? 'beat' : 'more';
}
// Wer darf grundsätzlich nachlegen?
export const attacks = (s, i) => i !== s.def && !s.out[i] && s.hands[i].length > 0 && (s.cfg.others || i === s.att);
export function waiting(s) {
  const st = stageOf(s);
  if (st === 'end') return [];
  if (st === 'lead') return [s.att];
  if (st === 'beat') return [s.def];
  const out = [];
  for (let i = 0; i < s.n; i++) if (attacks(s, i) && !s.done[i]) out.push(i);
  return out;
}
const ranksOn = (s) => { const r = new Set(); for (const p of s.table) { r.add(rankOf(p.a)); if (p.d !== null) r.add(rankOf(p.d)); } return r; };

// Karten, die ein Platz gerade anlegen darf.
export function layable(s, i) {
  if (s.phase === 'end') return [];
  if (!s.table.length) return i === s.att ? s.hands[i].slice() : [];
  if (!attacks(s, i) || s.table.length >= s.limit) return [];
  const r = ranksOn(s);
  return s.hands[i].filter((id) => r.has(rankOf(id)));
}
// Weiterschieben: noch nichts geschlagen, gleicher Wert, und der Nächste hat genug Karten, um alles schlagen zu können.
export function shiftable(s) {
  if (!s.cfg.shift || s.phase === 'end' || s.taking || !s.table.length || s.table.some((p) => p.d !== null)) return [];
  const to = nextHolding(s, s.def);
  if (to === s.def || s.table.length + 1 > Math.min(MAX_ATTACK, s.hands[to].length)) return [];
  const r = rankOf(s.table[0].a);
  return s.hands[s.def].filter((id) => rankOf(id) === r);
}
export const lowTrump = (s) => cardOf(s.trump, lowRank(s.cfg.deck));
export function canSwap(s, i) {
  const low = lowTrump(s);
  return !!s.cfg.swap && s.phase !== 'end' && s.deck.length > 0 && s.up !== low && s.hands[i].includes(low) && !s.picked.includes(low);
}

export function legalFor(s, i) {
  const st = stageOf(s);
  const L = { act: waiting(s).includes(i), lay: layable(s, i), room: 0, beat: {}, shift: [], take: false, done: false, swap: canSwap(s, i) };
  if (L.lay.length) L.room = s.limit - s.table.length;
  if (i === s.def && st === 'beat') {
    for (const a of openCards(s)) L.beat[a] = s.hands[i].filter((id) => beats(id, a, s.trump));
    L.shift = shiftable(s);
    L.take = true;
  }
  L.done = st === 'more' && L.act;
  return L;
}

// ---------- Züge ----------
export function clone(s) {
  return {
    ...s, hands: s.hands.map((h) => h.slice()), deck: s.deck.slice(), known: s.known.map((k) => k.slice()), picked: s.picked.slice(), gone: s.gone.slice(),
    table: s.table.map((p) => ({ ...p })), done: s.done.slice(), out: s.out.slice(), fools: s.fools.slice(), history: s.history.slice(), ev: s.ev.slice(),
  };
}
export function applyAction(s, a) { const t = clone(s); applyMut(t, a); return t; }

function event(s, e) {
  if (s.quiet) return;
  s.ev.push({ i: ++s.evn, ...e });
  if (s.ev.length > KEEP_EVENTS) s.ev.splice(0, s.ev.length - KEEP_EVENTS);
}
function drop(list, id) { const k = list.indexOf(id); if (k >= 0) list.splice(k, 1); }
function play(s, seat, id) { drop(s.hands[seat], id); drop(s.known[seat], id); }
function touched(s) { s.tab++; s.done.fill(false); }

export function applyMut(s, a) {
  const i = a.seat;
  if (a.t === 'next') { if (s.phase !== 'end') fail('Die Runde läuft noch.'); again(s, a.seed); s.seq++; return; }
  if (s.phase === 'end') fail('Die Runde ist vorbei.');
  if (!Number.isInteger(i) || i < 0 || i >= s.n || s.out[i]) fail('Du bist in dieser Runde nicht mehr dabei.');
  const bout = s.bout;
  switch (a.t) {
    case 'lay': lay(s, i, a.cards); break;
    case 'beat': beat(s, i, a.card, a.on); break;
    case 'shift': shift(s, i, a.cards); break;
    case 'take': take(s, i); break;
    case 'swap': swap(s, i); break;
    case 'done': {
      if (stageOf(s) !== 'more') fail('Noch ist nicht alles geschlagen.');
      if (!attacks(s, i)) fail('Du darfst hier nicht nachlegen.');
      if (s.done[i]) fail('Du bist schon fertig.');
      s.done[i] = true;
      break;
    }
    default: fail('Ungültiger Zug');
  }
  settle(s);
  // Dass jemand fertig ist, geht die anderen nichts an: Der Stand gilt erst als neu, wenn der Angriff dadurch endet.
  if (a.t !== 'done' || s.bout !== bout || s.phase === 'end') s.seq++;
}

function own(s, i, cards) {
  if (!Array.isArray(cards) || !cards.length) fail('Wähl zuerst eine Karte.');
  if (new Set(cards).size !== cards.length || !cards.every((id) => s.hands[i].includes(id))) fail('Diese Karte hast du nicht.');
}
function lay(s, i, cards) {
  own(s, i, cards);
  if (!s.table.length) {
    if (i !== s.att) fail('Du greifst gerade nicht an.');
    if (cards.some((id) => rankOf(id) !== rankOf(cards[0]))) fail('Mehrere Karten auf einmal müssen den gleichen Wert haben.');
  } else {
    if (i === s.def) fail('Du verteidigst dich gerade.');
    if (!attacks(s, i)) fail('Nachlegen darf nur der Angreifer.');
    const r = ranksOn(s);
    if (!cards.every((id) => r.has(rankOf(id)))) fail('Nachlegen geht nur mit Werten, die schon auf dem Tisch liegen.');
  }
  if (s.table.length + cards.length > s.limit) fail('So viele Karten dürfen hier nicht liegen.');
  const first = !s.table.length;
  for (const id of cards) { play(s, i, id); s.table.push({ a: id, by: i, d: null }); }
  touched(s);
  event(s, { e: 'lay', seat: i, cards: cards.slice(), first, to: s.def });
}
function beat(s, i, id, on) {
  if (i !== s.def) fail('Du wirst gerade nicht angegriffen.');
  if (s.taking) fail('Du nimmst schon auf.');
  own(s, i, [id]);
  const p = s.table.find((x) => x.a === on && x.d === null);
  if (!p) fail('Diese Karte liegt nicht mehr offen.');
  if (!beats(id, on, s.trump)) fail('Diese Karte schlägt nicht.');
  play(s, i, id);
  p.d = id;
  touched(s);
  event(s, { e: 'beat', seat: i, card: id, on });
}
function shift(s, i, cards) {
  if (i !== s.def) fail('Du wirst gerade nicht angegriffen.');
  own(s, i, cards);
  const ok = shiftable(s);
  if (!ok.length || !cards.every((id) => ok.includes(id))) fail('Weiterschieben geht hier nicht.');
  const to = nextHolding(s, i);
  if (s.table.length + cards.length > Math.min(MAX_ATTACK, s.hands[to].length)) fail('Der Nächste hat dafür zu wenige Karten.');
  for (const id of cards) { play(s, i, id); s.table.push({ a: id, by: i, d: null }); }
  s.att = i;
  s.def = to;
  s.limit = Math.min(MAX_ATTACK, s.hands[to].length);
  touched(s);
  event(s, { e: 'shift', seat: i, cards: cards.slice(), to });
}
function take(s, i) {
  if (i !== s.def) fail('Du wirst gerade nicht angegriffen.');
  if (s.taking) fail('Du nimmst schon auf.');
  if (!anyOpen(s)) fail('Es ist nichts offen.');
  s.taking = true;
  touched(s);
  event(s, { e: 'take', seat: i });
}
function swap(s, i) {
  if (!canSwap(s, i)) fail('Tauschen geht gerade nicht.');
  const low = lowTrump(s);
  const got = s.up;
  play(s, i, low);
  s.hands[i].push(got);
  s.known[i].push(got);
  s.up = low;
  s.deck[0] = low;
  event(s, { e: 'swap', seat: i, card: got, low });
}

// ---------- Ende eines Angriffs ----------
function settle(s) {
  if (stageOf(s) !== 'more') return;
  if (s.table.length < s.limit && waiting(s).length) return;
  const def = s.def;
  const cards = s.table.flatMap((p) => (p.d === null ? [p.a] : [p.a, p.d]));
  if (s.taking) {
    for (const id of cards) { s.hands[def].push(id); s.known[def].push(id); if (!s.picked.includes(id)) s.picked.push(id); }
    event(s, { e: 'took', seat: def, cards });
  } else {
    s.gone.push(...cards);
    event(s, { e: 'beaten', seat: def, n: cards.length });
  }
  s.table = [];
  refill(s, def);
  if (!s.deck.length) {
    const max = s.out.reduce((m, x) => Math.max(m, x), 0);
    for (let k = 0; k < s.n; k++) if (!s.out[k] && !s.hands[k].length) { s.out[k] = max + 1; event(s, { e: 'out', seat: k }); }
  }
  const left = [];
  for (let k = 0; k < s.n; k++) if (!s.out[k]) left.push(k);
  if (left.length <= 1) { finish(s, left.length ? left[0] : null); return; }
  startBout(s, s.taking || s.out[def] ? nextIn(s, def) : def);
}
// Erst der Angreifer, dann im Uhrzeigersinn die anderen, der Verteidiger zuletzt.
function refill(s, def) {
  const order = [];
  for (let k = 0; k < s.n; k++) { const i = (s.origin + k) % s.n; if (i !== def && !s.out[i]) order.push(i); }
  order.push(def);
  for (const i of order) {
    const ids = [];
    while (s.deck.length && s.hands[i].length < s.size) { const id = s.deck.pop(); s.hands[i].push(id); ids.push(id); }
    if (!ids.length) continue;
    const up = !s.deck.length;
    if (up) s.known[i].push(s.up);
    event(s, { e: 'draw', seat: i, n: ids.length, ids, up: up ? s.up : undefined });
  }
}
function finish(s, durak) {
  s.phase = 'end';
  s.result = { durak };
  if (durak !== null) { s.fools[durak]++; s.last = durak; }
  s.final = !!s.cfg.until && durak !== null && s.fools[durak] >= s.cfg.until;
  s.history.push({ round: s.round, durak });
  if (s.history.length > 40) s.history.shift();
  event(s, { e: 'end', seat: durak });
}
function again(s, seed) {
  if (!Array.isArray(seed) || !seed.length) fail('Ohne Zufall keine neue Runde.');
  if (s.final) { s.fools.fill(0); s.history = []; s.round = 0; }
  deal(s, seed);
}
