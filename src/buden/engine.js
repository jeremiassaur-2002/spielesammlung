// Budenbesitzer: die Regeln. Läuft nur beim Spielleiter; act ändert den Stand oder wirft RuleError. Der Stand ist reines JSON.
// Offen liegt alles außer dem Stapel der Durchsagen, den Losen und den Geboten einer laufenden Versteigerung (view.js).
import { RuleError } from '../partie.js';
import { FIELDS, SIZE, OWNABLE, members, KASSE, LOHN, LOTS, FARE, HALTS, MAX_LEVEL, ZELT, SET, tariff, chainCost, half, redeemCost, at } from './plan.js';
import { CARDS, CARD_IDS } from './cards.js';

export const MAX_OFFERS = 6; // Angebote je Zug
export const MAX_COUNTER = 4; // Gegenangebote hintereinander
export const RAISE = 10; // so viel mehr muss ein offenes Gebot mindestens sein
export const TICK_MAX = 45000; // längere Lücken zählen nicht: Dann war der Spielleiter weg
const BANK = -1; const ALL = -2;
const no = (t) => { throw new RuleError(t); };
const range = (n) => Array.from({ length: n }, (_, i) => i);

export function createGame({ players, cfg, rnd, now = 0, after = null }) {
  const n = players.length;
  const first = after ? (after.first + 1) % n : rnd.int(n);
  const s = {
    v: 1, cfg, n, players: players.map(({ id, name, bot, lvl }) => ({ id, name, bot: !!bot, ...(lvl ? { lvl } : {}) })),
    phase: 'roll', turn: first, first, round: 1, moves: 0,
    cash: players.map(() => cfg.cash), pos: players.map(() => KASSE), out: players.map(() => false),
    back: players.map(() => false), skip: players.map(() => false), tickets: players.map(() => 0), vouchers: players.map(() => 0),
    own: FIELDS.map(() => -1), lvl: FIELDS.map(() => 0), pawn: FIELDS.map(() => false),
    dice: null, again: false, extra: 0, card: null, deck: rnd.shuffle(CARD_IDS), pile: [], effect: null, hat: 0,
    debt: null, due: null, offer: null, offers: 0, offerNo: after ? after.offerNo : 0, auction: null,
    left: cfg.end === 'zeit' ? cfg.minutes * 60000 : null, at: now, last: false, winner: null,
    stat: players.map(() => ({ earned: 0, paid: 0, laps: 0, best: 0 })), ev: [], evn: after ? after.evn : 0,
  };
  say(s, 'start', { seat: first });
  return s;
}
function say(s, e, o = {}) { s.ev.push({ i: ++s.evn, e, ...o }); if (s.ev.length > 40) s.ev.shift(); }

