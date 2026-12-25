// Planetensiedler: Jede Partie bekommt einen neu geformten Planeten. Rein, ohne Oberfläche.
// Der Planet entsteht nur auf dem Gerät des Spielleiters und wird als ganze Zahlen verschickt (Radius 1000).
//
// planet = { nodes: [[x, y]], edges: [[a, b]], cells: [{ n: [Kreuzungen im Kreis], x, y, res, num }], rim: [Felder im Uhrzeigersinn], pole }
// res: 0 bis 4, am Sturmpol -1. Eine Kreuzung hat immer genau drei Nachbarn, am Rand laufen zwei davon außen herum.

export const RES = ['eis', 'algen', 'sand', 'erz', 'kristall'];
export const RADIUS = 1000;
// Augensumme → so viele von 36 Würfen
export const pips = (n) => (n >= 2 && n <= 12 && n !== 7 ? 6 - Math.abs(7 - n) : 0);

// Wie viele Felder jeder Landschaft und welche Zahlen es gibt (der Sturmpol kommt dazu).
export const SIZES = {
  normal: { res: [4, 4, 5, 6, 4], nums: [2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 11, 11, 12] },
  gross: { res: [6, 6, 8, 9, 6], nums: [2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6, 8, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 11, 11, 11, 12, 12] },
};

const TAU = Math.PI * 2;
const RIM = -1;

// ---------- Form ----------
// Fläche um pts[i]: Kreis, an der Mittellinie zu jedem anderen Punkt abgeschnitten. Jede Ecke merkt sich, an welchen
// Nachbarn die Kante danach grenzt (RIM = Planetenrand).
function region(pts, i, circle) {
  let poly = circle;
  const [px, py] = pts[i];
  for (let j = 0; j < pts.length; j++) {
    if (j === i) continue;
    const [qx, qy] = pts[j];
    const nx = qx - px; const ny = qy - py; const c = (qx * qx + qy * qy - px * px - py * py) / 2;
    const side = poly.map((p) => p[0] * nx + p[1] * ny - c);
    if (side.every((d) => d <= 0)) continue;
    const out = [];
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k]; const b = poly[(k + 1) % poly.length]; const da = side[k]; const db = side[(k + 1) % poly.length];
      if (da <= 0) out.push(a);
      if ((da <= 0) !== (db <= 0)) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, da <= 0 ? j : a[2]]);
      }
    }
    poly = out;
  }
  return poly;
}
function centroid(poly) {
  let A = 0; let x = 0; let y = 0;
  poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; const w = a[0] * b[1] - b[0] * a[1]; A += w; x += (a[0] + b[0]) * w; y += (a[1] + b[1]) * w; });
  return [x / (3 * A), y / (3 * A), A / 2];
}

// Aus lauter Punkten: Kreuzungen, Kanten und Felder. null, wenn die Form nichts taugt.
function shape(count, rnd) {
  const circle = Array.from({ length: 72 }, (_, i) => [Math.cos(i / 72 * TAU), Math.sin(i / 72 * TAU), RIM]);
  let pts = Array.from({ length: count }, (_, i) => {
    // Sonnenblumen-Muster mit Zufall: von Anfang an gut verteilt
    const r = Math.sqrt((i + 0.5) / count) * 0.94; const a = i * 2.39996 + rnd() * 1.1;
    return [Math.cos(a) * r + (rnd() - 0.5) * 0.16, Math.sin(a) * r + (rnd() - 0.5) * 0.16];
  });
  for (let k = 0; k < 7; k++) pts = pts.map((_, i) => { const poly = region(pts, i, circle); return poly.length > 2 ? centroid(poly) : pts[i]; });

  const ids = new Map(); const pos = []; const seen = [];
  const cells = [];
  for (let i = 0; i < count; i++) {
    const poly = region(pts, i, circle);
    // aufeinanderfolgende Stücke am Rand zusammenfassen
    const runs = poly.filter((p, k) => p[2] !== poly[(k + poly.length - 1) % poly.length][2]);
    if (runs.length < 4 || runs.filter((p) => p[2] === RIM).length > 1) return null;
    cells.push(runs.map((p, k) => {
      const key = [i, p[2], runs[(k + runs.length - 1) % runs.length][2]].sort((a, b) => a - b).join();
      if (!ids.has(key)) { ids.set(key, pos.length); pos.push([p[0], p[1], key.startsWith('-1')]); seen.push(0); }
      seen[ids.get(key)]++;
      return ids.get(key);
    }));
  }
  if (seen.some((k, i) => k !== (pos[i][2] ? 2 : 3))) return null;
  if (pos.length !== 2 * count - 2) return null;
  smooth(pos, cells);
  return { pos, cells };
}

