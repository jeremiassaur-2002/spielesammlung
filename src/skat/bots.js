// Computergegner in drei Stufen. Sie bekommen nur die Sicht ihres Platzes (rules.view) und stellen sich für alles, was
// sie nicht sehen, zufällige Verteilungen vor.
import { DECK, FARBEN } from './spiel.js';
import { GRUND, REIZ, nullWert } from './wertung.js';
import { CLS, GRAND, KM, NULL, PTS, STR, dran, faustregel, id, kopie, lege, legal, maske, probe, punkte, spielstand, tafel, verteile, zahl } from './denk.js';

const ALLE = -1; const ARTEN = [...FARBEN, 'grand', 'null'];
const BUBEN = maske(['kB', 'pB', 'hB', 'rB']); const ASSE = maske(['kA', 'pA', 'hA', 'rA']); const ZEHNEN = maske(['k10', 'p10', 'h10', 'r10']);
const bits = (m) => { const out = []; for (let x = m; x;) { const c = 31 - Math.clz32(x); x ^= 1 << c; out.push(c); } return out; };

// Trümpfe von oben, für die Spitzen.
const FOLGE = [0, 1, 2, 3, 4].map((a) => bits(KM[a][4]).sort((x, y) => STR[a][y] - STR[a][x]));
export const faktor = (m12, a, hand = false) => { const mit = !!(m12 & (1 << FOLGE[a][0])); let n = 0; while (n < FOLGE[a].length && !!(m12 & (1 << FOLGE[a][n])) === mit) n++; return n + 1 + (hand ? 1 : 0); };
const grund = (a) => GRUND[ARTEN[a]];

// ---------- Drücken ----------
// Wie gefährlich eine Hand bei Null ist: Zu jeder Karte sollte es genug kleinere geben.
export function gefahr(m) { let s = 0; for (let f = 0; f < 4; f++) { let i = 0; for (let r = 0; r < 8; r++) if (m & (1 << (f * 8 + r))) { s += Math.max(0, r - 2 * i); i++; } } return s; }
// Paare zum Drücken, das beste nach Faustregel zuerst.
export function paare(m12, a, wie = 1) {
  const all = bits(m12); let use = all;
  if (a !== NULL) { const frei = bits(m12 & ~KM[a][4]); if (frei.length >= 2) use = frei; else use = all.filter((c) => !(BUBEN & (1 << c))).length >= 2 ? all.filter((c) => !(BUBEN & (1 << c))) : all; }
  const out = [];
  for (let i = 0; i < use.length; i++) for (let j = i + 1; j < use.length; j++) {
    const p = (1 << use[i]) | (1 << use[j]); const rest = m12 & ~p; let v;
    if (a === NULL) v = -gefahr(rest) - 0.01 * zahl(rest & ASSE);
    else {
      v = (PTS[use[i]] + PTS[use[j]]) * 0.32;
      for (let f = 0; f < 4; f++) {
        if (f === a) continue;
        const F = KM[a][f]; const v0 = m12 & F; const n = rest & F; const cut = p & F;
        if (v0 && !n) v += 4.5;
        const A = 1 << (f * 8 + 7); const Z = 1 << (f * 8 + 3);
        if (cut & A) v -= 9;
        if (n & Z && !(n & A) && zahl(n) < 3) v -= 3;
        if (cut & Z && n & A) v -= 3.5;
        if (n && !(n & A)) v -= 0.8 * Math.min(2, zahl(n));
      }
      v -= zahl(p & KM[a][4]) * 6;
    }
    out.push([v, p]);
  }
  if (wie === 1) { let b = out[0]; for (const x of out) if (x[0] > b[0]) b = x; return [b[1]]; }
  return out.sort((x, y) => y[0] - x[0]).slice(0, wie).map((x) => x[1]);
}