// ---------- Nachsehen (auch für Oberfläche und Computer, nur mit offenen Angaben) ----------
export const stallsOf = (s, p) => OWNABLE.filter((f) => s.own[f] === p);
export const countOf = (s, p, g) => members[g].filter((f) => s.own[f] === p).length;
export const alive = (s) => range(s.n).filter((i) => !s.out[i]);
export const levels = (s, p) => stallsOf(s, p).reduce((a, f) => a + s.lvl[f], 0);
export const hasSet = (s, p, g) => g !== 'halt' && countOf(s, p, g) === SET;
export const groupLit = (s, g) => members[g].some((f) => s.lvl[f] > 0);
// Ohne Uhr wird es irgendwann Abend: Ab Runde 30 steigt der Eintritt alle zehn Runden um ein Viertel, damit jede Partie endet.
export const evening = (s) => (s.cfg.end === 'letzter' && s.round >= 30 ? 25 * (Math.floor(s.round / 10) - 2) : 0);
export function rent(s, f, { effect = s.effect, lvl = s.lvl[f] } = {}) {
  const p = s.own[f]; const x = FIELDS[f];
  if (p < 0 || s.pawn[f]) return 0;
  if (x.k === 'halt') return FARE[countOf(s, p, 'halt')];
  const k = effect ? effect.k : '';
  const l = k === 'ausfall' ? 0 : lvl;
  let r = tariff(f)[l] * (l === 0 && hasSet(s, p, x.g) ? 2 : 1);
  if (k === 'regen') r = Math.ceil(r / 2);
  if (k === 'andrang' || (k === 'motto' && effect.g === x.g)) r *= 2;
  return Math.round(r * (1 + evening(s) / 100));
}
// Wert für die Abrechnung: Geld, Kaufpreise und was in Lichterketten steckt. Was verpfändet ist, zählt ohne das Auslösen.
export const stallWorth = (s, f) => FIELDS[f].price - (s.pawn[f] ? redeemCost(f) : 0) + (s.lvl[f] ? s.lvl[f] * chainCost(f) : 0);
export const worth = (s, p) => s.cash[p] + stallsOf(s, p).reduce((a, f) => a + stallWorth(s, f), 0);
// Was man sofort zu Geld machen kann.
const raisable = (s, p) => stallsOf(s, p).reduce((a, f) => a + (s.pawn[f] ? 0 : half(FIELDS[f].price)) + (s.lvl[f] ? s.lvl[f] * half(chainCost(f)) : 0), 0);
export const liquid = (s, p) => s.cash[p] + raisable(s, p);
export const buildCost = (s, p, f) => (s.vouchers[p] && s.lvl[f] < ZELT - 1 ? 0 : chainCost(f));
// Warum man hier nicht ausbauen kann, sonst ''.
export function buildBlock(s, p, f) {
  if (FIELDS[f].k !== 'bude' || s.own[f] !== p) return 'fremd';
  if (s.lvl[f] >= MAX_LEVEL) return 'fertig';
  if (!hasSet(s, p, FIELDS[f].g)) return 'sorte';
  if (members[FIELDS[f].g].some((x) => s.pawn[x])) return 'pfand';
  if (s.cash[p] < buildCost(s, p, f)) return 'geld';
  return '';
}
// Warum man diese Bude nicht verpfänden kann, sonst ''.
export const pawnBlock = (s, p, f) => (!FIELDS[f].price || s.own[f] !== p ? 'fremd' : s.pawn[f] ? 'schon' : s.lvl[f] ? 'ketten' : '');
// Handeln geht nur ohne Lichterketten in der ganzen Sorte.
export const tradable = (s, f) => FIELDS[f].k === 'halt' || !groupLit(s, FIELDS[f].g);
export function ranking(s) {
  return range(s.n).sort((a, b) => (s.out[a] ? 1 : 0) - (s.out[b] ? 1 : 0) || (s.winner === b) - (s.winner === a) || worth(s, b) - worth(s, a) || (a - s.first + s.n) % s.n - (b - s.first + s.n) % s.n);
}
// Wer gerade etwas tun muss.
export function waiting(s) {
  if (s.phase === 'over') return [];
  if (s.offer) return [s.offer.to];
  if (s.phase === 'auction') return s.auction.open ? [s.auction.turn] : alive(s).filter((i) => s.auction.bids[i] === null);
  return [s.turn];
}

