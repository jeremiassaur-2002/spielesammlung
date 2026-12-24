// Kugelschieber: die Scholle auf dem Bildschirm. Zeichnet nur, was der Spielleiter schickt; einzig der eigene Schub läuft schon
// beim Antippen los. Der Platz 1 sieht alles um 180 Grad gedreht, damit die eigenen Kugeln unten stehen.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { nameOf } from '../names.js';
import { N, RING, GOALS, WARN, SMALLEST, axisOf, next, play, shove, untilBreak } from './scholle.js';
import { NONE, cellAt, lead, stroke, tap, ways } from './wahl.js';
import { T, W, H, ICON, animal, icon, at, arrow, band, boardSVG, chunk, cracks, floeSVG, slots, spray } from './art.js';
import { esc, headline, subline, cellLabel, notices, rulesHTML, ANIMAL } from './text.js';

const CLOSE = '<button type="button" class="kb" data-ui="close">Schließen</button>';
const LOOK_KEY = 'zst.kugel.look';
const SLIDE = 300; const SINK = 520; const CRASH = 1000;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const px = ({ x, y }) => `translate(${x}px, ${y}px)`;

export class Floe {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, partie: null, lost: false, sel: NONE, pend: false, until: 0, waiting: null, timers: new Set(), balls: new Map(), html: {}, focus: 30 });
    try { this.look = localStorage.getItem(LOOK_KEY) === 'sw' ? 'sw' : 'bunt'; } catch { this.look = 'bunt'; }
    const name = nameOf('kugel');
    root.innerHTML = `<div class="ks">
      <header class="kh"><button type="button" class="ki" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="kt"><b style="font-size:${Math.min(28, Math.floor(420 / name.length))}px">${esc(name)}</b><span class="rd"></span></div><button type="button" class="ki" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="nt" role="status"></div><div class="ps"></div>
      <div class="stage"><div class="bd">${boardSVG()}<div class="cs" role="group" aria-label="Eisscholle"></div></div></div>
      <div class="foot"><div class="say" aria-live="polite"><b class="l1"></b><span class="l2"></span></div><div class="acts"></div></div>
      <div class="lay" hidden></div></div>`;
    this.el = root.firstElementChild;
    const q = (s) => this.el.querySelector(s);
    Object.assign(this, { bd: q('.bd'), g: Object.fromEntries(['floe', 'crk', 'chunks', 'trail', 'pick', 'balls', 'arrows', 'spray'].map((k) => [k, q('.bd .' + k)])), layEl: q('.lay') });
    this.el.classList.toggle('sw', this.look === 'sw');
    this.el.addEventListener('click', (e) => this.click(e));
    this.keys = (e) => { if (e.key !== 'Escape') return; if (!this.layEl.hidden) this.close(); else if (this.sel.group.length) this.pick(NONE); };
    document.addEventListener('keydown', this.keys);
    this.bind();
  }
  connect(partie) { this.partie = partie; }
  destroy() {
    document.removeEventListener('keydown', this.keys);
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }
  later(ms, f) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); }
  set(sel, html) {
    if (this.html[sel] === html) return;
    this.html[sel] = html;
    this.el.querySelector(sel).innerHTML = html;
  }
  get moving() { return Date.now() < this.until; }
  get mine() { const { v } = this; return !!v && v.phase === 'play' && v.me !== null && v.turn === v.me && !this.pend && !this.lost && !this.moving; }

  // ---------- Neuer Stand ----------
  show(view, m) {
    // Läuft noch ein Schub, kommt der neue Stand gleich danach.
    if (this.moving) { this.waiting = [view, m]; return; }
    const v = { ...view, me: m.me === 0 || m.me === 1 ? m.me : null, q: m.q, away: m.away, players: this.ctx.roster };
    const old = this.v;
    this.v = v;
    this.flip = v.me === 1;
    const same = old && old.round === v.round && old.count === v.count;
    if (!same || v.turn !== v.me) this.sel = NONE;
    // Der eigene Schub ist angekommen (oder abgelehnt worden)
    if (!same || !this.partie.busy) this.pend = false;
    if (!old) { this.build(); this.rebuild(); } else this.follow();
    this.render();
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.pend = false; this.ctx.toast(err); if (this.v && !this.moving) this.follow(); }
    if (this.v) this.render();
  }

  // Was gerade zu sehen ist: this.shown = { round, count, size, cells }. follow bringt es auf den Stand von this.v.
  follow(v = this.v) {
    const s = this.shown;
    if (s.round === v.round && s.count === v.count) { if (s.cells.join() !== v.cells.join() || s.size !== v.size) this.rebuild(v); return; }
    if (s.round === v.round && s.count + 1 === v.count && v.last && !calm()) {
      const res = shove(s.cells, s.size, v.last.seat, v.last.group, v.last.dir);
      if (res.moves) { this.slide(res, v); return; }
    }
    this.rebuild(v);
  }
  rebuild(v = this.v) {
    this.g.balls.innerHTML = ''; this.g.spray.innerHTML = ''; this.g.chunks.innerHTML = '';
    this.balls.clear();
    v.cells.forEach((seat, c) => {
      if (seat === null) return;
      this.g.balls.insertAdjacentHTML('beforeend', `<g class="m">${animal(seat, this.look)}</g>`);
      const el = this.g.balls.lastElementChild;
      el.style.transform = px(at(c, this.flip));
      this.balls.set(c, el);
    });
    this.ice(v.size);
    this.shown = { round: v.round, count: v.count, size: v.size, cells: [...v.cells] };
  }
  ice(size) { this.set('.bd .floe', floeSVG(size)); }

  // Kugeln rutschen, die vorderste fällt ins Wasser, danach bricht vielleicht der Rand.
  slide({ moves, fell, pushed }, v) {
    const s = this.shown; const dir = v.last.dir;
    let ms = SLIDE;
    for (const [a, b] of moves) {
      const el = this.balls.get(a);
      this.balls.delete(a);
      el.classList.remove('up');
      if (b >= 0) { el.style.transform = px(at(b, this.flip)); this.balls.set(b, el); continue; }
      const from = at(a, this.flip); const to = at(next(a, (dir + 3) % 6, s.size), this.flip);
      const p = { x: from.x + (from.x - to.x) * 1.15, y: from.y + (from.y - to.y) * 1.15 + 6 };
      el.style.transform = px(p);
      this.later(SLIDE, () => this.sink(el, p));
      ms += SINK;
    }
    if (pushed) sfx.chip(); else sfx.card();
    const size = s.size;
    if (v.broke) { const wait = ms; ms += CRASH; this.later(wait, () => this.crash(size, v)); }
    this.shown = { round: v.round, count: v.count, size: v.size, cells: [...v.cells] };
    this.until = Date.now() + ms;
    this.later(ms + 10, () => this.settle());
  }
  sink(el, p) {
    el.classList.add('sink');
    el.style.transform = `translate(${p.x}px, ${p.y + 12}px) scale(.72) rotate(24deg)`;
    this.g.spray.insertAdjacentHTML('beforeend', spray(p.x, p.y));
    const d = this.g.spray.lastElementChild;
    sfx.deal(3);
    this.later(SINK, () => { el.remove(); d.remove(); });
  }
  crash(size, v) {
    sfx.bomb();
    this.set('.bd .crk', '');
    this.ice(v.size);
    const ring = RING.flatMap((r, c) => (r === size ? [c] : []));
    this.g.chunks.innerHTML = ring.map((c, i) => chunk(c, this.flip, i)).join('');
    ring.forEach((c, i) => {
      const el = this.g.chunks.children[i]; const p = at(c, this.flip); const f = 1.12 + (i % 3) * 0.03;
      el.getBoundingClientRect(); // Startlage festhalten, sonst gibt es keine Bewegung
      el.style.transform = `translate(${p.x * f}px, ${p.y * f}px) rotate(${(i % 2 ? 1 : -1) * (12 + (i % 4) * 7)}deg) scale(.8)`;
      el.style.opacity = 0;
      const ball = this.balls.get(c);
      if (!ball) return;
      this.balls.delete(c);
      this.later(180 + (i % 5) * 60, () => this.sink(ball, { x: p.x * f, y: p.y * f }));
    });
    this.later(CRASH - 20, () => { this.g.chunks.innerHTML = ''; });
  }
  settle() {
    this.until = 0;
    const w = this.waiting; this.waiting = null;
    if (w) this.show(...w); else this.render();
  }

  // ---------- Zeichnen ----------
  build() {
    this.g.floe.setAttribute('transform', '');
    this.set('.bd .cs', Array.from({ length: N }, (_, c) => { const p = at(c, this.flip); return `<button type="button" data-c="${c}" tabindex="-1" style="left:${(((p.x + W / 2 - 20) / W) * 100).toFixed(2)}%;top:${(((p.y + 180 - 20) / H) * 100).toFixed(2)}%"></button>`; }).join(''));
    this.cells = [...this.bd.querySelectorAll('.cs button')];
    this.cells[this.focus].tabIndex = 0;
  }
  render() {
    const { v } = this;
    this.renderPick();
    const sub = subline(v);
    const rd = this.el.querySelector('.rd');
    // Solange noch etwas rutscht, bleiben Punkte und Sätze, wie sie sind.
    if (!this.moving && !this.pend) {
      rd.textContent = sub.text; rd.classList.toggle('hot', sub.hot);
      const left = untilBreak(v);
      this.set('.bd .crk', left !== null && left <= WARN && v.size > SMALLEST ? cracks(v.size, 1 - (left - 1) / WARN) : '');
      this.set('.ps', (this.flip ? [1, 0] : [0, 1]).map((i) => this.plate(i)).join(''));
      this.cells.forEach((b, c) => { b.hidden = RING[c] > v.size; b.setAttribute('aria-label', cellLabel(v, c, this.flip) + (this.sel.group.includes(c) ? ', gewählt' : '')); });
      this.cheer();
    }
    this.set('.nt', notices(v, this.lost).map((x) => `<p>${esc(x.text)}${x.act ? ` <button type="button" data-ui="${x.act}">${x.label}</button>` : ''}</p>`).join(''));
    this.renderText();
  }
  plate(i) {
    const { v } = this; const goal = GOALS[v.cfg.ziel]; const n = Math.min(v.out[i], goal);
    return `<div class="pl${v.turn === i ? ' on' : ''}${v.winner === i ? ' won' : ''}"><div class="nm">${icon(i, this.look)}<b>${i === v.me ? 'Du' : esc(v.players[i].name)}</b><i aria-label="${v.score[i]} ${v.score[i] === 1 ? 'Runde' : 'Runden'} gewonnen">${v.score[i]}</i></div>${slots(n, goal, 1 - i, this.look)}<span class="sr">${v.out[i]} von ${goal} ${ANIMAL[1 - i].many} im Wasser</span></div>`;
  }
  renderPick() {
    const { v, sel, flip } = this;
    const on = this.mine && sel.group.length > 0;
    this.set('.bd .pick', on ? band(sel.group, flip, 'bn') : '');
    const list = !on ? [] : sel.dir !== null ? [sel.dir] : ways(v, v.me, sel.group);
    this.set('.bd .arrows', list.map((d) => arrow(lead(sel.group, d), flip, d, d === sel.dir)).join(''));
    // Letzter Schub des anderen
    const l = v.last;
    const show = l && v.phase === 'play' && !this.moving && l.seat !== v.me && !on;
    const now = show ? l.group.map((c) => next(c, l.dir, v.size)).filter((c) => c >= 0) : [];
    this.set('.bd .trail', now.length && (now.length === 1 || axisOf(now) !== null) ? band(now, flip, 'tr') : '');
    // Vorschau: Alles, was sich bewegen wird, lehnt sich schon ein Stück in die Richtung.
    if (this.moving) return;
    const lean = new Map(on && sel.dir !== null ? shove(v.cells, v.size, v.me, sel.group, sel.dir).moves : []);
    const a = ((sel.dir || 0) * 60 + (flip ? 180 : 0)) * (Math.PI / 180);
    for (const [c, el] of this.balls) {
      const p = at(c, flip);
      el.style.transform = px(lean.has(c) ? { x: p.x + Math.cos(a) * 8, y: p.y + Math.sin(a) * 8 } : p);
    }
  }
  renderText() {
    const { v } = this;
    if (!this.moving && !this.pend) {
      const h = headline(v, this.mine ? this.sel : null);
      this.set('.l1', esc(h.big));
      this.set('.l2', esc(h.small));
    }
    if (this.moving && v.phase === 'end') return;
    const host = this.partie.isHost; const more = this.ctx.roster.length > 2;
    if (v.phase === 'end') {
      this.set('.acts', v.bots[0] && v.bots[1] ? '<p>Gleich geht es weiter.</p>'
        : (v.me === null ? '' : '<button type="button" class="kb hot" data-ui="next">Noch eine Runde</button>') + (host ? `<button type="button" class="kb" data-ui="${more ? 'swap' : 'lobby'}">${more ? 'Andere spielen lassen' : 'Zum Warteraum'}</button>` : ''));
      return;
    }
    const go = this.mine && this.sel.dir !== null;
    this.set('.acts', v.me === null ? '' : `<button type="button" class="kb hot" data-ui="go"${go ? '' : ' disabled'}>Schubsen</button><button type="button" class="kb" data-ui="clear"${this.mine && this.sel.group.length ? '' : ' disabled'}>Neu wählen</button>`);
  }
  cheer() {
    const { v } = this; const key = v.phase === 'end' ? `${this.ctx.gameId}/${v.round}` : null;
    if (key && this.cheered === null && v.winner !== null && v.winner === v.me) sfx.win();
    this.cheered = key;
  }

  // ---------- Eingaben ----------
  pick(sel) { this.sel = sel; this.renderPick(); this.renderText(); if (this.cells) this.cells.forEach((b, c) => b.setAttribute('aria-label', cellLabel(this.v, c, this.flip) + (sel.group.includes(c) ? ', gewählt' : ''))); }
  // Punkt auf der Scholle in Feldern, für Platz 1 zurückgedreht
  point(e) {
    const b = this.bd.getBoundingClientRect(); const f = this.flip ? -1 : 1;
    return { x: (f * (((e.clientX - b.left) / b.width) * W - W / 2)) / T, y: (f * (((e.clientY - b.top) / b.height) * H - 180)) / T };
  }
  bind() {
    this.bd.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary || !this.mine) return;
      const p = this.point(e); const c = cellAt(p.x, p.y);
      this.down = { id: e.pointerId, p, c, sel: this.sel, moved: false };
      this.bd.setPointerCapture(e.pointerId);
    });
    this.bd.addEventListener('pointermove', (e) => {
      const d = this.down;
      if (!d || d.id !== e.pointerId || !this.mine) return;
      const p = this.point(e); const dx = p.x - d.p.x; const dy = p.y - d.p.y;
      if (!d.moved && Math.hypot(dx, dy) < 0.4) return;
      d.moved = true;
      if (d.c < 0 || this.v.cells[d.c] !== this.v.me) return;
      const to = stroke(this.v, this.v.me, d.sel.group, d.c, dx, dy);
      if (JSON.stringify(to) !== JSON.stringify(this.sel)) this.pick(to);
    });
    this.bd.addEventListener('pointerup', (e) => {
      const d = this.down;
      if (!d || d.id !== e.pointerId) return;
      this.down = null;
      this.upAt = Date.now();
      if (!d.moved && this.mine) { if (d.c >= 0 && RING[d.c] <= this.v.size) this.touch(d.c, d.p); else if (this.sel.group.length) this.outside(d.p); }
    });
    this.bd.addEventListener('pointercancel', () => { const d = this.down; this.down = null; if (d && d.moved && this.mine) this.pick(d.sel); });
    this.bd.addEventListener('contextmenu', (e) => e.preventDefault());
    // Tastatur und Vorleseprogramme: Pfeile laufen über die Scholle, Eingabe wählt.
    this.bd.addEventListener('keydown', (e) => {
      const c = Number(e.target.dataset.c);
      const step = { ArrowLeft: 3, ArrowRight: 0, ArrowUp: e.shiftKey ? 4 : 5, ArrowDown: e.shiftKey ? 1 : 2 }[e.key];
      if (step === undefined || !Number.isInteger(c)) return;
      e.preventDefault();
      const to = next(c, this.flip ? (step + 3) % 6 : step, this.v.size);
      if (to < 0) return;
      this.cells[this.focus].tabIndex = -1;
      this.focus = to;
      this.cells[to].tabIndex = 0;
      this.cells[to].focus();
    });
  }
  touch(c, p) {
    const to = tap(this.v, this.v.me, this.sel, c, p);
    if (to.go) this.push(); else this.pick(to);
  }
  // Neben die Scholle getippt: Der Pfeil einer Kugel am Rand ragt übers Wasser hinaus.
  outside(p) {
    const c = cellAt(p.x * 0.9, p.y * 0.9);
    if (c < 0 || RING[c] > this.v.size) this.pick(NONE);
  }
  push() {
    const { v, partie, sel } = this;
    if (!this.mine || partie.busy || sel.dir === null) return;
    const { group, dir } = sel;
    this.sel = NONE;
    // Bei Mitspielern antwortet der Spielleiter erst gleich; die Kugeln rutschen trotzdem sofort los.
    if (!partie.isHost) {
      this.pend = true;
      const ahead = JSON.parse(JSON.stringify({ cfg: v.cfg, round: v.round, phase: v.phase, count: v.count, cells: v.cells, size: v.size, out: v.out, quiet: v.quiet, turn: v.turn, winner: null }));
      play(ahead, v.me, group, dir);
      partie.act({ t: 'schub', group, dir });
      this.follow(ahead);
      this.render();
      return;
    }
    partie.act({ t: 'schub', group, dir });
  }

  click(e) {
    const b = e.target.closest('button');
    if (!b || !this.v) { if (e.target === this.layEl) this.close(); return; }
    if (b.dataset.c !== undefined) { if (Date.now() - (this.upAt || 0) > 600 && this.mine) this.touch(Number(b.dataset.c)); return; }
    if (b.dataset.look) { this.setLook(b.dataset.look); return; }
    switch (b.dataset.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'close': this.close(); break;
      case 'go': this.push(); break;
      case 'clear': this.pick(NONE); break;
      case 'next': this.partie.act({ t: 'weiter' }); break;
      case 'back': this.partie.back(); break;
      case 'proxy': this.partie.setProxy(Number(b.dataset.seat), !!b.dataset.on); this.close(); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip();
        this.menu('sound');
        break;
      case 'swap': this.open('<h3>Andere spielen lassen</h3><p>Alle kommen zurück in den Warteraum. Unter „Plätze ändern“ setzt du die zwei nach vorn, die als Nächste spielen. Die gewonnenen Runden sind dann weg.</p><button type="button" class="kb hot" data-ui="lobby">Zum Warteraum</button>' + CLOSE); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die Partie und die gewonnenen Runden sind dann weg, der Raum bleibt.</p><button type="button" class="kb hot" data-ui="lobby">Beenden</button><button type="button" class="kb" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }
  setLook(look) {
    this.look = look === 'sw' ? 'sw' : 'bunt';
    try { localStorage.setItem(LOOK_KEY, this.look); } catch { /* egal */ }
    this.el.classList.toggle('sw', this.look === 'sw');
    if (!this.moving) this.rebuild();
    this.render();
    this.menu(this.look);
  }

  // ---------- Blätter ----------
  menu(focus) {
    const { v } = this;
    const m = (ui, label, more = '') => `<button type="button" class="kb" data-ui="${ui}"${more}>${label}</button>`;
    const look = (id, label) => `<button type="button" class="lk ${id}" data-look="${id}" aria-pressed="${this.look === id}"><span>${icon(0, id)}${icon(1, id)}</span>${label}</button>`;
    // Der Spielleiter kann für Leute, die nicht mehr ziehen, einen Computer spielen lassen.
    const stand = !this.partie.isHost ? '' : [0, 1].map((i) => (v.bots[i] || i === v.me || v.away[i] === 'offline' ? '' : m('proxy', esc(v.away[i] ? `${v.players[i].name} spielt wieder selbst` : `Computer für ${v.players[i].name} spielen lassen`), ` data-seat="${i}" data-on="${v.away[i] ? '' : 1}"`))).join('');
    this.open(`<h3>Menü</h3><div class="lks" role="group" aria-label="Aussehen auf diesem Handy">${look('bunt', 'Bunt')}${look('sw', 'Schwarz-Weiß')}</div>${m('rules', 'Regeln')}${m('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${stand}${this.partie.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}${m('close', 'Schließen')}`);
    const again = focus && this.layEl.querySelector(`[data-look="${focus}"], [data-ui="${focus}"]`);
    if (again) again.focus({ preventScroll: true });
  }
  open(html) {
    if (this.layEl.hidden) this.back = document.activeElement;
    this.layEl.innerHTML = `<div class="sh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    this.layEl.querySelector('button').focus({ preventScroll: true });
  }
  close() {
    this.layEl.hidden = true;
    this.layEl.innerHTML = '';
    if (this.back && this.back.isConnected) this.back.focus({ preventScroll: true });
  }
}
