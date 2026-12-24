// Spieltisch für Kartenspiele: abgerundeter Tisch, die Mitspieler sitzen am Rand, man selbst sitzt unten bei seinen
// Karten. Gespielt wird im Uhrzeigersinn: Der nächste Platz sitzt links unten.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r1 = (x) => Math.round(x * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Punkt auf dem Tischrand (Superellipse), t im Bogenmaß: 0 rechts, π/2 unten, π links, 3π/2 oben.
export function rimPoint(t, rx, ry, cx, cy, n = 2.7) {
  const c = Math.cos(t); const s = Math.sin(t);
  return [cx + Math.sign(c) * Math.abs(c) ** (2 / n) * rx, cy + Math.sign(s) * Math.abs(s) ** (2 / n) * ry];
}
export const rimPath = (rx, ry, cx, cy) => 'M' + Array.from({ length: 96 }, (_, i) => rimPoint((i / 48) * Math.PI, rx, ry, cx, cy).map(r1).join(' ')).join('L') + 'Z';

// Maße eines Platzes: ab 8 Mitspielern kleiner und ohne Kopf.
export function seatBox(others, W, H) {
  const small = others > 7 || H < 330;
  const w = small ? clamp(W / 5.2, 62, 104) : clamp(W / 3.7, 86, 118);
  return { small, w, h: small ? 40 : 92 };
}

// Mittelpunkte der Mitspieler, Index 0 = Platz nach mir. Sie verteilen sich gleichmäßig entlang des Randes, gemessen in
// Kästchen, damit sich keine überdecken.
// top: Alle sitzen in der oberen Hälfte, unten bleibt Platz für Karten in der Tischmitte.
export function seatPoints(others, W, H, showMe = false, top = false) {
  if (!others) return [];
  const { w, h } = seatBox(others, W, H);
  const g = tableGeo(W, H, h);
  const from = top && others < 6 ? (others > 3 && H < 400 ? 0.97 : 1.07) : others > 9 ? (showMe ? 0.66 : 0.60) : others > 5 ? 0.78 : others > 2 ? 0.92 : 1.0; // Anfang links, in π; Ende spiegelbildlich rechts
  const N = 400; const pts = []; let sum = 0; let last = null;
  for (let i = 0; i <= N; i++) {
    const t = (from + ((3 - 2 * from) * i) / N) * Math.PI;
    const [x, y] = rimPoint(t, g.rx, g.ry, g.cx, g.cy);
    const p = { x: clamp(x, w / 2 + 1, W - w / 2 - 1), y: clamp(y, h / 2 + 1, H - h / 2 - 1) };
    if (last) sum += Math.max(Math.abs(p.x - last.x) / w, Math.abs(p.y - last.y) / h);
    pts.push({ ...p, d: sum }); last = p;
  }
  if (others === 1) return [{ x: W / 2, y: h / 2 + 1 }];
  return Array.from({ length: others }, (_, i) => { const d = (sum * i) / (others - 1); const p = pts.find((q) => q.d >= d - 1e-9) || pts[N]; return { x: p.x, y: p.y }; });
}

// Lage des Tisches im Feld W × H.
export function tableGeo(W, H, h = 92) {
  const top = Math.min(h * 0.62, H * 0.2);
  const rx = Math.min(W / 2 - 14, 420);
  return { cx: W / 2, cy: (top + H - 12) / 2, rx, ry: (H - 12 - top) / 2 };
}

const COLORS = ['#1d4fc4', '#ffd02e', '#e2553f', '#ff9a3c', '#3fa56b', '#8a5fd3', '#24a3b5', '#d46a9f'];
// Runder Kopf mit Anfangsbuchstabe. on: Inhalt darüber, z. B. ein Hut (Nullpunkt = Scheitel).
export function headSVG(name, i = 0, { hat = '', ink = '#1c110d' } = {}) {
  const c = COLORS[i % COLORS.length];
  return `<svg class="tb-head" viewBox="-52 -48 104 76" aria-hidden="true"><circle r="25" fill="${c}" stroke="${ink}" stroke-width="3"/><text y="9.5" text-anchor="middle" font-family="Lilita One, Alegreya Sans, sans-serif" font-size="27" fill="${['#ffd02e', '#ff9a3c'].includes(c) ? ink : '#fff'}">${esc([...String(name).trim() || '?'][0].toUpperCase())}</text>${hat ? `<g transform="translate(0 -20)">${hat}</g>` : ''}</svg>`;
}

const THEME = { rim: '#5a3a22', felt: '#1d5a3c', line: '#3f8a63', plate: '#241409', ink: '#fff', onPlate: '#ffd43a', onInk: '#241409' };

