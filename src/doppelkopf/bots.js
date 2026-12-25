// Computergegner. Sie bekommen nur die Sicht ihres Platzes: eigene Karten, gelegte Karten, Ansagen und was daraus folgt.
// Leicht spielt oft irgendeine erlaubte Karte und achtet nicht auf Partner. Mittel spielt nach Faustregeln (fast.js).
// Schwer verteilt die unbekannten Karten viele Male so, wie sie liegen könnten, und spielt jede Möglichkeit zu Ende.
import { ALL, NUM, tableFor, hint, choices, playOut } from './fast.js';
import { isTrump, isRe, isFox, base, suitOf, rankOf, trumpSuit, SOLOS, legal } from './cards.js';
import { judge, cardsFor } from './score.js';
import { holders } from './who.js';

const WORLDS = { mittel: 14, schwer: 90 };
const LIMIT_MS = 420; // länger rechnet Schwer nie an einer Karte
const PACE_MS = 450; // so lange dauert jede Entscheidung am Tisch, auch die leichte: Das Tempo soll nichts verraten

// ---------- Lage aus der Sicht ----------
export function situation(v, mode = v.mode) {
  const pos = (seat) => v.play.indexOf(seat); const me = pos(v.me);
  const T = tableFor(mode, { pigs: v.pigs, second: v.cfg.second });
  const inPlay = new Uint8Array(48); ALL.forEach((c, i) => { if (v.cfg.nines || rankOf(c) !== '9') inPlay[i] = 1; });
  const seen = new Uint8Array(48); const led = [0, 0, 0, 0, 0]; const got = [0, 0, 0, 0]; const won = [0, 0, 0, 0];
  const lack = [0, 1, 2, 3].map(() => [false, false, false, false, false]); const sp = [];
  const flags = { fuchs: v.cfg.fuchs && !v.pigs, doko: v.cfg.doko, karlchen: v.cfg.karlchen };
  const done = v.phase === 'stich' ? v.log.slice(0, -1) : v.log;
  const follow = (cards) => { const k = T.cls[NUM.get(cards[0].c)]; for (const x of cards.slice(1)) if (T.cls[NUM.get(x.c)] !== k) lack[pos(x.seat)][k] = true; return k; };
  for (const t of done) {
    led[follow(t.cards)]++;
    let sum = 0; const w = pos(t.win);
    for (const x of t.cards) { const c = NUM.get(x.c); seen[c] = 1; sum += T.pts[c]; if (T.fox >= 0 && flags.fuchs && isFox(x.c)) sp.push([w, pos(x.seat)]); }
    if (sum >= 40 && flags.doko) sp.push([w, -1]);
    got[w] += sum; won[w]++;
  }
  if (v.trick.length) follow(v.trick);
  const trick = v.trick.map((x) => NUM.get(x.c));
  const lead = pos(v.trick.length ? v.trick[0].seat : v.turn === null ? v.play[0] : v.turn);
  const ally = v.play.map((s) => (s === v.me ? 1 : v.party[s] === null || v.party[v.me] === null || v.open ? 0 : v.party[s] === v.party[v.me] ? 1 : -1));
  return { T, pos, me, hand: v.hand.map((c) => NUM.get(c)), trick, lead, seen, led, inPlay, ally, got, won, lack, sp, flags, done: done.length, solo: v.solo === null ? -1 : pos(v.solo), need: v.play.map((s) => v.counts[s]) };
}

