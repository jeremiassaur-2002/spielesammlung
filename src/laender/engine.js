// Ländereroberung: die Spielregeln ohne Netz und Oberfläche. Der Stand ist reines JSON und liegt nur beim Spielleiter.
import { RuleError } from '../partie.js';
import { AREAS, N, NEXT, ZONES, near } from './plan.js';
import { tasksFor, missing, done } from './auftrag.js';
import { normalize } from './config.js';

export const NONE = -1; // Niemandsland (nur zu zweit)
const FLAGS = { 2: 28, 3: 28, 4: 23, 5: 20, 6: 17 }; // Fähnchen je Spieler am Start
const LATE = { 2: 5, 3: 1 }; // Ausgleich für jeden Platz hinter dem, der anfängt
export const START_MAX = 5; // Aufstellung: höchstens so viele auf ein Gebiet
const NEUTRAL = 2; // Fähnchen je Gebiet im Niemandsland
const LOG = 40;
export const HAND = 4; // mehr Karten zieht man nicht nach
export const CARDS = { hilfe: 6, ueber: 5, ballon: 4, nebel: 4, wind: 4, wagen: 4 };
export const HELP = 3; // Fähnchen der Hilfslieferung
export const SWAP = 2; // höchstens so viele laufen über
const MAX_FLAGS = 999;

const no = (t) => { throw new RuleError(t); };
const int = Number.isInteger;
const isArea = (a) => int(a) && a >= 0 && a < N;

// ---------- Nützliches für Regeln, Computer und Anzeige ----------
export const areasOfSeat = (s, seat) => { const o = []; for (let a = 0; a < N; a++) if (s.own[a] === seat) o.push(a); return o; };
export const countOf = (s, seat) => { let n = 0; for (const x of s.own) if (x === seat) n++; return n; };
export const flagsOf = (s, seat) => { let n = 0; for (let a = 0; a < N; a++) if (s.own[a] === seat) n += s.fl[a]; return n; };
export const zonesOf = (s, seat) => ZONES.filter((z) => z.areas.every((a) => s.own[a] === seat));
// So viele Runden muss man einen geschafften Auftrag noch halten. Danach zählt er sofort, damit keine Partie ewig dauert.
export const HOLD = { halten: 8, kurz: 3 };
export const mustHold = (s) => s.round <= HOLD[s.cfg.sieg];
export const income = (s, seat) => Math.max(3, Math.floor(countOf(s, seat) / 3)) + zonesOf(s, seat).reduce((n, z) => n + z.bonus, 0);
export const foggy = (s, a) => s.nebel.some((x) => x.a === a);
export const linked = (s, from, to) => near(from, to) || (!!s.ballon && s.ballon.from === from && s.ballon.to === to);
// Warum ein Angriff nicht geht, sonst null
export function whyNot(s, seat, from, to) {
  if (!isArea(from) || !isArea(to)) return 'Dieses Gebiet gibt es nicht';
  if (s.own[from] !== seat) return 'Angreifen geht nur von einem eigenen Gebiet aus';
  if (s.own[to] === seat) return 'Das Gebiet gehört dir schon';
  if (!linked(s, from, to)) return 'Die beiden Gebiete sind keine Nachbarn';
  if (s.fl[from] < 2) return 'Zum Angreifen brauchst du dort mindestens zwei Fähnchen';
  if (foggy(s, from) || foggy(s, to)) return 'Dort liegt dichter Nebel';
  return null;
}
// Eigene Gebiete, die über eigene Gebiete zusammenhängen
export function reach(s, seat, from) {
  const seen = new Set([from]); const q = [from];
  while (q.length) for (const b of NEXT[q.pop()]) if (s.own[b] === seat && !seen.has(b)) { seen.add(b); q.push(b); }
  seen.delete(from);
  return seen;
}
export const canMove = (s, seat) => areasOfSeat(s, seat).some((a) => s.fl[a] > 1 && NEXT[a].some((b) => s.own[b] === seat));

