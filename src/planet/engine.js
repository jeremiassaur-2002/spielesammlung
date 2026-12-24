// Planetensiedler: Spielregeln. Rein und deterministisch, der Zufall steckt im Zustand (s.rng).
// Der volle Zustand liegt nur beim Spielleiter. Was ein Platz wissen darf, liefert viewFor (view.js).
import { RuleError } from '../partie.js';
import { makePlanet, graph } from './planet.js';
import { normalize, problems, sizeFor } from './config.js';
import {
  COST, CARDS, GOALS, FIXED_GOALS, sum, covers, isPack, isDig, freeSpot, domeSpots, canRoad, stormSpots, victims, yieldAt,
  rate, atShip, store, progress, allPoints, points,
} from './rules.js';

export { RuleError };
const no = (text) => { throw new RuleError(text); };
const MAX_OFFERS = 12; // je Zug

// ---------- Zufall (sfc32, Zustand in s.rng) ----------
// Der Spielleiter mischt vor jedem Zug frischen Zufall dazu (stir, siehe game.js).
export function seedRng(seed) {
  const r = Array.isArray(seed) ? seed.map((x) => x >>> 0) : [seed >>> 0, 0x9e3779b9, 0x243f6a88, 1];
  while (r.length < 4) r.push(0);
  r.length = 4;
  const s = { rng: r };
  for (let i = 0; i < 12; i++) rnd(s);
  return s.rng;
}
export function stir(s, words) { s.rng = seedRng(s.rng.map((x, i) => (x ^ (words[i] || 0)) >>> 0)); }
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
function shuffleIn(s, a) {
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- Zustand ----------
// Der Planet ändert sich nie und wird deshalb nicht mitkopiert.
export function clone(s) {
  return {
    ...s, rng: s.rng.slice(), own: s.own.slice(), lvl: s.lvl.slice(), road: s.road.slice(), res: s.res.map((r) => r.slice()), cards: s.cards.map((c) => c.slice()),
    deck: s.deck.slice(), used: s.used.slice(), goals: s.goals.map((g) => ({ ...g })), stat: s.stat.map((x) => ({ ...x })), drop: { ...s.drop }, rolls: s.rolls.slice(),
    offer: s.offer && { ...s.offer, answers: { ...s.offer.answers } }, ev: s.ev.slice(),
  };
}
function emit(s, e, o = {}) {
  s.ev.push({ i: ++s.evn, e, ...o });
  if (s.ev.length > 40) s.ev.splice(0, s.ev.length - 40);
}

// after: vorige Partie am selben Tisch, damit Stand und Ereignisse weiterzählen
export function createGame({ seed, players, cfg: raw, after = null }) {
  const cfg = normalize(raw);
  const n = players.length;
  const p = problems(cfg, n);
  if (p.length) throw new RuleError(p[0]);
  const s = {
    v: 1, cfg, n, rng: seedRng(seed), seq: after ? after.seq + 1 : 0, evn: after ? after.evn : 0, ev: [],
    players: players.map((x) => ({ id: x.id, name: x.name, bot: !!x.bot, ...(x.bot ? { lvl: x.lvl } : {}) })),
  };
  const size = sizeFor(cfg, n);
  const shapeRng = cfg.world === 'fest' ? { rng: seedRng(7) } : s;
  s.b = makePlanet(size, () => rnd(shapeRng) / 0x100000000);
  s.own = s.b.nodes.map(() => -1); s.lvl = s.b.nodes.map(() => 0); s.road = s.b.edges.map(() => -1);
  s.storm = s.b.pole; s.ship = randInt(s, s.b.rim.length);
  s.res = players.map(() => [0, 0, 0, 0, 0]);
  s.cards = players.map(() => []);
  s.deck = shuffleIn(s, Object.entries(CARDS).flatMap(([k, a]) => Array(a[size === 'gross' ? 1 : 0]).fill(k))); s.used = [];
  s.goals = (cfg.goals === 'fest' ? FIXED_GOALS : shuffleIn(s, Object.keys(GOALS)).slice(0, 3)).map((id) => ({ id, by: null }));
  s.stat = players.map(() => ({ dug: 0, ship: 0, robbed: 0 }));
  s.first = randInt(s, n); s.turn = s.first; s.round = 0; s.placed = 0;
  s.phase = 'setup'; s.dice = null; s.drop = {}; s.offer = null; s.offers = 0; s.played = false; s.funk = false; s.shipped = false;
  s.rolls = Array(13).fill(0); s.winner = null;
  emit(s, 'start', { seat: s.first });
  return s;
}

// Aufbau: reihum einmal hin und einmal zurück
const setupSeat = (s, k) => (s.first + (k < s.n ? k : 2 * s.n - 1 - k)) % s.n;

// Plätze, auf die gerade alle warten. Wer nur auf ein Angebot antworten kann, hält den Tisch nicht auf.
export function waiting(s) {
  if (s.phase === 'over') return [];
  if (s.phase === 'drop') return Object.keys(s.drop).map(Number);
  return [s.turn];
}

const pay = (s, seat, cost) => { cost.forEach((c, i) => { s.res[seat][i] -= c; }); };
const gain = (s, seat, pack) => { pack.forEach((c, i) => { s.res[seat][i] += c; }); };
const need = (s, seat, cost) => { if (!covers(s.res[seat], cost)) no('Dafür fehlen dir Rohstoffe'); };
const isSpot = (list, k) => Number.isInteger(k) && k >= 0 && k < list.length;

function steal(s, seat, from) {
  let k = randInt(s, sum(s.res[from]));
  const r = s.res[from].findIndex((c) => { k -= c; return k < 0; });
  s.res[from][r]--; s.res[seat][r]++;
  return r;
}

function produce(s, cells, why) {
  const got = s.players.map(() => [0, 0, 0, 0, 0]);
  for (const c of cells) { const r = s.b.cells[c].res; yieldAt(s, c).forEach((y, i) => { got[i][r] += y; }); }
  got.forEach((p, i) => gain(s, i, p));
  emit(s, 'yield', { why, cells, got });
}

function checkGoals(s) {
  for (const g of s.goals) {
    if (g.by !== null) continue;
    for (let k = 0; k < s.n; k++) {
      const i = (s.turn + k) % s.n;
      if (progress(s, i, g.id) >= GOALS[g.id].need) { g.by = i; emit(s, 'goal', { seat: i, id: g.id }); break; }
    }
  }
}
function checkWin(s) {
  if (s.phase === 'setup' || s.phase === 'over' || allPoints(s, s.turn) < s.cfg.target) return;
  s.phase = 'over'; s.winner = s.turn; s.offer = null; s.drop = {};
  emit(s, 'win', { seat: s.turn });
}

// Eine Aktion anwenden. a.seat setzt der Spielleiter, nie der Absender.
export function applyAction(s0, a) {
  const s = clone(s0);
  const seat = a.seat;
  if (!isSpot(s.players, seat)) no('Du sitzt nicht am Tisch');
  if (s.phase === 'over') no('Die Partie ist vorbei');
  const fn = Object.hasOwn(ACTIONS, a.t) ? ACTIONS[a.t] : null;
  if (!fn) no('Diesen Zug gibt es nicht');
  if (a.t !== 'drop' && a.t !== 'answer' && seat !== s.turn) no('Du bist nicht dran');
  fn(s, a, seat);
  checkGoals(s);
  checkWin(s);
  s.seq++;
  return s;
}

const inMain = (s) => { if (s.phase !== 'main') no(s.phase === 'roll' ? 'Erst würfeln' : 'Das geht gerade nicht'); };
const closeOffer = (s) => { if (s.offer) { s.offer = null; emit(s, 'nodeal', {}); } };

const ACTIONS = {
  // Aufbau: Kuppel und ein Tunnel daran
  start(s, a, seat) {
    if (s.phase !== 'setup') no('Der Aufbau ist vorbei');
    if (!isSpot(s.own, a.node) || !freeSpot(s, a.node)) no('Hier geht keine Kuppel hin');
    if (!isSpot(s.road, a.edge) || s.road[a.edge] >= 0 || !s.b.edges[a.edge].includes(a.node)) no('Der Tunnel muss an der Kuppel beginnen');
    s.own[a.node] = seat; s.lvl[a.node] = 1; s.road[a.edge] = seat;
    emit(s, 'start2', { seat, node: a.node, edge: a.edge });
    if (s.placed >= s.n) {
      const got = [0, 0, 0, 0, 0];
      for (const c of graph(s.b).nodeCells[a.node]) if (s.b.cells[c].res >= 0) got[s.b.cells[c].res]++;
      gain(s, seat, got);
      emit(s, 'yield', { why: 'start', cells: [], got: s.players.map((_, i) => (i === seat ? got : [0, 0, 0, 0, 0])) });
    }
    s.placed++;
    if (s.placed < 2 * s.n) s.turn = setupSeat(s, s.placed);
    else { s.turn = s.first; s.round = 1; s.phase = 'roll'; emit(s, 'turn', { seat: s.turn }); }
  },

  roll(s, a, seat) {
    if (s.phase !== 'roll') no('Du hast schon gewürfelt');
    let d;
    // In der ersten Runde kommt keine 7, sonst trifft der Sturm jemanden, bevor er bauen konnte.
    do { d = [1 + randInt(s, 6), 1 + randInt(s, 6)]; } while (s.round === 1 && d[0] + d[1] === 7);
    s.dice = d; const k = d[0] + d[1]; s.rolls[k]++;
    s.phase = 'main';
    s.ship = (s.ship + Math.min(...d)) % s.b.rim.length;
    emit(s, 'roll', { seat, dice: d, ship: s.ship });
    if (k !== 7) { produce(s, s.b.cells.map((_, c) => c).filter((c) => s.b.cells[c].num === k && c !== s.storm), 'roll'); return; }
    s.res.forEach((r, i) => { const over = sum(r) - store(s, i); if (over > 0) s.drop[i] = over; });
    s.phase = Object.keys(s.drop).length ? 'drop' : 'storm';
  },

  drop(s, a, seat) {
    if (s.phase !== 'drop' || !s.drop[seat]) no('Du musst nichts abgeben');
    if (!isPack(a.res) || sum(a.res) !== s.drop[seat]) no(`Wähle genau ${s.drop[seat]} aus`);
    need(s, seat, a.res);
    pay(s, seat, a.res);
    emit(s, 'drop', { seat, n: s.drop[seat] });
    delete s.drop[seat];
    if (!Object.keys(s.drop).length) s.phase = 'storm';
  },

  storm(s, a, seat) {
    if (s.phase !== 'storm') no('Der Sturm bleibt, wo er ist');
    if (!stormSpots(s).includes(a.cell)) no('Der Sturm muss auf ein anderes Feld');
    const v = victims(s, a.cell, seat);
    const from = v.length === 1 ? v[0] : a.from;
    if (v.length && !v.includes(from)) no('Bei wem willst du klauen?');
    s.storm = a.cell;
    emit(s, 'storm', { seat, cell: a.cell });
    if (v.length) { const r = steal(s, seat, from); s.stat[from].robbed++; emit(s, 'steal', { seat, from, r }); }
    s.phase = 'main';
  },

  road(s, a, seat) {
    inMain(s);
    if (!isSpot(s.road, a.edge) || !canRoad(s, seat, a.edge)) no('Hier geht kein Tunnel hin');
    need(s, seat, COST.road);
    closeOffer(s); pay(s, seat, COST.road); s.road[a.edge] = seat;
    emit(s, 'road', { seat, edge: a.edge });
  },
  dome(s, a, seat) {
    inMain(s);
    if (!isSpot(s.own, a.node) || !domeSpots(s, seat).includes(a.node)) no('Hier geht keine Kuppel hin');
    need(s, seat, COST.dome);
    closeOffer(s); pay(s, seat, COST.dome); s.own[a.node] = seat; s.lvl[a.node] = 1;
    emit(s, 'dome', { seat, node: a.node });
  },
  station(s, a, seat) {
    inMain(s);
    if (!isSpot(s.own, a.node) || s.own[a.node] !== seat || s.lvl[a.node] !== 1) no('Nur eigene Kuppeln lassen sich ausbauen');
    need(s, seat, COST.station);
    closeOffer(s); pay(s, seat, COST.station); s.lvl[a.node] = 2;
    emit(s, 'station', { seat, node: a.node });
  },
  dig(s, a, seat) {
    inMain(s);
    if (!isDig(a.res)) no('Eine Grabung kostet drei verschiedene Rohstoffe');
    need(s, seat, a.res);
    if (!s.deck.length) { s.deck = shuffleIn(s, s.used); s.used = []; }
    if (!s.deck.length) no('Es gibt nichts mehr zu finden');
    closeOffer(s); pay(s, seat, a.res);
    const c = s.deck.pop();
    s.cards[seat].push(c); s.stat[seat].dug++;
    emit(s, 'dig', { seat, card: c });
  },

  // Fundkarte ausspielen: höchstens eine je Zug, auch vor dem Würfeln
  card(s, a, seat) {
    if (s.phase !== 'main' && s.phase !== 'roll') no('Das geht gerade nicht');
    if (s.played) no('Höchstens eine Fundkarte je Zug');
    const k = s.cards[seat].indexOf(a.card);
    if (k < 0 || !Object.hasOwn(PLAY, a.card)) no('Diese Karte hast du nicht');
    closeOffer(s);
    s.cards[seat].splice(k, 1); s.used.push(a.card); s.played = true;
    emit(s, 'card', { seat, card: a.card });
    PLAY[a.card](s, a, seat);
  },

  // Tausch mit Vorrat oder Frachter: give und want sind je ein Rohstoff, times mal
  bank(s, a, seat) {
    inMain(s);
    const times = a.times === undefined ? 1 : a.times;
    if (!isSpot(s.res[0], a.give) || !isSpot(s.res[0], a.want) || a.give === a.want || !Number.isInteger(times) || times < 1 || times > 20) no('So geht der Tausch nicht');
    const r = rate(s, seat);
    if (s.res[seat][a.give] < r * times) no(`Dafür brauchst du ${r * times} gleiche`);
    closeOffer(s);
    s.res[seat][a.give] -= r * times; s.res[seat][a.want] += times;
    if (atShip(s, seat) && !s.shipped) { s.shipped = true; s.stat[seat].ship++; }
    emit(s, 'bank', { seat, give: a.give, want: a.want, times, rate: r });
  },
  offer(s, a, seat) {
    inMain(s);
    if (!isPack(a.give) || !isPack(a.want) || !sum(a.give) || !sum(a.want) || a.give.some((x, i) => x && a.want[i])) no('Biete etwas an und wünsch dir etwas anderes');
    if (s.offers >= MAX_OFFERS) no('Genug Angebote für diesen Zug');
    need(s, seat, a.give);
    s.offers++;
    s.offer = { id: s.seq + 1, give: a.give.slice(), want: a.want.slice(), answers: {} };
    emit(s, 'offer', { seat, give: a.give, want: a.want });
  },
  // Antwort der anderen: ja, nein oder ein Gegenangebot (give = was der Antwortende gibt)
  answer(s, a, seat) {
    if (!s.offer || s.offer.id !== a.id || seat === s.turn) no('Das Angebot gilt nicht mehr');
    if (a.give !== undefined || a.want !== undefined) {
      if (!isPack(a.give) || !isPack(a.want) || !sum(a.give) || !sum(a.want) || a.give.some((x, i) => x && a.want[i])) no('Biete etwas an und wünsch dir etwas anderes');
      need(s, seat, a.give);
      s.offer.answers[seat] = { give: a.give.slice(), want: a.want.slice() };
      emit(s, 'counter', { seat });
      return;
    }
    if (a.yes === true) need(s, seat, s.offer.want);
    s.offer.answers[seat] = a.yes === true ? 1 : 0;
    emit(s, 'answer', { seat, yes: a.yes === true });
  },
  deal(s, a, seat) {
    if (!s.offer || s.offer.id !== a.id) no('Das Angebot gilt nicht mehr');
    const x = isSpot(s.players, a.who) ? s.offer.answers[a.who] : 0;
    if (!x) no('Dieser Mitspieler hat nicht zugesagt');
    const give = x === 1 ? s.offer.give : x.want; const get = x === 1 ? s.offer.want : x.give;
    need(s, seat, give);
    if (!covers(s.res[a.who], get)) no('Der andere hat das nicht mehr');
    pay(s, seat, give); gain(s, seat, get); pay(s, a.who, get); gain(s, a.who, give);
    s.offer = null;
    emit(s, 'deal', { seat, who: a.who, give, get });
  },
  cancel(s, a) {
    if (!s.offer || s.offer.id !== a.id) no('Das Angebot gilt nicht mehr');
    closeOffer(s);
  },

  end(s) {
    inMain(s);
    s.offer = null; s.offers = 0; s.played = false; s.funk = false; s.shipped = false; s.dice = null;
    s.turn = (s.turn + 1) % s.n;
    if (s.turn === s.first) s.round++;
    s.phase = 'roll';
    emit(s, 'turn', { seat: s.turn });
  },
};

const PLAY = {
  // Windmaschine: schiebt den Sturm weg, das befreite Feld liefert dir sofort
  wind(s, a, seat) {
    const old = s.storm;
    if (!stormSpots(s).includes(a.cell)) no('Der Sturm muss auf ein anderes Feld');
    s.storm = a.cell;
    emit(s, 'storm', { seat, cell: a.cell });
    if (old !== s.b.pole) only(s, old, seat, 'wind');
  },
  // Nachtschicht: ein eigenes Feld liefert dir sofort
  nacht(s, a, seat) {
    if (!isSpot(s.b.cells, a.cell) || a.cell === s.b.pole || a.cell === s.storm || !yieldAt(s, a.cell)[seat]) no('Such ein Feld aus, an dem du gebaut hast');
    only(s, a.cell, seat, 'nacht');
  },
  // Landekapsel: Kuppel ohne Tunnel dorthin, die Kosten bleiben
  kapsel(s, a, seat) {
    if (s.phase !== 'main') no('Erst würfeln');
    if (!isSpot(s.own, a.node) || !freeSpot(s, a.node)) no('Hier geht keine Kuppel hin');
    need(s, seat, COST.dome); pay(s, seat, COST.dome);
    s.own[a.node] = seat; s.lvl[a.node] = 1;
    emit(s, 'dome', { seat, node: a.node });
  },
  // Frachtfunk: diesen Zug gilt 2 gegen 1
  funk(s) { if (s.phase !== 'main') no('Erst würfeln'); s.funk = true; },
  // Nachbarschaftshilfe: ein Rohstoff von jedem, der mehr Punkte hat
  hilfe(s, a, seat) {
    const mine = points(s, seat);
    const from = s.players.map((_, i) => i).filter((i) => points(s, i) > mine && sum(s.res[i]));
    if (!from.length) no('Gerade hat niemand mehr Punkte als du und etwas im Lager');
    for (const i of from) emit(s, 'steal', { seat, from: i, r: steal(s, seat, i), help: true });
  },
  // Vorratskiste: bis zu zwei Rohstoffe, von denen man keinen hat
  kiste(s, a, seat) {
    const free = s.res[seat].filter((x) => !x).length;
    if (!free) no('Du hast schon von allem etwas');
    if (!isPack(a.res) || a.res.some((x, i) => x > 1 || (x && s.res[seat][i])) || sum(a.res) !== Math.min(2, free)) no('Nimm Rohstoffe, von denen du keinen hast');
    gain(s, seat, a.res);
    emit(s, 'yield', { why: 'kiste', cells: [], got: s.players.map((_, i) => (i === seat ? a.res.slice() : [0, 0, 0, 0, 0])) });
  },
  // Schnellbohrer: ein Tunnel gratis
  bohrer(s, a, seat) {
    if (!isSpot(s.road, a.edge) || !canRoad(s, seat, a.edge)) no('Hier geht kein Tunnel hin');
    s.road[a.edge] = seat;
    emit(s, 'road', { seat, edge: a.edge });
  },
};
function only(s, cell, seat, why) {
  const y = yieldAt(s, cell)[seat];
  if (!y) return;
  const got = s.players.map(() => [0, 0, 0, 0, 0]); got[seat][s.b.cells[cell].res] = y;
  gain(s, seat, got[seat]);
  emit(s, 'yield', { why, cells: [cell], got });
}
