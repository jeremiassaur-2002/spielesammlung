// Mühle: der Mühlstein auf dem Bildschirm. Zeichnet nur, was der Spielleiter schickt; einzig der eigene Zug liegt schon beim
// Loslassen da und wird zurückgenommen, falls der Spielleiter ihn ablehnt.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { nameOf } from '../names.js';
import { N, SPOT, count, targets, takeable } from './brett.js';
import { apply } from './rules.js';
import { W, H, TOP, R, ICON, at, band, basket, boardSVG, bun, crumbs, ears, icon, ring, tipPath, trail } from './art.js';
import { esc, headline, subline, stock, refusal, cellLabel, tipLabel, notices, rulesHTML } from './text.js';

const CLOSE = '<button type="button" class="mb" data-ui="close">Schließen</button>';
const px = ({ x, y }) => `translate(${x}px, ${y}px)`;
const pc = (x) => `${(x * 100).toFixed(2)}%`;

export class Millstone {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, partie: null, lost: false, sel: null, pick: null, aim: null, pend: false, asking: null, down: null, shown: null, deg: 0, focus: 0, timers: new Set(), buns: new Map(), html: {} });
    const name = nameOf('muehle');
    root.innerHTML = `<div class="ms">
      <header class="mh"><button type="button" class="mi" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="mt"><b style="font-size:${Math.min(32, Math.floor(420 / name.length))}px">${esc(name)}</b><span class="rd"></span></div><button type="button" class="mi" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="nt" role="status"></div><div class="ps"></div>
      <div class="stage"><div class="bd">${boardSVG()}<div class="cs" role="group" aria-label="Mühlstein mit 24 Punkten">${SPOT.map((_, c) => { const p = at(c); return `<button type="button" data-c="${c}" tabindex="${c ? -1 : 0}" style="left:${pc((p.x + W / 2 - 20) / W)};top:${pc((p.y + TOP - 20) / H)};width:${pc(40 / W)};height:${pc(40 / H)}"></button>`; }).join('')}</div></div></div>
      <div class="foot">${ears('l')}${ears('r')}<div class="say" aria-live="polite"><b class="l1"></b><span class="l2"></span></div><div class="acts"></div></div>
      <div class="lay" hidden></div></div>`;
    this.el = root.firstElementChild;
    const q = (s) => this.el.querySelector(s);
    Object.assign(this, { bd: q('.bd'), bunsEl: q('.bd .buns'), layEl: q('.lay'), cells: [...this.el.querySelectorAll('.cs button')] });
    this.el.addEventListener('click', (e) => this.click(e));
    this.keys = (e) => { if (e.key !== 'Escape') return; if (!this.layEl.hidden) this.close(); else if (this.sel !== null) { this.sel = null; this.draw(); } };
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
  get mine() { const { v } = this; return !!v && v.phase === 'play' && v.me !== null && v.turn === v.me && !this.pend && !this.lost; }

  // ---------- Neuer Stand ----------
  show(view, m) {
    const old = this.v;
    // Der eigene Zug ist unterwegs und liegt schon da: Einen Stand von davor nicht noch einmal zeigen.
    if (this.pend && this.partie.busy && old.round === view.round && view.count < old.count) return;
    this.pend = false;
    const fresh = !old || old.q !== m.q;
    this.raw = view;
    this.adopt({ ...view, me: m.me === 0 || m.me === 1 ? m.me : null, q: m.q, away: m.away, players: this.ctx.roster });
    if (fresh || !this.partie.busy) this.asking = null;
    this.draw();
  }
  // Übernimmt einen Stand. Die Wahl bleibt, solange sie noch passt.
  adopt(v) {
    const old = this.v;
    this.v = v;
    const same = old && old.round === v.round && old.count === v.count;
    if (!same || v.turn !== v.me) Object.assign(this, { sel: null, pick: null, aim: null, down: null });
    if (!this.mine) return;
    if (v.hint && v.hint.why && !(same && old.hint)) { this.sel = v.hint.from; this.pick = v.hint.at; } // Ein neuer Tipp wählt gleich mit
    if (v.take && this.pick === null) { const all = takeable(v.cells, 1 - v.me); if (all.length === 1) [this.pick] = all; }
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.pend = false; this.asking = null; this.ctx.toast(err); }
    if (this.v) this.draw();
  }

  // ---------- Brötchen ----------
  // Bringt die Brötchen auf den Stand von this.v: schieben, hinlegen, wegnehmen.
  bake() {
    const { v } = this; const old = this.shown;
    const gone = []; const came = [];
    if (old) v.cells.forEach((x, c) => { if (old.cells[c] === x) return; if (old.cells[c] !== null) gone.push(c); if (x !== null) came.push(c); });
    this.shown = { round: v.round, count: v.count, cells: [...v.cells] };
    if (!old || old.round !== v.round || gone.length + came.length > 3) { this.lay(); return; }
    for (const c of came) {
      const from = gone.findIndex((g) => old.cells[g] === v.cells[c]);
      if (from >= 0) {
        const [g] = gone.splice(from, 1); const el = this.buns.get(g);
        this.buns.delete(g); this.buns.set(c, el);
        this.bunsEl.append(el); // das geschobene liegt oben
        el.getBoundingClientRect(); // Startlage festhalten, sonst gibt es keine Bewegung
        el.style.transform = px(at(c));
      } else this.put(c, v.cells[c], true);
      sfx.card();
    }
    for (const g of gone) {
      const el = this.buns.get(g);
      this.buns.delete(g);
      el.classList.add('gone');
      sfx.deal(3);
      this.later(380, () => el.remove());
    }
    if (came.length && v.last && v.last.mills.length) {
      this.deg += 45;
      this.el.querySelector('.bd .turn').style.transform = `rotate(${this.deg}deg)`;
      this.later(120, () => sfx.magic());
    }
  }
  lay() {
    this.bunsEl.innerHTML = '';
    this.buns.clear();
    this.v.cells.forEach((x, c) => { if (x !== null) this.put(c, x, false); });
  }
  put(c, seat, live) {
    this.bunsEl.insertAdjacentHTML('beforeend', `<g class="bun"><g${live ? ' class="new"' : ''}>${bun(seat, R)}</g></g>`);
    const el = this.bunsEl.lastElementChild;
    el.style.transform = px(at(c));
    this.buns.set(c, el);
  }

  // ---------- Zeichnen ----------
  draw() {
    const { v } = this;
    this.bake();
    this.marks();
    const s = subline(v);
    const rd = this.el.querySelector('.rd');
    rd.textContent = s.text; rd.classList.toggle('hot', s.hot);
    this.set('.ps', (v.me === 1 ? [1, 0] : [0, 1]).map((i) => this.plate(i)).join(''));
    this.set('.nt', notices(v, this.lost).map((x) => `<p>${esc(x.text)}${x.act ? ` <button type="button" data-ui="${x.act}">${x.label}</button>` : ''}</p>`).join(''));
    this.texts();
    this.cheer();
  }
  plate(i) {
    const { v } = this; const n = v.score[i]; const on = v.turn === i || (v.phase === 'end' && v.winner === i);
    return `<div class="pl${on ? ' on' : ''}">${icon(i)}<div class="nm"><b>${i === v.me ? 'Du' : esc(v.players[i].name)}</b><span>${stock(v, i)}</span></div><i aria-label="${n} ${n === 1 ? 'Runde' : 'Runden'} gewonnen">${n}</i>${basket(i, v.hand[i] || count(v.cells, i))}</div>`;
  }
  // Alles, was unter und über den Brötchen liegt: Bänder, letzter Zug, Wahl, Ziele, Tipp
  marks() {
    const { v } = this; const l = v.last; const play = v.phase === 'play'; const { mine } = this;
    this.set('.bd .bands', l ? l.mills.map(band).join('') : '');
    this.set('.bd .crumbs', l ? l.took.map((c) => (v.cells[c] === null ? crumbs(c, 1 - l.seat) : '')).join('') : '');
    this.set('.bd .trail', l && play && !v.take && l.seat !== v.me ? trail(l) : '');
    const take = mine && v.take > 0; const drag = this.down && this.down.moved;
    const under = [];
    if (take) for (const c of takeable(v.cells, 1 - v.me)) under.push(ring(c, c === this.pick ? 'chosen' : 'can', c === this.pick ? 24 : 21.5));
    if (mine && this.sel !== null && !drag) under.push(ring(this.sel, 'sel', 23));
    const to = mine && this.sel !== null ? targets(v, v.me, this.sel) : [];
    for (const c of to) under.push(ring(c, `to${this.aim === c ? ' at' : ''}`, this.aim === c ? 24 : 11.5));
    this.set('.bd .marks', under.join(''));
    const over = [];
    if (mine && v.hand[v.me] && !v.take && this.aim !== null && v.cells[this.aim] === null) { const p = at(this.aim); over.push(`<g class="ghost" transform="translate(${p.x} ${p.y})">${bun(v.me, R)}</g>`); }
    const h = mine && v.hint && v.hint.why ? v.hint : null;
    if (h && !drag) {
      if (h.at !== null) over.push(ring(h.at, 'tip', 25));
      else { if (h.from !== null) over.push(tipPath(h.from, h.to)); over.push(ring(h.to, 'tip', 20)); }
    }
    this.set('.bd .aims', over.join(''));
    this.cells.forEach((b, c) => b.setAttribute('aria-label', cellLabel(v, c) + (c === this.sel || c === this.pick ? ', gewählt' : to.includes(c) ? ', erreichbar' : '')));
  }
  texts() {
    const { v } = this;
    const h = headline(v, { sel: this.mine ? this.sel : null, pick: this.pick });
    this.set('.l1', esc(h.big));
    this.set('.l2', esc(h.small));
    this.el.querySelector('.say').classList.toggle('mill', v.take > 0 || (v.phase === 'end' && v.winner === v.me));
    if (v.phase === 'end') {
      const host = this.partie.isHost; const more = this.ctx.roster.length > 2;
      this.set('.acts', v.bots[0] && v.bots[1] ? '<p>Gleich geht es weiter.</p>'
        : (v.me === null ? '' : '<button type="button" class="mb hot" data-ui="next">Noch eine Runde</button>') + (host ? `<button type="button" class="mb" data-ui="${more ? 'swap' : 'lobby'}">${more ? 'Andere spielen lassen' : 'Zum Warteraum'}</button>` : ''));
      return;
    }
    if (v.me === null) { this.set('.acts', ''); return; }
    const may = this.mine && !v.hint && this.asking === null && (!v.tips || v.tips[v.me] > 0);
    const tip = v.cfg.tipps === 'aus' ? '' : `<button type="button" class="mb" data-ui="tip"${may ? '' : ' disabled'}>${ICON.bulb}${tipLabel(v)}</button>`;
    const go = this.mine && v.take ? `<button type="button" class="mb red" data-ui="go"${this.pick === null ? ' disabled' : ''}>Dieses nehmen</button>` : '';
    this.set('.acts', `${go}${tip}${go && tip ? '' : '<button type="button" class="mb" data-ui="give">Aufgeben</button>'}`);
  }
  cheer() {
    const { v } = this; const key = v.phase === 'end' ? `${this.ctx.gameId}/${v.round}` : null;
    if (key && this.cheered === null && v.winner !== null && v.winner === v.me) sfx.win();
    this.cheered = key;
  }

  // ---------- Eingaben ----------
  point(e) {
    const b = this.bd.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * W - W / 2, y: ((e.clientY - b.top) / b.height) * H - TOP };
  }
  // Nächster Punkt, höchstens far entfernt
  near(p, far = 28, list = null) {
    let best = null; let d = far;
    for (let c = 0; c < N; c++) { if (list && !list.includes(c)) continue; const q = at(c); const x = Math.hypot(p.x - q.x, p.y - q.y); if (x < d) { d = x; best = c; } }
    return best;
  }
  get placing() { return this.mine && !this.v.take && this.v.hand[this.v.me] > 0; }
  bind() {
    const free = (p) => { const c = this.near(p); return c !== null && this.v.cells[c] === null ? c : null; };
    this.bd.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary || !this.mine) return;
      const p = this.point(e); const c = this.near(p);
      this.down = { id: e.pointerId, p, c, was: this.sel, moved: false };
      this.bd.setPointerCapture(e.pointerId);
      if (this.placing) { this.aim = free(p); this.marks(); return; }
      if (!this.v.take && c !== null && this.v.cells[c] === this.v.me && this.sel !== c) { this.sel = c; this.marks(); this.texts(); }
    });
    this.bd.addEventListener('pointermove', (e) => {
      if (!this.mine) return;
      const p = this.point(e); const d = this.down;
      if (this.placing) {
        if (d ? d.id !== e.pointerId : e.pointerType !== 'mouse') return;
        const c = free(p);
        if (c !== this.aim) { this.aim = c; this.marks(); }
        return;
      }
      if (!d || d.id !== e.pointerId || this.v.take || d.c === null || this.v.cells[d.c] !== this.v.me) return;
      if (!d.moved && Math.hypot(p.x - d.p.x, p.y - d.p.y) < 9) return;
      const el = this.buns.get(d.c);
      if (!d.moved) { d.moved = true; el.classList.add('held'); this.bunsEl.append(el); }
      el.style.transform = px(p);
      this.aim = this.near(p, 32, targets(this.v, this.v.me, d.c));
      this.marks();
    });
    this.bd.addEventListener('pointerup', (e) => {
      const d = this.down;
      if (!d || d.id !== e.pointerId) return;
      this.down = null; this.upAt = Date.now();
      const { aim } = this;
      this.aim = null;
      this.drop(d);
      if (!this.mine) return;
      if (this.placing) { const c = this.near(this.point(e)); if (aim !== null) this.play({ t: 'setz', to: aim }); else if (c !== null) this.touch(c); else this.marks(); return; }
      if (d.moved) { if (aim !== null) this.play({ t: 'zug', from: d.c, to: aim }); else this.marks(); return; }
      if (d.c === null) { if (this.sel !== null) { this.sel = null; this.marks(); this.texts(); } return; }
      if (!this.v.take && this.v.cells[d.c] === this.v.me) { if (d.was === d.c) this.sel = null; this.marks(); this.texts(); return; }
      this.touch(d.c);
    });
    this.bd.addEventListener('pointercancel', () => { const d = this.down; this.down = null; this.aim = null; if (d) this.drop(d); if (this.v) this.marks(); });
    this.bd.addEventListener('pointerleave', () => { if (!this.down && this.aim !== null) { this.aim = null; this.marks(); } });
    this.bd.addEventListener('contextmenu', (e) => e.preventDefault());
    // Tastatur und Vorleseprogramme: Pfeile laufen über die Linien des Bretts, Eingabe wählt.
    this.bd.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const c = Number(e.target.dataset.c);
      if (!step || !Number.isInteger(c)) return;
      e.preventDefault();
      const k = step[0] ? 0 : 1; const dir = step[k];
      const line = SPOT.flatMap((s, x) => (s[1 - k] === SPOT[c][1 - k] && (s[k] - SPOT[c][k]) * dir > 0 ? [x] : []));
      if (!line.length) return;
      const to = line.reduce((a, b) => (Math.abs(SPOT[a][k] - SPOT[c][k]) <= Math.abs(SPOT[b][k] - SPOT[c][k]) ? a : b));
      this.cells[this.focus].tabIndex = -1;
      this.focus = to;
      this.cells[to].tabIndex = 0;
      this.cells[to].focus();
    });
  }
  // Losgelassen: Das gezogene Brötchen gleitet an seinen Platz zurück (oder gleich weiter zum Ziel).
  drop(d) {
    const el = d.moved && this.buns.get(d.c);
    if (!el) return;
    el.classList.remove('held');
    el.getBoundingClientRect();
    el.style.transform = px(at(d.c));
  }
  // Angetippt: wählen oder ziehen
  touch(c) {
    const { v } = this;
    if (!this.mine) return;
    const no = refusal(v, c, this.sel);
    if (no) { this.ctx.toast(no); this.marks(); return; }
    if (v.take) { if (this.pick === c) this.play({ t: 'nimm', at: c }); else { this.pick = c; this.marks(); this.texts(); } return; }
    if (v.hand[v.me]) { this.play({ t: 'setz', to: c }); return; }
    if (v.cells[c] === v.me) { this.sel = this.sel === c ? null : c; this.marks(); this.texts(); return; }
    this.play({ t: 'zug', from: this.sel, to: c });
  }
  play(a) {
    const { v, partie } = this;
    if (!this.mine || partie.busy) { this.marks(); return; }
    // Bei Mitspielern antwortet der Spielleiter erst gleich; der Zug liegt trotzdem sofort da.
    if (partie.isHost) { partie.act(a); return; }
    const ahead = JSON.parse(JSON.stringify(this.raw));
    try { apply(ahead, v.me, a); } catch (e) { this.ctx.toast(e.message); this.marks(); return; }
    partie.act(a);
    // Ob die Runde vorbei ist, sagt erst der Spielleiter.
    if (ahead.phase === 'end') Object.assign(ahead, { phase: 'play', turn: 1 - v.me, winner: null, why: null, score: v.score, draws: v.draws });
    this.pend = true;
    this.adopt({ ...v, ...ahead });
    this.draw();
  }

  click(e) {
    const b = e.target.closest('button');
    if (!b || !this.v) { if (e.target === this.layEl) this.close(); return; }
    if (b.dataset.c !== undefined) { if (Date.now() - (this.upAt || 0) > 600) this.touch(Number(b.dataset.c)); return; }
    switch (b.dataset.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'close': this.close(); break;
      case 'go': if (this.pick !== null) this.play({ t: 'nimm', at: this.pick }); break;
      case 'tip': this.asking = this.v.q; this.partie.act({ t: 'tipp' }); this.texts(); break;
      case 'give': this.open(`<h3>Aufgeben?</h3><p>${esc(this.v.players[1 - this.v.me].name)} gewinnt dann diese Runde.</p><button type="button" class="mb red" data-ui="giveup" data-round="${this.v.round}">Aufgeben</button><button type="button" class="mb" data-ui="close">Weiterspielen</button>`); break;
      case 'giveup': this.close(); this.partie.act({ t: 'auf', round: Number(b.dataset.round) }); break;
      case 'next': this.partie.act({ t: 'weiter' }); break;
      case 'back': this.partie.back(); break;
      case 'proxy': this.partie.setProxy(Number(b.dataset.seat), !!b.dataset.on); this.close(); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip();
        this.menu('sound');
        break;
      case 'swap': this.open('<h3>Andere spielen lassen</h3><p>Alle kommen zurück in den Warteraum. Unter „Plätze ändern“ setzt du die zwei nach vorn, die als Nächste spielen. Die gewonnenen Runden sind dann weg.</p><button type="button" class="mb hot" data-ui="lobby">Zum Warteraum</button>' + CLOSE); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die Partie und die gewonnenen Runden sind dann weg, der Raum bleibt.</p><button type="button" class="mb hot" data-ui="lobby">Beenden</button><button type="button" class="mb" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }

  // ---------- Blätter ----------
  menu(focus) {
    const { v } = this;
    const m = (ui, label, more = '') => `<button type="button" class="mb" data-ui="${ui}"${more}>${label}</button>`;
    // Der Spielleiter kann für Leute, die nicht mehr ziehen, einen Computer spielen lassen.
    const stand = !this.partie.isHost ? '' : [0, 1].map((i) => (v.bots[i] || i === v.me || v.away[i] === 'offline' ? '' : m('proxy', esc(v.away[i] ? `${v.players[i].name} spielt wieder selbst` : `Computer für ${v.players[i].name} spielen lassen`), ` data-seat="${i}" data-on="${v.away[i] ? '' : 1}"`))).join('');
    this.open(`<h3>Menü</h3>${m('rules', 'Regeln')}${m('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${stand}${v.phase === 'play' && v.me !== null ? m('give', 'Aufgeben') : ''}${this.partie.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}${m('close', 'Schließen')}`);
    const again = focus && this.layEl.querySelector(`[data-ui="${focus}"]`);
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
