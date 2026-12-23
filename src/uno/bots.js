// Uno: Computer-Spieler. Leicht, Mittel und Schwer rechnen nur mit dem, was ein Mensch an ihrem Platz weiß
// (eigene Hand, Ablage, Kartenzahlen, wer welche Farbe nicht hatte, bei Flip die sichtbaren Rückseiten der anderen). Nur die Stufe „kennt alle Karten“ sieht
// fremde Hände; die Reihenfolge im Stapel kennt auch sie nicht.
import { clone, applyMut, legalFor, face, inPlay, next, partner, claimsNow, needsTarget, colorsNow, believer, waiting, alive, seedRng } from './engine.js';
import { colorOf, symOf, isWild, isNum, pointsOf, SYMS } from './cards.js';

// Stufen des Raums auf die drei fairen Uno-Stufen und die Stufe mit Kartenwissen.
const KNOWS = new Set(['allwissend', 'wissend', 'hellseher', 'kennt', 'orakel']);
export const levelKind = (lvl) => (KNOWS.has(lvl) ? 'alle' : lvl === 'leicht' ? 'leicht' : lvl === 'schwer' || lvl === 'experte' || lvl === 'ultra' ? 'schwer' : 'mittel');

export function makeRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isTeams = (s) => s.cfg.variant === 'teams';
const foes = (s, seat) => { const o = []; for (let i = 0; i < s.n; i++) if (i !== seat && inPlay(s, i) && !(isTeams(s) && i === partner(s, seat))) o.push(i); return o; };
const cnt = (s, i) => s.hands[i].length;

// ---------- Farbe und Ziel ----------
function bestColor(s, seat, without = -1) {
  const nx = next(s, seat);
  let best = null; let bv = -1;
  for (const c of colorsNow(s)) {
    let v = 0;
    for (const id of s.hands[seat]) if (id !== without && colorOf(face(s, id)) === c) v += 1 + pointsOf(face(s, id), s.cfg.variant) / 100;
    if (v > 0 && nx !== seat && s.lack[nx][c]) v += 0.8;
    if (v > bv) { bv = v; best = c; }
  }
  return best;
}
function fewest(s, seat, r) {
  let best = null; let bv = Infinity;
  for (const i of foes(s, seat)) { const v = cnt(s, i) + r() * 0.3; if (v < bv) { bv = v; best = i; } }
  return best === null ? partner(s, seat) : best;
}

// ---------- Bewertung einer Karte (Faustregeln) ----------
// Gewichte aus Turnieren gegen zufälliges Spiel (tools/uno-levels.mjs).
export const W = { same: 0.5, sym: 0.2, pts: -0.05, wild: 5, wildLate: 8, near: 3, mid: 1, hit: 0.9, amount: 0, block: 0.8, bluff: 2.5, noise: 0.25, lack: 0.5, keepWild: -4, act: -0.5 };
function rate(s, seat, id, f, r) {
  const h = s.hands[seat];
  const left = h.length - 1;
  const y = symOf(f);
  const c = colorOf(f);
  const nx = next(s, seat);
  const press = cnt(s, nx) <= 2 ? W.near : cnt(s, nx) <= 4 ? W.mid : 0;
  if (left === 0) return y === 'aswap' ? -50 : 100;
  let v = 0;
  if (c) {
    for (const x of h) if (x !== id) { const g = face(s, x); if (colorOf(g) === c) v += W.same; else if (symOf(g) === y) v += W.sym; }
    if (nx !== seat && s.lack[nx][c]) v += W.lack;
  }
  v += pointsOf(f, s.cfg.variant) * W.pts;
  const sy = SYMS[y];
  if (sy && !isWild(f)) v += W.act;
  if (isWild(f) && s.cfg.variant !== 'wild') v -= W.wild - Math.min(W.wild, W.wildLate / (left + 1) - 1);
  if (sy) {
    if (sy.draw) v += press * W.hit + sy.draw * W.amount;
    else if (y === 'skip' || y === 'askip' || y === 'askip2' || y === 'h2' || y === 'wdc' || y === 'wroul') v += press * W.block;
    else if (y === 'rev' || y === 'arev') { const pv = prevSeat(s, seat); v += cnt(s, nx) < cnt(s, pv) ? press * 0.6 : -0.3; } else if (y === 'every') v += 2;
    else if (y === 'all') { let k = 0; for (const x of h) if (x !== id && colorOf(face(s, x)) === c) k++; v += k * 2.2; } else if (y === 'whit' || y === 'at2') v += foes(s, seat).some((i) => cnt(s, i) <= 3) ? 1.5 : 0;
    else if (y === 'aswap') { const t = foes(s, seat).reduce((m, i) => Math.min(m, cnt(s, i)), 99); v += (left - t) * 1.6; } else if (y === 'wteam') v += cnt(s, partner(s, seat)) > 0 ? 1 : -3;
    else if (y === 'flip') v += press * 0.4;
    else if (y === 'wt4') v += press * 0.8 + 0.5;
  }
  if (s.cfg.seven0) {
    if (y === '7') { const t = foes(s, seat).reduce((m, i) => Math.min(m, cnt(s, i)), 99); v += (left - t) * 1.6; }
    if (y === '0') v += (left - cnt(s, prevSeat(s, seat))) * 1.6;
  }
  // Echter Joker +4 nur ohne passende Farbe, sonst droht Anzweifeln.
  if ((y === 'wd4' || y === 'wd2' || y === 'wdc') && s.cfg.doubt && !s.pending && s.color && h.some((x) => x !== id && colorOf(face(s, x)) === s.color)) v -= W.bluff;
  return v + r() * W.noise;
}
function prevSeat(s, seat) {
  let i = seat;
  for (let k = 0; k < s.n; k++) { i = (i - s.dir + s.n) % s.n; if (inPlay(s, i)) return i; }
  return seat;
}