const log = (s, e) => { s.ev.push({ i: ++s.evs, ...e }); if (s.ev.length > LOG) s.ev.shift(); };

// ---------- Aufbau ----------
export function create({ players, cfg, rnd }, after = null) {
  const n = players.length;
  const s = {
    cfg: normalize(cfg), n, players: players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, lvl: p.lvl })),
    own: [], fl: [], phase: 'start', first: 0, turn: 0, round: 1, pool: 0, won: false,
    task: players.map(() => null), hand: players.map(() => []), deck: [], heap: [], rest: players.map(() => 0), put: players.map(() => null),
    fight: null, take: null, ballon: null, wind: false, nebel: [], out: [], claim: null, winners: null, why: null,
    stat: players.map(() => ({ won: 0, lost: 0, beat: 0 })), games: after ? after.games.slice() : players.map(() => 0),
    step: 0, ev: [], evs: after ? after.evs : 0,
  };
  s.first = after ? (after.first + 1) % n : rnd.int(n);
  s.turn = s.first;
  if (s.cfg.karten) s.deck = rnd.shuffle(Object.entries(CARDS).flatMap(([c, k]) => Array(k).fill(c)));
  deal(s, rnd);
  s.fl = s.own.map((o) => (o === NONE ? NEUTRAL : 1));
  s.rest = players.map((_, i) => FLAGS[n] - countOf(s, i) + ((i - s.first + n) % n) * (LATE[n] || 0));
  log(s, { e: 'neu', seat: s.first });
  if (s.cfg.start === 'zufall') {
    players.forEach((_, i) => { const mine = areasOfSeat(s, i); while (s.rest[i] > 0) { const a = rnd.pick(mine); if (s.fl[a] >= START_MAX) continue; s.fl[a]++; s.rest[i]--; } });
    beginTurn(s);
  }
  return s;
}
// Gebiete und Aufträge: Von vielen zufälligen Verteilungen gilt eine, bei der alle etwa gleich weit vom Ziel weg sind.
function deal(s, rnd) {
  const { n } = s; const parts = n === 2 ? 3 : n;
  let best = null;
  for (let k = 0; k < 60; k++) {
    const order = rnd.shuffle(AREAS.map((a) => a.id)); const own = Array(N).fill(NONE);
    // Bleiben Gebiete übrig, bekommen sie die, die zuletzt drankommen.
    order.forEach((a, i) => { const p = parts - 1 - (i % parts); own[a] = n === 2 && p === 2 ? NONE : (s.first + p) % n; });
    const tasks = rnd.shuffle(tasksFor(n)).slice(0, n);
    const miss = tasks.map((t, i) => missing(own, i, t, n));
    const full = ZONES.filter((z) => own[z.areas[0]] !== NONE && z.areas.every((a) => own[a] === own[z.areas[0]])).length;
    const lo = Math.min(...miss); const hi = Math.max(...miss);
    const bad = full * 20 + (hi - lo) * 3 + Math.max(0, 3 - lo) * 10;
    if (!best || bad < best.bad) best = { bad, own, tasks };
    if (!bad) break;
  }
  s.own = best.own;
  if (s.cfg.ziel === 'auftrag') s.task = best.tasks;
}

