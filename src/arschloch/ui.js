// Der Spieltisch. Zeichnet nur die eigene Sicht und meldet Wünsche an die Spielleitung.
import { cardName, rankOf } from '../deck.js';
import { Tisch, seatBox } from '../ui/tisch.js';
import { Hand, cardSVG, backParts } from '../ui/karten.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { power, beats, topOf, titleOf } from './grund.js';
import { moves } from './bots.js';
import { INK, ICON, headSVG, hatSVG } from './art.js';
import { esc, GAME, TITLES, titleText, word, cardsText, setText, upper, listText, namesOf, plus, pointsText, eventText, rulesHTML } from './text.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const THEME = { rim: '#e0a15c', felt: '#0f7a72', line: '#3aa79a', plate: INK, ink: '#fff', onPlate: '#ffd43a', onInk: INK };
const BACK = backParts({ bg: INK, edge: '#d5fff5' });
const CLOSE = '<button type="button" class="ar-btn" data-ui="close">Zurück zum Tisch</button>';

export class Table {
  constructor(root, ctx) {
    Object.assign(this, { root, ctx, partie: null, v: null, m: null, sel: [], seen: 0, html: {}, timers: new Set(), endShown: 0, sent: false });
    root.innerHTML = `<div class="ar">
      <header class="ar-top"><button type="button" class="ar-ic" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="ar-title"><h1>${esc(GAME)}</h1><p class="ar-sub"></p></div><button type="button" class="ar-ic ar-q" data-ui="rules" aria-label="Regeln">?</button></header>
      <p class="ar-warn" role="status" hidden></p>
      <div class="ar-table"></div>
      <div class="ar-low"><div class="ar-me"></div><div class="ar-hand" role="group" aria-label="Deine Karten"></div><div class="ar-acts"></div></div>
      <div class="ar-lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of ['sub', 'warn', 'table', 'me', 'hand', 'acts', 'lay']) this[k + 'El'] = this.el.querySelector('.ar-' + k);
    this.mid = document.createElement('div');
    this.mid.className = 'ar-mid';
    this.mid.innerHTML = '<div class="ar-pile"></div><div class="ar-say" aria-live="polite"><p class="ar-todo"></p><p class="ar-did"></p></div><div class="ar-time"></div>';
    for (const k of ['pile', 'todo', 'did', 'time']) this[k + 'El'] = this.mid.querySelector('.ar-' + k);
    this.tisch = new Tisch(this.tableEl, { theme: THEME, back: BACK, onSeat: (i) => this.seat(i) });
    this.hand = new Hand(this.handEl, { onTap: (c) => this.tap(c) });
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => { if (e.key === 'Escape' && !this.layEl.hidden && this.lay !== 'end') this.close(); };
    document.addEventListener('keydown', this.onKey);
    this.obs = new ResizeObserver(() => { if (this.v) { this.drawTable(); this.placePile(); } });
    this.obs.observe(this.tableEl);
  }
  connect(partie) { this.partie = partie; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    for (const t of this.timers) clearTimeout(t);
    this.obs.disconnect(); this.tisch.stop(); this.hand.stop();
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(k, html) { if (this.html[k] !== html) { this.html[k] = html; this[k + 'El'].innerHTML = html; } }
  name(i) { const p = this.ctx.roster[i]; return p ? String(p.name) : '?'; }
  title(i) { return this.v.places ? titleOf(this.v.places[i], this.v.n) : null; }

  // ---------- Neue Sicht ----------
  status({ err, lost }) {
    if (err) { this.sent = false; this.ctx.toast(err); if (this.v) this.render(); }
    if (lost !== undefined) { this.lost = lost; if (this.v) this.renderWarn(); }
  }
  show(v, m) {
    const old = this.v;
    this.v = v; this.m = m; this.sent = false;
    this.end = m.left === null || m.left === undefined ? null : performance.now() + m.left;
    const evs = v.evs.filter((e) => e.i > this.seen);
    if (v.evs.length) this.seen = v.evs[v.evs.length - 1].i;
    this.sel = this.sel.filter((c) => v.hand.includes(c));
    if (old && (old.phase !== v.phase || old.round !== v.round)) this.sel = [];
    this.render();
    if (old) this.effects(evs);
    const mine = (x) => x && x.me !== null && this.waiting(x).includes(x.me);
    if (mine(v) && !mine(old)) { sfx.turn(); if (old && navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } } }
    if (this.over) {
      if (this.endShown !== v.round) { this.endShown = v.round; this.endOpen = false; this.later(old ? 1700 : 0, () => { if (this.over) { this.endOpen = true; this.renderEnd(); } }); } else if (this.endOpen) this.renderEnd();
    } else if (this.lay === 'end') this.close();
  }
  effects(evs) {
    for (const e of evs) {
      if (e.t === 'leg') { if (e.bomb) { sfx.bomb(); this.boom(); } else sfx.card(); }
      if (e.t === 'neu') sfx.deal(8);
      if (e.t === 'fertig' && e.seat === this.v.me) sfx.win();
    }
  }
  boom() {
    if (calm()) return;
    this.tableEl.animate([{ transform: 'none' }, { transform: 'translate(-7px, 4px)' }, { transform: 'translate(6px, -5px)' }, { transform: 'translate(-4px, -3px)' }, { transform: 'none' }], { duration: 380 });
    const b = document.createElement('div');
    b.className = 'ar-boom';
    b.innerHTML = '<svg viewBox="-60 -60 120 120" aria-hidden="true"><path d="M0-56 11-25 40-42 26-12 58 0 26 12 40 42 11 25 0 56-11 25-40 42-26 12-58 0-26-12-40-42-11-25Z" fill="#ffd43a"/></svg>';
    this.pileEl.prepend(b);
    b.animate([{ transform: 'scale(.2) rotate(-20deg)', opacity: 1 }, { transform: 'scale(1.5) rotate(8deg)', opacity: 0.9, offset: 0.4 }, { transform: 'scale(1.8) rotate(14deg)', opacity: 0 }], { duration: 750 }).onfinish = () => b.remove();
  }
  waiting(v = this.v) { return v.phase === 'tausch' ? v.swap.filter((x) => !x.done).map((x) => x.hi) : v.phase === 'spiel' && v.trick.won === null ? [v.turn] : []; }
  get over() { return this.v.phase === 'ende' || this.v.phase === 'aus'; }
  get mine() { return !!this.v && this.v.me !== null && this.waiting().includes(this.v.me); }
  get options() {
    const v = this.v; const h = new Int8Array(14);
    for (const c of v.hand) h[power(c, v.cfg.two)]++;
    return moves(h, topOf(v.trick, v.cfg.two), v.cfg.equal);
  }
  get swapping() { const v = this.v; return v.phase === 'tausch' ? v.swap.find((x) => x.hi === v.me && !x.done) || null : null; }

  // ---------- Zeichnen ----------
  render() {
    const v = this.v;
    const t = v.me === null ? null : this.title(v.me);
    this.set('sub', `Runde ${v.round}${v.cfg.rounds ? ' von ' + v.cfg.rounds : ''}${v.me === null ? ', du schaust zu' : t ? ', du bist ' + esc(TITLES[t]) : ''}`);
    this.renderWarn();
    this.renderSay();
    this.drawTable();
    this.renderPile();
    this.renderMe();
    this.renderHand();
    this.renderActs();
  }
  renderWarn() {
    const away = this.v.me !== null && this.m.away[this.v.me];
    const h = this.lost ? 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.' : away ? 'Ein Computer spielt gerade für dich. <button type="button" class="ar-ln" data-ui="back">Selbst weiterspielen</button>' : '';
    this.set('warn', h);
    this.warnEl.hidden = !h;
  }
  seatLine(i, small) {
    const v = this.v; const n = v.counts[i];
    const done = v.out.indexOf(i);
    if (this.m.away[i]) return 'Computer spielt';
    if (done >= 0 && !this.over) return `fertig, ${done + 1}.`;
    if (v.phase === 'spiel' && v.trick.passed[i]) return 'passt';
    if (this.waiting().includes(i) && v.phase === 'tausch') return 'sucht aus';
    if (small) return cardsText(n);
    const t = this.title(i);
    return t ? TITLES[t] : cardsText(n);
  }
  drawTable() {
    const v = this.v; const w = this.waiting();
    const others = v.me === null ? v.n : v.n - 1;
    const W = this.tableEl.clientWidth;
    const { small, w: sw } = seatBox(others, W, this.tableEl.clientHeight);
    this.mid.style.setProperty('--say', Math.round(Math.min(420, W - 2 * sw - 10)) + 'px'); // zwischen den Schildern bleiben
    this.el.classList.toggle('full', others > 4);
    this.mid.classList.toggle('flat', this.tableEl.clientHeight < 230);
    this.tisch.update({
      me: v.me, center: this.mid,
      seats: v.counts.map((n, i) => ({ name: this.name(i), lines: [this.seatLine(i, small)], cards: small || others > 4 ? 0 : n, on: w.includes(i), dim: !!this.m.away[i], head: headSVG(this.name(i), i, this.title(i), n) })),
    });
  }
  renderMe() {
    const v = this.v;
    if (v.me === null) { this.set('me', ''); return; }
    const done = v.out.indexOf(v.me); const t = done >= 0 ? titleOf(done, v.n) : this.title(v.me);
    this.set('me', `${t ? hatSVG(t) : ''}<b>${done >= 0 ? 'Fertig: ' : ''}${t ? esc(TITLES[t]) : esc(this.name(v.me))}</b><span>${v.hand.length ? cardsText(v.hand.length).replace('eine', '1') + ', ' : ''}${pointsText(v.points[v.me])}</span>`);
  }
  renderHand() {
    const v = this.v;
    let playable = null;
    if (this.mine && v.phase === 'spiel') { const ok = new Set(this.options.map((o) => o[0])); playable = v.hand.filter((c) => ok.has(power(c, v.cfg.two))); }
    // Ohne Karten bleibt der Bereich gleich hoch, damit der Tisch nicht springt.
    const empty = !v.hand.length; const low = this.handEl.parentElement;
    if (empty && this.ready && !low.classList.contains('empty')) low.style.height = low.offsetHeight + 'px';
    if (!empty) low.style.height = '';
    low.classList.toggle('empty', empty);
    this.hand.update({ cards: v.hand, picked: this.sel, playable });
  }
  renderSay() {
    const [a, b] = this.lines();
    this.todoEl.textContent = a;
    this.didEl.textContent = b;
    this.mid.classList.toggle('mine', this.mine);
    const left = this.end === null ? 0 : Math.max(0, this.end - performance.now());
    this.set('time', left && this.v.cfg.timer ? `<i style="--from:${Math.min(1, left / (this.v.cfg.timer * 1000)).toFixed(3)};--ms:${Math.round(left)}ms"></i>` : '');
  }
  // Was zu tun ist und was zuletzt passiert ist.
  lines() {
    const v = this.v; const me = v.me; const nm = (i) => this.name(i);
    if (this.over) { const l = v.out[v.n - 1]; return [`Runde ${v.round} ist vorbei.`, l === me ? 'Du bleibst übrig.' : `${nm(l)} bleibt übrig.`]; }
    if (v.phase === 'tausch') {
      const x = this.swapping;
      const got = v.swap.find((y) => y.gave);
      if (x) return [`Such ${x.k === 1 ? 'eine Karte' : word(x.k) + ' Karten'} für ${nm(x.lo)} aus.`, `${nm(x.lo)} hat dir ${namesOf(x.gave)} gegeben.`];
      if (got && got.lo === me) return [got.done ? `${nm(got.hi)} hat dir ${namesOf(got.back)} gegeben.` : `${nm(got.hi)} sucht ${got.k === 1 ? 'eine Karte' : word(got.k) + ' Karten'} für dich aus.`, `Du gibst ${namesOf(got.gave)} ab.`];
      return ['Die Karten werden getauscht.', `${listText(this.waiting().map(nm))} ${this.waiting().length > 1 ? 'suchen' : 'sucht'} noch aus.`];
    }
    if (v.phase === 'zeigen') {
      const got = v.swap.find((y) => y.gave);
      const start = v.turn === me ? 'Du kommst heraus.' : `${nm(v.turn)} kommt heraus.`;
      if (got && got.lo === me) return [`${nm(got.hi)} hat dir ${namesOf(got.back)} gegeben.`, start];
      return ['Alle haben getauscht.', start];
    }
    const t = v.trick;
    const last = v.evs.filter((e) => e.t !== 'stich' && (e.t !== 'pass' || t.won !== null)).pop();
    let did = last ? eventText(last, v, nm) : '';
    if (!t.plays.length && v.first && !v.places && v.evs.every((e) => e.t === 'neu')) did = `${v.first.seat === me ? 'Du hast' : nm(v.first.seat) + ' hat'} die ${cardName(v.first.card)}.`;
    if (t.won !== null) return [t.won === me ? 'Du holst den Stich.' : `${nm(t.won)} holt den Stich.`, last && last.t !== 'pass' ? did : ''];
    if (v.turn !== me) return [`${nm(v.turn)} ist dran.`, did];
    if (!t.plays.length) return ['Du kommst heraus.', did];
    return [this.options.length ? 'Du bist dran.' : 'Du kannst nichts legen.', did];
  }

  // Die Karten in der Mitte: der letzte Zug groß, die beiden davor dahinter.
  renderPile() {
    const v = this.v;
    const got = v.phase === 'tausch' || v.phase === 'zeigen' ? v.swap.find((y) => y.gave) : null;
    const show = got ? [{ seat: got.lo === v.me && got.back ? got.hi : got.lo, cards: got.lo === v.me && got.back ? got.back : got.gave }] : v.phase === 'tausch' || v.phase === 'zeigen' ? [] : v.trick.plays.slice(-3);
    const old = new Map([...this.pileEl.querySelectorAll('.ar-set:not(.gone)')].map((e) => [e.dataset.k, e]));
    this.sets = show.map((x) => {
      const k = v.round + ':' + x.cards.join();
      let e = old.get(k);
      const isNew = !e;
      if (e) old.delete(k);
      else {
        e = document.createElement('div');
        e.className = 'ar-set'; e.dataset.k = k;
        e.setAttribute('role', 'img'); e.setAttribute('aria-label', setText(x.cards));
        e.innerHTML = x.cards.map((c) => `<span>${cardSVG(c)}</span>`).join('');
        this.pileEl.appendChild(e);
      }
      return { e, x, isNew };
    });
    for (const e of old.values()) this.fly(e, v.trick.plays.length || got ? null : v.turn);
    this.placePile();
    for (const { e, x, isNew } of this.sets) if (isNew && this.ready && !calm()) {
      const [dx, dy] = this.way(x.seat);
      e.animate([{ translate: `${dx}px ${dy}px`, scale: '.4', opacity: 0.2 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
    this.ready = true;
  }
  way(seat) {
    const p = this.tisch.spot(seat); const a = this.tableEl.getBoundingClientRect(); const b = this.pileEl.getBoundingClientRect();
    return [Math.round(a.left + p.x - b.left - b.width / 2), Math.round(a.top + p.y - b.top - b.height / 2)];
  }
  fly(e, seat) {
    if (seat === null || calm()) { e.remove(); return; }
    e.classList.add('gone');
    const [dx, dy] = this.way(seat);
    e.animate([{ translate: '0 0', opacity: 1 }, { translate: `${dx * 0.7}px ${dy * 0.7}px`, scale: '.4', opacity: 0 }], { duration: 300, easing: 'ease-in' }).onfinish = () => e.remove();
    this.later(400, () => e.remove());
  }
  placePile() {
    if (!this.sets) return;
    const W = this.pileEl.clientWidth; const H = this.pileEl.clientHeight;
    const cw = Math.max(30, Math.min(84, W * (this.mid.classList.contains('flat') ? 0.6 : 0.36), (H - 14) / 1.62));
    this.pileEl.style.setProperty('--cw', cw.toFixed(1) + 'px');
    this.sets.forEach(({ e, x }, i) => {
      const d = this.sets.length - 1 - i; const k = x.cards.length;
      const side = d === 0 ? 0 : d === 1 ? -1 : 1;
      e.style.transform = d ? `translate(${(side * cw * 0.55).toFixed(1)}px, ${(-cw * 0.22).toFixed(1)}px) rotate(${side * 16}deg) scale(.8)` : 'none';
      e.style.zIndex = 3 - d;
      e.classList.toggle('back', d > 0);
      const step = Math.min(cw * 0.6, k > 1 ? (W - cw * 1.1) / (k - 1) : 0);
      [...e.children].forEach((c, j) => { const o = j - (k - 1) / 2; c.style.transform = `translate(${(o * step).toFixed(1)}px, ${(Math.abs(o) * 3).toFixed(1)}px) rotate(${(o * (k > 2 ? 5 : 11)).toFixed(1)}deg)`; });
    });
  }

  // ---------- Eingaben ----------
  valid() { const v = this.v; return this.sel.length > 0 && new Set(this.sel.map(rankOf)).size === 1 && beats(power(this.sel[0], v.cfg.two), this.sel.length, topOf(v.trick, v.cfg.two), v.cfg.equal); }
  renderActs() {
    const v = this.v; const b = (ui, text, on = true, cls = '') => `<button type="button" class="ar-btn ${cls}" data-ui="${ui}" ${on ? '' : 'disabled'}>${text}</button>`;
    const x = this.swapping;
    const busy = this.sent;
    let h = '';
    if (x) h = b('gib', this.sel.length === x.k ? `${upper(x.k === 1 ? 'eine Karte' : word(x.k) + ' Karten')} geben` : `Noch ${word(x.k - this.sel.length)} antippen`, this.sel.length === x.k && !busy);
    else if (v.phase === 'spiel' && v.hand.length) {
      const top = topOf(v.trick, v.cfg.two); const ok = this.valid(); const mine = this.mine && !busy;
      const none = this.mine && !this.options.length;
      if (!none) h += b('leg', this.sel.length ? (this.sel.length === 4 && ok ? 'Bombe werfen' : `${upper(setText(this.sel))} legen`) : 'Karten antippen', ok && mine, 'big');
      if (top || !this.mine) h += b('pass', 'Passen', mine && !!top, none ? '' : 'line');
    }
    this.set('acts', h);
  }
  tap(c) {
    const v = this.v; const x = this.swapping;
    if (!v.hand.includes(c)) return;
    if (this.sel.includes(c)) this.sel = this.sel.filter((y) => y !== c);
    else if (x) this.sel = [...this.sel, c].slice(-x.k);
    else if (v.phase === 'spiel') this.sel = this.pick(c);
    this.renderHand(); this.renderActs();
  }
  // Ein Tipp nimmt gleich so viele gleiche Karten, wie gebraucht werden. Beim Herauskommen sind das alle.
  pick(c) {
    const v = this.v; const same = v.hand.filter((y) => rankOf(y) === rankOf(c));
    if (this.sel.length && rankOf(this.sel[0]) === rankOf(c)) return [...this.sel, c];
    const top = topOf(v.trick, v.cfg.two);
    if (!top) return same;
    const p = power(c, v.cfg.two); const rest = same.filter((y) => y !== c);
    if (same.length >= top.k && beats(p, top.k, top, v.cfg.equal)) return [c, ...rest.slice(0, top.k - 1)];
    if (same.length === 4 && beats(p, 4, top)) return same;
    return [c];
  }
  send(a) { if (!this.partie || this.partie.busy) return; this.sent = true; this.partie.act(a); if (!this.dead) this.renderActs(); }
  click(e) {
    const t = e.target.closest('[data-ui]');
    if (!t || !this.v) return;
    const v = this.v;
    switch (t.dataset.ui) {
      case 'leg': if (this.valid()) this.send({ t: 'leg', cards: this.sel }); break;
      case 'pass': this.sel = []; this.send({ t: 'pass' }); this.renderHand(); break;
      case 'gib': this.send({ t: 'gib', cards: this.sel }); break;
      case 'bereit': this.send({ t: 'bereit', r: v.round }); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(v.cfg, v.deck) + CLOSE); break;
      case 'points': this.open(`<h3>Punkte</h3>${this.pointsHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.close(); break;
      case 'back': if (this.partie) this.partie.back(); break;
      case 'proxy': this.partie.setProxy(Number(t.dataset.who), t.dataset.on === '1'); this.close(); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Der Raum und sein Code bleiben.</p><button type="button" class="ar-btn" data-ui="lobby">Beenden</button><button type="button" class="ar-btn line" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }

  // ---------- Fenster ----------
  open(html, kind = 'menu') { this.lay = kind; this.layEl.innerHTML = `<div class="ar-sheet" role="dialog" aria-modal="true">${html}</div>`; this.layEl.hidden = false; }
  close() {
    this.lay = null; this.layEl.hidden = true; this.layEl.innerHTML = '';
    if (this.endOpen && this.over) this.renderEnd();
  }
  menu() {
    const b = (ui, t) => `<button type="button" class="ar-btn line" data-ui="${ui}">${t}</button>`;
    this.open(`<h3>Menü</h3>${b('points', 'Punkte')}${b('rules', 'Regeln')}${b('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${this.ctx.isHost ? b('stop', 'Partie beenden, zurück in den Warteraum') : ''}${b('leave', 'Spiel verlassen')}${CLOSE}`);
  }
  seat(i) {
    const v = this.v; const p = this.ctx.roster[i]; const t = this.title(i); const away = this.m.away[i];
    if (!p) return;
    this.open(`<h3>${esc(p.name)}</h3><p>${t ? esc(TITLES[t]) + ', ' : ''}${v.counts[i] ? cardsText(v.counts[i]).replace('eine', '1') : 'keine Karten mehr'}, ${pointsText(v.points[i])}.</p>${this.ctx.isHost && !p.bot && i !== v.me ? `<button type="button" class="ar-btn line" data-ui="proxy" data-who="${i}" data-on="${away === 'computer' ? 0 : 1}">${away === 'computer' ? 'Wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`);
  }
  pointsHTML() {
    const v = this.v;
    const order = v.points.map((_, i) => i).sort((a, b) => v.points[b] - v.points[a]);
    return `<ol class="ar-list">${order.map((i) => `<li class="${i === v.me ? 'me' : ''}">${this.title(i) ? hatSVG(this.title(i)) : '<i></i>'}<span><b>${esc(this.name(i))}</b></span><strong>${plus(v.points[i]).replace('+', '')}</strong></li>`).join('')}</ol>`;
  }
  renderEnd() {
    const v = this.v; const final = v.phase === 'aus';
    if (this.lay && this.lay !== 'end') return;
    const me = v.me;
    const rows = v.out.map((i, p) => `<li class="${i === me ? 'me' : ''}">${hatSVG(titleOf(p, v.n))}<span><b>${esc(this.name(i))}</b><small>${esc(titleText(p, v.n))}</small></span><em>${plus(v.gain[i])}</em><strong>${plus(v.points[i]).replace('+', '')}</strong></li>`).join('');
    const best = Math.max(...v.points); const win = v.points.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0);
    const head = final ? (win.length === 1 ? (win[0] === me ? 'Du gewinnst!' : `${esc(this.name(win[0]))} gewinnt!`) : `${esc(listText(win.map((i) => (i === me ? 'Du' : this.name(i)))))} gewinnen!`) : `Runde ${v.round}`;
    const wait = v.ready.map((x, i) => (!x && !this.ctx.roster[i].bot && !this.m.away[i] && i !== me ? this.name(i) : null)).filter(Boolean);
    let foot;
    if (final) foot = this.ctx.isHost ? '<button type="button" class="ar-btn" data-ui="lobby">Zurück in den Warteraum</button>' : '<p>Der Spielleiter bringt euch zurück in den Warteraum.</p>';
    else if (me !== null && !v.ready[me]) foot = '<button type="button" class="ar-btn" data-ui="bereit">Nächste Runde</button>';
    else foot = `<p>${wait.length ? `Warte auf ${esc(listText(wait))}.` : 'Gleich geht es weiter.'}</p>`;
    this.open(`<h3>${head}</h3>${final ? `<p>Endstand nach ${v.round} Runden</p>${this.pointsHTML()}` : `<ol class="ar-list">${rows}</ol>`}${foot}`, 'end');
  }
}
