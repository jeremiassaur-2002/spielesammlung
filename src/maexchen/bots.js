// Computergegner. Sie sehen nur die Sicht ihres Platzes, nie den Wurf eines anderen.
//   leicht: sagt meist die Wahrheit, lügt knapp und zweifelt nach Gefühl
//   mittel: spielt wie ein geübter Mensch (saying, doubting) und schätzt richtig, wie oft so eine Ansage gelogen ist
//   schwer: hat die Runde vorher viele hundert Mal gegen sich selbst und gegen solche Spieler geübt (solve)
import { ORDER, TOP, beats, higher, lastClaim, rank, valueOf } from './rules.js';

const N = ORDER.length; const LAST = N - 1;
const ODDS = ORDER.map((v) => (Math.floor(v / 10) === v % 10 ? 1 : 2) / 36);
// Chance, dass ein Wurf über dem Rang k liegt.
const above = (k) => ODDS.slice(k + 1).reduce((a, b) => a + b, 0);
const frac = (rnd) => rnd.int(1000000) / 1000000;
const weighted = (list, rnd) => { let x = frac(rnd) * list.reduce((a, e) => a + e.w, 0); for (const e of list) { x -= e.w; if (x < 0) return e.v; } return list[list.length - 1].v; };

// ---------- Wie Menschen spielen ----------
// Alles in Rängen (0 = 31 … 20 = die 21). c: Ansage auf dem Tisch, −1: noch keine.
// Chance, nach der Ansage c mit dem Wurf r den Wert v zu sagen: Wer höher ist, sagt es meist, sonst lügt man knapp darüber.
const HONEST = 0.88;
const LIES = Array.from({ length: N }, (_, i) => { // Zeile c + 1
  const w = ORDER.map((_, v) => (v < i ? 0 : 0.8 ** (v - i) * (v === LAST && i < LAST ? 0.6 : 1)));
  const all = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / all);
});
const saying = (c, r, v) => (r > c ? (v === r ? HONEST : 0) + (1 - HONEST) * LIES[c + 1][v] : LIES[c + 1][v]);
// Chance, dass die Ansage v stimmt, wenn davor c lag.
const TRUST = Array.from({ length: N }, (_, i) => ORDER.map((_, v) => {
  if (v < i) return 0;
  let yes = 0; let all = 0;
  for (let r = 0; r < N; r++) { const x = ODDS[r] * saying(i - 1, r, v); all += x; if (r >= v) yes += x; }
  return yes / all;
}));
export const trust = (before, v) => TRUST[before === null ? 0 : rank(before) + 1][rank(v)];
// Chance, dass angezweifelt wird. Je schwerer die Ansage zu überbieten ist, desto eher. Bei der 21 ist es ein Münzwurf.
const doubting = (c, v) => (v === LAST ? 0.5 : Math.min(1, Math.max(0, 0.5 + ((1 + 0.45 * (1 - above(v))) / 2 - TRUST[c + 1][v]) / 0.16)));
// Anfänger (Stufe leicht): fast immer ehrlich, sonst einer der zwei nächsten Werte. Zweifeln nach Gefühl, je höher, desto eher.
const easySaying = (c, r, v) => (r > c && v === r ? 0.95 : 0) + (r > c ? 0.05 : 1) * (c === LAST - 1 ? (v === LAST ? 1 : 0) : v === c + 1 || v === c + 2 ? 0.5 : 0);
const easyDoubting = (v) => 0.08 + 0.75 * (v / LAST) ** 2.2;

