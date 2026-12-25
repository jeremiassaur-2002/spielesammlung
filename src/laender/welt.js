// Die Weltkarte: verschieben, vergrößern, antippen. Zeichnet nur, was man ihr sagt.
import { AREAS, ZONES, LINES, W, H, idOf } from './plan.js';
import { INK, side } from './farben.js';

const r1 = (x) => Math.round(x * 10) / 10;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const NS = 'http://www.w3.org/2000/svg';
const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const K_FLAG = 0.33; // ab diesem Maßstab Fahnen statt Punkte
const K_NAME = 0.41; // ab hier mit Namen
const K_MAX = 1.5;
// Zeichen für Gebiete, die für den eigenen Auftrag zählen, und für Gebiete, die jemand gerade halten muss
const STAR = '<path d="M0-6.500 1.900-2.100 6.500-1.900 2.900 1.100 4.200 5.700 0 3 -4.200 5.700-2.900 1.100-6.500-1.900-1.900-2.100Z" fill="#0c2c47"/>';
const SIGN = { stroeme: '<path d="M-6-2.500q1.500-2.500 3 0t3 0 3 0 3 0M-6 2.500q1.500-2.500 3 0t3 0 3 0 3 0" fill="none" stroke="#0c2c47" stroke-width="2" stroke-linecap="round"/>', gipfel: '<path d="M-6.500 4.500-1.500-5 1.500 0 3-2 6.500 4.500Z" fill="#0c2c47"/>' };
const ALARM = '<path d="M0-5.500V1" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cy="5" r="1.800" fill="#fff"/>';

export const landHTML = () => ZONES.map((z) => `<g class="rim">${z.areas.map((a) => `<path d="${AREAS[a].d}"/>`).join('')}</g><g class="in">${z.areas.map((a) => `<path data-a="${a}" d="${AREAS[a].d}"/>`).join('')}</g>`).join('');
const waysHTML = () => `<g class="ways">${LINES.map((l) => `<path d="M${l.map((p) => p.join(' ')).join('L')}"/>`).join('')}</g>`;
const CLOUD = '<path class="fog" d="M-20 10a9 9 0 0 1 1-18 12 12 0 0 1 22-5 10 10 0 0 1 16 8 8 8 0 0 1 0 15Z"/>';