// ---------- Unbekannte Karten verteilen ----------
// Eine mögliche Verteilung, die zu allem passt, was dieser Platz weiß.
export function deal(v, x, rnd) {
  const { T, me, inPlay, seen } = x; const mine = new Uint8Array(48); for (const c of x.hand) mine[c] = 1; for (const c of x.trick) mine[c] = 1;
  const rest = []; for (let c = 0; c < 48; c++) if (inPlay[c] && !seen[c] && !mine[c]) rest.push(c);
  const fixed = new Map(); let re = [false, false, false, false]; let solo = x.solo; let bride = -1;
  const queens = rest.filter((c) => isRe(ALL[c]));
  const put = (seat, k) => { for (const c of queens) if (k > 0 && !fixed.has(c)) { fixed.set(c, x.pos(seat)); k--; } };
  if (v.kind === 'normal') {
    const mineK = v.hand.filter(isRe).length + v.queens.filter((q) => q === v.me).length;
    const list = holders({ play: v.play, queens: v.queens, calls: v.calls, mine: { seat: v.me, k: mineK } })
      .filter((h) => h.every((s) => s === v.me || !x.lack[x.pos(s)][4] || v.queens.includes(s)));
    const all = list.length ? list : [[v.me, v.me]];
    const w = all.map(([a, b]) => (a === b && a !== v.me ? 0.1 : 1)); let r = rnd.int(10000) / 10000 * w.reduce((p, q) => p + q, 0); let i = 0;
    while (i < w.length - 1 && r >= w[i]) { r -= w[i]; i++; }
    const h = all[i];
    for (const s of new Set(h)) { re[x.pos(s)] = true; put(s, h.filter((q) => q === s).length - v.queens.filter((q) => q === s).length - (s === v.me ? v.hand.filter(isRe).length : 0)); }
    if (h[0] === h[1]) solo = x.pos(h[0]);
  } else {
    re = v.play.map((s) => v.party[s] === 're');
    if (v.kind === 'hochzeit') { if (v.open) bride = x.pos(v.bride); put(v.bride, 2); }
    if (v.kind === 'armut') { for (const c of v.armut.gave || []) fixed.set(NUM.get(c), x.pos(v.armut.from)); if (v.me === v.armut.from) for (const c of v.armut.gives || []) fixed.set(NUM.get(c), x.pos(v.armut.taker)); }
  }
  const poor = v.kind === 'armut' && v.armut.back !== null ? x.pos(v.armut.from) : -1;
  const cap = poor < 0 ? 99 : v.armut.back - [...v.log.flatMap((t) => t.cards), ...v.trick].filter((t) => t.seat === v.armut.from && isTrump(t.c, v.mode)).length;
  for (let tries = 0; tries < 14; tries++) {
    const strict = tries < 11; const hands = [[], [], [], []]; hands[me] = x.hand.slice();
    const need = x.need.slice(); need[me] = 0; let tr = 0; let ok = true;
    const may = (c, p) => need[p] > 0 && !(strict && (x.lack[p][T.cls[c]] || (p === poor && T.cls[c] === 4 && tr >= cap)));
    const give = (c, p) => { hands[p].push(c); need[p]--; if (p === poor && T.cls[c] === 4) tr++; };
    const open = [];
    for (const c of rest) { const p = fixed.get(c); if (p !== undefined && need[p] > 0) give(c, p); else open.push(c); }
    // Zuerst die Karten, für die es die wenigsten Plätze gibt.
    const free = (c) => [0, 1, 2, 3].filter((p) => p !== me && !(strict && (x.lack[p][T.cls[c]] || (p === poor && T.cls[c] === 4)))).length;
    const order = rnd.shuffle(open).map((c) => [free(c), c]).sort((a, b) => a[0] - b[0]);
    for (const [, c] of order) {
      const list = [0, 1, 2, 3].filter((p) => may(c, p));
      if (!list.length) { ok = false; break; }
      let r = rnd.int(list.reduce((a, p) => a + need[p], 0)); let i = 0;
      while (r >= need[list[i]]) { r -= need[list[i]]; i++; }
      give(c, list[i]);
    }
    if (ok) return { hands, re, solo, bride };
  }
  return null;
}
const world = (x, d) => ({ hands: d.hands.map((h) => h.slice()), trick: x.trick.slice(), lead: x.lead, re: d.re.slice(), solo: d.solo, bride: d.bride, seen: x.seen.slice(), led: x.led.slice(), inPlay: x.inPlay, got: x.got.slice(), won: x.won.slice(), done: x.done, sp: x.sp.slice(), flags: x.flags });

// Ausgang einer zu Ende gespielten Lage für einen Platz: Punkte im Spiel, dazu ein Hauch für jedes Auge.
function outcome(w) {
  const augen = { re: 0, ko: 0 }; const tricks = { re: 0, ko: 0 };
  for (let p = 0; p < 4; p++) { const k = w.re[p] ? 're' : 'ko'; augen[k] += w.got[p]; tricks[k] += w.won[p]; }
  const solo = w.solo >= 0; let extra = 0;
  if (!solo) for (const [win, from] of w.sp) if (from < 0 || w.re[from] !== w.re[win]) extra += w.re[win] ? 1 : -1;
  return { augen, tricks, solo, extra, re: w.re };
}
function worth(o, me, ann, old) {
  const v = judge({ augen: o.augen, tricks: o.tricks, ann, solo: o.solo, old }).value + o.extra;
  return (o.re[me] ? v * (o.solo ? 3 : 1) : -v) + (o.re[me] ? 1 : -1) * (o.augen.re - 120) * 0.012;
}