// ---------- Schwer: gegen sich selbst üben ----------
// Regret Matching: Jede Entscheidung merkt sich, was besser gewesen wäre, und tut das beim nächsten Mal öfter. Die
// Mitspieler spielen dabei teils wie oben, teils genauso gut wie man selbst. So nutzt der Plan Fehler aus, ohne selbst
// leicht durchschaubar zu sein.
//   call[c + 1][r][v]: Chance, was man sagt; doubt[c + 1][v]: Chance, v anzuzweifeln, wenn davor c lag
// n: Spieler am Tisch, lie: Preis der gelogenen 21. Dass ein anderer ein Leben verliert, ist 1/(n−1) wert.
const row = () => new Float64Array(N);
const grid = () => ORDER.map(row);
export function solve(n, lie, { rounds = 300, usual = 0.5 } = {}) {
  const g = 1 / (n - 1);
  const rows = ORDER.map((_, i) => i); // Zeile i: Ansage c = i − 1
  const cR = rows.map(grid); const cS = rows.map(grid); const dR = rows.map(row); const dN = rows.map(row); const dS = rows.map(row); const dA = rows.map(row);
  const fCall = rows.map((i) => ORDER.map((_, r) => Float64Array.from(ORDER, (_x, v) => (v < i ? 0 : (saying(i - 1, r, v) + easySaying(i - 1, r, v)) / 2))));
  const fDoubt = rows.map((i) => Float64Array.from(ORDER, (_, v) => (v < i ? 0 : (doubting(i - 1, v) + easyDoubting(v)) / 2)));
  const mine = row(); // Wert, wenn ich nach der Ansage c würfle
  const theirs = ORDER.map(() => new Float64Array(n)); // … wenn ein anderer würfelt und ich k Plätze nach ihm sitze
  const mix = grid(); const them = new Float64Array(n); const gT = row(); const gF = row();
  for (let it = 1; it <= rounds; it++) for (let i = N - 1; i >= 0; i--) {
    const R = cR[i]; const S = cS[i];
    for (let r = 0; r < N; r++) {
      const m = mix[r]; const x = R[r]; let sum = 0;
      for (let v = i; v < N; v++) sum += x[v];
      for (let v = i; v < N; v++) { m[v] = sum > 0 ? x[v] / sum : 1 / (N - i); S[r][v] += it * m[v]; }
    }
    them.fill(0);
    for (let v = i; v < N; v++) {
      const top = v === N - 1; const cT = top ? 2 : 1; const cF = top ? lie : 1; // Preis, wenn es stimmt oder gelogen ist
      const all = dR[i][v] + dN[i][v]; const d = all > 0 ? dR[i][v] / all : 0.5;
      const q = usual * fDoubt[i][v] + (1 - usual) * d;
      let no = 0; let yes = 0; // So oft sagt ein anderer v: gelogen, wahr
      for (let r = 0; r < N; r++) { const x = ODDS[r] * (usual * fCall[i][r][v] + (1 - usual) * mix[r][v]); if (r >= v) yes += x; else no += x; }
      const uD = no * g * cF - yes * cT; const uA = (no + yes) * (top ? -1 : mine[v]); const u = d * uD + (1 - d) * uA;
      dR[i][v] = Math.max(0, dR[i][v] + uD - u); dN[i][v] = Math.max(0, dN[i][v] + uA - u);
      dS[i][v] += it * d; dA[i][v] += it;
      them[1] += u;
      for (let k = 2; k < n; k++) them[k] += q * g * (no * cF + yes * cT) + (1 - q) * (no + yes) * (top ? g : theirs[v][k - 1]);
      const on = (1 - q) * (top ? g : theirs[v][n - 1]);
      gT[v] = q * g * cT + on; gF[v] = on - q * cF;
    }
    let me = 0;
    for (let r = 0; r < N; r++) {
      const m = mix[r]; const x = R[r]; let u = 0;
      for (let v = i; v < N; v++) u += m[v] * (r >= v ? gT[v] : gF[v]);
      for (let v = i; v < N; v++) x[v] = Math.max(0, x[v] + (r >= v ? gT[v] : gF[v]) - u);
      me += ODDS[r] * u;
    }
    if (i) { mine[i - 1] = me; theirs[i - 1].set(them); }
  }
  return { call: cS.map((x) => x.map((y) => { const s = y.reduce((a, b) => a + b, 0); return y.map((z) => z / s); })), doubt: dS.map((x, i) => x.map((y, v) => (dA[i][v] ? y / dA[i][v] : 0))) };
}
const plans = new Map();
function plan(v) {
  const n = v.p.filter((p) => p.lives).length; const key = n + '/' + v.cfg.lie;
  if (!plans.has(key)) plans.set(key, solve(n, v.cfg.lie));
  return plans.get(key);
}

// ---------- Ansagen ----------
function say(v, lvl, rnd) {
  const cur = lastClaim(v); const list = higher(cur ? cur.v : null); const has = valueOf(v.my);
  const c = cur ? rank(cur.v) : -1;
  const how = lvl === 'schwer' ? plan(v).call[c + 1][rank(has)] : lvl === 'leicht' ? easySaying : saying;
  return weighted(list.map((x) => ({ v: x, w: typeof how === 'function' ? how(c, rank(has), rank(x)) : how[rank(x)] })), rnd);
}

// ---------- Glauben oder zweifeln ----------
function doubts(v, lvl, rnd) {
  const cur = lastClaim(v); const c = rank(cur.v);
  // Eigener Wurf, der ungesehen einmal herumgegeben wurde: Den kennt man noch.
  if (v.my) return beats(cur.v, valueOf(v.my));
  // Beim letzten Leben kostet Glauben genauso viel wie falsch zweifeln.
  if (cur.v === TOP && v.p[v.me].lives === 1) return true;
  const blind = !!cur.blind; // nur wahr, wenn vorher untertrieben wurde
  if (lvl === 'leicht') return rnd.chance(easyDoubting(c) + (blind ? 0.15 : 0));
  if (blind) return rnd.chance(0.85);
  const before = v.claims.length > 1 ? rank(v.claims[v.claims.length - 2].v) : -1;
  return rnd.chance(lvl === 'schwer' ? plan(v).doubt[before + 1][c] : doubting(before, c));
}

// ---------- Für partie.js ----------
export function bot(v, lvl, rnd) {
  if (v.phase === 'wurf') return { t: 'wurf' };
  if (v.phase === 'sagen') return { t: 'sag', v: say(v, lvl, rnd) };
  const cur = lastClaim(v);
  if (doubts(v, lvl, rnd)) return { t: 'zweifel' };
  if (cur.v === TOP) return { t: 'glaub' };
  // Ab und zu ein ungesehener Becher, wenn das erlaubt ist. Der Plan rechnet damit nicht, deshalb schwer nie.
  const up = higher(cur.v);
  if (v.cfg.blind && up.length > 1 && lvl !== 'schwer' && rnd.chance(lvl === 'leicht' ? 0.12 : 0.05)) return { t: 'blind', v: up[rnd.int(Math.min(3, up.length))] };
  return { t: 'wurf' };
}
// Bedenkzeit. Darf nicht davon abhängen, was unter dem Becher liegt, sonst verrät sie es.
export function think(s, i, rnd) {
  return (s.phase === 'wurf' ? 900 : s.phase === 'sagen' ? 1500 : 1900) + rnd.int(1100);
}
// Geht immer, falls bot einmal danebenliegt.
export function safe(v) {
  if (v.phase === 'wurf') return { t: 'wurf' };
  if (v.phase === 'wahl') return { t: 'zweifel' };
  const cur = lastClaim(v);
  return { t: 'sag', v: higher(cur ? cur.v : null)[0] };
}
export const withBots = (rules) => ({ ...rules, bot, safe, think });
