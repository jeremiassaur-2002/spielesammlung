// Computergegner. Sie sehen nur die Sicht ihres Platzes und kennen verdeckte Karten so wenig wie ein Mensch.
//   leicht  zweifelt aus dem Bauch heraus, lügt nur, wenn es sein muss
//   mittel  zählt mit, was auf der eigenen Hand und im Stapel liegt, schätzt aber grob und mogelt nur ab und zu
//   schwer  rechnet aus, wie wahrscheinlich eine Lüge ist, merkt sich, wer welche Karten nehmen musste, und lügt gern,
//           solange wenig auf dem Spiel steht
import { rankOf } from '../deck.js';
import { ranksOf } from './config.js';

const groups = (hand) => { const g = {}; for (const c of hand) (g[rankOf(c)] ||= []).push(c); return g; };
const sum = (a) => a.reduce((x, y) => x + y, 0);
const last = (v) => v.pile[v.pile.length - 1];
const size = (v) => sum(v.pile.map((p) => p.k));

// So viele Karten des angesagten Werts können die anderen höchstens noch haben. 4 minus alles, was ich selbst habe oder
// in diesen Stapel gelegt habe.
const free = (v) => 4 - v.hand.filter((c) => rankOf(c) === v.rank).length - sum(v.pile.map((p) => (p.cards || []).filter((c) => rankOf(c) === v.rank).length));
export const surelyLie = (v) => last(v).k > free(v);

// ---------- Wie wahrscheinlich ist eine Lüge? ----------
const LIE_K = [0, 0.74, 0.2, 0.05, 0.01]; // so viele falsche Karten legt, wer gar keine passende hat
// P(genau j von u gesuchten Karten unter h aus U)
export function hyper(j, u, h, U) {
  if (j < 0 || j > u || j > h || h - j > U - u) return 0;
  let p = 1;
  for (let i = 0; i < j; i++) p *= ((u - i) / (U - i)) * ((h - i) / (i + 1));
  for (let i = 0; i < u - j; i++) p *= (U - h - i) / (U - j - i);
  return p;
}
export function lieChance(v) {
  const A = last(v); const { rank } = v; const know = v.know || {};
  if (A.k > free(v)) return 1;
  // Bekannte Karten dieses Werts: bei A selbst (sure) oder sicher bei anderen (off).
  let sure = 0; let off = 0; let knownA = 0; let known = 0;
  const before = sum(v.pile.filter((p) => p.seat === A.seat).map((p) => p.k)) - A.k;
  for (const [c, x] of Object.entries(know)) {
    known++;
    if (x.h === A.seat) knownA++;
    if (rankOf(c) !== rank) continue;
    if (x.h === A.seat) sure++; else if (!x.d) off++;
  }
  const u = Math.max(0, free(v) - sure - off);
  if (A.k > u + sure) return 1;
  // Was andere in diesem Stapel schon angesagt haben, ist zum Teil wahr und fehlt dann bei A.
  const others = sum(v.pile.filter((p) => p.seat !== A.seat && p.seat !== v.me).map((p) => p.k));
  const own = sum(v.pile.filter((p) => p.seat === v.me).map((p) => p.k));
  const U = Math.max(u, v.deck - 4 * v.gone.length - v.hand.length - own - known);
  const h = Math.min(U, Math.max(0, v.counts[A.seat] + A.k + before - knownA));
  const lead = v.pile.length === 1;
  const gone = Math.min(u, 0.45 * others) + 0.6 * before; // schon verbraucht
  const at = (j) => {
    // Erwartete Zahl passender Karten bei A: zwischen ganzen Werten gemittelt.
    const n = Math.max(0, u - gone); const lo = Math.floor(n); const f = n - lo;
    return (1 - f) * hyper(j - sure, lo, h, U) + f * hyper(j - sure, Math.min(u, lo + 1), h, U);
  };
  let honest = 0; let lie = 0;
  for (let j = 0; j <= 4; j++) {
    // Wer herauskommt, sucht sich den Wert aus und nimmt gern einen, von dem er mehrere hat.
    const p = at(j) * (lead ? [0.12, 1, 3, 6, 8][j] : 1);
    if (!p) continue;
    if (j === 0) lie += p * LIE_K[A.k];
    else if (j < A.k) lie += p * 0.22 * LIE_K[A.k - j];
    else if (j === A.k) honest += p * 0.72;
    else { honest += p * 0.08; }
  }
  return honest + lie ? lie / (honest + lie) : 1;
}