// ---------- Blatt einschätzen ----------
// Punkte, die ein Spiel im Schnitt bringt. list: [Augen, Faktor] je Probe, w: Gebot.
function ertrag(list, a, w, { hand = false, turnier = false, ouvert = false } = {}) {
  let s = 0; let won = 0;
  for (const [x, f] of list) {
    let win; let v;
    if (a === NULL) { win = x > 0; v = nullWert(hand, ouvert); if (v < w) return { ev: -1e3, p: 0 }; } else {
      const g = grund(a); v = (f + (x >= 90 || x <= 30 ? 1 : 0)) * g; win = x >= 61 && v >= w;
      if (v < w) v = Math.ceil(w / g) * g;
    }
    s += win ? v + (turnier ? 50 : 0) : -2 * v - (turnier ? 90 : 0); if (win) won++;
  }
  return { ev: s / list.length, p: won / list.length };
}
// Probiert alle sechs Spiele auf n erfundenen Verteilungen durch. hand: Skat bleibt liegen.
export function proben(m10, pos, n, rnd, { hand = false, arten = [0, 1, 2, 3, 4, 5] } = {}) {
  const out = arten.map(() => []); const need = [10, 10, 10, 2]; need[pos] = 0;
  for (let i = 0; i < n; i++) {
    const w = verteile(ALLE & ~m10, need, [0, 0, 0], GRAND, rnd); const m12 = m10 | w[3];
    arten.forEach((a, k) => {
      const weg = hand ? w[3] : paare(m12, a)[0]; const h = w.slice(0, 3); h[pos] = m12 & ~weg;
      out[k].push([probe(spielstand({ a, solo: pos, h, skat: weg })), a === NULL ? 0 : faktor(m12, a, hand)]);
    });
  }
  return out;
}
// Immer dieselbe Zufallsfolge für dieselbe Hand: Der Computer schwankt beim Reizen nicht.
export function fest(seed) {
  let x = (seed ^ 0x9e3779b9) | 0 || 1;
  const next = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x >>> 0; };
  const int = (n) => next() % n;
  return { int, chance: (p) => next() / 4294967296 < p, shuffle: (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = int(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; } };
}
const STUFE = {
  leicht: { n: 14, tief: 0, mut: 4 }, mittel: { n: 60, tief: 0, mut: 2 }, schwer: { n: 160, tief: 0, mut: 0 },
};
let zuletzt = null;
// Höchstes Gebot, das sich für diese Hand lohnt (0: passen), und das Spiel dazu.
export function grenze(mine, pos, lvl, turnier) {
  const m = maske(mine); const key = [m, pos, lvl, turnier].join();
  if (zuletzt && zuletzt.key === key) return zuletzt.x;
  const o = STUFE[lvl]; const P = proben(m, pos, o.n, fest(m + pos)); let x = { w: 0, a: null, ev: 0, p: 0 };
  P.forEach((list, a) => {
    for (const w of REIZ) {
      const e = ertrag(list, a, w, { turnier });
      if (e.ev < o.mut) break;
      if (w > x.w || (w === x.w && e.ev > x.ev)) x = { w, a, ...e };
    }
  });
  zuletzt = { key, x };
  return x;
}
// Für die Reizhilfe: das lohnendste Spiel für 18 oder null, wenn man lieber passt.
export function rat(mine, pos) {
  const g = grenze(mine, pos, 'mittel', false);
  return g.w ? { art: ARTEN[g.a], p: g.p } : null;
}

// ---------- Ansagen ----------
async function ansagen(v, lvl, pause) {
  const pos = v.act.indexOf(v.me); const m = maske(v.mine); const w = v.reiz.w; const turnier = v.cfg.zaehl === 'turnier'; const rnd = fest(m + 7); const o = STUFE[lvl];
  if (v.phase === 'skat') {
    // Nur mit einem sehr sicheren Blatt aus der Hand spielen.
    const auf = Math.max(...proben(m, pos, o.n, rnd).map((l, a) => ertrag(l, a, w, { turnier }).ev)); await pause();
    let best = null;
    proben(m, pos, o.n, rnd, { hand: true }).forEach((l, a) => {
      const e = ertrag(l, a, w, { turnier, hand: true });
      if (e.p >= (lvl === 'leicht' ? 0.97 : 0.86) && e.ev > auf * 1.1 + 3 && (!best || e.ev > best.ev)) best = { ...e, a, l };
    });
    if (!best) return { t: 'nimm' };
    const hoch = best.a !== NULL && best.l.filter((x) => x[0] >= 90).length / best.l.length > 0.95;
    return { t: 'spiel', art: ARTEN[best.a], ...(hoch ? { schneider: true } : {}) };
  }
  const need = [10, 10, 10, 0]; need[pos] = 0; const cand = [];
  for (let a = 0; a < 6; a++) {
    if (a === NULL ? nullWert(false, false) < w && nullWert(false, true) < w : false) continue;
    for (const p of paare(m, a, lvl === 'schwer' ? 7 : lvl === 'mittel' ? 3 : 1)) cand.push({ a, p, l: [], f: a === NULL ? 0 : faktor(m, a) });
  }
  // Erst grob, dann die besten genauer.
  let use = cand; let e = [];
  for (const [n, keep] of lvl === 'schwer' ? [[24, 14], [80, 5], [200, 1]] : [[o.n, 1]]) {
    for (let i = 0; i < n; i++) {
      const x = verteile(ALLE & ~m, need, [0, 0, 0], GRAND, rnd);
      for (const c of use) { const h = x.slice(0, 3); h[pos] = m & ~c.p; c.l.push([probe(spielstand({ a: c.a, solo: pos, h, skat: c.p })), c.f]); }
      if (i % 8 === 7) await pause();
    }
    e = use.map((c) => ({ c, ...ertrag(c.l, c.a, c.a === NULL && w > 23 ? 0 : w, { turnier, ouvert: c.a === NULL && w > 23 }) })).sort((x, y) => y.ev - x.ev);
    use = e.slice(0, keep).map((x) => x.c);
  }
  const { a, p } = use[0]; const sicher = a === NULL && (w > 23 || (gefahr(m & ~p) === 0 && e[0].p > 0.97 && lvl !== 'leicht'));
  return { t: 'spiel', art: ARTEN[a], weg: bits(p).map((c) => DECK[c]), ...(sicher ? { ouvert: true } : {}) };
}

