// Computergegner. Sie sehen nur die Sicht ihres Platzes. Farben zählen in diesem Spiel nicht, gerechnet wird deshalb mit
// Anzahlen je Kartenwert: h[p] = wie viele Karten der Stärke p (0 … 13) jemand hat.
//   leicht  legt oft irgendetwas Erlaubtes, passt manchmal ohne Not
//   mittel  feste Regeln: niedrig herauskommen, passend bedienen, Bomben aufheben
//   schwer  merkt sich alle Karten und spielt den Rest der Runde mit vielen möglichen Verteilungen durch
import { makeDeck } from '../deck.js';
import { makeRng } from '../rng.js';
import { power, beats, topOf, titleOf, POINTS } from './grund.js';

const P = 14;
const count = (cards, two) => { const h = new Int8Array(P); for (const c of cards) h[power(c, two)]++; return h; };

// Alle erlaubten Züge als [Stärke, Anzahl].
export function moves(h, top, equal) {
  const out = [];
  for (let p = 0; p < P; p++) for (let k = 1; k <= h[p]; k++) if (beats(p, k, top, equal)) out.push([p, k]);
  return out;
}

// Feste Regeln (Stufe mittel, auch für alle Plätze beim Durchspielen). near: So viele Karten hat der Gegner, der am
// wenigsten hat. Liefert [Stärke, Anzahl] oder null (passen).
export function byRule(h, top, near, equal) {
  if (!top) {
    let low = -1; let high = -1; let groups = 0; let pair = -1; let bomb = -1;
    for (let p = 0; p < P; p++) {
      if (!h[p]) continue;
      groups++;
      if (h[p] === 4) { if (bomb < 0) bomb = p; continue; }
      if (low < 0) low = p;
      if (pair < 0 && h[p] > 1) pair = p;
      high = p;
    }
    if (low < 0) return [bomb, 4];
    if (groups === 2) { // Danach ist man fertig, wenn der erste Zug den Stich holt.
      if (bomb >= 0) return [bomb, 4];
      if (high >= 11) return [high, h[high]];
    }
    if (near === 1 && h[low] === 1) { const p = pair >= 0 ? pair : high; return [p, h[p]]; }
    return [low, h[low]];
  }
  let own = 0; let split = -1; let bomb = -1;
  for (let p = 0; p < P; p++) {
    own += h[p];
    if (!h[p]) continue;
    if (h[p] === 4 && beats(p, 4, top)) { if (bomb < 0) bomb = p; }
    if (top.k === 4 || h[p] < top.k || !beats(p, top.k, top, equal)) continue;
    if (h[p] === top.k) return [p, top.k];
    if (split < 0 && h[p] < 4 && (p >= 10 || near <= 2)) split = p;
  }
  if (split >= 0) return [split, top.k];
  if (bomb >= 0 && (near <= 3 || own <= 7)) return [bomb, 4];
  return null;
}

// ---------- Durchspielen (nur Anzahlen, dadurch sehr schnell) ----------
// g: { hands, left, passed, out, turn, last, top }
function put(g, m, o) {
  const s = g.turn; const n = g.left.length;
  let skip = false;
  if (m) {
    skip = o.equal && !!g.top && m[1] !== 4 && m[0] === g.top.p;
    g.hands[s][m[0]] -= m[1]; g.left[s] -= m[1];
    g.top = { p: m[0], k: m[1] }; g.last = s;
    if (o.again) g.passed.fill(0);
    if (!g.left[s]) g.out.push(s);
  } else g.passed[s] = 1;
  if (g.out.length >= n - 1) return;
  for (let i = 1; i <= n; i++) {
    const c = (s + i) % n;
    if (c === g.last) break;
    if (!g.left[c] || g.passed[c]) continue;
    if (skip) { skip = false; continue; }
    g.turn = c;
    return;
  }
  // Stich zu Ende: Der Gewinner kommt heraus, ist er fertig, der Nächste nach ihm.
  g.top = null; g.passed.fill(0);
  let c = g.last;
  while (!g.left[c]) c = (c + 1) % n;
  g.turn = c;
}
function placeAfter(g, me, o, rng) {
  const n = g.left.length;
  while (g.left[me] && g.out.length < n - 1) {
    const s = g.turn;
    let near = 99;
    for (let i = 0; i < n; i++) if (i !== s && g.left[i] && g.left[i] < near) near = g.left[i];
    let m = byRule(g.hands[s], g.top, near, o.equal);
    if (m && g.top && m[0] >= 11 && near > 4 && rng() < 0x26000000) m = null; // hohe Karten hält mancher zurück
    put(g, m, o);
  }
  return g.left[me] ? n - 1 : g.out.indexOf(me);
}

