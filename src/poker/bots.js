// Computergegner in drei Stufen. Sie sehen nur, was ein Mensch an ihrem Platz auch sieht: eigene Karten, Tischkarten,
// Einsätze und wie oft jeder in dieser Partie mitgeht und erhöht.
import { makeRng } from '../rng.js';
import { makeDeck } from '../deck.js';
import { enc, score } from './eval.js';
import { UNIT } from './config.js';

// Wie viel Prozent aller Startkarten besser sind (0: die besten). Zeile und Spalte nach Wert, je zwei Ziffern: Zeile größer
// als Spalte heißt gleiche Farbe, kleiner heißt verschiedene Farben. Ausgerechnet mit eval.js aus je 60000 Partien.
const T52 = '53999695979895908476675637834294899192938881726149348273318286878585777160452979696022757680787465544325817163581569686663625140288273655749095957525348362379736458463905464441383221706866544739290234312624176258555047362720021918141055514844413325191101141208454239373330221511070107063530302623201612060604000322191613161311090404030200';
const T36 = '819997919395898366886285727480867758796344565360656943705240313541485037755539220917242830786145320603192126736846330806021513635446341207050110493933271207040300';
export function startRank(cards, short) {
  const T = short ? T36 : T52; const low = short ? 4 : 0; const n = 13 - low;
  const [a, b] = cards.map(enc); const hi = Math.max(a >> 2, b >> 2) - low; const lo = Math.min(a >> 2, b >> 2) - low;
  const i = (a & 3) === (b & 3) ? hi * n + lo : lo * n + hi;
  return Number(T.slice(i * 2, i * 2 + 2));
}

const fast = (rnd) => { const next = makeRng(rnd.int(65536) * 65536 + rnd.int(65536)); return () => next() / 4294967296; };
const h7 = new Int32Array(7);

// Was die Karten a, b mit diesem Tisch schon sind: 4 stark, 3 höchstes Paar, 2 kleineres Paar, 1 Aussicht auf mehr, 0 nichts.
function made(a, b, board, n, short) {
  h7[0] = a; h7[1] = b; for (let i = 0; i < n; i++) h7[2 + i] = board[i];
  const me = score(h7, 2 + n, short) >> 20;
  for (let i = 0; i < n; i++) h7[i] = board[i];
  const table = score(h7, n, short) >> 20;
  if (me >= 2 && me > table) return me === 2 && table === 1 ? pairRank(a, b, board, n) : 4;
  if (me > table) return pairRank(a, b, board, n);
  return n < 5 && draw(a, b, board, n, short) ? 1 : 0;
}
function pairRank(a, b, board, n) {
  let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, board[i] >> 2);
  const x = a >> 2; const y = b >> 2;
  if (x === y) return x > top ? 3 : 2;
  return x === top || y === top ? 3 : 2;
}
function draw(a, b, board, n, short) {
  let same = 0; let both = 0; let m = (1 << (a >> 2)) | (1 << (b >> 2));
  for (let i = 0; i < n; i++) { if ((board[i] & 3) === (a & 3)) same++; if ((board[i] & 3) === (b & 3)) both++; m |= 1 << (board[i] >> 2); }
  if ((a & 3) === (b & 3) ? same >= 2 : Math.max(same, both) >= 3) return true;
  const low = short ? 4 : 0;
  m = (m << 1) | (m & 0x1000 ? 1 << low : 0); // Ass auch unten
  let run = 0; for (let r = low; r < 14; r++) { run = (m >> r) & 1 ? run + 1 : 0; if (run >= 4) return true; }
  return false;
}

