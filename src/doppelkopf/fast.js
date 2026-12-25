// Rechenkern der Computergegner: Karten als Zahlen 0 bis 47, Tabellen je Spielart, eine Spielweise mit Faustregeln und
// ganze Partien in Gedanken. Kennt weder Spielstand noch Netz.
import { SUITS, makeDeck, classOf, strength, augenOf } from './cards.js';

export const ALL = makeDeck(true);
export const NUM = new Map(ALL.map((c, i) => [c, i]));
const tables = new Map();
// cls: 0 bis 3 Fehlfarbe, 4 Trumpf. str: Stärke. pts: Augen.
export function tableFor(mode, { pigs = false, second = false } = {}) {
  const key = `${mode}${pigs ? 1 : 0}${second ? 1 : 0}`;
  if (!tables.has(key)) {
    const T = { mode, second, cls: new Int8Array(48), str: new Int16Array(48), pts: new Int8Array(48), cost: new Float32Array(48), trumps: 0 };
    ALL.forEach((c, i) => {
      const k = classOf(c, mode);
      T.cls[i] = k === 't' ? 4 : SUITS.indexOf(k); T.str[i] = strength(c, mode, pigs); T.pts[i] = augenOf([c]);
    });
    // Wie ungern gibt man eine Karte her? Nach Rang unter den Trümpfen, Asse in Fehlfarben sind auch etwas wert.
    const steps = [...new Set(ALL.map((_, i) => (T.cls[i] === 4 ? T.str[i] : 0)))].filter(Boolean).sort((a, b) => a - b);
    T.trumps = steps.length;
    ALL.forEach((c, i) => { T.cost[i] = T.cls[i] === 4 ? 1 + 8.5 * (steps.indexOf(T.str[i]) / Math.max(1, steps.length - 1)) ** 1.6 : T.pts[i] === 11 ? (mode === 'A' || mode === 'D' || mode === 'B' ? 7 : 4) : 0; });
    T.fox = pigs || mode !== 'n' && mode !== 'r' ? -1 : NUM.get('rAa');
    T.h10 = NUM.get('h10a'); T.kB = NUM.get('kBa');
    tables.set(key, T);
  }
  return tables.get(key);
}
export const same = (a, b) => a >> 1 === b >> 1;
export const beatsN = (T, a, b) => {
  const x = T.cls[a]; const y = T.cls[b];
  if (x !== y) return y === 4;
  return T.str[b] > T.str[a] || (T.second && y === 4 && same(a, b) && b >> 1 === T.h10 >> 1);
};
export function legalN(T, hand, trick) {
  if (!trick.length) return hand;
  const k = T.cls[trick[0]]; const out = hand.filter((c) => T.cls[c] === k);
  return out.length ? out : hand;
}
const distinct = (list) => { let seen = 0n; return list.filter((c) => { const b = 1n << BigInt(c >> 1); if (seen & b) return false; seen |= b; return true; }); };
export const choices = (T, hand, trick) => distinct(legalN(T, hand, trick));