// const t = new Tisch(el, { theme, onSeat }); t.update({ seats, me, center }); t.stop();
// seats: alle Plätze in Sitzordnung: { name, lines?: [Text], head?: SVG, cards?: Zahl, on?: ist dran, dim?: abwesend, tag? }
// me: eigener Platz (null = Zuschauer, dann sitzt Platz 0 unten in der Reihe mit den anderen oben).
// showMe: auch den eigenen Platz unten zeigen (sonst liegt dort die Hand).
// top: Mitspieler nur in der oberen Hälfte (bis 5 Mitspieler).
// center: HTML für die Tischmitte (Text von anderen vorher maskieren) oder ein Element.
export class Tisch {
  constructor(el, { theme = {}, back = '', onSeat = null } = {}) {
    this.el = el; this.theme = { ...THEME, ...theme }; this.back = back;
    el.classList.add('tb');
    for (const [k, v] of Object.entries(this.theme)) el.style.setProperty('--tb-' + k, v);
    el.innerHTML = '<svg class="tb-table" aria-hidden="true"></svg><div class="tb-center"></div><div class="tb-seats"></div>';
    [this.svg, this.mid, this.box] = el.children;
    if (onSeat) this.box.addEventListener('click', (e) => { const b = e.target.closest('[data-seat]'); if (b) onSeat(Number(b.dataset.seat)); });
    this.tap = !!onSeat;
    this.obs = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.draw());
    if (this.obs) this.obs.observe(el);
  }
  update(x) { this.x = x; this.draw(); }
  // Mittelpunkt eines Platzes im Tischfeld (px), für fliegende Karten. Eigener Platz: unten Mitte.
  spot(seat) { return (this.spots && this.spots.get(seat)) || { x: this.el.clientWidth / 2, y: this.el.clientHeight }; }
  draw() {
    const W = this.el.clientWidth; const H = this.el.clientHeight;
    if (!this.x || !W || !H) return;
    const { seats, me = 0, center = '', showMe = false, top = false } = this.x;
    const n = seats.length;
    const order = me === null ? seats.map((_, i) => i) : Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n);
    const { small, w, h } = seatBox(order.length, W, H);
    const g = tableGeo(W, H, h);
    const path = (d) => rimPath(g.rx - d, g.ry - d, g.cx, g.cy);
    const pts = seatPoints(order.length, W, H, showMe && me !== null, top);
    if (showMe && me !== null) { order.push(me); pts.push({ x: W / 2, y: H - h / 2 - 1 }); }
    this.spots = new Map(order.map((s, i) => [s, pts[i]]));
    const fans = order.map((s, i) => this.fan(seats[s].cards, pts[i], g, small ? 0.62 : 0.9)).join('');
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.svg.innerHTML = `<path d="${rimPath(g.rx, g.ry, g.cx, g.cy + 9)}" fill="rgba(0,0,0,.24)"/><path d="${path(0)}" fill="${this.theme.rim}"/><path d="${path(11)}" fill="${this.theme.felt}"/><path d="${path(19)}" fill="none" stroke="${this.theme.line}" stroke-width="2.5"/>${fans}`;
    const pad = small ? w * 0.95 : w * 0.8;
    Object.assign(this.mid.style, { left: pad + 'px', right: pad + 'px', top: (n - 1 !== 2 ? h + 14 : 34) + 'px', bottom: (showMe ? h + 8 : 26) + 'px' });
    if (typeof center === 'string') { if (this.midHTML !== center) this.mid.innerHTML = center; this.midHTML = center; } else if (this.mid.firstChild !== center) { this.mid.replaceChildren(center); this.midHTML = null; }
    this.box.innerHTML = order.map((s, i) => {
      const p = seats[s]; const tag = this.tap ? 'button type="button"' : 'div';
      return `<${tag} class="tb-seat${small ? ' small' : ''}${p.on ? ' on' : ''}${p.dim ? ' dim' : ''}" data-seat="${s}" style="left:${r1(pts[i].x - w / 2)}px;top:${r1(pts[i].y - h / 2)}px;width:${r1(w)}px;height:${h}px">${small ? '' : p.head || headSVG(p.name, s)}<span class="tb-plate"><b>${esc(p.name)}</b>${(p.lines || []).slice(0, small ? 1 : 2).map((l) => `<small>${esc(l)}</small>`).join('')}</span></${this.tap ? 'button' : 'div'}>`;
    }).join('');
  }
  // Kleiner Fächer verdeckter Karten zwischen Platz und Tischmitte.
  fan(k, p, g, scale) {
    if (!k || !this.back) return '';
    const m = Math.min(k, 6);
    const a = Math.atan2(g.cy - p.y, g.cx - p.x);
    const dist = Math.abs(Math.cos(a)) * 66 + Math.abs(Math.sin(a)) * 62;
    const x = p.x + Math.cos(a) * dist; const y = p.y + Math.sin(a) * dist;
    return `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${r1((a * 180) / Math.PI + 90)}) scale(${scale})">${Array.from({ length: m }, (_, i) => { const o = i - (m - 1) / 2; return `<g transform="translate(${r1(o * 7)} ${r1(Math.abs(o) * 1.2)}) rotate(${r1(o * 5)}) scale(.38)">${this.back}</g>`; }).join('')}</g>`;
  }
  stop() { if (this.obs) this.obs.disconnect(); }
}