function playOf(s, seat, id, r, claim) {
  const f = claim || face(s, id);
  const a = { t: 'play', seat, card: id };
  if (claim) a.claim = claim;
  if (isWild(f) && s.cfg.variant !== 'wild' && symOf(f) !== 'wroul') a.color = bestColor(s, seat, id);
  if (needsTarget(s, f, cnt(s, seat) - 1)) a.target = fewest(s, seat, r);
  return a;
}

// ---------- Lügen (Liar) ----------
// Wie viele Lügenkarten mit diesem Bild kann der andere höchstens haben, soweit der Platz es weiß?
function claimLeft(s, seat, f) {
  const total = s.faces.reduce((k, x, id) => k + (s.mark[id] && x === f ? 1 : 0), 0);
  let seen = 0;
  for (const id of s.hands[seat]) if (s.mark[id] && s.faces[id] === f) seen++;
  for (const d of s.disc) if (!d.as && s.mark[d.id] && s.faces[d.id] === f) seen++;
  return total - seen;
}
function chooseClaim(s, seat, r) {
  const all = claimsNow(s).filter((f) => claimLeft(s, seat, f) > 0);
  const nums = all.filter(isNum);
  const pool = nums.length && r() < 0.75 ? nums : all.length ? all : claimsNow(s);
  return pool[Math.floor(r() * pool.length)];
}
// Wahrscheinlichkeit, dass die Ansage gelogen ist, aus Sicht des Platzes.
function lieChance(s, seat) {
  const c = s.claim;
  const k = claimLeft(s, seat, c.f);
  if (k <= 0) return 1;
  const y = symOf(c.f);
  let p = 0.34;
  if (y === 'wd4') p = 0.62;
  else if (y === 'd2' || y === 'skip' || y === 'rev') p = 0.42;
  if (cnt(s, c.seat) <= 1) p += 0.15;
  return p;
}