// ---------- Ablauf ----------
function beginTurn(s) {
  s.phase = 'setz'; s.won = false; s.fight = null; s.take = null; s.ballon = null; s.wind = false;
  s.nebel = s.nebel.filter((x) => x.by !== s.turn);
  s.pool = income(s, s.turn);
  log(s, { e: 'zug', seat: s.turn, n: s.pool, zones: zonesOf(s, s.turn).map((z) => z.id) });
  // Wer seinen Auftrag eine Runde lang gehalten hat, gewinnt jetzt.
  if (s.claim && s.claim.seat === s.turn) finish(s, [s.turn], 'auftrag');
}
function endTurn(s, rnd) {
  const me = s.turn;
  if (s.won && s.cfg.karten) {
    if (s.hand[me].length >= HAND) log(s, { e: 'voll', seat: me });
    else {
      if (!s.deck.length) { s.deck = rnd.shuffle(s.heap); s.heap = []; }
      const card = s.deck.pop();
      if (card) { s.hand[me].push(card); log(s, { e: 'zieht', seat: me, card }); }
    }
  }
  s.ballon = null; s.wind = false; s.fight = null; s.take = null;
  let i = me;
  do {
    i = (i + 1) % s.n;
    if (i === s.first) {
      s.round++;
      if (s.cfg.runden && s.round > s.cfg.runden) { timeUp(s); return; }
    }
    if (s.out.includes(i)) s.nebel = s.nebel.filter((x) => x.by !== i);
  } while (s.out.includes(i));
  s.turn = i;
  beginTurn(s);
}
function timeUp(s) {
  s.round--;
  const rank = s.players.map((_, i) => countOf(s, i) * 1000 + flagsOf(s, i));
  const top = Math.max(...rank);
  finish(s, rank.flatMap((x, i) => (x === top ? [i] : [])), 'runden');
}
function finish(s, winners, why) {
  s.phase = 'ende'; s.winners = winners; s.why = why; s.pool = 0; s.fight = null; s.take = null;
  for (const i of winners) s.games[i]++;
  log(s, { e: 'ende', seat: winners[0] });
}
// Nach jeder Änderung auf der Karte: Hat jemand seinen Auftrag geschafft oder verloren?
function check(s) {
  if (s.phase === 'ende') return;
  const alive = s.players.flatMap((_, i) => (s.out.includes(i) ? [] : [i]));
  if (alive.length === 1) { finish(s, alive, 'allein'); return; }
  if (s.cfg.ziel !== 'auftrag') return;
  if (s.claim && !done(s.own, s.claim.seat, s.task[s.claim.seat], s.n)) { log(s, { e: 'verpasst', seat: s.claim.seat, task: s.task[s.claim.seat] }); s.claim = null; }
  if (s.phase === 'start' || !done(s.own, s.turn, s.task[s.turn], s.n)) return;
  if (!mustHold(s)) finish(s, [s.turn], 'auftrag');
  else if (!s.claim) { s.claim = { seat: s.turn, task: s.task[s.turn] }; log(s, { e: 'haelt', seat: s.turn, task: s.task[s.turn] }); }
}

// ---------- Kampf ----------
const down = (a, b) => b - a;
// Ein Wurf: höchste gegen höchste. Bei Gleichstand gewinnt der Verteidiger, mit Rückenwind der Angreifer.
export function compare(a, d, wind = false) {
  let x = 0; let y = 0;
  for (let i = 0; i < Math.min(a.length, d.length); i++) if (a[i] > d[i] || (wind && a[i] === d[i])) y++; else x++;
  return [x, y];
}
const attackDice = (s, from) => Math.min(3, s.fl[from] - 1);
const defendDice = (s, to) => Math.min(2, s.fl[to]);
function settle(s, a, d) {
  const { from, to } = s.fight;
  const [x, y] = compare(a, d, s.wind);
  s.fl[from] -= x; s.fl[to] -= y;
  s.stat[s.turn].lost += x; s.stat[s.turn].beat += y;
  const foe = s.own[to];
  if (foe >= 0) { s.stat[foe].lost += y; s.stat[foe].beat += x; }
  return [x, y];
}
function conquer(s, used) {
  const { from, to } = s.fight; const me = s.turn; const foe = s.own[to];
  s.own[to] = me; s.fl[to] = 0; s.won = true; s.stat[me].won++;
  if (s.ballon && s.ballon.from === from && s.ballon.to === to) s.ballon = null;
  s.fight = null;
  log(s, { e: 'erobert', seat: me, a: to, foe });
  const min = Math.min(used, s.fl[from] - 1); const max = s.fl[from] - 1;
  if (min === max) move(s, from, to, max); else { s.take = { from, to, min, max }; s.phase = 'zieh'; }
  if (foe >= 0 && !countOf(s, foe)) {
    s.out.push(foe);
    const got = s.hand[foe].length;
    s.hand[me].push(...s.hand[foe]); s.hand[foe] = [];
    log(s, { e: 'raus', seat: foe, by: me, n: got });
  }
}
function move(s, from, to, n) { s.fl[from] -= n; s.fl[to] += n; }