// ---------- Karten spielen ----------
// Baut aus der Sicht den Stand nach. Ohne Verlauf (Vertretung für Menschen) zählt nur, was gerade zu sehen ist.
export function lesen(v, merken = true) {
  const pos = (i) => v.act.indexOf(i); const me = pos(v.me); const a = tafel(v.sp.art); const mine = maske(v.mine);
  const g = spielstand({ a, solo: v.solo === null ? -1 : pos(v.solo), ramsch: v.sp.art === 'ramsch', skat: v.skat ? maske(v.skat) : 0 });
  const alt = merken && v.hist ? v.hist : [...(v.trick.length && v.last ? v.last.cards : v.trick.length ? [] : v.last ? v.last.cards : []), ...v.trick];
  for (let i = 0; i < alt.length; i += 3) { const st = alt.slice(i, i + 3); g.lead = pos(st[0][0]); g.t = []; for (const [s, c] of st) lege(g, pos(s), id(c)); }
  if (!v.trick.length) { if (v.last && v.last.w !== undefined && alt.length) g.lead = pos(v.last.w); else if (!alt.length) g.lead = 0; }
  g.h = [0, 0, 0]; g.h[me] = mine;
  if (v.offen) g.h[g.solo] = maske(v.offen);
  g.won = v.act.map((i) => v.won[i]);
  if (!(merken && v.hist)) g.pts = [0, 0, 0];
  return { g, me };
}
// Wie gut eine Hand zu dem passt, der dieses Spiel angesagt hat.
function passt(m, a) {
  if (a === NULL) return -gefahr(m) * 0.5;
  return zahl(m & KM[a][4]) + zahl(m & BUBEN) * 0.8 + zahl(m & ASSE & ~KM[a][4]) * 0.9 + zahl(m & ZEHNEN & ~KM[a][4]) * 0.2;
}
// Eine mögliche Verteilung der fremden Karten.
function welt(g, me, cnt, rnd) {
  const need = [...cnt, 0]; let frei = ALLE & ~g.gone & ~g.h[me]; need[me] = 0;
  if (me === g.solo && g.skat) frei &= ~g.skat;
  const offen = me !== g.solo && g.solo >= 0 && g.h[g.solo];
  if (offen) { frei &= ~g.h[g.solo]; need[g.solo] = 0; }
  need[3] = zahl(frei) - need[0] - need[1] - need[2];
  const eins = () => { const w = verteile(frei, need, g.leer, g.a, rnd); w[me] = g.h[me]; if (offen) w[g.solo] = g.h[g.solo]; return w; };
  if (g.solo < 0 || me === g.solo || offen) return eins();
  let b = eins(); let s = passt(b[g.solo], g.a);
  for (let i = 0; i < 2; i++) { const w = eins(); const x = passt(w[g.solo], g.a); if (x > s) { b = w; s = x; } }
  return b;
}
// Nutzen für den Alleinspieler: erst gewinnen, dann Schneider, dann Augen.
const nutzen = (x, a, sp, w, f) => {
  if (a === NULL) return x;
  const g = grund(a); const over = (f + (x >= 90 ? 1 : 0)) * g < w;
  const ziel = sp.schwarz ? 120 : sp.schneider ? 90 : over && x < 90 && (f + 1) * g >= w ? 90 : 61;
  return (x >= ziel ? 1 : 0) + (x >= 90 ? 0.12 : x <= 30 ? -0.12 : 0) + x * 0.0012;
};
function ramschEnde(g, me) {
  while (g.t.length || g.h[g.lead]) { const p = dran(g); lege(g, p, faustregel(g, p)); }
  g.pts[g.lead] += punkte(g.skat); const x = g.pts[me]; const max = Math.max(...g.pts);
  return g.won[me] === 10 ? 1.5 : x === max ? -1 - x / 120 : (max - x) / 400;
}
async function rechnen(v, pause, rnd, ms) {
  const { g, me } = lesen(v); const L = legal(g.a, g.h[me], g.t.length ? g.t[0] : -1); const zuege = bits(L);
  if (zuege.length === 1) return { c: zuege[0], p: null };
  // Gleichwertige Karten zusammenfassen: 7, 8 und 9 derselben Farbe sind selten verschieden.
  const regel = faustregel(g, me); const cnt = v.act.map((i) => v.cnt[i]); const left = cnt[me];
  const n = left > 8 ? 26 : left > 6 ? 30 : left > 4 ? 40 : 60; const tief = left > 8 ? 5 : 6;
  const f = v.solo !== null && g.a !== NULL ? (me === g.solo ? faktor(maske(v.mine) | maske((v.hist || []).filter((t) => t[0] === v.me).map((t) => t[1])) | g.skat, g.a, v.sp.hand) : 2) : 1;
  const sum = zuege.map((c) => (c === regel ? 0.012 * n : 0)); const t0 = Date.now(); let k = 0;
  for (; k < n; k++) {
    const h = welt(g, me, cnt, rnd);
    for (const [i, c] of zuege.entries()) {
      const x = kopie(g); x.h = h.slice(0, 3); if (g.solo !== me) x.skat = h[3] || g.skat; else if (!g.skat) x.skat = h[3];
      lege(x, me, c);
      sum[i] += g.ramsch ? ramschEnde(x, me) : (me === g.solo ? 1 : -1) * nutzen(probe(x, tief), g.a, v.sp, v.reiz.w, f);
      await pause(); // das Bild soll nicht stocken
    }
    // Langsame Handys: nach einer guten halben Sekunde reicht es.
    if (Date.now() - t0 > ms && k > 7) { k++; break; }
  }
  let b = 0; sum.forEach((x, i) => { if (x > sum[b]) b = i; });
  return { c: zuege[b], p: sum[b] / k };
}