// ---------- Geld ----------
const toBank = (s, n) => { if (s.cfg.hat) s.hat += n; };
function give(s, p, n, why, o = {}) { if (n > 0) { s.cash[p] += n; say(s, 'get', { seat: p, n, why, ...o }); } }
// Der, der dran ist, muss zahlen. Reicht das Geld nicht, bleibt die Schuld stehen, bis er etwas verkauft hat.
function charge(s, to, n, why, f) {
  if (n <= 0) { after(s); return; }
  s.debt = { to, n, why, ...(f === undefined ? {} : { f }) };
  if (s.cash[s.turn] < n) { s.phase = 'debt'; say(s, 'short', { seat: s.turn, n }); }
  settle(s);
}
function settle(s) {
  const d = s.debt; const p = s.turn;
  if (!d || s.cash[p] < d.n) return;
  s.debt = null;
  s.cash[p] -= d.n;
  if (d.to === BANK) toBank(s, d.n);
  else if (d.to === ALL) { const l = alive(s).filter((i) => i !== p); for (const i of l) s.cash[i] += d.n / l.length; }
  else { s.cash[d.to] += d.n; if (d.why === 'eintritt' || d.why === 'fahrt') { s.stat[p].paid += d.n; s.stat[d.to].earned += d.n; s.stat[d.to].best = Math.max(s.stat[d.to].best, d.n); } }
  say(s, 'pay', { seat: p, to: d.to, n: d.n, why: d.why, ...(d.f === undefined ? {} : { f: d.f }) });
  after(s);
}
// Pleite heißt raus: Alles wird zu Geld gemacht, das bekommt, wem man etwas schuldet. Die Buden sind wieder frei.
function broke(s) {
  const p = s.turn; const d = s.debt; s.debt = null; s.offer = null;
  let n = Math.min(liquid(s, p), d.n);
  for (const f of stallsOf(s, p)) { s.own[f] = -1; s.lvl[f] = 0; s.pawn[f] = false; }
  s.cash[p] = 0; s.tickets[p] = 0; s.vouchers[p] = 0; s.back[p] = false; s.skip[p] = false; s.out[p] = true;
  if (d.to === ALL) { const l = alive(s); n = Math.floor(n / l.length); for (const i of l) s.cash[i] += n; n *= l.length; } else if (d.to === BANK) toBank(s, n);
  else { s.cash[d.to] += n; s.stat[d.to].earned += n; }
  say(s, 'broke', { seat: p, to: d.to, n });
  if (alive(s).length < 2) { finish(s); return; }
  nextTurn(s);
}