// ---------- Karten ----------
const PLAY = {
  hilfe(s, me, a) {
    if (!isArea(a.a) || s.own[a.a] !== me) no('Such ein eigenes Gebiet aus');
    s.fl[a.a] += HELP;
    return { a: a.a };
  },
  nebel(s, me, a) {
    if (!isArea(a.a)) no('Such ein Gebiet aus');
    if (foggy(s, a.a)) no('Dort liegt schon Nebel');
    s.nebel.push({ a: a.a, by: me });
    return { a: a.a };
  },
  ballon(s, me, a) {
    if (!isArea(a.from) || !isArea(a.to) || s.own[a.from] !== me || s.own[a.to] === me) no('Such ein eigenes und ein fremdes Gebiet aus');
    if (near(a.from, a.to)) no('Dorthin kommst du auch ohne Ballon');
    s.ballon = { from: a.from, to: a.to };
    return { from: a.from, to: a.to };
  },
  ueber(s, me, a) {
    if (!isArea(a.from) || !isArea(a.to) || s.own[a.to] !== me || s.own[a.from] === me || !near(a.from, a.to)) no('Such ein fremdes Gebiet neben einem eigenen aus');
    const n = Math.min(SWAP, s.fl[a.from] - 1);
    if (n < 1) no('Dort steht nur noch ein Fähnchen, das bleibt');
    move(s, a.from, a.to, n);
    return { from: a.from, to: a.to, n };
  },
  wind(s) {
    if (s.wind) no('Du hast schon Rückenwind');
    s.wind = true;
    return {};
  },
  wagen(s, me, a) {
    if (!isArea(a.from) || !isArea(a.to) || a.from === a.to || s.own[a.from] !== me || s.own[a.to] !== me) no('Such zwei eigene Gebiete aus');
    if (!int(a.n) || a.n < 1 || a.n > s.fl[a.from] - 1) no('Ein Fähnchen muss stehen bleiben');
    move(s, a.from, a.to, a.n);
    return { from: a.from, to: a.to, n: a.n };
  },
};

