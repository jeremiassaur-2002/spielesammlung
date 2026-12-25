// Uno: der Spieltisch. Zeichnet nur, was in der eigenen Sicht steht (view.js), und meldet Wünsche an die Spielleitung.
import { CLAIMS, LIGHT, DARK, COLOR_NAMES, colorOf, symOf, isWild, isNum, faceName } from './cards.js';
import { VARIANT_INFO } from './config.js';
import { cardSVG, miniSVG, backSVG, flipBackSVG, shapeSVG, cardLabel, cardText, TONES } from './art.js';
import { esc, cards, colorName, eventText, winnerText, rulesHTML } from './text.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (x) => (Number.isFinite(x) ? Math.trunc(x) : 0);
const NEED_COLOR = (v, f) => isWild(f) && v.cfg.variant !== 'wild' && symOf(f) !== 'wroul';
const NEED_TARGET = (v, f) => { const y = symOf(f); return y === 'whit' || y === 'at2' || y === 'aswap' || (y === '7' && v.cfg.seven0 && v.hand.length > 1); };

// Reihenfolge zum Ansehen: nach Farbe, dann Zahlen, dann Zeichen, Joker am Schluss.
const rank = (f) => { const y = symOf(f); const c = colorOf(f); return (c ? [...LIGHT, ...DARK].indexOf(c) : 9) * 1000 + (isNum(f) ? Number(y) : 20 + y.charCodeAt(0) + y.length); };
const sorted = (faces) => faces.slice().sort((a, b) => rank(a) - rank(b));