export class Welt {
  constructor(el, { onTap = () => {}, onMove = () => {} } = {}) {
    Object.assign(this, { el, onTap, onMove });
    this.cam = { x: W / 2, y: H / 2, k: 0.45 }; this.size = { w: 0, h: 0 };
    this.touch = 0; this.state = null; this.fresh = true; this.ptr = new Map(); this.fills = [];
    el.innerHTML = `<svg class="lm" role="group" aria-label="Weltkarte"><g class="cam">${landHTML()}${waysHTML()}</g><g class="zl">${ZONES.map((z) => `<text data-z="${z.id}">${z.name} +${z.bonus}</text>`).join('')}</g><g class="arw"></g><g class="pins">${AREAS.map((a) => `<g class="pin" data-a="${a.id}" role="button" tabindex="0"><circle class="hit" r="22" cy="-4"/><g class="body"></g></g>`).join('')}</g></svg>`;
    this.svg = el.firstElementChild;
    const q = (s) => this.svg.querySelector(s);
    this.camG = q('.cam'); this.arrowG = q('.arw'); this.zl = [...this.svg.querySelectorAll('.zl text')];
    this.paths = []; for (const p of this.svg.querySelectorAll('.in path')) this.paths[p.dataset.a] = p;
    this.pins = [...this.svg.querySelectorAll('.pin')];
    this.html = [];
    this.bind();
    this.ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.resize());
    if (this.ro) this.ro.observe(el);
    this.resize();
  }
  stop() { if (this.ro) this.ro.disconnect(); cancelAnimationFrame(this.raf); this.dead = true; }

  // ---------- Ausschnitt ----------
  resize() {
    const w = this.el.clientWidth; const h = this.el.clientHeight;
    if (!w || !h || (w === this.size.w && h === this.size.h)) return;
    const wide = typeof innerWidth === 'undefined' ? w > h : innerWidth > innerHeight; // wie die Anordnung in laender.css
    this.size = { w, h }; this.wide = wide;
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.min = Math.min(w / W, h / H);
    // Quer passt die ganze Welt ins Bild, hochkant ein Ausschnitt.
    if (this.fresh || this.whole) { this.home(); } else this.place();
  }
  home() {
    const { w } = this.size; this.whole = this.wide;
    this.cam = this.wide ? { x: W / 2, y: H / 2, k: this.min } : { x: this.cam.x, y: this.cam.y, k: clamp(w / 860, 0.42, 0.62) };
    this.fresh = false; this.place();
  }
  fix(c) {
    const { w, h } = this.size; const k = clamp(c.k, this.min || 0.1, K_MAX);
    const hw = w / 2 / k; const hh = h / 2 / k;
    return { k, x: hw * 2 >= W ? W / 2 : clamp(c.x, hw, W - hw), y: hh * 2 >= H ? H / 2 : clamp(c.y, hh, H - hh) };
  }
  toScreen(x, y) { const { w, h } = this.size; const { cam } = this; return [(x - cam.x) * cam.k + w / 2, (y - cam.y) * cam.k + h / 2]; }
  toWorld(x, y) { const { w, h } = this.size; const { cam } = this; return [(x - w / 2) / cam.k + cam.x, (y - h / 2) / cam.k + cam.y]; }
  // Alles an seinen Platz im aktuellen Ausschnitt
  place() {
    if (!this.size.w || this.dead) return;
    this.cam = this.fix(this.cam);
    const { x, y, k } = this.cam; const { w, h } = this.size;
    this.camG.setAttribute('transform', `translate(${r1(w / 2 - x * k)} ${r1(h / 2 - y * k)}) scale(${k.toFixed(4)})`);
    const mode = k >= K_NAME ? 'name' : k >= K_FLAG ? 'flag' : 'dot';
    if (mode !== this.mode) { this.mode = mode; this.el.dataset.mode = mode; this.html = []; if (this.state) this.drawPins(); }
    const s = mode === 'dot' ? clamp(k / 0.235, 0.85, 1.2) : clamp(k / 0.47, 0.8, 1.35);
    AREAS.forEach((a, i) => { const [px, py] = this.toScreen(...a.pin); this.pins[i].setAttribute('transform', `translate(${r1(px)} ${r1(py)}) scale(${s.toFixed(3)})`); });
    ZONES.forEach((z, i) => { const [px, py] = this.toScreen(...z.spot); this.zl[i].setAttribute('x', r1(px)); this.zl[i].setAttribute('y', r1(py)); });
    this.drawArrow();
    this.onMove({ x: x - w / 2 / k, y: y - h / 2 / k, w: w / k, h: h / k });
  }
  glide(to, ms = 380) {
    cancelAnimationFrame(this.raf);
    const goal = this.fix(to); const from = { ...this.cam };
    if (calm() || document.hidden) { this.cam = goal; this.place(); return; }
    const t0 = performance.now();
    const step = (t) => {
      if (this.dead) return;
      const f = clamp((t - t0) / ms, 0, 1); const e = f < 0.5 ? 2 * f * f : 1 - (2 - 2 * f) ** 2 / 2;
      this.cam = { x: from.x + (goal.x - from.x) * e, y: from.y + (goal.y - from.y) * e, k: from.k + (goal.k - from.k) * e };
      this.place();
      if (f < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  // Zeigt diese Gebiete, wenn sie nicht schon gut zu sehen sind. Wer gerade selbst schiebt, wird nicht gestört.
  show(ids, force = false) {
    if (!ids.length || !this.size.w || (!force && performance.now() - this.touch < 5000)) return;
    const pts = ids.map((a) => AREAS[a].pin); const { w, h } = this.size;
    const pad = Math.min(54, w * 0.14, h * 0.2);
    const seen = pts.every(([x, y]) => { const [px, py] = this.toScreen(x, y); return px > pad && px < w - pad && py > pad && py < h - pad * 0.8; });
    if (seen || (this.wide && this.cam.k <= this.min * 1.02)) return;
    const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
    const fit = Math.min((w - pad * 2) / Math.max(1, x1 - x0), (h - pad * 2) / Math.max(1, y1 - y0));
    const best = this.wide ? this.cam.k : clamp(w / 860, 0.42, 0.62);
    this.glide({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(fit, Math.max(best, Math.min(this.cam.k, best * 1.3))) });
  }
  center(x, y) { this.touch = performance.now(); this.whole = false; cancelAnimationFrame(this.raf); this.cam = { ...this.cam, x, y }; this.place(); }
  zoom(f, sx = this.size.w / 2, sy = this.size.h / 2) {
    const [wx, wy] = this.toWorld(sx, sy); const k = clamp(this.cam.k * f, this.min, K_MAX);
    this.cam = { k, x: wx - (sx - this.size.w / 2) / k, y: wy - (sy - this.size.h / 2) / k };
    this.whole = this.wide && k <= this.min * 1.01; this.touch = performance.now(); this.place();
  }

  // ---------- Finger und Maus ----------
  bind() {
    const s = this.svg; const at = (e) => { const b = s.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    s.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      cancelAnimationFrame(this.raf);
      this.ptr.set(e.pointerId, at(e));
      if (this.ptr.size === 1) this.tap = { x: at(e)[0], y: at(e)[1], t: performance.now(), el: e.target }; else this.tap = null;
      try { s.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
    });
    s.addEventListener('pointermove', (e) => {
      const old = this.ptr.get(e.pointerId); if (!old) return;
      const p = at(e);
      if (this.tap && Math.hypot(p[0] - this.tap.x, p[1] - this.tap.y) < 9) return;
      this.tap = null; this.touch = performance.now();
      if (this.ptr.size === 1) { this.cam = { ...this.cam, x: this.cam.x - (p[0] - old[0]) / this.cam.k, y: this.cam.y - (p[1] - old[1]) / this.cam.k }; this.whole = false; }
      else {
        const o = [...this.ptr].find(([id]) => id !== e.pointerId)[1];
        const a = Math.hypot(old[0] - o[0], old[1] - o[1]); const b = Math.hypot(p[0] - o[0], p[1] - o[1]);
        const mx = (old[0] + o[0]) / 2; const my = (old[1] + o[1]) / 2;
        this.cam = { ...this.cam, x: this.cam.x - ((p[0] - old[0]) / 2) / this.cam.k, y: this.cam.y - ((p[1] - old[1]) / 2) / this.cam.k };
        if (a > 8 && b > 8) this.zoom(b / a, mx, my);
      }
      this.ptr.set(e.pointerId, p); this.queue();
    });
    const up = (e) => {
      const t = this.tap; this.ptr.delete(e.pointerId);
      if (e.type === 'pointerup' && t && performance.now() - t.t < 700) { const a = this.hit(t.x, t.y, t.el); if (a !== null) this.onTap(a); }
      this.tap = null;
    };
    s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
    s.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = at(e); this.zoom(Math.exp(-clamp(e.deltaY, -120, 120) / 400), x, y); }, { passive: false });
    s.addEventListener('keydown', (e) => { const g = e.target.closest('.pin'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.onTap(Number(g.dataset.a)); } });
    s.addEventListener('focusin', (e) => { const g = e.target.closest('.pin'); if (g && g.matches(':focus-visible')) this.show([Number(g.dataset.a)], true); });
  }
  queue() { if (this.wait) return; this.wait = requestAnimationFrame(() => { this.wait = 0; this.place(); }); }
  // Welches Gebiet ist gemeint? Erst eine Fahne genau unter dem Finger, dann die Fläche, dann die nächste Fahne.
  hit(x, y, el) {
    let best = null; let d = 1e9;
    for (const a of AREAS) { const [px, py] = this.toScreen(...a.pin); const q = Math.hypot(px + (this.mode === 'dot' ? 0 : 3) - x, py - (this.mode === 'dot' ? 0 : 6) - y); if (q < d) { d = q; best = a.id; } }
    if (d < 13) return best;
    const p = el && el.closest && el.closest('.in path');
    if (p) return Number(p.dataset.a);
    return d < 36 ? best : null;
  }

  // ---------- Zeichnen ----------
  // s: { own, fl, add: {gebiet: n}, sel, aim, can: [], mark: [], sign, alarm: [], fog: [], names: (platz) => Text, arrow: { from, to, far, hot } }
  update(s) {
    this.state = s;
    AREAS.forEach((a) => {
      const c = side(s.own[a.id]).bg;
      if (this.fills[a.id] !== c) { this.fills[a.id] = c; this.paths[a.id].style.fill = c; }
    });
    this.el.classList.toggle('pick', !!s.can);
    this.drawPins(); this.drawArrow();
  }
  drawPins() {
    const s = this.state; const can = new Set(s.can || []); const mark = new Set(s.mark || []); const fog = new Set(s.fog || []); const alarm = new Set(s.alarm || []); const pic = SIGN[s.sign] || STAR;
    AREAS.forEach((a) => {
      const i = a.id; const o = side(s.own[i]); const add = (s.add && s.add[i]) || 0; const n = s.fl[i] + add;
      const rim = o.ink === INK ? INK : '#fff'; const on = i === s.sel || i === s.aim;
      const ring = on || can.has(i);
      const tag = alarm.has(i) || mark.has(i) ? (r) => `<circle r="${r}" fill="${alarm.has(i) ? '#c21f1d' : '#fff'}" stroke="${alarm.has(i) ? '#fff' : INK}" stroke-width="1.500"/><g transform="scale(${r / 10})">${alarm.has(i) ? ALARM : pic}</g>` : null;
      let h = '';
      if (this.mode === 'dot') {
        if (ring) h += `<circle class="ring${on ? ' on' : ''}" r="15"/>`;
        if (tag) h += `<g transform="translate(0 17)">${tag(7)}</g>`;
        h += `${fog.has(i) ? `<g transform="scale(.9)">${CLOUD}</g>` : ''}<circle r="10.500" fill="${o.bg}" stroke="${rim}" stroke-width="2"/><text class="num" y="5" fill="${o.ink}"${n > 99 ? ' style="font-size:10px"' : ''}>${n}</text>`;
      } else {
        if (ring) h += `<circle class="ring${on ? ' on' : ''}" r="29" cx="2" cy="-3"/>`;
        if (fog.has(i)) h += `<g transform="translate(2 2) scale(1.7)">${CLOUD}</g>`;
        h += `<path d="M-14 13V-20" stroke="${INK}" stroke-width="3.500" stroke-linecap="round"/><g transform="translate(-13 0)"><path d="${o.shape}" fill="${o.bg}" stroke="${rim}" stroke-width="2.500" stroke-linejoin="round"/><text class="num" x="${n > 99 ? 15 : 14}" y="-4" fill="${o.ink}"${n > 99 ? ' style="font-size:14px"' : ''}>${n}</text></g>`;
        if (tag) h += `<g transform="translate(-14 14)">${tag(8.5)}</g>`;
        if (this.mode === 'name') h += `<text class="nm" y="${tag ? 37 : 31}">${a.name}</text>`;
      }
      if (add) h += `<g class="plus" transform="translate(${this.mode === 'dot' ? '11 -11' : '19 -21'})"><rect x="-13" y="-10" width="26" height="19" rx="9"/><text y="4.500">+${add}</text></g>`;
      if (this.html[i] !== h) { this.html[i] = h; this.pins[i].lastElementChild.innerHTML = h; this.pins[i].classList.toggle('can', can.has(i)); }
      const label = `${a.name}, ${s.names ? s.names(s.own[i]) : ''}, ${n} Fähnchen${fog.has(i) ? ', im Nebel' : ''}${can.has(i) ? ', wählbar' : ''}`;
      if (this.pins[i].getAttribute('aria-label') !== label) this.pins[i].setAttribute('aria-label', label);
    });
  }
  // Pfeil vom Angreifer zum Ziel. Zwischen Yukon und Beringmeer geht er über den Rand der Karte.
  drawArrow() {
    const a = this.state && this.state.arrow;
    let h = '';
    if (a) {
      const f = AREAS[a.from].pin; const t = AREAS[a.to].pin;
      const wrap = !a.far && Math.min(a.from, a.to) === idOf.Yukon && Math.max(a.from, a.to) === idOf.Beringmeer ? (f[0] < t[0] ? -W : W) : 0;
      const line = (p, q) => {
        const [x0, y0] = this.toScreen(...p); const [x1, y1] = this.toScreen(...q); const d = Math.hypot(x1 - x0, y1 - y0) || 1;
        const gap = Math.min(this.mode === 'dot' ? 13 : 28, d * 0.3); const ux = (x1 - x0) / d; const uy = (y1 - y0) / d; const oy = this.mode === 'dot' ? 0 : -4;
        const A = [x0 + ux * gap, y0 + uy * gap + oy]; const B = [x1 - ux * gap, y1 - uy * gap + oy];
        const bend = a.far ? Math.min(60, d * 0.22) : 0;
        const path = bend ? `M${r1(A[0])} ${r1(A[1])}Q${r1((A[0] + B[0]) / 2)} ${r1((A[1] + B[1]) / 2 - bend)} ${r1(B[0])} ${r1(B[1])}` : `M${r1(A[0])} ${r1(A[1])}L${r1(B[0])} ${r1(B[1])}`;
        const ang = Math.atan2(B[1] - A[1] + (bend ? bend * 2 : 0), B[0] - A[0]) * 57.3; const z = this.mode === 'dot' ? 0.6 : 1;
        const head = `<g transform="translate(${r1(B[0])} ${r1(B[1])}) rotate(${r1(ang)}) scale(${z})"><path d="M-11-9 1 0-11 9"/></g>`;
        return `<g class="ao">${`<path d="${path}"/>`}${head}</g><g class="ai">${`<path d="${path}"/>`}${head}</g>`;
      };
      h = wrap ? line(f, [t[0] + wrap, t[1]]) + line([f[0] - wrap, f[1]], t) : line(f, t);
      h = `<g class="${this.mode === 'dot' ? 'small' : ''}${a.far ? ' far' : ''}">${h}</g>`;
    }
    if (h !== this.arrow) { this.arrow = h; this.arrowG.innerHTML = h; }
  }
  // „−2“ steigt an einem Gebiet auf
  loss(a, n) {
    if (!n || calm() || !this.size.w) return;
    const [x, y] = this.toScreen(...AREAS[a].pin);
    const g = document.createElementNS(NS, 'text');
    g.setAttribute('class', 'loss'); g.setAttribute('x', r1(x + 4)); g.setAttribute('y', r1(y - 26)); g.textContent = '−' + n;
    this.svg.appendChild(g);
    setTimeout(() => g.remove(), 1300);
  }
}