// ---------- Zug ----------
function finish(s) {
  s.phase = 'over'; s.offer = null; s.auction = null; s.card = null; s.debt = null; s.effect = null;
  s.winner = alive(s).sort((a, b) => worth(s, b) - worth(s, a) || (a - s.first + s.n) % s.n - (b - s.first + s.n) % s.n)[0];
  say(s, 'win', { seat: s.winner });
}
function nextTurn(s) {
  Object.assign(s, { dice: null, again: false, extra: 0, card: null, offer: null, offers: 0, auction: null, due: null });
  const rel = (i) => (i - s.first + s.n) % s.n;
  for (let k = 0; k < 2 * s.n + 2; k++) {
    const old = s.turn;
    do s.turn = (s.turn + 1) % s.n; while (s.out[s.turn]);
    if (rel(s.turn) <= rel(old)) { if (s.last) { finish(s); return; } s.round++; if (evening(s) && s.round % 10 === 0) say(s, 'evening', { n: evening(s) }); }
    if (s.effect && s.effect.by === s.turn) { say(s, 'calm', { k: s.effect.k }); s.effect = null; }
    if (!s.skip[s.turn]) break;
    s.skip[s.turn] = false;
    say(s, 'skip', { seat: s.turn });
  }
  // Ist der Auslöser ausgeschieden, endet die Wirkung sofort.
  if (s.effect && s.out[s.effect.by]) { say(s, 'calm', { k: s.effect.k }); s.effect = null; }
  s.phase = 'roll'; s.moves++;
  say(s, 'turn', { seat: s.turn });
}
// Das Feld ist abgehandelt: mitfahren, noch einmal würfeln oder ausbauen und fertig.
function after(s) {
  if (s.due === 'fahrt') { s.due = null; s.phase = 'ride'; return; }
  s.due = null;
  if (s.again) { s.again = false; s.dice = null; s.phase = 'roll'; s.moves++; say(s, 'again', { seat: s.turn }); return; }
  s.phase = 'main';
}
function step(s, n) {
  const p = s.turn; const from = s.pos[p]; const dir = n < 0 ? -1 : 1;
  const to = ((from + n) % SIZE + SIZE) % SIZE;
  s.pos[p] = to;
  say(s, 'move', { seat: p, from, to, dir });
  if (dir > 0 && to < from) { s.stat[p].laps++; give(s, p, LOHN, 'kasse'); }
}
function jump(s, to) {
  const p = s.turn;
  say(s, 'jump', { seat: p, from: s.pos[p], to });
  s.pos[p] = to;
}
function land(s) {
  const p = s.turn; const f = s.pos[p]; const x = FIELDS[f];
  if (x.k === 'halt') s.due = 'fahrt';
  if (x.price) {
    const o = s.own[f];
    if (o === p) { after(s); return; }
    if (o < 0) { s.phase = 'buy'; return; }
    if (!rent(s, f)) { say(s, 'closed', { seat: p, to: o, f }); after(s); return; }
    if (s.tickets[p]) { s.phase = 'ticket'; return; }
    charge(s, o, rent(s, f), x.k === 'halt' ? 'fahrt' : 'eintritt', f);
    return;
  }
  if (x.k === 'los') { s.phase = 'lots'; return; }
  if (x.k === 'spiegel') { const slow = s.cfg.mirror === 'aussetzen'; (slow ? s.skip : s.back)[p] = true; if (slow) s.again = false; say(s, 'mirror', { seat: p, slow }); }
  if (x.k === 'wiese') { if (s.hat) { const n = s.hat; s.hat = 0; give(s, p, n, 'hut'); } else say(s, 'rest', { seat: p }); }
  if (x.k === 'ansage') { draw(s); return; }
  after(s);
}
function draw(s) {
  // Der Stapel wird neu gemischt, sobald er leer ist (in play, dort gibt es Zufall).
  s.card = s.deck.pop(); s.pile.push(s.card);
  s.phase = 'card';
  say(s, 'card', { seat: s.turn, card: s.card });
}
function play(s, rnd) {
  const p = s.turn; const c = CARDS[s.card]; s.card = null;
  if (!s.deck.length) { s.deck = rnd.shuffle(s.pile); s.pile = []; }
  const others = alive(s).filter((i) => i !== p);
  if (c.get) give(s, p, c.get, 'ansage');
  if (c.pay) { charge(s, BANK, c.pay, 'ansage'); return; }
  if (c.perLevel) { charge(s, BANK, c.perLevel * levels(s, p), 'strom'); return; }
  if (c.perStall) give(s, p, c.perStall * stallsOf(s, p).length, 'ansage');
  if (c.fromAll) { let n = 0; for (const i of others) { const x = Math.min(c.fromAll, s.cash[i]); s.cash[i] -= x; n += x; } give(s, p, n, 'alle'); }
  if (c.toAll) { charge(s, ALL, c.toAll * others.length, 'limo'); return; }
  if (c.die) { const d = rnd.die(); say(s, 'pony', { seat: p, d }); step(s, d); land(s); return; }
  if (c.goto) { jump(s, at(c.goto)); land(s); return; }
  if (c.ticket) { s.tickets[p]++; say(s, 'ticket', { seat: p }); }
  if (c.voucher) { s.vouchers[p]++; say(s, 'voucher', { seat: p }); }
  if (c.richest) { const top = pickOne(s, 1); const n = Math.min(c.richest, s.cash[top]); s.cash[top] -= n; toBank(s, n); say(s, 'taxed', { seat: top, n }); }
  if (c.poorest) { const low = pickOne(s, -1); let n = 0; for (const i of alive(s)) if (i !== low) { const x = Math.min(c.poorest, s.cash[i]); s.cash[i] -= x; n += x; } give(s, low, n, 'orchester'); }
  if (c.effect) { s.effect = { k: c.effect, by: p, ...(c.effect === 'motto' ? { g: rnd.pick(Object.keys(members).filter((g) => g !== 'halt')) } : {}) }; say(s, 'effect', { seat: p, ...s.effect }); }
  after(s);
}
// Meistes (dir 1) oder wenigstes Bargeld; bei Gleichstand, wer als Nächstes dran wäre.
const pickOne = (s, dir) => range(s.n).map((k) => (s.turn + k) % s.n).filter((i) => !s.out[i]).reduce((a, i) => ((s.cash[i] - s.cash[a]) * dir > 0 ? i : a));