// Mögliche Verteilungen der fremden Karten: Alles, was noch nicht offen lag, zufällig auf die anderen verteilt. Was man
// selbst weitergetauscht hat, liegt fest.
function world(v) {
  const { two } = v.cfg;
  const seen = new Set([...(v.seen || v.trick.plays.flatMap((x) => x.cards)), ...v.hand]);
  const fixed = v.counts.map(() => []);
  for (const x of v.swap) {
    if (x.hi === v.me && x.back) fixed[x.lo].push(...x.back.filter((c) => !seen.has(c)));
    if (x.lo === v.me && x.gave) fixed[x.hi].push(...x.gave.filter((c) => !seen.has(c) && !(x.back || []).includes(c)));
  }
  fixed.forEach((l, i) => { l.length = Math.min(l.length, v.counts[i]); l.forEach((c) => seen.add(c)); });
  const pool = makeDeck(v.deck).filter((c) => !seen.has(c)).map((c) => power(c, two));
  const base = fixed.map((l) => count(l, two));
  const need = v.counts.map((c, i) => (i === v.me ? 0 : c - fixed[i].length));
  return (rng) => {
    for (let i = pool.length - 1; i > 0; i--) { const j = rng() % (i + 1); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    let at = 0;
    return base.map((b, i) => { const h = b.slice(); for (let k = 0; k < need[i]; k++) h[pool[at++]]++; return h; });
  };
}

// Bewertet Möglichkeiten durch Ausspielen. start(i, hands) liefert den Stand nach Möglichkeit i.
async function best(v, options, start, rnd, { samples = 260, ms = 260, stop = () => false } = {}) {
  const rng = makeRng(rnd.int(0x7fffffff));
  const sample = world(v);
  const sum = options.map(() => 0);
  const val = v.counts.map((_, p) => POINTS[titleOf(p, v.n)] * 2 - p / v.n);
  let live = options.map((_, i) => i);
  const t0 = performance.now();
  for (let r = 1; r <= samples; r++) {
    const hands = sample(rng);
    for (const i of live) sum[i] += val[placeAfter(start(i, hands), v.me, v.cfg, rng)];
    // Schlechte Möglichkeiten fallen früh weg, die Zeit geht an die guten.
    if (r % 40 === 0 && live.length > 2) { live.sort((a, b) => sum[b] - sum[a]); live = live.slice(0, Math.max(2, Math.ceil(live.length * 0.6))); }
    if (r % 20 === 0) {
      if (performance.now() - t0 > ms) break;
      await new Promise((ok) => { setTimeout(ok, 0); }); // das Handy bleibt bedienbar
      if (stop()) return options[live[0]];
    }
  }
  return options[live.reduce((a, b) => (sum[b] > sum[a] ? b : a))];
}

// ---------- Entscheidungen ----------
const take = (v, p, k) => v.hand.filter((c) => power(c, v.cfg.two) === p).slice(0, k);
const ruined = (h, p) => p + [0, 0, 3, 6, 12][h[p]]; // was es kostet, eine Karte dieser Stärke wegzugeben

function giveByRule(v, k, lvl, rnd) {
  const h = count(v.hand, v.cfg.two);
  const out = [];
  while (out.length < k) {
    let b = -1;
    for (let p = 0; p < P; p++) if (h[p] && (b < 0 || (lvl === 'leicht' ? p + rnd.int(5) < b : ruined(h, p) < ruined(h, b)))) b = p;
    out.push(b); h[b]--;
  }
  return out;
}
const cardsOf = (v, list) => { const left = v.hand.slice(); return list.map((p) => left.splice(left.findIndex((c) => power(c, v.cfg.two) === p), 1)[0]); };

async function giveWell(v, x, rnd, o) {
  const h = count(v.hand, v.cfg.two);
  const have = [...h.keys()].filter((p) => h[p]).sort((a, b) => ruined(h, a) - ruined(h, b)).slice(0, 6);
  const options = x.k === 1 ? have.map((p) => [p]) : have.flatMap((a, i) => have.slice(i).filter((b) => b !== a || h[a] > 1).map((b) => [a, b]));
  const pick = await best(v, options, (i, w) => {
    const hands = w.map((a, j) => (j === v.me ? h.slice() : a.slice()));
    const left = v.counts.slice();
    for (const p of options[i]) { hands[v.me][p]--; hands[x.lo][p]++; left[v.me]--; left[x.lo]++; }
    return { hands, left, passed: new Uint8Array(v.n), out: [], turn: v.turn, last: v.turn, top: null };
  }, rnd, o);
  return cardsOf(v, pick);
}

export async function chooseMove(v, lvl, rnd, o = {}) {
  if (v.phase === 'tausch') {
    const x = v.swap.find((y) => y.hi === v.me && !y.done);
    return { t: 'gib', cards: lvl === 'schwer' ? await giveWell(v, x, rnd, o) : cardsOf(v, giveByRule(v, x.k, lvl, rnd)) };
  }
  const { two, equal } = v.cfg;
  const h = count(v.hand, two); const top = topOf(v.trick, two);
  const all = moves(h, top, equal);
  const send = (m) => (m ? { t: 'leg', cards: take(v, m[0], m[1]) } : { t: 'pass' });
  if (!all.length) return send(null);
  // Mit dem letzten Zug fertig werden ist nie falsch.
  const last = all.find((m) => m[1] === v.hand.length);
  if (last) return send(last);
  const near = Math.min(...v.counts.filter((c, i) => c && i !== v.me));
  if (lvl === 'leicht') {
    if (top && rnd.chance(0.22)) return send(null);
    if (rnd.chance(0.45)) return send(rnd.pick(all));
    return send(byRule(h, top, 99, equal) || (rnd.chance(0.3) ? rnd.pick(all) : null));
  }
  if (lvl !== 'schwer') return send(byRule(h, top, near, equal));
  const options = top ? [...all, null] : all;
  if (options.length === 1) return send(options[0]);
  const out = v.out.slice(); const passed = Uint8Array.from(v.trick.passed, Number);
  const last0 = v.trick.last === null ? v.me : v.trick.last;
  return send(await best(v, options, (i, w) => {
    const g = { hands: w.map((a, j) => (j === v.me ? h.slice() : a.slice())), left: v.counts.slice(), passed: passed.slice(), out: out.slice(), turn: v.me, last: last0, top };
    put(g, options[i], v.cfg);
    return g;
  }, rnd, o));
}
