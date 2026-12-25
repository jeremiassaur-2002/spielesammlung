// Der Spieltisch. Zeichnet nur die eigene Sicht und meldet Wünsche an die Spielleitung.
// Ob die eigene Auswahl geschummelt wäre, steht nur klein auf dem eigenen Handy, in derselben Farbe wie alles andere.
import { rankOf } from '../deck.js';
import { Tisch, seatBox, seatPoints } from '../ui/tisch.js';
import { Hand, fanLayout, cardSVG, backSVG } from '../ui/karten.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { ranksOf, MAX } from './config.js';
import { INK, ICON, BACK, BACK_PARTS, headSVG, faceSVG } from './art.js';
import { esc, GAME, word, upper, plural, claim, cardsText, countText, caughtText, pointsText, listText, namesOf, eventText, rulesHTML } from './text.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const THEME = { rim: INK, felt: '#8a5fd3', line: '#b294e6', plate: INK, ink: '#fff', onPlate: '#fff', onInk: INK };
const CLOSE = '<button type="button" class="sm-btn" data-ui="close">Zurück zum Tisch</button>';
const OPEN_MS = 700; // so lange bleibt es nach dem Anzweifeln spannend

export class Table {
  constructor(root, ctx) {
    Object.assign(this, { root, ctx, partie: null, v: null, m: null, sel: [], rank: null, seen: 0, html: {}, timers: new Set(), endShown: '', sent: false });
    root.innerHTML = `<div class="sm">
      <header class="sm-top"><button type="button" class="sm-ic" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="sm-title"><h1>${esc(GAME)}</h1><p class="sm-info"></p></div><button type="button" class="sm-ic sm-q" data-ui="rules" aria-label="Regeln">?</button></header>
      <p class="sm-warn" role="status" hidden></p>
      <div class="sm-table"></div>
      <div class="sm-low"><div class="sm-say"><div class="sm-own"></div><div aria-live="polite"><p class="sm-todo"></p><p class="sm-did"></p></div></div><div class="sm-scroll"><div class="sm-hand" role="group" aria-label="Deine Karten"></div></div><div class="sm-acts"></div></div>
      <div class="sm-lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of ['info', 'warn', 'table', 'own', 'todo', 'did', 'hand', 'acts', 'lay']) this[k + 'El'] = this.el.querySelector('.sm-' + k);
    this.mid = document.createElement('div');
    this.mid.className = 'sm-mid';
    this.mid.innerHTML = '<div class="sm-talk" aria-live="polite"></div><div class="sm-pile"></div><div class="sm-note"></div><div class="sm-time"></div>';
    for (const k of ['talk', 'pile', 'note', 'time']) this[k + 'El'] = this.mid.querySelector('.sm-' + k);
    this.tisch = new Tisch(this.tableEl, { theme: THEME, back: BACK_PARTS, onSeat: (i) => this.seat(i) });
    this.hand = new Hand(this.handEl, { onTap: (c) => this.tap(c) });
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => { if (e.key === 'Escape' && !this.layEl.hidden && this.lay !== 'end') this.close(); };
    document.addEventListener('keydown', this.onKey);
    this.obs = new ResizeObserver(() => { if (this.v) { this.drawTable(); this.renderTalk(); this.placePile(); } });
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
    if (old && old.round !== v.round) this.sel = [];
    if (v.pile.length || (old && old.round !== v.round)) this.rank = null;
    if (!old || old.no !== v.no || old.wait !== v.wait) this.waitFrom = performance.now();
    // Wer gerade erwischt wurde, dessen Nase wächst, sobald die Karten offen liegen.
    this.grow = old && v.phase === 'zeigen' && v.show.lie ? v.show.seat : null;
    this.render();
    if (old) this.effects(evs);
    const mine = (x) => x && x.me !== null && x.phase === 'spiel' && !x.wait && x.turn === x.me;
    if (mine(v) && !mine(old)) { sfx.turn(); if (old && navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } } }
    if (this.over) {
      const key = v.round + v.phase;
      if (this.endShown !== key) { this.endShown = key; this.endOpen = false; this.later(old ? 1700 : 0, () => { if (this.over) { this.endOpen = true; this.renderEnd(); } }); } else if (this.endOpen) this.renderEnd();
    } else if (this.lay === 'end') this.close();
  }
  effects(evs) {
    for (const e of evs) {
      if (e.t === 'leg') sfx.card();
      if (e.t === 'neu') sfx.deal(8);
      if (e.t === 'vier') sfx.magic();
      if (e.t === 'zweifel') this.later(calm() ? 0 : OPEN_MS, () => { if (e.lie) sfx.bomb(); else sfx.win(); });
      if (e.t === 'fertig' && e.seat === this.v.me) sfx.win();
    }
  }
  get over() { return this.v.phase === 'ende' || this.v.phase === 'aus'; }
  get mine() { const v = this.v; return !!v && v.me !== null && v.phase === 'spiel' && v.turn === v.me; }
  get leading() { return this.mine && !this.v.pile.length; }
  // Angesagter Wert: Beim Herauskommen der gewählte, sonst der, von dem am meisten Karten ausgesucht sind.
  get call() {
    const v = this.v;
    if (v.rank) return v.rank;
    if (this.rank && !v.gone.includes(this.rank)) return this.rank;
    const n = {}; let best = null;
    for (const c of this.sel) { const r = rankOf(c); n[r] = (n[r] || 0) + 1; if (!v.gone.includes(r) && (!best || n[r] > n[best])) best = r; }
    return best;
  }

  // ---------- Zeichnen ----------
  render() {
    const v = this.v;
    this.set('info', `Runde ${v.round}${v.cfg.rounds ? ' von ' + v.cfg.rounds : ''}${v.me === null ? ', du schaust zu' : `, ${pointsText(v.points[v.me], v.cfg.end)}, ${caughtText(v.caught[v.me])}`}`);
    this.renderWarn();
    this.renderOwn();
    this.drawTable();
    this.renderTalk();
    this.renderPile();
    this.renderHand();
    this.renderPick();
  }
  renderOwn() { const { me, caught } = this.v; this.set('own', me === null ? '' : faceSVG(me, caught[me], this.grow === me ? caught[me] - 1 : null)); }
  renderPick() { this.renderSay(); this.renderActs(); }
  renderWarn() {
    const away = this.v.me !== null && this.m.away[this.v.me];
    const h = this.lost ? 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.' : away ? 'Ein Computer spielt gerade für dich. <button type="button" class="sm-ln" data-ui="back">Selbst weiterspielen</button>' : '';
    this.set('warn', h);
    this.warnEl.hidden = !h;
  }
  drawTable() {
    const v = this.v;
    const others = v.me === null ? v.n : v.n - 1;
    const W = this.tableEl.clientWidth; const H = this.tableEl.clientHeight;
    const { small, w } = seatBox(others, W, H);
    const pts = seatPoints(others, W, H);
    // Bis drei Mitspieler ist über den Köpfen links und rechts Platz, sonst muss die Blase zwischen die Schilder passen.
    this.say = Math.round(others < 4 && H > 330 ? Math.min(290, W - 116) : Math.min(340, W - 2 * w - 8));
    // Auf ganz kleinen Tischen liegt die Auswahl des Werts über den Schildern, sonst wären die Tasten zu klein.
    this.wide = this.leading && (W < 340 || H < 230);
    if (this.wide) this.say = Math.min(360, W - 12);
    this.el.classList.toggle('wide', this.wide);
    this.mid.style.setProperty('--say', this.say + 'px');
    this.mid.style.setProperty('--top', others === 4 && H < 340 ? '26px' : '14px');
    this.mid.classList.toggle('flat', H < 260);
    // Ohne Köpfe braucht der Tisch oben keinen Rand. H0 ist die Höhe mit Rand, sonst würde er hin und her springen.
    const H0 = H - (this.el.classList.contains('tight') ? 18 : 0);
    this.el.classList.toggle('tight', H0 + 18 < 330);
    this.el.classList.toggle('full', others > 4);
    this.tisch.update({
      me: v.me, center: this.mid,
      seats: v.counts.map((n, i) => {
        const at = pts[v.me === null ? i : (i - v.me - 1 + v.n) % v.n];
        const out = v.out.indexOf(i);
        const first = this.m.away[i] ? 'Computer spielt' : out >= 0 && !this.over ? `fertig, ${out + 1}.` : countText(n);
        return { name: this.name(i), lines: small ? [first] : [first, caughtText(v.caught[i])], cards: small || others > 4 ? 0 : n, on: v.phase === 'spiel' && !v.wait && i === v.turn, dim: !!this.m.away[i], head: headSVG(i, v.caught[i], { flip: !!at && at.x > W / 2, grow: this.grow === i ? v.caught[i] - 1 : null }) };
      }),
    });
  }
  // Sprechblase in der Tischmitte. Wer herauskommt, wählt hier den Wert.
  renderTalk() {
    const v = this.v; const l = v.pile[v.pile.length - 1];
    let h = ''; let from = null; let cls = '';
    if (v.phase === 'zeigen') {
      const x = v.show; from = x.seat; cls = ' done';
      h = `<small>${x.seat === v.me ? 'Du hast' : esc(this.name(x.seat)) + ' hat'} gesagt: ${esc(claim(x.cards.length, x.rank))}</small><b class="sm-late">${x.lie ? 'Geschummelt!' : 'Ehrlich!'}</b>`;
    } else if (v.phase === 'spiel' && l) {
      from = l.seat;
      h = `<small>${l.seat === v.me ? 'Du sagst' : esc(this.name(l.seat)) + ' sagt'}:</small><b>${upper(claim(l.k, v.rank))}!</b>`;
    } else if (this.leading) {
      const call = this.call;
      h = `<small>Was sagst du an?</small><span class="sm-ranks" style="--cols:${v.deck === 32 ? (this.wide ? 8 : 4) : this.wide ? 7 : this.say > 280 ? 7 : this.say > 190 ? 5 : 4}" role="group" aria-label="Ansage">${ranksOf(v.deck).map((r) => `<button type="button" data-ui="rank" data-r="${r}" class="${r === call ? 'sm-on' : ''}" aria-pressed="${r === call}" aria-label="${plural(r)}" ${v.gone.includes(r) ? 'disabled' : ''}>${r}</button>`).join('')}</span>`;
      cls = ' sm-pick';
    } else if (v.phase === 'spiel') { from = v.turn; cls = ' think'; h = `<small>${esc(this.name(v.turn))} beginnt und überlegt.</small>`; }
    let tail = '';
    if (from !== null) {
      // Die Spitze der Blase zeigt zu dem, der spricht.
      const p = this.tisch.spot(from); const W = this.tableEl.clientWidth;
      const down = from === v.me || p.y > this.mid.parentElement.offsetTop + 90; const side = p.x < W * 0.4 ? 'l' : p.x > W * 0.6 ? 'r' : 'm';
      tail = `<svg class="sm-tail ${down ? 'down' : 'up'} ${side}" viewBox="0 0 34 24" aria-hidden="true"><path d="${side === 'l' ? 'M4 24C8 14 10 8 8 0 18 6 28 14 32 24Z' : side === 'r' ? 'M30 24C26 14 24 8 26 0 16 6 6 14 2 24Z' : 'M5 24Q15 14 17 0q2 14 12 24Z'}" fill="#fff"/></svg>`;
    }
    this.set('talk', h ? `<div class="sm-bub${cls}">${tail}${h}</div>` : '');
    const k = v.pile.reduce((x, p) => x + p.k, 0);
    this.set('note', [k && !this.leading ? `<span>${v.phase === 'zeigen' ? '' : 'Im Stapel: '}${countText(k)}${v.phase === 'zeigen' ? ' im Stapel' : ''}</span>` : '', v.gone.length && !this.leading ? `<span>Aus dem Spiel: ${v.gone.join(', ')}</span>` : ''].join(''));
    let t = '';
    if (v.phase === 'spiel' && v.wait) t = `<i style="--from:1;--ms:${v.counts[l.seat] ? 3000 : 4500}ms" data-no="${v.no}"></i>`;
    else if (this.end !== null && v.cfg.timer) { const left = Math.max(0, this.end - performance.now()); t = `<i style="--from:${Math.min(1, left / (v.cfg.timer * 1000)).toFixed(3)};--ms:${Math.round(left)}ms"></i>`; }
    this.set('time', t);
  }
  renderHand() {
    const v = this.v;
    // Ohne Karten bleibt der Bereich gleich hoch, damit der Tisch nicht springt.
    const empty = !v.hand.length; const low = this.el.querySelector('.sm-low');
    if (empty && this.ready && !low.classList.contains('empty')) low.style.height = low.offsetHeight + 'px';
    if (!empty) low.style.height = '';
    low.classList.toggle('empty', empty);
    // Wer den Stapel nehmen musste, hat schnell 30 Karten: Dann werden sie kleiner, statt den Tisch wegzudrücken.
    // Reicht auch das nicht, lässt sich die Hand schieben.
    const wide = innerWidth > innerHeight && innerHeight <= 540;
    const W = this.handEl.clientWidth || 360; const max = wide ? innerHeight - 195 : Math.max(140, innerHeight * 0.25); const most = wide ? max : innerHeight * 0.34;
    const tall = (cw) => fanLayout(v.hand.length, W, { cw }).h;
    let cw = 80; while (cw > 46 && tall(cw) > max) cw -= 2;
    const many = tall(cw) > most + 4; const box = this.handEl.parentElement;
    box.classList.toggle('many', many); box.style.maxHeight = many ? Math.round(most) + 'px' : '';
    this.hand.cw = cw;
    this.hand.update({ cards: v.hand, picked: this.sel, playable: null });
  }
  renderSay() {
    const [a, b] = this.lines();
    this.todoEl.textContent = a;
    this.didEl.textContent = b;
  }
  // Was zu tun ist und ein Satz dazu.
  lines() {
    const v = this.v; const nm = (i) => this.name(i); const me = v.me; const l = v.pile[v.pile.length - 1];
    const e = v.evs.filter((x) => !['neu', 'leg', 'ende', 'zweifel'].includes(x.t)).slice(-3);
    const i0 = v.evs.findLast((x) => x.t === 'leg' || x.t === 'neu'); // nur, was nach dem letzten Legen passiert ist
    const news = e.filter((x) => !i0 || x.i > i0.i).map((x) => eventText(x, v, nm));
    if (v.phase === 'zeigen') { const x = v.show; return [`${x.by === me ? 'Du glaubst' : nm(x.by) + ' glaubt'} ${x.seat === me ? 'dir' : nm(x.seat)} nicht.`, `${x.take === me ? 'Du nimmst' : nm(x.take) + ' nimmt'} ${cardsText(x.k)}.`]; }
    if (this.over) { const x = v.cfg.end === 'erster' ? v.out[0] : v.gain.indexOf(1); return [`Runde ${v.round} ist vorbei.`, x < 0 ? 'Keiner bleibt übrig.' : v.cfg.end === 'erster' ? `${x === me ? 'Du bist' : nm(x) + ' ist'} zuerst alle Karten los.` : `${x === me ? 'Du bleibst' : nm(x) + ' bleibt'} übrig.`]; }
    if (me !== null && !v.hand.length && v.out.includes(me)) return [`Du bist alle Karten los, ${v.out.indexOf(me) + 1}. Platz.`, news.pop() || `${nm(v.turn)} ist dran.`];
    if (me !== null && !v.hand.length) return ['Das waren deine letzten Karten.', `Jetzt entscheidet ${nm(v.turn)}, ob das stimmt.`];
    if (this.sel.length && (this.mine || !l)) {
      const r = this.call;
      if (!r) return ['Sag an, was es sein soll.', 'Tippe oben auf einen Wert.'];
      if (this.mine && !v.closing) return [`${namesOf(this.sel)}`, `Als „${claim(this.sel.length, r)}“ wäre das ${this.sel.every((c) => rankOf(c) === r) ? 'ehrlich' : 'geschummelt'}.`];
    }
    if (v.wait) return ['Zweifelt jemand?', l.seat === me ? 'Jetzt ruhig bleiben.' : v.turn === me ? 'Gleich bist du dran.' : 'Wer zuerst tippt, zählt.'];
    if (!this.mine) return [`${nm(v.turn)} ist dran.`, news.join(' ') || (v.can ? 'Du kannst noch zweifeln.' : '')];
    if (this.leading) return [news.length ? 'Du beginnst.' : 'Du beginnst. Such Karten aus.', news.join(' ') || `Eine bis ${word(MAX)}, verdeckt.`];
    if (v.closing) return [`Das ${l.k === 1 ? 'war die letzte Karte' : 'waren die letzten Karten'} von ${nm(l.seat)}.`, 'Glaubst du das, ist die Runde vorbei.'];
    return [`Leg ${plural(v.rank)}. Oder tu so.`, v.cfg.doubt === 'naechster' ? `Wenn du legst, glaubst du ${nm(l.seat)}.` : 'Zweifeln kannst du immer noch.'];
  }

  // ---------- Stapel ----------
  renderPile() {
    const v = this.v; const open = v.phase === 'zeigen';
    const first = v.no - v.pile.length; // laufende Nummer des untersten Zugs
    const old = new Map([...this.pileEl.querySelectorAll('.sm-set:not(.gone)')].map((e) => [e.dataset.k, e]));
    this.sets = v.pile.map((x, i) => {
      const k = `${v.round}:${first + i}`;
      let e = old.get(k); const isNew = !e;
      if (e) old.delete(k);
      else {
        e = document.createElement('div');
        e.className = 'sm-set'; e.dataset.k = k;
        e.innerHTML = Array.from({ length: x.k }, () => `<span><i>${backSVG(BACK)}</i></span>`).join('');
        this.pileEl.appendChild(e);
      }
      return { e, x, isNew, no: first + i };
    });
    const last = this.sets[this.sets.length - 1];
    if (open && last && !last.e.classList.contains('open')) {
      last.e.classList.add('open');
      [...last.e.children].forEach((c, i) => c.insertAdjacentHTML('beforeend', `<i class="front">${cardSVG(v.show.cards[i])}</i>`));
    }
    const nimm = v.evs.findLast((e) => e.t === 'nimm');
    for (const e of old.values()) this.fly(e, nimm ? nimm.seat : null);
    this.placePile();
    for (const { e, x, isNew } of this.sets) if (isNew && this.ready && !calm()) {
      const [dx, dy] = this.way(x.seat);
      e.animate([{ translate: `${dx}px ${dy}px`, scale: '.4', opacity: 0.2 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 280, easing: 'cubic-bezier(.2,.8,.3,1)' });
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
    e.animate([{ translate: '0 0', opacity: 1 }, { translate: `${dx * 0.8}px ${dy * 0.8}px`, scale: '.4', opacity: 0 }], { duration: 420, easing: 'ease-in' }).onfinish = () => e.remove();
    this.later(520, () => e.remove());
  }
  placePile() {
    if (!this.sets) return;
    const W = this.pileEl.clientWidth; const H = this.pileEl.clientHeight;
    const cw = Math.max(26, Math.min(84, W * (this.mid.classList.contains('flat') ? 0.7 : 0.42), (H - 12) / 1.62));
    this.pileEl.style.setProperty('--cw', cw.toFixed(1) + 'px');
    this.sets.forEach(({ e, x, no }, i) => {
      const top = i === this.sets.length - 1; const k = x.k;
      // Ältere Karten liegen durcheinander darunter. Die Lage hängt nur von der Nummer ab, nicht vom Inhalt.
      const a = ((no * 47) % 50) - 25; const ox = (((no * 29) % 17) - 8) / 8;
      e.style.transform = top ? 'none' : `translate(${(ox * cw * 0.5).toFixed(1)}px, ${(-cw * 0.16).toFixed(1)}px) rotate(${a}deg) scale(.74)`;
      e.style.zIndex = i;
      e.classList.toggle('old', !top);
      const step = Math.min(cw * 0.78, k > 1 ? (W - cw * 1.08) / (k - 1) : 0);
      [...e.children].forEach((c, j) => { const o = j - (k - 1) / 2; c.style.transform = `translate(${(o * step).toFixed(1)}px, ${(Math.abs(o) * 3).toFixed(1)}px) rotate(${(o * (k > 2 ? 5 : 11)).toFixed(1)}deg)`; });
    });
  }

  // ---------- Eingaben ----------
  renderActs() {
    const v = this.v; const b = (ui, text, on = true, cls = '') => `<button type="button" class="sm-btn ${cls}" data-ui="${ui}" ${on ? '' : 'disabled'}>${text}</button>`;
    let h = '';
    if (v.me !== null && v.hand.length && (v.phase === 'spiel' || v.phase === 'zeigen')) {
      const go = this.mine && !v.wait && !this.sent; const r = this.call;
      if (v.closing && this.mine) h += b('glaub', 'Glaub ich', go);
      else h += b('leg', this.sel.length && r && this.mine ? `${esc(upper(claim(this.sel.length, r, true)))} legen` : this.mine ? 'Karten antippen' : 'Karten legen', go && this.sel.length > 0 && !!r);
      h += b('zweifel', 'Glaub ich nicht!', v.can && !this.sent, 'red');
    }
    this.set('acts', h);
  }
  tap(c) {
    if (!this.v.hand.includes(c)) return;
    if (this.sel.includes(c)) this.sel = this.sel.filter((y) => y !== c);
    else if (this.sel.length >= MAX) { this.ctx.toast(`Höchstens ${word(MAX)} Karten auf einmal`); return; } else this.sel = [...this.sel, c];
    this.renderHand(); this.renderPick(); this.renderTalk();
  }
  send(a) { if (!this.partie || (this.partie.busy && a.t !== 'zweifel')) return; this.sent = true; this.partie.act(a); if (!this.dead) this.renderActs(); }
  click(e) {
    const t = e.target.closest('[data-ui]');
    if (!t || !this.v || t.disabled) return;
    const v = this.v;
    switch (t.dataset.ui) {
      case 'leg': if (this.mine && this.sel.length && this.call) { const a = { t: 'leg', cards: this.sel, rank: this.call }; this.send(a); } break;
      case 'zweifel': if (v.can) this.send({ t: 'zweifel', no: v.no }); break;
      case 'glaub': this.send({ t: 'glaub' }); break;
      case 'rank': this.rank = this.rank === t.dataset.r ? null : t.dataset.r; this.renderTalk(); this.renderPick(); { const x = this.talkEl.querySelector(`[data-r="${t.dataset.r}"]`); if (x) x.focus({ preventScroll: true }); } break;
      case 'bereit': this.send({ t: 'bereit', r: v.round }); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(v.cfg, v.deck) + CLOSE); break;
      case 'points': this.open(`<h3>Punkte</h3>${this.pointsHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.close(); break;
      case 'back': if (this.partie) this.partie.back(); break;
      case 'proxy': this.partie.setProxy(Number(t.dataset.who), t.dataset.on === '1'); this.close(); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Der Raum und sein Code bleiben.</p><button type="button" class="sm-btn" data-ui="lobby">Beenden</button><button type="button" class="sm-btn line" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }

  // ---------- Fenster ----------
  open(html, kind = 'menu') { this.lay = kind; this.layEl.innerHTML = `<div class="sm-sheet" role="dialog" aria-modal="true">${html}</div>`; this.layEl.hidden = false; }
  close() {
    this.lay = null; this.layEl.hidden = true; this.layEl.innerHTML = '';
    if (this.endOpen && this.over) this.renderEnd();
  }
  menu() {
    const b = (ui, t) => `<button type="button" class="sm-btn line" data-ui="${ui}">${t}</button>`;
    this.open(`<h3>Menü</h3>${b('points', 'Punkte')}${b('rules', 'Regeln')}${b('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${this.ctx.isHost ? b('stop', 'Partie beenden, zurück in den Warteraum') : ''}${b('leave', 'Spiel verlassen')}${CLOSE}`);
  }
  seat(i) {
    const v = this.v; const p = this.ctx.roster[i]; const away = this.m.away[i];
    if (!p) return;
    this.open(`<h3>${esc(p.name)}</h3><p>${countText(v.counts[i])}, ${pointsText(v.points[i], v.cfg.end)}, ${caughtText(v.caught[i])}.</p>${this.ctx.isHost && !p.bot && i !== v.me ? `<button type="button" class="sm-btn line" data-ui="proxy" data-who="${i}" data-on="${away === 'computer' ? 0 : 1}">${away === 'computer' ? 'Wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`);
  }
  // Rangliste: viele Siege oder wenige Striche oben.
  order() { const v = this.v; const f = v.cfg.end === 'erster' ? -1 : 1; return v.points.map((_, i) => i).sort((a, b) => f * (v.points[a] - v.points[b]) || v.caught[a] - v.caught[b]); }
  pointsHTML(left = false) {
    const v = this.v;
    return `<ol class="sm-list">${this.order().map((i) => `<li class="${i === v.me ? 'me' : ''}">${faceSVG(i, Math.min(3, v.caught[i]))}<span><b>${esc(this.name(i))}</b><small>${left ? (v.counts[i] ? countText(v.counts[i]) + ' übrig, ' : 'alle Karten los, ') : ''}${caughtText(v.caught[i])}</small></span><strong>${left && v.gain[i] ? '<em>+1</em> ' : ''}${v.points[i]}</strong></li>`).join('')}</ol>`;
  }
  renderEnd() {
    const v = this.v; const final = v.phase === 'aus'; const me = v.me; const first = v.cfg.end === 'erster';
    if (this.lay && this.lay !== 'end') return;
    const best = (first ? Math.max : Math.min)(...v.points); const win = v.points.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0);
    const one = v.gain.indexOf(1);
    let head;
    if (final) {
      // Bei Strichen gewinnen oft viele auf einmal, dann steht oben, wer am häufigsten übrig geblieben ist.
      const most = Math.max(...v.points); const many = !first && win.length > 2;
      const who = many ? v.points.map((x, i) => (x === most ? i : -1)).filter((i) => i >= 0) : win;
      const names = esc(listText([...who.filter((i) => i !== me).map((i) => this.name(i)), ...(who.includes(me) ? ['du'] : [])]));
      const verb = (du, er, ihr, sie) => (who.includes(me) ? (who.length > 1 ? ihr : du) : who.length > 1 ? sie : er);
      head = best === most ? 'Unentschieden!' : many ? `${upper(names)} ${verb('hast', 'hat', 'habt', 'haben')} die meisten Striche!` : `${upper(names)} ${verb('gewinnst', 'gewinnt', 'gewinnt', 'gewinnen')}!`;
    }
    else head = one < 0 ? 'Unentschieden!' : first ? (one === me ? 'Du bist zuerst fertig!' : `${esc(this.name(one))} ist zuerst fertig!`) : one === me ? 'Du bleibst übrig!' : `${esc(this.name(one))} bleibt übrig!`;
    const wait = v.ready.map((x, i) => (!x && !this.ctx.roster[i].bot && !this.m.away[i] && i !== me ? this.name(i) : null)).filter(Boolean);
    let foot;
    if (final) foot = this.ctx.isHost ? '<button type="button" class="sm-btn" data-ui="lobby">Zurück in den Warteraum</button>' : '<p>Der Spielleiter bringt euch zurück in den Warteraum.</p>';
    else if (me !== null && !v.ready[me]) foot = '<button type="button" class="sm-btn" data-ui="bereit">Nächste Runde</button>';
    else foot = `<p>${wait.length ? `Warte auf ${esc(listText(wait))}.` : 'Gleich geht es weiter.'}</p>`;
    this.open(`<h3>${head}</h3><p>${final ? `Endstand nach ${v.round} Runden, gezählt werden ${first ? 'Siege' : 'Striche'}.` : `Runde ${v.round}, rechts stehen die ${first ? 'Siege' : 'Striche'}.`}</p>${this.pointsHTML(true)}${foot}`, 'end');
  }
}
