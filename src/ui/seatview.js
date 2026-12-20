// Reine Darstellungs-Helfer für den Spieltisch (ohne DOM, testbar).

// Ansage-Zeile eines Platzes: gestrichelte Felder je angesagtem Stich, gefüllt je gemachtem Stich.
export function slotModel(bid, tricks, o = {}) {
  if (o.secret) return { kind: 'secret', filled: tricks, empty: 0, over: 0, label: String(tricks) };
  if (bid === null || bid === undefined) return { kind: 'none', filled: 0, empty: 0, over: 0, label: '–' };
  if (o.hidden) return { kind: 'hidden', filled: 0, empty: 0, over: 0, label: 'angesagt' };
  const label = `${tricks}/${bid}`;
  if (bid === 0) return { kind: 'zero', filled: 0, empty: 0, over: tricks, label };
  const filled = Math.min(tricks, bid);
  return { kind: bid >= 15 ? 'bar' : 'slots', filled, empty: bid - filled, over: Math.max(0, tricks - bid), label };
}

// Reihenfolge, in der die Karten verteilt werden: links vom Geber beginnend, reihum.
export function dealSequence(dealer, n, each) {
  const out = [];
  for (let k = 0; k < each; k++) for (let i = 1; i <= n; i++) out.push((dealer + i) % n);
  return out;
}

// Ankerpunkte (Prozent der Filzfläche) der Gegner, im Uhrzeigersinn von links über oben nach rechts.
const ANCHORS = {
  portrait: {
    3: [[13, 37], [87, 37]],
    4: [[13, 38], [50, 16], [87, 38]],
    5: [[12, 39], [33, 18], [67, 18], [88, 39]],
    6: [[12, 42], [19, 20], [50, 13.5], [81, 20], [88, 42]],
  },
  landscape: {
    3: [[10, 40], [90, 40]],
    4: [[10, 40], [50, 19], [90, 40]],
    5: [[10, 42], [32, 20], [68, 20], [90, 42]],
    6: [[10, 44], [27, 22], [50, 19.5], [73, 22], [90, 44]],
  },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Mittelpunkte (px) der Gegner-Felder (Index = relativer Platz − 1), in der Breite eingeklemmt.
export function placeSeats(n, portrait, W, H, bw, bh) {
  const list = ANCHORS[portrait ? 'portrait' : 'landscape'][n];
  return list.map(([x, y]) => ({ x: clamp((x / 100) * W, bw / 2 + 2, W - bw / 2 - 2), y: Math.max((y / 100) * H, bh / 2 + (portrait ? 48 : 42)) }));
}

// Mittelpunkte (px) der Stichplätze, Index = relativer Platz (0 = ich): auf einer Ellipse um die Tischmitte,
// in Richtung des jeweiligen Platzes; überdeckt eine Karte ein Platz-Feld, rückt sie zur Mitte.
// Stichkarten dürfen sich wie ein echter Stapel leicht überdecken.
export function placeSlots(n, portrait, W, H, cw = 48, ch = 67, bw = portrait ? 84 : 132, bh = portrait ? 124 : 66) {
  const seats = placeSeats(n, portrait, W, H, bw, bh).map((p) => ({ x: p.x - bw / 2, y: p.y - bh / 2, w: bw, h: bh }));
  const cx = W / 2;
  const cy = portrait ? H * 0.485 : H * 0.46;
  const rx = portrait ? Math.min(W * 0.24, cw * 1.7) : Math.min(W * 0.26, cw * 4.2);
  const ry = portrait ? Math.min(H * 0.13, ch * 1.3) : Math.min(H * 0.2, ch * 1.05);
  const pts = [{ x: cx, y: cy + ry * (portrait ? 1 : 0.62) }];
  for (let i = 1; i < n; i++) {
    // gleichmäßig verteilt von links (165°) über oben nach rechts (15°)
    const a = ((165 - ((i - 1) * 150) / Math.max(1, n - 2)) * Math.PI) / 180;
    const p = { x: cx + rx * Math.cos(a), y: cy - ry * Math.sin(a) };
    const box = () => ({ x: p.x - cw / 2, y: p.y - ch / 2, w: cw, h: ch });
    for (let k = 0; k < 80 && seats.some((b) => overlaps(b, box())); k++) {
      const dx = cx - p.x; const dy = cy - p.y; const d = Math.hypot(dx, dy) || 1;
      p.x += (2 * dx) / d; p.y += (2 * dy) / d;
    }
    pts.push(p);
  }
  return pts;
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