// Kontra nur mit einem sehr guten Blatt.
function kontra(v) {
  const { g, me } = lesen(v); const rnd = fest(g.h[me]); const cnt = v.act.map((i) => v.cnt[i]); let won = 0; const n = 60;
  for (let i = 0; i < n; i++) { const h = welt(g, me, cnt, rnd); const x = kopie(g); x.h = h.slice(0, 3); if (!x.skat) x.skat = h[3]; const p = probe(x); if (g.a === NULL ? p : p >= 61) won++; }
  return won / n;
}

const ruhe = (o) => { let t = Date.now(); return async () => { if (Date.now() - t < 14) return; await new Promise((r) => setTimeout(r, 0)); t = Date.now(); if (o && o.stop && o.stop()) throw new Stopp(); }; };
class Stopp extends Error {}

export async function decide(v, lvl, rnd, o) {
  const stufe = STUFE[lvl] ? lvl : 'mittel'; const pause = ruhe(o);
  try {
    if (v.phase === 'reizen') {
      const r = v.reiz; const g = grenze(v.mine, v.act.indexOf(v.me), stufe, v.cfg.zaehl === 'turnier');
      if (r.am === 'hear') return { t: r.w <= g.w ? 'ja' : 'passe' };
      const w = REIZ.find((x) => x > r.w);
      return w && w <= g.w ? { t: 'sag', w } : { t: 'passe' };
    }
    if (v.phase === 'skat' || v.phase === 'druecken') return await ansagen(v, stufe, pause);
    if (v.kann && stufe !== 'leicht') { const p = kontra(v); if (v.kann === 'kontra' ? p < 0.2 : p > 0.9) return { t: v.kann, g: v.game }; }
    if (stufe === 'schwer') return { t: 'karte', c: DECK[(await rechnen(v, pause, rnd, (o && o.ms) || 650)).c] };
    const { g, me } = lesen(v, stufe === 'mittel');
    if (stufe === 'leicht' && rnd.chance(0.25)) return { t: 'karte', c: rnd.pick(v.legal) };
    return { t: 'karte', c: DECK[faustregel(g, me)] };
  } catch (e) { if (e instanceof Stopp) return null; throw e; }
}