// ---------- Versteigern ----------
// verdeckt: Alle bieten einmal gleichzeitig. offen: reihum immer höher, wer passt, ist raus.
function openAuction(s) {
  const f = s.pos[s.turn]; const open = s.cfg.auction === 'offen';
  s.phase = 'auction';
  s.auction = { f, open, bids: range(s.n).map((i) => (open ? 0 : s.out[i] || !s.cash[i] ? 0 : null)), ...(open ? { in: range(s.n).map((i) => !s.out[i] && s.cash[i] >= RAISE), by: -1, turn: s.turn } : {}) };
  say(s, 'auction', { f });
  if (open) nextBidder(s); else if (!waiting(s).length) closeAuction(s);
}
function nextBidder(s) {
  const a = s.auction; const high = a.by < 0 ? 0 : a.bids[a.by];
  for (let i = 0; i < s.n; i++) if (a.in[i] && i !== a.by && s.cash[i] < high + RAISE) a.in[i] = false;
  if (!a.in.some((x, i) => x && i !== a.by)) { closeAuction(s); return; }
  do a.turn = (a.turn + 1) % s.n; while (!a.in[a.turn] || a.turn === a.by);
}
function closeAuction(s) {
  const { f, bids, open } = s.auction; s.auction = null;
  // Gleich hohe Gebote: Es gewinnt, wer als Nächstes an der Reihe wäre.
  const order = range(s.n).map((k) => (s.turn + 1 + k) % s.n);
  const win = order.reduce((a, i) => (bids[i] > (a < 0 ? 0 : bids[a]) ? i : a), -1);
  if (win >= 0) { s.cash[win] -= bids[win]; s.own[f] = win; }
  say(s, 'sold', { seat: win, f, n: win < 0 ? 0 : bids[win], bids: bids.slice(), open });
  after(s);
}

// ---------- Handeln ----------
const list = (x) => Array.isArray(x) && x.length <= OWNABLE.length && x.every((f) => OWNABLE.includes(f)) && new Set(x).size === x.length;
const money = (x) => Number.isInteger(x) && x >= 0 && x < 1e6;
// give: Buden und Geld vom Anbieter, get: Buden und Geld vom anderen
export function offerBlock(s, from, to, { give: g, gm, get: r, rm }) {
  if (!list(g) || !list(r) || !money(gm) || !money(rm)) return 'Ungültiges Angebot';
  if (!Number.isInteger(to) || to < 0 || to >= s.n || to === from || s.out[to] || s.out[from]) return 'Mit diesem Platz kannst du nicht handeln';
  if (!g.length && !r.length) return 'Leg mindestens eine Bude dazu';
  if (gm && rm) return 'Geld kann nur in eine Richtung gehen';
  if (!g.length && !gm) return 'Dafür musst du auch etwas geben';
  if (!r.length && !rm) return 'Dafür musst du auch etwas bekommen';
  if (!g.every((f) => s.own[f] === from) || !r.every((f) => s.own[f] === to)) return 'Eine der Buden hat inzwischen den Besitzer gewechselt';
  if (![...g, ...r].every((f) => tradable(s, f))) return 'Erst müssen die Lichterketten dieser Sorte ab';
  if (s.cash[from] < gm || s.cash[to] < rm) return 'So viel Geld ist nicht da';
  return '';
}
function putOffer(s, from, a, depth) {
  const x = { give: a.give, gm: a.gm, get: a.get, rm: a.rm };
  const err = offerBlock(s, from, a.to, x);
  if (err) no(err);
  s.offer = { id: ++s.offerNo, from, to: a.to, depth, ...x };
  say(s, depth ? 'counter' : 'offer', { seat: from, to: a.to });
}
function deal(s) {
  const o = s.offer; s.offer = null;
  const err = offerBlock(s, o.from, o.to, o);
  if (err) no(err);
  for (const f of o.give) s.own[f] = o.to;
  for (const f of o.get) s.own[f] = o.from;
  s.cash[o.from] += o.rm - o.gm; s.cash[o.to] += o.gm - o.rm;
  say(s, 'deal', { seat: o.from, to: o.to, give: o.give, gm: o.gm, get: o.get, rm: o.rm });
  settle(s);
}