// Gewinnchance gegen Gegner, deren Karten zu ihrem bisherigen Spiel passen. who: [{ cap, bets, calls }], cap in Prozent der Startkarten.
export function equity(mine, board, who, rnd, sims, short) {
  const next = fast(rnd);
  const me = mine.map(enc); const bd = board.map(enc); const n = bd.length;
  const used = new Set([...me, ...bd]);
  const rest = Int32Array.from(makeDeck(short ? 36 : 52).map(enc).filter((c) => !used.has(c))); const N = rest.length;
  const T = short ? T36 : T52; const low = short ? 4 : 0; const w = 13 - low;
  const rank = (a, b) => { const x = (a >> 2) - low; const y = (b >> 2) - low; const hi = x > y ? x : y; const lo = x > y ? y : x; const i = ((a & 3) === (b & 3) ? hi * w + lo : lo * w + hi) * 2; return (T.charCodeAt(i) - 48) * 10 + T.charCodeAt(i + 1) - 48; };
  const swap = (i) => { const j = i + Math.floor(next() * (N - i)); const t = rest[i]; rest[i] = rest[j]; rest[j] = t; };
  const fits = (o, a, b) => {
    if (o.cap < 99 && rank(a, b) > o.cap && next() > 0.1) return false;
    if (n && (o.bets || o.calls)) {
      const m = made(a, b, bd, n, short);
      let p = 1;
      if (o.bets) { const g = Math.min(3, o.bets) - 1; p = m === 4 ? 1 : m === 3 ? [1, 0.8, 0.5][g] : m === 2 ? [0.5, 0.25, 0.12][g] : m === 1 ? [0.6, 0.4, 0.2][g] : [0.28, 0.14, 0.07][g]; p = Math.min(1, p * o.wild); } else p = m >= 2 || m === 1 ? 1 : 0.35;
      if (p < 1 && next() > p) return false;
    }
    return true;
  };
  const opp = new Int32Array(who.length * 2);
  let win = 0;
  for (let k = 0; k < sims; k++) {
    let at = 0;
    for (let j = 0; j < who.length; j++) {
      for (let t = 0; t < 14; t++) { swap(at); swap(at + 1); if (fits(who[j], rest[at], rest[at + 1])) break; }
      opp[j * 2] = rest[at]; opp[j * 2 + 1] = rest[at + 1]; at += 2;
    }
    for (let i = 0; i < n; i++) h7[2 + i] = bd[i];
    for (let i = n; i < 5; i++) { swap(at); h7[2 + i] = rest[at++]; }
    h7[0] = me[0]; h7[1] = me[1];
    const x = score(h7, 7, short); let tie = 1; let lost = false;
    for (let j = 0; j < who.length && !lost; j++) { h7[0] = opp[j * 2]; h7[1] = opp[j * 2 + 1]; const y = score(h7, 7, short); if (y > x) lost = true; else if (y === x) tie++; }
    if (!lost) win += 1 / tie;
  }
  return win / sims;
}

// ---------- Lage ----------
function look(v) {
  const { me, opt } = v;
  const others = v.chips.map((_, i) => i).filter((i) => i !== me && !v.folded[i]);
  const pot = v.pot + v.bet.reduce((a, b) => a + b, 0);
  const stack = v.chips[me] + v.bet[me];
  const reach = Math.min(stack, Math.max(...others.map((i) => v.chips[i] + v.bet[i]))); // so viel steht höchstens auf dem Spiel
  const now = v.acts.filter((a) => a[3] === v.street); const raises = now.filter((a) => a[1] === 'hoch').length;
  const moved = new Set(now.map((a) => a[0]));
  const behind = others.filter((i) => !moved.has(i) && v.chips[i] > 0).length; // kommen noch dran
  const lastUp = v.acts.filter((a) => a[1] === 'hoch').pop();
  return { me, opt, others, pot, stack, reach, raises, behind, lead: !!lastUp && lastUp[0] === me, short: v.cfg.deck === 36, bb: v.bb, call: opt.call, odds: opt.call / (pot + opt.call), can: opt.min !== null };
}
// Gegner nach ihrem Verhalten einschätzen, erst nach Erfahrungswerten, mit jeder Hand mehr nach dem, was sie wirklich tun.
function read(v, i) {
  const st = v.stat[i]; const mix = (x, base) => (x + base * 8) / (st[0] + 8);
  const inPct = 100 * mix(st[1], 0.36); const upPct = 100 * mix(st[2], 0.18);
  let cap = 100; let ups = 0;
  for (const [seat, t] of v.acts.filter((a) => a[3] === 0)) {
    if (t === 'hoch') { ups++; if (seat === i) cap = Math.min(cap, ups === 1 ? upPct * 1.15 : ups === 2 ? upPct * 0.45 : upPct * 0.25); } else if (t === 'mit' && seat === i) cap = Math.min(cap, ups === 0 ? inPct * 1.6 : ups === 1 ? inPct * 1.1 : inPct * 0.55);
  }
  const post = v.acts.filter((a) => a[0] === i && a[3] > 0);
  const wild = Math.max(0.6, Math.min(2.2, ((st[3] + 2.4) / (st[3] + st[4] + 6)) / 0.4)); // wie oft er nach den ersten Karten setzt statt nur mitzugehen
  return { cap: Math.max(3, Math.min(100, cap)), bets: post.filter((a) => a[1] === 'hoch').length, calls: post.filter((a) => a[1] === 'mit').length, wild };
}

