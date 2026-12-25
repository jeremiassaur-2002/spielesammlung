// Tic Tac Toe: das Blatt Papier. Zeichnet nur, was der Spielleiter schickt; einzig das eigene Zeichen steht schon beim Loslassen.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { nameOf } from '../names.js';
import { PENS, legalCells } from './rules.js';
import { isBig } from './board.js';
import { SIZE, ICON, boardSVG, markAt, bigMark, strike, spotOf, cellAt, fieldBox } from './art.js';
import { esc, headline, refusal, cellLabel, tipLabel, notices, plateHTML, pensHTML, rulesHTML } from './text.js';

const CLOSE = '<button type="button" class="tk" data-ui="close">Schließen</button>';
const PEN_KEY = 'zst.tictactoe.stift';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const myPen = () => { try { const x = JSON.parse(localStorage.getItem(PEN_KEY)); return Number.isInteger(x) && PENS[x] ? x : null; } catch { return null; } };
const box = ({ x, y, w }, cls, pad = 0) => `<rect class="${cls}" x="${x - pad}" y="${y - pad}" width="${w + 2 * pad}" height="${w + 2 * pad}" rx="${w > 60 ? 10 : 6}"/>`;

export class Sheet {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, partie: null, lost: false, aim: null, pend: null, asking: null, hold: 0, size: 0, timers: new Set(), marks: new Map(), bigs: new Map(), html: {} });
    const name = nameOf('tictactoe');
    root.innerHTML = `<div class="tt">
      <header class="th"><button type="button" class="ti" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="tn"><b style="font-size:${Math.min(34, Math.floor(560 / name.length))}px">${esc(name)}</b><span class="rd"></span></div><button type="button" class="ti" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="nt" role="status"></div><div class="ps"></div>
      <div class="stage"><div class="bd"></div></div>
      <div class="foot"><div class="say" aria-live="polite"><b class="l1"></b><span class="l2"></span></div><div class="acts"></div></div>
      <div class="lay" hidden></div></div>`;
    this.el = root.firstElementChild;
    this.bd = this.el.querySelector('.bd');
    this.layEl = this.el.querySelector('.lay');
    this.el.addEventListener('click', (e) => this.click(e));
    this.keys = (e) => { if (e.key === 'Escape' && !this.layEl.hidden) this.close(); };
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

  // ---------- Neuer Stand ----------
  show(view, m) {
    const v = { ...view, me: m.me === 0 || m.me === 1 ? m.me : null, q: m.q, away: m.away, players: this.ctx.roster };
    const first = !this.v;
    const fresh = first || v.q !== this.v.q;
    this.v = v;
    if (fresh || !this.partie.busy) { this.pend = null; this.asking = null; }
    if (first || this.size !== v.cells.length) this.build(v.cells.length);
    this.render(first);
    if (first) this.wishPen();
    if (this.sheet === 'pens') this.pens();
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.pend = null; this.asking = null; this.ctx.toast(err); }
    if (this.v) this.render();
  }
  // Der Stift vom letzten Mal, falls er noch frei ist.
  wishPen() {
    const { v } = this; const c = myPen();
    if (v.me === null || c === null || v.pens[v.me] === c || (v.pens[1 - v.me] === c && !v.bots[1 - v.me])) return;
    this.partie.act({ t: 'stift', c });
  }
  get mine() { const { v } = this; return v.phase === 'play' && v.me !== null && v.turn === v.me && !this.pend && !this.lost; }

  build(n) {
    this.size = n;
    const h = n === 9 ? 57 : 17.5;
    this.marks.clear(); this.bigs.clear();
    for (const k of Object.keys(this.html)) if (k.startsWith('.bd')) delete this.html[k];
    this.bd.innerHTML = `${boardSVG(n)}<div class="cs" role="group" aria-label="Spielfeld">${Array.from({ length: n }, (_, i) => { const p = spotOf(n, i); const pc = (x) => ((x / SIZE) * 100).toFixed(2); return `<button type="button" data-i="${i}" tabindex="${i ? -1 : 0}" style="left:${pc(p.x - h)}%;top:${pc(p.y - h)}%;width:${pc(2 * h)}%;height:${pc(2 * h)}%"></button>`; }).join('')}</div>`;
    this.cells = [...this.bd.querySelectorAll('.cs button')];
  }

  render(first = false) {
    const { v } = this;
    v.pens.forEach((c, i) => this.el.style.setProperty('--p' + i, PENS[c][0]));
    this.renderMarks(first);
    this.renderAim();
    const legal = new Set(this.mine ? legalCells(v) : []);
    this.cells.forEach((b, i) => { b.setAttribute('aria-label', cellLabel(v, i)); b.setAttribute('aria-disabled', String(!legal.has(i))); });
    this.set('.nt', notices(v, { away: v.away, lost: this.lost }).map((x) => `<p>${esc(x.text)}${x.act ? ` <button type="button" data-ui="${x.act}">${x.label}</button>` : ''}</p>`).join(''));
    this.renderText();
  }

  renderMarks(first) {
    const { v, pend, size } = this;
    const cells = pend ? v.cells.map((c, i) => (i === pend.i ? v.me : c)) : v.cells;
    // Neue Runde: Das alte Blatt verschwindet. Wurde nur der eigene Zug abgelehnt, geht nur dieses Zeichen weg.
    const gone = [...this.marks].filter(([i, m]) => cells[i] !== m.seat);
    if (gone.length === 1 && this.round === v.round) { gone[0][1].el.remove(); this.marks.delete(gone[0][0]); } else if (gone.length) this.wipe();
    this.round = v.round;
    const add = cells.flatMap((c, i) => (c !== null && !this.marks.has(i) ? [i] : []));
    const live = !first && add.length === 1;
    for (const i of add) {
      this.bd.querySelector('.marks').insertAdjacentHTML('beforeend', markAt(size, i, cells[i]));
      const el = this.bd.querySelector('.marks').lastElementChild;
      this.marks.set(i, { el, seat: cells[i] });
      if (live) this.draw(el);
    }
    const fields = v.fields || [];
    const won = fields.flatMap((f, i) => ((f === 0 || f === 1) && !this.bigs.has(i) ? [i] : []));
    for (const i of won) {
      const f = fields[i];
      this.bd.querySelector('.bigs').insertAdjacentHTML('beforeend', bigMark(i, f));
      const el = this.bd.querySelector('.bigs').lastElementChild;
      this.bigs.set(i, el);
      if (!first && won.length === 1) this.draw(el, live ? 260 : 0);
    }
    // Das Ergebnis steht erst da, wenn das letzte Zeichen gemalt ist.
    const over = v.phase === 'end' && this.phase === 'play';
    this.phase = v.phase;
    if (over && !calm()) { this.hold = Date.now() + (v.fields ? 900 : 520); this.later(this.hold - Date.now() + 5, () => this.render()); }
    const end = v.phase === 'end' && Date.now() >= this.hold;
    const line = new Set(end ? v.line : []);
    for (const [i, m] of this.marks) {
      const f = Math.floor(i / 9);
      m.el.classList.toggle('dim', size === 9 ? end && !line.has(i) : fields[f] !== null || end);
    }
    for (const [i, el] of this.bigs) el.classList.toggle('dim', end && v.line.length > 0 && !line.has(i));
    this.set('.bd .win', end && v.line.length ? strike(v.line, v.winner) : '');
  }
  draw(el, wait = 0) {
    el.classList.add('new');
    el.style.setProperty('--wait', wait + 'ms');
    if (wait) this.later(calm() ? 0 : wait, () => sfx.card()); else sfx.card();
  }
  wipe() {
    for (const g of ['.marks', '.bigs']) {
      const el = this.bd.querySelector(g);
      if (calm()) { el.innerHTML = ''; continue; }
      const old = el.cloneNode(true);
      old.classList.add('old');
      el.innerHTML = '';
      el.before(old);
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).onfinish = () => old.remove();
      this.later(400, () => old.remove());
    }
    this.marks.clear(); this.bigs.clear();
  }

  // Gelbe Felder, letzter Zug, Tipp und das blasse Zeichen unter dem Finger
  renderAim() {
    const { v, size } = this;
    const play = v.phase === 'play';
    const legal = play && !this.pend ? legalCells(v) : [];
    const fields = isBig(v) && v.count && legal.length ? [...new Set(legal.map((i) => Math.floor(i / 9)))] : [];
    this.set('.bd .tgt', fields.map((f) => box(fieldBox(f), fields.length > 1 || v.turn !== v.me ? 'soft' : '')).join(''));
    const show = v.last && play && v.last.seat !== v.me && !this.pend;
    const p = show ? spotOf(size, v.last.i) : null;
    this.set('.bd .lastc', p ? `<circle class="p${v.last.seat}" cx="${p.x}" cy="${p.y}" r="${p.r * 1.12}"/>` : '');
    const hint = this.mine && v.hint && v.hint.i !== undefined ? v.hint.i : null;
    const h = hint === null ? null : spotOf(size, hint);
    this.set('.bd .hintc', h ? box({ x: h.x - h.r, y: h.y - h.r, w: 2 * h.r }, '', size === 9 ? 3 : 0.5) : '');
    const ghost = this.mine && this.aim !== null && legal.includes(this.aim) ? this.aim : hint;
    this.set('.bd .ghost', ghost === null ? '' : markAt(size, ghost, v.me));
  }

  renderText() {
    const { v } = this;
    this.el.querySelector('.rd').textContent = `${isBig(v) ? 'Große Fassung' : 'Klassisch'}, Runde ${v.round}`;
    if (Date.now() < this.hold) return; // das letzte Zeichen wird noch gemalt
    const h = headline(v);
    const seat = v.phase === 'end' ? v.winner : v.turn;
    this.set('.l1', `<span class="${seat === null ? '' : 'p' + seat}">${esc(h.big)}</span>`);
    this.set('.l2', esc(h.small));
    this.set('.ps', (v.me === 1 ? [1, 0] : [0, 1]).map((i) => plateHTML(v, i)).join(''));
    const host = this.partie.isHost;
    if (v.phase === 'end') {
      const more = this.ctx.roster.length > 2;
      this.set('.acts', v.me === null && v.bots[0] && v.bots[1] ? '<p>Gleich geht es weiter.</p>'
        : (v.me === null ? '' : '<button type="button" class="tk hot" data-ui="next">Noch eine Runde</button>') + (host ? `<button type="button" class="tk" data-ui="${more ? 'swap' : 'lobby'}">${more ? 'Andere spielen lassen' : 'Zum Warteraum'}</button>` : ''));
      const key = `${this.ctx.gameId}/${v.round}`;
      if (this.cheered !== undefined && this.cheered !== key && v.winner !== null && v.winner === v.me) sfx.win();
      this.cheered = key;
      return;
    }
    this.cheered = null;
    const may = this.mine && !v.hint && this.asking === null && (!v.tips || v.tips[v.me] > 0);
    this.set('.acts', v.cfg.tipps === 'aus' || v.me === null ? '' : `<button type="button" class="tk hot" data-ui="tip"${may ? '' : ' disabled'}>${ICON.bulb}${tipLabel(v)}</button>`);
  }

  // ---------- Eingaben ----------
  bind() {
    const at = (e) => {
      if (!this.v) return null;
      const b = this.bd.getBoundingClientRect();
      const x = ((e.clientX - b.left) / b.width) * SIZE; const y = ((e.clientY - b.top) / b.height) * SIZE;
      return x < -16 || y < -16 || x > SIZE + 16 || y > SIZE + 16 ? null : cellAt(this.size, x, y, this.v.target);
    };
    const aim = (i) => { if (this.aim === i) return; this.aim = i; if (this.v) this.renderAim(); };
    this.bd.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary) return;
      this.down = e.pointerId;
      this.bd.setPointerCapture(e.pointerId);
      aim(at(e));
    });
    this.bd.addEventListener('pointermove', (e) => { if (this.down === e.pointerId || (this.down === undefined && e.pointerType === 'mouse')) aim(at(e)); });
    this.bd.addEventListener('pointerup', (e) => {
      if (this.down !== e.pointerId) return;
      this.down = undefined;
      this.up = Date.now();
      const i = at(e);
      aim(null);
      if (i !== null) this.put(i);
    });
    this.bd.addEventListener('pointercancel', () => { this.down = undefined; aim(null); });
    this.bd.addEventListener('pointerleave', () => { if (this.down === undefined) aim(null); });
    this.bd.addEventListener('contextmenu', (e) => e.preventDefault());
    // Tastatur und Vorleseprogramme: Pfeile laufen über das ganze Blatt.
    this.bd.addEventListener('focusin', (e) => { if (e.target.matches('button:focus-visible')) aim(Number(e.target.dataset.i)); });
    this.bd.addEventListener('focusout', () => aim(null));
    this.bd.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const i = Number(e.target.dataset.i);
      if (!step || !Number.isInteger(i)) return;
      e.preventDefault();
      const big = this.size === 81; const n = big ? 9 : 3;
      const f = Math.floor(i / 9); const c = i % 9;
      const x = ((big ? (f % 3) * 3 : 0) + (c % 3) + step[0] + n) % n;
      const y = ((big ? Math.floor(f / 3) * 3 : 0) + Math.floor(c / 3) + step[1] + n) % n;
      const to = big ? (Math.floor(y / 3) * 3 + Math.floor(x / 3)) * 9 + (y % 3) * 3 + (x % 3) : y * 3 + x;
      e.target.tabIndex = -1;
      this.cells[to].tabIndex = 0;
      this.cells[to].focus();
    });
  }
  put(i) {
    const { v, partie } = this;
    if (!v || !this.mine || partie.busy) return;
    const no = refusal(v, i);
    if (no) { this.ctx.toast(no); return; }
    // Bei Mitspielern antwortet der Spielleiter erst gleich; das Zeichen steht trotzdem sofort da.
    if (!partie.isHost) this.pend = { i };
    partie.act({ t: 'setz', i });
    if (this.pend) this.render();
  }

  click(e) {
    const b = e.target.closest('button');
    if (!b || !this.v) { if (e.target === this.layEl) this.close(); return; }
    if (b.dataset.i !== undefined) { if (Date.now() - (this.up || 0) > 600) this.put(Number(b.dataset.i)); return; }
    if (b.dataset.pen !== undefined) { this.takePen(Number(b.dataset.pen)); return; }
    switch (b.dataset.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'pens': this.pens(); break;
      case 'close': this.close(); break;
      case 'tip': this.asking = this.v.q; this.partie.act({ t: 'tipp' }); this.renderText(); break;
      case 'next': this.partie.act({ t: 'weiter' }); break;
      case 'back': this.partie.back(); break;
      case 'proxy': this.partie.setProxy(1 - this.v.me, !!b.dataset.on); this.close(); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip();
        this.menu();
        break;
      case 'swap': this.open('<h3>Andere spielen lassen</h3><p>Alle kommen zurück in den Warteraum. Unter „Plätze ändern“ setzt du die zwei nach vorn, die als Nächste spielen. Die Siege dieser Partie sind dann weg.</p><button type="button" class="tk hot" data-ui="lobby">Zum Warteraum</button>' + CLOSE); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die gezählten Siege sind dann weg, der Raum bleibt.</p><button type="button" class="tk hot" data-ui="lobby">Beenden</button><button type="button" class="tk" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }
  takePen(c) {
    if (this.v.me === null || this.v.pens[this.v.me] === c) return;
    try { localStorage.setItem(PEN_KEY, JSON.stringify(c)); } catch { /* egal */ }
    this.partie.act({ t: 'stift', c });
  }

  // ---------- Blätter ----------
  menu() {
    const { v } = this;
    const m = (ui, label, more = '') => `<button type="button" class="tk" data-ui="${ui}"${more}>${label}</button>`;
    const other = v.me === null ? null : 1 - v.me;
    const proxy = this.partie.isHost && other !== null && !v.bots[other] && v.away[other] !== 'offline'
      ? m('proxy', `${esc(v.players[other].name)}: ${v.away[other] ? 'wieder selbst spielen lassen' : 'Computer einspringen lassen'}`, ` data-on="${v.away[other] ? '' : 1}"`) : '';
    this.open(`<h3>Menü</h3>${m('rules', 'Regeln')}${v.me === null ? '' : m('pens', 'Stift wechseln')}${m('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${proxy}${this.partie.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}${m('close', 'Schließen')}`);
  }
  pens() {
    if (this.v.me === null) return;
    const had = document.activeElement && this.layEl.contains(document.activeElement) ? document.activeElement.dataset.pen : undefined;
    this.open(`<h3>Dein Stift</h3>${pensHTML(this.v)}<p>Eine vergebene Farbe kann kein anderer nehmen.</p><button type="button" class="tk hot" data-ui="close">Fertig</button>`, 'pens');
    const again = had === undefined ? null : this.layEl.querySelector(`[data-pen="${had}"]:not(:disabled)`);
    if (again) again.focus({ preventScroll: true });
  }
  open(html, kind = '') {
    if (this.layEl.hidden) this.back = document.activeElement;
    this.sheet = kind;
    this.layEl.innerHTML = `<div class="sh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    this.layEl.querySelector('button:not(:disabled)').focus({ preventScroll: true });
  }
  close() {
    this.sheet = '';
    this.layEl.hidden = true;
    this.layEl.innerHTML = '';
    if (this.back && this.back.isConnected) this.back.focus({ preventScroll: true });
  }
}