// Zieht jedes Feld Schritt für Schritt zu einem gleich großen, regelmäßigen Vieleck: So liegen die Kreuzungen weit
// genug auseinander, um sie mit dem Finger zu treffen.
function smooth(pos, cells) {
  const area = Math.PI / cells.length;
  for (let step = 0; step < 60; step++) {
    const sum = pos.map(() => [0, 0, 0]);
    for (const c of cells) {
      const p = c.map((i) => pos[i]); const n = p.length;
      const mx = p.reduce((a, q) => a + q[0], 0) / n; const my = p.reduce((a, q) => a + q[1], 0) / n;
      const r = Math.sqrt(area / (n / 2 * Math.sin(TAU / n)));
      // beste Drehung des Vielecks
      let cs = 0; let sn = 0;
      p.forEach((q, k) => { const x = q[0] - mx; const y = q[1] - my; const a = k / n * TAU; cs += x * Math.cos(a) + y * Math.sin(a); sn += y * Math.cos(a) - x * Math.sin(a); });
      const w = Math.atan2(sn, cs);
      c.forEach((i, k) => { const a = k / n * TAU + w; sum[i][0] += mx + Math.cos(a) * r; sum[i][1] += my + Math.sin(a) * r; sum[i][2]++; });
    }
    pos.forEach((q, i) => {
      q[0] += (sum[i][0] / sum[i][2] - q[0]) * 0.5; q[1] += (sum[i][1] / sum[i][2] - q[1]) * 0.5;
      if (q[2]) { const d = Math.hypot(q[0], q[1]) || 1; q[0] /= d; q[1] /= d; }
    });
  }
}

// Kleinster Abstand zweier Kreuzungen, dazu Strafe für eingedrückte Felder.
function quality({ pos, cells }) {
  let min = Infinity;
  for (let a = 0; a < pos.length; a++) for (let b = 0; b < a; b++) min = Math.min(min, Math.hypot(pos[a][0] - pos[b][0], pos[a][1] - pos[b][1]));
  const want = Math.PI / cells.length;
  for (const c of cells) {
    const p = c.map((i) => pos[i]);
    for (let k = 0; k < p.length; k++) {
      const a = p[k]; const b = p[(k + 1) % p.length]; const d = p[(k + 2) % p.length];
      if ((b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]) <= 0) return 0;
    }
    const s = centroid(p)[2] / want;
    if (s < 0.62) min *= s / 0.62;
  }
  return min;
}

