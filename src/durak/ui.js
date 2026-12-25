// Durak: der Spieltisch. Zeichnet nur, was in der eigenen Sicht steht (view.js), und meldet Wünsche an die Spielleitung.
import { headSVG, seatBox } from '../ui/tisch.js';
import { TopTisch } from './platz.js';
import { Hand, cardSVG, PIPS } from '../ui/karten.js';
import { sortHand } from '../deck.js';
import { nameOf } from '../names.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { cardKey, cardId, cardName, rankOf, suitOf, SUIT_NAMES } from './cards.js';
import { handSize, FOOL } from './config.js';
import { esc, cards, eventText, endText, taskText, rulesHTML, theCard } from './text.js';
import { THEME, BACK, cap, capSVG, countBadge, vineSVG } from './art.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEY = { c: 'k', s: 'p', h: 'h', d: 'r' };
const PIP = Object.fromEntries(Object.entries(KEY).map(([s, k]) => [s, PIPS[k]]));
const back = `<svg class="kt" viewBox="-38 -54 76 108.5" aria-hidden="true">${BACK}</svg>`;
const ICON = {
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  rules: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="18.6" r="1.6" fill="currentColor"/></svg>',
};
const CLOSE = '<button type="button" class="ab" data-ui="close">Schließen</button>';
const CLEAR = { took: 1, beaten: 1 };

// Was auf dem Tisch lag, bevor ein Angriff endete: Der letzte Zug und das Abräumen kommen in derselben Sicht an.
export function replay(table, evs) {
  const t = table.map((p) => ({ ...p }));
  for (const e of evs) {
    if (e.e === 'lay' || e.e === 'shift') for (const id of e.cards) t.push({ a: id, by: e.seat, d: null });
    else if (e.e === 'beat') { const p = t.find((x) => x.a === e.on && x.d === null); if (p) p.d = e.card; }
  }
  return t;
}

// Größe und Raster der Kartenpaare in einem Feld w × h.
export function pairGrid(n, w, h, max = 74) {
  let best = null;
  for (let rows = 1; rows <= 3; rows++) {
    const cols = Math.ceil(n / rows);
    const size = (label) => Math.min(max, w / (cols * 1.36), (h / rows - label) / 1.92);
    const label = rows === 1 && n <= 3 && (n === 1 || size(20) > 56) ? 20 : 0; // Beschriftung nur, wenn sie nebeneinander passt
    const cw = size(label);
    if (!best || cw > best.cw + 1) best = { rows, cols, cw, label };
  }
  return { ...best, cw: Math.max(26, best.cw) };
}

