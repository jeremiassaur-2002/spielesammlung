// Wohin auf dem Tisch: die drei Karten des Stichs, der Skat und das Schild darunter. Nur Rechnen, damit es sich testen lässt.
import { seatBox, seatPoints, tableGeo } from '../ui/tisch.js';

export const CH = 1.43; // Höhe einer Karte je Breite
// Plätze im Stich, in Kartenbreiten um die Mitte. Wer mitspielt: der Nächste liegt links, der andere rechts, man selbst
// vorn. Wer zuschaut: im Uhrzeigersinn links, oben, rechts.
const MIT = [{ x: -0.54, y: -0.28, a: -8, z: 1 }, { x: 0.54, y: -0.28, a: 8, z: 2 }, { x: 0, y: 0.3, a: -1, z: 3 }];
const ZU = [{ x: -0.62, y: 0.16, a: -9, z: 2 }, { x: 0, y: -0.24, a: 0, z: 1 }, { x: 0.62, y: 0.16, a: 9, z: 3 }];
export const slots = (spielt) => (spielt ? MIT : ZU);

// Plätze am Rand. Zu dritt sitzen die beiden anderen oben links und rechts, damit in der Mitte Platz für den Stich ist.
export function plaetze(others, W, H) {
  if (others !== 2) return seatPoints(others, W, H);
  const { w, h } = seatBox(others, W, H); const g = tableGeo(W, H, h);
  const x = Math.max(w / 2 + 1, g.cx - g.rx * 0.82); const y = Math.min(h / 2 + 26, H / 2);
  return [{ x, y }, { x: W - x, y }];
}

const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// others: so viele Schilder stehen am Rand. Liefert Maße in px, stock/tag jeweils Mittelpunkte.
export function place(W, H, others, spielt) {
  const box = seatBox(others, W, H); const g = tableGeo(W, H, box.h);
  // Der leere Rand über dem Kopf zählt nicht als belegt.
  const seats = plaetze(others, W, H).map((p) => ({ x0: p.x - box.w / 2, x1: p.x + box.w / 2, y0: p.y - box.h / 2, y1: p.y + box.h / 2 }));
  const S = slots(spielt); const cx = W / 2; const rim = 20;
  const span = [Math.min(...S.map((s) => s.y)) - CH / 2 - 0.05, Math.max(...S.map((s) => s.y)) + CH / 2 + 0.05];
  const mid = seats.filter((s) => s.x0 < cx + 36 && s.x1 > cx - 36 && s.y0 < H / 2);
  const top = Math.max(g.cy - g.ry + rim, ...mid.map((s) => s.y1 + 6)); const tag = H < 260 ? 26 : 34;
  const unten = seats.filter((s) => s.x0 < cx + 72 && s.x1 > cx - 72 && s.y0 > H / 2); const bottom = Math.min(g.cy + g.ry - rim, ...unten.map((s) => s.y0 - 10));
  const fit = (stock, t, cw) => {
    const y0 = top + stock; const y1 = bottom - t; const h = (span[1] - span[0]) * cw;
    if (h > y1 - y0) return null;
    const y = y0 + (y1 - y0 - h) / 2 - span[0] * cw;
    const at = S.map((s) => ({ x: cx + s.x * cw, y: y + s.y * cw, a: s.a, z: s.z }));
    const ok = at.every((c) => !seats.some((b) => hit(b, { x0: c.x - cw / 2, x1: c.x + cw / 2, y0: c.y - (cw * CH) / 2, y1: c.y + (cw * CH) / 2 })));
    return ok ? { cw, at, y } : null;
  };
  const best = (stock, t, min) => { for (let cw = Math.min(92, W * 0.235); cw >= min; cw -= 1) { const r = fit(stock, t, cw); if (r) return r; } return null; };
  const st = 78;
  const r = best(st, tag, 62) || best(0, tag, 34) || best(0, 0, 20) || { cw: 30, at: S.map((s) => ({ x: cx + s.x * 30, y: g.cy + s.y * 30, a: s.a, z: s.z })), y: g.cy };
  const klein = !best(st, tag, 62); const stock = klein ? null : { x: cx, y: top + 28, w: 38 };
  // Kleine Fächer verdeckter Karten nur dort, wo sie weder unter dem Stich noch unter dem Skat liegen (Abstand wie in tisch.js).
  const frei = [...r.at.map((c) => ({ x0: c.x - r.cw / 2, x1: c.x + r.cw / 2, y0: c.y - (r.cw * CH) / 2, y1: c.y + (r.cw * CH) / 2 })), ...(stock ? [{ x0: cx - 34, x1: cx + 34, y0: top, y1: top + st }] : [])];
  const faecher = seats.map((s) => {
    const x = (s.x0 + s.x1) / 2; const y = (s.y0 + s.y1) / 2; const a = Math.atan2(g.cy - y, g.cx - x); const d = Math.abs(Math.cos(a)) * 66 + Math.abs(Math.sin(a)) * 62;
    const f = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d }; const e = box.small ? 14 : 22;
    return !frei.some((b) => hit(b, { x0: f.x - e, x1: f.x + e, y0: f.y - e, y1: f.y + e }));
  });
  return { box, seats, cx, faecher, cw: r.cw, at: r.at, tagY: bottom - tag / 2 + 4, tagH: tag, top, bottom, stock, mitte: { x: cx, y: (top + bottom - tag) / 2, w: Math.min(76, (bottom - top - tag) / 1.9, W * 0.2) } };
}
