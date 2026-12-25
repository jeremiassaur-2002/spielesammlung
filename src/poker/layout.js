// Wo Topf, Tischkarten und Einsätze liegen: so groß wie möglich, ohne einen Platz zu verdecken.
const RATIO = 1.44; const GAP = 5; const POT = 74;

// geo: Tisch aus tableGeo(), boxes: Kästchen der Mitspieler { x0, x1, y0, y1 } samt Einsatz darunter, max: größte Kartenbreite.
export function place(W, H, geo, boxes, max = 62) {
  const cx = W / 2; const betY = H - 46; const bottom = betY - 16; // eigener Einsatz unten
  const free = (w, y0, y1) => boxes.every((b) => b.x1 + 4 <= cx - w / 2 || b.x0 - 4 >= cx + w / 2 || b.y1 + 2 <= y0 || b.y0 - 2 >= y1);
  // Die Ecken dürfen höchstens ein Stück über den Rand des Tischs ragen.
  const inside = (w, y) => w / 2 <= geo.rx - 22 && (w / 2 / geo.rx) ** 2.7 + (Math.abs(y - geo.cy) / geo.ry) ** 2.7 <= 1.12;
  const find = (cw, rows) => {
    const w = rows === 1 ? cw * 5 + GAP * 4 : cw * 3 + GAP * 2; const h = rows * cw * RATIO + (rows - 1) * GAP; const pot = Math.min(150, Math.max(124, w));
    const ok = [];
    for (let y = 4; y + POT + h <= bottom; y += 4) if (inside(w, y + POT) && inside(w, y + POT + h) && inside(70, y + 6) && free(pot, y, y + POT) && free(w, y + POT, y + POT + h)) ok.push(y);
    if (!ok.length) return null;
    const mid = geo.cy - (POT + h) / 2; // möglichst in der Mitte des Tischs
    const y = ok.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));
    let tw = pot; while (tw < W - 70 && free(tw + 8, y, y + POT)) tw += 8; // so breit darf Text über den Karten sein
    return { cw, rows, w, h, y: y + POT, pot: { y, h: POT, w: Math.min(tw, 300) }, bet: { y: betY } };
  };
  const scan = (from, to, rows) => { for (let cw = from; cw >= to; cw -= 2) { const r = find(cw, rows); if (r) return r; } return null; };
  return scan(max, 46, 1) || scan(max, 36, 2) || scan(44, 22, 1) || scan(34, 20, 2) || { cw: 26, rows: 1, w: 150, h: 37, y: H * 0.55, pot: { y: Math.max(0, H * 0.55 - POT), h: POT, w: 130 }, bet: { y: betY } };
}
// Linke obere Ecke der Karte i.
export function cardAt(L, i, W) {
  const row = L.rows === 2 && i > 2 ? 1 : 0; const k = L.rows === 1 ? 5 : row ? 2 : 3; const j = row ? i - 3 : i;
  return { x: W / 2 - (k * L.cw + (k - 1) * GAP) / 2 + j * (L.cw + GAP), y: L.y + row * (L.cw * RATIO + GAP) };
}

// Kästchen der Mitspieler. points: Mitten aus seatPoints(), seat: { w, h, small } aus seatBox(). Ab fünf Mitspielern schmaler.
export function seatBoxes(points, { w, h, small }, W, full) {
  const pw = full ? Math.min(w, 88) : w;
  return points.map((p) => {
    const side = Math.abs(p.x - W / 2) < w * 0.9 ? 0 : p.x < W / 2 ? -1 : 1;
    const x0 = side < 0 ? p.x - w / 2 : side ? p.x + w / 2 - pw : p.x - pw / 2; const y1 = p.y + h / 2;
    return { side, x0, x1: x0 + pw, y0: y1 - (small ? 40 : full ? 92 : 114), y1: y1 + 20, bet: { x: x0 + pw / 2, y: y1 + 8 }, tile: { x: x0 + pw / 2, y: y1 - h - 15 } };
  });
}
