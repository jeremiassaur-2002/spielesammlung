// Wo die Häuser stehen: Reihen am Hang, das eigene Haus unten in der Mitte, die anderen im Uhrzeigersinn drum herum.
export const HOUSE = { w: 84, h: 96 }; // Zeichenfläche eines Hauses
export const LABEL = 25; // Namensschild darunter, in Pixeln
const GAP = 9;

// Ergebnis: { s: Maßstab, slots: [{ x, y }] } mit Mitte und Unterkante der Häuser (ohne Schild). slots[0] gehört mir (own)
// oder dem ersten Platz, danach geht es links herum weiter.
export function layout(n, W, H, own = true) {
  let best = null; const cap = Math.min(1.7, Math.max(1.15, W / 430)); // größte Häuser
  for (let rows = 1; rows <= Math.min(5, n); rows++) {
    const cols = Math.ceil(n / rows);
    const s = Math.min(cap, (W - 12) / cols / (HOUSE.w + 4), (H - 6) / rows / HOUSE.h - (LABEL + GAP) / HOUSE.h);
    // Breite Namensschilder sind wichtiger als etwas größere Häuser.
    const score = s * Math.min(1, (W - 12) / cols / 72) * (1 - 0.05 * rows);
    if (!best || score > best.score + 0.001) best = { s, rows, score };
  }
  const { rows } = best; const s = Math.max(0.3, best.s);
  const counts = Array.from({ length: rows }, (_, r) => Math.floor(n / rows) + (r >= rows - (n % rows) ? 1 : 0));
  const pitch = HOUSE.h * s + LABEL + GAP; const max = Math.max(...counts); const cell = Math.min((W - 12) / max, 128 * Math.max(s, 0.8));
  const slack = Math.max(0, H - 6 - rows * pitch); const extra = Math.min(slack / rows, 26);
  const all = [];
  counts.forEach((k, r) => {
    const base = H - 3 - LABEL - (rows - 1 - r) * (pitch + extra);
    for (let i = 0; i < k; i++) {
      const d = k > 1 ? Math.abs(i - (k - 1) / 2) / ((k - 1) / 2) : 0;
      all.push({ x: W / 2 + (i - (k - 1) / 2) * cell, y: base - (1 - d) * Math.min(extra, 12), r });
    }
  });
  // Startplatz: unterste Reihe, Mitte.
  const last = all.filter((p) => p.r === rows - 1); const mine = last[Math.floor(last.length / 2)];
  const rest = all.filter((p) => p !== mine);
  const cx = all.reduce((a, p) => a + p.x, 0) / all.length; const cy = all.reduce((a, p) => a + p.y, 0) / all.length;
  const turn = (p) => { let a = Math.atan2(cx - p.x, p.y - cy); if (a < 0) a += Math.PI * 2; if (p.r === rows - 1 && p.x < mine.x) a = Math.min(a, 1.2 * (mine.x - p.x) / W); else if (p.r === rows - 1) a = Math.max(a, Math.PI * 2 - 1.2 * (p.x - mine.x) / W); return a; };
  rest.sort((a, b) => turn(a) - turn(b));
  return { s, w: HOUSE.w * s, h: HOUSE.h * s, cell, slots: [mine, ...rest].map(({ x, y }) => ({ x, y })), own };
}

// Reihenfolge der Plätze ab dem eigenen im Uhrzeigersinn, ohne den Erzähler.
export function seatOrder(n, me, teller) {
  const from = me === null || me === teller ? 0 : me;
  return Array.from({ length: n }, (_, i) => (from + i) % n).filter((i) => i !== teller);
}