const round = (x) => Math.round(x / UNIT) * UNIT;
const quit = (L) => ({ t: L.call ? 'pass' : 'schieb' });
const stay = (L) => ({ t: L.call ? 'mit' : 'schieb' });
// Erhöhen auf ungefähr x. Bliebe kaum etwas übrig, gleich alles.
function raise(L, x) {
  if (!L.can) return stay(L);
  let to = Math.max(L.opt.min, Math.min(L.opt.max, round(x)));
  if (to > L.opt.max * 0.7) to = L.opt.max;
  return { t: 'hoch', to };
}

export function decide(v, lvl, rnd) {
  const L = look(v);
  return (lvl === 'leicht' ? easy : lvl === 'schwer' ? hard : medium)(v, L, rnd);
}

// ---------- Leicht: spielt fast alles mit, erhöht selten, blufft kaum ----------
function easy(v, L, rnd) {
  const price = L.call / Math.max(1, v.chips[L.me]);
  if (!v.board.length) {
    const p = startRank(v.mine, L.short) + rnd.int(31) - 15;
    if (p < 6 && L.can && rnd.chance(0.45)) return raise(L, v.cur + L.bb * 2);
    if (!L.call) return stay(L);
    return p < (price > 0.4 ? 14 : price > 0.12 ? 38 : 72) ? stay(L) : quit(L);
  }
  const m = made(...v.mine.map(enc), v.board.map(enc), v.board.length, L.short);
  if (!L.call) return L.can && rnd.chance([0.06, 0.1, 0.2, 0.45, 0.7][m]) ? raise(L, v.cur + Math.max(L.bb, L.pot * 0.4)) : stay(L);
  if (m === 4 && L.can && rnd.chance(0.3)) return raise(L, v.cur * 2);
  return rnd.chance([[0.22, 0.6, 0.75, 0.95, 1], [0.08, 0.35, 0.5, 0.85, 1], [0.03, 0.1, 0.25, 0.65, 0.95]][price > 0.5 ? 2 : price > 0.15 ? 1 : 0][m]) ? stay(L) : quit(L);
}

// ---------- Mittel: rechnet seine Chance gegen beliebige Karten aus ----------
function medium(v, L, rnd) {
  const p = v.mine && startRank(v.mine, L.short);
  if (!v.board.length) {
    const deep = L.reach / L.bb; const jitter = rnd.int(9) - 4;
    if (!L.raises) {
      if (p + jitter < (L.others.length < 3 ? 30 : 17)) return raise(L, L.bb * (deep < 8 ? 99 : 3));
      return !L.call || p + jitter < (L.others.length < 3 ? 75 : 45) ? stay(L) : quit(L);
    }
    if (p < 4) return raise(L, v.cur * 3);
    const big = L.call / Math.max(1, v.chips[L.me]);
    return p + jitter < (big > 0.35 ? 10 : L.call > L.bb * 4 ? 18 : 32) * (L.others.length === 1 ? 1.7 : 1) ? stay(L) : quit(L);
  }
  const e = equity(v.mine, v.board, L.others.map(() => ({ cap: 100, bets: 0, calls: 0, wild: 1 })), rnd, 220, L.short) + (rnd.int(9) - 4) / 100;
  const good = [0, 0.62, 0.52, 0.45][Math.min(3, L.others.length)];
  if (!L.call) return e > good || rnd.chance(0.07) ? raise(L, v.cur + L.pot * (e > 0.8 ? 0.7 : 0.5)) : stay(L);
  if (e > good + 0.2 && L.raises < 3) return raise(L, v.cur * 2.5);
  return e > L.odds + 0.07 ? stay(L) : quit(L);
}

