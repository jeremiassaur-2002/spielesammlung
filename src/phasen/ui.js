// Der Spieltisch. Zeichnet nur, was in der eigenen Sicht steht (view.js), und meldet Wünsche an die Spielleitung.
import { Hand } from '../ui/karten.js';
import { nameOf } from '../names.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { cardName, isJoker, isSkip, sortHand } from './cards.js';
import { TASKS, fit, suggest, missing, ends, jokerFor } from './tasks.js';
import { HouseTable, face, headOnly } from './table.js';
import { esc, cards, taskName, eventText, layText, meldText, winText, rulesHTML } from './text.js';
import { backSVG, meldSVG, plate, roof } from './art.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ICON = {
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  rules: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="18.6" r="1.6" fill="currentColor"/></svg>',
};
const LVL = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };
const CLOSE = '<button type="button" class="z-b" data-ui="close">Schließen</button>';
const mid = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

export class Table {
  constructor(root, ctx) {
    this.root = root; this.ctx = ctx; this.partie = null;
    this.v = null; this.m = null; this.seen = 0; this.log = []; this.sel = []; this.by = null; this.aim = null; this.endAt = null;
    this.stack = []; this.html = {}; this.timers = new Set(); this.lost = false; this.over = false; this.peek = false; this.sent = false; this.from = new Map();
    root.innerHTML = `<div class="z-app">
      <header class="z-top"><button type="button" class="z-ib" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="z-ti"><b>${esc(nameOf('phasen'))}</b><span class="z-round"></span></div><button type="button" class="z-ib" data-ui="rules" aria-label="Regeln">${ICON.rules}</button></header>
      <p class="z-warn" role="status" hidden></p>
      <div class="z-tbl"></div>
      <div class="z-strip"><button type="button" class="z-nr" data-ui="house"></button><button type="button" class="z-task" data-ui="task"><b class="z-big"></b><span class="z-small" aria-live="polite"></span></button><button type="button" class="z-sort" data-ui="sort"></button><i class="z-clock"></i></div>
      <div class="z-cards" role="group" aria-label="Deine Karten"></div>
      <div class="z-acts"></div>
      <div class="z-fx" aria-hidden="true"></div>
      <div class="z-end" hidden></div>
      <div class="z-lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of ['round', 'warn', 'tbl', 'strip', 'nr', 'big', 'small', 'sort', 'clock', 'cards', 'acts', 'fx', 'end', 'lay']) this[k + 'El'] = this.el.querySelector('.z-' + k);
    this.table = new HouseTable(this.tblEl, { seat: (i) => this.seat(i), pile: (x) => this.pile(x), meld: (s, i) => this.meld(s, i) });
    this.hand = new Hand(this.cardsEl, { onTap: (c) => this.tap(Number(c)), face: (c) => face(Number(c)), name: (c) => cardName(Number(c)) });
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => { if (e.key === 'Escape' && !this.layEl.hidden) this.closeLay(); };
    document.addEventListener('keydown', this.onKey);
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this.tblEl);
    this.ro.observe(this.el);
  }
  connect(partie) { this.partie = partie; if (this.v) this.render(); }
  stop() {
    this.dead = true;
    for (const t of this.timers) clearTimeout(t);
    this.ro.disconnect();
    this.hand.stop();
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(name, html) { if (this.html[name] === html) return false; this.html[name] = html; this[name + 'El'].innerHTML = html; return true; }

  // ---------- Neue Sicht ----------
  status({ err, lost }) {
    if (err) { this.ctx.toast(err); this.sent = false; this.render(); }
    if (lost !== undefined) { this.lost = lost; this.renderWarn(); }
  }
  show(v, m) {
    const old = this.v;
    const evs = v.ev.filter((e) => e.i > this.seen);
    if (evs.length) this.seen = evs[evs.length - 1].i;
    for (const e of evs) { const t = eventText(e, v); if (t) this.log.push(t); }
    if (this.log.length > 120) this.log.splice(0, this.log.length - 120);
    // Was unter der obersten Karte liegt, soweit man es gesehen hat: So ist die Ablage nicht leer, während eine Karte fliegt.
    if (!old || evs.some((e) => e.e === 'deal' || e.e === 'mix')) this.stack = [];
    for (const e of evs) if (e.e === 'drop') this.stack.push(e.card); else if (e.e === 'draw' && e.from === 'pile') this.stack.pop();
    if (this.stack[this.stack.length - 1] !== v.top) this.stack = v.top === null ? [] : [v.top];
    this.v = v; this.m = m; this.sent = false;
    this.endAt = m.left === null || m.left === undefined ? null : performance.now() + m.left;
    this.sel = this.sel.filter((c) => v.hand.includes(c));
    if (!old || old.round !== v.round || old.final !== v.final) { this.sel = []; this.aim = null; this.by = null; this.closeLay(); }
    if (this.layFor === 'play' && !this.can('play')) this.closeLay();
    this.pickAim();
    this.render();
    if (old && evs.length < 9) this.effects(evs); else this.from.clear(); // wer lange weg war, sieht gleich den neuen Stand
    if (this.can('draw') && !(old && old.round === v.round && old.turn === v.me && old.step === 'draw')) { sfx.turn(); if (old && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(25); } catch { /* egal */ } } }
    if (v.phase === 'end') {
      if (!this.over) { this.over = true; this.peek = false; this.later(old ? 1300 : 0, () => this.renderEnd(!!old)); } else this.renderEnd();
    } else { this.over = false; this.endEl.hidden = true; this.html.end = ''; }
  }
  // Welche Aufgabe man bei freier Wahl gerade im Blick hat. Nur eine Anzeige, ausgelegt wird, was passt.
  pickAim() {
    const v = this.v;
    if (!v.goals.length || v.goals.includes(this.aim)) return;
    this.aim = v.cfg.hint && v.goals.length > 1 ? v.goals.reduce((a, t) => (missing(v.hand, t) < missing(v.hand, a) ? t : a)) : v.goals[0];
  }

  // ---------- Was geht ----------
  can(step) { const v = this.v; return !!v && v.me !== null && v.phase === 'play' && v.turn === v.me && v.step === step && !this.m.away[v.me]; }
  get mine() { return this.v.me === null ? null : this.v.laid[this.v.me]; }
  // Aufgaben in der Reihenfolge, in der die Auswahl geprüft wird: die gewählte zuerst, dann die schwerste.
  goals() { const g = this.v.goals.slice().sort((a, b) => b - a); return [this.aim, ...g.filter((t) => t !== this.aim)].filter((t) => t !== null); }
  fits() {
    if (this.mine || this.sel.length < 6) return null;
    for (const task of this.goals()) { const melds = fit(this.sel, task); if (melds) return { task, melds }; }
    return null;
  }
  tip() {
    const v = this.v;
    if (!v.cfg.hint || this.mine || !this.can('play')) return null;
    for (const task of this.goals()) { const s = suggest(v.hand, task); if (s) return { task, ...s }; }
    return null;
  }
  // Alle Stellen, an die eine Karte passt.
  spots(c, only = null) {
    const v = this.v; const out = [];
    if (!this.mine || c === undefined) return out;
    v.laid.forEach((l, seat) => { if (l) l.melds.forEach((m, meld) => {
      if (only && (only[0] !== seat || only[1] !== meld)) return;
      const e = ends(m, c);
      for (const end of e) out.push({ a: { t: 'hit', card: c, seat, meld, end }, seat, m, text: e.length > 1 ? (end === 'lo' ? 'vorne anlegen' : 'hinten anlegen') : 'anlegen' });
      if (v.cfg.swap && jokerFor(m, c) >= 0) out.push({ a: { t: 'swap', card: c, seat, meld }, seat, m, text: 'Joker dafür nehmen' });
    }); });
    return out;
  }

  // ---------- Tippen ----------
  tap(c) {
    const v = this.v;
    if (this.sent || !v.hand.includes(c) || v.phase !== 'play') return;
    if (this.sel.includes(c)) this.sel = this.sel.filter((x) => x !== c);
    else this.sel = this.mine ? [c] : [...this.sel, c];
    sfx.chip();
    this.render();
  }
  pile(x) {
    if (!this.can('draw')) { if (this.can('play') && x === 'deck') this.ctx.toast('Du hast schon gezogen.'); return; }
    if (x === 'pile' && isSkip(this.v.top)) { this.ctx.toast('„Aussetzen“ darf man nicht nehmen.'); return; }
    this.act({ t: 'draw', from: x });
  }
  meld(seat, i) {
    const v = this.v; const l = v.laid[seat];
    if (!l) return;
    if (this.mine && this.can('play') && this.sel.length === 1) {
      const s = this.spots(this.sel[0], [seat, i]);
      if (!s.length) this.ctx.toast(`${cardName(this.sel[0])} passt dort nicht.`);
      else if (s.length === 1) this.act(s[0].a);
      else this.where(s);
      return;
    }
    this.sheet(`<h3>${esc(seat === v.me ? 'Deine Auslage' : 'Auslage von ' + v.players[seat].name)}</h3><p>${taskName(l.task)}</p>${l.melds.map((m) => `<div class="z-show"><i style="--n:${m.cards.length}">${meldSVG(m, m.cards.length > 9 ? 17.5 : 22)}</i><small>${meldText(m)}</small></div>`).join('')}${CLOSE}`);
  }
  where(list) {
    this.list = list;
    this.sheet(`<h3>Wohin mit ${isJoker(this.sel[0]) ? 'dem Joker' : cardName(this.sel[0])}?</h3><div class="z-mn">${list.map((s, i) => `<button type="button" class="z-spot" data-ui="spot" data-i="${i}"><i>${meldSVG(s.m, 17.5)}</i><span><b>${esc(s.seat === this.v.me ? 'Bei dir' : 'Bei ' + this.v.players[s.seat].name)}</b> ${s.text}</span></button>`).join('')}</div>${CLOSE}`, 'play');
  }
  drop(c) {
    const v = this.v;
    if (isSkip(c) && v.hand.length > 1) {
      const can = v.players.map((_, i) => i).filter((i) => i !== v.me && !v.players[i].skip && (v.cfg.skip === 'wahl' || i === (v.me + 1) % v.n));
      if (can.length > 1) {
        this.sheet(`<h3>Wer setzt aus?</h3><div class="z-mn">${can.map((i) => `<button type="button" class="z-spot" data-ui="skip" data-i="${i}">${headOnly(v.players[i].name, i)}<span><b>${esc(v.players[i].name)}</b> Stock ${v.players[i].floor}, ${cards(v.players[i].count)}${v.laid[i] ? ', hat ausgelegt' : ''}</span></button>`).join('')}</div>${CLOSE}`, 'play');
        return;
      }
      this.act({ t: 'drop', card: c, ...(can.length ? { to: can[0] } : {}) });
      return;
    }
    this.act({ t: 'drop', card: c });
  }
  act(a) {
    if (!this.partie || this.sent) return;
    this.sent = true;
    for (const c of a.cards || (a.card !== undefined ? [a.card] : [])) { const b = this.cardsEl.querySelector(`[data-c="${c}"]`); if (b) this.from.set(c, b.getBoundingClientRect()); }
    this.closeLay();
    this.renderActs();
    this.partie.act(a);
    this.later(3000, () => { if (this.sent && !this.partie.busy) { this.sent = false; this.renderActs(); } });
  }
  click(e) {
    const b = e.target.closest('[data-ui]');
    if (!b) { if (e.target === this.layEl) this.closeLay(); return; }
    const v = this.v;
    if (!v && !['menu', 'leave', 'lobby', 'close', 'sound'].includes(b.dataset.ui)) return;
    const i = Number(b.dataset.i);
    switch (b.dataset.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.sheet(rulesHTML(v.cfg) + CLOSE); break;
      case 'log': this.sheet(`<h3>Verlauf</h3><ol class="z-log">${this.log.slice().reverse().map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); this.menu(); break;
      case 'close': this.closeLay(); break;
      case 'lobby': this.closeLay(); this.ctx.toLobby(); break;
      case 'leave': this.closeLay(); this.ctx.leave(); break;
      case 'back': this.partie.back(); break;
      case 'proxy': this.closeLay(); this.partie.setProxy(i, b.dataset.v === '1'); break;
      case 'house': this.houseSheet(); break;
      case 'task': if (this.free && !this.mine && v.phase === 'play') this.taskSheet(); else this.houseSheet(); break;
      case 'aim': this.aim = i; this.closeLay(); this.render(); break;
      case 'sort': this.by = this.sorting() === 'num' ? 'color' : 'num'; this.render(); break;
      case 'peek': this.peek = !this.peek; this.endEl.hidden = this.peek; this.renderActs(); break;
      case 'next': this.act({ t: 'next' }); break;
      case 'deck': this.pile('deck'); break;
      case 'pile': this.pile('pile'); break;
      case 'tip': { const t = this.tip(); if (t) { this.sel = t.cards.slice(); sfx.magic(); this.render(); } break; }
      case 'lay': { const f = this.fits(); if (f) this.act({ t: 'lay', task: f.task, cards: this.sel.slice() }); else this.ctx.toast('Das passt noch nicht zur Aufgabe.'); break; }
      case 'hit': { const s = this.spots(this.sel[0]); if (s.length === 1) this.act(s[0].a); else if (s.length) this.where(s); break; }
      case 'spot': { const s = this.list && this.list[i]; if (s) this.act(s.a); break; }
      case 'skip': this.act({ t: 'drop', card: this.sel[0], to: i }); break;
      case 'drop': this.drop(this.sel[0]); break;
      default:
    }
  }

  // ---------- Zeichnen ----------
  // Freie Wahl: Jeder hat mehrere offene Aufgaben.
  get free() { const v = this.v; return v.me !== null && v.cfg.mode === 'stock' && v.cfg.order === 'frei'; }
  sorting() { return this.by || (this.v.goals.length && TASKS[this.aim][0].k === 'color' ? 'color' : 'num'); }
  render() {
    const v = this.v;
    if (!v) return;
    this.set('round', v.phase === 'end' ? `Runde ${v.round} ist vorbei` : `Runde ${v.round}${v.cfg.mode === 'punkte' ? ' von ' + v.cfg.length : ''}`);
    this.renderWarn();
    this.renderTable();
    this.renderStrip();
    this.renderActs();
    const by = this.sorting();
    this.cardsEl.hidden = v.me === null;
    this.hand.update({ cards: sortHand(v.hand, by).map(String), picked: this.sel.map(String), playable: null });
  }
  renderWarn() {
    const v = this.v;
    if (!v) return;
    let h = '';
    if (this.lost) h = 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.';
    else if (v.me !== null && this.m.away[v.me]) h = 'Ein Computer spielt gerade für dich. <button type="button" class="z-ln" data-ui="back">Selbst weiterspielen</button>';
    else if (v.me === null) h = 'Du schaust zu.';
    this.set('warn', h);
    this.warnEl.hidden = !h;
  }
  renderTable() {
    const v = this.v; const draw = this.can('draw') && !this.sent;
    const ok = new Set(this.can('play') && this.sel.length === 1 ? this.spots(this.sel[0]).map((s) => `${s.seat},${s.a.meld}`) : []);
    this.table.update({ v, under: this.stack.length > 1 ? this.stack[this.stack.length - 2] : null, away: this.m.away, deck: draw && v.deck > 0, pile: draw && v.top !== null && !isSkip(v.top), ok });
  }
  layout() {
    const v = this.v;
    if (!v || !this.tblEl.clientHeight) return;
    const tall = this.el.clientHeight; const wide = tall <= 520 && this.el.clientWidth >= 560;
    const cw = wide ? 58 : tall < 600 ? 56 : tall < 740 ? 68 : 78;
    if (this.hand.cw !== cw) { this.hand.cw = cw; this.hand.draw(); }
    const a = this.el.getBoundingClientRect(); const s = this.stripEl.getBoundingClientRect(); const t = this.tblEl.getBoundingClientRect();
    this.el.style.setProperty('--sockel', wide ? '0px' : Math.round(s.top - a.top - Math.min(72, t.height * 0.16)) + 'px');
    this.renderTable();
  }
  // Große Zeile: die Aufgabe. Kleine Zeile: was gerade zu tun ist.
  renderStrip() {
    const v = this.v;
    const seat = v.me === null ? v.turn : v.me; const p = v.players[seat];
    this.set('nr', plate(p.floor, 48));
    this.nrEl.setAttribute('aria-label', `Stock ${p.floor}. Haus ansehen`);
    let big; let small;
    const turn = v.phase === 'end' ? '' : v.turn === v.me ? '' : `${v.players[v.turn].name} ist dran.`;
    if (v.me === null) { big = turn || 'Die Runde ist vorbei.'; small = this.log.length ? this.log[this.log.length - 1] : ''; } else {
      big = taskName(this.mine ? this.mine.task : this.aim);
      const f = this.fits();
      if (v.phase === 'end') small = 'Die Runde ist vorbei.';
      else if (this.sent) small = 'Einen Moment …';
      else if (p.skip) small = `Du setzt einmal aus. ${turn}`;
      else if (turn) small = this.mine ? `Ausgelegt. ${turn}` : turn;
      else if (v.step === 'draw') small = 'Du bist dran, zieh eine Karte.';
      else if (this.mine) { const n = v.hand.filter((c) => this.spots(c).length).length; small = this.sel.length === 1 ? (this.spots(this.sel[0]).length ? 'Passt! Leg sie an oder ab.' : 'Passt nirgends, du kannst sie ablegen.') : v.cfg.hint && n ? `${n === 1 ? 'Eine Karte passt' : n + ' Karten passen'} noch irgendwo.` : 'Leg eine Karte ab.'; } else if (f && (v.cfg.hint || this.sel.length >= 6)) small = v.cfg.hint ? `${f.task === this.aim ? 'Passt' : taskName(f.task)}: ${layText(f.melds)}` : `${this.sel.length} Karten gewählt.`;
      else if (this.sel.length > 1) small = `${this.sel.length} Karten gewählt.`;
      else small = this.tip() ? 'Du hast alles, leg aus!' : 'Leg eine Karte ab.';
    }
    this.set('big', esc(big) + (this.free && !this.mine && v.phase === 'play' ? ' <svg viewBox="0 0 14 10" aria-label="ändern"><path d="M2 2l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''));
    this.set('small', esc(small));
    this.sortEl.hidden = v.me === null;
    this.set('sort', this.sorting() === 'num' ? 'Nach Farbe' : 'Nach Zahl');
    this.sortEl.setAttribute('aria-label', this.sorting() === 'num' ? 'Karten nach Farbe sortieren' : 'Karten nach Zahl sortieren');
    const run = this.endAt !== null && v.phase === 'play' && v.turn === v.me && v.cfg.timer > 0;
    const key = run ? `${v.round},${v.ev.length ? v.ev[v.ev.length - 1].i : 0}` : null;
    if (run && this.ckey !== key) {
      const left = Math.max(0, this.endAt - performance.now());
      this.clockEl.style.cssText = `--from:${Math.min(1, left / (v.cfg.timer * 1000)).toFixed(3)};--ms:${Math.round(left)}ms`;
      this.clockEl.classList.remove('run'); void this.clockEl.offsetWidth;
    }
    this.ckey = key;
    this.clockEl.classList.toggle('run', run);
  }
  renderActs() {
    const v = this.v; const b = [];
    const add = (ui, label, cls = '', dis = false) => b.push(`<button type="button" class="z-b ${cls}" data-ui="${ui}"${dis || this.sent ? ' disabled' : ''}>${esc(label)}</button>`);
    const n = this.sel.length;
    if (v.phase === 'end') { if (this.peek) add('peek', 'Zurück zum Haus'); } else if (this.can('draw')) {
      if (v.deck) add('deck', 'Vom Stapel');
      if (v.top !== null) add('pile', isSkip(v.top) ? 'Aussetzen bleibt liegen' : `${cardName(v.top)} nehmen`, 'soft', isSkip(v.top));
    } else if (this.can('play')) {
      if (!this.mine) {
        const t = this.tip(); const f = this.fits();
        const same = t && t.cards.length === n && t.cards.every((c) => this.sel.includes(c));
        if (v.cfg.hint ? f : n >= 6) add('lay', `${n} Karten auslegen`, v.cfg.hint ? 'glow' : '');
        else if (t && !same) add('tip', 'Auslegen', 'glow');
        else add('lay', 'Auslegen', '', true);
      } else {
        const s = n === 1 ? this.spots(this.sel[0]) : [];
        const hit = s.some((x) => x.a.t === 'hit');
        add('hit', s.length && !hit ? 'Joker holen' : 'Anlegen', s.length ? 'glow' : '', !s.length);
      }
      add('drop', 'Ablegen', 'soft', n !== 1);
    }
    this.set('acts', b.join(''));
  }

  // ---------- Das Haus ----------
  // before: Stockwerke vor dem Aufstieg, von dort laufen die Köpfe los.
  houseHTML() {
    const v = this.v; const L = v.cfg.length;
    const at = (i) => (v.final && (v.cfg.mode === 'punkte' ? v.winners.includes(i) : v.players[i].done.length >= L) ? L + 1 : v.players[i].floor);
    const free = v.cfg.mode === 'stock' && v.cfg.order === 'frei';
    const heads = (f) => v.players.map((p, i) => i).filter((i) => at(i) === f).map((i) => `<i data-h="${i}" class="${i === v.me ? 'me' : ''}" title="${esc(v.players[i].name)}">${headOnly(v.players[i].name, i)}</i>`).join('');
    const me = v.me === null ? 0 : v.players[v.me].floor;
    return `<div class="z-haus" style="--l:${L};--p:${v.n}" role="img" aria-label="${esc(v.players.map((p, i) => `${i === v.me ? 'Du' : p.name}: ${at(i) > L ? 'auf dem Dach' : 'Stock ' + p.floor}`).join(', '))}"><div class="z-dach">${roof()}<span class="z-fh">${heads(L + 1)}</span></div>${Array.from({ length: L }, (_, k) => L - k).map((f) => `<div class="z-floor${v.players.some((_, i) => at(i) === f) ? ' lit' : f < me ? ' past' : ''}" data-f="${f}"><span class="z-fn">${plate(f, 30)}</span><span class="z-ft">${free ? `${f}. Stock` : taskName(f - 1)}</span><span class="z-fh">${heads(f)}</span></div>`).join('')}</div>`;
  }
  taskSheet() {
    const done = this.v.players[this.v.me].done;
    this.sheet(`<h3>Welche Aufgabe hast du im Blick?</h3><p>Auslegen darfst du jede, die gerade passt.</p><div class="z-mn">${TASKS.map((_, t) => `<button type="button" data-ui="aim" data-i="${t}"${done.includes(t) ? ' disabled' : ''} class="${t === this.aim ? 'on' : ''}">${taskName(t)}${done.includes(t) ? ', geschafft' : ''}</button>`).join('')}</div>${CLOSE}`);
  }
  houseSheet() { this.sheet(`<h3>Wer steht wo?</h3>${this.houseHTML()}${this.v.history.length ? this.scoreHTML() : ''}${CLOSE}`); }
  scoreHTML() {
    const v = this.v; const h = v.history[v.history.length - 1]; const over = v.phase === 'end'; const stock = v.cfg.mode === 'stock';
    const rows = v.players.map((p, i) => ({ p, i })).sort((a, b) => (stock ? b.p.done.length - a.p.done.length : 0) || a.p.points - b.p.points);
    const what = (i) => { const me = i === v.me; if (!h.up[i]) return stock ? (me ? 'bleibst stehen' : 'bleibt stehen') : 'nicht ausgelegt'; return stock ? (me ? 'steigst auf' : 'steigt auf') : 'ausgelegt'; };
    return `<table class="z-sc"><thead><tr><th>Name</th>${over ? '<th></th>' : ''}<th>Strafpunkte</th></tr></thead><tbody>${rows.map(({ p, i }) => `<tr class="${v.final && v.winners.includes(i) ? 'w' : ''}"><td>${esc(i === v.me ? 'Du' : p.name)}</td>${over ? `<td class="z-up${h.up[i] ? ' y' : ''}">${what(i)}</td>` : ''}<td>${over && h.got[i] ? `<small>+${h.got[i]}</small> ` : ''}${p.points}</td></tr>`).join('')}</tbody></table>`;
  }
  renderEnd(move = false) {
    const v = this.v;
    if (v.phase !== 'end' || !v.history.length) return;
    const host = this.ctx.isHost;
    const out = `${v.out === v.me ? 'Du hast' : v.players[v.out].name + ' hat'} alle Karten weg.`;
    const btns = `<button type="button" class="z-b soft" data-ui="peek">Tisch ansehen</button>${host ? `<button type="button" class="z-b" data-ui="next">${v.final ? 'Neue Partie' : 'Nächste Runde'}</button>` : ''}`;
    const fresh = this.set('end', `<div class="z-ec"><h2>${esc(v.final ? winText(v) : out)}</h2><div class="z-cols">${this.houseHTML()}<div>${this.scoreHTML()}${host ? '' : `<p>${v.final ? 'Der Spielleiter entscheidet, wie es weitergeht.' : 'Gleich startet der Spielleiter die nächste Runde.'}</p>`}</div></div><div class="z-eb">${btns}${v.final ? `<button type="button" class="z-b soft" data-ui="${host ? 'lobby' : 'leave'}">${host ? 'Zum Warteraum' : 'Raum verlassen'}</button>` : ''}</div></div>`);
    if (this.peek) return;
    const was = this.endEl.hidden;
    this.endEl.hidden = false;
    if (!was || !fresh) return;
    this.closeLay();
    if (v.final ? v.winners.includes(v.me) || v.me === null : true) sfx.win(); else sfx.card();
    if (move && !calm()) this.climb();
  }
  // Wer aufsteigt, startet noch einmal ein Stockwerk tiefer und fährt hoch.
  climb() {
    const v = this.v; const h = v.history[v.history.length - 1]; const L = v.cfg.length;
    v.players.forEach((p, i) => {
      if (!h.up[i] && v.cfg.mode === 'stock') return;
      const el = this.endEl.querySelector(`[data-h="${i}"]`);
      const up = el && el.closest('.z-dach');
      if (!el || (!up && v.cfg.mode === 'punkte')) return;
      const from = this.endEl.querySelector(`[data-f="${up ? L : p.floor - 1}"]`);
      if (!from) return;
      const d = mid(from.getBoundingClientRect()).y - mid(el.getBoundingClientRect()).y;
      el.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 800, delay: 450 + i * 90, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'backwards' });
    });
  }

  // ---------- Blätter ----------
  // step 'play': Das Blatt gehört zum eigenen Zug und verschwindet, wenn man nicht mehr dran ist.
  sheet(html, step = null) {
    this.layFor = step;
    this.layEl.innerHTML = `<div class="z-sh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    const b = this.layEl.querySelector('.z-mn button:not(:disabled), .z-b');
    if (b) b.focus({ preventScroll: true });
  }
  closeLay() { this.layFor = null; this.layEl.hidden = true; this.layEl.innerHTML = ''; }
  menu() {
    const host = this.ctx.isHost;
    const m = (ui, label) => `<button type="button" data-ui="${ui}">${label}</button>`;
    this.sheet(`<h3>Menü</h3><div class="z-mn">${m('house', 'Wer steht wo?')}${m('rules', 'Regeln')}${m('log', 'Verlauf')}${m('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${host ? m('lobby', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}</div>${CLOSE}`);
  }
  seat(i) {
    const v = this.v; const p = v.players[i];
    if (!p || i === v.me) return;
    const away = this.m.away[i];
    const what = p.bot ? `Computer, ${LVL[p.lvl] || 'Mittel'}` : away === 'offline' ? 'Gerade nicht verbunden, ein Computer spielt so lange.' : away ? 'Ein Computer spielt für diesen Platz.' : 'Spielt selbst.';
    const btn = this.ctx.isHost && !p.bot ? (away === 'computer' ? `<button type="button" data-ui="proxy" data-i="${i}" data-v="0">Wieder selbst spielen lassen</button>` : `<button type="button" data-ui="proxy" data-i="${i}" data-v="1">Computer spielen lassen</button>`) : '';
    const task = v.cfg.mode === 'stock' && v.cfg.order === 'frei' ? (v.laid[i] ? `Hat ausgelegt: ${taskName(v.laid[i].task)}.` : 'Hat noch nicht ausgelegt.') : `Aufgabe: ${taskName(v.laid[i] ? v.laid[i].task : p.floor - 1)}${v.laid[i] ? ', ausgelegt' : ''}.`;
    this.sheet(`<h3>${esc(p.name)}</h3><p>${what}</p><p>Stock ${p.floor}. ${task}</p><p>${cards(p.count)} auf der Hand, ${p.points} Strafpunkte.${p.skip ? ' Setzt den nächsten Zug aus.' : ''}</p>${btn ? `<div class="z-mn">${btn}</div>` : ''}${CLOSE}`);
  }

  // ---------- Bewegung ----------
  at(i) {
    if (i === this.v.me) return mid(this.cardsEl.getBoundingClientRect());
    const r = this.tblEl.getBoundingClientRect(); const p = this.table.spot(i);
    return { x: r.left + p.x, y: r.top + p.y };
  }
  pileAt(x) { return mid(this.tblEl.querySelector(`[data-pile="${x}"]`).getBoundingClientRect()); }
  // Lässt ein Element, das schon an seinem Platz liegt, von woanders herfliegen.
  comeFrom(el, src, delay = 0) {
    if (!el || calm()) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const to = mid(r);
    el.animate([{ transform: `translate(${src.x - to.x}px,${src.y - to.y}px) scale(${src.k || 0.5})`, opacity: src.k ? 1 : 0.4 }, { transform: 'none', opacity: 1 }], { duration: 320, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' });
  }
  fly(html, a, b, delay = 0, k = 0.7) {
    if (calm()) return;
    const o = this.el.getBoundingClientRect();
    const el = document.createElement('i');
    el.innerHTML = html;
    this.fxEl.appendChild(el);
    const pos = (p, s) => `translate(${p.x - o.left - 22}px,${p.y - o.top - 31}px) scale(${s})`;
    const an = el.animate([{ transform: pos(a, 1), opacity: 1 }, { transform: pos(b, k), opacity: 0.5 }], { duration: 340, delay, easing: 'ease-in-out', fill: 'both' });
    an.onfinish = () => el.remove(); an.oncancel = an.onfinish;
  }
  effects(evs) {
    const v = this.v; let t = 0;
    const src = (c, i) => { const r = this.from.get(c); this.from.delete(c); return r ? { ...mid(r), k: 1.05 } : this.at(i); };
    const cardEl = (c) => { const b = this.cardsEl.querySelector(`[data-c="${c}"]`); return b && b.firstElementChild; };
    for (const e of evs) {
      const me = e.seat === v.me; const d = t;
      if (e.e === 'draw') {
        const pile = this.pileAt(e.from === 'pile' ? 'pile' : 'deck');
        if (me) this.comeFrom(cardEl(v.drawn), { ...pile, k: 0.75 }, d); else this.fly(e.from === 'pile' ? face(e.card) : backSVG(), pile, this.at(e.seat), d);
        this.later(d, () => sfx.deal(1)); t += 160;
      } else if (e.e === 'drop') {
        this.comeFrom(this.tblEl.querySelector('[data-pile="pile"] i:last-child'), src(e.card, e.seat), d);
        this.later(d, () => sfx.card()); t += 160;
        if (e.to !== undefined && e.to !== null) { if (e.to === v.me) { this.later(d, () => { sfx.bomb(); this.ctx.toast('Du musst einmal aussetzen.'); }); } else this.bubble(e.to, 'muss aussetzen'); }
      } else if (e.e === 'lay') {
        const l = v.laid[e.seat];
        if (l) l.melds.forEach((_, i) => { const m = this.table.meldEl(e.seat, i); this.comeFrom(m && m.firstElementChild, this.at(e.seat), d + i * 90); });
        for (const c of e.cards || []) this.from.delete(c);
        this.later(d, () => sfx.magic()); this.bubble(e.seat, 'legt aus!'); t += 260;
      } else if (e.e === 'hit' || e.e === 'swap') {
        const m = this.table.meldEl(e.at, e.meld);
        if (m) { this.fly(face(e.card), src(e.card, e.seat), mid(m.getBoundingClientRect()), d, 0.5); this.later(d + 300, () => { if (!calm()) m.animate([{ filter: 'brightness(1.35)' }, { filter: 'none' }], 420); }); }
        this.later(d + 260, () => sfx.card()); if (e.e === 'swap') this.bubble(e.seat, 'holt sich einen Joker'); t += 200;
      } else if (e.e === 'skipped') { if (!me) this.bubble(e.seat, 'setzt aus'); } else if (e.e === 'deal') {
        this.later(d, () => sfx.deal(8));
        const deck = this.pileAt('deck');
        [...this.cardsEl.children].forEach((b, i) => this.comeFrom(b.firstElementChild, { ...deck, k: 0.6 }, d + i * 35));
        t += 200;
      }
    }
    this.from.clear();
  }
  bubble(i, text) {
    if (i === this.v.me) return;
    const o = this.el.getBoundingClientRect(); const p = this.at(i);
    const el = document.createElement('b');
    el.textContent = text;
    this.fxEl.appendChild(el);
    const w = el.offsetWidth / 2 + 6;
    el.style.left = Math.max(w, Math.min(o.width - w, p.x - o.left)) + 'px';
    el.style.top = p.y - o.top + 26 + 'px';
    this.later(1500, () => el.remove());
  }
}
