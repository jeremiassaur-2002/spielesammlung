// Der gemeinsame Spieltisch, aber bis zu fünf Mitspieler sitzen in der oberen Hälfte: Unten liegen die Kartenpaare.
import { Tisch, rimPoint, seatBox, tableGeo } from '../ui/tisch.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Mittelpunkte der Mitspieler, Index 0 = Platz nach mir, gleichmäßig entlang des Randes und ohne Überdeckung.
export function topPoints(others, W, H) {
  const { w, h } = seatBox(others, W, H);
  if (others === 1) return [{ x: W / 2, y: h / 2 + 1 }];
  const g = tableGeo(W, H, h);
  const from = others > 3 && H < 400 ? 0.97 : 1.07; // Anfang links in π, Ende spiegelbildlich rechts. Auf niedrigen Tischen rücken viele tiefer.
  const N = 400; const pts = []; let sum = 0; let last = null;
  for (let i = 0; i <= N; i++) {
    const [x, y] = rimPoint((from + ((3 - 2 * from) * i) / N) * Math.PI, g.rx, g.ry, g.cx, g.cy);
    const p = { x: clamp(x, w / 2 + 1, W - w / 2 - 1), y: clamp(y, h / 2 + 1, H - h / 2 - 1) };
    if (last) sum += Math.max(Math.abs(p.x - last.x) / w, Math.abs(p.y - last.y) / h);
    pts.push({ ...p, d: sum }); last = p;
  }
  return Array.from({ length: others }, (_, i) => { const d = (sum * i) / (others - 1); const p = pts.find((q) => q.d >= d - 1e-9) || pts[N]; return { x: p.x, y: p.y }; });
}

export class TopTisch extends Tisch {
  update(x) {
    const n = x.seats.length - (x.me === null ? 0 : 1);
    this.fans = n < 6 ? x.seats.map((s) => s.cards) : null; // Zuschauer sehen sechs Plätze, die verteilt der Tisch selbst.
    super.update(this.fans ? { ...x, seats: x.seats.map((s) => ({ ...s, cards: 0 })) } : x);
  }
  draw() {
    const W = this.el.clientWidth; const H = this.el.clientHeight;
    super.draw();
    if (!this.x || !W || !H || !this.fans) return;
    const n = this.x.seats.length; const me = this.x.me;
    const order = me === null ? this.fans.map((_, i) => i) : Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n);
    const { small, w, h } = seatBox(order.length, W, H);
    const pts = topPoints(order.length, W, H);
    this.spots = new Map(order.map((s, i) => [s, pts[i]]));
    order.forEach((_, i) => { const el = this.box.children[i]; el.style.left = pts[i].x - w / 2 + 'px'; el.style.top = pts[i].y - h / 2 + 'px'; });
    this.svg.insertAdjacentHTML('beforeend', order.map((s, i) => this.fan(this.fans[s], pts[i], tableGeo(W, H, h), small ? 0.62 : 0.9)).join(''));
  }
}
