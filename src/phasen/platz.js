// Aufteilung des Spieltischs, reine Rechnung: wo die Mitspieler sitzen, wo Stapel und Ablage liegen und wie die Auslagen
// in den Platz darunter passen. Bis zu sechs Auslagen mit je zwei Gruppen müssen auch auf einem kleinen Handy lesbar bleiben.
import { rimPoint } from '../ui/tisch.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = (x) => Math.round(x * 10) / 10;

export function shapePath(g, d = 0) {
  return 'M' + Array.from({ length: 96 }, (_, i) => rimPoint((i / 48) * Math.PI, g.rx - d, g.ry - d, g.cx, g.cy, g.n).map(r1).join(' ')).join('L') + 'Z';
}
// Halbe Breite der Tischfläche auf der Höhe y.
export function halfAt(g, y, d = 15) {
  const q = Math.abs(y - g.cy) / (g.ry - d);
  return q >= 1 ? 0 : (g.rx - d) * (1 - q ** g.n) ** (1 / g.n);
}

// Große Plätze mit Kopf, gleichmäßig auf der oberen Hälfte des Randes. Der Nächste sitzt links.
function bigSeats(others, W, H) {
  const w = clamp(W / 3.7, 88, 118); const h = 92; const top = h * 0.62;
  const g = { cx: W / 2, cy: (top + H - 12) / 2, rx: Math.min(W / 2 - 14, 420), ry: (H - 12 - top) / 2, n: 3 };
  if (others === 1) return { w, h, g, pts: [{ x: W / 2, y: h / 2 + 1 }] };
  const N = 400; const all = []; let sum = 0; let last = null;
  const from = others === 2 ? 1.12 : 1.06; // in π, das Ende liegt spiegelbildlich rechts
  for (let i = 0; i <= N; i++) {
    const [x, y] = rimPoint((from + ((3 - 2 * from) * i) / N) * Math.PI, g.rx, g.ry, g.cx, g.cy, g.n);
    const p = { x: clamp(x, w / 2 + 1, W - w / 2 - 1), y: clamp(y, h / 2 + 1, H - h / 2 - 1) };
    if (last) sum += Math.max(Math.abs(p.x - last.x) / w, Math.abs(p.y - last.y) / h);
    all.push({ ...p, d: sum }); last = p;
  }
  return { w, h, g, pts: Array.from({ length: others }, (_, i) => { const d = (sum * i) / (others - 1); const p = all.find((q) => q.d >= d - 1e-9) || all[N]; return { x: p.x, y: p.y }; }) };
}

// others: sichtbare Mitspieler, rows: so viele Auslagen kann es geben.
export function plan(others, rows, W, H) {
  if (others < 6 && H >= 380) {
    const b = bigSeats(others, W, H);
    const pw = clamp(H * 0.115, 46, 64);
    let top = 0; let side = 0;
    for (const p of b.pts) { if (Math.abs(p.x - W / 2) < b.w / 2 + pw + 12) top = Math.max(top, p.y + b.h / 2); else side = Math.max(side, p.y + b.h / 2); }
    const y = Math.max(top + 10, b.g.cy - b.g.ry + 24);
    const area = { top: Math.max(y + pw * 1.43 + 24, side + 8), bottom: H - 32 };
    if (area.bottom - area.top >= rows * 54) return { ...b, big: true, pile: { y, w: pw, side: false }, area };
  }
  const gap = 4; const h = 44;
  const w = Math.min(124, (W - 8 - gap * (others - 1)) / others);
  const at = Math.min(12, H * 0.04); // so weit ragen die Schilder über den Rand
  const g = { cx: W / 2, cy: (at + H - 10) / 2, rx: Math.min(W / 2 - 5, 460), ry: (H - 10 - at) / 2, n: 7 };
  const pts = Array.from({ length: others }, (_, i) => ({ x: W / 2 + (i - (others - 1) / 2) * (w + gap), y: h / 2 + 1 }));
  const pw = clamp(H * 0.13, 36, 56);
  const y = h + 9;
  return { big: false, w, h, g, pts, pile: { y, w: pw, side: true }, area: { top: y + pw * 1.43 + 8, bottom: H - 26 } };
}

export const STEP = 17.5; // Abstand der Karten in einer Gruppe, bezogen auf die kleine Karte (30 breit)
export const TIGHT = { run: 15.5, set: 7, color: 7 }; // In Reihen muss man jede Zahl lesen, sonst reicht die Kante.
const LABEL = 19; const DOT = 27; const GAP = 9;

// Legt die Auslagen in die Fläche. groups: [{ seat, melds: [{ k, n }] }]. Probiert Größe, ein oder zwei Spalten und den Namen
// darüber oder als Kreis davor und nimmt, was am größten wird. Liefert { k, side, at: [{ seat, x, y, melds: [{ x, y, w, h, step }] }] }.
export function arrange(groups, area, g) {
  if (!groups.length) return { k: 1, side: false, at: [] };
  const wide = (grp, k, t) => grp.melds.reduce((a, m) => a + ((m.n - 1) * (TIGHT[m.k] + (STEP - TIGHT[m.k]) * t) + 30) * k, (grp.melds.length - 1) * GAP);
  const room = area.bottom - area.top;
  const tryIt = (k, cols, side) => {
    const rh = 44 * k + (side ? GAP : LABEL + GAP - 2);
    const rows = Math.ceil(groups.length / cols);
    const high = rows * rh - (side ? GAP : GAP - 2);
    if (high > room) return null;
    const y0 = area.top + (room - high) / 2;
    const at = []; let loose = 1;
    for (let r = 0; r < rows; r++) {
      const row = groups.slice(r * cols, r * cols + cols);
      const y = y0 + r * rh;
      const W = 2 * Math.min(halfAt(g, y), halfAt(g, y + (side ? 0 : LABEL) + 44 * k)) - 14 - (row.length - 1) * 16 - (side ? row.length * DOT : 0);
      const lo = row.reduce((s, x) => s + wide(x, k, 0), 0); const hi = row.reduce((s, x) => s + wide(x, k, 1), 0);
      if (lo > W) return null;
      const t = hi <= W ? 1 : (W - lo) / (hi - lo); // 1: normal gefächert, 0: so eng wie erlaubt
      loose = Math.min(loose, t);
      const total = row.reduce((a, x) => a + wide(x, k, t) + (side ? DOT : 0), 0) + (row.length - 1) * 16;
      let x = g.cx - total / 2;
      for (const grp of row) {
        const top = y + (side ? 0 : LABEL);
        let mx = x + (side ? DOT : 0);
        const melds = grp.melds.map((m) => { const step = TIGHT[m.k] + (STEP - TIGHT[m.k]) * t; const w = ((m.n - 1) * step + 30) * k; const out = { x: mx, y: top, w, h: 44 * k, step }; mx += w + GAP; return out; });
        at.push({ seat: grp.seat, x, y, melds });
        x = mx - GAP + 16;
      }
    }
    return { k, side, at, loose };
  };
  let best = null;
  for (const cols of groups.length > 1 ? [1, 2] : [1]) {
    for (const side of [false, true]) {
      for (let k = 1.35; k > 0.44; k -= 0.05) {
        const a = tryIt(k, cols, side);
        const score = a && k + a.loose * 0.25 - (side ? 0.15 : 0) - (cols - 1) * 0.04;
        if (a && (!best || score > best.score)) best = { ...a, score };
      }
    }
  }
  return best || arrange(groups.slice(0, -1), area, g); // kommt bei den geprüften Größen nicht vor
}