// ---------- Landschaften und Zahlen ----------
function mix(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const hot = (n) => n === 6 || n === 8;

// Verteilt so, dass möglichst nie zwei gleiche Landschaften, zwei gleiche Zahlen oder 6 und 8 nebeneinander liegen
// und keine Landschaft nur schlechte Zahlen bekommt.
function assign(size, near, pole, rnd) {
  const { res, nums } = SIZES[size];
  const slots = near.map((_, i) => i).filter((i) => i !== pole);
  const R = Array(near.length).fill(-1); const N = Array(near.length).fill(0);
  const cost = () => {
    let c = 0;
    const sum = [0, 0, 0, 0, 0];
    for (const i of slots) {
      sum[R[i]] += pips(N[i]);
      for (const j of near[i]) if (j < i && j !== pole) { if (R[i] === R[j]) c += 3; if (N[i] === N[j]) c += 4; if (hot(N[i]) && hot(N[j])) c += 12; }
    }
    const all = sum.reduce((a, b) => a + b, 0) / slots.length;
    sum.forEach((s, r) => { const d = Math.abs(s / res[r] - all); if (d > 0.5) c += (d - 0.5) * 8; });
    return c;
  };
  let best = null;
  for (let go = 0; go < 4; go++) {
    const rs = mix(res.flatMap((k, r) => Array(k).fill(r)), rnd); const ns = mix(nums.slice(), rnd);
    slots.forEach((i, k) => { R[i] = rs[k]; N[i] = ns[k]; });
    let c = cost();
    for (let k = 0; k < 900 && c > 0; k++) {
      const a = slots[Math.floor(rnd() * slots.length)]; const b = slots[Math.floor(rnd() * slots.length)];
      const A = rnd() < 0.5 ? R : N;
      if (A[a] === A[b]) continue;
      [A[a], A[b]] = [A[b], A[a]];
      const d = cost();
      if (d <= c) c = d; else [A[a], A[b]] = [A[b], A[a]];
    }
    if (!best || c < best.c) best = { c, R: R.slice(), N: N.slice() };
    if (!best.c) break;
  }
  return best;
}

// rnd liefert Zahlen von 0 bis unter 1.
export function makePlanet(size, rnd) {
  const count = SIZES[size].nums.length + 1;
  let best = null;
  for (let go = 0, good = 0; go < 400 && good < 12; go++) {
    const s = shape(count, rnd);
    if (!s) continue;
    const q = quality(s);
    if (q > 0) good++;
    if (!best || q > best.q) best = { ...s, q };
  }
  if (!best || !best.q) throw new Error('Planet missglückt');
  const nodes = best.pos.map((p) => [Math.round(p[0] * RADIUS), Math.round(p[1] * RADIUS)]);
  const mids = best.cells.map((c) => centroid(c.map((i) => best.pos[i])));
  const edges = []; const known = new Map(); const sides = [];
  best.cells.forEach((c, i) => c.forEach((a, k) => {
    const b = c[(k + 1) % c.length]; const key = Math.min(a, b) + ',' + Math.max(a, b);
    if (!known.has(key)) { known.set(key, edges.length); edges.push([Math.min(a, b), Math.max(a, b)]); sides.push([]); }
    sides[known.get(key)].push(i);
  }));
  const near = best.cells.map(() => []);
  for (const s of sides) if (s.length === 2) { near[s[0]].push(s[1]); near[s[1]].push(s[0]); }
  const pole = mids.reduce((m, p, i) => (Math.hypot(p[0], p[1]) < Math.hypot(mids[m][0], mids[m][1]) ? i : m), 0);
  const { R, N } = assign(size, near, pole, rnd);
  const cells = best.cells.map((n, i) => ({ n, x: Math.round(mids[i][0] * RADIUS), y: Math.round(mids[i][1] * RADIUS), res: R[i], num: N[i] }));
  const rim = [...new Set(sides.filter((s) => s.length === 1).map((s) => s[0]))].sort((a, b) => Math.atan2(mids[a][1], mids[a][0]) - Math.atan2(mids[b][1], mids[b][0]));
  return { nodes, edges, cells, rim, pole };
}

// ---------- Nachbarschaften ----------
const graphs = new WeakMap();
// nodeEdges, nodeCells, nodeNodes, edgeCells, cellCells, edgeRim (läuft außen herum)
export function graph(b) {
  let g = graphs.get(b);
  if (g) return g;
  const lists = (a) => a.map(() => []);
  g = { nodeEdges: lists(b.nodes), nodeCells: lists(b.nodes), nodeNodes: lists(b.nodes), edgeCells: lists(b.edges), cellCells: lists(b.cells), cellEdges: lists(b.cells) };
  const id = new Map();
  b.edges.forEach(([p, q], e) => { id.set(p + ',' + q, e); g.nodeEdges[p].push(e); g.nodeEdges[q].push(e); g.nodeNodes[p].push(q); g.nodeNodes[q].push(p); });
  b.cells.forEach((c, i) => c.n.forEach((p, k) => {
    const q = c.n[(k + 1) % c.n.length];
    g.nodeCells[p].push(i);
    const e = id.get(Math.min(p, q) + ',' + Math.max(p, q));
    g.edgeCells[e].push(i); g.cellEdges[i].push(e);
  }));
  g.edgeCells.forEach((c) => { if (c.length === 2) { g.cellCells[c[0]].push(c[1]); g.cellCells[c[1]].push(c[0]); } });
  g.edgeRim = g.edgeCells.map((c) => c.length === 1);
  graphs.set(b, g);
  return g;
}