// ---------- Zweifeln ----------
// Stellschrauben, durch viele Partien gegeneinander gefunden. x…: wie oft „schwer“ beim Legen mogelt.
const TUNE = { win: 0.9, lead: 1.5, skip: 0.7, risk: 0.6, honest: 0.45, base: 0.35, xlead: 0.15, xtwo: 0.12, xsave: 0.15, xmore: 0.08 };
const BASE = { win: 0.6, lead: 1.1, skip: 0.8, risk: 0.42, honest: 0.55, base: 0.3 }; // für „mittel“
export function doubtValue(v, T = TUNE) {
  const A = last(v); const P = size(v); const p = lieChance(v);
  const near = Math.min(...v.counts.filter((c, i) => c && i !== v.me), 99);
  // Glauben heißt für den Nächsten: selbst legen, ehrlich oder nicht.
  const mine = v.hand.filter((c) => rankOf(c) === v.rank).length;
  const next = v.turn === v.me;
  const go = !next ? 0 : mine ? T.honest * mine : -T.risk * (P + 1) * 0.6 + T.base;
  const close = v.counts[A.seat] <= 2 || near <= 2 ? 1.4 : 1;
  return p * (P * T.win * close + T.lead) - (1 - p) * (P + T.skip) - go;
}
export function chooseDoubt(v, lvl, rnd) {
  const A = last(v);
  if (!A || !v.can) return false;
  // Glaubt man das, ist die Runde verloren oder entschieden. Zu verlieren gibt es nichts mehr.
  if (v.closing && v.turn === v.me) return lvl !== 'leicht' || rnd.chance(0.75);
  const many = v.n - 1 > 1 && v.cfg.doubt === 'jeder' ? 0.5 : 1; // zu vielt sonst zweifelt immer irgendwer
  if (lvl === 'leicht') return rnd.chance((surelyLie(v) ? 0.5 : 0.18) * many);
  if (surelyLie(v)) return true;
  // Mittel schätzt gröber und ohne Gedächtnis, schwer genau. Etwas Zufall, damit man beide nicht ausrechnen kann.
  if (lvl !== 'schwer') return doubtValue({ ...v, know: {} }, BASE) > (rnd.int(500) - 200) / 100;
  return doubtValue(v) > (rnd.int(100) - 50) / 100;
}

// ---------- Legen ----------
// Karten, die am wenigsten nützen: einzelne zuerst, nie solche des angesagten Werts.
const junk = (v, rnd) => { const g = groups(v.hand); return rnd.shuffle(v.hand.filter((c) => rankOf(c) !== v.rank)).sort((a, b) => g[rankOf(a)].length - g[rankOf(b)].length); };

function lead(v, lvl, rnd) {
  const g = Object.entries(groups(v.hand));
  const send = (rank, cards) => ({ t: 'leg', rank, cards });
  if (g.length === 1) return send(g[0][0], g[0][1]); // damit ist man ehrlich fertig
  if (lvl === 'leicht') { const [r, c] = rnd.pick(g); return send(r, c.slice(0, 1 + rnd.int(c.length))); }
  g.sort((a, b) => a[1].length - b[1].length);
  if (lvl !== 'schwer') {
    const [r, c] = g[rnd.chance(0.6) ? g.length - 1 : rnd.int(g.length)];
    const extra = c.length < 3 && rnd.chance(0.2) ? [rnd.pick(v.hand.filter((x) => rankOf(x) !== r))] : [];
    return send(r, [...c, ...extra]);
  }
  // Schwer: Die größte Gruppe bleibt für den Schluss, wenn nur noch wenig fehlt. Eine Lüge kostet am Anfang fast nichts.
  const [r, c] = g.length <= 2 ? g[0] : g[Math.max(0, g.length - 1 - rnd.int(2))];
  const spare = g[0][0] !== r ? g[0][1] : g[1][1];
  if (c.length < 3 && g.length > 2 && rnd.chance(TUNE.xlead)) return send(r, [...c, spare[0]]);
  return send(r, c);
}

function follow(v, lvl, rnd) {
  const good = v.hand.filter((c) => rankOf(c) === v.rank);
  const bad = junk(v, rnd);
  const send = (cards) => ({ t: 'leg', cards, rank: v.rank });
  if (good.length === v.hand.length) return send(good);
  if (lvl === 'leicht') return send(good.length ? good : bad.slice(0, 1));
  if (lvl !== 'schwer') {
    if (good.length) return send(good.length < 3 && rnd.chance(0.15) ? [...good, bad[0]] : good);
    return send(bad.slice(0, v.hand.length > 2 && rnd.chance(0.22) ? 2 : 1));
  }
  const P = size(v);
  if (!good.length) return send(bad.slice(0, v.hand.length > 3 && P < 4 && rnd.chance(TUNE.xtwo) ? 2 : 1));
  // Kleiner Stapel: ruhig lügen und die ehrlichen Karten für später aufheben. Großer Stapel: ehrlich sein.
  if (P <= 3 && bad.length > 1 && rnd.chance(TUNE.xsave)) return send([bad[0]]);
  if (P <= 6 && good.length < 3 && bad.length && rnd.chance(TUNE.xmore)) return send([...good, bad[0]]);
  return send(good);
}

export function chooseMove(v, lvl, rnd) {
  // Darf jeder zweifeln, hat der Nächste schon in der Wartezeit darüber entschieden (react).
  if (v.closing || (v.pile.length && v.cfg.doubt === 'naechster')) {
    if (chooseDoubt(v, lvl, rnd)) return { t: 'zweifel', no: v.no };
    if (v.closing) return { t: 'glaub' };
  }
  const a = v.pile.length ? follow(v, lvl, rnd) : lead(v, lvl, rnd);
  return { ...a, cards: a.cards.slice(0, 4) };
}
