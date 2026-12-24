// Noch ein Wurf: Computergegner in drei Stufen. Geheimes gibt es hier nicht: Alle Stufen sehen dasselbe wie die Menschen
// am Tisch und kennen den nächsten Wurf nicht.
import { LANES, LEN, CLIMBERS, optionsFor, lanesOf, pairsOf, climb, peaksOf } from './engine.js';

// Die Raum-Stufen anderer Spiele (Experte, Ultra, Allwissend) spielen hier wie Schwer.
export const botKind = (lvl) => (lvl === 'leicht' ? 'leicht' : ['schwer', 'experte', 'ultra', 'allwissend'].includes(lvl) ? 'schwer' : 'mittel');

// Nächster Schritt eines Computers: würfeln, Paar wählen und weiter, oder Lager.
export function botAction(s, lvl, rand = Math.random) {
  if (s.phase === 'start') return { t: 'roll' };
  return { leicht, mittel, schwer }[botKind(lvl)](s, rand);
}

const after = (s, o) => climb(s, s.turn, s.climbers, o.lanes);
const wins = (s, c) => peaksOf(s, s.turn) + LANES.filter((l) => c[l] === LEN[l]).length >= s.cfg.peaks;
const bestOf = (list, score) => list.reduce((b, x, i) => { const v = score(x, i); return v > b.v ? { i, v } : b; }, { i: 0, v: -Infinity });

// ---------- Leicht: greift oft irgendein Paar und hört nach Gefühl auf, mal zu früh, mal zu spät ----------
function leicht(s, rand) {
  const sel = rand() < 0.5 ? mittel(s, rand).sel : Math.floor(rand() * s.options.length);
  const c = after(s, s.options[sel]);
  if (wins(s, c) && rand() < 0.7) return { t: 'camp', sel };
  const tired = Object.keys(c).length < CLIMBERS ? 0.08 : 0.1 + 0.06 * s.rolls;
  return { t: rand() < tired ? 'camp' : 'roll', sel };
}

// ---------- Mittel: feste Regeln ----------
// Seltene Summen wiegen schwerer. Ist genug Gewicht unterwegs, wird das Lager aufgeschlagen.
const WEIGHT = { 2: 6, 3: 5, 4: 4, 5: 3, 6: 2, 7: 1, 8: 2, 9: 3, 10: 4, 11: 5, 12: 6 };
export function load(s, c) {
  const on = Object.keys(c).map(Number);
  let sum = on.reduce((k, l) => k + WEIGHT[l] * (c[l] - s.camps[s.turn][l] + 1), 0);
  if (on.length === CLIMBERS) {
    if (on.every((l) => l % 2)) sum += 2; else if (on.every((l) => l % 2 === 0)) sum -= 2;
    if (on.every((l) => l < 7) || on.every((l) => l > 7)) sum += 4;
  }
  return sum;
}
function mittel(s, rand) {
  const used = Object.keys(s.climbers).length;
  const { i: sel } = bestOf(s.options, (o) => {
    const c = after(s, o);
    if (wins(s, c)) return 1000;
    const fresh = Object.keys(c).length - used;
    return o.lanes.reduce((k, l) => k + (1 + c[l]) / LEN[l] + (c[l] === LEN[l] ? 1 : 0), 0) - fresh * 0.6 + rand() * 0.15;
  });
  const c = after(s, s.options[sel]);
  if (wins(s, c)) return { t: 'camp', sel };
  const stop = Object.keys(c).length === CLIMBERS && load(s, c) >= 28;
  return { t: stop ? 'camp' : 'roll', sel };
}

// ---------- Schwer: rechnet alle möglichen Würfe einige Schritte voraus ----------
// Gleichwertige Würfe zusammengefasst: Welche Paarungen sind möglich und wie oft kommt das vor?
const ROLLS = (() => {
  const m = new Map();
  for (let n = 0; n < 1296; n++) {
    const d = [n % 6, Math.floor(n / 6) % 6, Math.floor(n / 36) % 6, Math.floor(n / 216)].map((v) => v + 1);
    const sums = pairsOf(d).map((p) => p.sums.slice().sort((a, b) => a - b));
    const key = sums.map(String).sort().join('|');
    const x = m.get(key);
    if (x) x.w++; else m.set(key, { w: 1, sums });
  }
  return [...m.values()].map((x) => ({ w: x.w / 1296, sums: x.sums, at: x.sums.map(([a, b]) => a * 13 + b) }));
})();
const PAIRS = [...new Map(ROLLS.flatMap((r) => r.at.map((k, i) => [k, r.sums[i]])))];

