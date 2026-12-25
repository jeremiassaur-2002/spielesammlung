// Der Spieltisch. Zeichnet nur die eigene Sicht und meldet Wünsche an die Spielleitung. Wer mit wem spielt, steht hier
// genau so weit, wie es die Sicht hergibt (v.party), nie als Vermutung.
import { Hand, fanLayout, cardSVG, backSVG } from '../ui/karten.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { SOLOS, base, classOf, sortCards, augenOf } from './cards.js';
import { mayMarry, mayBePoor } from './rules.js';
import { BACK, ICON, face, layout, tableSVG } from './art.js';
import { esc, GAME, card, upper, listText, cardsText, pointsText, signed, plus, trickText, PARTY, levelText, callText, LEVEL_HINT, SOLO, SOLO_SHORT, soloHint, suitText, sideText, lastNews, itemText, resultText, sumText, BOCK, finalText, rulesHTML } from './text.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const btn = (ui, text, { on = true, cls = '', data = '' } = {}) => `<button type="button" class="dk-btn ${cls}" data-ui="${ui}" ${data} ${on ? '' : 'disabled'}>${text}</button>`;
const CLOSE = btn('close', 'Zurück zum Tisch');

export class Table {
  constructor(root, ctx) {
    Object.assign(this, { root, ctx, partie: null, v: null, m: null, sel: [], pick: null, solo: null, seen: 0, html: {}, timers: new Set(), endShown: '', sent: false });
    root.innerHTML = `<div class="dk">
      <header class="dk-top"><button type="button" class="dk-ic" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="dk-title"><h1>${esc(GAME)}</h1><p class="dk-info"></p></div><button type="button" class="dk-ic dk-q" data-ui="rules" aria-label="Regeln">?</button></header>
      <p class="dk-warn" role="status" hidden></p>
      <div class="dk-table"><svg class="dk-cloth" aria-hidden="true"></svg><div class="dk-mid"></div><div class="dk-pile"></div><div class="dk-seats"></div><p class="dk-note" aria-live="polite"></p><div class="dk-self"></div><button type="button" class="dk-last" data-ui="last" hidden><span>${backSVG(BACK)}</span>Letzter Stich</button></div>
      <div class="dk-low"><div class="dk-time"></div><div class="dk-say"><span class="dk-pill"></span><div aria-live="polite"><p class="dk-todo"></p><p class="dk-side"></p></div></div><div class="dk-scroll"><div class="dk-hand" role="group" aria-label="Deine Karten"></div></div><div class="dk-acts"></div></div>
      <div class="dk-over" hidden></div>
      <div class="dk-lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of ['info', 'warn', 'table', 'cloth', 'mid', 'pile', 'seats', 'note', 'self', 'last', 'low', 'time', 'say', 'pill', 'todo', 'side', 'scroll', 'hand', 'acts', 'over', 'lay']) this[k + 'El'] = this.el.querySelector('.dk-' + k);
    this.hand = new Hand(this.handEl, { onTap: (c) => this.tap(c), face: (c) => cardSVG(base(c)), name: card });
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => { if (e.key !== 'Escape' || !this.v) return; if (!this.layEl.hidden) { if (this.lay !== 'end') this.close(); } else if (this.pick) this.setPick(null); };
    document.addEventListener('keydown', this.onKey);
    this.obs = new ResizeObserver(() => { if (this.v) { this.drawTable(); this.placePile(); } });
    this.obs.observe(this.tableEl);
  }
  connect(partie) { this.partie = partie; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    for (const t of this.timers) clearTimeout(t);
    this.obs.disconnect(); this.hand.stop();
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(k, html) { if (this.html[k] !== html) { this.html[k] = html; this[k + 'El'].innerHTML = html; } }
  name(i) { const p = this.ctx.roster[i]; return p ? String(p.name) : '?'; }
  get nm() { return (i) => this.name(i); }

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
    const fresh = !old || old.deal !== v.deal;
    this.sel = fresh ? [] : this.sel.filter((c) => v.hand.includes(c));
    if (old && old.phase !== v.phase && old.phase === 'geben') this.sel = [];
    if (this.mine && v.legal) this.sel = this.sel.filter((c) => v.legal.includes(c));
    if (fresh) { this.pick = null; this.solo = null; }
    if ((this.pick === 'solo' && !this.choosing) || (this.pick === 'ansage' && !v.can.length) || (this.pick === 'last' && !v.log.length)) this.pick = null;
    this.render();
    if (old) this.effects(evs);
    const turn = (x) => x && x.me !== null && ((x.phase === 'melden' && x.mine && !x.choice) || (['spiel', 'armut', 'geben'].includes(x.phase) && x.turn === x.me)) && x.phase + x.deal + x.log.length;
    if (turn(v) && turn(v) !== turn(old)) { sfx.turn(); if (old && navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } } }
    if (this.over) {
      const key = v.round + v.phase;
      if (this.endShown !== key) { this.endShown = key; this.endOpen = false; this.later(old ? 500 : 0, () => { if (this.over) { this.endOpen = true; this.renderEnd(); } }); } else if (this.endOpen) this.renderEnd();
    } else if (this.lay === 'end') this.close();
  }
  effects(evs) {
    for (const e of evs) {
      if (e.t === 'leg') sfx.card();
      if (e.t === 'neu') sfx.deal(12);
      if (['ansage', 'schwein', 'solo', 'hochzeit', 'partner'].includes(e.t)) sfx.magic();
      if (e.t === 'fuchs' || e.t === 'doko') sfx.chip();
      if (e.t === 'ende' && this.v.mine && this.v.result && this.v.result.gain[this.v.me] > 0) sfx.win();
    }
  }
  get over() { return this.v.phase === 'ende' || this.v.phase === 'aus'; }
  get mine() { const v = this.v; return v.mine && v.phase === 'spiel' && v.turn === v.me; }
  get choosing() { const v = this.v; return v.mine && v.phase === 'melden' && !v.choice; }
  get giving() { const v = this.v; return v.mine && v.phase === 'geben' && v.turn === v.me; }
  // Unten sitzt man selbst. Wer zuschaut oder aussetzt, sieht dort den ersten der vier.
  get bottom() { return this.v.mine ? this.v.me : this.v.play[0]; }
  rel(seat) { const { play } = this.v; return (play.indexOf(seat) - play.indexOf(this.bottom) + 4) % 4; }

  // ---------- Zeichnen ----------
  render() {
    const v = this.v;
    const no = Math.min(v.size, v.log.length + (v.phase === 'spiel' ? 1 : 0));
    this.set('info', `${(this.over ? v.result.factor > 1 : v.bock) ? 'Bockrunde' : `Spiel ${v.round}${v.cfg.rounds ? ' von ' + v.cfg.rounds : ''}`}${no && !this.over ? ', ' + trickText(no) : ''}`);
    this.renderWarn();
    this.renderSay();
    this.renderActs();
    this.renderHand();
    this.drawTable();
    this.renderPile();
    this.renderOver();
    let t = '';
    if (this.end !== null && v.cfg.timer) { const left = Math.max(0, this.end - performance.now()); t = `<i style="--from:${Math.min(1, left / (v.cfg.timer * 1000)).toFixed(3)};--ms:${Math.round(left)}ms"></i>`; }
    this.set('time', t);
  }
  renderWarn() {
    const v = this.v; const away = v.me !== null && this.m.away[v.me];
    const h = this.lost ? 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.' : away ? 'Ein Computer spielt gerade für dich. <button type="button" class="dk-ln" data-ui="back">Selbst weiterspielen</button>' : '';
    this.set('warn', h);
    this.warnEl.hidden = !h;
  }
  // Augen oder, wenn sie verdeckt bleiben sollen, die Zahl der Stiche.
  score(i) { const v = this.v; return v.cfg.augen || this.over ? `${v.augen[i]} Augen` : v.tricks[i] === 1 ? '1 Stich' : `${v.tricks[i]} Stiche`; }
  called(i) { return this.v.calls.findLast((c) => c.seat === i); }
  drawTable() {
    const v = this.v; const W = this.tableEl.clientWidth; const H = this.tableEl.clientHeight;
    if (!W || !H) return;
    const L = this.L = layout(W, H, !v.mine);
    this.clothEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.set('cloth', tableSVG(W, H, L.g));
    const before = ['melden', 'armut', 'geben'].includes(v.phase);
    this.set('seats', v.play.map((i) => {
      const r = this.rel(i); const p = L.seats[r];
      if (!p) return '';
      const party = v.party[i]; const c = this.called(i); const away = this.m.away[i];
      const on = v.phase === 'melden' ? !v.picked.includes(i) : v.turn === i;
      const first = away ? 'Computer spielt' : v.phase === 'melden' ? (on ? 'überlegt' : 'hat gewählt') : before ? (i === v.play[0] ? 'kommt heraus' : 'wartet') : this.score(i);
      const second = c ? `„${levelText(c.l, c.p)}“` : v.kind === 'solo' && v.solo === i ? SOLO[v.mode] : v.bride === i ? 'Hochzeit' : v.armut && v.armut.from === i ? 'Armut' : '';
      const lines = L.small ? [c && c.l && !away ? callText(c.l, c.p) : !before && party && !away ? `${PARTY[party]}, ${first}` : first] : [first, second];
      return `<button type="button" class="tb-seat${L.small ? ' small' : ''}${on ? ' on' : ''}${away ? ' dim' : ''}" data-ui="seat" data-seat="${i}" style="left:${(p.x - L.w / 2).toFixed(1)}px;top:${(p.y - L.h / 2).toFixed(1)}px;width:${L.w.toFixed(1)}px;height:${L.h}px">${L.small ? '' : face(this.name(i), i, before && !party ? '' : party || '?')}<span class="tb-plate"><b>${esc(this.name(i))}</b>${lines.filter(Boolean).map((l) => `<small>${esc(l)}</small>`).join('')}</span></button>`;
    }).join(''));
    const myTurn = v.mine && (this.choosing || v.turn === v.me);
    this.set('self', v.mine ? `<span class="${myTurn ? 'on' : ''}"><b>Du</b><small>${this.score(v.me)}</small></span>` : '');
    this.lastEl.hidden = !v.log.length || this.over || (v.log.length === 1 && v.phase === 'stich');
    let h = '';
    if (!v.trick.length && !this.over) {
      const lead = v.phase === 'spiel' ? v.turn : v.play[0];
      h = `${v.log.length ? '' : `<b>Spiel ${v.round}</b>`}<span>${lead === v.me ? 'Du kommst heraus' : esc(this.name(lead)) + ' kommt heraus'}</span>`;
      if (v.phase === 'armut' || v.phase === 'geben') h = `<b>Armut</b><span>${v.phase === 'geben' ? `Zurück gehen ${cardsText(v.armut.k)}` : v.armut.k ? `${upper(cardsText(v.armut.k))} zum Mitnehmen` : 'Kein einziger Trumpf'}</span>`;
    }
    this.set('mid', h);
    this.midEl.style.top = L.top + 'px'; this.midEl.style.height = L.bottom - L.top + 'px';
    this.midEl.classList.toggle('low', L.small);
    const note = this.over ? '' : lastNews(v, this.nm) || (v.phase === 'stich' ? `${augenOf(v.trick.map((x) => x.c))} Augen` : '');
    this.set('note', note ? `<span>${esc(note)}</span>` : '');
    this.noteEl.style.top = L.note + 'px';
  }

  // ---------- Stich ----------
  renderPile() {
    const v = this.v;
    const no = v.log.length - (v.phase === 'stich' ? 1 : 0);
    const old = new Map([...this.pileEl.querySelectorAll('.dk-c:not(.gone)')].map((e) => [e.dataset.k, e]));
    this.laid = v.trick.map((x) => {
      const k = `${v.deal}:${no}:${x.seat}`; let e = old.get(k); const isNew = !e;
      if (e) old.delete(k);
      else {
        e = document.createElement('div');
        e.className = 'dk-c'; e.dataset.k = k;
        e.innerHTML = cardSVG(base(x.c));
        this.pileEl.appendChild(e);
      }
      e.classList.toggle('win', v.win === x.seat); e.classList.toggle('no', v.win !== null && v.win !== x.seat);
      return { e, x, isNew };
    });
    const last = v.log[v.log.length - 1];
    for (const e of old.values()) this.fly(e, last && v.phase !== 'melden' ? last.win : null);
    this.placePile();
    for (const { e, x, isNew } of this.laid) if (isNew && this.ready && !calm()) {
      const [dx, dy] = this.way(x.seat);
      e.animate([{ translate: `${dx}px ${dy}px`, scale: '.6', opacity: 0.3 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
    this.ready = true;
  }
  // Weg von der Tischmitte zu einem Platz.
  way(seat) {
    const L = this.L; const p = (this.v.play.includes(seat) && L.seats[this.rel(seat)]) || { x: this.tableEl.clientWidth / 2, y: this.tableEl.clientHeight + 40 };
    return [Math.round((p.x - this.tableEl.clientWidth / 2) * 0.9), Math.round((p.y - L.cy) * 0.9)];
  }
  fly(e, seat) {
    if (seat === null || calm() || !this.L) { e.remove(); return; }
    e.classList.add('gone');
    const [dx, dy] = this.way(seat);
    e.animate([{ translate: '0 0', opacity: 1 }, { translate: `${dx}px ${dy}px`, scale: '.4', opacity: 0 }], { duration: 380, easing: 'ease-in' }).onfinish = () => e.remove();
    this.later(480, () => e.remove());
  }
  placePile() {
    const L = this.L;
    if (!this.laid || !L) return;
    this.pileEl.style.setProperty('--cw', L.cw.toFixed(1) + 'px');
    this.laid.forEach(({ e, x }, i) => { const p = L.at[this.rel(x.seat)]; e.style.left = p.x.toFixed(1) + 'px'; e.style.top = p.y.toFixed(1) + 'px'; e.style.rotate = p.a + 'deg'; e.style.zIndex = i; });
  }

  // ---------- Unten: Ansage, Hand, Knöpfe ----------
  renderSay() {
    const v = this.v; const [a, b] = this.lines();
    this.todoEl.textContent = a;
    this.sideEl.textContent = b;
    const p = v.mine && !['melden', 'armut'].includes(v.phase) ? v.party[v.me] || '?' : '';
    this.pillEl.hidden = !p;
    this.pillEl.className = 'dk-pill ' + (p === '?' ? 'q' : p);
    this.pillEl.textContent = p === '?' ? '?' : p ? PARTY[p] : '';
  }
  // Was zu tun ist und mit wem man spielt.
  lines() {
    const v = this.v; const nm = this.nm; const { me } = v; const side = sideText(v, nm);
    if (this.over) { const r = resultText(v, nm); return [r.head, r.text.join('. ') + '.']; }
    if (v.phase === 'melden') {
      if (!v.mine) return [me === null ? 'Du schaust zu.' : 'Du setzt dieses Spiel aus.', 'Gleich geht es los.'];
      if (this.choosing) return ['Wie willst du spielen?', mayMarry(v.hand) ? 'Du hast beide Kreuz-Damen. Ohne Hochzeit spielst du heimlich allein.' : 'Was du auf der Hand hast, sieht keiner.'];
      const wait = v.play.filter((i) => !v.picked.includes(i)).map(nm);
      const what = { gesund: 'Du spielst normal.', hochzeit: 'Du meldest Hochzeit.', armut: 'Du meldest Armut.', solo: `Du meldest ein ${SOLO[v.choice.m]}.` }[v.choice.w];
      return [what, wait.length ? `Es fehlt noch: ${listText(wait)}.` : ''];
    }
    const x = v.armut;
    if (v.phase === 'armut') {
      if (v.turn === me) return [`${nm(x.from)} hat Armut.`, x.k ? `Nimmst du ${x.k === 1 ? 'den Trumpf' : `die ${cardsText(x.k)}`}, spielt ihr zusammen. Du gibst gleich viele Karten zurück.` : 'Kein einziger Trumpf. Nimmst du an, spielt ihr zusammen.'];
      return [x.from === me ? 'Du hast deine Trümpfe hingelegt.' : `${nm(x.from)} hat Armut.`, `${nm(v.turn)} überlegt, ob das passt.`];
    }
    if (v.phase === 'geben') {
      if (this.giving) return [`Gib ${nm(x.from)} ${cardsText(x.k)} zurück.`, `Bekommen hast du ${listText(x.gives.map(card))}.`];
      return [`${nm(v.turn)} nimmt die Armut.`, 'Jetzt gehen gleich viele Karten zurück.'];
    }
    if (v.phase === 'stich') return [v.win === me ? 'Dein Stich!' : `Der Stich geht an ${nm(v.win)}.`, side];
    if (!this.mine) return [`${nm(v.turn)} ist dran.`, side];
    if (!v.trick.length) return ['Du kommst heraus.', side];
    const need = classOf(v.trick[0].c, v.mode);
    return [v.hand.some((c) => classOf(c, v.mode) === need) ? `Du bist dran. Bediene ${suitText(need, v.mode)}.` : 'Du bist dran. Leg, was du willst.', side];
  }
  renderHand() {
    const v = this.v; const empty = !v.hand.length; const low = this.lowEl;
    // Ohne Karten bleibt der Bereich gleich hoch, damit der Tisch nicht springt.
    if (empty && this.ready && v.mine && !low.classList.contains('empty')) low.style.height = low.offsetHeight + 'px';
    if (!empty || !v.mine) low.style.height = '';
    low.classList.toggle('empty', empty);
    const wide = innerWidth > innerHeight && innerHeight <= 540;
    const W = this.handEl.clientWidth || 360; const max = wide ? innerHeight - 225 : Math.max(118, innerHeight * 0.24);
    // Lieber etwas kleinere Karten in einer Reihe als zwei Reihen.
    let cw = 84; while (cw > 66 && fanLayout(v.hand.length, W, { cw }).rows > 1) cw -= 2;
    while (cw > 48 && fanLayout(v.hand.length, W, { cw }).h > max) cw -= 2;
    this.hand.cw = cw;
    const cards = this.pick === 'solo' && this.solo ? sortCards(v.hand, this.solo) : v.hand;
    this.hand.update({ cards, picked: this.sel, playable: this.mine ? v.legal : null });
  }
  renderActs() {
    const v = this.v; let h = '';
    if (this.choosing) {
      const on = !this.sent; const line = { on, cls: 'line' };
      h = mayMarry(v.hand) ? btn('hochzeit', 'Hochzeit', { on }) + btn('gesund', 'Normal spielen', line) : btn('gesund', 'Normal spielen', { on });
      if (v.cfg.solos) h += btn('solos', 'Solo …', line);
      if (mayBePoor(v.hand, v.cfg)) h += btn('armut', 'Armut', line);
    } else if (v.phase === 'armut' && v.turn === v.me) h = btn('nimm', 'Annehmen', { on: !this.sent }) + btn('lass', 'Ablehnen', { on: !this.sent, cls: 'line' });
    else if (this.giving) {
      const k = v.armut.k - this.sel.length;
      h = btn('gib', k > 0 ? `Noch ${cardsText(k)} antippen` : `${upper(cardsText(v.armut.k))} zurückgeben`, { on: !k && !this.sent });
    } else if (v.mine && (v.phase === 'spiel' || v.phase === 'stich') && v.hand.length) {
      const [c] = this.sel;
      h = btn('leg', c ? `${card(c)} legen` : this.mine ? 'Karte antippen' : 'Karte legen', { on: this.mine && !!c && !this.sent });
      if (v.can.length) h += btn('ansagen', v.can[0] ? 'Absagen' : `${PARTY[v.party[v.me]]} ansagen`, { cls: 'line' });
    }
    this.set('acts', h);
    this.actsEl.classList.toggle('three', h.split('<button').length === 4);
  }

  // ---------- Auswahl über dem Tisch, die Hand bleibt sichtbar ----------
  setPick(p) { this.pick = p; this.renderOver(); this.renderHand(); this.renderActs(); }
  renderOver() {
    const v = this.v; let h = '';
    if (this.pick === 'solo') h = `<h3>Welches Solo?</h3><div class="dk-solos">${SOLOS.map((m) => `<button type="button" data-ui="mode" data-m="${m}" class="${m === this.solo ? 'dk-on' : ''}" aria-pressed="${m === this.solo}">${SOLO_SHORT[m]}</button>`).join('')}</div><p>${this.solo ? soloHint(this.solo) : 'Du spielst allein gegen drei, und es zählt für dich dreifach.'}</p><div class="dk-row">${btn('solo', this.solo ? `${SOLO[this.solo]} melden` : 'Solo melden', { on: !!this.solo && !this.sent })}${btn('unpick', 'Doch nicht', { cls: 'line' })}</div>`;
    if (this.pick === 'ansage') {
      const p = v.party[v.me];
      h = `<h3>Was sagst du?</h3><p>Alle hören es${v.kind !== 'normal' || v.queens.length > 1 || v.queens.includes(v.me) || v.calls.some((c) => c.seat === v.me) ? '' : ` und wissen dann, dass du ${PARTY[p]} spielst`}. Zurücknehmen geht nicht.</p><div class="dk-calls">${v.can.map((l) => `<button type="button" data-ui="ansage" data-l="${l}" ${this.sent ? 'disabled' : ''}><b>${upper(levelText(l, p))}</b><small>${LEVEL_HINT[l]}</small></button>`).join('')}</div>${btn('unpick', 'Doch nicht', { cls: 'line' })}`;
    }
    if (this.pick === 'last') {
      const t = v.log[v.log.length - (v.phase === 'stich' && v.log.length > 1 ? 2 : 1)];
      h = `<h3>Letzter Stich</h3><div class="dk-four">${t.cards.map((x) => `<figure class="${x.seat === t.win ? 'win' : ''}">${cardSVG(base(x.c))}<figcaption>${x.seat === v.me ? 'Du' : esc(this.name(x.seat))}</figcaption></figure>`).join('')}</div><p>${t.win === v.me ? 'Du hast' : esc(this.name(t.win)) + ' hat'} ihn bekommen, ${augenOf(t.cards.map((x) => x.c))} Augen.</p>${btn('unpick', 'Zurück')}`;
    }
    this.set('over', h && `<div class="dk-box">${h}</div>`);
    this.overEl.hidden = !h;
  }

  // ---------- Eingaben ----------
  tap(c) {
    const v = this.v;
    if (!v.hand.includes(c)) return;
    if (this.giving) {
      if (this.sel.includes(c)) this.sel = this.sel.filter((y) => y !== c);
      else if (this.sel.length >= v.armut.k) { this.ctx.toast(`Nur ${cardsText(v.armut.k)}`); return; } else this.sel = [...this.sel, c];
    } else if (v.phase === 'spiel' || v.phase === 'stich') {
      if (this.mine && !v.legal.includes(c)) { this.ctx.toast(`Bediene ${suitText(classOf(v.trick[0].c, v.mode), v.mode)}`); return; }
      if (this.sel[0] === c) { if (this.mine) { this.lay1(); return; } this.sel = []; } else this.sel = [c];
    } else return;
    this.renderHand(); this.renderActs();
  }
  lay1() { if (this.mine && this.sel.length) this.send({ t: 'leg', c: this.sel[0] }); }
  send(a) { if (!this.partie || (this.partie.busy && a.t !== 'ansage' && a.t !== 'bereit')) return; this.sent = true; this.partie.act(a); if (!this.dead) { this.renderActs(); this.renderOver(); } }
  click(e) {
    const t = e.target.closest('[data-ui]');
    if (!t || !this.v || t.disabled) return;
    const v = this.v;
    switch (t.dataset.ui) {
      case 'leg': this.lay1(); break;
      case 'gesund': case 'hochzeit': case 'armut': this.send({ t: 'melde', w: t.dataset.ui }); break;
      case 'solos': this.setPick('solo'); break;
      case 'mode': this.solo = t.dataset.m; this.setPick('solo'); { const x = this.overEl.querySelector(`[data-m="${this.solo}"]`); if (x) x.focus({ preventScroll: true }); } break;
      case 'solo': if (this.solo) this.send({ t: 'melde', w: 'solo', m: this.solo }); break;
      case 'nimm': this.send({ t: 'nimm', ja: true }); break;
      case 'lass': this.send({ t: 'nimm', ja: false }); break;
      case 'gib': if (this.giving && this.sel.length === v.armut.k) this.send({ t: 'gib', cards: this.sel }); break;
      case 'ansagen': this.setPick('ansage'); break;
      case 'ansage': { const l = Number(t.dataset.l); this.pick = null; this.send({ t: 'ansage', l, r: v.round }); } break;
      case 'last': this.setPick(this.pick === 'last' ? null : 'last'); break;
      case 'unpick': this.solo = null; this.setPick(null); break;
      case 'bereit': this.send({ t: 'bereit', r: v.round }); break;
      case 'seat': this.seat(Number(t.dataset.seat)); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(v.cfg, v.n) + CLOSE); break;
      case 'points': this.open(`<h3>Punkte</h3>${this.pointsHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.close(); break;
      case 'back': if (this.partie) this.partie.back(); break;
      case 'proxy': this.partie.setProxy(Number(t.dataset.who), t.dataset.on === '1'); this.close(); break;
      case 'stop': this.open(`<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Der Raum und sein Code bleiben.</p>${btn('lobby', 'Beenden')}${btn('close', 'Weiterspielen', { cls: 'line' })}`); break;
      case 'lobby': this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }

  // ---------- Fenster ----------
  open(html, kind = 'menu') {
    const same = this.lay === kind && kind === 'end'; const y = same ? this.layEl.scrollTop : 0;
    this.lay = kind; this.layEl.innerHTML = `<div class="dk-sheet" role="dialog" aria-modal="true">${html}</div>`; this.layEl.hidden = false; this.layEl.scrollTop = y;
  }
  close() {
    this.lay = null; this.layEl.hidden = true; this.layEl.innerHTML = '';
    if (this.endOpen && this.over) this.renderEnd();
  }
  menu() {
    const b = (ui, t) => btn(ui, t, { cls: 'line' });
    this.open(`<h3>Menü</h3>${b('points', 'Punkte')}${b('rules', 'Regeln')}${b('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${this.ctx.isHost ? b('stop', 'Partie beenden, zurück in den Warteraum') : ''}${b('leave', 'Spiel verlassen')}${CLOSE}`);
  }
  seat(i) {
    const v = this.v; const p = this.ctx.roster[i]; const away = this.m.away[i];
    if (!p) return;
    const said = v.calls.filter((c) => c.seat === i).map((c) => levelText(c.l, c.p));
    const text = [`${pointsText(v.points[i])} insgesamt`, v.phase === 'melden' ? '' : `${this.score(i)} in diesem Spiel`].filter(Boolean).join(', ') + '.';
    this.open(`<h3>${esc(p.name)}</h3><p>${text}</p><p>${v.party[i] ? `Spielt ${PARTY[v.party[i]]}.` : 'Auf welcher Seite, ist noch offen.'}${said.length ? ` Angesagt: ${said.join(', ')}.` : ''}</p>${this.ctx.isHost && !p.bot && i !== v.me ? btn('proxy', away === 'computer' ? 'Wieder selbst spielen lassen' : `Computer für ${esc(p.name)} spielen lassen`, { cls: 'line', data: `data-who="${i}" data-on="${away === 'computer' ? 0 : 1}"` }) : ''}${CLOSE}`);
  }
  pointsHTML(left = false) {
    const v = this.v; const r = v.result; const list = v.points.map((_, i) => i).sort((a, b) => v.points[b] - v.points[a] || a - b);
    return `<ol class="dk-list">${list.map((i) => `<li class="${i === v.me ? 'me' : ''}">${face(this.name(i), i, '')}<span><b>${esc(this.name(i))}</b><small>${left ? (v.play.includes(i) ? `${PARTY[v.party[i]]}, ${v.augen[i]} Augen` : 'hat ausgesetzt') : v.play.includes(i) ? 'spielt mit' : 'setzt aus'}</small></span>${left ? `<em class="${r.gain[i] < 0 ? 'neg' : ''}">${v.play.includes(i) ? plus(r.gain[i]) : ''}</em>` : ''}<strong>${signed(v.points[i])}</strong></li>`).join('')}</ol>`;
  }
  renderEnd() {
    const v = this.v; const r = v.result; const final = v.phase === 'aus'; const { me } = v; const nm = this.nm;
    if (this.lay && this.lay !== 'end') return;
    const { head, text } = resultText(v, nm); const up = r.value < 0 ? 'ko' : 're';
    const items = r.items.map((x) => `<li><span>${esc(itemText(x, r, nm))}</span><b>${x.p === up ? '+' : '−'}${x.n}</b></li>`).join('');
    const wait = v.play.filter((i) => !v.ready[i] && !this.ctx.roster[i].bot && !this.m.away[i] && i !== me).map(nm);
    let foot;
    if (final) foot = this.ctx.isHost ? btn('lobby', 'Zurück in den Warteraum') : '<p>Der Spielleiter bringt euch zurück in den Warteraum.</p>';
    else if (v.mine && !v.ready[me]) foot = btn('bereit', 'Nächstes Spiel');
    else foot = `<p>${wait.length ? `Warte auf ${esc(listText(wait))}.` : 'Gleich geht es weiter.'}</p>`;
    this.open(`<h3>${final ? esc(finalText(v.points, me, nm)) : head}</h3><p>${text.map(esc).join('<br>')}</p>${items ? `<ul class="dk-items">${items}</ul>` : ''}<p>${esc(sumText(r, (i) => (i === me ? 'dich' : nm(i))))}.</p>${r.bock ? `<p>${BOCK[r.bock]}: Die nächsten vier Spiele zählen doppelt.</p>` : ''}<h4>${final ? 'Endstand' : 'Zwischenstand'}</h4>${this.pointsHTML(true)}${foot}`, 'end');
  }
}