const ICON = {
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  rules: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="18.6" r="1.6" fill="currentColor"/></svg>',
  dir: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 5.5l6.5 6.5L13 18.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export class Table {
  constructor(root, ctx) {
    this.root = root; this.ctx = ctx; this.session = null;
    this.v = null; this.seen = 0; this.stack = []; this.log = []; this.sel = new Set(); this.pick = null; this.peek = null;
    this.html = {}; this.timers = new Set(); this.fresh = new Set(); this.lost = false; this.over = false; this.held = null;
    root.innerHTML = `<div class="ut" data-tone="w">
      <header class="uh"><button type="button" class="ub" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="ui"></div><button type="button" class="ub" data-ui="rules" aria-label="Regeln">${ICON.rules}</button></header>
      <p class="warn" role="status" hidden></p>
      <div class="foes"></div>
      <div class="mid"><div class="big" aria-hidden="true"></div><div class="dirs" aria-hidden="true"></div><button type="button" class="pile" data-ui="pile"></button><button type="button" class="disc" data-ui="disc"></button><div class="now"></div></div>
      <div class="say" aria-live="polite"><p class="did"></p><p class="todo"></p></div>
      <div class="acts"></div>
      <div class="hand" role="group" aria-label="Deine Karten"></div>
      <div class="tip" hidden></div>
      <div class="fx" aria-hidden="true"></div>
      <div class="end" hidden></div>
      <div class="lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of ['big', 'ui', 'warn', 'foes', 'mid', 'dirs', 'pile', 'disc', 'now', 'did', 'todo', 'acts', 'hand', 'tip', 'fx', 'end', 'lay']) this[k + 'El'] = this.el.querySelector('.' + k);
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => { if (e.key === 'Escape' && !this.layEl.hidden && !this.locked) this.closeLay(); };
    document.addEventListener('keydown', this.onKey);
    this.gestures();
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this.handEl);
    this.ro.observe(this.el);
  }
  connect(session) { this.session = session; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    for (const t of this.timers) clearTimeout(t);
    this.ro.disconnect();
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(name, html) { if (this.html[name] !== html) { this.html[name] = html; this[name + 'El'].innerHTML = html; } }

  // ---------- Neue Sicht ----------
  status({ err, lost }) {
    if (err) { this.ctx.toast(err); this.unhide(); }
    if (lost !== undefined) { this.lost = lost; if (this.v) this.renderWarn(); }
  }
  show(v) {
    const first = !this.v;
    const old = this.v;
    this.v = v;
    const evs = Array.isArray(v.ev) ? v.ev.filter((e) => e.i > this.seen) : [];
    if (evs.length) this.seen = evs[evs.length - 1].i;
    for (const e of evs) { const t = eventText(e, v); if (t) this.log.push(t); }
    if (this.log.length > 80) this.log.splice(0, this.log.length - 80);
    this.end = v.left === null || v.left === undefined ? null : performance.now() + v.left;
    if (old) { const had = new Set(old.hand.map((c) => c.id)); this.fresh = new Set(v.hand.filter((c) => !had.has(c.id)).map((c) => c.id)); }
    this.pile3(evs, first);
    if (!v.legal || !v.legal.give) this.sel.clear();
    else for (const id of [...this.sel]) if (!v.hand.some((c) => c.id === id)) this.sel.delete(id);
    if (this.pick && !this.usable(this.pick.card)) this.closeLay();
    const p0 = this.peek; // offenes Blatt eines Mitspielers mitziehen, wenn sich dort etwas geändert hat
    if (p0 !== null && old && JSON.stringify(old.players[p0]) !== JSON.stringify(v.players[p0])) { if (v.phase === 'end') this.closeLay(); else this.seat(p0, true); }
    this.away = null;
    this.render();
    if (!first) this.effects(evs, old);
    const mine = (x) => x && x.waiting.includes(x.me);
    if (mine(v) && !mine(old)) { sfx.turn(); if (!first && navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } } }
    if (v.phase === 'end') { if (!this.over) { this.over = true; this.later(first ? 0 : 1100, () => this.renderEnd()); } else this.renderEnd(); } else { this.over = false; this.endEl.hidden = true; }
  }
  // Die obersten Karten der Ablage, leicht verdreht.
  pile3(evs, first) {
    const v = this.v;
    for (const e of evs) {
      if (e.e === 'deal' || e.e === 'flip') this.stack = [];
      else if (e.e === 'play' || e.e === 'claim' || e.e === 'start') this.stack.push({ r: ((e.i * 37) % 19) - 9 });
      else if (e.e === 'reveal' && !e.truth && !e.place) this.stack.pop();
    }
    if (first || !this.stack.length) this.stack = [{ r: -3 }];
    const top = this.stack[this.stack.length - 1];
    top.f = v.top; top.color = v.claim ? v.claim.color : v.color; top.lie = v.hidden || !!v.claim; top.claim = !!v.claim;
    if (!top.claim) delete top.claim;
    this.stack = this.stack.filter((x) => x.f).slice(-4);
  }

  // ---------- Zeichnen ----------
  render() {
    const v = this.v;
    const tone = v.claim ? v.claim.color || v.color : v.color;
    const t = Object.hasOwn(TONES, tone || '') ? tone : 'w';
    this.el.dataset.tone = t;
    this.el.classList.toggle('dark', !!v.side);
    this.set('big', t === 'w' ? '' : shapeSVG(t));
    this.set('ui', `<b>${esc(VARIANT_INFO[v.cfg.variant].name)}</b><span>${v.cfg.length === 'punkte' ? `Runde ${num(v.round)}, bis ${num(v.cfg.target)}` : `Runde ${num(v.round)}`}</span>`);
    this.renderWarn();
    this.renderFoes();
    this.renderMid();
    this.renderSay();
    this.renderActs();
    if (!this.held) this.renderHand();
  }
  renderWarn() {
    const v = this.v;
    const mine = v.me !== null && v.players[v.me] ? v.players[v.me].away : null;
    let h = '';
    if (this.lost) h = 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.';
    else if (mine) h = 'Ein Computer spielt gerade für dich. <button type="button" class="ln" data-ui="back">Selbst weiterspielen</button>';
    else if (v.me === null) h = 'Du schaust zu.';
    this.set('warn', h);
    this.warnEl.hidden = !h;
  }
  nextSeat() {
    const v = this.v;
    if (v.turn === null || v.phase === 'end') return null;
    for (let k = 1, i = v.turn; k < v.n; k++) { i = (i + v.dir + v.n) % v.n; const p = v.players[i]; if (!p.out && !(v.cfg.variant === 'teams' && !p.count)) return i; }
    return null;
  }
  renderFoes() {
    const v = this.v;
    const base = v.me === null ? -1 : v.me;
    const list = [];
    for (let k = 1; k <= v.n; k++) { const i = (base + k + v.n) % v.n; if (i !== v.me) list.push(i); }
    const nx = this.nextSeat();
    const teams = v.cfg.variant === 'teams';
    const L = v.legal || {};
    const back = v.cfg.variant === 'flip' ? flipBackSVG(v.side) : backSVG();
    const h = list.map((i) => {
      const p = v.players[i];
      const wait = v.waiting.includes(i);
      const tag = p.out ? 'ausgeschieden' : p.away === 'offline' ? 'offline' : p.away === 'computer' ? 'Computer spielt' : v.partner === i ? 'dein Partner' : teams && v.n > 4 ? 'Team ' + ((i % (v.n / 2)) + 1) : teams && !p.count ? 'fertig' : v.cfg.length === 'punkte' ? num(p.score) + ' Punkte' : '';
      const placed = v.lc && v.lc.placed.includes(i);
      const judge = L.judge && L.judge.includes(i);
      const k = Math.min(num(p.count), 5);
      // Verdeckte Karte vor dem Spieler: in der unteren Zeile, damit der Name lesbar bleibt
      const row = placed ? `<span class="tg put"><i>${back}</i>${judge ? (list.length > 6 ? 'Lüge?' : 'Aufdecken') : 'verdeckt'}</span>` : tag ? `<span class="tg">${esc(tag)}</span>` : '';
      // Flip: die andere Seite der Karten, wie man sie am Tisch von gegenüber sieht
      const seen = p.backs && !p.out ? sorted(p.backs) : null;
      const fan = seen ? `<span class="strip">${seen.map((f) => `<i>${miniSVG(f, v.side ? 0 : 1)}</i>`).join('')}</span>` : `<span class="fan k${k}">${`<i>${back}</i>`.repeat(k)}</span>`;
      return `<button type="button" class="foe${seen ? ' see' : ''}${wait ? ' turn' : ''}${p.out ? ' out' : ''}${i === nx && !wait ? ' nx' : ''}${v.partner === i ? ' mate' : ''}${judge ? ' judge' : ''}" data-seat="${i}" aria-label="${esc(p.name)}, ${cards(num(p.count))}${wait ? ', ist dran' : ''}${tag ? ', ' + esc(tag) : ''}${seen ? ', andere Seite: ' + esc(seen.map(faceName).join(', ')) : ''}">
        ${fan}<b class="cnt${p.count === 1 ? ' one' : ''}">${p.out ? '×' : num(p.count)}</b><span class="nm">${esc(p.name)}</span>${row}${wait ? this.clock() : ''}</button>`;
    }).join('');
    this.foesEl.className = 'foes ' + (list.length <= 3 ? 'big3' : list.length <= 6 ? 'few' : list.length <= 8 ? 'some' : 'many');
    this.set('foes', h);
  }
  clock() {
    if (this.end === null || !this.v.cfg.timer) return '';
    const left = Math.max(0, this.end - performance.now());
    return `<span class="clock" style="--from:${Math.min(1, left / (this.v.cfg.timer * 1000)).toFixed(3)};--ms:${Math.round(left)}ms"></span>`;
  }
  renderMid() {
    const v = this.v;
    const L = v.legal || {};
    const back = v.cfg.variant === 'flip' ? flipBackSVG(v.side) : backSVG();
    this.set('dirs', `<span class="${v.dir > 0 ? 'cw' : 'ccw'}">${ICON.dir}${ICON.dir}${ICON.dir}</span>`);
    const can = L.act && (L.draw || L.take || L.press);
    const ext = v.cfg.variant === 'extreme';
    this.pileEl.className = 'pile' + (can ? ' can' : '') + (ext ? ' machine' : '');
    this.pileEl.disabled = !can;
    this.pileEl.setAttribute('aria-label', ext ? 'Kartenwerfer' : `Stapel mit ${num(v.pile)} Karten`);
    this.set('pile', ext ? `<span class="mc"><i></i><i></i><u></u></span>` : `<i>${back}</i><i>${back}</i><i>${back}</i><small>${num(v.pile)}</small>`);
    this.set('disc', this.stack.map((x, k) => `<i style="--r:${x.r}deg" class="${k === this.stack.length - 1 ? 'top' : ''}">${x.claim ? back : cardSVG(x.f, { side: v.side, color: isWild(x.f) ? x.color : '', mark: x.lie ? 'lie' : '' })}</i>`).join(''));
    this.discEl.setAttribute('aria-label', 'Ablage: ' + (v.claim ? 'verdeckte Karte, angesagt als ' : '') + cardLabel(v.top, isWild(v.top) ? v.color : ''));
    let now = '';
    if (v.claim) now = `<span class="bub"><span class="mini">${cardSVG(v.claim.f, { side: v.side, color: v.claim.color || '' })}</span>${v.claim.seat === v.me ? 'Du sagst' : esc(v.players[v.claim.seat].name) + ' sagt'}: ${esc(faceName(v.claim.f))}</span>`;
    else if (v.pending) now = `<span class="pen">${v.pending.kind === 'n' ? '+' + num(v.pending.n) : v.pending.kind === 'press' ? num(v.pending.n) + '× drücken' : 'bis ' + colorName(v.pending.color)}</span>`;
    else if (v.press) now = `<span class="pen">noch ${num(v.press.left)}×</span>`;
    else if (v.color) now = `<span class="col">${shapeSVG(v.color)}${colorName(v.color)}</span>`;
    this.set('now', now);
  }

  // ---------- Was gerade zu tun ist ----------
  todo() {
    const v = this.v;
    const L = v.legal || {};
    const nm = (i) => (i === null || !v.players[i] ? '' : v.players[i].name);
    const w = v.waiting;
    if (v.phase === 'end') return winnerText(v) + '.';
    if (L.act) {
      if (L.give) return L.give.n === 1 ? `Such eine Karte für ${nm(L.give.to)} aus.` : `Such ${cards(L.give.n)} für ${nm(L.give.to)} aus (${this.sel.size} gewählt).`;
      if (L.press) return v.press.to === v.me ? `Drück auf den Werfer, noch ${num(L.press)} Mal.` : `Drück für ${nm(v.press.to)}, noch ${num(L.press)} Mal.`;
      if (L.color) return 'Farbroulette: Nenn eine Farbe. Du deckst auf, bis sie kommt.';
      if (L.believe) return `Glaubst du ${nm(v.claim.seat)}?`;
      if (L.place) return `Leg verdeckt eine Karte ab. Du behauptest, sie ist ${colorName(L.place)}.`;
      if (L.judge) return L.judge.length ? 'Wem glaubst du nicht? Tipp auf seine Karte.' : 'Niemand mehr aufzudecken.';
      const p = v.pending;
      if (p) {
        const more = L.plays.length ? ' oder leg eine Ziehkarte drauf' : '';
        if (p.kind === 'color') return `Zieh, bis ${colorName(p.color)} kommt${L.doubt ? ', oder zweifel den Joker an' : ''}.`;
        if (p.kind === 'press') return `Drück ${num(p.n)} Mal${more}.`;
        return `Zieh ${cards(num(p.n))}${more}${L.doubt ? ', oder zweifel den Joker an' : ''}.`;
      }
      if (v.phase === 'drawn') return L.pass ? 'Deine gezogene Karte passt. Legen oder behalten?' : 'Leg die gezogene Karte.';
      if (v.team) return 'Team-Joker: Leg für deinen Partner eine Karte.';
      if (L.plays.length || (L.bluff && L.bluff.length)) return 'Du bist dran.';
      return v.cfg.variant === 'extreme' ? 'Nichts passt. Drück auf den Kartenwerfer.' : v.cfg.until ? 'Nichts passt. Zieh, bis etwas passt.' : 'Nichts passt. Zieh eine Karte.';
    }
    if (v.phase === 'claim') return `${nm(w[0])} entscheidet, ob ${v.claim.seat === v.me ? 'du' : nm(v.claim.seat)} lügt.`;
    if (v.phase === 'judge') return `${nm(w[0])} deckt auf, wem nicht zu glauben ist.`;
    if (v.phase === 'press') return `${nm(v.press.by)} drückt auf den Werfer.`;
    if (v.phase === 'give' || v.phase === 'place') return w.length > 2 ? `Noch ${w.length} suchen eine Karte aus.` : w.map(nm).join(' und ') + (w.length > 1 ? ' suchen' : ' sucht') + ' eine Karte aus.';
    return nm(v.turn) + ' ist dran.';
  }
  renderSay() {
    const L = this.v.legal || {};
    this.didEl.textContent = this.log.slice(-2).join(' ');
    this.todoEl.textContent = this.todo();
    this.todoEl.classList.toggle('mine', !!L.act);
  }
  renderActs() {
    const v = this.v;
    const L = v.legal || {};
    const b = (act, label, cls = '') => `<button type="button" class="ab ${cls}" data-act='${act}'>${label}</button>`;
    const out = [];
    if (L.catch !== null && L.catch !== undefined) out.push(b('{"t":"catch"}', `${esc(v.players[L.catch].name)} erwischen`, 'hot'));
    if (L.uno) out.push(b('{"t":"uno"}', 'UNO!', 'uno'));
    if (L.believe) out.push(b('{"t":"believe"}', 'Glauben'));
    if (L.doubt && v.phase === 'claim') out.push(b('{"t":"doubt"}', 'Gelogen!', 'hot'));
    if (L.act) {
      if (L.color) for (const c of v.side ? DARK : LIGHT) out.push(b(`{"t":"color","color":"${c}"}`, shapeSVG(c) + COLOR_NAMES[c], 'c c-' + c));
      if (L.press) out.push(b('{"t":"press"}', 'Drücken', 'hot'));
      if (L.doubt && v.phase === 'turn') out.push(b('{"t":"doubt"}', 'Anzweifeln', 'hot'));
      if (L.take) out.push(b('{"t":"take"}', v.pending.kind === 'n' ? cards(num(v.pending.n)) + ' ziehen' : v.pending.kind === 'press' ? num(v.pending.n) + '× drücken' : 'Bis ' + colorName(v.pending.color) + ' ziehen'));
      if (L.draw) out.push(b('{"t":"draw"}', v.cfg.variant === 'extreme' ? 'Drücken' : 'Ziehen', L.plays.length || (L.bluff && L.bluff.length) ? 'soft' : ''));
      if (L.pass) out.push(b('{"t":"pass"}', 'Behalten'));
      if (L.judge) out.push(b('{"t":"done"}', L.judge.length ? 'Alles glauben' : 'Weiter'));
      if (L.give) out.push(`<button type="button" class="ab" data-ui="give" ${this.sel.size === L.give.n ? '' : 'disabled'}>Weitergeben</button>`);
    }
    if (L.act) out.push(this.clock());
    this.set('acts', out.join(''));
  }

  // ---------- Hand ----------
  usable(id) {
    const L = this.v.legal;
    if (!L) return false;
    return L.plays.includes(id) || L.jump.includes(id) || !!(L.bluff && L.bluff.includes(id));
  }
  renderHand() {
    const v = this.v;
    const L = v.legal || {};
    const free = !!(L.give || L.place);
    const list = v.hand.slice().sort((a, b) => rank(a.f) - rank(b.f) || a.id - b.id);
    const lie = v.cfg.variant === 'liar'; const swap = v.cfg.variant === 'teams';
    this.set('hand', list.map((c) => {
      const ok = free || this.usable(c.id);
      const cls = 'hc' + (ok ? ' ok' : L.act ? ' no' : '') + (this.sel.has(c.id) ? ' sel' : '') + (this.fresh.has(c.id) ? ' new' : '') + (v.drawn === c.id ? ' dr' : '') + (L.jump && L.jump.includes(c.id) ? ' jump' : '');
      return `<button type="button" class="${cls}" data-id="${num(c.id)}" aria-label="${esc(faceName(c.f))}${c.m && lie ? ', Lügenkarte' : ''}${ok ? '' : ', passt gerade nicht'}">${cardSVG(c.f, { side: v.side, o: c.o || '', mark: c.m ? (lie ? 'lie' : swap ? 'swap' : '') : '' })}</button>`;
    }).join(''));
    this.layout();
  }
  layout() {
    if (!this.v || this.dead) return;
    const els = [...this.handEl.children];
    const n = els.length;
    const W = this.handEl.clientWidth - 12;
    const tall = this.el.clientHeight;
    const room = tall * (tall < 620 ? 0.3 : n > 24 ? 0.4 : 0.33);
    if (W <= 0) return;
    let cw = Math.min(98, W * 0.235);
    let rows; let rs;
    for (; ; cw -= 3) {
      const min = cw * 0.4;
      const per = Math.max(1, Math.floor((W - cw) / min) + 1);
      rows = Math.max(1, Math.ceil(n / per));
      rs = cw * 1.52 * 0.4;
      if (cw * 1.52 + (rows - 1) * rs <= room || cw < 42) break;
    }
    const per = Math.ceil(n / rows);
    els.forEach((el, k) => {
      const row = Math.floor(k / per);
      const inRow = Math.min(per, n - row * per);
      const step = inRow > 1 ? Math.min(cw * 1.05, (W - cw) / (inRow - 1)) : 0;
      const x = (W - (cw + step * (inRow - 1))) / 2 + 6 + step * (k % per);
      el.style.cssText = `width:${cw.toFixed(1)}px;left:${x.toFixed(1)}px;top:${(16 + row * rs).toFixed(1)}px;z-index:${k + 1}`;
    });
    this.handEl.style.height = (n ? 16 + cw * 1.52 + (rows - 1) * rs + 6 : 40).toFixed(0) + 'px';
  }

  // Finger auf die Hand: Karte hebt sich, seitlich wischen wechselt, Loslassen legt. Länger halten erklärt.
  gestures() {
    const at = (x, y) => { const e = document.elementFromPoint(x, y); const c = e && e.closest && e.closest('.hc'); return c && this.handEl.contains(c) ? c : null; };
    const lift = (c) => {
      if (this.held === c) return;
      if (this.held && this.held.classList) this.held.classList.remove('up');
      this.hideTip();
      clearTimeout(this.holdT);
      this.held = c || true;
      if (!c) return;
      c.classList.add('up');
      this.holdT = setTimeout(() => this.showTip(c), 480);
    };
    const H = this.handEl;
    H.addEventListener('pointerdown', (e) => { if (e.button) return; const c = at(e.clientX, e.clientY); if (!c) return; try { H.setPointerCapture(e.pointerId); } catch { /* egal */ } lift(c); });
    H.addEventListener('pointermove', (e) => { if (this.held) lift(at(e.clientX, e.clientY)); });
    const done = (use) => (e) => {
      if (!this.held) return;
      const c = this.held === true ? null : this.held;
      const told = !this.tipEl.hidden;
      clearTimeout(this.holdT);
      this.hideTip();
      this.held = null;
      if (c) c.classList.remove('up');
      if (use && c && !told && at(e.clientX, e.clientY) === c) this.card(Number(c.dataset.id), c);
      else this.renderHand();
    };
    H.addEventListener('pointerup', done(true));
    H.addEventListener('pointercancel', done(false));
    H.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  showTip(c) {
    const x = this.v.hand.find((h) => h.id === Number(c.dataset.id));
    if (!x) return;
    this.tip(`<b>${esc(faceName(x.f))}</b> ${esc(cardText(x.f))}${x.o ? ` Andere Seite: ${esc(faceName(x.o))}.` : ''}${x.m && this.v.cfg.variant === 'liar' ? ' Lügenkarte: wird verdeckt gelegt.' : ''}${x.m && this.v.cfg.variant === 'teams' ? ' Danach tauscht ihr je eine Karte.' : ''}`);
  }
  tip(html) { this.tipEl.innerHTML = html; this.tipEl.hidden = false; }
  hideTip() { this.tipEl.hidden = true; }

  // ---------- Eingaben ----------
  click(e) {
    const t = e.target.closest('button');
    if (!t || !this.v) return;
    const d = t.dataset;
    if (d.act) { this.act(JSON.parse(d.act)); return; }
    if (d.id !== undefined && t.classList.contains('hc')) { if (e.detail === 0) this.card(Number(d.id), t); return; }
    if (d.seat !== undefined) { this.seat(Number(d.seat)); return; }
    switch (d.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'log': this.open(`<h3>Verlauf</h3><ol class="log">${this.log.slice(-40).reverse().map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${CLOSE}`); break;
      case 'score': this.open(`<h3>Punkte</h3>${this.scoreHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.closeLay(); break;
      case 'back': if (this.session.back) this.session.back(); break;
      case 'pile': { const L = this.v.legal || {}; this.act({ t: L.press ? 'press' : L.take ? 'take' : 'draw' }); break; }
      case 'disc': { const f = this.v.top; const box = this.tipEl.hidden; if (box) { this.tip(`<b>${esc(faceName(f))}</b> ${esc(cardText(f))}`); this.later(3500, () => this.hideTip()); } else this.hideTip(); break; }
      case 'give': this.act({ t: 'give', cards: [...this.sel] }); break;
      case 'step': this.step(d); break;
      case 'again': this.session.next(); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die laufende Partie ist dann weg, der Raum und sein Code bleiben.</p><button type="button" class="ab" data-ui="lobby">Beenden</button><button type="button" class="ab soft" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.closeLay(); this.ctx.toLobby(); break;
      case 'leave': this.closeLay(); this.ctx.leave(); break;
      case 'proxy': this.session.setProxy(Number(d.who), d.on === '1'); this.closeLay(); break;
      default: break;
    }
  }
  act(a) { this.hideTip(); if (this.session) this.session.act({ ...a, q: this.v.seq, ...(a.t === 'catch' ? { who: this.v.open } : {}) }); }
  seat(i, again = false) {
    const v = this.v;
    if (!again && v.legal && v.legal.judge && v.legal.judge.includes(i)) { this.act({ t: 'accuse', target: i }); return; }
    const p = v.players[i];
    const host = this.session && this.session.isHost && !p.bot;
    const seen = p.backs && !p.out && p.backs.length ? `<p>Die andere Seite dieser Karten:</p><div class="bk">${sorted(p.backs).map((f) => `<span role="img" aria-label="${esc(faceName(f))}">${cardSVG(f, { side: v.side ? 0 : 1 })}</span>`).join('')}</div>` : '';
    this.open(`<h3>${esc(p.name)}</h3><p>${p.out ? 'Ausgeschieden.' : cards(num(p.count)) + ' auf der Hand.'} ${num(p.wins)} ${p.wins === 1 ? 'Runde' : 'Runden'} gewonnen${v.cfg.length === 'punkte' ? `, ${num(p.score)} Punkte` : ''}.</p>` + seen
      + (host ? `<button type="button" class="ab" data-ui="proxy" data-who="${i}" data-on="${p.away === 'computer' ? 0 : 1}">${p.away === 'computer' ? esc(p.name) + ' wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : '') + CLOSE);
    this.peek = i;
  }
  card(id, el) {
    const v = this.v;
    const L = v.legal || {};
    const c = v.hand.find((x) => x.id === id);
    if (!c) { this.renderHand(); return; }
    if (L.give) {
      if (this.sel.has(id)) this.sel.delete(id); else { if (this.sel.size >= L.give.n) this.sel.delete([...this.sel][0]); this.sel.add(id); }
      this.renderHand(); this.renderActs(); this.renderSay();
      return;
    }
    if (L.place) { this.leave(el); this.act({ t: 'place', card: id }); return; }
    if (!this.usable(id)) {
      this.renderHand();
      const again = this.handEl.querySelector(`[data-id="${id}"]`);
      if (again && !calm()) again.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 220 });
      this.tip(esc(this.why(c)));
      this.later(1900, () => this.hideTip());
      return;
    }
    const bluff = !!(L.bluff && L.bluff.includes(id));
    this.pick = { card: id, el, a: { t: 'play', card: id }, f: c.f, bluff };
    this.nextStep();
  }
  why(c) {
    const v = this.v;
    const L = v.legal || {};
    if (!L.act) return v.cfg.jump ? 'Du bist nicht dran. Dazwischenwerfen geht nur mit genau der gleichen Karte.' : 'Du bist noch nicht dran.';
    if (v.phase === 'drawn') return 'Nur die gezogene Karte darf jetzt gelegt werden.';
    if (v.pending) return v.cfg.stack ? 'Drauflegen geht nur mit einer Ziehkarte, die mindestens so stark ist.' : 'Jetzt musst du erst ziehen.';
    return `${faceName(c.f)} passt nicht auf ${faceName(v.top)}${isWild(v.top) && v.color ? ' in ' + colorName(v.color) : ''}.`;
  }

  // Fehlende Angaben nacheinander abfragen: Ansage, Farbe, Ziel.
  nextStep() {
    const { a, bluff } = this.pick;
    const v = this.v;
    const f = a.claim || this.pick.f;
    if (bluff && !a.claim) { this.askClaim(); return; }
    if (NEED_COLOR(v, f) && !a.color) {
      const count = (c) => v.hand.filter((x) => x.id !== a.card && colorOf(x.f) === c).length;
      this.open(`<h3>Welche Farbe?</h3><div class="cols">${(v.side ? DARK : LIGHT).map((c) => `<button type="button" class="cb c-${c}" data-ui="step" data-color="${c}">${shapeSVG(c)}<b>${COLOR_NAMES[c]}</b><small>${count(c) ? 'du hast ' + count(c) : 'du hast keine'}</small></button>`).join('')}</div>${CANCEL}`, true);
      return;
    }
    if (NEED_TARGET(v, f) && a.target === undefined) {
      const y = symOf(f);
      const title = y === '7' || y === 'aswap' ? 'Mit wem tauschst du die Hand?' : y === 'whit' ? 'Für wen drückst du?' : 'Wer zieht 2 Karten?';
      const list = v.players.map((p, i) => ({ p, i })).filter(({ p, i }) => i !== v.me && !p.out && p.count);
      this.open(`<h3>${title}</h3><div class="who">${list.map(({ p, i }) => `<button type="button" data-ui="step" data-target="${i}"><b>${num(p.count)}</b>${esc(p.name)}</button>`).join('')}</div>${CANCEL}`, true);
      return;
    }
    const el = this.pick.el;
    this.closeLay();
    this.leave(el);
    this.act(a);
  }
  step(d) {
    if (!this.pick) return;
    if (d.color) this.pick.a.color = d.color;
    if (d.target !== undefined) this.pick.a.target = Number(d.target);
    if (d.claim) this.pick.a.claim = d.claim;
    this.nextStep();
  }
  askClaim() {
    const v = this.v;
    const top = v.top;
    const ok = CLAIMS.filter((f) => isWild(f) || v.color === null || colorOf(f) === v.color || symOf(f) === symOf(top));
    this.open(`<h3>Was behauptest du?</h3><p>Deine Karte (${esc(faceName(this.pick.f))}) passt nicht. Sag etwas an, das passt.</p><div class="claims">${ok.map((f) => `<button type="button" data-ui="step" data-claim="${f}" aria-label="${esc(faceName(f))}">${cardSVG(f)}</button>`).join('')}</div>${CANCEL}`, true);
  }
  // Die eigene Karte ist unterwegs: gleich ausblenden, bis die Spielleitung antwortet.
  leave(el) {
    if (!el) return;
    const id = el.dataset.id;
    const now = this.handEl.querySelector(`[data-id="${id}"]`) || el;
    this.from = now.getBoundingClientRect();
    now.classList.add('gone');
    sfx.card();
    this.later(2600, () => this.unhide());
  }
  unhide() { for (const x of this.handEl.querySelectorAll('.gone')) x.classList.remove('gone'); }

  // ---------- Blätter ----------
  open(html, step = false) {
    if (!step) this.pick = null;
    this.peek = null;
    this.layEl.innerHTML = `<div class="sh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    const b = this.layEl.querySelector('button');
    if (b) b.focus({ preventScroll: true });
    this.layEl.onclick = (e) => { if (e.target === this.layEl) this.closeLay(); };
  }
  closeLay() { this.pick = null; this.peek = null; this.layEl.hidden = true; this.layEl.innerHTML = ''; }
  menu() {
    const host = this.session && this.session.isHost;
    const m = (ui, label) => `<button type="button" data-ui="${ui}">${label}</button>`;
    this.open(`<h3>Menü</h3><div class="mn">${m('rules', 'Regeln')}${m('log', 'Verlauf')}${m('score', 'Punkte')}${m('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${host ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}</div>${CLOSE}`);
  }
  scoreHTML() {
    const v = this.v;
    const pts = v.cfg.length === 'punkte';
    const last = v.history[v.history.length - 1];
    const rows = v.players.map((p, i) => ({ p, i })).sort((a, b) => (pts ? b.p.score - a.p.score : b.p.wins - a.p.wins) || a.p.count - b.p.count);
    return `<table class="sc"><thead><tr><th>Name</th><th>Karten</th><th>Siege</th>${pts ? '<th>Punkte</th>' : ''}</tr></thead><tbody>${rows.map(({ p, i }) => `<tr class="${v.winners && v.winners.includes(i) ? 'w' : ''}"><td>${esc(p.name)}${i === v.me ? ' (du)' : ''}</td><td>${p.out ? 'raus' : num(p.count)}</td><td>${num(p.wins)}</td>${pts ? `<td>${num(p.score)}</td>` : ''}</tr>`).join('')}</tbody></table>${pts && last && v.phase === 'end' ? `<p>${esc(last.winners.map((i) => v.players[i].name).join(' und '))} bekommt ${num(last.gain)} Punkte für die Restkarten der anderen.</p>` : ''}`;
  }
  renderEnd() {
    const v = this.v;
    if (v.phase !== 'end') return;
    const pts = v.cfg.length === 'punkte';
    const host = this.session && this.session.isHost;
    const won = v.winners.includes(v.me);
    const title = pts && v.final ? winnerText(v) + ' die Partie' : winnerText(v);
    const c = v.color || 'g';
    this.closeLay();
    this.set('end', `<div class="ec ${won ? 'won' : ''}"><div class="es" aria-hidden="true">${(v.side ? DARK : LIGHT).map((x) => `<span class="c-${x}">${shapeSVG(x)}</span>`).join('')}</div><h2>${esc(title)}</h2>${this.scoreHTML()}${host
      ? `<button type="button" class="ab" data-ui="again">${pts ? (v.final ? 'Neue Partie' : 'Nächste Runde') : 'Noch eine Runde'}</button><button type="button" class="ab soft" data-ui="lobby">Zum Warteraum</button>`
      : '<p>Der Spielleiter entscheidet, wie es weitergeht.</p><button type="button" class="ab soft" data-ui="leave">Raum verlassen</button>'}</div>`);
    this.endEl.dataset.tone = c;
    if (this.endEl.hidden) { this.endEl.hidden = false; if (won) sfx.win(); }
  }

  // ---------- Bewegung ----------
  rect(i) {
    if (i === this.v.me) { const r = this.handEl.getBoundingClientRect(); return { left: r.left + r.width / 2 - 25, top: r.top + 20, width: 50, height: 76 }; }
    const e = this.foesEl.querySelector(`[data-seat="${i}"]`);
    return e ? e.getBoundingClientRect() : null;
  }
  fly(html, from, to, { delay = 0, ms = 330, w = 0, done = null } = {}) {
    if (!from || !to || calm()) { if (done) done(); return; }
    const o = this.el.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'flyer';
    el.innerHTML = html;
    const tw = w || Math.min(to.width, 74);
    el.style.width = tw + 'px';
    this.fxEl.appendChild(el);
    const pos = (r, k) => `translate(${r.left - o.left + r.width / 2 - tw / 2}px,${r.top - o.top + r.height / 2 - tw * 0.76}px) scale(${k})`;
    const a = el.animate([{ transform: pos(from, Math.max(0.35, Math.min(1.1, from.width / tw))), opacity: 1 }, { transform: pos(to, Math.max(0.35, Math.min(1.1, to.width / tw))), opacity: 1 }], { duration: ms, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
    const fin = () => { el.remove(); if (done) done(); };
    a.onfinish = fin; a.oncancel = fin;
  }
  bubble(i, text, cls = '', delay = 0) {
    this.later(delay, () => {
      const r = this.rect(i);
      if (!r) return;
      const o = this.el.getBoundingClientRect();
      const el = document.createElement('div');
      el.className = 'pop ' + cls;
      el.textContent = text;
      el.style.left = Math.max(44, Math.min(o.width - 44, r.left - o.left + r.width / 2)) + 'px';
      el.style.top = Math.max(26, r.top - o.top + (i === this.v.me ? -6 : r.height * 0.55)) + 'px';
      this.fxEl.appendChild(el);
      this.later(cls === 'uno' ? 1500 : 1150, () => el.remove());
    });
  }
  effects(evs) {
    if (!evs.length) return;
    const v = this.v;
    const back = v.cfg.variant === 'flip' ? flipBackSVG(v.side) : backSVG();
    const disc = this.discEl.getBoundingClientRect();
    const pile = this.pileEl.getBoundingClientRect();
    let t = 0;
    let quietDraws = 0;
    for (const e of evs) {
      switch (e.e) {
        case 'play': case 'claim': {
          const top = this.discEl.querySelector('.top');
          const last = !evs.some((x) => x.i > e.i && (x.e === 'play' || x.e === 'claim'));
          if (top && last && !calm()) top.classList.add('wait');
          const src = e.seat === v.me && this.from ? this.from : this.rect(e.seat);
          if (e.seat === v.me) this.from = null; else this.later(t, () => sfx.card());
          this.fly(e.e === 'claim' ? back : cardSVG(e.f, { side: isWild(e.f) ? v.side : Number(DARK.includes(colorOf(e.f))), color: e.color || '' }), src, disc, { delay: t, done: () => { if (last) for (const x of this.discEl.querySelectorAll('.wait')) x.classList.remove('wait'); } });
          t += 220;
          break;
        }
        case 'draw': {
          if (!e.n) break;
          const k = Math.min(e.n, 5);
          if (++quietDraws < 5) for (let j = 0; j < k; j++) this.fly(back, pile, this.rect(e.seat), { delay: t + j * 70, w: 44 });
          this.later(t, () => sfx.deal(Math.min(e.n, 6)));
          this.bubble(e.seat, '+' + e.n, e.n > 3 ? 'bad' : '', t + 160);
          t += 160;
          break;
        }
        case 'press': this.kick(t); if (!e.n) this.bubble(e.to, 'nichts', '', t + 200); t += 260; break;
        case 'skip': this.bubble(e.seat, 'setzt aus', '', t + 120); break;
        case 'rev': this.later(t, () => { if (!calm()) this.dirsEl.animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }); }); break;
        case 'all': this.bubble(e.seat, 'legt ' + e.n + ' mit ab', '', t); break;
        case 'uno': this.bubble(e.seat, 'UNO!', 'uno', t + 200); this.later(t + 200, () => sfx.chip()); break;
        case 'caught': this.bubble(e.seat, 'erwischt!', 'bad', t); t += 300; break;
        case 'out': this.bubble(e.seat, 'raus!', 'bad', t + 300); this.later(t + 300, () => sfx.bomb()); break;
        case 'swap': this.fly(back, this.rect(e.seat), this.rect(e.to), { delay: t, ms: 480, w: 48 }); this.fly(back, this.rect(e.to), this.rect(e.seat), { delay: t, ms: 480, w: 48 }); t += 300; break;
        case 'rotate': for (let i = 0; i < v.n; i++) if (!v.players[i].out) this.fly(back, this.rect(i), this.rect((i + e.dir + v.n) % v.n), { delay: t, ms: 520, w: 40 }); t += 300; break;
        case 'give': this.fly(back, this.rect(e.seat), this.rect(e.to), { delay: t, ms: 420, w: 44 }); break;
        case 'place': this.bubble(e.seat, 'liegt', '', t); break;
        case 'reveal': this.fly(cardSVG(e.f), e.place ? this.rect(e.seat) : disc, disc, { delay: t, ms: 900 }); this.bubble(e.seat, e.truth ? 'wahr' : 'gelogen!', e.truth ? 'good' : 'bad', t + 100); t += 500; break;
        case 'doubt': this.bubble(e.seat, e.truth ? 'war erlaubt' : 'geblufft!', e.truth ? 'good' : 'bad', t); t += 300; break;
        case 'flip': this.later(t, () => { sfx.magic(); if (!calm()) this.midEl.animate([{ transform: 'perspective(700px) rotateY(180deg)' }, { transform: 'perspective(700px) rotateY(0)' }], { duration: 620, easing: 'cubic-bezier(.3,.8,.3,1)' }); }); t += 200; break;
        case 'deal': this.later(t, () => sfx.deal(7)); break;
        default: break;
      }
    }
  }
  kick(t) { this.later(t, () => { sfx.chip(); if (!calm()) this.pileEl.animate([{ transform: 'none' }, { transform: 'translateY(4px) rotate(-2deg)' }, { transform: 'translateY(-3px) rotate(2deg)' }, { transform: 'none' }], { duration: 260 }); }); }
}

const CLOSE = '<button type="button" class="ab" data-ui="close">Schließen</button>';
const CANCEL = '<button type="button" class="ab soft" data-ui="close">Doch nicht</button>';
