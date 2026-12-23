// Uno: Regel-Engine für alle Versionen. Rein und deterministisch, der Zufall steckt im Zustand (s.rng).
// Der volle Zustand liegt nur beim Spielleiter. Was ein Platz wissen darf, liefert viewFor (view.js).
import { buildDeck, colorOf, symOf, isWild, isNum, pointsOf, SYMS, LIGHT, DARK, CLAIMS } from './cards.js';
import { normalize, deckCopies, problems } from './config.js';

export class RuleError extends Error {}
const HAND = 7;
export const MERCY = 25;

// ---------- Zufall (sfc32, Zustand in s.rng) ----------
// 128 Bit Zustand: Aus der eigenen Hand lässt sich die Mischung nicht durch Ausprobieren zurückrechnen.
// Der Spielleiter mischt vor jedem Zug frischen Zufall dazu (stir).
export function seedRng(seed) {
  const r = Array.isArray(seed) ? seed.map((x) => x >>> 0) : [seed >>> 0, 0x9e3779b9, 0x243f6a88, 1];
  while (r.length < 4) r.push(0);
  r.length = 4;
  const s = { rng: r };
  for (let i = 0; i < 12; i++) rnd(s);
  return s.rng;
}
export function stir(s, words) {
  s.rng = seedRng(s.rng.map((x, i) => (x ^ (words[i] || 0)) >>> 0));
}
function rnd(s) {
  const r = s.rng;
  const t = (r[0] + r[1] + r[3]) >>> 0;
  r[3] = (r[3] + 1) >>> 0;
  r[0] = (r[1] ^ (r[1] >>> 9)) >>> 0;
  r[1] = (r[2] + (r[2] << 3)) >>> 0;
  r[2] = (((r[2] << 21) | (r[2] >>> 11)) + t) >>> 0;
  return t;
}
export function randInt(s, n) {
  const lim = 0x100000000 - (0x100000000 % n);
  let x;
  do { x = rnd(s); } while (x >= lim);
  return x % n;
}
export function shuffleIn(s, a) {
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Kartenwerfer: Karten je Druck. Die Anleitung nennt keine Wahrscheinlichkeiten. Hier kommt in gut der Hälfte
// der Fälle nichts, sonst 1 bis 6 Karten; im Schnitt 1,2 je Druck, also ähnlich viel wie beim normalen Ziehen.
const LAUNCH = [[56, 0], [66, 1], [77, 2], [86, 3], [93, 4], [97, 5], [100, 6]];
export function launch(s) {
  const x = randInt(s, 100);
  return LAUNCH.find(([lim]) => x < lim)[1];
}

// ---------- Zustand ----------
const zeros = (n) => Array(n).fill(0);
const byteCopy = (x) => (x === null || x === undefined ? x : JSON.parse(JSON.stringify(x)));

export function clone(s) {
  return {
    ...s, rng: s.rng.slice(),
    hands: s.hands.map((h) => h.slice()), out: s.out.slice(), pile: s.pile.slice(), disc: s.disc.map((d) => ({ ...d })), aside: s.aside.slice(),
    pending: s.pending && { ...s.pending }, press: s.press && { ...s.press }, claim: s.claim && { ...s.claim }, lc: byteCopy(s.lc),
    give: byteCopy(s.give), team: s.team && { ...s.team }, said: s.said.slice(), lack: s.lack.map((l) => ({ ...l })), scores: s.scores.slice(), wins: s.wins.slice(),
    history: s.history.slice(), winners: s.winners && s.winners.slice(), ev: s.ev.slice(), seen: s.seen && s.seen.slice(),
  };
}

export const face = (s, id) => (s.side ? s.dark[id] : s.faces[id]);
export const otherFace = (s, id) => (s.dark ? (s.side ? s.faces[id] : s.dark[id]) : null);
// Flip: Die unbenutzte Seite einer Handkarte sehen alle. seen merkt sich je Karte, welche Seite schon so zu sehen war
// (1 = hell, 2 = dunkel); nach einem Flip weiß man das noch.
function show(s, ids) { if (s.seen) for (const id of ids) s.seen[id] |= s.side ? 1 : 2; }
export const topOf = (s) => { const d = s.disc[s.disc.length - 1]; return d.as || face(s, d.id); };
export const colorsNow = (s) => (s.side ? DARK : LIGHT);
export const partner = (s, i) => (i + s.n / 2) % s.n;
const isTeams = (s) => s.cfg.variant === 'teams';
export const inPlay = (s, i) => !s.out[i] && !(isTeams(s) && s.hands[i].length === 0);
export const alive = (s) => { let k = 0; for (let i = 0; i < s.n; i++) if (inPlay(s, i)) k++; return k; };

export function next(s, seat, k = 1) {
  let i = seat;
  for (let step = 0; step < k; step++) {
    let guard = 0;
    do { i = (i + s.dir + s.n) % s.n; } while (!inPlay(s, i) && ++guard <= s.n);
  }
  return i;
}

function emit(s, e, o = {}) {
  s.ev.push({ i: ++s.evn, e, ...o });
  if (s.ev.length > 40) s.ev.splice(0, s.ev.length - 40);
}

export function createGame({ seed, players, cfg: raw }) {
  const cfg = normalize(raw);
  const n = players.length;
  const p = problems(cfg, n);
  if (p.length) throw new RuleError(p[0]);
  const s = {
    v: 1, cfg, n, rng: seedRng(seed), seq: 0, evn: 0, ev: [],
    players: players.map((x) => ({ id: x.id, name: x.name, bot: !!x.bot, ...(x.bot ? { lvl: x.lvl } : {}) })),
    round: 0, dealer: 0, scores: zeros(n), wins: zeros(n), history: [],
  };
  s.dealer = randInt(s, n);
  deal(s);
  return s;
}

function deal(s) {
  const { variant } = s.cfg;
  const n = s.n;
  s.round++;
  if (s.round > 1) s.dealer = (s.dealer + 1) % n;
  const deck = buildDeck(variant, deckCopies(variant, n));
  // Die Kartennummern werden mitgemischt: Eine Nummer verrät nichts über die Karte.
  const order = shuffleIn(s, deck.faces.map((_, i) => i));
  s.faces = order.map((i) => deck.faces[i]);
  s.mark = deck.mark ? order.map((i) => deck.mark[i]) : null;
  s.dark = deck.dark ? shuffleIn(s, deck.dark.slice()) : null;
  s.side = 0;
  s.pile = shuffleIn(s, s.faces.map((_, i) => i));
  s.hands = Array.from({ length: n }, () => s.pile.splice(-HAND));
  s.seen = s.dark ? zeros(s.faces.length) : null;
  for (const h of s.hands) show(s, h);
  s.out = Array(n).fill(false);
  s.disc = []; s.aside = [];
  s.dir = 1;
  s.phase = 'turn';
  s.pending = null; s.press = null; s.roul = null; s.claim = null; s.lc = null; s.give = null; s.team = null; s.drawn = null;
  s.open = null; s.said = Array(n).fill(false);
  s.lack = Array.from({ length: n }, () => ({}));
  s.winners = null; s.final = false;
  emit(s, 'deal', { round: s.round, dealer: s.dealer });
  s.turn = next(s, s.dealer);
  startCard(s);
  if (isTeams(s)) {
    // Vor dem ersten Zug gibt jeder seinem Partner eine Karte.
    s.give = { tasks: s.hands.map((_, i) => ({ seat: i, to: partner(s, i), n: 1 })), got: {}, why: 'start', resume: 'turn' };
    s.phase = 'give';
  }
  settle(s);
}

function startCard(s) {
  const v = s.cfg.variant;
  const numberOnly = v === 'nomercy' || v === 'teams' || v === 'liar';
  const noStart = ['wd4', 'wd2', 'whit', 'flip'];
  for (;;) {
    const id = s.pile.pop();
    const f = s.faces[id];
    if (numberOnly ? !isNum(f) : noStart.includes(symOf(f))) { s.pile.splice(randInt(s, s.pile.length + 1), 0, id); continue; }
    s.disc.push({ id });
    s.color = colorOf(f);
    emit(s, 'start', { f });
    if (v === 'wild') return;
    const first = s.turn;
    switch (symOf(f)) {
      case 'skip': emit(s, 'skip', { seat: first }); s.turn = next(s, first); break;
      case 'rev': s.dir = -1; s.turn = s.dealer; break;
      case 'd1': case 'd2': { const k = SYMS[symOf(f)].draw; drawCards(s, first, k, 'pen'); s.turn = next(s, first); break; }
      case 'h2': s.press = { by: first, to: first, left: 2, after: next(s, first) }; s.phase = 'press'; s.turn = first; break;
      default: break;
    }
    return;
  }
}

// ---------- Ziehen ----------
function refill(s) {
  // Solange eine Ansage offen ist, bleibt auch die Karte darunter liegen: Vielleicht wird die obere zurückgenommen.
  const keep = s.claim ? 2 : 1;
  if (s.pile.length || (s.disc.length <= keep && !s.aside.length)) return;
  const top = s.disc.splice(-keep);
  s.pile = s.disc.map((d) => d.id).concat(s.aside);
  s.disc = top; s.aside = [];
  if (s.seen) for (const id of s.pile) s.seen[id] = 0;
  shuffleIn(s, s.pile);
  if (s.pile.length) emit(s, 'reshuffle');
}

function drawCards(s, seat, k, why) {
  const ids = [];
  for (let i = 0; i < k; i++) {
    refill(s);
    if (!s.pile.length) break;
    ids.push(s.pile.pop());
  }
  took(s, seat, ids, why);
  return ids;
}

// Zieht, bis ok(Karte) stimmt (oder nichts mehr da ist oder der Platz ausscheidet).
function drawUntil(s, seat, ok, why) {
  const ids = [];
  const mercyLeft = s.cfg.variant === 'nomercy' ? MERCY - s.hands[seat].length : Infinity;
  let hit = null;
  while (ids.length < mercyLeft) {
    refill(s);
    if (!s.pile.length) break;
    const id = s.pile.pop();
    ids.push(id);
    if (ok(face(s, id))) { hit = id; break; }
  }
  took(s, seat, ids, why);
  return hit;
}

function took(s, seat, ids, why) {
  s.hands[seat].push(...ids);
  show(s, ids);
  if (ids.length) { s.said[seat] = false; s.lack[seat] = {}; if (s.open === seat) s.open = null; }
  emit(s, 'draw', { seat, n: ids.length, ids, why });
  mercy(s, seat);
}

function mercy(s, seat) {
  if (s.cfg.variant !== 'nomercy' || s.out[seat] || s.hands[seat].length < MERCY) return;
  s.aside.push(...s.hands[seat]);
  s.hands[seat] = [];
  s.out[seat] = true;
  emit(s, 'out', { seat });
}

// ---------- Was erlaubt ist ----------
export function matches(s, f) {
  if (isWild(f) || s.color === null) return true;
  return colorOf(f) === s.color || symOf(f) === symOf(topOf(s));
}
const strength = (f) => { const x = SYMS[symOf(f)]; return x ? x.draw || 0 : 0; };

function stackable(s, f) {
  const p = s.pending;
  if (!p || !s.cfg.stack) return false;
  if (p.kind === 'press') return symOf(f) === 'h2';
  if (p.kind !== 'n') return false;
  return strength(f) >= p.v;
}

// Karten, die der Platz jetzt in seinem Zug legen darf (offen oder wahr angesagt).
export function plays(s, seat) {
  const h = s.hands[seat];
  if (s.phase === 'drawn') return s.turn === seat ? [s.drawn] : [];
  if (s.phase !== 'turn' || s.turn !== seat) return [];
  if (s.pending) return h.filter((id) => stackable(s, face(s, id)));
  return h.filter((id) => matches(s, face(s, id)));
}

export function jumps(s, seat) {
  if (!s.cfg.jump || s.phase !== 'turn' || s.pending || s.team || s.turn === seat || !inPlay(s, seat)) return [];
  const t = topOf(s);
  return isWild(t) ? [] : s.hands[seat].filter((id) => face(s, id) === t);
}

export const claimsNow = (s) => CLAIMS.filter((f) => matches(s, f));
const canDoubtJoker = (s, seat) => !!(s.phase === 'turn' && s.turn === seat && s.pending && s.pending.doubt);
export const believer = (s) => next(s, s.claim.seat);

export function legalFor(s, seat) {
  const L = { phase: s.phase, act: false, plays: [], jump: [] };
  if (s.phase === 'end') return L;
  if (s.cfg.uno) {
    const mates = isTeams(s) ? [seat, partner(s, seat)] : [seat];
    L.uno = mates.some((i) => s.open === i || (s.turn === i && (s.phase === 'turn' || s.phase === 'drawn') && s.hands[i].length === 2 && !s.said[i]));
    L.catch = s.open !== null && !mates.includes(s.open) && inPlay(s, seat) ? s.open : null;
  }
  if (!inPlay(s, seat)) return L;
  const mine = s.turn === seat;
  switch (s.phase) {
    case 'turn':
      L.jump = jumps(s, seat);
      if (!mine) break;
      L.act = true;
      L.plays = plays(s, seat);
      if (s.pending) { L.take = s.pending.kind === 'color' ? 'color' : s.pending.n; L.doubt = canDoubtJoker(s, seat); } else if (!s.team) L.draw = true;
      if (s.cfg.variant === 'liar') L.bluff = s.hands[seat].filter((id) => s.mark[id] && !matches(s, face(s, id)));
      break;
    case 'drawn':
      if (!mine) break;
      L.act = true; L.plays = [s.drawn]; L.pass = !s.cfg.until;
      if (s.cfg.variant === 'liar' && s.mark[s.drawn] && !matches(s, face(s, s.drawn))) { L.bluff = [s.drawn]; L.plays = []; }
      break;
    case 'press': if (s.press.by === seat) { L.act = true; L.press = s.press.left; } break;
    case 'roul': if (mine) { L.act = true; L.color = true; } break;
    case 'claim':
      if (s.claim.seat === seat) break;
      L.doubt = true;
      if (believer(s) === seat) { L.act = true; L.believe = true; }
      break;
    case 'place': if (s.lc.todo.includes(seat)) { L.act = true; L.place = s.lc.color; } break;
    case 'judge': if (s.lc.by === seat) { L.act = true; L.judge = Object.keys(s.lc.cards).map(Number); } break;
    case 'give': {
      const t = s.give.tasks.find((x) => x.seat === seat);
      if (t && !s.give.got[seat]) { L.act = true; L.give = { n: t.n, to: t.to }; }
      break;
    }
    default: break;
  }
  return L;
}

// Plätze, auf deren Eingabe das Spiel gerade wartet.
export function waiting(s) {
  if (s.phase === 'end') return [];
  if (s.phase === 'press') return [s.press.by];
  if (s.phase === 'claim') return [believer(s)];
  if (s.phase === 'place') return s.lc.todo.slice();
  if (s.phase === 'judge') return [s.lc.by];
  if (s.phase === 'give') return s.give.tasks.map((t) => t.seat).filter((i) => !s.give.got[i]);
  return [s.turn];
}

// ---------- Züge ----------
export function applyAction(s0, a) {
  const s = clone(s0);
  applyMut(s, a);
  return s;
}

export function applyMut(s, a) {
  if (!a || typeof a !== 'object') throw new RuleError('Ungültiger Zug');
  if (a.t === 'next') { nextRound(s); s.seq++; return s; }
  const seat = a.seat;
  if (!Number.isInteger(seat) || seat < 0 || seat >= s.n) throw new RuleError('Ungültiger Platz');
  if (s.phase === 'end') throw new RuleError('Die Runde ist vorbei');
  if (a.t === 'uno') callUno(s, seat);
  else if (a.t === 'catch') catchUno(s, seat);
  else {
    const L = legalFor(s, seat);
    const fn = Object.hasOwn(MOVES, a.t) ? MOVES[a.t] : null;
    if (!fn) throw new RuleError('Unbekannter Zug');
    fn(s, seat, a, L);
    settle(s);
  }
  s.seq++;
  return s;
}

const need = (ok, msg) => { if (!ok) throw new RuleError(msg); };
// Vergessenes UNO zählt nur, bis der Nächste etwas tut.
const closeOpen = (s) => { s.open = null; };

const MOVES = {
  play(s, seat, a, L) {
    const jump = L.jump.includes(a.card);
    const bluff = !!(L.bluff && L.bluff.includes(a.card));
    need(jump || bluff || L.plays.includes(a.card), 'Diese Karte passt gerade nicht');
    playCard(s, seat, a, { jump, bluff });
  },
  draw(s, seat, a, L) {
    need(L.draw, 'Du kannst gerade nicht ziehen');
    closeOpen(s);
    const color = s.color;
    if (s.cfg.variant === 'extreme') {
      const k = launch(s);
      emit(s, 'press', { by: seat, to: seat, n: k });
      if (k) drawCards(s, seat, k, 'launch');
      if (color) s.lack[seat][color] = 1;
      s.turn = next(s, seat);
      return;
    }
    const fits = (f) => matches(s, f);
    let hit;
    if (s.cfg.until) hit = drawUntil(s, seat, fits, 'draw');
    else { const [id] = drawCards(s, seat, 1, 'draw'); hit = id !== undefined && (fits(face(s, id)) || (s.cfg.variant === 'liar' && s.mark[id])) ? id : null; }
    if (color && inPlay(s, seat)) s.lack[seat][color] = 1;
    if (hit === null || !inPlay(s, seat)) { s.turn = next(s, seat); return; }
    s.phase = 'drawn'; s.drawn = hit;
  },
  pass(s, seat, a, L) {
    need(L.pass, 'Du musst die gezogene Karte legen');
    s.phase = 'turn'; s.drawn = null;
    emit(s, 'pass', { seat });
    s.turn = next(s, seat);
  },
  take(s, seat, a, L) {
    need(L.take, 'Du musst gerade nichts ziehen');
    closeOpen(s);
    takePending(s);
  },
  doubt(s, seat, a, L) {
    need(L.doubt, 'Hier gibt es nichts anzuzweifeln');
    closeOpen(s);
    if (s.phase === 'claim') doubtClaim(s, seat); else doubtJoker(s, seat);
  },
  believe(s, seat, a, L) {
    need(L.believe, 'Das entscheidet der nächste Spieler');
    const c = s.claim;
    closeOpen(s);
    emit(s, 'believe', { seat, who: c.seat });
    settleClaim(s);
  },
  press(s, seat, a, L) {
    need(L.press, 'Du drückst gerade nicht');
    closeOpen(s);
    const p = s.press;
    const k = launch(s);
    p.left--;
    emit(s, 'press', { by: p.by, to: p.to, n: k, left: p.left });
    if (k) drawCards(s, p.to, k, 'launch');
    if (p.left <= 0) { s.press = null; s.phase = 'turn'; s.turn = p.after; }
  },
  color(s, seat, a, L) {
    need(L.color, 'Du wählst gerade keine Farbe');
    need(colorsNow(s).includes(a.color), 'Diese Farbe gibt es nicht');
    closeOpen(s);
    s.color = a.color; s.phase = 'turn'; s.roul = null;
    emit(s, 'color', { seat, color: a.color });
    drawUntil(s, seat, (f) => colorOf(f) === a.color, 'roulette');
    s.turn = next(s, seat);
  },
  place(s, seat, a, L) {
    need(L.place, 'Du legst gerade keine Karte dazu');
    const h = s.hands[seat];
    const i = h.indexOf(a.card);
    need(i >= 0, 'Diese Karte hast du nicht');
    closeOpen(s);
    h.splice(i, 1);
    s.lc.cards[seat] = a.card;
    s.lc.todo = s.lc.todo.filter((x) => x !== seat);
    emit(s, 'place', { seat });
    if (!s.lc.todo.length) s.phase = 'judge';
  },
  accuse(s, seat, a, L) {
    need(L.judge && L.judge.includes(a.target), 'Dort liegt keine Karte zum Aufdecken');
    const id = s.lc.cards[a.target];
    const truth = colorOf(face(s, id)) === s.lc.color;
    emit(s, 'reveal', { seat: a.target, by: seat, f: face(s, id), truth, place: true });
    if (truth) { settlePlaced(s); return; }
    delete s.lc.cards[a.target];
    s.hands[a.target].push(id);
    drawCards(s, a.target, 1, 'lie');
    if (!Object.keys(s.lc.cards).length) settlePlaced(s);
  },
  done(s, seat, a, L) {
    need(L.judge, 'Gerade gibt es nichts aufzudecken');
    settlePlaced(s);
  },
  give(s, seat, a, L) {
    need(L.give, 'Du gibst gerade nichts weiter');
    const cards = Array.isArray(a.cards) ? a.cards : [];
    need(cards.length === L.give.n && new Set(cards).size === cards.length && cards.every((id) => s.hands[seat].includes(id)), `Wähle genau ${L.give.n} ${L.give.n === 1 ? 'Karte' : 'Karten'}`);
    s.give.got[seat] = cards.slice();
    emit(s, 'gives', { seat });
    const g = s.give;
    if (g.tasks.some((t) => !g.got[t.seat])) return;
    // Erst alle nehmen heraus, dann alle bekommen: So tauschen Partner gleichzeitig.
    for (const t of g.tasks) s.hands[t.seat] = s.hands[t.seat].filter((id) => !g.got[t.seat].includes(id));
    for (const t of g.tasks) {
      s.hands[t.to].push(...g.got[t.seat]);
      s.lack[t.to] = {}; s.said[t.to] = false;
      emit(s, 'give', { seat: t.seat, to: t.to, n: t.n, ids: g.got[t.seat], why: g.why });
    }
    s.give = null;
    s.phase = g.resume;
    if (s.phase === 'drawn' && !s.hands[s.turn].includes(s.drawn)) { s.phase = 'turn'; s.drawn = null; s.turn = next(s, s.turn); }
    for (const t of g.tasks) if (s.hands[t.seat].length === 1) emit(s, 'uno', { seat: t.seat });
  },
};

function callUno(s, seat) {
  const mates = isTeams(s) ? [seat, partner(s, seat)] : [seat];
  need(legalFor(s, seat).uno, 'Du hast gerade nicht deine vorletzte Karte');
  const who = mates.includes(s.open) ? s.open : mates.find((i) => s.turn === i && s.hands[i].length === 2);
  if (s.open === who) s.open = null; else s.said[who] = true;
  emit(s, 'uno', { seat: who, by: seat });
}

function catchUno(s, seat) {
  const who = legalFor(s, seat).catch;
  need(who !== null && who !== undefined, 'Hier gibt es niemanden zu erwischen');
  s.open = null;
  emit(s, 'caught', { seat: who, by: seat });
  drawCards(s, who, 2, 'uno');
}

const needsColor = (s, f) => isWild(f) && s.cfg.variant !== 'wild' && symOf(f) !== 'wroul';
export function needsTarget(s, f, left) {
  const y = symOf(f);
  if (y === 'whit' || y === 'at2' || y === 'aswap') return true;
  return y === '7' && !!s.cfg.seven0 && left > 0;
}

function playCard(s, seat, a, { jump, bluff }) {
  const h = s.hands[seat];
  const id = a.card;
  const real = face(s, id);
  let f = real;
  if (bluff) {
    need(claimsNow(s).includes(a.claim), 'Das kannst du hier nicht behaupten');
    f = a.claim;
  }
  const color = needsColor(s, f) ? a.color : colorOf(f);
  if (needsColor(s, f)) need(colorsNow(s).includes(a.color), 'Wähle eine Farbe');
  let target = null;
  if (needsTarget(s, f, h.length - 1)) {
    need(Number.isInteger(a.target) && a.target !== seat && a.target >= 0 && a.target < s.n && inPlay(s, a.target), 'Wähle einen Mitspieler');
    target = a.target;
  }
  closeOpen(s);
  const prev = s.color;
  const hadColor = prev !== null && h.some((x) => x !== id && colorOf(face(s, x)) === prev);
  const stacked = !!s.pending;
  h.splice(h.indexOf(id), 1);
  s.phase = 'turn'; s.drawn = null; s.turn = seat; s.team = null;
  s.color = color;

  // Liar: verdeckte Karten wirken erst, wenn niemand sie angezweifelt hat.
  if (s.mark && s.cfg.variant === 'liar' && s.mark[id]) {
    s.disc.push({ id, as: f });
    s.claim = { seat, id, f, color, target, prev };
    s.phase = 'claim';
    emit(s, 'claim', { seat, f, color, target });
    markUno(s, seat);
    return;
  }
  s.disc.push({ id });
  emit(s, 'play', { seat, f, color: isWild(f) ? color : undefined, jump: jump || undefined, target: target === null ? undefined : target });
  if (symOf(f) === 'all') {
    const same = h.filter((x) => colorOf(face(s, x)) === colorOf(f));
    if (same.length) {
      s.hands[seat] = h.filter((x) => !same.includes(x));
      s.disc.splice(-1, 0, ...same.map((x) => ({ id: x })));
      emit(s, 'all', { seat, n: same.length, color: colorOf(f) });
    }
    s.lack[seat][colorOf(f)] = 1;
  }
  effect(s, seat, f, { id, target, bluff: hadColor && !stacked });
}

// UNO: Entweder ruft die App, oder der Platz muss den Knopf gedrückt haben.
function markUno(s, seat) {
  if (s.hands[seat].length !== 1) { s.said[seat] = false; return; }
  if (!s.cfg.uno) emit(s, 'uno', { seat });
  else if (!s.said[seat]) s.open = seat;
  s.said[seat] = false;
}

function swapHands(s, a, b) {
  [s.hands[a], s.hands[b]] = [s.hands[b], s.hands[a]];
  [s.lack[a], s.lack[b]] = [s.lack[b], s.lack[a]];
  s.said[a] = false; s.said[b] = false;
  emit(s, 'swap', { seat: a, to: b });
  if (s.hands[b].length === 1) emit(s, 'uno', { seat: b });
}

function addPending(s, seat, n, v, extra = {}) {
  const p = s.pending || { kind: 'n', n: 0 };
  s.pending = { kind: p.kind, n: p.n + n, v, from: seat, ...extra };
}

function effect(s, seat, f, { id, target, bluff, called }) {
  const y = symOf(f);
  const empty = s.hands[seat].length === 0;
  const was = s.pending;
  let turn = null;
  if (empty && y === 'aswap') { swapHands(s, seat, target); finish(s, [target], null); return; }
  if (empty && !isTeams(s)) { finish(s, [seat], f, target); return; }
  switch (y) {
    case 'skip': case 'askip': emit(s, 'skip', { seat: next(s, seat) }); turn = next(s, seat, 2); break;
    case 'askip2': emit(s, 'skip', { seat: next(s, seat) }); emit(s, 'skip', { seat: next(s, seat, 2) }); turn = next(s, seat, 3); break;
    case 'every': turn = seat; break;
    case 'rev': case 'arev': s.dir = -s.dir; emit(s, 'rev', { dir: s.dir }); turn = alive(s) === 2 && inPlay(s, seat) ? seat : next(s, seat); break;
    case 'd1': case 'd2': case 'd4': case 'd5': case 'wd6': case 'wd10': case 'ad2': case 'ad4':
      addPending(s, seat, SYMS[y].draw, SYMS[y].draw); break;
    case 'wd2': case 'wd4':
      addPending(s, seat, SYMS[y].draw, SYMS[y].draw, { doubt: !!s.cfg.doubt && !was, bluff }); break;
    case 'wdc': s.pending = { kind: 'color', color: s.color, from: seat, doubt: !!s.cfg.doubt, bluff }; break;
    case 'wr4':
      s.dir = -s.dir; emit(s, 'rev', { dir: s.dir });
      addPending(s, seat, 4, 4);
      // Zu zweit trifft die umgedrehte Richtung den Spieler selbst, außer er gibt damit eine Strafe zurück.
      if (alive(s) === 2 && !was) turn = seat;
      break;
    case 'wroul': s.phase = 'roul'; s.roul = { from: seat }; s.color = null; turn = next(s, seat); break;
    case 'h2': { const n = (was ? was.n : 0) + 2; s.pending = { kind: 'press', n, from: seat }; break; }
    case 'whit': s.press = { by: seat, to: target, left: 2, after: next(s, seat) }; s.phase = 'press'; turn = seat; break;
    case 'at2': drawCards(s, target, 2, 'pen'); break;
    case 'aswap': swapHands(s, seat, target); break;
    case 'flip': flipAll(s); break;
    case 'wlc': {
      const todo = s.players.map((_, i) => i).filter((i) => i !== seat && inPlay(s, i));
      s.lc = { by: seat, color: s.color, cards: {}, todo };
      s.phase = 'place'; turn = seat;
      break;
    }
    case 'wteam': s.team = { from: seat }; turn = partner(s, seat); break;
    case 'wt4': {
      const v = next(s, seat);
      drawCards(s, partner(s, v), 2, 'pen');
      drawCards(s, v, 2, 'pen');
      turn = next(s, v);
      break;
    }
    case '7': if (s.cfg.seven0 && target !== null) swapHands(s, seat, target); break;
    case '0': if (s.cfg.seven0) rotate(s); break;
    default: break;
  }
  if (s.phase === 'end') return;
  s.turn = turn === null ? next(s, seat) : turn;
  if (!called) markUno(s, seat);
  if (isTeams(s) && s.mark[id]) {
    const p = partner(s, seat);
    if (s.hands[seat].length && s.hands[p].length) s.give = { tasks: [{ seat, to: p, n: 1 }, { seat: p, to: seat, n: 1 }], got: {}, why: 'swap', resume: s.phase };
    if (s.give) s.phase = 'give';
  }
}

function rotate(s) {
  const hands = s.hands.slice(); const lack = s.lack.slice();
  for (let i = 0; i < s.n; i++) if (inPlay(s, i)) { const j = next(s, i); hands[j] = s.hands[i]; lack[j] = s.lack[i]; }
  s.hands = hands; s.lack = lack;
  s.said = s.said.map(() => false);
  emit(s, 'rotate', { dir: s.dir });
}

function flipAll(s) {
  s.side = s.side ? 0 : 1;
  s.disc.reverse();
  s.pile.reverse();
  for (const h of s.hands) show(s, h);
  s.color = colorOf(topOf(s));
  s.lack = s.lack.map(() => ({}));
  emit(s, 'flip', { side: s.side });
}

// ---------- Strafen, Anzweifeln ----------
function takePending(s) {
  const p = s.pending;
  const v = s.turn;
  s.pending = null;
  if (p.kind === 'press') { s.press = { by: v, to: v, left: p.n, after: next(s, v) }; s.phase = 'press'; return; }
  if (p.kind === 'color') drawUntil(s, v, (f) => colorOf(f) === p.color, 'pen');
  else drawCards(s, v, p.n, 'pen');
  s.turn = next(s, v);
}

function doubtJoker(s, seat) {
  const p = s.pending;
  emit(s, 'doubt', { by: seat, seat: p.from, truth: !p.bluff });
  if (p.bluff) {
    // Erwischt: Wer geblufft hat, zieht selbst. Der Zweifler spielt normal weiter.
    s.pending = null;
    if (p.kind === 'color') drawUntil(s, p.from, (f) => colorOf(f) === p.color, 'pen'); else drawCards(s, p.from, p.n, 'pen');
    return;
  }
  s.pending = null;
  if (p.kind === 'color') { drawUntil(s, seat, (f) => colorOf(f) === p.color, 'pen'); drawCards(s, seat, 2, 'pen'); } else drawCards(s, seat, p.n + 2, 'pen');
  s.turn = next(s, seat);
}

function doubtClaim(s, by) {
  const c = s.claim;
  const real = face(s, c.id);
  const truth = real === c.f;
  emit(s, 'reveal', { seat: c.seat, by, f: real, truth });
  if (truth) {
    s.disc[s.disc.length - 1] = { id: c.id };
    drawCards(s, by, 1, 'lie');
    settleClaim(s);
    return;
  }
  s.disc.pop();
  s.color = c.prev;
  s.hands[c.seat].push(c.id);
  drawCards(s, c.seat, 1, 'lie');
  s.claim = null;
  s.phase = 'turn';
  s.turn = next(s, c.seat);
}

function settleClaim(s) {
  const c = s.claim;
  s.claim = null;
  s.phase = 'turn';
  // UNO wurde schon beim Ansagen geprüft (called).
  effect(s, c.seat, c.f, { id: c.id, target: c.target, bluff: false, called: true });
}

function settlePlaced(s) {
  const { by, color, cards } = s.lc;
  const seats = Object.keys(cards).map(Number);
  s.disc.splice(-1, 0, ...seats.map((i) => ({ id: cards[i], as: s.faces[cards[i]] })));
  s.lc = null;
  s.phase = 'turn';
  s.color = color;
  emit(s, 'placed', { n: seats.length, color });
  const done = seats.filter((i) => s.hands[i].length === 0);
  if (done.length) { finish(s, done, null); return; }
  for (const i of seats) if (s.hands[i].length === 1) emit(s, 'uno', { seat: i });
  s.turn = next(s, by);
}

// ---------- Nach jedem Zug ----------
// Löst alles auf, wobei niemand etwas entscheiden kann: Strafen ohne Gegenkarte, Team-Joker ohne passende Karte.
function settle(s) {
  for (let guard = 0; guard < 200; guard++) {
    if (s.phase === 'end') return;
    if (s.cfg.variant === 'nomercy' && alive(s) === 1) { finish(s, [s.out.indexOf(false)], null); return; }
    if (isTeams(s) && (s.phase === 'turn' || s.phase === 'drawn') && teamFix(s)) return;
    if (s.phase !== 'turn') return;
    if (s.pending) {
      if (canDoubtJoker(s, s.turn) || plays(s, s.turn).length) return;
      takePending(s);
      continue;
    }
    if (s.team) {
      const p = partner(s, s.team.from);
      s.turn = p;
      if (inPlay(s, p) && plays(s, p).length) return;
      const from = s.team.from;
      s.team = null;
      emit(s, 'teamfail', { seat: p, from });
      drawCards(s, from, 2, 'pen');
      s.turn = next(s, p);
      continue;
    }
    if (!inPlay(s, s.turn)) { s.turn = next(s, s.turn); continue; }
    return;
  }
}

// Teams: Beide leer = gewonnen. Ist einer leer und der andere hat mindestens 2, gibt er die Hälfte ab.
function teamFix(s) {
  const tasks = [];
  for (let i = 0; i < s.n / 2; i++) {
    const a = i; const b = partner(s, i);
    const la = s.hands[a].length; const lb = s.hands[b].length;
    if (!la && !lb) { finish(s, [a, b], topOf(s)); return true; }
    if (!la && lb >= 2) tasks.push({ seat: b, to: a, n: Math.floor(lb / 2) });
    if (!lb && la >= 2) tasks.push({ seat: a, to: b, n: Math.floor(la / 2) });
  }
  if (!tasks.length) return false;
  s.give = { tasks, got: {}, why: 'half', resume: s.phase };
  s.phase = 'give';
  return true;
}

function finish(s, winners, lastFace, target = null) {
  // Eine Ziehkarte als letzte Karte wirkt noch (zählt für die Punkte).
  const w = winners[0];
  const y = lastFace ? symOf(lastFace) : '';
  const v = next(s, w);
  const p = s.pending;
  s.pending = null;
  if (s.cfg.variant !== 'teams' && lastFace && v !== w) {
    if (y === 'wdc') drawUntil(s, v, (f) => colorOf(f) === s.color, 'pen');
    else if (y === 'h2' || y === 'whit') {
      const to = y === 'whit' ? target : v;
      for (let i = 0; i < 2 + (p && p.kind === 'press' ? p.n : 0); i++) { const k = launch(s); emit(s, 'press', { by: y === 'whit' ? w : v, to, n: k }); if (k) drawCards(s, to, k, 'launch'); }
    } else if (y === 'at2') drawCards(s, target, 2, 'pen');
    else if (SYMS[y] && SYMS[y].draw) drawCards(s, v, SYMS[y].draw + (p && p.kind === 'n' ? p.n : 0), 'pen');
  }
  const pts = s.hands.map((h) => h.reduce((x, id) => x + pointsOf(face(s, id), s.cfg.variant), 0));
  let gain = 0;
  for (let i = 0; i < s.n; i++) if (!winners.includes(i)) gain += s.out[i] ? 250 : pts[i];
  s.phase = 'end'; s.turn = null; s.press = null; s.roul = null; s.claim = null; s.lc = null; s.give = null; s.team = null; s.drawn = null; s.open = null;
  s.winners = winners.slice();
  for (const i of winners) { s.wins[i]++; s.scores[i] += gain; }
  s.final = s.cfg.length === 'runde' || winners.some((i) => s.scores[i] >= s.cfg.target);
  s.history.push({ round: s.round, winners: winners.slice(), gain, left: s.hands.map((h) => h.length), out: s.out.slice() });
  if (s.history.length > 60) s.history.shift();
  emit(s, 'end', { winners: winners.slice(), gain });
}

function nextRound(s) {
  need(s.phase === 'end', 'Die Runde läuft noch');
  if (s.final && s.cfg.length === 'punkte') { s.scores = zeros(s.n); s.history = []; }
  deal(s);
}