// ---------- Karte wählen ----------
const rough = (x, blind) => hint(x.T, blind ? { ...x, ally: x.ally.map((a, i) => (i === x.me ? 1 : 0)) } : x);
function* bestCard(v, x, rnd, n, limit) {
  const list = choices(x.T, x.hand, x.trick);
  if (list.length === 1) return list[0];
  const sum = list.map(() => 0); const t0 = Date.now(); const old = v.kind !== 'armut';
  const first = rough(x); sum[list.findIndex((c) => c >> 1 === first >> 1)] += n * 0.06;
  for (let k = 0; k < n; k++) {
    const d = deal(v, x, rnd);
    if (d) list.forEach((c, i) => {
      const w = world(x, d); const h = w.hands[x.me]; h.splice(h.indexOf(c), 1); w.trick.push(c);
      sum[i] += worth(outcome(playOut(x.T, w)), x.me, v.ann, old);
    });
    if (limit && Date.now() - t0 > limit && k >= 5) break;
    yield;
  }
  return list[sum.indexOf(Math.max(...sum))];
}
// Mögliche Ausgänge dieses Spiels, wenn alle vernünftig weiterspielen.
function* outcomes(v, x, rnd, n) {
  const out = [];
  for (let k = 0; k < n; k++) { const d = deal(v, x, rnd); if (d) out.push(outcome(playOut(x.T, world(x, d)))); yield; }
  return out;
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

// ---------- Ansagen ----------
// Erst entscheiden, wenn die Frist mit der nächsten Karte abläuft: Dann weiß man am meisten.
function* wantsCall(v, x, lvl, rnd) {
  if (!v.can.length) return null;
  const mine = v.party[v.me]; const reply = v.ann[mine] < 0 && v.hand.length < cardsFor(0, v.size, Math.max(0, v.clear - 1));
  if (!reply && v.hand.length > cardsFor(v.can[0], v.size, Math.max(0, v.clear - 1))) return null;
  const high = v.hand.filter((c) => isTrump(c, v.mode)).length + 2 * v.hand.filter((c) => ['h10', 'kD', 'pD'].includes(base(c))).length;
  if (lvl === 'leicht') return !reply && v.ann[mine] < 0 && v.mode === 'n' && high >= 14 ? 0 : null;
  const list = yield* outcomes(v, x, rnd, WORLDS[lvl] + 4);
  const old = v.kind !== 'armut'; const at = (l) => mean(list.map((o) => worth(o, x.me, { ...v.ann, [mine]: l }, old)));
  const gain = at(v.can[0]) - at(v.ann[mine]);
  return gain > (lvl === 'schwer' ? 0.55 : 1) * (list[0] && list[0].solo && v.party[v.me] === 're' ? 3 : 1) ? v.can[0] : null;
}

// ---------- Vor dem Spiel ----------
// Sicht, als liefe schon ein Spiel dieser Art.
const imagine = (v, kind, mode, solo) => ({ ...v, phase: 'spiel', kind, mode, solo, turn: v.play[0], trick: [], log: [], calls: [], queens: [], armut: null, open: kind === 'hochzeit', bride: kind === 'hochzeit' ? v.me : null, clear: 0, ann: { re: -1, ko: -1 }, pigs: v.cfg.pigs && trumpSuit(mode) === 'r' && v.hand.filter(isFox).length === 2, party: Array.from({ length: v.n }, (_, i) => (kind === 'solo' ? (i === solo ? 're' : 'ko') : kind === 'hochzeit' && i === v.me ? 're' : null)) });
function worthALook(hand, m) {
  const t = hand.filter((c) => isTrump(c, m)).length; const aces = hand.filter((c) => rankOf(c) === 'A' && !isTrump(c, m)).length;
  if (m === 'o') return aces >= 4;
  if (m === 'D' || m === 'B') return t >= 3 && t + aces >= 5;
  return t >= hand.length - 4 && hand.filter((c) => base(c) === 'h10' || (rankOf(c) === 'D' && 'kp'.includes(suitOf(c)))).length >= 2;
}
function* report(v, lvl, rnd) {
  const two = v.hand.filter(isRe).length === 2; const poor = v.cfg.armut && v.hand.filter((c) => isTrump(c, 'n')).length <= 3;
  const calm = two ? { t: 'melde', w: 'hochzeit' } : poor ? { t: 'melde', w: 'armut' } : { t: 'melde', w: 'gesund' };
  if (lvl === 'leicht') return calm;
  const modes = v.cfg.solos ? SOLOS.filter((m) => worthALook(v.hand, m)) : [];
  const silent = two && v.hand.filter((c) => isTrump(c, 'n')).length >= v.hand.length - 3;
  if (!modes.length && !silent) return calm;
  const n = WORLDS[lvl]; const none = { re: -1, ko: -1 };
  const rate = function* (kind, mode, solo) { const u = imagine(v, kind, mode, solo); const x = situation(u); return mean((yield* outcomes(u, x, rnd, n)).map((o) => worth(o, x.me, none, true))); };
  let best = calm; let top = (poor && !two ? 0 : yield* rate(two ? 'hochzeit' : 'normal', 'n', null)) + (lvl === 'schwer' ? 1.2 : 2.5);
  if (silent) { const x = yield* rate('normal', 'n', v.me); if (x > top) { top = x; best = { t: 'melde', w: 'gesund' }; } }
  for (const m of modes) { const x = yield* rate('solo', m, v.me); if (x > top) { top = x; best = { t: 'melde', w: 'solo', m }; } }
  return best;
}
function takes(v) {
  const t = v.hand.filter((c) => isTrump(c, 'n')).length; const high = v.hand.filter((c) => ['h10', 'kD', 'pD', 'hD'].includes(base(c))).length;
  return t + v.armut.k * 0.8 + high * 0.8 >= v.size * 0.78;
}
// Zurück gehen am liebsten kurze Fehlfarben ohne Ass, damit man frei wird. Trümpfe nur, wenn es nicht anders geht.
export function giveBack(v) {
  const left = v.hand.slice(); const out = [];
  while (out.length < v.armut.k) {
    const len = {}; for (const c of left) if (!isTrump(c, 'n')) len[suitOf(c)] = (len[suitOf(c)] || 0) + 1;
    const cost = (c) => (isTrump(c, 'n') ? 60 + (isFox(c) ? -4 : 0) + 'rhpk'.indexOf(suitOf(c)) + ({ D: 8, B: 5, 10: suitOf(c) === 'h' ? 20 : 0 }[rankOf(c)] || 0) : len[suitOf(c)] * 4 + (rankOf(c) === 'A' ? 14 : 0) - (rankOf(c) === '10' ? 1 : 0));
    left.sort((a, b) => cost(a) - cost(b)); out.push(left.shift());
  }
  return out;
}

function* think(v, lvl, rnd, limit) {
  if (v.phase === 'melden') return yield* report(v, lvl, rnd);
  if (v.phase === 'armut') return { t: 'nimm', ja: takes(v) };
  if (v.phase === 'geben') return { t: 'gib', cards: giveBack(v) };
  const x = situation(v);
  const call = yield* wantsCall(v, x, lvl, rnd);
  if (call !== null) return { t: 'ansage', l: call, r: v.round };
  const list = choices(x.T, x.hand, x.trick);
  let c;
  if (list.length === 1) [c] = list;
  else if (lvl === 'leicht') c = rnd.chance(0.35) ? rnd.pick(list) : rough(x, true);
  else if (lvl === 'schwer') c = yield* bestCard(v, x, rnd, WORLDS.schwer, limit);
  else c = rough(x);
  return { t: 'leg', c: v.hand.find((h) => base(h) === base(ALL[c])) };
}
// Ohne o wird in einem Stück gerechnet (Tests). Mit o macht der Computer Pausen, damit die Anzeige flüssig bleibt.
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
export function decide(v, lvl, rnd, o) {
  const g = think(v, lvl, rnd, o ? LIMIT_MS : 0);
  if (!o) { let s = g.next(); while (!s.done) s = g.next(); return s.value; }
  return (async () => {
    const from = Date.now(); let t = from; let s = g.next();
    for (; !s.done; s = g.next()) if (Date.now() - t > 12) { await wait(0); if (o.stop && o.stop()) return null; t = Date.now(); }
    await wait(Math.max(0, from + (o.pace ?? PACE_MS) - Date.now()));
    return s.value;
  })();
}
export function safeMove(v) {
  if (v.phase === 'melden') return { t: 'melde', w: 'gesund' };
  if (v.phase === 'armut') return { t: 'nimm', ja: false };
  if (v.phase === 'geben') return { t: 'gib', cards: giveBack(v) };
  return { t: 'leg', c: legal(v.hand, v.trick.map((t) => t.c), v.mode)[0] };
}