// Eine Lage: hand (Zahlen), trick (Zahlen in Reihenfolge), lead: Platz des Ersten (0 bis 3), me: 0 bis 3, ally[p]: 1 Partner,
// −1 Gegner, 0 unbekannt, seen: schon gelegt (48), led: wie oft jede Klasse schon angespielt wurde, left: Karten je Hand.
// solo: Platz des Alleinspielers oder −1.
export function hint(T, x) {
  const { hand, trick, me, ally, seen, led } = x;
  const list = choices(T, hand, trick);
  if (list.length === 1) return list[0];
  // Noch verborgene Karten je Klasse und wie viele davon höher sind
  const mine = new Uint8Array(48); for (const c of hand) mine[c] = 1; for (const c of trick) mine[c] = 1;
  const higher = (c) => { let n = 0; for (let i = 0; i < 48; i++) if (!seen[i] && !mine[i] && x.inPlay[i] && T.cls[i] === T.cls[c] && T.str[i] > T.str[c]) n++; return n; };
  const out = (k) => { let n = 0; for (let i = 0; i < 48; i++) if (!seen[i] && !mine[i] && x.inPlay[i] && T.cls[i] === k) n++; return n; };
  const trumpOut = out(4);
  const count = [0, 0, 0, 0, 0]; for (const c of hand) count[T.cls[c]]++;
  let best = list[0]; let top = -1e9;
  const soloist = x.solo === me;
  if (!trick.length) {
    for (const c of list) {
      const k = T.cls[c]; const p = T.pts[c]; let v;
      if (k < 4) {
        const o = out(k); const high = higher(c);
        if (!high) { // höchste Karte der Farbe
          const risk = !trumpOut ? 0 : o >= 6 ? 0.14 : o === 5 ? 0.25 : o === 4 ? 0.4 : o === 3 ? 0.55 : 0.85;
          v = (1 - risk) * (p + 12) - risk * (p + 10) + (led[k] ? -2 : 3) - count[k] * 0.5;
        } else v = -p * 1.3 - 2 + (count[k] === 1 ? 4 : 0) - (soloist ? 4 : 0) + (x.friendNext ? 2 : 0);
      } else {
        const high = higher(c); const many = count[4] / Math.max(1, hand.length);
        if (!high) v = trumpOut ? (soloist ? 14 : 5) + p * 0.3 - T.cost[c] * (soloist ? 0 : 0.6) : -3 - T.cost[c] * 0.2;
        else v = -p * 1.6 - T.cost[c] * 0.5 + many * 7 + (soloist ? 2 : 0) - (c === T.fox || c === T.fox + 1 ? 12 : 0);
        if (trumpOut <= 1 && high === 0) v += p;
      }
      if (v > top) { top = v; best = c; }
    }
    return best;
  }
  let w = 0; for (let i = 1; i < trick.length; i++) if (beatsN(T, trick[w], trick[i])) w = i;
  let sum = 0; for (const c of trick) sum += T.pts[c];
  const r = 3 - trick.length; const holder = ally[(x.lead + w) % 4];
  // Kommen nach mir noch Gegner?
  let foes = 0; for (let i = 1; i <= r; i++) { const a = ally[(me + i) % 4]; foes += a === -1 ? 1 : a === 0 ? 0.6 : 0; }
  const k0 = T.cls[trick[0]];
  const holds = (c) => { // Wahrscheinlichkeit, dass diese Karte den Stich behält
    if (!foes) return 1;
    const h = higher(c); const k = T.cls[c];
    let q = (1 - foes * 0.17) ** Math.min(h, 7);
    if (k < 4 && trumpOut) { const o = out(k0); q *= (1 - (o >= 6 ? 0.07 : o >= 4 ? 0.2 : o >= 2 ? 0.42 : 0.75)) ** foes; } else if (k0 < 4) q = Math.max(q, (led[k0] ? 0.72 : 0.88) ** foes);
    return q;
  };
  const keep = holder >= 0 ? holds(trick[w]) : 0;
  const more = r * 4.5;
  for (const c of list) {
    const p = T.pts[c]; const wins = beatsN(T, trick[w], c); let v;
    if (wins) {
      const q = holds(c); const value = sum + p + more;
      v = q * value - (1 - q) * (value * 0.5 + p) - T.cost[c] * 1.15;
      if (holder === 1) v -= keep * (sum + more); // Der Partner hatte ihn schon.
      if (c >> 1 === T.fox >> 1 && T.fox >= 0) v += q * 6 - (1 - q) * 8;
    } else {
      const g = holder === 1 ? keep : holder === 0 ? 0.42 * keep : 0;
      v = g * (sum + p) - (1 - g) * (p * 1.1 + (holder === 1 ? 0 : 0)) - T.cost[c] * 0.55;
      if (c >> 1 === T.fox >> 1 && T.fox >= 0) v += g * 5 - (1 - g) * 9;
      if (T.cls[c] < 4 && T.cls[c] !== k0 && count[T.cls[c]] === 1 && p < 10) v += 1.5; // Farbe loswerden
    }
    if (v > top) { top = v; best = c; }
  }
  return best;
}

// Spielt von einer vollständigen Lage aus zu Ende und verändert w dabei.
// w: { hands: [[…] × 4], trick, lead, re: [ja/nein × 4], bride: Platz einer Hochzeit ohne Partner oder −1, solo: Platz des
// Alleinspielers oder −1, seen, led, inPlay, got: Augen je Platz, won: Stiche je Platz, done: Stiche, sp: Sonderpunkte }.
export function playOut(T, w) {
  const ally = () => [0, 1, 2, 3].map((a) => [0, 1, 2, 3].map((b) => (a === b ? 1 : w.bride >= 0 ? 0 : w.re[a] === w.re[b] ? 1 : -1)));
  let al = ally(); let open = w.bride;
  const x = { trick: null, ally: null, seen: w.seen, led: w.led, inPlay: w.inPlay, solo: w.solo, lead: 0, me: 0, hand: null };
  while (w.trick.length || w.hands[w.lead].length) {
    while (w.trick.length < 4) {
      const p = (w.lead + w.trick.length) % 4; const hand = w.hands[p];
      let c = hand[0];
      if (hand.length > 1) { x.trick = w.trick; x.lead = w.lead; x.me = p; x.hand = hand; x.ally = al[p]; c = hint(T, x); }
      hand.splice(hand.indexOf(c), 1);
      w.trick.push(c);
    }
    closeTrick(T, w);
    if (open !== w.bride) { al = ally(); open = w.bride; x.solo = w.solo; }
  }
  return w;
}
function closeTrick(T, w) {
  const t = w.trick; let b = 0; for (let i = 1; i < 4; i++) if (beatsN(T, t[b], t[i])) b = i;
  const win = (w.lead + b) % 4; let sum = 0;
  for (let i = 0; i < 4; i++) {
    const c = t[i]; sum += T.pts[c]; w.seen[c] = 1;
    if (T.fox >= 0 && w.flags.fuchs && same(c, T.fox)) w.sp.push([win, (w.lead + i) % 4]);
  }
  if (sum >= 40 && w.flags.doko) w.sp.push([win, -1]);
  if (!w.hands[win].length && w.flags.karlchen && same(t[b], T.kB)) w.sp.push([win, -1]);
  w.got[win] += sum; w.won[win]++;
  w.led[T.cls[t[0]]]++; w.done++; w.lead = win; w.trick = [];
  if (w.bride < 0) return;
  if (win !== w.bride) { w.re[win] = true; w.bride = -1; } else if (w.done === 3) { w.solo = w.bride; w.bride = -1; }
}