// ---------- Ein Zug nach Faustregeln ----------
export const SLIP = { leicht: 0.8, mittel: 0.35 };
export function policy(s, seat, r, kind = 'mittel') {
  const L = legalFor(s, seat);
  const easy = kind === 'leicht';
  const knows = kind === 'alle';
  if (L.give) return giveAction(s, seat, L, r, easy);
  if (L.press) return { t: 'press', seat };
  if (L.color) {
    // Farbroulette: Die Farbe, von der noch am meisten im Spiel sein dürfte, beendet das Aufdecken am schnellsten.
    let best = null; let bv = Infinity;
    for (const c of colorsNow(s)) {
      let k = 0;
      for (const id of s.hands[seat]) if (colorOf(face(s, id)) === c) k++;
      for (const d of s.disc) if (colorOf(face(s, d.id)) === c) k++;
      k += r() * 0.5;
      if (k < bv) { bv = k; best = c; }
    }
    return { t: 'color', seat, color: best };
  }
  if (L.believe) {
    if (knows) return { t: face(s, s.claim.id) === s.claim.f ? 'believe' : 'doubt', seat };
    const p = lieChance(s, seat);
    const hit = ['d2', 'wd4', 'skip'].includes(symOf(s.claim.f)) ? 0.12 : 0;
    const x = easy ? (r() < 0.3 ? 1 : 0) : p >= 1 || r() < p * 0.75 + hit ? 1 : 0;
    return { t: x ? 'doubt' : 'believe', seat };
  }
  if (L.place) {
    const h = s.hands[seat].slice().sort((a, b) => pointsOf(face(s, b), 'liar') - pointsOf(face(s, a), 'liar'));
    const own = h.filter((id) => colorOf(face(s, id)) === L.place);
    return { t: 'place', seat, card: (own.length ? own : h)[0] };
  }
  if (L.judge) {
    if (!L.judge.length) return { t: 'done', seat };
    if (knows) {
      const lies = L.judge.filter((i) => colorOf(face(s, s.lc.cards[i])) !== s.lc.color);
      return lies.length ? { t: 'accuse', seat, target: lies[0] } : { t: 'done', seat };
    }
    // Aufdecken kostet nichts. Zuerst die, die gleich fertig wären.
    const t = L.judge.slice().sort((a, b) => cnt(s, a) - cnt(s, b) || r() - 0.5);
    return { t: 'accuse', seat, target: easy ? L.judge[Math.floor(r() * L.judge.length)] : t[0] };
  }
  if (L.doubt && s.phase === 'turn') {
    const p = s.pending;
    let yes;
    if (knows) yes = p.bluff;
    else if (easy) yes = r() < 0.15;
    else yes = r() < Math.min(0.3, 0.02 + 0.025 * cnt(s, p.from));
    if (yes) return { t: 'doubt', seat };
  }
  if (L.plays.length) {
    // Leicht macht oft Fehler, Mittel manchmal: übersehene Karten, irgendeine Karte, irgendeine Farbe.
    const slip = SLIP[kind] || 0;
    if (slip) {
      if (easy && L.draw && s.phase === 'turn' && r() < 0.12) return { t: 'draw', seat };
      if (r() < slip) { const a = playOf(s, seat, L.plays[Math.floor(r() * L.plays.length)], r); if (a.color) a.color = colorsNow(s)[Math.floor(r() * 4)]; return a; }
    }
    let best = null; let bv = -Infinity;
    for (const id of L.plays) { const v = rate(s, seat, id, face(s, id), r); if (v > bv) { bv = v; best = id; } }
    // Freiwillig aussetzen lohnt nur, wenn die Karte einen schlechten Handtausch erzwingt, oder um einen gezogenen Joker aufzuheben.
    const y = symOf(face(s, best));
    if (bv < -4 && (y === 'aswap' || (s.cfg.seven0 && (y === '7' || y === '0')))) { if (L.pass) return { t: 'pass', seat }; if (L.draw) return { t: 'draw', seat }; }
    if (s.phase === 'drawn' && L.pass && isWild(face(s, best)) && s.cfg.variant !== 'wild' && bv < W.keepWild) return { t: 'pass', seat };
    return playOf(s, seat, best, r);
  }
  if (L.bluff && L.bluff.length && r() < (easy ? 0.35 : 0.7)) {
    const h = L.bluff.slice().sort((a, b) => pointsOf(face(s, b), 'liar') - pointsOf(face(s, a), 'liar'));
    return playOf(s, seat, h[0], r, chooseClaim(s, seat, r));
  }
  if (L.take) return { t: 'take', seat };
  if (L.pass) return { t: 'pass', seat };
  if (L.draw) return { t: 'draw', seat };
  throw new Error('Computer ohne Zug: ' + s.phase);
}