// ---------- Züge ----------
// Liste [[Gebiet, Anzahl], …] prüfen und zusammenzählen
function readPut(s, seat, put, max) {
  if (!Array.isArray(put) || !put.length || put.length > N) no('Verteil zuerst deine Fähnchen');
  const seen = new Set(); let sum = 0;
  for (const x of put) {
    if (!Array.isArray(x) || x.length !== 2 || !isArea(x[0]) || seen.has(x[0]) || !int(x[1]) || x[1] < 1 || x[1] > MAX_FLAGS) no('Ungültiger Zug');
    if (s.own[x[0]] !== seat) no('Fähnchen gehen nur auf eigene Gebiete');
    seen.add(x[0]); sum += x[1];
  }
  if (sum > max) no('So viele Fähnchen hast du nicht');
  return sum;
}
const ACTS = {
  start(s, seat, a) {
    if (s.phase !== 'start') no('Das Spiel läuft schon');
    if (s.put[seat]) no('Du hast schon verteilt');
    if (readPut(s, seat, a.put, s.rest[seat]) !== s.rest[seat]) no('Verteil zuerst alle Fähnchen');
    if (a.put.some(([x, n]) => s.fl[x] + n > START_MAX)) no(`Am Anfang stehen höchstens ${START_MAX} Fähnchen auf einem Gebiet`);
    s.put[seat] = a.put;
    if (s.put.some((p) => !p)) return;
    s.put.forEach((p) => p.forEach(([x, n]) => { s.fl[x] += n; }));
    s.put = s.put.map(() => null); s.rest = s.rest.map(() => 0);
    log(s, { e: 'los', seat: s.first });
    beginTurn(s);
  },
  setz(s, seat, a) {
    if (s.phase !== 'setz') no('Neue Fähnchen gibt es erst im nächsten Zug');
    const sum = readPut(s, seat, a.put, s.pool);
    for (const [x, n] of a.put) s.fl[x] = Math.min(MAX_FLAGS, s.fl[x] + n);
    s.pool -= sum;
    log(s, { e: 'setzt', seat, put: a.put });
    if (!s.pool) s.phase = 'angriff';
  },
  karte(s, seat, a) {
    if (s.phase !== 'setz' && s.phase !== 'angriff') no('Karten spielst du beim Verteilen oder Angreifen');
    if (typeof a.card !== 'string' || !Object.hasOwn(PLAY, a.card) || !s.hand[seat].includes(a.card)) no('Diese Karte hast du nicht');
    const x = PLAY[a.card](s, seat, a);
    s.hand[seat].splice(s.hand[seat].indexOf(a.card), 1);
    s.heap.push(a.card);
    log(s, { e: 'karte', seat, card: a.card, ...x });
  },
  angriff(s, seat, a, rnd) {
    ready(s, seat, a);
    s.fight = { from: a.from, to: a.to, a: rnd.dice(attackDice(s, a.from)).sort(down) };
    if (s.cfg.abwehr === 'selbst' && s.own[a.to] >= 0) { s.phase = 'abwehr'; log(s, { e: 'greift', seat, from: a.from, to: a.to, a: s.fight.a }); return; }
    roll(s, rnd);
  },
  abwehr(s, seat, a, rnd) {
    if (s.phase !== 'abwehr') no('Gerade greift dich niemand an');
    s.phase = 'angriff';
    roll(s, rnd);
  },
  // Durchwürfeln, bis das Gebiet erobert ist oder keine drei Würfel mehr übrig sind (mindestens aber einmal)
  sturm(s, seat, a, rnd) {
    ready(s, seat, a);
    if (byHand(s, a.to)) no('Hier würfelt der Verteidiger selbst');
    s.fight = { from: a.from, to: a.to, a: [] };
    let x = 0; let y = 0; let n = 0; let used = 0; let A; let D;
    const foe = s.own[a.to];
    do {
      used = attackDice(s, a.from);
      A = rnd.dice(used).sort(down); D = rnd.dice(defendDice(s, a.to)).sort(down);
      const r = settle(s, A, D); x += r[0]; y += r[1]; n++;
    } while (s.fl[a.to] > 0 && s.fl[a.from] > 3);
    log(s, { e: 'wurf', seat, from: a.from, to: a.to, foe, a: A, d: D, x, y, n, wind: s.wind });
    if (!s.fl[a.to]) conquer(s, used); else s.fight = null;
  },
  zieh(s, seat, a) {
    if (s.phase !== 'zieh' || !s.take) no('Gerade ist nichts nachzuziehen');
    const { from, to, min, max } = s.take;
    if (!int(a.n) || a.n < min || a.n > max) no(`Zieh ${min} bis ${max} Fähnchen nach`);
    move(s, from, to, a.n);
    s.take = null; s.phase = 'angriff';
    log(s, { e: 'zieht nach', seat, from, to, n: a.n });
  },
  umzug(s, seat, a, rnd) {
    if (s.phase !== 'angriff' && s.phase !== 'umzug') no('Verschieben kannst du am Ende deines Zugs');
    if (!isArea(a.from) || !isArea(a.to) || a.from === a.to || s.own[a.from] !== seat || s.own[a.to] !== seat) no('Such zwei eigene Gebiete aus');
    if (!int(a.n) || a.n < 1 || a.n > s.fl[a.from] - 1) no('Ein Fähnchen muss stehen bleiben');
    if (!reach(s, seat, a.from).has(a.to)) no('Dorthin führt kein Weg über eigene Gebiete');
    move(s, a.from, a.to, a.n);
    log(s, { e: 'umzug', seat, from: a.from, to: a.to, n: a.n });
    endTurn(s, rnd);
  },
  fertig(s, seat, a, rnd) {
    if (s.phase === 'angriff' && canMove(s, seat)) { s.phase = 'umzug'; s.fight = null; return; }
    if (s.phase !== 'angriff' && s.phase !== 'umzug') no(s.phase === 'setz' ? 'Verteil zuerst alle Fähnchen' : 'Das geht gerade nicht');
    endTurn(s, rnd);
  },
};
export const byHand = (s, to) => s.cfg.abwehr === 'selbst' && s.own[to] >= 0 && !s.players[s.own[to]].bot;
function ready(s, seat, a) {
  if (s.phase !== 'angriff') no(s.phase === 'setz' ? 'Verteil zuerst alle Fähnchen' : 'Angreifen geht gerade nicht');
  const w = whyNot(s, seat, a.from, a.to);
  if (w) no(w);
}
function roll(s, rnd) {
  const { from, to, a } = s.fight; const foe = s.own[to];
  const d = rnd.dice(defendDice(s, to)).sort(down);
  const [x, y] = settle(s, a, d);
  log(s, { e: 'wurf', seat: s.turn, from, to, foe, a, d, x, y, n: 1, wind: s.wind });
  if (!s.fl[to]) conquer(s, a.length); else s.fight = null;
}