// Die kleine ganze Welt darüber, mit Rahmen um den Ausschnitt
export class Mini {
  constructor(el, onPick) {
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ganze Welt, der Ausschnitt ist umrahmt">${landHTML()}<rect class="r0"/><rect class="r1"/></svg>`;
    this.svg = el.firstElementChild; this.paths = []; this.fills = [];
    for (const p of this.svg.querySelectorAll('.in path')) this.paths[p.dataset.a] = p;
    this.rects = [...this.svg.querySelectorAll('rect')];
    const go = (e) => { const b = this.svg.getBoundingClientRect(); const k = Math.min(b.width / W, b.height / H); onPick((e.clientX - b.left - (b.width - W * k) / 2) / k, (e.clientY - b.top - (b.height - H * k) / 2) / k); };
    let on = false;
    this.svg.addEventListener('pointerdown', (e) => { on = true; try { this.svg.setPointerCapture(e.pointerId); } catch { /* egal */ } go(e); });
    this.svg.addEventListener('pointermove', (e) => { if (on) go(e); });
    for (const t of ['pointerup', 'pointercancel']) this.svg.addEventListener(t, () => { on = false; });
  }
  update(own) { own.forEach((o, a) => { const c = side(o).bg; if (this.fills[a] !== c) { this.fills[a] = c; this.paths[a].style.fill = c; } }); }
  frame({ x, y, w, h }) {
    const x0 = Math.max(12, x); const y0 = Math.max(12, y); const x1 = Math.min(W - 12, x + w); const y1 = Math.min(H - 12, y + h);
    for (const r of this.rects) { r.setAttribute('x', Math.round(x0)); r.setAttribute('y', Math.round(y0)); r.setAttribute('width', Math.max(20, Math.round(x1 - x0))); r.setAttribute('height', Math.max(20, Math.round(y1 - y0))); }
  }
}