export class Table {
  constructor(root, ctx) {
    this.root = root; this.ctx = ctx; this.partie = null;
    this.v = null; this.m = null; this.seen = 0; this.log = []; this.sel = []; this.on = null;
    this.html = {}; this.timers = new Set(); this.lost = false; this.over = false; this.hold = false; this.sent = false; this.from = new Map();
    root.innerHTML = `<div class="dk">
      <header class="dh"><button type="button" class="ib" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="dt"><b>${esc(nameOf('durak'))}</b><span class="trump"></span></div><button type="button" class="ib" data-ui="rules" aria-label="Regeln">${ICON.rules}</button></header>
      <p class="warn" role="status" hidden></p>
      <div class="tbl"></div>
      <div class="say" aria-live="polite"><p class="big"></p><p class="small"></p><i class="clock"></i></div>
      <div class="cards" role="group" aria-label="Deine Karten"></div>
      <div class="acts"></div>
      <div class="fx" aria-hidden="true"></div>
      <div class="end" hidden></div>
      <div class="lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of ['trump', 'warn', 'tbl', 'big', 'small', 'clock', 'cards', 'acts', 'fx', 'end', 'lay']) this[k + 'El'] = this.el.querySelector('.' + k);
    this.mid = document.createElement('div');
    this.mid.className = 'mid';
    this.mid.innerHTML = '<div class="vines"></div><div class="pile"></div><div class="pairs"></div>';
    [this.vinesEl, this.pileEl, this.pairsEl] = this.mid.children;
    this.tisch = new TopTisch(this.tblEl, { theme: THEME, back: BACK, onSeat: (i) => this.seat(i) });
    this.hand = new Hand(this.cardsEl, { onTap: (k) => this.tap(cardId(k)) });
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
    this.tisch.stop(); this.hand.stop();
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(name, html) { if (this.html[name] === html) return; this.html[name] = html; this[name + 'El'].innerHTML = html; }

  // ---------- Neue Sicht ----------
  status({ err, lost }) {
    if (err) { this.ctx.toast(err); this.sent = false; this.render(); }
    if (lost !== undefined) { this.lost = lost; this.renderWarn(); }
  }
  show(v, m) {
    this.next = [v, m];
    if (!this.hold) this.take();
  }
  take() {
    const [v, m] = this.next;
    const old = this.v;
    this.sent = false;
    const evs = v.ev.filter((e) => e.i > this.seen);
    const k = old ? evs.findIndex((e) => CLEAR[e.e]) : -1;
    // Den fertigen Angriff kurz liegen lassen, bevor abgeräumt wird. Wer lange weg war, sieht gleich den neuen Stand.
    if (k >= 0 && old.stage !== 'end' && evs.filter((e) => CLEAR[e.e]).length < 3) {
      const part = evs.slice(0, k);
      const table = replay(old.table, part);
      if (table.length) { this.ghost(old, m, table, part, evs[k]); return; }
    }
    this.note(evs, v);
    this.v = v; this.m = m;
    this.endAt = m.left === null ? null : performance.now() + m.left;
    const L = v.legal;
    const ok = this.playable();
    this.sel = this.sel.filter((id) => v.hand.includes(id) && (!ok || ok.includes(id)));
    if (!L || !L.act) { if (v.stage !== 'beat' && !(L && L.lay.length)) this.sel = []; }
    this.render();
    if (old) this.effects(evs);
    const mine = (x) => !!x && !!x.legal && x.legal.act && (x.stage !== 'more' || x.legal.lay.length > 0);
    if (mine(v) && !mine(old)) { sfx.turn(); if (old && navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } } }
    if (v.stage === 'end') {
      if (!this.over) { this.over = true; this.later(old ? 900 : 0, () => this.renderEnd()); } else this.renderEnd();
    } else { this.over = false; this.endEl.hidden = true; }
  }
  // Der letzte Stand eines Angriffs, noch mit allen Karten.
  ghost(old, m, table, part, end) {
    this.hold = true;
    this.note(part, old);
    const played = new Map();
    for (const e of part) { const ids = e.cards || (e.e === 'beat' ? [e.card] : []); for (const id of ids) played.set(id, e.seat); }
    const count = (i) => [...played.values()].filter((s) => s === i).length;
    this.v = { ...old, table, taking: end.e === 'took', legal: null, waiting: [], stage: 'more', done: false, hand: old.hand.filter((id) => !played.has(id)), players: old.players.map((p, i) => ({ ...p, count: Math.max(0, p.count - count(i)) })) };
    this.m = m; this.endAt = null; this.sel = [];
    this.render();
    this.effects(part);
    const busy = this.v.players.some((p, i) => !p.bot && !p.out && !m.away[i]);
    this.later(busy ? 1000 : 550, () => {
      this.sweep(end);
      this.later(calm() ? 0 : 340, () => { this.hold = false; this.v = { ...this.v, table: [] }; this.take(); });
    });
  }
  note(evs, v) {
    if (!evs.length) return;
    this.seen = evs[evs.length - 1].i;
    for (const e of evs) { const t = eventText(e, v); if (t) this.log.push(t); }
    if (this.log.length > 90) this.log.splice(0, this.log.length - 90);
  }

  // ---------- Was geht ----------
  open() { return this.v.table.filter((p) => p.d === null).map((p) => p.a); }
  // Karte, die gerade geschlagen werden soll.
  target() { const o = this.open(); return o.includes(this.on) ? this.on : o[0]; }
  playable() {
    const L = this.v.legal;
    if (!L) return null;
    if (this.v.stage === 'beat' && L.act) return [...new Set([...Object.values(L.beat).flat(), ...L.shift])];
    return L.lay.length ? L.lay : null;
  }
  tap(id) {
    const v = this.v; const L = v.legal;
    if (!L || this.sent || !v.hand.includes(id)) return;
    const ok = this.playable();
    if (!ok) return;
    if (this.sel.includes(id)) { this.sel = this.sel.filter((x) => x !== id); this.render(); return; }
    if (!ok.includes(id)) { this.ctx.toast(v.stage === 'beat' && L.act ? `${cardName(id)} schlägt ${theCard(this.target())} nicht.` : 'Nachlegen geht nur mit Werten, die schon auf dem Tisch liegen.'); return; }
    if (v.stage === 'beat' && L.act) {
      this.sel = [id];
      const t = this.target();
      if (!(L.beat[t] || []).includes(id)) { const o = this.open().find((a) => (L.beat[a] || []).includes(id)); if (o !== undefined) this.on = o; }
    } else if (v.stage === 'lead') this.sel = this.sel.length && rankOf(this.sel[0]) === rankOf(id) ? [...this.sel, id].slice(-L.room) : [id];
    else this.sel = [...this.sel, id].slice(-L.room);
    sfx.chip();
    this.render();
  }
  act(a) {
    if (!this.partie || this.sent || this.hold) return;
    this.sent = true;
    for (const id of a.cards || (a.card !== undefined ? [a.card] : [])) { const b = this.cardsEl.querySelector(`[data-c="${cardKey(id)}"]`); if (b) this.from.set(id, b.getBoundingClientRect()); }
    this.renderActs();
    this.partie.act(a);
    this.later(3000, () => { if (this.sent && !this.partie.busy) { this.sent = false; this.renderActs(); } });
  }
  click(e) {
    const p = e.target.closest('[data-on]');
    if (p && !p.disabled) { this.on = Number(p.dataset.on); const L = this.v.legal; this.sel = this.sel.filter((id) => L && (L.beat[this.on] || []).includes(id)); this.render(); return; }
    const b = e.target.closest('[data-ui]');
    if (!b) { if (e.target === this.layEl) this.closeLay(); return; }
    const v = this.v;
    switch (b.dataset.ui) {
      case 'menu': this.menu(); break;
      case 'rules': if (v) this.sheet(rulesHTML(v.cfg, handSize(v.cfg.deck, v.n)) + CLOSE); break;
      case 'log': this.sheet(`<h3>Verlauf</h3><ol class="log">${this.log.slice().reverse().map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); this.menu(); break;
      case 'close': this.closeLay(); break;
      case 'lobby': this.closeLay(); this.ctx.toLobby(); break;
      case 'leave': this.closeLay(); this.ctx.leave(); break;
      case 'back': this.partie.back(); break;
      case 'proxy': this.closeLay(); this.partie.setProxy(Number(b.dataset.i), b.dataset.v === '1'); break;
      case 'again': this.act({ t: 'next' }); break;
      case 'lay': this.act({ t: 'lay', cards: this.sel }); break;
      case 'beat': this.act({ t: 'beat', card: this.sel[0], on: this.target() }); break;
      case 'shift': this.act({ t: 'shift', cards: this.sel }); break;
      case 'take': this.act({ t: 'take' }); break;
      case 'done': this.act({ t: 'done', tab: v.tab }); break;
      case 'swap': this.act({ t: 'swap' }); break;
      default:
    }
  }

  // ---------- Zeichnen ----------
  render() {
    const v = this.v;
    if (!v) return;
    const s = SUIT_NAMES[v.trump];
    this.set('trump', `<svg viewBox="-11 -11 22 22" aria-hidden="true" class="${v.trump === 'h' || v.trump === 'd' ? 'red' : ''}">${PIP[v.trump]}</svg>${s} ist Trumpf`);
    this.renderWarn();
    this.renderTable();
    this.renderSay();
    this.renderActs();
    const keys = sortHand(v.hand.map(cardKey), { trump: KEY[v.trump] });
    const ok = this.playable();
    this.cardsEl.hidden = v.me === null;
    this.hand.update({ cards: keys, picked: this.sel.map(cardKey), playable: ok ? ok.map(cardKey) : null });
  }
  renderWarn() {
    const v = this.v;
    if (!v) return;
    let h = '';
    if (this.lost) h = 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.';
    else if (v.me !== null && this.m.away[v.me]) h = 'Ein Computer spielt gerade für dich. <button type="button" class="ln" data-ui="back">Selbst weiterspielen</button>';
    else if (v.me === null) h = 'Du schaust zu.';
    this.set('warn', h);
    this.warnEl.hidden = !h;
  }
  // tight: kurze Wörter für die kleinen Schilder auf niedrigen Handys
  role(i, tight = false) {
    const v = this.v; const p = v.players[i]; const away = this.m.away[i];
    if (v.stage === 'end') return v.result && v.result.durak === i ? `ist der ${FOOL}` : p.out ? 'fertig' : '';
    if (p.out) return 'fertig';
    if (i === v.def) return tight ? (v.taking ? 'Nimmt' : 'Abwehr') : v.taking ? 'nimmt auf' : 'verteidigt sich';
    if (i === v.att) return tight ? 'Angriff' : 'greift an';
    if (away) return away === 'offline' ? 'offline' : 'Computer spielt';
    return v.last === i && !tight ? `zuletzt ${FOOL}` : '';
  }
  renderTable() {
    const v = this.v;
    const H = this.tblEl.clientHeight;
    const others = v.n - (v.me === null ? 0 : 1);
    const { small } = seatBox(others, this.tblEl.clientWidth, H);
    const foe = v.waiting.some((i) => i !== v.me);
    const fool = v.stage === 'end' ? v.result && v.result.durak : v.last;
    const seats = v.players.map((p, i) => {
      const role = this.role(i, small);
      return {
        name: p.name, cards: small || H < 430 ? 0 : p.count, dim: !!p.out || this.m.away[i] === 'offline',
        lines: [role ? role + (small && !p.out ? `, ${p.count}` : '') : cards(p.count)],
        on: v.stage !== 'end' && (v.waiting.includes(i) || (i === v.att && !foe)), head: headSVG(p.name, i, { hat: (i === fool ? cap(0.82) : '') + (p.out ? '' : countBadge(p.count)) }),
      };
    });
    this.tisch.update({ seats, me: v.me, center: this.mid });
    this.renderPairs();
    this.renderPile();
    this.layout(true);
  }
  renderPile() {
    const v = this.v;
    const k = Math.min(3, v.pile - 1);
    const up = v.up === null ? '' : `<i class="up">${cardSVG(cardKey(v.up))}</i>`;
    this.set('pile', v.pile ? `${up}${Array.from({ length: Math.max(0, k) }, (_, i) => `<i class="bk" style="--k:${i}">${back}</i>`).join('')}<small>noch ${v.pile}</small>` : '<small class="none">Stapel leer</small>');
  }
  renderPairs() {
    const v = this.v;
    const mine = v.stage === 'beat' && v.def === v.me && v.legal && v.legal.act;
    const t = mine ? this.target() : null;
    const many = this.open().length > 1;
    this.set('pairs', v.table.map((p) => {
      const label = p.d === null ? (v.taking ? '' : 'offen') : suitOf(p.d) === v.trump && suitOf(p.a) !== v.trump ? 'mit Trumpf' : 'geschlagen';
      const open = p.d === null && !v.taking;
      const inner = `<i class="a">${cardSVG(cardKey(p.a))}</i>${p.d === null ? '' : `<i class="b">${cardSVG(cardKey(p.d))}</i>`}<small>${label}</small>`;
      const cls = `pair${open ? ' open' : ''}${p.a === t || (open && !mine) ? ' aim' : ''}${p.d === null ? '' : ' hit'}`;
      return mine && open && many ? `<button type="button" class="${cls}" data-on="${p.a}" data-p="${p.a}" aria-label="${esc(cardName(p.a))} schlagen" aria-pressed="${p.a === t}">${inner}</button>` : `<div class="${cls}" data-p="${p.a}">${inner}</div>`;
    }).join(''));
  }
  // Stapel unter die Mitspieler, Kartenpaare in den freien Platz darunter.
  layout(again = false) {
    const v = this.v; const W = this.tblEl.clientWidth; const H = this.tblEl.clientHeight;
    if (!v || !W || !H) return;
    // Auf niedrigen Handys sind die eigenen Karten kleiner, damit der Tisch Platz hat.
    const tall = this.el.clientHeight;
    const cw = tall < 620 ? (v.hand.length > 11 ? 46 : 58) : tall < 740 ? 70 : 82;
    if (this.hand.cw !== cw) { this.hand.cw = cw; this.hand.draw(); }
    if (!again) { this.renderTable(); return; }
    const others = v.n - (v.me === null ? 0 : 1);
    const key = `${others},${W},${H}`;
    if (this.vkey !== key) { this.vkey = key; this.vinesEl.innerHTML = H < 230 ? '' : vineSVG(others, W, H); }
    const { w, h } = seatBox(others, W, H);
    const pw = H > 430 ? 44 : H > 330 ? 38 : 30;
    let top = 0; let side = 0;
    for (let i = 0; i < v.n; i++) {
      if (i === v.me) continue;
      const p = this.tisch.spot(i);
      if (Math.abs(p.x - W / 2) < w / 2 + pw + 6) top = Math.max(top, p.y + h / 2); else side = Math.max(side, p.y + h / 2);
    }
    const fan = H >= 430 && top ? 46 : 6;
    const py = (top || Math.min(H * 0.17, 60)) + fan;
    const slim = H < 360; // Beschriftung neben statt unter dem Stapel
    const ph = v.pile ? pw * 1.44 + (slim ? 0 : 20) : 22;
    this.pileEl.className = 'pile' + (slim ? ' slim' : '');
    this.pileEl.style.cssText = `top:${py}px;--pw:${pw}px`;
    const n = v.table.length;
    if (!n) return;
    const bottom = H - (H < 300 ? 34 : 46);
    const inner = Math.min(W - 72, 760);
    const max = H > 560 && W > 600 ? 92 : W > 600 ? 74 : 66;
    // Unter allen Plätzen über die ganze Breite, oder zwischen den Plätzen. Es gewinnt, was größere Karten erlaubt.
    const a = { y: Math.max(py + ph + 6, side + 4), w: inner };
    const b = { y: py + ph + 6, w: Math.max(90, Math.min(inner, W - 2 * w - 20)) };
    const [ga, gb] = [a, b].map((x) => ({ ...x, h: bottom - x.y, ...pairGrid(n, x.w, bottom - x.y, max) }));
    const g = gb.cw > ga.cw + 2 ? gb : ga;
    const cellW = g.cw * 1.36; const cellH = g.cw * 1.92 + g.label;
    const y0 = g.y + Math.max(0, (g.h - cellH * g.rows) / 2);
    this.pairsEl.className = 'pairs' + (g.label ? '' : ' bare');
    this.pairsEl.style.setProperty('--pc', g.cw + 'px');
    [...this.pairsEl.children].forEach((el, i) => {
      const r = Math.floor(i / g.cols); const inRow = Math.min(g.cols, n - r * g.cols);
      el.style.left = W / 2 + (i % g.cols - (inRow - 1) / 2) * cellW - cellW / 2 + 'px';
      el.style.top = y0 + r * cellH + 'px';
      el.style.width = cellW + 'px'; el.style.height = cellH + 'px';
    });
  }
  renderSay() {
    const v = this.v;
    const t = taskText(v, this.on);
    const hat = v.stage !== 'end' && v.last === v.me && v.me !== null;
    this.set('big', (hat ? `<span class="hat" title="Zuletzt warst du der ${esc(FOOL)}">${capSVG()}</span>` : '') + esc(t.big));
    this.set('small', esc(t.small));
    const L = v.legal;
    const run = this.endAt !== null && L && L.act && (v.stage !== 'more' || L.lay.length);
    if (run) {
      const left = Math.max(0, this.endAt - performance.now());
      this.clockEl.style.cssText = `--from:${Math.min(1, left / (v.cfg.timer * 1000)).toFixed(3)};--ms:${Math.round(left)}ms`;
      if (this.ckey !== v.tab) { this.ckey = v.tab; this.clockEl.classList.remove('run'); void this.clockEl.offsetWidth; }
    } else this.ckey = null;
    this.clockEl.classList.toggle('run', !!run);
  }
  renderActs() {
    const v = this.v; const L = v.legal;
    const b = [];
    const off = this.sent;
    const add = (ui, label, cls = '', dis = false) => b.push(`<button type="button" class="ab ${cls}" data-ui="${ui}"${dis || off ? ' disabled' : ''}>${esc(label)}</button>`);
    const s = this.sel;
    const what = s.length === 1 ? cardName(s[0]) : `${s.length} Karten`;
    if (L && v.stage !== 'end') {
      if (L.swap) add('swap', 'Trumpf tauschen', 'soft');
      if (v.stage === 'lead' && L.act) add('lay', s.length ? `${what} legen` : 'Karte wählen', '', !s.length);
      else if (v.stage === 'beat' && L.act) {
        const hits = s.length === 1 && (L.beat[this.target()] || []).includes(s[0]);
        const shift = s.length > 0 && s.every((id) => L.shift.includes(id));
        if (hits || !shift) add('beat', hits ? `${what} legen` : 'Karte wählen', '', !hits);
        if (shift) add('shift', 'Weiter\u00adschieben', hits ? 'soft' : '');
        add('take', 'Aufnehmen', 'soft');
      } else if (L.lay.length) {
        add('lay', s.length ? `${what} nachlegen` : 'Karte wählen', '', !s.length);
        if (L.done) add('done', 'Fertig', 'soft');
      }
    }
    this.set('acts', b.join(''));
    this.actsEl.dataset.n = b.length;
  }

  // ---------- Blätter ----------
  sheet(html) {
    this.layEl.innerHTML = `<div class="sh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    const b = this.layEl.querySelector('button');
    if (b) b.focus({ preventScroll: true });
  }
  closeLay() { this.layEl.hidden = true; this.layEl.innerHTML = ''; }
  menu() {
    const host = this.ctx.isHost;
    const m = (ui, label) => `<button type="button" data-ui="${ui}">${label}</button>`;
    this.sheet(`<h3>Menü</h3><div class="mn">${m('rules', 'Regeln')}${m('log', 'Verlauf')}${m('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${host ? m('lobby', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}</div>${this.v ? this.scoreHTML() : ''}${CLOSE}`);
  }
  seat(i) {
    const v = this.v; const p = v.players[i];
    if (!p || i === v.me) return;
    const away = this.m.away[i];
    const what = p.bot ? `Computer, ${({ leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' })[p.lvl] || 'Mittel'}` : away === 'offline' ? 'Gerade nicht verbunden, ein Computer spielt so lange.' : away ? 'Ein Computer spielt für diesen Platz.' : 'Spielt selbst.';
    const btn = this.ctx.isHost && !p.bot ? (away === 'computer' ? `<button type="button" data-ui="proxy" data-i="${i}" data-v="0">Wieder selbst spielen lassen</button>` : `<button type="button" data-ui="proxy" data-i="${i}" data-v="1">Computer spielen lassen</button>`) : '';
    this.sheet(`<h3>${esc(p.name)}</h3><p>${what}</p><p>${p.out ? 'Ist alle Karten los.' : 'Hat ' + cards(p.count) + '.'} ${p.fools}-mal ${esc(FOOL)}.</p>${btn ? `<div class="mn">${btn}</div>` : ''}${CLOSE}`);
  }
  scoreHTML() {
    const v = this.v;
    const rows = v.players.map((p, i) => ({ p, i })).sort((a, b) => a.p.fools - b.p.fools);
    return `<table class="sc"><thead><tr><th>Name</th><th>${esc(FOOL)}</th></tr></thead><tbody>${rows.map(({ p, i }) => `<tr${v.result && v.result.durak === i ? ' class="w"' : ''}><td>${esc(p.name)}${i === v.me ? ' (du)' : ''}</td><td>${p.fools}-mal</td></tr>`).join('')}</tbody></table>`;
  }
  renderEnd() {
    const v = this.v;
    if (v.stage !== 'end') return;
    const d = v.result ? v.result.durak : null;
    this.closeLay();
    const face = d === null ? '' : headSVG(v.players[d].name, d, { hat: cap(0.95) });
    this.set('end', `<div class="ec"><div class="es">${face}</div><h2>${esc(endText(v, d))}</h2>${v.final ? `<p>Die Partie ist vorbei: ${v.cfg.until}-mal ${esc(FOOL)}.</p>` : ''}${this.scoreHTML()}${this.ctx.isHost
      ? `<button type="button" class="ab" data-ui="again">${v.final ? 'Neue Partie' : 'Nächste Runde'}</button><button type="button" class="ab soft" data-ui="lobby">Zum Warteraum</button>`
      : '<p>Der Spielleiter entscheidet, wie es weitergeht.</p><button type="button" class="ab soft" data-ui="leave">Raum verlassen</button>'}</div>`);
    if (this.endEl.hidden) { this.endEl.hidden = false; if (d === v.me) sfx.bomb(); else sfx.win(); }
  }

  // ---------- Bewegung ----------
  at(i) {
    if (i === this.v.me) { const r = this.cardsEl.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    const r = this.tblEl.getBoundingClientRect(); const p = this.tisch.spot(i);
    return { x: r.left + p.x, y: r.top + p.y };
  }
  // Lässt ein Element, das schon an seinem Platz liegt, von woanders herfliegen.
  comeFrom(el, src, delay) {
    if (!el || calm()) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const dx = src.x - r.left - r.width / 2; const dy = src.y - r.top - r.height / 2;
    el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${src.k || 0.45})`, opacity: src.k ? 1 : 0.4 }, { transform: 'none', opacity: 1 }], { duration: 300, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' });
  }
  effects(evs) {
    const v = this.v;
    let t = 0;
    const src = (id, i) => { const r = this.from.get(id); this.from.delete(id); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, k: 1.1 } : this.at(i); };
    const pair = (id) => this.pairsEl.querySelector(`[data-p="${id}"]`);
    for (const e of evs) {
      if (e.e === 'lay' || e.e === 'shift') { for (const id of e.cards) { const p = pair(id); if (p) this.comeFrom(p.querySelector('.a'), src(id, e.seat), t); this.later(t, () => sfx.card()); t += 90; } if (e.e === 'shift') this.bubble(e.seat, 'schiebt weiter'); }
      else if (e.e === 'beat') { const p = pair(e.on); if (p && p.querySelector('.b')) this.comeFrom(p.querySelector('.b'), src(e.card, e.seat), t); this.later(t, () => sfx.card()); t += 90; }
      else if (e.e === 'take') this.bubble(e.seat, 'nimmt auf');
      else if (e.e === 'out') this.bubble(e.seat, 'fertig!');
      else if (e.e === 'swap') { this.bubble(e.seat, 'tauscht Trumpf'); sfx.magic(); }
      else if (e.e === 'draw') { this.fly(e.seat, Math.min(e.n, 4), t); t += 130; }
      else if (e.e === 'deal') sfx.deal(8);
    }
  }
  // Verdeckte Karten vom Stapel zu einem Platz.
  fly(i, n, delay) {
    if (calm()) return;
    const o = this.el.getBoundingClientRect(); const r = this.pileEl.getBoundingClientRect(); const to = this.at(i);
    for (let k = 0; k < n; k++) {
      const el = document.createElement('i');
      el.innerHTML = back;
      this.fxEl.appendChild(el);
      const pos = (x, y, s) => `translate(${x - o.left - 18}px,${y - o.top - 26}px) scale(${s})`;
      const a = el.animate([{ transform: pos(r.left + r.width / 2, r.top + 26, 1), opacity: 1 }, { transform: pos(to.x, to.y, i === this.v.me ? 1.5 : 0.8), opacity: 0.3 }], { duration: 320, delay: delay + k * 60, easing: 'ease-in-out', fill: 'both' });
      a.onfinish = () => el.remove(); a.oncancel = a.onfinish;
    }
    this.later(delay, () => sfx.deal(n));
  }
  // Der Tisch wird abgeräumt: zu dem, der aufnimmt, oder zur Seite weg.
  sweep(end) {
    if (calm()) return;
    const o = this.tblEl.getBoundingClientRect();
    const to = end.e === 'took' ? this.at(end.seat) : { x: o.right + 60, y: o.top + o.height * 0.45 };
    sfx.deal(Math.min(6, this.pairsEl.children.length + 1));
    for (const el of this.pairsEl.children) {
      const r = el.getBoundingClientRect();
      el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${to.x - r.left - r.width / 2}px,${to.y - r.top - r.height / 2}px) scale(.45)`, opacity: end.e === 'took' ? 0.5 : 0 }], { duration: 340, easing: 'ease-in', fill: 'forwards' });
    }
  }
  bubble(i, text) {
    if (i === this.v.me) return;
    const o = this.el.getBoundingClientRect(); const p = this.at(i);
    const el = document.createElement('b');
    el.textContent = text;
    el.style.left = Math.max(64, Math.min(o.width - 64, p.x - o.left)) + 'px';
    el.style.top = p.y - o.top - 40 + 'px';
    this.fxEl.appendChild(el);
    this.later(1300, () => el.remove());
  }
}