// ---------- Schwer: schätzt die Karten der Gegner nach ihrem Spiel ein, wählt Einsätze nach dem Topf und blufft gezielt ----------
const PUSH = [0, 62, 46, 34, 27, 22, 19, 17]; const OPEN = [0, 78, 48, 36, 28, 23, 19, 17];
function hard(v, L, rnd) {
  const p = startRank(v.mine, L.short); const M = L.reach / L.bb; const who = L.others.map((i) => read(v, i));
  if (!v.board.length) {
    const limp = v.acts.filter((a) => a[1] === 'mit').length;
    const wait = Math.max(1, Math.min(7, L.behind + (L.raises ? 0 : limp)));
    if (!L.raises) {
      if (M <= 9) return p < PUSH[wait] * (1 + (9 - M) * 0.07) ? raise(L, L.opt.max || 0) : quit(L);
      const mine = v.big === L.me; // großer Pflichteinsatz: Weitergehen kostet nichts
      if (p < (mine ? 18 : OPEN[wait]) - limp * 3 || (mine && limp === 1 && rnd.chance(0.2))) return raise(L, L.bb * (rnd.chance(0.5) ? 2.5 : 3) + limp * L.bb);
      if (!L.call) return stay(L);
      return L.others.length > 1 && limp && p < 45 && L.odds < 0.3 ? stay(L) : v.small === L.me && p < 82 && L.odds < 0.28 ? stay(L) : quit(L);
    }
    const e = equity(v.mine, [], who, rnd, 350, L.short);
    const fair = 1 / (L.others.length + 1);
    if (L.call >= v.chips[L.me] || L.reach - v.bet[L.me] <= L.call) return e > L.odds + 0.015 ? stay(L) : quit(L); // hier geht es um alles
    if (e > fair + 0.14 && (L.raises < 3 || p < 4)) return raise(L, M < 16 ? L.opt.max : v.cur * (v.acts.some((a) => a[1] === 'mit') ? 3.8 : 3));
    if (L.raises === 1 && p > 12 && p < 42 && M > 14 && rnd.chance(0.07)) return raise(L, v.cur * 3);
    const later = v.dealer === L.me ? 0.02 : 0.055; // ohne die letzte Entscheidung ist dieselbe Chance weniger wert
    return e > L.odds + later && (p < 55 || L.odds < 0.2) ? stay(L) : quit(L);
  }
  const e = equity(v.mine, v.board, who, rnd, 420, L.short);
  const m = made(...v.mine.map(enc), v.board.map(enc), v.board.length, L.short); const k = L.others.length;
  const good = [0, 0.57, 0.47, 0.4][Math.min(3, k)];
  const spr = (L.reach - v.bet[L.me]) / L.pot; const loose = L.others.some((i) => v.stat[i][0] > 6 && v.stat[i][4] > v.stat[i][5] * 1.6); // geht fast immer mit
  if (!L.call) {
    if (e > good) return e > 0.9 && v.street < 3 && rnd.chance(0.25) ? stay(L) : raise(L, v.cur + L.pot * (spr < 1 ? 9 : e > 0.8 ? 0.8 : 0.55));
    const bluff = k > 2 || loose ? 0.02 : m === 1 ? 0.5 : (v.street === 1 && L.lead ? 0.5 : v.street === 3 ? 0.2 : 0.16) / k;
    return rnd.chance(bluff) ? raise(L, v.cur + L.pot * (v.street === 3 ? 0.65 : 0.5)) : stay(L);
  }
  if (e > good + 0.17 && (L.raises < 2 || e > 0.88)) return raise(L, spr < 1.6 ? L.opt.max : v.cur + (L.pot + L.call) * 0.75);
  if (e > L.odds + (v.street < 3 ? 0.03 : 0.01)) return stay(L);
  if (m === 1 && v.street < 3 && spr > 1.5 && e > L.odds - 0.06) return stay(L);
  if (k === 1 && !loose && L.raises === 1 && v.street < 3 && spr > 2 && rnd.chance(m === 1 ? 0.18 : 0.04)) return raise(L, v.cur + (L.pot + L.call) * 0.75);
  return quit(L);
}
