// Der Pokertisch. Zeichnet nur die eigene Sicht und meldet Wünsche an die Spielleitung.
import { cardName } from '../deck.js';
import { Tisch, seatBox, seatPoints, tableGeo } from '../ui/tisch.js';
import { cardSVG } from '../ui/karten.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { best5 } from './eval.js';
import { UNIT } from './config.js';
import { INK, GOLD, FELT, LINE, MENU, headSVG, openSVG, tileSVG, potSVG, betSVG, floorSVG } from './art.js';
import { place, cardAt, seatBoxes } from './layout.js';
import { esc, GAME, plus, chipsText, listText, actText, handOf, short, resultLines, rulesHTML } from './text.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const THEME = { rim: GOLD, felt: FELT, line: LINE, plate: INK, ink: '#fff', onPlate: GOLD, onInk: INK };
const CLOSE = '<button type="button" class="pk-btn" data-ui="close">Zurück zum Tisch</button>';

export class Table {
  constructor(root, ctx) {
    Object.assign(this, { root, ctx, partie: null, v: null, m: null, html: {}, timers: new Set(), to: null, plan: null, sent: false, boardKeys: [] });
    root.innerHTML = `<div class="pk">
      ${floorSVG()}
      <header class="pk-top"><button type="button" class="pk-ic" data-ui="menu" aria-label="Menü">${MENU}</button><div class="pk-title"><h1>${esc(GAME)}</h1><p class="pk-sub"></p></div><button type="button" class="pk-ic pk-q" data-ui="rules" aria-label="Regeln">?</button></header>
      <p class="pk-warn" role="status" hidden></p>
      <div class="pk-table"><div class="pk-tisch"></div><div class="pk-felt"><div class="pk-pot" aria-live="polite"></div><div class="pk-board" role="img"></div><div class="pk-bets"></div><div class="pk-own"></div></div></div>
      <div class="pk-low"><div class="pk-me"><div class="pk-cards" role="img"></div><div class="pk-info"></div></div><div class="pk-acts"></div></div>
      <div class="pk-lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of ['sub', 'warn', 'table', 'tisch', 'felt', 'pot', 'board', 'bets', 'own', 'low', 'cards', 'info', 'acts', 'lay']) this[k + 'El'] = this.el.querySelector('.pk-' + k);
    this.tisch = new Tisch(this.tischEl, { theme: THEME, onSeat: (i) => this.seat(i) });
    this.el.addEventListener('click', (e) => this.click(e));
    // Gedrückt halten zählt schneller.
    this.el.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-step]'); if (b && !b.disabled) this.hold(Number(b.dataset.step)); });
    this.release = () => { clearTimeout(this.holding); this.holding = null; };
    for (const t of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(t, this.release);
    this.onKey = (e) => { if (e.key === 'Escape' && !this.layEl.hidden && this.lay !== 'end') this.close(); };
    document.addEventListener('keydown', this.onKey);
    this.obs = new ResizeObserver(() => { if (this.v) this.drawTable(); });
    this.obs.observe(this.tableEl);
    this.tick = setInterval(() => { if (this.v && this.v.rest !== null) this.renderSub(); }, 5000);
  }
  connect(partie) { this.partie = partie; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    this.release(); clearInterval(this.tick);
    for (const t of this.timers) clearTimeout(t);
    for (const t of ['pointerup', 'pointercancel', 'blur']) window.removeEventListener(t, this.release);
    document.removeEventListener('keydown', this.onKey);
    this.obs.disconnect(); this.tisch.stop();
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(k, html) { if (this.html[k] !== html) { this.html[k] = html; this[k + 'El'].innerHTML = html; } }
  name(i) { const p = this.ctx.roster[i]; return p ? String(p.name) : '?'; }

  // ---------- Neue Sicht ----------
  status({ err, lost }) {
    if (err) { this.sent = false; this.ctx.toast(err); if (this.v) this.render(); }
    if (lost !== undefined) { this.lost = lost; if (this.v) this.renderWarn(); }
  }
  show(v, m) {
    const old = this.v;
    this.v = v; this.m = m; this.sent = false; this.release();
    this.end = m.left === null || m.left === undefined ? null : performance.now() + m.left;
    this.stop = v.rest === null ? null : performance.now() + v.rest;
    if (!old || old.hand !== v.hand) { this.plan = null; this.peek = false; }
    if (this.mine) { if (!old || old.k !== v.k || old.hand !== v.hand || this.to === null) this.to = v.opt.min; } else this.to = null;
    if (this.mine && this.plan && this.runPlan()) return;
    if (old) this.before(old);
    this.render();
    if (old) this.after(old);
    if (v.phase === 'aus') { if (this.lay !== 'end') this.renderEnd(); } else if (this.lay === 'end') this.close();
  }
  // Vorab gewählter Zug: gilt nur für den Einsatz, für den er gewählt wurde.
  runPlan() {
    const { v, plan } = this; this.plan = null;
    if (!this.partie) return false;
    if (plan.t === 'pass') { this.send(v.opt.call ? { t: 'pass' } : { t: 'schieb' }); return !this.v || this.v !== v; }
    if (!v.opt.call) { this.send({ t: 'schieb' }); return this.v !== v; }
    if (plan.cur === v.cur) { this.send({ t: 'mit' }); return this.v !== v; }
    return false;
  }
  get mine() { return !!this.v && this.v.me !== null && this.v.phase === 'spiel' && this.v.turn === this.v.me && !!this.v.opt; }
  get over() { return this.v.phase === 'ende' || this.v.phase === 'aus'; }
  // Vor dem Neuzeichnen: Einsätze in den Topf schieben.
  before(old) {
    const v = this.v;
    if (calm() || old.hand !== v.hand || v.phase === 'aus') return;
    if (old.street === v.street && !this.over) return;
    for (const el of this.feltEl.querySelectorAll('.pk-bet')) this.fly(el, this.center(this.potEl));
  }
  after(old) {
    const v = this.v; const fresh = old.hand !== v.hand;
    const mine = this.mine && !(old.phase === 'spiel' && old.turn === old.me && old.hand === v.hand && old.k === v.k);
    if (fresh && v.phase === 'spiel') { sfx.deal(v.dealt.filter(Boolean).length * 2); if (!calm()) [...this.cardsEl.children].forEach((c, i) => c.animate([{ transform: `translateY(-160px) rotate(${i ? 40 : -40}deg)`, opacity: 0 }, { opacity: 1, offset: 0.4 }, {}], { duration: 380, delay: i * 110, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' })); }
    else if (v.board.length > old.board.length) sfx.card();
    else if (v.acts.length > old.acts.length) { const t = v.acts[v.acts.length - 1][1]; if (t === 'pass') sfx.card(); else if (t !== 'schieb') sfx.chip(); }
    if (v.phase === 'ende' && old.phase !== 'ende') {
      if (v.me !== null && v.res.gain[v.me] > 0) sfx.win(); else sfx.chip();
      if (!calm()) for (const i of this.winners()) this.fly(potSVG(v.res.pots.reduce((a, p) => a + p.amount, 0), v.bb), this.spot(i), 750, this.center(this.potEl));
    }
    if (mine) { sfx.turn(); if (navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } } if (this.lay === 'menu') this.close(); }
  }
  center(el) { const a = this.feltEl.getBoundingClientRect(); const b = el.getBoundingClientRect(); return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2 }; }
  spot(i) { return i === this.v.me ? { x: this.feltEl.clientWidth / 2, y: this.feltEl.clientHeight - 10 } : this.tisch.spot(i); }
  // Lässt ein Element (oder ein Bild als Text) über den Tisch rutschen.
  fly(el, to, ms = 300, from = this.center(el)) {
    let c;
    if (typeof el === 'string') { c = document.createElement('div'); c.innerHTML = el; } else c = el.cloneNode(true);
    Object.assign(c.style, { position: 'absolute', left: from.x + 'px', top: from.y + 'px', translate: '-50% -50%', zIndex: 6 });
    this.feltEl.appendChild(c);
    const end = () => c.remove();
    c.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.8 }, { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(.8)`, opacity: 0 }], { duration: ms, easing: 'ease-in-out' }).onfinish = end;
    this.later(ms + 100, end);
  }

  // ---------- Zeichnen ----------
  render() {
    this.renderSub(); this.renderWarn(); this.drawTable(); this.renderMe(); this.renderActs();
  }
  renderSub() {
    const v = this.v; const min = this.stop === null ? null : Math.ceil((this.stop - performance.now()) / 60000);
    const more = v.phase === 'aus' ? '' : min !== null ? (min > 0 ? `, noch ${min} min` : ', letzte Hand') : v.up !== null ? (v.up === 1 ? ', steigt gleich' : `, steigt in ${v.up} Händen`) : '';
    this.set('sub', `Einsatz ${v.sb}/${v.bb}${more}`);
  }
  renderWarn() {
    const away = this.v.me !== null && this.m.away[this.v.me];
    const h = this.lost ? 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.' : away ? 'Ein Computer spielt gerade für dich. <button type="button" class="pk-ln" data-ui="back">Selbst weiterspielen</button>' : '';
    this.set('warn', h); this.warnEl.hidden = !h;
  }
  winners() { const r = this.v.res; return this.over && r ? new Set(r.pots.flatMap((p) => p.win)) : new Set(); }
  // Karten, die zum besten Blatt eines Platzes zählen (nur am Ende, wenn sie offen liegen).
  use(i) { const v = this.v; const c = v.shown[i]; return this.over && c && !v.res.fold && v.board.length === 5 ? best5([...c, ...v.board], short(v)) : null; }
  seatOf(i, small, full) {
    const v = this.v; const open = !small && i !== v.me && v.shown[i]; const win = this.winners().has(i);
    const act = this.m.away[i] ? 'Computer spielt' : v.bust[i] ? 'raus' : v.ask.includes(i) ? 'kauft nach?' : this.over && v.res.gain[i] > 0 && win ? plus(v.res.gain[i]) : actText(v, i);
    const h = v.shown[i] && v.board.length + 2 >= 5 && !(v.res && v.res.fold) ? handOf(v, v.shown[i]) : null;
    const what = !h ? '' : small && h.name === 'Höchste Karte' ? `${h.detail} hoch` : h.name;
    let lines = [v.bust[i] ? '' : chipsText(v.chips[i]), what || act];
    if (this.over && what && win) lines = [`+${v.res.pots.reduce((a, p) => a + (p.win.includes(i) ? p.each[p.win.indexOf(i)] : 0), 0)}`, what];
    if (full || small) lines = [what || (v.folded[i] && v.dealt[i] ? 'gepasst' : v.bust[i] || v.ask.includes(i) || this.m.away[i] ? act : chipsText(v.chips[i]))];
    return {
      name: this.name(i), lines: lines.filter(Boolean), on: this.over ? win : v.turn === i && v.phase === 'spiel', dim: !win && (v.folded[i] || v.bust[i] || (this.over && !win)),
      head: open ? openSVG(v.shown[i], this.use(i)) : headSVG(this.name(i), i, { cards: v.dealt[i] && !v.folded[i], dealer: v.dealer === i, on: v.turn === i, flip: this.side.get(i) > 0 }),
    };
  }
  drawTable() {
    const v = this.v; const W = this.tableEl.clientWidth; const H = this.tableEl.clientHeight;
    if (!W || !H) return;
    const others = v.me === null ? v.n : v.n - 1; const box = seatBox(others, W, H); const { small } = box; const full = !small && others > 4;
    const order = Array.from({ length: others }, (_, k) => (v.me === null ? k : (v.me + 1 + k) % v.n));
    const boxes = seatBoxes(seatPoints(others, W, H), box, W, full);
    this.el.classList.toggle('full', full);
    this.side = new Map(order.map((i, k) => [i, boxes[k].side]));
    this.tisch.update({ me: v.me, seats: v.chips.map((_, i) => this.seatOf(i, small, full)) });
    for (const el of this.tischEl.querySelectorAll('[data-seat]')) { const s = this.side.get(Number(el.dataset.seat)); el.classList.add(s < 0 ? 'left' : s ? 'right' : 'mid'); }
    const L = place(W, H, tableGeo(W, H, box.h), boxes, W > 700 ? 84 : 62);
    this.renderPot(L, W);
    this.renderBoard(L, W);
    // Einsätze unter den Schildern. Bei wenig Platz stehen aufgedeckte Karten klein darüber.
    this.set('bets', boxes.map((b, k) => {
      const i = order[k]; const at = (x, y) => `style="left:${Math.round(x)}px;top:${Math.round(y)}px"`;
      if (small && v.shown[i]) return `<div class="pk-mini" ${at(b.tile.x, b.tile.y)}>${tileSVG(v.shown[i], this.use(i))}</div>`;
      return v.bet[i] ? `<div class="pk-bet" ${at(b.bet.x, b.bet.y)}>${betSVG(i)}<b>${v.bet[i]}</b></div>` : '';
    }).join(''));
    this.ownEl.style.top = L.bet.y + 'px';
    this.set('own', v.me !== null && v.bet[v.me] ? `<div class="pk-bet mine">${betSVG(v.me)}<b>Du: ${v.bet[v.me]}</b></div>` : '');
  }
  renderPot(L, W) {
    const v = this.v; const el = this.potEl;
    Object.assign(el.style, { left: (W - L.pot.w) / 2 + 'px', width: L.pot.w + 'px', top: L.pot.y + 'px', height: L.pot.h - 6 + 'px' });
    if (this.over && v.res) {
      const lines = resultLines(v, (i) => this.name(i)).filter(Boolean);
      this.set('pot', `<p class="pk-win${new Set(v.res.pots.map((p) => p.win.join())).size > 1 ? ' many' : ''}">${lines.map((t, i) => (i ? `<small>${esc(t)}</small>` : `<b>${esc(t)}</b>`)).join('')}</p>`);
      return;
    }
    const all = v.pot + v.bet.reduce((a, b) => a + b, 0);
    this.set('pot', all ? `${potSVG(all, v.bb)}<b>Im Topf: ${all}</b>` : '');
  }
  renderBoard(L, W) {
    const v = this.v; const el = this.boardEl; const best = new Set();
    if (this.over && v.res && !v.res.fold) for (const i of v.res.pots[0].win) for (const c of this.use(i) || []) best.add(c);
    el.setAttribute('aria-label', v.board.length ? 'Offene Karten: ' + listText(v.board.map(cardName)) : 'Noch keine offenen Karten');
    const key = [v.board.join(), [...best].join(), L.cw, L.y, W].join('|');
    if (this.boardKey === key) return;
    this.boardKey = key; const before = this.boardKeys; this.boardKeys = v.board.slice();
    el.innerHTML = Array.from({ length: 5 }, (_, i) => {
      const c = v.board[i]; const p = cardAt(L, i, W);
      return `<span class="${c ? (best.size ? (best.has(c) ? 'best' : 'rest') : '') : 'slot'}" style="left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px;width:${L.cw}px;height:${(L.cw * 1.44).toFixed(1)}px">${c ? cardSVG(c) : ''}</span>`;
    }).join('');
    if (this.ready && !calm()) v.board.forEach((c, i) => {
      if (before[i] === c) return;
      el.children[i].animate([{ transform: 'translateY(-60px) rotateY(90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, delay: i < 3 ? i * 110 : 0, easing: 'ease-out', fill: 'backwards' });
    });
    this.ready = true;
  }
  renderMe() {
    const v = this.v;
    if (v.me === null || !v.mine) { this.set('cards', ''); this.cardsEl.setAttribute('aria-label', ''); } else {
      const use = this.use(v.me); const gone = v.folded[v.me];
      this.set('cards', v.mine.map((c) => `<span class="${gone ? 'gone' : use && !use.includes(c) ? 'rest' : ''}">${cardSVG(c)}</span>`).join(''));
      this.cardsEl.setAttribute('aria-label', 'Deine Karten: ' + listText(v.mine.map(cardName)));
    }
    this.lowEl.classList.toggle('watch', v.me === null || !v.mine);
    if (v.me === null) { this.set('info', '<h2>Du schaust zu</h2>'); return; }
    const chips = `<b>${chipsText(v.chips[v.me])}</b>`;
    if (!v.mine) { this.set('info', v.bust[v.me] ? '<h2>Du bist raus</h2><p>Du kannst weiter zusehen.</p>' : `<h2>${chipsText(v.chips[v.me])}</h2>`); return; }
    const say = (v.cfg.help && !v.folded[v.me]) || (this.over && !v.res.fold && !v.folded[v.me]);
    const h = say ? handOf(v, v.mine) : null;
    const seat = [v.dealer === v.me ? 'Du bist Geber (D).' : '', v.small === v.me && v.street === 0 ? 'Kleiner Pflichteinsatz.' : v.big === v.me && v.street === 0 ? 'Großer Pflichteinsatz.' : ''].filter(Boolean).join(' ');
    if (h) this.set('info', `<h2>${h.name}</h2><p>${h.detail}</p>${chips}`);
    else this.set('info', `<h2>${chipsText(v.chips[v.me])}</h2><p>${v.folded[v.me] ? 'Du hast gepasst.' : v.chips[v.me] ? seat : 'Du hast alles gesetzt.'}</p>`);
  }
  // Was gerade los ist, eine Zeile über den Knöpfen.
  todo() {
    const v = this.v;
    if (v.phase === 'aus') return 'Das Spiel ist vorbei.';
    if (v.phase === 'ende') return v.ask.length ? (v.ask.includes(v.me) ? 'Deine Chips sind weg. Willst du neue holen?' : `${esc(listText(v.ask.map((i) => this.name(i))))} überlegt, ob es weitergeht.`) : v.me !== null && v.bust[v.me] ? 'Deine Chips sind weg, du bist raus.' : v.chips.filter(Boolean).length < 2 || v.rest === 0 ? 'Das war die letzte Hand.' : 'Gleich kommt die nächste Hand.';
    if (v.phase === 'karten') return v.open ? 'Alle Karten liegen offen.' : v.street === 3 ? 'Jetzt wird gezeigt.' : 'Die nächste Karte kommt.';
    if (this.mine) return v.opt.call ? `Du bist dran. Mitgehen kostet ${v.opt.call}.` : 'Du bist dran.';
    return `${esc(this.name(v.turn))} ist dran.`;
  }
  bar() {
    const left = this.end === null ? 0 : Math.max(0, this.end - performance.now()); const all = this.v.phase === 'ende' ? 25 : this.v.cfg.timer;
    return left && all ? `<i class="pk-time"><u style="--from:${Math.min(1, left / (all * 1000)).toFixed(3)};--ms:${Math.round(left)}ms"></u></i>` : '';
  }
  renderActs() {
    const v = this.v; const b = (ui, text, cls = '', on = true, more = '') => `<button type="button" class="pk-btn ${cls}" data-ui="${ui}" ${more} ${on && !this.sent ? '' : 'disabled'}>${text}</button>`;
    let row = ''; let raise = '';
    if (v.phase === 'ende' && v.me !== null) {
      if (v.ask.includes(v.me)) row = b('kauf', `${v.cfg.stack} Chips holen`, 'gold') + b('nein', 'Aufhören', 'line');
      else {
        if (v.zeig) row += b('zeig', 'Karten zeigen', 'line');
        if (v.chips[v.me] && !v.ask.length) row += b('bereit', v.ready[v.me] ? 'Warte kurz …' : 'Weiter', 'soft', !v.ready[v.me]);
      }
    } else if (this.mine) {
      const o = v.opt; const can = o.min !== null;
      row = (o.call ? b('pass', 'Passen', 'line') + b('mit', o.call === v.chips[v.me] ? `Mit allem mitgehen` : `${o.call} mitgehen`, 'soft') : b('schieb', 'Schieben', 'soft'))
        + (can ? b('hoch', this.raiseText(), 'gold') : '');
      if (can && o.max > o.min) {
        const q = (n, t) => `<button type="button" class="pk-pick" data-pick="${n}" ${n > o.min && n < o.max && !this.sent ? '' : 'disabled'} aria-pressed="${n === this.to}">${t}</button>`;
        const pot = this.potSize();
        raise = `${q(pot(0.5), '½ Topf')}${q(pot(1), 'Topf')}<button type="button" class="pk-pick" data-pick="${o.max}" aria-pressed="${this.to === o.max}" ${this.sent ? 'disabled' : ''}>Alles</button>
          <span class="pk-num"><button type="button" data-step="-1" aria-label="weniger" ${this.to > o.min ? '' : 'disabled'}>−</button><output>${this.to}</output><button type="button" data-step="1" aria-label="mehr" ${this.to < o.max ? '' : 'disabled'}>+</button></span>`;
      }
    } else if (v.phase === 'spiel' && v.me !== null && v.mine && !v.folded[v.me] && v.chips[v.me]) {
      const need = Math.min(v.chips[v.me], Math.max(0, v.cur - v.bet[v.me])); const p = this.plan;
      const t = (id, text) => `<button type="button" class="pk-plan" data-ui="plan" data-t="${id}" aria-pressed="${!!p && p.t === id}">${text}</button>`;
      row = t('pass', 'Dann passen') + t('mit', need ? `Dann ${need} mitgehen` : 'Dann schieben');
    }
    this.set('acts', `<p class="pk-todo${this.mine ? ' mine' : ''}">${this.todo()}${this.bar()}</p><div class="pk-raise">${raise}</div><div class="pk-row">${row}</div>`);
  }
  // Einsatz für einen Bruchteil des Topfs: erst mitgehen, dann erhöhen.
  potSize() {
    const v = this.v; const pot = v.pot + v.bet.reduce((a, b) => a + b, 0) + v.opt.call;
    return (f) => Math.max(v.opt.min, Math.min(v.opt.max, Math.round((v.cur + pot * f) / UNIT) * UNIT));
  }

  // ---------- Eingaben ----------
  // Schritt: der große Pflichteinsatz, immer auf glatten Beträgen; ganz oben alles.
  step(d) {
    const o = this.v.opt; const s = this.v.bb;
    const x = d > 0 ? (Math.floor(this.to / s) + 1) * s : (Math.ceil(this.to / s) - 1) * s;
    const to = Math.max(o.min, Math.min(o.max, x));
    if (to === this.to) return false;
    this.to = to; this.showTo();
    return true;
  }
  // Nur die Zahlen tauschen: Der gedrückte Knopf muss stehen bleiben, sonst merkt das Handy das Loslassen nicht.
  showTo() {
    const o = this.v.opt; const q = (x) => this.actsEl.querySelector(x); const out = q('output'); const go = q('[data-ui="hoch"]');
    if (!out || !go) { this.renderActs(); return; }
    out.textContent = this.to; go.textContent = this.raiseText(); this.html.acts = null;
    q('[data-step="-1"]').disabled = this.to <= o.min; q('[data-step="1"]').disabled = this.to >= o.max;
    for (const b of this.actsEl.querySelectorAll('[data-pick]')) b.setAttribute('aria-pressed', String(Number(b.dataset.pick) === this.to));
  }
  raiseText() { return this.to === this.v.opt.max ? 'Alles setzen' : this.v.cur ? `Auf ${this.to} erhöhen` : `${this.to} setzen`; }
  hold(d) {
    this.release(); let ms = 380;
    const go = () => { if (!this.mine || this.dead || !this.step(d)) return; ms = Math.max(45, ms * 0.8); this.holding = setTimeout(go, ms); };
    go();
  }
  send(a) { if (!this.partie || this.partie.busy) return; this.sent = true; const v = this.v; this.partie.act(a); if (!this.dead && this.v === v) this.renderActs(); }
  click(e) {
    const s = e.target.closest('[data-step]');
    if (s && !e.pointerType && e.detail === 0 && this.mine) { this.step(Number(s.dataset.step)); return; } // Tastatur
    const pick = e.target.closest('[data-pick]');
    if (pick && this.mine) { this.to = Number(pick.dataset.pick); this.renderActs(); return; }
    const t = e.target.closest('[data-ui]');
    if (!t || !this.v) return;
    const v = this.v; const ui = t.dataset.ui;
    switch (ui) {
      case 'pass': case 'mit': case 'schieb': if (this.mine) this.send({ t: ui }); break;
      case 'hoch': if (this.mine) this.send({ t: 'hoch', to: this.to }); break;
      case 'kauf': case 'nein': this.send({ t: ui }); break;
      case 'bereit': case 'zeig': this.send({ t: ui, h: v.hand }); break;
      case 'plan': this.plan = this.plan && this.plan.t === t.dataset.t ? null : { t: t.dataset.t, cur: v.cur }; this.renderActs(); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(v.cfg) + CLOSE); break;
      case 'points': this.open(`<h3>Chips</h3>${this.listHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.close(); break;
      case 'back': if (this.partie) this.partie.back(); break;
      case 'proxy': this.partie.setProxy(Number(t.dataset.who), t.dataset.on === '1'); this.close(); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Der Raum und sein Code bleiben.</p><button type="button" class="pk-btn" data-ui="lobby">Beenden</button><button type="button" class="pk-btn line" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }

  // ---------- Fenster ----------
  open(html, kind = 'menu') { this.lay = kind; this.layEl.innerHTML = `<div class="pk-sheet" role="dialog" aria-modal="true">${html}</div>`; this.layEl.hidden = false; this.layEl.scrollTop = 0; }
  close() {
    this.lay = null; this.layEl.hidden = true; this.layEl.innerHTML = '';
    if (this.v && this.v.phase === 'aus') this.renderEnd();
  }
  menu() {
    const b = (ui, t) => `<button type="button" class="pk-btn line" data-ui="${ui}">${t}</button>`;
    this.open(`<h3>Menü</h3>${b('points', 'Wer hat wie viel?')}${b('rules', 'Regeln und Blätter')}${b('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${this.ctx.isHost ? b('stop', 'Partie beenden, zurück in den Warteraum') : ''}${b('leave', 'Spiel verlassen')}${CLOSE}`);
  }
  seat(i) {
    const v = this.v; const p = this.ctx.roster[i]; const away = this.m.away[i];
    if (!p) return;
    this.open(`<h3>${esc(p.name)}</h3><p>${v.bust[i] ? 'Ist raus.' : chipsText(v.chips[i]) + '.'}${v.buys[i] ? ` ${v.buys[i]}-mal nachgekauft.` : ''}</p>${this.ctx.isHost && !p.bot && i !== v.me ? `<button type="button" class="pk-btn line" data-ui="proxy" data-who="${i}" data-on="${away === 'computer' ? 0 : 1}">${away === 'computer' ? 'Wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`);
  }
  listHTML() {
    const v = this.v; const { stack, end } = v.cfg;
    const rank = v.rank || v.chips.map((_, i) => ({ seat: i })).sort((a, b) => v.chips[b.seat] - v.chips[a.seat]);
    return `<ol class="pk-list">${rank.map(({ seat: i, place: p }) => `<li class="${i === v.me ? 'me' : ''}"><i>${p ? p + '.' : ''}</i><span><b>${esc(this.name(i))}</b>${v.buys[i] ? `<small>${v.buys[i]}-mal nachgekauft${end ? `, −${v.buys[i] * stack}` : ''}</small>` : v.bust[i] && !v.rank ? '<small>raus</small>' : ''}</span><strong>${v.chips[i]}</strong></li>`).join('')}</ol>`;
  }
  renderEnd() {
    const v = this.v; if (!v.rank) return;
    const win = v.rank.filter((x) => x.place === 1).map((x) => x.seat);
    const head = win.length === 1 ? (win[0] === v.me ? 'Du gewinnst!' : `${esc(this.name(win[0]))} gewinnt!`) : `${esc(listText(win.map((i) => (i === v.me ? 'Du' : this.name(i)))))} gewinnen!`;
    this.open(`${potSVG(400, 1)}<h3>${head}</h3><p>${v.hand === 1 ? 'Nach einer Hand' : `Nach ${v.hand} Händen`}</p>${this.listHTML()}${this.ctx.isHost ? '<button type="button" class="pk-btn" data-ui="lobby">Zurück in den Warteraum</button>' : '<p>Der Spielleiter bringt euch zurück in den Warteraum.</p>'}`, 'end');
  }
}