export function act(s, seat, a, rnd) {
  if (seat < 0 || !Object.hasOwn(ACTS, a.t)) no('Unbekannter Zug');
  if (s.phase === 'ende') no('Die Partie ist vorbei');
  if (s.phase !== 'start' && a.t === 'start') no('Das Spiel läuft schon');
  if (!turn(s).includes(seat)) no(s.phase === 'start' ? 'Du hast schon verteilt' : 'Du bist nicht dran');
  if (s.phase === 'abwehr' && a.t !== 'abwehr') no('Erst muss gewürfelt werden');
  if (s.phase === 'zieh' && a.t !== 'zieh') no('Zieh zuerst Fähnchen nach');
  ACTS[a.t](s, seat, a, rnd);
  s.step++;
  check(s);
}
export function turn(s) {
  if (s.phase === 'ende') return [];
  if (s.phase === 'start') return s.put.flatMap((p, i) => (p ? [] : [i]));
  if (s.phase === 'abwehr') return [s.own[s.fight.to]];
  return [s.turn];
}

// ---------- Sicht eines Platzes ----------
// Auftrag, Karten und die eigene Aufstellung sieht nur, wem sie gehören; am Ende werden die Aufträge aufgedeckt.
export function view(s, seat) {
  const over = s.phase === 'ende';
  const mine = (i) => i === seat;
  const { deck, heap, put, task, hand, ev, players, ...open } = s;
  return {
    ...open, me: seat, players: players.map((p) => ({ name: p.name, bot: !!p.bot, ...(p.lvl ? { lvl: p.lvl } : {}) })),
    task: task.map((t, i) => (mine(i) || over || (s.claim && s.claim.seat === i) ? t : null)),
    hand: hand.map((h, i) => (mine(i) ? h : null)), cards: hand.map((h) => h.length),
    put: put.map((p, i) => (mine(i) ? p : null)), ready: put.map((p) => !!p),
    ev: ev.map((e) => (e.e === 'zieht' && !mine(e.seat) ? { ...e, card: null } : e)),
  };
}
