// Bildschirm von Achtung die Kurve: Kopfzeile, Punkte, Feld und die beiden Tasten.
import { nameOf } from '../names.js';
import { FIELD, TPS, BORDER, SIZE, ITEM_R, COLORS, goalFor } from './rules.js';
import { drawPower } from './icons.js';
import { WHY } from './referee.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const YELLOW = 'rgb(255,255,0)';
const REVERSED = 'rgb(70,110,255)'; // in der Vorlage reines Blau, auf Schwarz am Handy kaum zu sehen
// Was am Rundenende bei allen steht, wenn das Handy des Spielleiters jemanden gestoppt hat.
const STOPPED = { [WHY.line]: 'ist durch eine Linie gefahren', [WHY.move]: 'hat sich regelwidrig bewegt', [WHY.gone]: 'war nicht mehr verbunden' };
const arrow = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export class View {
  constructor(el, { session, roster, isHost, on }) {
    Object.assign(this, { el, session, roster, isHost, on });
    el.innerHTML = `<div class="kv-root">
      <header class="kv-top"><button type="button" class="kv-btn" data-a="home" hidden>Home</button><div class="kv-title"><b></b><span></span></div><button type="button" class="kv-btn go" data-a="next" hidden>Weiter</button></header>
      <div class="kv-scores"></div>
      <div class="kv-field"><div class="kv-square"><canvas></canvas><canvas></canvas><div class="kv-card" hidden aria-live="polite"></div></div></div>
      <div class="kv-keys" aria-label="Lenken"><div class="kv-key" data-k="l" aria-label="Links">${arrow('M15 4 7 12l8 8')}</div><div class="kv-key" data-k="r" aria-label="Rechts">${arrow('M9 4l8 8-8 8')}</div></div>
    </div>`;
    this.root = el.firstElementChild;
    const q = (s) => this.root.querySelector(s);
    [this.trailCv, this.topCv] = this.root.querySelectorAll('canvas');
    this.trailCx = this.trailCv.getContext('2d');
    this.topCx = this.topCv.getContext('2d');
    this.ui = { home: q('[data-a=home]'), next: q('[data-a=next]'), title: q('.kv-title b'), goal: q('.kv-title span'), scores: q('.kv-scores'), card: q('.kv-card'), keys: q('.kv-keys'), l: q('[data-k=l]'), r: q('[data-k=r]'), field: q('.kv-field'), square: q('.kv-square') };
    this.root.style.setProperty('--me', COLORS[session.me] || '#888');
    if (!session.playing) this.ui.keys.classList.add('off');
    this.off = [];
    this.ui.next.addEventListener('click', () => on.next());
    this.ui.home.addEventListener('click', () => this.home());
    this.ui.card.addEventListener('click', (e) => { if (e.target.closest('[data-a=leave]')) on.leave(); });
    this.bindKeys();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.ui.field);
    this.resize();
    this.refresh();
  }

  listen(t, ev, fn, o) { t.addEventListener(ev, fn, o); this.off.push(() => t.removeEventListener(ev, fn, o)); }

  // „Home“ beendet die Partie für alle, deshalb zweimal tippen.
  home() {
    const b = this.ui.home;
    if (['ready', 'over', 'wait'].includes(this.session.phase) || b.classList.contains('sure')) { this.on.home(); return; }
    b.classList.add('sure');
    b.textContent = 'Beenden?';
    clearTimeout(this.sure);
    this.sure = setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Home'; }, 2500);
  }

  // ---------- Tasten ----------
  bindKeys() {
    const k = this.ui.keys;
    const down = new Map(); // Finger -> Seite
    const held = { l: false, r: false }; // Tastatur
    const set = () => {
      const s = this.session.keys;
      const on = (d) => held[d] || [...down.values()].includes(d);
      s.l = on('l'); s.r = on('r');
      this.ui.l.classList.toggle('on', s.l);
      this.ui.r.classList.toggle('on', s.r);
    };
    const side = (e) => { const b = k.getBoundingClientRect(); return e.clientX < b.left + b.width / 2 ? 'l' : 'r'; };
    this.listen(k, 'pointerdown', (e) => { e.preventDefault(); down.set(e.pointerId, side(e)); try { k.setPointerCapture(e.pointerId); } catch { /* egal */ } set(); });
    this.listen(k, 'pointermove', (e) => { if (down.has(e.pointerId)) { down.set(e.pointerId, side(e)); set(); } });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) this.listen(k, ev, (e) => { if (down.delete(e.pointerId)) set(); });
    // iOS: keine Lupe, kein Doppeltipp-Zoom, kein Scrollen.
    for (const ev of ['touchstart', 'touchmove']) this.listen(k, ev, (e) => e.preventDefault(), { passive: false });
    this.listen(this.root, 'contextmenu', (e) => e.preventDefault());
    const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    this.listen(window, 'keydown', (e) => {
      if (KEY[e.code]) { held[KEY[e.code]] = true; set(); e.preventDefault(); }
      if (e.code === 'Space' && !e.repeat && this.isHost()) { e.preventDefault(); this.on.next(); }
    });
    this.listen(window, 'keyup', (e) => { if (KEY[e.code]) { held[KEY[e.code]] = false; set(); } });
    this.listen(window, 'blur', () => { held.l = held.r = false; down.clear(); set(); });
  }

  // ---------- Größe ----------
  resize() {
    const px = Math.floor(Math.min(this.ui.field.clientWidth, this.ui.field.clientHeight));
    if (px < 20 || px === this.px) return;
    this.px = px;
    this.ui.square.style.width = this.ui.square.style.height = px + 'px';
    const d = Math.min(window.devicePixelRatio || 1, 3);
    for (const c of [this.trailCv, this.topCv]) c.width = c.height = Math.round(px * d);
    this.k = this.trailCv.width / FIELD;
    this.drawn = null;
  }

  // ---------- Text ----------
  refresh() {
    const s = this.session, S = s.S, host = this.isHost(), u = this.ui, n = this.roster.length;
    const ph = s.phase;
    u.home.hidden = u.next.hidden = !host;
    const others = this.roster.filter((_, i) => i !== s.me && s.here(i)).length;
    const alone = !['run', 'count', 'pause'].includes(ph) && others < 1;
    const label = ph === 'run' || ph === 'count' ? 'Pause' : ph === 'over' ? 'Nochmal' : 'Weiter';
    if (u.next.textContent !== label) u.next.textContent = label;
    u.next.disabled = ph === 'wait' || alone;
    u.next.classList.toggle('go', label !== 'Pause');
    u.title.textContent = S ? 'Runde ' + S.no : nameOf('kurve');
    u.goal.textContent = 'Ziel ' + goalFor(n) + ' Punkte';
    const order = this.roster.map((p, i) => ({ p, i, sc: S ? S.sc[i] : 0 })).sort((a, b) => b.sc - a.sc || a.i - b.i);
    const html = order.map(({ p, i, sc }) => `<div class="${S && ['run', 'count', 'pause'].includes(ph) && s.players[i].dead ? 'out' : ''}${i === s.me ? ' me' : ''}" style="color:${COLORS[i]}"><span>${esc(p.name)}</span><b>${sc}</b></div>`).join('');
    if (html !== this.scoreHtml) { this.scoreHtml = html; u.scores.innerHTML = html; }
    this.card(ph, host, alone);
  }

  card(ph, host, alone) {
    const s = this.session, S = s.S, c = this.ui.card;
    const boss = esc(this.on.hostName() || 'Der Spielleiter');
    const go = (what) => (host ? (alone ? 'Warte auf Mitspieler …' : `„${ph === 'over' ? 'Nochmal' : 'Weiter'}“ startet ${what}`) : `${boss} startet ${what}`);
    let h = '';
    if (ph === 'wait') h = '<b>Verbinde …</b>';
    else if (ph === 'ready') h = `<b>Gleich geht’s los</b><p>${go('Runde 1')}</p>`;
    else if (ph === 'pause') h = `<b>Pause</b><p>${host ? '„Weiter“ setzt fort' : boss + ' setzt gleich fort'}</p>`;
    else if (ph === 'end') h = `<b>Runde ${S.no} vorbei</b><p>${go('die nächste')}</p>`;
    else if (ph === 'over') h = `<b>Konec hry</b><p class="win" style="color:${COLORS[S.win]}">${esc(this.roster[S.win].name)} gewinnt!</p><p>${go('eine neue Partie')}</p>`;
    if (ph === 'end' || ph === 'over') S.why.forEach((w, i) => { if (STOPPED[w]) h += `<p class="stop">${esc(this.roster[i].name)} ${STOPPED[w]}</p>`; });
    if (h && ph !== 'wait') h += `<small>${esc(this.on.status())}</small>`;
    if (h && !host) h += '<button type="button" data-a="leave">Raum verlassen</button>';
    if (h === this.cardHtml) return;
    this.cardHtml = h;
    c.innerHTML = h;
    c.hidden = !h;
  }

  // ---------- Zeichnen ----------
  draw(t) {
    if (!this.k) return;
    const s = this.session;
    const a = this.trailCx, segs = s.trails.segs;
    if (this.drawn === null || this.redraw !== s.redraw) {
      this.redraw = s.redraw;
      this.drawn = 0;
      a.setTransform(1, 0, 0, 1, 0, 0);
      a.clearRect(0, 0, this.trailCv.width, this.trailCv.height);
      a.setTransform(this.k, 0, 0, this.k, 0, 0);
      a.lineCap = 'butt';
    }
    for (; this.drawn < segs.length; this.drawn++) {
      const q = segs[this.drawn], dx = q.x1 - q.x0, dy = q.y1 - q.y0, len = Math.hypot(dx, dy) || 1, back = 1.5 / len;
      a.strokeStyle = COLORS[q.seat];
      a.lineWidth = q.w;
      a.beginPath();
      a.moveTo(q.x0 - dx * back, q.y0 - dy * back);
      a.lineTo(q.x1, q.y1);
      a.stroke();
    }
    this.drawTop(t);
  }

  drawTop(t) {
    const s = this.session, S = s.S, c = this.topCx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.topCv.width, this.topCv.height);
    c.setTransform(this.k, 0, 0, this.k, 0, 0);
    const blink = Math.abs((t / 333) % 2 - 1);
    const inset = s.fx.inset;
    if (inset > 1) { c.strokeStyle = 'rgba(255,255,0,.25)'; c.lineWidth = 2; c.strokeRect(1, 1, FIELD - 2, FIELD - 2); }
    c.globalAlpha = s.fx.sides ? 0.15 + blink * 0.85 : 1;
    c.strokeStyle = YELLOW;
    c.lineWidth = BORDER;
    c.strokeRect(BORDER / 2 + inset, BORDER / 2 + inset, FIELD - BORDER - inset * 2, FIELD - BORDER - inset * 2);
    c.globalAlpha = 1;
    if (!S) return;
    if (s.phase !== 'ready') {
      for (const [id, pow, x, y] of S.it) {
        if (s.claims.has(id)) continue;
        c.save(); c.translate(x, y); drawPower(c, pow, ITEM_R); c.restore();
      }
    }
    const aim = s.phase === 'ready' || s.phase === 'count';
    s.players.forEach((p, i) => {
      if (p.dead && !p.have) return;
      const [x, y] = p.pts[p.shown], st = s.fx.of(i, s.T);
      if (aim && !p.dead) this.aim(c, i, x, y, p);
      c.globalAlpha = st.side && !s.fx.sides ? 0.2 + blink * 0.8 : 1;
      c.fillStyle = st.reverse ? REVERSED : YELLOW;
      c.beginPath();
      c.arc(x, y, Math.max(SIZE / 2 * st.size, 3.5), 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    });
    if (s.phase === 'count') {
      const left = Math.max(0, s.cd) / TPS;
      c.fillStyle = '#fff';
      c.globalAlpha = 0.25 + 0.6 * (left % 1);
      c.font = '700 260px Sarabun, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(Math.max(1, Math.ceil(left))), FIELD / 2, FIELD / 2 + 20);
      c.globalAlpha = 1;
    }
  }

  // Vor dem Start: Name, Pfeil in Fahrtrichtung, der eigene Kopf mit Ring.
  aim(c, i, x, y, p) {
    const dir = p.dir;
    c.strokeStyle = c.fillStyle = COLORS[i];
    c.lineCap = 'round';
    c.lineWidth = SIZE;
    const ex = x + Math.cos(dir) * 62, ey = y + Math.sin(dir) * 62;
    c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
    c.beginPath();
    c.moveTo(ex + Math.cos(dir) * 26, ey + Math.sin(dir) * 26);
    c.lineTo(ex + Math.cos(dir + 2.2) * 20, ey + Math.sin(dir + 2.2) * 20);
    c.lineTo(ex + Math.cos(dir - 2.2) * 20, ey + Math.sin(dir - 2.2) * 20);
    c.fill();
    if (i === this.session.me) { c.lineWidth = 5; c.beginPath(); c.arc(x, y, 24, 0, Math.PI * 2); c.stroke(); }
    c.font = '600 38px Sarabun, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = x < 160 ? 'left' : x > FIELD - 160 ? 'right' : 'center';
    const up = Math.sin(dir) > 0;
    c.fillText(i === this.session.me ? 'Du' : this.roster[i].name, x, y + (up ? -50 : 54));
  }

  close() {
    this.off.forEach((f) => f());
    this.ro.disconnect();
    clearTimeout(this.sure);
    this.el.innerHTML = '';
  }
}
