// Rechenkern der Computergegner. Karten sind hier Zahlen (Stelle in DECK: Farbe × 8 + Wert), Hände Bitmasken, Plätze
// 0 Vorhand, 1 Mittelhand, 2 Hinterhand. Alles rechnet nur mit dem, was der Computer selbst weiß; fremde Karten werden
// zufällig verteilt.
import { DECK, FARBEN, isFarbe } from './spiel.js';

const ID = new Map(DECK.map((c, i) => [c, i]));
export const id = (c) => ID.get(c);
export const maske = (cards) => cards.reduce((m, c) => m | (1 << ID.get(c)), 0);
export const liste = (m) => { const out = []; for (let x = m; x;) { const c = 31 - Math.clz32(x); x ^= 1 << c; out.push(DECK[c]); } return out; };
export const zahl = (m) => { m -= (m >>> 1) & 0x55555555; m = (m & 0x33333333) + ((m >>> 2) & 0x33333333); return (((m + (m >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

// Werte 7 8 9 10 B D K A
const P8 = [0, 0, 0, 10, 2, 3, 4, 11];
export const PTS = Int8Array.from({ length: 32 }, (_, c) => P8[c & 7]);
const S8 = [0, 1, 2, 5, 0, 3, 4, 6]; // Rang in der Farbe, ohne Bube
export const punkte = (m) => { let s = 0; for (let x = m; x;) { const c = 31 - Math.clz32(x); x ^= 1 << c; s += PTS[c]; } return s; };

// Tafeln je Spiel: 0–3 Farbe, 4 Grand und Ramsch, 5 Null. CLS 4 ist Trumpf.
export const NULL = 5; export const GRAND = 4;
const CLS = []; const STR = []; const KM = []; // Klasse, Stärke, Karten je Klasse
for (let a = 0; a < 6; a++) {
  CLS.push(Int8Array.from({ length: 32 }, (_, c) => (a !== NULL && ((c & 7) === 4 || c >> 3 === a) ? 4 : c >> 3)));
  STR.push(Int8Array.from({ length: 32 }, (_, c) => (a === NULL ? c & 7 : (c & 7) === 4 ? 10 - (c >> 3) : S8[c & 7])));
  KM.push([0, 1, 2, 3, 4].map((k) => { let m = 0; for (let c = 0; c < 32; c++) if (CLS[a][c] === k) m |= 1 << c; return m; }));
}
export const tafel = (art) => (isFarbe(art) ? FARBEN.indexOf(art) : art === 'null' ? NULL : GRAND);
const beats = (a, x, y) => (CLS[a][x] === CLS[a][y] ? STR[a][x] > STR[a][y] : CLS[a][x] === 4);
const higher = []; // höhere Karten derselben Klasse
for (let a = 0; a < 6; a++) higher.push(Int32Array.from({ length: 32 }, (_, c) => { let m = 0; for (let d = 0; d < 32; d++) if (CLS[a][d] === CLS[a][c] && STR[a][d] > STR[a][c]) m |= 1 << d; return m; }));
const legal = (a, hand, led) => (led < 0 ? hand : (hand & KM[a][CLS[a][led]]) || hand);

// ---------- Stand für Probepartien ----------
// h: Hände, t: gelegte Karten, lead: wer herauskam, gone: offen gespielte Karten, skat: gedrückte Karten des
// Alleinspielers (nur er kennt sie), leer: je Platz Klassen, die er sicher nicht mehr hat.
export const spielstand = (o) => ({ a: 0, solo: 0, h: [0, 0, 0], t: [], lead: 0, pts: [0, 0, 0], won: [0, 0, 0], gone: 0, skat: 0, leer: [0, 0, 0], ramsch: false, ...o });
export const kopie = (g) => ({ a: g.a, solo: g.solo, h: g.h.slice(), t: g.t.slice(), lead: g.lead, pts: g.pts.slice(), won: g.won.slice(), gone: g.gone, skat: g.skat, leer: g.leer.slice(), ramsch: g.ramsch });
export function lege(g, p, c) {
  if (g.t.length && CLS[g.a][c] !== CLS[g.a][g.t[0]]) g.leer[p] |= 1 << CLS[g.a][g.t[0]];
  g.h[p] &= ~(1 << c); g.gone |= 1 << c; g.t.push(c);
  if (g.t.length < 3) return;
  let w = 0; for (let i = 1; i < 3; i++) if (beats(g.a, g.t[i], g.t[w])) w = i;
  const s = (g.lead + w) % 3;
  g.pts[s] += PTS[g.t[0]] + PTS[g.t[1]] + PTS[g.t[2]]; g.won[s]++; g.lead = s; g.t = [];
}
export const dran = (g) => (g.lead + g.t.length) % 3;
const over = (g) => (!g.t.length && !g.h[g.lead]) || (g.a === NULL && g.won[g.solo] > 0);

// ---------- Faustregeln: ein ordentlicher Zug ohne Rechnen ----------
// Sucht in m die Karte mit dem höchsten f(c).
function best(m, f) { let b = -1; let v = -1e9; for (let x = m; x;) { const c = 31 - Math.clz32(x); x ^= 1 << c; const y = f(c); if (y > v) { v = y; b = c; } } return b; }
const VOID = [1, 0.62, 0.38, 0.22, 0.13, 0.07, 0.04, 0.02, 0.01]; // Chance, dass jemand eine Farbe nicht hat, von der so viele fehlen

export function faustregel(g, p) {
  const { a } = g; const led = g.t.length ? g.t[0] : -1; const L = legal(a, g.h[p], led);
  if (!(L & (L - 1))) return 31 - Math.clz32(L);
  if (a === NULL) return nullZug(g, p, L, led);
  if (g.ramsch) return ramschZug(g, p, L, led);
  const fremd = ~(g.gone | g.h[p] | (p === g.solo ? g.skat : 0)); // könnte noch jemand anders haben
  const oben = (c) => !(higher[a][c] & fremd);
  const T = KM[a][4];
  if (led < 0) return p === g.solo ? ausspielSolo(g, p, L, fremd, oben, T) : ausspielGegner(g, p, L, fremd, oben, T);
  let w = 0; for (let i = 1; i < g.t.length; i++) if (beats(a, g.t[i], g.t[w])) w = i;
  const wc = g.t[w]; const ws = (g.lead + w) % 3; const last = g.t.length === 2;
  let tp = 0; for (const c of g.t) tp += PTS[c];
  let W = 0; for (let x = L; x;) { const c = 31 - Math.clz32(x); x ^= 1 << c; if (beats(a, c, wc)) W |= 1 << c; }
  const follows = CLS[a][31 - Math.clz32(L)] === CLS[a][led] && (L & KM[a][CLS[a][led]]) === L;
  const laenge = (c) => zahl(g.h[p] & KM[a][CLS[a][c]]);
  // Abwerfen: wenig Augen, keinen Trumpf, lieber kurze Farben leeren.
  const weg = (c) => -PTS[c] * 1.5 - (CLS[a][c] === 4 ? 9 + STR[a][c] * 0.2 : 0) - (oben(c) && !follows ? 3 : 0) - laenge(c) * 0.4 - STR[a][c] * 0.05;
  const nimm = (c) => PTS[c] - (CLS[a][c] === 4 ? STR[a][c] * 0.6 : 0) - ((c & 7) === 4 ? 2 : 0);
  if (p === g.solo) {
    if (last) {
      if (!W) return best(L, weg);
      if (!follows && tp < 5 && best(L & ~T, (c) => -PTS[c]) >= 0 && tp + PTS[best(L & ~T, (c) => -PTS[c])] < 4 && zahl(g.h[p] & T) < zahl(fremd & T) + 1) return best(L & ~T, weg);
      return best(W, nimm);
    }
    if (follows) {
      const sure = best(W, (c) => (oben(c) ? 10 + (CLS[a][c] === 4 ? -PTS[c] : PTS[c]) : -1e8));
      if (sure >= 0 && oben(sure) && (CLS[a][sure] !== 4 || tp >= 2 || fremd & T)) return sure;
      const quiet = L & ~W; if (W && CLS[a][led] === 4 && tp >= 10) return best(W, (c) => STR[a][c] - PTS[c] * 0.4);
      return best(quiet || L, weg);
    }
    if (W && (tp >= 10 || (tp >= 3 && zahl(g.h[p] & T) > 3))) return best(W, (c) => -PTS[c] * 0.8 + (oben(c) ? 2 : 0) - STR[a][c] * 0.15);
    return best(L, weg);
  }
  const partner = 3 - p - g.solo; const soloDone = g.lead !== (p + 1) % 3 && dranNach(g, g.solo);
  const gib = (c) => PTS[c] - (CLS[a][c] === 4 ? 5 + STR[a][c] * 0.3 : 0) - (oben(c) && !follows && PTS[c] === 11 ? 3 : 0); // schmieren
  if (last) {
    if (ws === partner) return best(L, gib);
    return W ? best(W, nimm) : best(L, weg);
  }
  if (soloDone) { // Partner kommt noch
    const sure = W ? best(W, (c) => (oben(c) ? 5 : 0) + PTS[c] * (oben(c) ? 0.5 : -0.6) - STR[a][c] * 0.1 - ((c & 7) === 4 && tp < 8 ? 3 : 0)) : -1;
    // Kommt der Alleinspieler mit einem kleinen Trumpf heraus, sticht der Partner oft: Augen hineinlegen.
    if (CLS[a][led] === 4 && !oben(led) && !(sure >= 0 && oben(sure)) && g.t.length === 1) return best(L, (c) => ((c & 7) === 4 ? -5 : PTS[c] - (oben(c) && CLS[a][c] !== 4 ? 3 : 0)));
    if (sure >= 0 && (oben(sure) || tp >= 3 || !PTS[sure])) return sure;
    return best(L, weg);
  }
  // Alleinspieler kommt noch, Partner hat ausgespielt
  const k = CLS[a][wc]; const leer = g.leer[g.solo] & (1 << k) ? 1 : VOID[Math.min(8, zahl(fremd & KM[a][k]))];
  const hoch = !(higher[a][wc] & fremd & ~L);
  if (k !== 4 && !W && hoch && leer < 0.5) return best(L, gib);
  if (W) {
    const sure = best(W, (c) => (oben(c) ? 8 : 0) - PTS[c] * 0.3 - (CLS[a][c] === 4 ? STR[a][c] * 0.3 : 0));
    if (oben(sure) && (CLS[a][sure] === 4 ? tp >= 4 : leer < 0.65) && !(hoch && ws === partner && k !== 4)) return sure;
  }
  return best(L, weg);
}
// Hat Platz q in diesem Stich schon gelegt?
const dranNach = (g, q) => (q - g.lead + 3) % 3 < g.t.length;

function ausspielSolo(g, p, L, fremd, oben, T) {
  const { a } = g; const mine = L & T; const their = fremd & T; const no = (1 << 4);
  const both = [0, 1, 2].every((i) => i === p || g.leer[i] & no);
  const n = zahl(mine); const m = zahl(their);
  if (mine && their && !both && (a === GRAND ? n >= 2 || (n && oben(best(mine, (c) => STR[a][c])) && m < 2) : n >= 3 || n * 2 >= m)) {
    const top = best(mine, (c) => STR[a][c]);
    if (oben(top)) return best(mine, (c) => (oben(c) ? 10 - PTS[c] * 0.2 - STR[a][c] * 0.01 : -10));
    return best(mine, (c) => -PTS[c] - STR[a][c] * 0.3);
  }
  const plain = L & ~T; const theirs = both ? 0 : their;
  if (!plain) return best(mine, (c) => (oben(c) ? 5 + PTS[c] : -PTS[c]));
  return best(L, (c) => {
    const k = CLS[a][c]; const out = zahl(fremd & KM[a][k]); const len = zahl(L & KM[a][k]);
    if (k === 4) return their && !both ? -6 - PTS[c] : -2 + len * 0.1;
    if (oben(c)) return 8 + PTS[c] * 0.3 + len * 0.6 - (theirs ? VOID[Math.min(8, out)] * 14 : 0) + (out ? 0 : theirs ? 0 : 1);
    return -PTS[c] * 1.4 + len * 0.7 - STR[a][c] * 0.1 + (a === GRAND && len > 2 ? 2 : 0);
  });
}
function ausspielGegner(g, p, L, fremd, oben, T) {
  const { a, solo } = g; const mitte = (p + 1) % 3 === solo; const partner = 3 - p - solo;
  return best(L, (c) => {
    const k = CLS[a][c]; const out = zahl(fremd & KM[a][k]); const len = zahl(L & KM[a][k]); const v = g.leer[solo] & (1 << k) ? 1 : VOID[Math.min(8, out)];
    if (k === 4) return (a === GRAND ? -8 : -5) - PTS[c] * 0.6 + (oben(c) ? 1 : 0) + (g.leer[partner] & (1 << k) ? -4 : 0);
    if (oben(c)) return 3 + (PTS[c] + 4) * (1 - v) - PTS[c] * v * 1.2 + (len < 4 ? 1 : 0);
    let s = -PTS[c] * 0.9 - STR[a][c] * 0.05 + (mitte ? len * 0.5 : -len * 0.4);
    if (g.leer[partner] & (1 << k) && !(g.leer[partner] & 16)) s += 5 + PTS[c] * 0.6; // Partner kann stechen
    if (v === 1) s += mitte ? 1 : -1;
    return s;
  });
}
// Null: Der Alleinspieler bleibt unten, die Gegner versuchen, ihm einen Stich zu lassen.
function nullZug(g, p, L, led) {
  const h = g.h[p]; const fremd = ~(g.gone | h | (p === g.solo ? g.skat : 0));
  const len = (c) => zahl(h & KM[5][c >> 3]); const low = (c) => zahl(fremd & KM[5][c >> 3] & ((1 << c) - 1));
  if (p === g.solo) {
    if (led < 0) return best(L, (c) => -low(c) * 3 + zahl(fremd & higher[5][c]) * 0.3 + len(c) * 0.1);
    if (c8(L, led)) { let w = led; for (const c of g.t) if (beats(5, c, w)) w = c; const u = L & ((1 << w) - 1); return u ? best(u, (c) => c) : best(L, (c) => (g.t.length === 2 ? c : -c)); }
    return best(L, (c) => low(c) * 2 + (c & 7) - len(c) * 0.8);
  }
  const { solo } = g; const v = (c) => !!(g.leer[solo] & (1 << (c >> 3)));
  if (led < 0) return best(L, (c) => (v(c) ? -20 : 0) - (c & 7) - len(c) * 0.3);
  const i = (solo - g.lead + 3) % 3;
  if (!c8(L, led)) return best(L, (c) => (v(c) ? -4 : 0) + (c & 7) - len(c) * 0.7);
  if (i < g.t.length) { let w = g.t[0]; for (const c of g.t) if (beats(5, c, w)) w = c; if (w === g.t[i]) { const u = L & ((1 << w) - 1); return best(u || L, (c) => c); } return best(L, (c) => c); }
  return best(L, (c) => -c);
}
const c8 = (L, led) => !!(L & KM[5][led >> 3]);
function ramschZug(g, p, L, led) {
  const a = GRAND; const h = g.h[p]; const fremd = ~(g.gone | h); const len = (c) => zahl(h & KM[a][CLS[a][c]]);
  if (led < 0) return best(L, (c) => -PTS[c] * 0.6 - STR[a][c] * 0.5 + zahl(higher[a][c] & fremd) * 0.8 - (CLS[a][c] === 4 ? 2 : 0));
  if (CLS[a][31 - Math.clz32(L)] !== CLS[a][led]) return best(L, (c) => PTS[c] + (CLS[a][c] === 4 ? 4 : 0) + STR[a][c] * 0.3 - len(c) * 0.4);
  let w = led; for (const c of g.t) if (beats(a, c, w)) w = c;
  const u = best(L, (c) => (beats(a, c, w) ? -100 - (g.t.length === 2 ? -PTS[c] * 0.3 - STR[a][c] : PTS[c] + STR[a][c]) : PTS[c] + STR[a][c]));
  return u;
}

// ---------- Genaue Lösung am Ende ----------
// Alle Karten offen: wie viele Augen macht der Alleinspieler noch, wenn alle bestmöglich spielen? Bei Null: 1, wenn er
// ohne Stich bleibt.
const tt = new Map();
export function loese(g) {
  tt.clear();
  const { a, solo } = g; const h = g.h.slice(); const isNull = a === NULL;
  const rec = (lead, t0, t1, n, alpha, beta) => {
    if (n === 0) {
      if (!h[lead]) return isNull ? 1 : 0;
      const key = ((h[0] | h[1] | h[2]) >>> 0) * 4 + lead; const e = tt.get(key);
      if (e) { if (e[0] >= beta) return e[0]; if (e[1] <= alpha) return e[1]; if (e[0] === e[1]) return e[0]; }
      const v = step(lead, t0, t1, n, alpha, beta);
      const lo = v > alpha ? v : e ? e[0] : -1; const hi = v < beta ? v : e ? e[1] : 999;
      tt.set(key, [lo, hi]);
      return v;
    }
    return step(lead, t0, t1, n, alpha, beta);
  };
  const step = (lead, t0, t1, n, alpha, beta) => {
    const p = (lead + n) % 3; const max = p === solo; let L = legal(a, h[p], n ? t0 : -1); let v = max ? -1 : 999;
    const rest = h[0] | h[1] | h[2];
    const w = n === 2 ? (beats(a, t1, t0) ? t1 : t0) : t0;
    while (L) {
      const c = pick(a, L, n, w, max, n === 2 ? (w === t0 ? lead : (lead + 1) % 3) === solo : lead === solo); L &= ~(1 << c);
      // Gleichwertige Karten (keine fremde dazwischen, gleiche Augen) nur einmal versuchen.
      for (let x = L; x;) { const d = 31 - Math.clz32(x); x ^= 1 << d; if (PTS[d] === PTS[c] && CLS[a][d] === CLS[a][c] && !((higher[a][c] ^ higher[a][d]) & rest & ~h[p])) { if (!beside(a, c, d, t0, t1, n)) L &= ~(1 << d); } }
      h[p] ^= 1 << c; let r;
      if (n < 2) r = rec(lead, n ? t0 : c, n ? c : -1, n + 1, alpha, beta);
      else {
        const x = beats(a, c, w) ? 2 : w === t0 ? 0 : 1; const s = (lead + x) % 3;
        if (isNull) r = s === solo ? 0 : rec(s, -1, -1, 0, alpha, beta);
        else { const q = s === solo ? PTS[t0] + PTS[t1] + PTS[c] : 0; r = q + rec(s, -1, -1, 0, alpha - q, beta - q); }
      }
      h[p] ^= 1 << c;
      if (max) { if (r > v) v = r; if (v > alpha) alpha = v; } else { if (r < v) v = r; if (v < beta) beta = v; }
      if (alpha >= beta) break;
    }
    return v;
  };
  return rec(g.lead, g.t.length ? g.t[0] : -1, g.t.length > 1 ? g.t[1] : -1, g.t.length, -1, 999);
}
// Liegt eine Karte des Stichs zwischen c und d?
const beside = (a, c, d, t0, t1, n) => { const m = higher[a][c] ^ higher[a][d]; return (n > 0 && !!(m & (1 << t0))) || (n > 1 && !!(m & (1 << t1))); };
// Zugreihenfolge: vielversprechende zuerst.
function pick(a, L, n, w, max, soloWins) {
  if (!(L & (L - 1))) return 31 - Math.clz32(L);
  if (a === NULL) return best(L, (c) => (n && CLS[a][c] !== CLS[a][w] ? c & 7 : max ? (n && c < w ? c & 7 : -(c & 7)) : -(c & 7)));
  if (!n) return best(L, (c) => STR[a][c] + (CLS[a][c] === 4 ? 1 : 0));
  return best(L, (c) => (beats(a, c, w) ? 20 + (n === 2 ? PTS[c] : STR[a][c]) - (CLS[a][c] === 4 ? 4 : 0) : (max === soloWins ? PTS[c] : -PTS[c])));
}

// Spielt bis zum Ende: erst nach Faustregeln, ab tief Karten je Hand genau. Liefert die Augen des Alleinspielers samt
// Skat, bei Null 1 oder 0.
export function probe(g, tief = 0) {
  while (!over(g)) {
    if (tief && !g.t.length && zahl(g.h[g.lead]) <= tief) { const x = loese(g); return g.a === NULL ? x : g.pts[g.solo] + x + punkte(g.skat); }
    const p = dran(g); lege(g, p, faustregel(g, p));
  }
  return g.a === NULL ? (g.won[g.solo] ? 0 : 1) : g.pts[g.solo] + punkte(g.skat);
}

// ---------- Fremde Karten verteilen ----------
// Verteilt die unbekannten Karten auf die anderen (need: wie viele je Platz, Stelle 3 ist der Skat) und beachtet, wer
// eine Farbe sicher nicht mehr hat. rnd wie in partie.js.
export function verteile(frei, need, leer, a, rnd) {
  const cards = []; for (let x = frei; x;) { const c = 31 - Math.clz32(x); x ^= 1 << c; cards.push(c); }
  for (let tries = 0; tries < 24; tries++) {
    const out = [0, 0, 0, 0]; const left = need.slice(); let ok = true;
    const order = rnd.shuffle(cards);
    // Karten mit wenigen möglichen Plätzen zuerst
    if (leer[0] | leer[1] | leer[2]) { const wo = (c) => [0, 1, 2, 3].reduce((n, i) => n + (left[i] > 0 && !(i < 3 && leer[i] & (1 << CLS[a][c])) ? 1 : 0), 0); order.sort((x, y) => wo(x) - wo(y)); }
    for (const c of order) {
      let sum = 0; for (let i = 0; i < 4; i++) if (left[i] > 0 && !(i < 3 && leer[i] & (1 << CLS[a][c]))) sum += left[i];
      if (!sum) { ok = false; break; }
      let r = rnd.int(sum); let i = 0;
      for (; i < 4; i++) if (left[i] > 0 && !(i < 3 && leer[i] & (1 << CLS[a][c]))) { r -= left[i]; if (r < 0) break; }
      out[i] |= 1 << c; left[i]--;
    }
    if (ok) return out;
  }
  // Passt nichts (darf nicht vorkommen), dann ohne Rücksicht verteilen.
  const order = rnd.shuffle(cards); const out = [0, 0, 0, 0]; let k = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < need[i]; j++) out[i] |= 1 << order[k++];
  return out;
}
export { CLS, STR, KM, higher, legal };
