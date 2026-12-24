// Vier Murmeln: das Brett. Zeichnet nur, was der Spielleiter schickt; einzig die eigene Murmel fällt schon beim Loslassen.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { gameOf } from '../games.js';
import { ROWS, COLS } from './engine.js';
import { W, TOP, X, Y, marble, icon, boardSVG, ICON } from './art.js';
import { esc, headline, tubeLabel, tipLabel, warnings, rulesHTML } from './text.js';

const CLOSE = '<button type="button" class="vb" data-ui="close">Schließen</button>';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const at = (x, y) => `translate(${x}px, ${y}px)`;
const fallMs = (row) => 190 + Math.sqrt(Y(row) - TOP) * 17;

export class Board {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, session: null, lost: false, aim: null, pend: null, asking: null, spot: [3, 3], hold: 0, timers: new Set() });
    root.innerHTML = `<div class="vm">
      <header class="vh"><button type="button" class="vi" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="vt"><b>${esc(gameOf('murmeln').name)}</b><span class="rd"></span></div><button type="button" class="vi" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="warn" role="status"></div>
      <div class="plates"></div>
      <div class="stage"><div class="bd">${boardSVG()}${Array.from({ length: COLS }, (_, i) => `<button type="button" class="tube" data-c="${i}" style="left:${((X(i) - 26) / W) * 100}%;width:${(52 / W) * 100}%"></button>`).join('')}</div></div>
      <div class="foot"><div class="say" aria-live="polite"><b class="l1"></b><span class="l2"></span></div><div class="acts"></div></div>
      <div class="lay" hidden></div></div>`;
    this.el = root.firstElementChild;
    const q = (s) => this.el.querySelector(s);
    Object.assign(this, { bd: q('.bd'), balls: q('.balls'), old: q('.old'), rings: q('.rings'), hover: q('.hover'), path: q('.drop'), layEl: q('.lay'), tubeEls: [...this.el.querySelectorAll('.tube')] });
    this.ball = new Map(); // „röhre,reihe“ → Element
    this.html = {};
    this.el.addEventListener('click', (e) => this.click(e));
    this.keys = (e) => { if (e.key === 'Escape' && !this.layEl.hidden) this.close(); };
    document.addEventListener('keydown', this.keys);
    this.bindTubes();
  }
  connect(session) { this.session = session; if (this.v) this.render(); }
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

  // ---------- Neuer Stand ----------
  show(v) {
    const fresh = !this.v || v.seq !== this.v.seq;
    this.v = v;
    if (fresh || !this.session.busy) this.pend = null;
    if (fresh) this.asking = null;
    if (v.last) this.spot[v.last.seat] = v.last.col;
    this.render();
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.pend = null; this.asking = null; this.ctx.toast(err); }
    if (this.v) this.render();
  }
  get mine() { const { v } = this; return v.phase === 'play' && v.me !== null && v.turn === v.me && !this.pend && !this.lost; }
  free(col) { return this.v.tubes[col].length < ROWS; }

  render() {
    this.renderBalls();
    this.renderHover();
    this.tubeEls.forEach((b, i) => {
      b.setAttribute('aria-label', tubeLabel(this.v, i));
      b.setAttribute('aria-disabled', String(!this.mine || !this.free(i)));
    });
    this.set('.warn', warnings(this.v, { isHost: !!this.session && this.session.isHost, lost: this.lost })
      .map((w) => `<p>${esc(w.text)}${w.label ? ` <button type="button" data-ui="proxy" data-seat="${w.seat}" data-on="${w.on ? 1 : ''}">${w.label}</button>` : ''}</p>`).join(''));
    this.renderText();
  }

  renderBalls() {
    const { v, pend } = this;
    const tubes = v.tubes.map((t, i) => (pend && pend.col === i ? [...t, v.me] : t));
    const want = new Map(tubes.flatMap((t, c) => t.map((seat, r) => [`${c},${r}`, { seat, c, r }])));
    if ([...this.ball].some(([k, b]) => !want.has(k) || want.get(k).seat !== b.seat)) this.drain(v.round !== this.round);
    this.round = v.round;
    const add = [...want].filter(([k]) => !this.ball.has(k));
    for (const [k, { seat, c, r }] of add) {
      this.balls.insertAdjacentHTML('beforeend', `<g transform="translate(${X(c)} ${Y(r)})"><g class="b">${marble(seat)}</g></g>`);
      const el = this.balls.lastElementChild;
      this.ball.set(k, { el, seat });
      const live = pend ? pend.col === c : v.last && v.last.col === c && v.last.row === r;
      if (add.length === 1 && live) this.fall(el.firstElementChild, r);
    }
    // Gewonnen: die Reihe leuchtet, der Rest tritt zurück.
    const end = v.phase === 'end' && Date.now() >= this.hold;
    const line = new Set(end ? v.line.map((c) => c.join()) : []);
    for (const [k, b] of this.ball) b.el.classList.toggle('dim', end && !line.has(k));
    this.set('.rings', end ? v.line.map(([c, r], i) => `<circle cx="${X(c)}" cy="${Y(r)}" r="21" style="animation-delay:${i * 70}ms"/>`).join('') : '');
  }
  fall(el, row) {
    if (calm()) { sfx.chip(); return; }
    const ms = fallMs(row);
    const y = TOP - Y(row);
    el.animate([
      { transform: `translateY(${y}px)`, easing: 'cubic-bezier(.45,0,.9,.55)' },
      { transform: 'translateY(0)', offset: 0.74, easing: 'ease-out' },
      { transform: `translateY(${y * 0.045}px)`, offset: 0.87, easing: 'ease-in' },
      { transform: 'translateY(0)' }], { duration: ms });
    this.later(ms * 0.74, () => sfx.chip());
    // Das Ergebnis steht erst da, wenn die letzte Murmel liegt.
    if (this.v.phase === 'end') { this.hold = Date.now() + ms - 5; this.later(ms, () => this.render()); }
  }
  // Neue Runde: Die alten Murmeln laufen unten heraus.
  drain(anim) {
    this.old.innerHTML = '';
    if (anim && !calm()) {
      for (const { el } of this.ball.values()) { el.classList.remove('dim'); this.old.append(el); }
      this.old.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(330px)' }], { duration: 420, easing: 'cubic-bezier(.5,0,.9,.6)' }).onfinish = () => { this.old.innerHTML = ''; };
    } else for (const { el } of this.ball.values()) el.remove();
    this.ball.clear();
  }

  // Schwebende Murmel, Fallweg und Landeplatz
  renderHover() {
    const { v } = this;
    const hint = v.hint && v.hint.col !== undefined && this.mine ? v.hint.col : null;
    const sure = this.mine && this.aim !== null ? this.aim : hint;
    const on = v.phase === 'play' && !this.pend;
    let col = sure ?? (on ? this.spot[v.turn] : 3);
    if (sure === null && on && !this.free(col)) col = [0, 1, 2, 3, 4, 5, 6].filter((c) => this.free(c)).sort((a, b) => Math.abs(a - col) - Math.abs(b - col))[0];
    this.set('.hover', on ? `<g class="hv" data-s="${v.seq}">${marble(v.turn)}</g>` : '');
    const el = this.hover.firstElementChild;
    if (el) el.style.transform = at(X(col), TOP);
    const target = sure !== null && this.free(sure) ? sure : null;
    for (const g of this.el.querySelectorAll('.glass path, .rim path')) g.classList.toggle('on', Number(g.dataset.c) === sure);
    const y = target === null ? 0 : Y(v.tubes[target].length);
    this.path.setAttribute('d', target === null ? '' : `M${X(target)} 64V${y - 28}`);
    if (v.phase === 'play') this.set('.rings', target === null ? '' : `<circle class="land" cx="${X(target)}" cy="${y}" r="19"/>`);
  }

  renderText() {
    const { v } = this;
    this.el.querySelector('.rd').textContent = `Runde ${v.round}`;
    if (Date.now() < this.hold) return; // die letzte Murmel fällt noch
    const h = headline(v);
    this.set('.l1', (this.mine && v.hint ? ICON.bulb : '') + esc(h.big));
    this.set('.l2', esc(h.small));
    const plate = (i) => `<div class="pl${v.turn === i ? ' on' : ''}${v.winner === i ? ' won' : ''}">${icon(i)}<span class="nm">${i === v.me ? 'Du' : esc(v.players[i].name)}</span><b aria-label="${v.score[i]} gewonnen">${v.score[i]}</b></div>`;
    this.set('.plates', v.me === 1 ? plate(1) + plate(0) : plate(0) + plate(1));
    const host = this.session && this.session.isHost;
    if (v.phase === 'end') {
      this.set('.acts', (v.me === null ? '' : '<button type="button" class="vb hot" data-ui="next">Noch eine Runde</button>') + (host ? '<button type="button" class="vb" data-ui="lobby">Zum Warteraum</button>' : ''));
      const key = `${this.ctx.gameId}/${v.round}`;
      if (this.cheered !== undefined && this.cheered !== key && v.winner === v.me && v.me !== null) sfx.win();
      this.cheered = key;
      return;
    }
    this.cheered = null;
    const may = this.mine && !v.hint && this.asking === null && (!v.hints || v.hints[v.me] > 0);
    this.set('.acts', v.cfg.tips === 'aus' || v.me === null ? '' : `<button type="button" class="vb hot" data-ui="tip" ${may ? '' : 'disabled'}>${ICON.bulb}${tipLabel(v)}</button>`);
  }

  // ---------- Eingaben ----------
  bindTubes() {
    const col = (e) => {
      const b = this.bd.getBoundingClientRect();
      if (e.clientY < b.top - 50 || e.clientY > b.bottom + 50 || e.clientX < b.left - 30 || e.clientX > b.right + 30) return null;
      return Math.max(0, Math.min(COLS - 1, Math.floor((((e.clientX - b.left) / b.width) * W - 8) / 52)));
    };
    const aim = (c) => { if (this.aim === c) return; this.aim = c; if (this.v) this.renderHover(); };
    this.bd.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary) return;
      this.down = e.pointerId;
      this.bd.setPointerCapture(e.pointerId);
      aim(col(e));
    });
    this.bd.addEventListener('pointermove', (e) => { if (this.down === e.pointerId || (this.down === undefined && e.pointerType === 'mouse')) aim(col(e)); });
    this.bd.addEventListener('pointerup', (e) => {
      if (this.down !== e.pointerId) return;
      this.down = undefined;
      this.up = Date.now();
      const c = col(e);
      aim(e.pointerType === 'mouse' ? c : null);
      if (c !== null) this.drop(c);
    });
    this.bd.addEventListener('pointercancel', () => { this.down = undefined; aim(null); });
    this.bd.addEventListener('pointerleave', () => { if (this.down === undefined) aim(null); });
    this.bd.addEventListener('contextmenu', (e) => e.preventDefault());
    // Tastatur und Vorleseprogramme
    this.bd.addEventListener('focusin', (e) => { if (e.target.matches('.tube:focus-visible')) aim(Number(e.target.dataset.c)); });
    this.bd.addEventListener('focusout', () => aim(null));
    this.bd.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      const c = e.target.dataset.c;
      if (!step || c === undefined) return;
      e.preventDefault();
      this.tubeEls[(Number(c) + step + COLS) % COLS].focus();
    });
  }
  drop(col) {
    if (!this.v || !this.session || !this.mine || this.session.busy) return;
    if (!this.free(col)) { this.ctx.toast('Die Röhre ist voll.'); return; }
    // Bei Mitspielern antwortet der Spielleiter erst gleich; die Murmel fällt trotzdem sofort.
    if (!this.session.isHost) this.pend = { col };
    this.session.act({ t: 'drop', col });
    if (this.pend) this.render();
  }

  click(e) {
    const b = e.target.closest('button');
    if (!b || !this.v) { if (e.target === this.layEl) this.close(); return; }
    if (b.dataset.c !== undefined) { if (Date.now() - (this.up || 0) > 600) this.drop(Number(b.dataset.c)); return; }
    switch (b.dataset.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'close': this.close(); break;
      case 'tip': this.asking = this.v.seq; this.session.act({ t: 'hint' }); this.renderText(); break;
      case 'next': this.session.act({ t: 'next' }); break;
      case 'proxy': this.session.setProxy(Number(b.dataset.seat), !!b.dataset.on); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip();
        this.menu();
        break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die Partie und ihr Punktestand sind dann weg, der Raum bleibt.</p><button type="button" class="vb hot" data-ui="lobby">Beenden</button><button type="button" class="vb" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }

  // ---------- Blätter ----------
  menu() {
    const m = (ui, label) => `<button type="button" class="vb" data-ui="${ui}">${label}</button>`;
    this.open(`<h3>Menü</h3>${m('rules', 'Regeln')}${m('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${this.session.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}${m('close', 'Schließen')}`);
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
