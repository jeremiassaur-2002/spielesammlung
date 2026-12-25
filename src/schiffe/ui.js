// Schiffe: die Badewanne auf dem Bildschirm. Zeichnet nur, was der Spielleiter schickt. Beim Aufstellen liegt der Entwurf
// auf dem eigenen Handy, erst „Fertig“ schickt ihn ab.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { nameOf } from '../names.js';
import { makeDice } from '../partie.js';
import { FLEETS, N, SIZE, cellsOf, clamp, clashes, inside, randomFleet, turned } from './wanne.js';
import { bestShot } from './bots.js';
import { C, H, ICON, W, X0, Y0, alarm, boat, chip, marks, miniSVG, place as lies, ring, tubSVG } from './art.js';
import { boatLabel, cellLabel, dryIn, esc, fleetLine, headline, notices, rulesHTML, seen, subline, sunkIn, tubName } from './text.js';

const CLOSE = '<button type="button" class="kb" data-ui="close">Schließen</button>';
const DRAFT = 'zst.schiffe.entwurf';
const rnd = makeDice();

export class Bath {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, partie: null, lost: false, pend: false, aim: null, tip: null, own: false, draft: null, html: {}, focus: 44, top: -1, timers: new Set() });
    const name = nameOf('schiffe');
    root.innerHTML = `<div class="sv">
      <header class="kh"><button type="button" class="ki" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="hd"><b style="font-size:max(15px, min(29px, ${Math.floor(560 / name.length)}px, (100vw - 128px) / ${(name.length / 2).toFixed(1)}))">${esc(name)}</b><span class="rd"></span></div><button type="button" class="ki" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="nt" role="status"></div>
      <div class="stage"><div class="tub">${tubSVG()}<div class="cells" role="group"></div></div></div>
      <div class="foot"><div class="say" aria-live="polite"><b class="l1"></b><span class="l2"></span></div><div class="pan"></div></div>
      <div class="lay" hidden></div></div>`;
    this.el = root.firstElementChild;
    const q = (s) => this.el.querySelector(s);
    Object.assign(this, { tub: q('.tub'), boatsEl: q('.tub .boats'), layEl: q('.lay') });
    q('.cells').innerHTML = Array.from({ length: N }, (_, c) => `<button type="button" data-c="${c}" tabindex="${c === this.focus ? 0 : -1}"></button>`).join('');
    this.cells = [...this.el.querySelectorAll('.cells button')];
    this.el.addEventListener('click', (e) => this.click(e));
    this.keys = (e) => { if (e.key === 'Escape' && !this.layEl.hidden) this.close(); };
    document.addEventListener('keydown', this.keys);
    this.bind();
  }
  connect(partie) { this.partie = partie; }
  destroy() { document.removeEventListener('keydown', this.keys); for (const t of this.timers) clearTimeout(t); }
  set(sel, html) {
    if (this.html[sel] === html) return;
    this.html[sel] = html;
    this.el.querySelector(sel).innerHTML = html;
  }
  get fleet() { return FLEETS[this.v.cfg.flotte]; }
  get gap() { return this.v.cfg.abstand === 'ja'; }
  get placing() { const { v } = this; return v.phase === 'place' && v.me !== null && !v.ready[v.me] && !this.pend; }
  get mine() { const { v } = this; return v.phase === 'play' && v.me !== null && v.turn === v.me && !this.pend && !this.lost; }
  // Wessen Wanne groß zu sehen ist
  get owner() { const { v } = this; const foe = v.me === null ? 1 : 1 - v.me; return (v.phase === 'place' && v.me !== null) || this.own ? 1 - foe : foe; }
  get aiming() { const { v } = this; return v.phase === 'play' && v.me !== null && this.owner !== v.me && !this.pend; }

  // ---------- Neuer Stand ----------
  show(view, m) {
    const v = { ...view, me: m.me === 0 || m.me === 1 ? m.me : null, away: m.away, players: this.ctx.roster };
    const old = this.v; this.v = v;
    const same = old && old.round === v.round && old.phase === v.phase && old.turn === v.turn && old.shots.flat().length === v.shots.flat().length && (v.me === null || old.ready[v.me] === v.ready[v.me]);
    if (!same || !this.partie.busy) this.pend = false;
    if (!old || old.round !== v.round || old.phase !== v.phase) { this.own = false; this.aim = null; this.tip = null; }
    // Ist man wieder dran, liegt die Wanne des anderen vorn.
    if (old && v.turn === v.me && old.turn !== v.me) this.own = false;
    if (this.aim !== null && v.me !== null && v.shots[v.me].some((x) => x[0] === this.aim)) this.aim = null;
    if (v.phase === 'place' && v.me !== null && (!this.draft || this.draft.k !== this.key)) this.draft = this.oldDraft();
    if (old) this.sound(old, v);
    this.render();
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.pend = false; this.ctx.toast(err); }
    if (this.v) this.render();
  }
  sound(old, v) {
    if (!v.last || old.round !== v.round || old.shots.flat().length === v.shots.flat().length) return;
    if (v.phase === 'end' && v.winner === v.me) { sfx.bomb(); this.later(500, sfx.win); return; }
    if (v.last.r) sfx.bomb(); else sfx.deal(3);
  }
  later(ms, f) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); }

  // ---------- Entwurf der Aufstellung ----------
  get key() { return `${this.ctx.gameId}/${this.v.round}`; }
  oldDraft() {
    const { fleet, v } = this; const mine = v.boats[v.me];
    const ok = (l) => Array.isArray(l) && l.length === fleet.length && l.every((b, i) => b && Number.isInteger(b.x) && Number.isInteger(b.y) && typeof b.hoch === 'boolean' && inside(fleet[i], b));
    if (ok(mine)) return { k: this.key, boats: mine };
    try { const d = JSON.parse(localStorage.getItem(DRAFT)); if (d && d.k === this.key && ok(d.boats)) return d; } catch { /* dann eben neu */ }
    return { k: this.key, boats: randomFleet(fleet, this.gap, rnd) };
  }
  setDraft(boats) {
    this.draft = { k: this.key, boats };
    try { localStorage.setItem(DRAFT, JSON.stringify(this.draft)); } catch { /* geht auch ohne */ }
    this.render();
  }
  move(i, b) { this.top = i; this.setDraft(this.draft.boats.map((x, k) => (k === i ? b : x))); }

  // ---------- Zeichnen ----------
  render() {
    const { v, owner } = this;
    const place = v.phase === 'place';
    const clash = place && v.me !== null && !v.ready[v.me] ? clashes(this.fleet, this.draft.boats, this.gap) : [];
    this.el.querySelector('.rd').textContent = subline(v, owner);
    this.set('.nt', notices(v, this.lost).map((x) => `<p>${esc(x.text)}${x.act ? ` <button type="button" data-ui="${x.act}">${x.label}</button>` : ''}</p>`).join(''));
    this.renderBoats(clash);
    const shots = place ? [] : v.shots[1 - owner];
    const last = v.phase === 'play' && v.last && v.last.seat === 1 - owner ? v.last.c : null;
    this.set('.tub .marks', marks(shots, { last, dry: v.phase === 'play' && owner !== v.me ? dryIn(v, owner) : [] }));
    this.set('.tub .alarm', clash.map((i) => alarm(this.fleet[i], this.draft.boats[i])).join(''));
    this.renderAim();
    this.el.querySelector('.cells').hidden = place;
    if (!place) { const { m } = seen(v, owner); this.cells.forEach((b, c) => b.setAttribute('aria-label', cellLabel(v, owner, c, m))); }
    this.el.querySelector('.cells').setAttribute('aria-label', tubName(v, owner));
    this.renderText(clash);
    this.set('.pan', this.panel(clash));
  }
  renderBoats(clash) {
    const { v, owner, fleet } = this;
    const place = v.phase === 'place';
    const list = place ? (v.me === null ? [] : v.ready[v.me] ? v.boats[v.me] : this.draft.boats) : v.boats[owner] || [];
    const sunk = place ? [] : sunkIn(v, owner);
    const live = this.placing;
    // Beim Aufstellen bleiben die Boote dieselben Elemente, damit sie sanft an ihren neuen Platz rutschen.
    const id = `${this.key}/${v.phase}/${owner}/${list.map((b) => (b ? 1 : 0)).join('')}/${live}`;
    if (this.html.boats !== id) {
      this.html.boats = id;
      this.boatsEl.innerHTML = list.map((b, i) => (b ? boat(fleet[i], b).replace('<g ', `<g data-b="${i}"${live ? ' role="button" tabindex="0"' : ''} `) : '')).join('');
    }
    // Das zuletzt angefasste Boot liegt obenauf.
    const top = live && this.boatsEl.querySelector(`[data-b="${this.top}"]`);
    if (top && top !== this.boatsEl.lastElementChild && document.activeElement !== top) this.boatsEl.append(top);
    for (const g of [...this.boatsEl.children]) {
      const i = Number(g.dataset.b);
      g.style.transform = lies(list[i]);
      g.classList.toggle('low', !!sunk[i]);
      g.classList.toggle('up', !!this.drag && this.drag.i === i && this.drag.moved);
      if (live) g.setAttribute('aria-label', boatLabel(fleet[i], list[i], clash.includes(i)));
    }
  }
  renderAim() {
    const show = this.aim !== null && this.v.phase === 'play' && this.owner !== this.v.me;
    this.set('.tub .aim', show ? ring(this.aim) : '');
    this.tub.classList.toggle('wait', this.pend);
  }
  renderText(clash) {
    const h = headline(this.v, { clash: clash.length > 0, aim: this.aim, tip: this.tip });
    this.set('.l1', esc(h.big));
    this.set('.l2', esc(h.small));
  }
  // Alles unter dem Text: beim Aufstellen Knöpfe, danach die kleine Wanne, die Flotte und „Feuer!“
  panel(clash) {
    const { v, owner, fleet } = this;
    const kb = (ui, label, { hot = false, off = false } = {}) => `<button type="button" class="kb${hot ? ' hot' : ''}" data-ui="${ui}"${off ? ' disabled' : ''}>${label}</button>`;
    if (v.phase === 'place') {
      if (v.me === null) return '';
      return `<div class="acts">${v.ready[v.me] ? kb('undo', 'Doch noch umstellen', { off: this.pend }) : kb('mix', 'Neu mischen', { off: this.pend }) + kb('done', 'Fertig', { hot: true, off: this.pend || clash.length > 0 })}</div>`;
    }
    const other = 1 - owner;
    const last = v.phase === 'play' && v.last && v.last.seat === owner ? v.last.c : null;
    const mini = `<button type="button" class="mini" data-ui="swap" aria-label="${esc(tubName(v, other))} groß zeigen">${miniSVG(fleet, v.boats[other], v.shots[owner], last)}<span>${esc(tubName(v, other))}${ICON.zoom}</span></button>`;
    const sunk = sunkIn(v, owner);
    const host = this.partie.isHost; const more = this.ctx.roster.length > 2;
    const acts = v.phase === 'end'
      ? (v.bots[0] && v.bots[1] ? '<p>Gleich geht es weiter.</p>' : v.me === null ? '' : kb('next', 'Noch eine Runde', { hot: true })) + (host ? kb(more ? 'others' : 'lobby', more ? 'Andere spielen' : 'Zum Warteraum') : '')
      : v.me === null ? '' : owner === v.me ? kb('swap', 'Zurück zum Zielen')
        : (v.cfg.tipps === 'an' ? `<button type="button" class="kb bulb" data-ui="tip" aria-label="Tipp"${this.mine ? '' : ' disabled'}>${ICON.bulb}</button>` : '') + kb('fire', 'Feuer!', { hot: true, off: !this.mine || this.aim === null });
    return `${mini}<div class="side"><div class="fl"><b>${esc(fleetLine(v, owner))}</b><div class="chips">${fleet.map((n, i) => chip(n, sunk[i])).join('')}</div></div><div class="acts${v.phase === 'end' ? ' col' : ''}">${acts}</div></div>`;
  }

  // ---------- Eingaben ----------
  // Stelle in der Wanne, in Feldern gemessen
  point(e) { const b = this.tub.getBoundingClientRect(); return { x: (((e.clientX - b.left) / b.width) * W - X0) / C, y: (((e.clientY - b.top) / b.height) * H - Y0) / C }; }
  cellOf(p, slack = 0) { const x = Math.floor(p.x); const y = Math.floor(p.y); return p.x > -slack && p.y > -slack && p.x < SIZE + slack && p.y < SIZE + slack ? Math.max(0, Math.min(SIZE - 1, y)) * SIZE + Math.max(0, Math.min(SIZE - 1, x)) : -1; }
  // Boot unter dem Finger, sonst das nächste, das höchstens ein halbes Feld daneben liegt
  boatAt(p) {
    let best = null;
    this.draft.boats.forEach((b, i) => cellsOf(this.fleet[i], b).forEach((c, k) => {
      const dx = Math.max(0, Math.abs(p.x - (c % SIZE) - 0.5) - 0.5); const dy = Math.max(0, Math.abs(p.y - Math.floor(c / SIZE) - 0.5) - 0.5);
      const d = Math.hypot(dx, dy);
      if (d <= 0.5 && (!best || d < best.d || (d === best.d && best.i !== this.top))) best = { d, i, k };
    }));
    return best;
  }
  bind() {
    const { tub } = this;
    tub.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary || !this.v) return;
      const p = this.point(e);
      if (this.placing) {
        const hit = this.boatAt(p);
        if (!hit) return;
        this.drag = { id: e.pointerId, i: hit.i, grip: hit.k, from: p, b: this.draft.boats[hit.i], moved: false };
      } else if (this.aiming) {
        const c = this.cellOf(p, 0.4);
        if (c < 0) return;
        this.drag = { id: e.pointerId, c, before: this.aim, moved: false };
        if (c !== this.aim) this.target(c);
      } else return;
      tub.setPointerCapture(e.pointerId);
    });
    tub.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const p = this.point(e);
      if (d.b) {
        if (!this.placing) return;
        if (!d.moved && Math.hypot(p.x - d.from.x, p.y - d.from.y) < 0.35) return;
        d.moved = true;
        const to = clamp(this.fleet[d.i], { x: d.b.x + Math.round(p.x - d.from.x), y: d.b.y + Math.round(p.y - d.from.y), hoch: d.b.hoch });
        const now = this.draft.boats[d.i];
        if (to.x !== now.x || to.y !== now.y) this.move(d.i, to); else this.render();
      } else if (this.aiming) {
        const c = this.cellOf(p, 0.4);
        if (c >= 0 && c !== d.c) { d.c = c; d.moved = true; this.target(c); }
      }
    });
    tub.addEventListener('pointerup', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.drag = null; this.upAt = Date.now();
      if (d.b) { if (!d.moved && this.placing) this.turn(d.i, d.grip); else this.render(); if (d.moved) sfx.card(); } else if (!d.moved && d.before === d.c) this.fire();
    });
    tub.addEventListener('pointercancel', () => { const d = this.drag; this.drag = null; if (d && d.b && d.moved && this.placing) this.move(d.i, d.b); else if (this.v) this.render(); });
    tub.addEventListener('contextmenu', (e) => e.preventDefault());
    // Tastatur und Vorleseprogramme: Pfeile schieben ein Boot oder laufen über die Felder, Eingabe dreht oder zielt.
    tub.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const g = e.target.closest('[data-b]');
      if (g) {
        if (!this.placing) return;
        const i = Number(g.dataset.b); const b = this.draft.boats[i];
        if (step) this.move(i, clamp(this.fleet[i], { x: b.x + step[0], y: b.y + step[1], hoch: b.hoch }));
        else if (e.key === 'Enter' || e.key === ' ') this.turn(i, 0);
        else return;
        e.preventDefault();
        return;
      }
      if (!step || e.target.dataset.c === undefined) return;
      e.preventDefault();
      const c = Number(e.target.dataset.c); const x = (c % SIZE) + step[0]; const y = Math.floor(c / SIZE) + step[1];
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
      this.cells[this.focus].tabIndex = -1;
      this.focus = y * SIZE + x;
      this.cells[this.focus].tabIndex = 0;
      this.cells[this.focus].focus();
    });
  }
  turn(i, grip) { sfx.chip(); this.move(i, turned(this.fleet[i], this.draft.boats[i], grip)); }
  // Ziel setzen; wohin schon geschossen wurde, geht nicht.
  target(c) {
    if (this.v.shots[this.v.me].some((x) => x[0] === c)) return;
    this.aim = c; this.tip = null;
    this.renderAim(); this.renderText([]); this.set('.pan', this.panel([]));
  }
  fire() {
    if (!this.mine || this.aim === null || this.partie.busy) return;
    const c = this.aim;
    this.pend = !this.partie.isHost;
    this.partie.act({ t: 'schuss', c });
    if (this.pend) this.render();
  }

  click(e) {
    if (e.target === this.layEl) { this.close(); return; }
    const b = e.target.closest('button');
    if (!b || !this.v) return;
    if (b.dataset.c !== undefined) { // nur ohne Finger oder Maus: Tastatur und Vorleseprogramme
      if (Date.now() - (this.upAt || 0) < 600 || !this.aiming) return;
      const c = Number(b.dataset.c); if (c === this.aim) this.fire(); else this.target(c);
      return;
    }
    switch (b.dataset.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'close': this.close(); break;
      case 'mix': sfx.deal(6); this.setDraft(randomFleet(this.fleet, this.gap, rnd)); break;
      case 'done': if (!this.placing) break; this.pend = !this.partie.isHost; this.partie.act({ t: 'flotte', boats: this.draft.boats }); this.render(); break;
      case 'undo': this.draft = { k: this.key, boats: this.v.boats[this.v.me] }; this.partie.act({ t: 'zurueck' }); break;
      case 'swap': this.own = !this.own; this.html['.tub .marks'] = null; this.render(); break;
      case 'fire': this.fire(); break;
      case 'tip': if (this.mine) { this.target(bestShot(this.v, this.v.me, rnd)); this.tip = this.aim; this.renderText([]); } break;
      case 'next': this.partie.act({ t: 'weiter' }); break;
      case 'back': this.partie.back(); break;
      case 'proxy': this.partie.setProxy(Number(b.dataset.seat), !!b.dataset.on); this.close(); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip();
        this.menu('sound');
        break;
      case 'others': this.open('<h3>Andere spielen lassen</h3><p>Alle kommen zurück in den Warteraum. Unter „Plätze ändern“ setzt du die zwei nach vorn, die als Nächste spielen. Die gewonnenen Runden sind dann weg.</p><button type="button" class="kb hot" data-ui="lobby">Zum Warteraum</button>' + CLOSE); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die Partie und die gewonnenen Runden sind dann weg, der Raum bleibt.</p><button type="button" class="kb hot" data-ui="lobby">Beenden</button><button type="button" class="kb" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }

  // ---------- Blätter ----------
  menu(focus) {
    const { v } = this;
    const m = (ui, label, more = '') => `<button type="button" class="kb" data-ui="${ui}"${more}>${label}</button>`;
    // Der Spielleiter kann für Leute, die nicht mehr ziehen, einen Computer spielen lassen.
    const stand = !this.partie.isHost ? '' : [0, 1].map((i) => (v.bots[i] || i === v.me || v.away[i] === 'offline' ? '' : m('proxy', esc(v.away[i] ? `${v.players[i].name} spielt wieder selbst` : `Computer für ${v.players[i].name} spielen lassen`), ` data-seat="${i}" data-on="${v.away[i] ? '' : 1}"`))).join('');
    const score = v.score[0] + v.score[1] ? `<p>Gewonnene Runden: ${[0, 1].map((i) => `${i === v.me ? 'du' : esc(v.players[i].name)} ${v.score[i]}`).join(', ')}</p>` : '';
    this.open(`<h3>Menü</h3>${score}${m('rules', 'Regeln')}${m('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${stand}${this.partie.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}${m('close', 'Schließen')}`);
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