function giveAction(s, seat, L, r, easy) {
  const h = s.hands[seat].map((id) => ({ id, v: easy ? r() : keepValue(s, seat, id) + r() * 0.1 })).sort((a, b) => a.v - b.v);
  return { t: 'give', seat, cards: h.slice(0, L.give.n).map((x) => x.id) };
}
const keepValue = (s, seat, id) => { const f = face(s, id); return isWild(f) ? 3 : s.hands[seat].reduce((k, x) => k + (colorOf(face(s, x)) === colorOf(f) ? 0.5 : 0), 0) + (isNum(f) ? 0 : 0.6); };

// ---------- Suche (Schwer und „kennt alle Karten“) ----------
// Jede Möglichkeit wird in denselben zufällig zu Ende gespielten Runden geprüft.
function options(s, seat, r) {
  const L = legalFor(s, seat);
  const out = []; const seen = new Set();
  const add = (a, k) => { if (!seen.has(k)) { seen.add(k); out.push(a); } };
  for (const id of L.plays) {
    const f = face(s, id);
    const base = playOf(s, seat, id, r);
    if (base.color) {
      const cs = new Set([base.color]);
      for (const x of s.hands[seat]) { const c = colorOf(face(s, x)); if (c) cs.add(c); }
      for (const c of cs) {
        if (base.target === undefined) add({ ...base, color: c }, f + c);
        else for (const t of targets(s, seat)) add({ ...base, color: c, target: t }, f + c + t);
      }
    } else if (base.target !== undefined) for (const t of targets(s, seat)) add({ ...base, target: t }, f + 't' + t);
    else add(base, f + (s.mark && s.mark[id] ? '*' : ''));
  }
  if (L.draw && (!out.length || s.hands[seat].length <= 3 || s.cfg.variant === 'wild')) add({ t: 'draw', seat }, 'draw');
  if (L.pass) add({ t: 'pass', seat }, 'pass');
  if (L.take) add({ t: 'take', seat }, 'take');
  return out;
}
const targets = (s, seat) => foes(s, seat).sort((a, b) => cnt(s, a) - cnt(s, b)).slice(0, 3);