// ---------- Züge ----------
const OWN_TURN = ['roll', 'buy', 'debt', 'main', 'ride'];
export function act(s, seat, a, rnd, now = 0) {
  if (seat === -1) { if (a.t !== 'tick') no('Ungültiger Zug'); tick(s, now); return; }
  if (s.phase === 'over') no('Die Partie ist vorbei');
  if (s.out[seat]) no('Du bist schon ausgeschieden');
  tick(s, now);
  const my = seat === s.turn; const { offer: o } = s;
  // Antworten auf ein Angebot; solange eines offen ist, ruht alles andere.
  if (a.t === 'answer' || a.t === 'counter' || a.t === 'cancel') {
    if (!o || o.id !== a.id) no('Das Angebot gilt nicht mehr');
    if (a.t === 'cancel') { if (seat !== o.from) no('Das ist nicht dein Angebot'); s.offer = null; say(s, 'nodeal', { seat, to: o.to, mine: true }); return; }
    if (seat !== o.to) no('Das Angebot ist nicht für dich');
    if (a.t === 'counter') { if (o.depth >= MAX_COUNTER) no('Genug gefeilscht: annehmen oder ablehnen'); s.offer = null; putOffer(s, seat, { ...a, to: o.from }, o.depth + 1); return; }
    if (a.yes) deal(s); else { s.offer = null; say(s, 'nodeal', { seat, to: o.from }); }
    return;
  }
  if (o) no('Erst muss das Angebot beantwortet werden');
  if (a.t === 'bid') {
    if (s.phase !== 'auction' || s.auction.f !== a.f) no('Die Versteigerung ist vorbei');
    if (!money(a.n) || a.n > s.cash[seat]) no('So viel Geld hast du nicht');
    const { auction: x } = s;
    if (x.open) {
      if (x.turn !== seat) no('Du bist beim Bieten nicht dran');
      if (!a.n) x.in[seat] = false;
      else { if (a.n < (x.by < 0 ? 0 : x.bids[x.by]) + RAISE) no(`Biete mindestens ${RAISE} mehr`); x.bids[seat] = a.n; x.by = seat; }
      say(s, 'bid', { seat, f: a.f, n: a.n });
      nextBidder(s);
      return;
    }
    if (x.bids[seat] !== null) no('Du hast schon geboten');
    x.bids[seat] = a.n;
    if (!waiting(s).length) closeAuction(s);
    return;
  }
  if (!my) no('Du bist nicht dran');
  const need = (ph, t = 'Das geht gerade nicht') => { if (s.phase !== ph) no(t); };
  const f = s.pos[seat];
  switch (a.t) {
    case 'roll': {
      need('roll');
      const d = rnd.dice(2); s.dice = d;
      s.again = d[0] === d[1] && s.extra < 2; if (s.again) s.extra++;
      const back = s.back[seat]; s.back[seat] = false;
      say(s, 'roll', { seat, dice: d, back });
      step(s, (d[0] + d[1]) * (back ? -1 : 1));
      land(s);
      return;
    }
    case 'buy':
      need('buy');
      if (s.cash[seat] < FIELDS[f].price) no('Dafür reicht dein Geld nicht');
      s.cash[seat] -= FIELDS[f].price; s.own[f] = seat;
      say(s, 'buy', { seat, f, n: FIELDS[f].price });
      after(s);
      return;
    case 'pass':
      need('buy');
      if (s.cfg.auction === 'aus') { say(s, 'pass', { seat, f }); after(s); } else openAuction(s);
      return;
    case 'ticket':
      need('ticket');
      if (a.use) { s.tickets[seat]--; say(s, 'free', { seat, to: s.own[f], f }); after(s); } else charge(s, s.own[f], rent(s, f), FIELDS[f].k === 'halt' ? 'fahrt' : 'eintritt', f);
      return;
    case 'lot': {
      need('lots');
      if (![0, 1, 2].includes(a.i)) no('Dieses Los gibt es nicht');
      const l = rnd.shuffle(LOTS);
      say(s, 'lot', { seat, pick: a.i, lots: l });
      give(s, seat, l[a.i], 'los');
      after(s);
      return;
    }
    case 'ok': need('card'); play(s, rnd); return;
    case 'ride': {
      need('ride');
      if (!a.go) { after(s); return; }
      const to = HALTS[(HALTS.indexOf(f) + 1) % HALTS.length];
      say(s, 'ride', { seat });
      step(s, (to - f + SIZE) % SIZE);
      // Die Fahrkarte ist schon bezahlt. Eine freie Haltestelle kann man am Ziel noch kaufen.
      if (s.own[to] < 0) s.phase = 'buy'; else after(s);
      return;
    }
    case 'build': {
      if (!['roll', 'main'].includes(s.phase)) no('Ausbauen geht vor dem Würfeln oder am Ende deines Zugs');
      const why = FIELDS[a.f] ? buildBlock(s, seat, a.f) : 'fremd';
      if (why) no({ fremd: 'Das ist nicht deine Bude', fertig: 'Hier steht schon ein Festzelt', sorte: 'Dafür brauchst du alle drei Buden dieser Sorte', pfand: 'Erst musst du alle Buden dieser Sorte auslösen', geld: 'Dafür reicht dein Geld nicht' }[why]);
      const n = buildCost(s, seat, a.f);
      if (!n) s.vouchers[seat]--;
      s.cash[seat] -= n; s.lvl[a.f]++;
      say(s, 'build', { seat, f: a.f, l: s.lvl[a.f], n });
      return;
    }
    // Eine Stufe wieder abnehmen: Die Hälfte kommt zurück.
    case 'sell': {
      if (!OWN_TURN.includes(s.phase)) no('Das geht gerade nicht');
      if (!OWNABLE.includes(a.f) || s.own[a.f] !== seat) no('Das ist nicht deine Bude');
      if (!s.lvl[a.f]) no('Hier hängt keine Lichterkette');
      const n = half(chainCost(a.f));
      say(s, 'sell', { seat, f: a.f, l: s.lvl[a.f], n });
      s.lvl[a.f]--; s.cash[seat] += n;
      settle(s);
      return;
    }
    case 'pawn': {
      if (!OWN_TURN.includes(s.phase)) no('Das geht gerade nicht');
      const why = OWNABLE.includes(a.f) ? pawnBlock(s, seat, a.f) : 'fremd';
      if (why) no({ fremd: 'Das ist nicht deine Bude', schon: 'Sie ist schon verpfändet', ketten: 'Erst müssen die Lichterketten ab' }[why]);
      const n = half(FIELDS[a.f].price);
      s.pawn[a.f] = true; s.cash[seat] += n;
      say(s, 'pawn', { seat, f: a.f, n });
      settle(s);
      return;
    }
    case 'redeem': {
      if (!['roll', 'main'].includes(s.phase)) no('Auslösen geht vor dem Würfeln oder am Ende deines Zugs');
      if (!OWNABLE.includes(a.f) || s.own[a.f] !== seat || !s.pawn[a.f]) no('Hier gibt es nichts auszulösen');
      const n = redeemCost(a.f);
      if (s.cash[seat] < n) no('Dafür reicht dein Geld nicht');
      s.pawn[a.f] = false; s.cash[seat] -= n;
      say(s, 'redeem', { seat, f: a.f, n });
      return;
    }
    case 'offer':
      if (!OWN_TURN.includes(s.phase)) no('Das geht gerade nicht');
      if (s.offers >= MAX_OFFERS) no('In diesem Zug hast du genug angeboten');
      putOffer(s, seat, a, 0);
      s.offers++;
      return;
    case 'broke':
      need('debt');
      if (liquid(s, seat) >= s.debt.n) no('Du kannst noch etwas verpfänden oder abbauen');
      broke(s);
      return;
    case 'end': need('main'); nextTurn(s); return;
    default: no('Ungültiger Zug');
  }
}
// Spielzeit: läuft nur, solange der Spielleiter da ist. Danach wird die Runde zu Ende gespielt.
function tick(s, now) {
  if (s.left === null) return;
  const d = Math.max(0, Math.min(TICK_MAX, now - s.at)); s.at = now;
  s.left = Math.max(0, s.left - d);
  if (!s.left && !s.last && s.phase !== 'over') { s.last = true; say(s, 'late'); }
}
