// Wie gut steht ein Angriff? Tabelle über alle Würfe: Gewinnchance und übrige Angreifer.
const TOP = 40;
const sorted = (a) => a.sort((x, y) => y - x);
// Alle Ergebnisse eines Wurfs mit a gegen d Würfeln: [Verlust Angreifer, Verlust Verteidiger, Wahrscheinlichkeit]
function outcomes(a, d, wind) {
  const out = new Map(); const k = a + d; const all = 6 ** k;
  for (let i = 0; i < all; i++) {
    let x = i; const w = [];
    for (let j = 0; j < k; j++) { w.push(x % 6); x = Math.floor(x / 6); }
    const A = sorted(w.slice(0, a)); const D = sorted(w.slice(a));
    let lost = 0; const m = Math.min(a, d);
    for (let j = 0; j < m; j++) if (!(A[j] > D[j] || (wind && A[j] === D[j]))) lost++;
    out.set(lost, (out.get(lost) || 0) + 1);
  }
  return [...out].map(([lost, n]) => [lost, Math.min(a, d) - lost, n / all]);
}
const tables = {};
function table(wind) {
  if (tables[wind]) return tables[wind];
  const o = {}; for (let a = 1; a <= 3; a++) for (let d = 1; d <= 2; d++) o[a * 10 + d] = outcomes(a, d, wind);
  const p = []; const e = []; // Gewinnchance; Erwartung der übrigen Angreifer, nur gewonnene Fälle
  for (let a = 0; a <= TOP; a++) {
    p.push(new Float64Array(TOP + 1)); e.push(new Float64Array(TOP + 1));
    p[a][0] = 1; e[a][0] = a;
    for (let d = 1; d <= TOP && a; d++) for (const [x, y, w] of o[Math.min(3, a) * 10 + Math.min(2, d)]) { p[a][d] += w * p[a - x][d - y]; e[a][d] += w * e[a - x][d - y]; }
  }
  return (tables[wind] = { p, e });
}
// a: Fähnchen, die angreifen dürfen (ohne das eine, das bleibt), d: Verteidiger. Liefert { p, left }.
export function odds(a, d, wind = false) {
  if (a < 1) return { p: 0, left: 0 };
  const k = Math.max(a, d) > TOP ? Math.max(a, d) / TOP : 1;
  const A = Math.max(1, Math.floor(a / k)); const D = Math.max(1, Math.ceil(d / k));
  const t = table(!!wind); const p = t.p[A][D];
  return { p, left: p > 0 ? (t.e[A][D] / p) * k : 0 };
}