// Wert der Lager eines Spielers: Gipfel zählen voll, sonst nur die aussichtsreichsten Wege, die noch fehlen.
const NEAR = Array.from({ length: 13 }, (_, len) => Array.from({ length: 13 }, (_, h) => (h && len ? 0.72 * (h / len) ** 1.25 : 0)));
function worth(s, camps, extra, seat) {
  let peaks = 0;
  const open = [];
  for (const l of LANES) {
    const h = Math.max(camps[l], (extra && extra[l]) || 0);
    if (h === LEN[l] || s.peaks[l] === seat) peaks++;
    else if (s.peaks[l] === null) open.push(NEAR[LEN[l]][h]);
  }
  const need = s.cfg.peaks - peaks;
  if (need <= 0) return s.cfg.peaks + 1.2;
  open.sort((a, b) => b - a);
  return peaks + open.reduce((k, v, i) => k + (i < need ? v : v * 0.25), 0);
}
// Wie wahrscheinlich gewinnt ein Gegner, bevor man selbst wieder dran ist?
function threat(s, seat) {
  let safe = 1;
  s.players.forEach((_, i) => {
    if (i === seat || peaksOf(s, i) < s.cfg.peaks - 1) return;
    let miss = 1;
    for (const l of LANES) if (s.peaks[l] === null) miss *= 1 - 0.8 * 0.72 ** ((LEN[l] - s.camps[i][l]) * 6 / (LEN[l] / 2 + 3));
    safe *= miss;
  });
  return 1 - safe;
}

function schwer(s) {
  const seat = s.turn;
  const calm = 1 - threat(s, seat);
  const goal = s.cfg.peaks + 1.2;
  const bust = calm * worth(s, s.camps[seat], null, seat);
  const others = (c) => { // Ein eroberter Gipfel nimmt den anderen ihre Lager dort weg.
    let k = 0;
    for (const l of LANES) if (c[l] === LEN[l]) s.camps.forEach((x, i) => { if (i !== seat) k += NEAR[LEN[l]][x[l]]; });
    return 0.25 * k / Math.max(1, s.n - 1);
  };
  const stops = new Map(); const goes = new Map();
  const keyOf = (c) => { let k = 0; for (const l in c) k = k * 200 + l * 13 + c[l]; return k; };
  const stop = (c, key) => {
    if (!stops.has(key)) { const w = worth(s, s.camps[seat], c, seat); stops.set(key, w >= goal ? goal : calm * (w + others(c))); }
    return stops.get(key);
  };
  const go = (c, key, depth) => {
    const k = key * 4 + depth;
    if (goes.has(k)) return goes.get(k);
    const best = []; // je Paarung der beste Wert, den sie bringt
    for (const [at, p] of PAIRS) { best[at] = -Infinity; for (const lanes of lanesOf(s, c, p)) best[at] = Math.max(best[at], value(climb(s, seat, c, lanes), depth - 1)); }
    let sum = 0;
    for (const r of ROLLS) {
      let top = -Infinity;
      for (const at of r.at) if (best[at] > top) top = best[at];
      sum += r.w * (top === -Infinity ? bust : top);
    }
    goes.set(k, sum);
    return sum;
  };
  const value = (c, depth) => {
    const key = keyOf(c);
    const v = stop(c, key);
    return depth > 0 && v < goal ? Math.max(v, go(c, key, depth)) : v;
  };
  const list = optionsFor(s, s.dice).map((o) => {
    const c = after(s, o);
    const key = keyOf(c);
    const st = stop(c, key);
    const depth = Object.keys(c).length === CLIMBERS ? 3 : 1;
    return { st, g: st >= goal ? -Infinity : go(c, key, depth) };
  });
  const { i: sel } = bestOf(list, (x) => Math.max(x.st, x.g));
  return { t: list[sel].st >= list[sel].g ? 'camp' : 'roll', sel };
}