// Alles, was der Platz nicht kennt, in einer Reihenfolge, die nichts über die echte Lage verrät.
export function hiddenIds(s, seat) {
  const a = [...s.pile, ...s.aside];
  for (let i = 0; i < s.n; i++) if (i !== seat) a.push(...s.hands[i]);
  const key = (id) => s.faces[id] + (s.dark ? s.dark[id] : '') + (s.mark ? s.mark[id] : '');
  return a.map((id) => [key(id), id]).sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map((x) => x[1]);
}
function mix(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export function guess(s, seat, hidden, r) {
  const t = clone(s);
  t.ev = []; t.history = [];
  if (t.dark) return guessFlip(t, seat, r);
  const pool = mix(hidden.slice(), r);
  let k = 0;
  for (let i = 0; i < t.n; i++) {
    if (i === seat) continue;
    for (let j = 0; j < t.hands[i].length; j++) {
      // Wer eine Farbe eben nicht bedienen konnte, hat sie vermutlich nicht.
      for (let tr = 0; tr < 5; tr++) {
        const c = colorOf(face(t, pool[k]));
        if (!c || !t.lack[i][c]) break;
        const x = k + Math.floor(r() * (pool.length - k));
        [pool[k], pool[x]] = [pool[x], pool[k]];
      }
      t.hands[i][j] = pool[k++];
    }
  }
  t.pile = pool.slice(k, k + t.pile.length);
  t.aside = pool.slice(k + t.pile.length);
  if (t.pending && t.pending.doubt) t.pending.bluff = r() < 0.3;
  return t;
}
// Flip: Bei den anderen ist die unbenutzte Seite zu sehen, sie bleibt also stehen. Geraten wird nur, was noch niemand
// sehen konnte. Welche Seiten zusammengehören, ist dabei ebenfalls geraten.
function guessFlip(t, seat, r) {
  const bit = t.side ? 2 : 1;
  const front = (t.side ? t.dark : t.faces).slice(); const back = (t.side ? t.faces : t.dark).slice();
  const rest = [...t.pile, ...t.aside];
  const open = []; // [Platz, Karte], deren Vorderseite unbekannt ist
  for (let i = 0; i < t.n; i++) if (i !== seat) for (const id of t.hands[i]) if (!(t.seen && t.seen[id] & bit)) open.push([i, id]);
  const slots = [...open, ...rest.map((id) => [-1, id])];
  const pool = mix(slots.map(([, id]) => front[id]).sort(), r);
  slots.forEach(([i, id], k) => {
    for (let tr = 0; tr < 5 && i >= 0; tr++) {
      const c = colorOf(pool[k]);
      if (!c || !t.lack[i][c]) break;
      const x = k + Math.floor(r() * (pool.length - k));
      [pool[k], pool[x]] = [pool[x], pool[k]];
    }
    front[id] = pool[k];
  });
  const under = mix(rest.map((id) => back[id]).sort(), r);
  rest.forEach((id, k) => { back[id] = under[k]; });
  if (t.side) { t.dark = front; t.faces = back; } else { t.faces = front; t.dark = back; }
  if (t.pending && t.pending.doubt) t.pending.bluff = r() < 0.3;
  return t;
}
function known(s, r) {
  const t = clone(s);
  t.ev = []; t.history = [];
  mix(t.pile, r);
  return t;
}

function value(s, seat) {
  if (s.phase === 'end') return s.winners.includes(seat) ? 1 : 0;
  if (s.out[seat]) return 0;
  let sum = 0;
  const w = (i) => { const k = cnt(s, i); return 1 / ((k + 0.6) * (k + 0.6)); };
  for (let i = 0; i < s.n; i++) if (inPlay(s, i)) sum += w(i);
  let me = inPlay(s, seat) ? w(seat) : 1;
  if (isTeams(s)) { const p = partner(s, seat); if (inPlay(s, p)) me = (me + w(p)) / 2; }
  return Math.min(0.95, me / (sum || 1));
}

// Einstellungen der Suche, gemessen mit tools/uno-levels.mjs.
export const T = { depth: 26, sure: 1.5 };
export class Search {
  constructor(s, seat, kind, r) {
    this.s = s; this.seat = seat; this.kind = kind; this.r = r;
    this.opts = options(s, seat, r).map((a) => ({ a, n: 0, d: 0, dd: 0 }));
    // Vergleichsmaß ist der Zug nach Faustregeln: Abgewichen wird nur, wenn die Rechnung deutlich dafür spricht.
    this.base = Math.max(0, this.opts.findIndex((o) => sameMove(s, o.a, policy(s, seat, makeRand(1), 'schwer'))));
    this.hidden = kind === 'alle' ? null : hiddenIds(s, seat);
    this.plies = Math.min(260, T.depth * alive(s));
    this.rounds = 0;
  }
  get trivial() { return this.opts.length <= 1; }
  play(start, o, seed) {
    const t = clone(start);
    t.rng = seedRng(seed);
    const pr = makeRand(seed ^ 0x9e3779b9);
    try {
      applyMut(t, o.a);
      for (let i = 0; i < this.plies && t.phase !== 'end'; i++) {
        applyMut(t, policy(t, waiting(t)[0], pr, 'schwer'));
        t.ev.length = 0;
      }
      return value(t, this.seat);
    } catch { return 0; }
  }
  step() {
    const { s, seat, r } = this;
    const start = this.hidden ? guess(s, seat, this.hidden, r) : known(s, r);
    const seed = Math.floor(r() * 4294967296);
    const b = this.opts[this.base];
    const v0 = this.play(start, b, seed);
    b.n++;
    // Nach einigen Runden nur noch die besten weiterprüfen.
    const cut = this.rounds >= 24 && this.rounds % 3 ? this.ranked().slice(0, Math.max(2, Math.ceil(this.opts.length / 3))) : this.opts;
    for (const o of cut) {
      if (o === b) continue;
      const d = this.play(start, o, seed) - v0;
      o.d += d; o.dd += d * d; o.n++;
    }
    this.rounds++;
  }
  // Mittlerer Vorteil gegenüber der Faustregel, abzüglich der Unsicherheit.
  gain(o) {
    if (o === this.opts[this.base]) return 0;
    if (o.n < 8) return -1;
    const m = o.d / o.n;
    return m - T.sure * Math.sqrt(Math.max(1e-6, o.dd / o.n - m * m) / o.n);
  }
  ranked() { return this.opts.slice().sort((x, y) => this.gain(y) - this.gain(x)); }
  best() { return this.opts.length ? this.ranked()[0].a : null; }
}
function sameMove(s, a, b) {
  return a.t === b.t && a.color === b.color && a.target === b.target && (a.card === b.card || (a.card !== undefined && b.card !== undefined && face(s, a.card) === face(s, b.card)));
}

const searchable = (s, seat) => s.cfg.variant !== 'liar' && (s.phase === 'turn' || s.phase === 'drawn') && s.turn === seat && !(s.pending && s.pending.doubt);

// Sofortiger Zug mit fester Zahl an Rechenrunden (Tests, abgelaufene Zugzeit).
export function botAction(s, seat, lvl, { rounds = 40, rand = Math.random } = {}) {
  const kind = levelKind(lvl);
  if ((kind === 'schwer' || kind === 'alle') && searchable(s, seat)) {
    const q = new Search(s, seat, kind, rand);
    if (!q.trivial) for (let i = 0; i < rounds; i++) q.step();
    const a = q.best();
    if (a) return a;
  }
  return policy(s, seat, rand, kind);
}

// Dasselbe in kleinen Stücken, damit der Tisch beim Spielleiter flüssig bleibt.
export async function botThink(s, seat, lvl, { budgetMs = 500, slice = 10, rand = Math.random, now = () => performance.now(), stop = () => false } = {}) {
  const kind = levelKind(lvl);
  if ((kind !== 'schwer' && kind !== 'alle') || !searchable(s, seat)) return policy(s, seat, rand, kind);
  const q = new Search(s, seat, kind, rand);
  if (q.trivial) return q.best() || policy(s, seat, rand, kind);
  const end = now() + budgetMs;
  while (now() < end && q.rounds < 1200 && !stop()) {
    const t = now() + slice;
    do q.step(); while (now() < t);
    await new Promise((ok) => setTimeout(ok, 4));
  }
  return q.best();
}

// ---------- Außer der Reihe: UNO rufen, erwischen, anzweifeln, dazwischenwerfen ----------
const SKILL = { leicht: { uno: 0.7, catch: 0.25, doubt: 0.03, jump: 0.3 }, mittel: { uno: 0.88, catch: 0.5, doubt: 0.06, jump: 0.7 }, schwer: { uno: 0.97, catch: 0.8, doubt: 0.08, jump: 0.95 }, alle: { uno: 1, catch: 0.9, doubt: 1, jump: 1 } };

// Ruft der Computer UNO, bevor er seine vorletzte Karte legt? (Wird vor dem Zug gefragt.)
export function botCallsUno(s, seat, lvl, r = Math.random) { return !!legalFor(s, seat).uno && r() < SKILL[levelKind(lvl)].uno; }

// Reaktion auf die Lage, wenn der Platz nicht dran ist. null = nichts tun.
export function botReaction(s, seat, lvl, r = Math.random) {
  if (s.phase === 'end') return null;
  const kind = levelKind(lvl);
  const k = SKILL[kind];
  const L = legalFor(s, seat);
  if (L.catch !== null && L.catch !== undefined) return r() < k.catch ? { t: 'catch', seat } : null;
  if (s.phase === 'claim' && L.doubt && believer(s) !== seat) {
    if (kind === 'alle') return face(s, s.claim.id) !== s.claim.f && r() < 0.6 ? { t: 'doubt', seat } : null;
    const p = lieChance(s, seat);
    return (p >= 1 && kind !== 'leicht' ? r() < 0.7 : r() < k.doubt * p * 2) ? { t: 'doubt', seat } : null;
  }
  if (L.jump.length && r() < k.jump) {
    const f = face(s, L.jump[0]);
    if (rate(s, seat, L.jump[0], f, r) < -2) return null;
    return playOf(s, seat, L.jump[0], r);
  }
  return null;
}
