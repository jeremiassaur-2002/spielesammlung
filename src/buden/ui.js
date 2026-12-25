// Budenbesitzer: der Tisch. Zeichnet nur, was in der eigenen Sicht steht (view.js), und meldet Wünsche an die Spielleitung.
import { FIELDS, GROUPS, SIZE, ZELT, SET, HALTS, FARE, LOHN, members, tariff, chainCost, half, redeemCost } from './plan.js';
import { rent, stallsOf, countOf, alive, hasSet, evening, worth, stallWorth, liquid, buildBlock, buildCost, pawnBlock, tradable, offerBlock, ranking, MAX_OFFERS, MAX_COUNTER, RAISE } from './engine.js';
import { normalize } from './config.js';
import * as art from './art.js';
import { esc, taler, nameAt, lister, quoted, shortName, groupName, fieldText, CARD_TEXT, LEVELS, effectText, bundle, completes, eventText, todoText, rulesHTML } from './text.js';
import { nameOf } from '../names.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { askRoll, throwDice, dieSVG } from '../ui/dice.js';

const { ICON } = art;
const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const drawDie = (n) => dieSVG(n, { ink: art.INK });
const CLOSE = '<button type="button" class="pb soft" data-ui="close">Schließen</button>';
const STEP = 130; // ms je Feld
const btn = (ui, text, cls = '', off = false) => `<button type="button" class="pb ${cls}" data-ui="${ui}"${off ? ' disabled' : ''}>${text}</button>`;
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

export class Table {
  constructor(root, ctx) {
    Object.assign(this, { root, ctx, p: null, v: null, m: null, seen: 0, log: [], queue: [], running: false, html: {}, cells: [], timers: new Set(), lost: false, trade: null, sheet: null, ask: null, over: false, spots: [], turns: 0, moving: '', bid: null, flashNo: 0 });
    root.innerHTML = `<div class="bt"><div class="bin">
      <header class="btop"><button type="button" class="bsq" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="btt"><h1></h1><p></p></div><button type="button" class="bsq" data-ui="rules" aria-label="Regeln">${ICON.rules}</button></header>
      <p class="bwarn" role="status" hidden></p>
      <div class="bwho"></div>
      <div class="bbrd">${art.boardSVG()}<div class="bmid"><div class="beff"></div><div class="bhat"></div><div class="bdice"></div><div class="bflash" aria-live="polite"></div></div></div>
      <div class="blow"><div class="bbody"><div class="bsay" aria-live="polite"></div><div class="broll" hidden></div><div class="bacts"></div><ol class="bnews" aria-hidden="true"></ol></div><div class="bdock" hidden></div></div>
      <div class="bfx" aria-hidden="true"></div>
    </div><div class="bend" hidden></div><div class="blay" hidden></div></div>`;
    this.el = root.firstElementChild;
    for (const k of ['bin', 'bwarn', 'bwho', 'bbrd', 'bmid', 'beff', 'bhat', 'bdice', 'bflash', 'bsay', 'broll', 'bacts', 'bnews', 'bdock', 'bfx', 'bend', 'blay']) this[k] = this.el.querySelector('.' + k);
    this.wheel = this.bbrd.querySelector('.wheel');
    this.bls = this.bbrd.querySelector('.bls');
    const fields = this.bbrd.querySelector('.fields');
    fields.innerHTML = FIELDS.map((x, f) => `<g class="bcell" data-f="${f}" role="button" tabindex="0"></g>`).join('');
    this.fieldEls = [...fields.children];
    this.el.querySelector('h1').textContent = nameOf('buden');
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.addEventListener('input', (e) => this.input(e));
    this.onKey = (e) => {
      if (e.key === 'Escape' && !this.blay.hidden && !(this.sheet && this.sheet.locked)) this.close();
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.bcell')) { e.preventDefault(); this.fieldSheet(Number(e.target.closest('.bcell').dataset.f)); }
    };
    document.addEventListener('keydown', this.onKey);
    this.clock = setInterval(() => this.tick(), 500);
  }
  connect(p) { this.p = p; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    if (this.ask) this.ask.stop();
    clearInterval(this.clock);
    for (const t of this.timers) clearTimeout(t);
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); return t; }
  wait(ms) { return new Promise((ok) => { this.later(ms, ok); }); }
  set(k, html) { if (this.html[k] === html) return false; this.html[k] = html; this[k].innerHTML = html; return true; }
  act(a) { if (this.p) this.p.act(a); if (this.v) this.render(); }

  // ---------- Neue Sicht ----------
  status({ err, lost }) {
    if (err) { this.ctx.toast(err); if (this.ask) { this.ask.stop(); this.ask = null; } }
    if (lost !== undefined) this.lost = lost;
    if (this.v) this.render();
  }
  // Sichten kommen in eine Reihe, damit man Würfel, Weg und Geld nacheinander sieht. Hängt der Tisch nach, geht es ohne Bewegung weiter.
  show(v, m) {
    this.queue.push({ v, m, at: performance.now() });
    if (!this.running) this.pump();
  }
  async pump() {
    this.running = true;
    try {
      while (this.queue.length && !this.dead) {
        const x = this.queue.shift();
        const quick = !this.v || this.queue.length > 2 || document.hidden; const still = calm();
        const evs = x.v.ev.filter((e) => e.i > this.seen);
        if (!quick && !still) {
          for (const e of evs) {
            if (e.e === 'roll') await this.showRoll(e.seat, e.dice);
            else if (e.e === 'pony') await this.showRoll(e.seat, [e.d]);
            else if (e.e === 'move') await this.walk(e, evs.some((o) => o.e === 'ride') ? 0.55 : 1);
            else if (e.e === 'jump') await this.leap(e);
            if (this.dead) return;
          }
        }
        this.commit(x, evs, quick || still);
        if (!quick && evs.length) { this.effects(evs); await this.wait(120); }
      }
    } finally { this.running = false; }
  }
  commit({ v, m, at }, evs, quick) {
    const old = this.v;
    v.cfg = normalize(v.cfg);
    this.v = v; this.m = m; this.moving = '';
    this.end = m.left === null || m.left === undefined ? null : at + m.left;
    this.close_ = v.left === null ? null : at + v.left;
    if (evs.length) this.seen = evs[evs.length - 1].i;
    if (old && v.ev.length && v.ev[v.ev.length - 1].i < this.seen) this.seen = v.ev[v.ev.length - 1].i;
    for (const e of evs) { if (e.e === 'start') { this.log = []; this.spots = []; } const t = eventText(e, v); if (t) this.log.push([e.seat === undefined ? -1 : e.seat, t]); }
    if (this.log.length > 120) this.log.splice(0, this.log.length - 120);
    if (!v.dice) { if (v.phase !== 'roll' || !evs.some((e) => e.e === 'again')) this.putDice(null); } else if (this.dice !== v.dice.join() && !evs.some((e) => e.e === 'pony')) this.putDice(v.dice);
    if (!v.auction || (this.bid && this.bid.f !== v.auction.f)) this.bid = null;
    if (this.sheet && this.sheet.live && this.sheet.live() === false) this.close();
    this.render();
    this.place(quick || !old);
    if (old) this.deltas(old);
    const mine = (x) => x && x.me !== null && x.phase !== 'over' && (x.offer ? x.offer.to === x.me : x.phase === 'auction' ? (x.auction.open ? x.auction.turn === x.me : !x.auction.done[x.me] && !x.out[x.me]) : x.turn === x.me);
    if (old && mine(v) && !mine(old)) { sfx.turn(); if (navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } } }
    if (v.phase === 'over') { if (!this.over) { this.over = true; this.close(); this.later(old ? 1700 : 0, () => { if (this.v.phase === 'over') this.renderEnd(); }); } else if (!this.bend.hidden) this.renderEnd(); } else { this.over = false; this.bend.hidden = true; }
  }

  // ---------- Bewegung ----------
  putDice(d) { this.dice = d ? d.join() : null; this.bdice.innerHTML = d ? `<div class="dice">${d.map((n) => `<span class="die-box">${drawDie(n)}</span>`).join('')}</div>` : ''; }
  async showRoll(seat, dice) {
    this.moving = seat === this.v.me ? 'Du würfelst …' : `${nameAt(this.v, seat)} würfelt …`; this.renderLow();
    this.dice = dice.join();
    this.bflash.innerHTML = ''; this.flashNo++;
    this.bdice.innerHTML = '<div></div>';
    this.turns++;
    this.wheel.style.transform = `rotate(${this.turns * 45}deg)`;
    for (const g of this.wheel.querySelectorAll('.gond')) g.style.transform = `rotate(${this.turns * -45}deg)`;
    sfx.deal(4);
    await throwDice(this.bdice.firstElementChild, dice, { ms: 700, draw: drawDie });
    await this.wait(120);
  }
  balloon(i) { return this.bls.querySelector(`[data-p="${i}"]`); }
  async walk({ seat, from, to, dir }, speed = 1) {
    const g = this.balloon(seat); const old = this.spots[seat];
    if (!g || !old) return;
    const path = []; for (let f = from; f !== to;) { f = (f + dir + SIZE) % SIZE; const { x, y } = art.cellAt(f); path.push({ x, y: y - 7, s: 1.08 }); }
    this.bls.appendChild(g);
    const ms = Math.max(1, path.length) * STEP * speed;
    g.animate([old, ...path].map((p) => ({ transform: art.spot(p) })), { duration: ms, easing: 'linear' });
    this.spots[seat] = path[path.length - 1] || old;
    g.style.transform = art.spot(this.spots[seat]);
    await this.wait(ms + 60);
  }
  async leap({ seat, to }) {
    const g = this.balloon(seat); const old = this.spots[seat];
    if (!g || !old) return;
    const { x, y } = art.cellAt(to); const end = { x, y: y - 7, s: 1.08 };
    this.bls.appendChild(g);
    g.animate([old, { x: (old.x + end.x) / 2, y: Math.min(old.y, end.y, 150) - 50, s: 1.7 }, end].map((p) => ({ transform: art.spot(p) })), { duration: 900, easing: 'ease-in-out' });
    this.spots[seat] = end; g.style.transform = art.spot(end);
    await this.wait(940);
  }
  // Alle Ballons dorthin, wo sie laut Sicht stehen
  place(quick) {
    const { v } = this;
    art.balloonSpots(v.pos, v.out).forEach((p, i) => {
      const g = this.balloon(i); if (!g) return;
      g.style.display = p ? '' : 'none';
      if (!p) { this.spots[i] = null; return; }
      const old = this.spots[i]; const t = art.spot(p);
      if (old && !quick && art.spot(old) !== t) g.animate([{ transform: art.spot(old) }, { transform: t }], { duration: 220, easing: 'ease-out' });
      this.spots[i] = p; g.style.transform = t;
    });
  }
  // Was sich am Geld geändert hat, steigt kurz über dem Namen auf.
  deltas(old) {
    if (calm() || old.n !== this.v.n) return;
    this.v.cash.forEach((n, i) => {
      const d = n - old.cash[i]; const a = this.bwho.querySelector(`[data-seat="${i}"]`);
      if (!d || !a) return;
      const r = a.getBoundingClientRect(); const o = this.bfx.getBoundingClientRect(); const s = document.createElement('b');
      s.className = d > 0 ? 'bup' : 'bdown'; s.textContent = d > 0 ? `+${d}` : `−${-d}`;
      s.style.left = `${r.left - o.left + r.width / 2}px`; s.style.top = `${r.bottom - o.top}px`;
      this.bfx.appendChild(s); this.later(1700, () => s.remove());
    });
  }
  mid(el) { const r = el.getBoundingClientRect(); const o = this.bfx.getBoundingClientRect(); return [r.left - o.left + r.width / 2, r.top - o.top + r.height / 2]; }
  coins(from, to, n) {
    if (!from || !to || calm()) return;
    const [ax, ay] = this.mid(from); const [bx, by] = this.mid(to);
    for (let k = 0; k < clamp(Math.round(n / 60), 1, 6); k++) {
      const s = document.createElement('span'); s.innerHTML = art.COIN; this.bfx.appendChild(s);
      s.style.transform = `translate(${bx}px,${by}px)`; s.style.opacity = '0';
      s.animate([{ transform: `translate(${ax}px,${ay}px) scale(.6)`, opacity: 1 }, { transform: `translate(${(ax + bx) / 2 + (k % 3 - 1) * 26}px,${Math.min(ay, by) - 24 + k * 6}px) scale(1.15)`, opacity: 1, offset: 0.5 }, { transform: `translate(${bx}px,${by}px) scale(.7)`, opacity: 1 }], { duration: 560, delay: k * 70, easing: 'ease-in-out' });
      this.later(700 + k * 70, () => s.remove());
    }
  }
  effects(evs) {
    const { v } = this;
    const seat = (i) => this.bwho.querySelector(`[data-seat="${i}"]`);
    const pop = (f) => { const g = this.fieldEls[f]; if (g && !calm()) g.animate([{ transform: 'none' }, { transform: 'scale(1.35)', offset: 0.5 }, { transform: 'none' }], { duration: 480, easing: 'ease-out' }); };
    for (const e of evs) {
      if (e.e === 'pay' && e.to >= 0) { this.coins(seat(e.seat), seat(e.to), e.n); if (e.seat === v.me || e.to === v.me) sfx.chip(); }
      if (e.e === 'get' && e.why !== 'alle' && e.why !== 'orchester') { this.coins(e.why === 'hut' ? this.bhat : e.why === 'kasse' ? this.fieldEls[0] : this.bmid, seat(e.seat), e.n); if (e.seat === v.me) sfx.chip(); }
      if (['buy', 'build', 'redeem'].includes(e.e) || (e.e === 'sold' && e.seat >= 0)) { pop(e.f); sfx.card(); }
      if (e.e === 'card') sfx.magic();
      if (e.e === 'broke') sfx.bomb();
      if (e.e === 'win') sfx.win();
      const f = this.flashText(e); if (f) this.flash(f[0], f[1]);
    }
  }
  flash(html, ms = 2400) {
    const id = ++this.flashNo;
    this.bflash.innerHTML = `<div class="bcard">${html}</div>`;
    this.later(ms, () => { if (this.flashNo === id) this.bflash.innerHTML = ''; });
  }
  // Was so wichtig ist, dass es kurz groß in der Mitte steht
  flashText(e) {
    const { v } = this;
    if (e.e === 'sold') {
      const bids = e.bids.map((n, i) => [n, i]).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0] || (b[1] === e.seat) - (a[1] === e.seat));
      return [`<b>${esc(e.seat < 0 ? 'Niemand will sie' : (e.seat === v.me ? 'Du bekommst' : nameAt(v, e.seat) + ' bekommt') + ' ' + shortName(e.f))}</b>${bids.length ? `<ul>${bids.map(([n, i], k) => `<li class="${k ? '' : 'win'}">${art.balloon(i)}<span>${i === v.me ? 'Du' : esc(nameAt(v, i))}</span><strong>${n}</strong></li>`).join('')}</ul>` : `<p>${esc(cap(quoted(e.f)))} bleibt frei.</p>`}`, 3200];
    }
    if (e.e === 'lot') return [`<b>${e.lots[e.pick] ? (e.lots[e.pick] === Math.max(...e.lots) ? 'Hauptgewinn!' : 'Trostpreis') : 'Niete'}</b><div class="blots">${e.lots.map((n, i) => `<span class="${i === e.pick ? 'on' : ''}">${art.lotSVG(n)}</span>`).join('')}</div>`, 2600];
    if (e.e === 'effect') return [`<b>${esc(effectText(e))}</b><p>Bis ${e.seat === v.me ? 'du wieder dran bist' : esc(nameAt(v, e.seat)) + ' wieder dran ist'}.</p>`, 2600];
    if (['deal', 'broke', 'late', 'evening', 'taxed'].includes(e.e)) return [`<p>${esc(eventText(e, v))}</p>`, e.e === 'deal' ? 3600 : 3000];
    return null;
  }

  // ---------- Zeichnen ----------
  get my() { const v = this.v; return v.me !== null && v.turn === v.me && v.phase !== 'over'; }
  get busy() { return !!(this.p && this.p.busy); }
  render() {
    const { v } = this;
    this.bin.className = `bin n${v.n}${this.my ? ' mine' : ''}${v.last || evening(v) ? ' dusk' : ''}`;
    this.renderWarn(); this.renderWho(); this.renderBoard(); this.renderLow(); this.renderDock(); this.tick();
  }
  renderWarn() {
    const { v, m } = this;
    let h = '';
    if (this.lost) h = 'Der Spielleiter ist gerade nicht erreichbar. Das Spiel wartet so lange.';
    else if (v.me !== null && m.away[v.me]) h = 'Ein Computer spielt gerade für dich. <button type="button" data-ui="back">Selbst weiterspielen</button>';
    else if (v.me === null) h = 'Du schaust zu.';
    else if (v.out[v.me] && v.phase !== 'over') h = 'Du bist raus und kannst weiter zuschauen.';
    this.set('bwarn', h); this.bwarn.hidden = !h;
  }
  // Mitspieler in Sitzordnung, man selbst zuerst
  renderWho() {
    const { v, m } = this; const from = v.me === null ? 0 : v.me;
    const active = v.phase === 'over' ? -1 : v.offer ? v.offer.to : v.phase === 'auction' ? (v.auction.open ? v.auction.turn : -2) : v.turn;
    this.set('bwho', v.players.map((_, k) => (from + k) % v.n).map((i) => {
      const p = v.players[i]; const on = active === i || (active === -2 && !v.auction.done[i]);
      const tags = v.out[i] ? '' : `${v.back[i] ? ICON.back : ''}${v.skip[i] ? ICON.skip : ''}${v.tickets[i] ? ICON.ticket : ''}`;
      return `<button type="button" class="bpl${i === v.me ? ' me' : ''}${on ? ' on' : ''}${v.out[i] ? ' out' : ''}${m.away[i] ? ' off' : ''}" data-seat="${i}" aria-label="${esc(p.name)}, ${art.SEAT_NAMES[i]}, ${v.out[i] ? 'ausgeschieden' : taler(v.cash[i])}${on ? ', ist dran' : ''}">${art.balloon(i)}<span class="bnm"><b>${i === v.me ? 'Du' : esc(p.name)}</b><strong>${v.out[i] ? 'raus' : v.cash[i]}</strong></span>${tags ? `<span class="btags">${tags}</span>` : ''}</button>`;
    }).join(''));
  }
  renderBoard() {
    const { v } = this;
    const here = v.phase === 'over' ? -1 : v.auction ? v.auction.f : v.pos[v.turn];
    FIELDS.forEach((x, f) => {
      const h = art.fieldG(f, { own: v.own[f], lvl: v.lvl[f], pawn: v.pawn[f], here: f === here });
      if (this.cells[f] === h) return;
      this.cells[f] = h; const g = this.fieldEls[f]; g.innerHTML = h;
      g.setAttribute('aria-label', `${x.name}${x.price ? (v.own[f] < 0 ? `, frei, ${x.price} Taler` : `, gehört ${v.own[f] === v.me ? 'dir' : nameAt(v, v.own[f])}`) : ''}${v.lvl[f] ? `, ${LEVELS[v.lvl[f]]}` : ''}${v.pawn[f] ? ', verpfändet' : ''}`);
    });
    const key = v.players.map((p) => p.name).join('\n');
    if (this.names !== key) { this.names = key; this.bls.innerHTML = art.balloonLayer(v.players.map((p) => esc(([...p.name.trim()][0] || '').toUpperCase()))); this.spots = []; }
    this.bbrd.dataset.eff = v.effect ? v.effect.k : '';
    this.set('beff', v.effect ? `<span>${esc(effectText(v.effect))}</span>` : evening(v) ? `<span>Eintritt +${evening(v)} %</span>` : '');
    this.set('bhat', v.cfg.hat ? `${art.HAT}<span>Spendenhut<b>${v.hat}</b></span>` : '');
    if (v.phase === 'card' && v.card) {
      const [t, x] = CARD_TEXT[v.card]; this.flashNo++;
      this.bflash.innerHTML = `<div class="bcard sayit">${art.MEGA}<small>Durchsage für ${this.my ? 'dich' : esc(nameAt(v, v.turn))}</small><b>${t}</b><p>${x}</p></div>`; this.cardOn = true;
    } else if (this.cardOn) { this.cardOn = false; this.bflash.innerHTML = ''; }
  }
  strip(f) {
    const { v } = this; const t = tariff(f);
    return `<div class="bstrip">${['1 Kette', '2 Ketten', '3 Ketten', 'Festzelt'].map((x, i) => `<span class="${v.lvl[f] === i + 1 ? 'on' : ''}"><small>${x}</small><b>${t[i + 1]}</b></span>`).join('')}</div>`;
  }
  head(f, lines) { return `<div class="bhd"><button type="button" class="bic" data-field="${f}" aria-label="Mehr über ${esc(FIELDS[f].name)}">${art.fieldSVG(f)}</button><div><b>${esc(FIELDS[f].name)}</b>${lines.filter(Boolean).map((l) => `<p>${l}</p>`).join('')}</div></div>`; }
  // Wie es um die Sorte steht, wenn ich diese Bude bekomme
  groupLine(f) {
    const { v } = this; const g = FIELDS[f].g; const mine = countOf(v, v.me, g); const n = groupName(g);
    if (mine === SET - 1) return `Damit hast du ${n} komplett.`;
    if (mine) return `Damit hast du zwei von drei: ${n}.`;
    const o = alive(v).find((i) => i !== v.me && countOf(v, i, g) === SET - 1);
    return o === undefined ? '' : `${esc(nameAt(v, o))} hat schon die anderen zwei.`;
  }
  renderLow() {
    const { v, my } = this; const f = v.pos[v.turn]; const x = FIELDS[f]; const cash = v.me === null ? 0 : v.cash[v.me];
    const did = this.log.length ? this.log[this.log.length - 1][1] : ''; const todo = todoText(v);
    const say = (a, b) => `<div class="btxt">${a ? `<p class="bdid">${a}</p>` : ''}${b ? `<p class="btodo">${b}</p>` : ''}</div>`;
    const rollNow = my && v.phase === 'roll' && !v.offer && !this.busy && !this.moving;
    let h = say(esc(did), esc(todo)); let acts = '';
    const idle = () => (v.me !== null && !v.out[v.me] ? btn('stalls', 'Meine Buden') : '') + btn('log', 'Verlauf');
    if (this.moving) h = say(esc(this.moving), '');
    else if (v.phase === 'over') acts = btn('result', 'Ergebnis', 'hot');
    else if (v.offer) acts = idle();
    else if (v.phase === 'auction') { [h, acts] = this.auctionLow(); acts = acts || idle(); } else if (!my) acts = idle();
    else if (v.phase === 'roll') acts = btn('stalls', 'Meine Buden', '', this.busy) + btn('trade', 'Handeln', '', this.busy);
    else if (v.phase === 'buy') {
      const t = tariff(f); const left = cash - x.price;
      h = this.head(f, [x.k === 'halt' ? `Fahrpreis ${FARE[1]}, mit zwei Haltestellen ${FARE[2]}, mit allen drei ${FARE[3]}.` : `Eintritt ${t[0]}, mit allen dreien ${2 * t[0]}.`, left < 0 ? `<strong>Dir fehlen ${taler(-left)}.</strong>` : this.groupLine(f)]) + (x.k === 'bude' ? this.strip(f) : '');
      acts = (left >= 0 || liquid(v, v.me) < x.price ? btn('buy', `Für ${x.price} kaufen${left >= 0 ? `<small>dir bleiben ${left}</small>` : ''}`, 'hot', this.busy || left < 0) : btn('stalls', 'Geld beschaffen', 'hot', this.busy)) + btn('pass', v.cfg.auction === 'aus' ? 'Nicht kaufen' : 'Versteigern', '', this.busy);
    } else if (v.phase === 'lots') h = `${say('', esc(todo))}<div class="blots pick">${[0, 1, 2].map((i) => `<button type="button" data-lot="${i}" aria-label="Los ${i + 1}"${this.busy ? ' disabled' : ''}>${art.lotSVG()}</button>`).join('')}</div>`;
    else if (v.phase === 'card') { h = say(esc(did), ''); acts = btn('ok', 'Alles klar', 'hot', this.busy); } else if (v.phase === 'ticket') {
      const n = rent(v, f); h = this.head(f, [`Hier zahlst du ${esc(nameAt(v, v.own[f]))} ${taler(n)}, oder du zeigst deine Freikarte.`]);
      acts = btn('free', 'Freikarte zeigen', 'hot', this.busy) + btn('payup', `${n} zahlen`, '', this.busy);
    } else if (v.phase === 'debt') {
      const { n, to } = v.debt; const can = liquid(v, v.me) >= n;
      h = say(`Du musst ${to >= 0 ? esc(nameAt(v, to)) + ' ' : to === -2 ? 'den anderen ' : ''}${taler(n)} zahlen. Dir fehlen ${taler(n - cash)}.`, can ? 'Verpfände Buden oder bau Lichterketten ab.' : 'So viel bekommst du allein nicht zusammen. Vielleicht hilft ein Handel.');
      acts = (can ? btn('stalls', 'Geld beschaffen', 'hot', this.busy) : btn('broke', 'Pleite anmelden', '', this.busy)) + btn('trade', 'Handeln', can ? '' : 'hot', this.busy);
    } else if (v.phase === 'ride') {
      const to = HALTS[(HALTS.indexOf(f) + 1) % HALTS.length];
      h = this.head(to, [`Die Festbahn nimmt dich mit zur nächsten Haltestelle.${v.own[to] < 0 ? ` Sie ist noch frei und kostet ${FIELDS[to].price}.` : ''}${to < f ? ` Unterwegs gibt es ${LOHN} Taler Lohn.` : ''}`]);
      acts = btn('go', 'Mitfahren', 'hot', this.busy) + btn('stay', 'Aussteigen', '', this.busy);
    } else if (v.phase === 'main') {
      const can = stallsOf(v, v.me).some((k) => !buildBlock(v, v.me, k));
      acts = btn('stalls', can ? 'Ausbauen' : 'Buden', '', this.busy) + btn('trade', 'Handeln', '', this.busy) + btn('end', 'Fertig', 'hot', this.busy);
    }
    this.set('bsay', h); this.set('bacts', acts); this.set('bnews', this.logRows(14)); this.bacts.hidden = !acts;
    this.paintBid();
    this.broll.hidden = !rollNow;
    if (rollNow) { if (!this.ask) this.ask = askRoll(this.broll, { mode: v.cfg.roll, label: v.back[v.me] ? 'Rückwärts würfeln' : 'Würfeln', hint: 'Schüttle dein Handy', onRoll: () => { this.ask = { stop() {} }; this.act({ t: 'roll' }); } }); } else if (this.ask && !(my && v.phase === 'roll' && this.busy && !this.moving)) { this.ask.stop(); this.ask = null; }
  }

  // ---------- Versteigern ----------
  auctionLow() {
    const { v } = this; const a = v.auction; const me = v.me; const { f } = a; const cash = me === null ? 0 : v.cash[me];
    const low = a.open ? (a.by < 0 ? 0 : a.bids[a.by]) + RAISE : 5;
    const mine = me !== null && !v.out[me] && (a.open ? a.turn === me && a.in[me] : !a.done[me]);
    const top = `Normalpreis ${FIELDS[f].price}. ${me !== null && !v.out[me] ? this.groupLine(f) : ''}`;
    if (a.open) {
      const state = a.by < 0 ? 'Noch hat niemand geboten.' : `${a.by === me ? 'Du bietest' : esc(nameAt(v, a.by)) + ' bietet'} <strong>${a.bids[a.by]}</strong>.`;
      if (!mine) return [this.head(f, [state, `${esc(nameAt(v, a.turn))} überlegt.`]), ''];
      this.wish(f, low, cash, low);
      return [this.head(f, [state, top]) + this.stepper(low, cash), btn('bid', '', 'hot', this.busy) + btn('nobid', 'Aussteigen', '', this.busy)];
    }
    if (!mine) {
      const open = v.players.flatMap((p, i) => (a.done[i] ? [] : [i === me ? 'du' : esc(p.name)]));
      return [this.head(f, ['Alle bieten verdeckt.', me !== null && !v.out[me] ? (a.mine ? `Dein Gebot: <strong>${a.mine}</strong>.` : 'Du bietest nicht mit.') : '', open.length ? `Es fehlen noch ${lister(open)}.` : '']), ''];
    }
    this.wish(f, 5, cash, Math.round(FIELDS[f].price * 0.12) * 5);
    return [this.head(f, [`Biete verdeckt. ${top}`]) + this.stepper(5, cash), btn('bid', '', 'hot', this.busy) + btn('nobid', 'Nicht bieten', '', this.busy)];
  }
  wish(f, low, high, start) { if (!this.bid || this.bid.f !== f) this.bid = { f, n: start }; this.bid.n = clamp(this.bid.n, Math.min(low, high), high); Object.assign(this.bid, { low, high }); }
  stepper(low, high) { return `<div class="bstep"><button type="button" data-more="-10" aria-label="Zehn weniger">−</button><input type="range" name="bid" min="${Math.min(low, high)}" max="${high}" step="1" aria-label="Dein Gebot"><button type="button" data-more="10" aria-label="Zehn mehr">+</button></div>`; }
  // Regler und Knopf zeigen dieselbe Zahl, ohne dass beim Ziehen neu gezeichnet wird.
  paintBid() {
    const r = this.bsay.querySelector('input[name="bid"]'); if (!r || !this.bid) return;
    r.value = String(this.bid.n);
    const b = this.bacts.querySelector('[data-ui="bid"]'); if (b) { b.textContent = `${this.bid.n} bieten`; b.disabled = this.busy || this.bid.n < 1; }
  }

  // ---------- Angebote ----------
  pack(stalls, money) { return `<div class="bpk">${stalls.map((f) => `<span>${art.fieldSVG(f)}<b>${esc(shortName(f))}</b></span>`).join('')}${money ? `<span class="bmon">${art.COIN}<b>${money}</b></span>` : ''}</div>`; }
  hints(o) {
    const { v } = this; const c = completes(v, o); const say = (i, l) => (l.length ? `<p class="bhint">${i === v.me ? 'Du hast' : esc(nameAt(v, i)) + ' hat'} dann komplett: ${lister(l.map(groupName))}.</p>` : '');
    return say(o.from, c.from) + say(o.to, c.to);
  }
  renderDock() {
    const { v } = this; const o = v.offer; let h = '';
    if (o && o.to === v.me) {
      h = `<h3>${esc(nameAt(v, o.from))} bietet dir an</h3><div class="btwo"><div><h4>Du bekommst</h4>${this.pack(o.give, o.gm)}</div><div><h4>Du gibst</h4>${this.pack(o.get, o.rm)}</div></div>${this.hints(o)}<div class="bopts">${btn('yes', 'Annehmen', 'hot', this.busy)}${btn('no', 'Ablehnen', '', this.busy)}${o.depth < MAX_COUNTER ? btn('counter', 'Gegenangebot', '', this.busy) : ''}</div>`;
    } else if (o && o.from === v.me) h = `<h3>Dein Angebot an ${esc(nameAt(v, o.to))}</h3><div class="btwo"><div><h4>Du bekommst</h4>${this.pack(o.get, o.rm)}</div><div><h4>Du gibst</h4>${this.pack(o.give, o.gm)}</div></div><div class="bopts">${btn('cancel', 'Zurückziehen', '', this.busy)}</div>`;
    this.set('bdock', h); this.bdock.hidden = !h || !!(this.trade && this.trade.id);
  }
  tradeSheet(to = null, want = [], counter = false) {
    const { v } = this; const me = v.me; const o = v.offer; const others = alive(v).filter((i) => i !== me);
    if (!others.length || v.out[me]) return;
    this.trade = counter ? { to: o.from, id: o.id, give: o.get.slice(), get: o.give.slice(), m: o.rm - o.gm } : { to: to === null ? others[0] : to, id: null, give: [], get: want.slice(), m: 0 };
    this.open('trade', this.tradeHTML(), { live: () => {
      const t = this.trade;
      if (t.id ? !this.v.offer || this.v.offer.id !== t.id : !this.canTrade()) return false;
      this.redraw(this.tradeHTML()); return true;
    } });
  }
  canTrade() { return this.my && !this.v.offer && ['roll', 'buy', 'debt', 'main', 'ride'].includes(this.v.phase); }
  tradeOffer() { const t = this.trade; return { give: t.give, gm: Math.max(0, t.m), get: t.get, rm: Math.max(0, -t.m) }; }
  tradeHTML() {
    const { v, trade: t } = this; const me = v.me; const n = esc(nameAt(v, t.to));
    t.give = t.give.filter((f) => v.own[f] === me); t.get = t.get.filter((f) => v.own[f] === t.to); t.m = clamp(t.m, -v.cash[t.to], v.cash[me]);
    const chips = (p, side) => { const l = stallsOf(v, p); return l.length ? `<div class="bchips">${l.map((f) => { const ok = tradable(v, f); const on = t[side].includes(f); const g = FIELDS[f].g; return `<button type="button" data-side="${side}" data-stall="${f}" class="${on ? 'on' : ''}" aria-pressed="${on}"${ok ? '' : ' disabled'} style="--c:${art.COLORS[g]}">${art.fieldSVG(f)}<b>${esc(shortName(f))}</b><small>${ok ? (v.pawn[f] ? 'verpfändet' : `${countOf(v, p, g)} von 3`) : 'Ketten hängen'}</small></button>`; }).join('')}</div>` : `<p class="bsmall">${p === me ? 'Du hast' : n + ' hat'} noch keine Buden.</p>`; };
    const tabs = t.id ? '' : `<div class="btabs">${alive(v).filter((i) => i !== me).map((i) => `<button type="button" data-with="${i}" class="${i === t.to ? 'on' : ''}" aria-pressed="${i === t.to}">${art.balloon(i)}<span>${esc(nameAt(v, i))}</span></button>`).join('')}</div>`;
    return `<h3>${t.id ? `Gegenangebot an ${n}` : 'Handeln'}</h3>${tabs}<h4>Du bekommst</h4>${chips(t.to, 'get')}<h4>Du gibst</h4>${chips(me, 'give')}
<h4>Geld</h4><p class="bmtext"></p><div class="bstep"><button type="button" data-cash="-10" aria-label="Zehn weniger von dir">−</button><input type="range" name="cash" min="${-v.cash[t.to]}" max="${v.cash[me]}" step="1" aria-label="Geld von dir oder für dich"><button type="button" data-cash="10" aria-label="Zehn mehr von dir">+</button></div>
<div class="bhints"></div><div class="bfoot">${btn('send', '', 'hot')}${btn('close', 'Abbrechen', 'soft')}</div>`;
  }
  paintTrade() {
    const { v, trade: t } = this; if (!t || this.blay.hidden) return;
    const q = (s) => this.blay.querySelector(s); const n = nameAt(v, t.to); const r = q('input[name="cash"]'); if (!r) return;
    r.value = String(t.m);
    q('.bmtext').textContent = t.m > 0 ? `Du zahlst ${taler(t.m)} dazu.` : t.m < 0 ? `${n} zahlt ${taler(-t.m)} dazu.` : 'Niemand zahlt etwas dazu.';
    const x = this.tradeOffer(); const err = offerBlock(v, v.me, t.to, x) || (!t.id && v.offers >= MAX_OFFERS ? 'Genug Angebote für diesen Zug' : '');
    q('.bhints').innerHTML = this.hints({ from: v.me, to: t.to, ...x });
    const b = q('[data-ui="send"]'); b.disabled = !!err || this.busy; b.textContent = err || `${n} anbieten`;
  }

  // ---------- Buden ----------
  // Was ich mit dieser Bude gerade tun kann
  tools(f) {
    const { v, my } = this; const me = v.me; const b = (t, text, off = false, hot = false) => `<button type="button" class="bmini${hot ? ' hot' : ''}" data-do="${t}" data-on="${f}"${off || this.busy ? ' disabled' : ''}>${text}</button>`;
    if (!my || v.own[f] !== me || v.offer || !['roll', 'buy', 'debt', 'main', 'ride'].includes(v.phase)) return '';
    const calmly = ['roll', 'main'].includes(v.phase); let h = '';
    if (calmly && FIELDS[f].k === 'bude') {
      const why = buildBlock(v, me, f); const n = buildCost(v, me, f);
      if (why === '' || why === 'geld') h += b('build', `${v.lvl[f] === ZELT - 1 ? 'Festzelt' : 'Lichterkette'} ${n ? n : 'umsonst'}`, why === 'geld', true);
    }
    if (calmly && v.pawn[f]) h += b('redeem', `Auslösen ${redeemCost(f)}`, v.cash[me] < redeemCost(f), true);
    if (v.lvl[f]) h += b('sell', `Abbauen +${half(chainCost(f))}`);
    else if (!pawnBlock(v, me, f)) h += b('pawn', `Verpfänden +${half(FIELDS[f].price)}`);
    return h;
  }
  now(f) { const { v } = this; return v.pawn[f] ? 'Verpfändet, bringt nichts' : `${FIELDS[f].k === 'halt' ? 'Fahrpreis' : 'Eintritt'} ${rent(v, f)}`; }
  stallSheet() {
    const draw = () => {
      const { v } = this; const me = v.me; const l = stallsOf(v, me); const groups = [...Object.keys(GROUPS), 'halt'].filter((g) => l.some((f) => FIELDS[f].g === g));
      const lack = v.phase === 'debt' && this.my ? v.debt.n - v.cash[me] : v.phase === 'buy' && this.my ? FIELDS[v.pos[me]].price - v.cash[me] : 0;
      const line = (g) => {
        const miss = members[g].filter((f) => v.own[f] !== me);
        if (!miss.length) return g === 'halt' ? 'Alle drei' : members[g].some((f) => v.pawn[f]) ? 'Erst alle auslösen, dann ausbauen' : `Je Kette ${GROUPS[g].chain}`;
        return `Es fehlt ${lister(miss.map((f) => `${esc(shortName(f))} (${v.own[f] < 0 ? 'frei' : esc(nameAt(v, v.own[f]))})`))}`;
      };
      return `<h3>Deine Buden</h3><p>Du hast ${taler(v.cash[me])}${lack > 0 ? `, dir fehlen noch <strong>${lack}</strong>` : ''}.${v.vouchers[me] ? ' Die nächste Lichterkette hängt der Elektriker umsonst auf.' : ''}${this.my ? '' : ' Ausbauen und handeln kannst du in deinem Zug.'}</p>${groups.map((g) => `<section class="bgr" style="--c:${art.COLORS[g]}"><h4><span>${groupName(g)}</span><small>${line(g)}</small></h4>${l.filter((f) => FIELDS[f].g === g).map((f) => `<div class="brow"><button type="button" class="bic" data-field="${f}" aria-label="Mehr über ${esc(FIELDS[f].name)}">${art.fieldSVG(f)}</button><div class="brt"><b>${esc(FIELDS[f].name)}</b><span>${art.lightsSVG(v.lvl[f])}${this.now(f)}</span></div><div class="bbt">${this.tools(f)}</div></div>`).join('')}</section>`).join('') || '<p>Dir gehört noch nichts. Lande auf einer freien Bude, dann kannst du sie kaufen.</p>'}${CLOSE}`;
    };
    this.open('stalls', draw(), { live: () => { if (this.sheet.debt && this.v.phase !== 'debt') return false; this.redraw(draw()); return true; } });
    this.sheet.debt = this.v.phase === 'debt';
  }
  fieldSheet(f) {
    if (!this.v) return;
    const draw = () => {
      const { v } = this; const x = FIELDS[f]; const o = v.own[f]; const g = x.g;
      const top = `<div class="bbig">${art.fieldSVG(f)}<div><h3>${esc(x.name)}</h3>${x.price ? `<p>${groupName(g)}, Preis ${x.price}</p><p>${o < 0 ? 'Noch frei' : `Gehört ${o === v.me ? 'dir' : esc(nameAt(v, o))}`}${v.pawn[f] ? ', verpfändet' : ''}</p>` : ''}</div></div>`;
      if (!x.price) return `${top}<p>${fieldText(f, v.cfg)}</p>${x.k === 'wiese' && v.cfg.hat ? `<p>Im Hut liegen gerade ${taler(v.hat)}.</p>` : ''}${CLOSE}`;
      const t = tariff(f); const n = o < 0 ? 0 : countOf(v, o, g); const cur = o < 0 || v.pawn[f] ? -1 : v.lvl[f] ? v.lvl[f] + 1 : hasSet(v, o, g) ? 1 : 0;
      const rows = x.k === 'halt' ? [['Eine Haltestelle', FARE[1]], ['Zwei Haltestellen', FARE[2]], ['Alle drei', FARE[3]]].map(([a, b], i) => [a, b, n === i + 1 && !v.pawn[f]]) : [['Eintritt', t[0]], ['Mit allen dreien', 2 * t[0]], ...t.slice(1).map((r, i) => [LEVELS[i + 1], r])].map(([a, b], i) => [a, b, i === cur]);
      const tools = this.tools(f); const now = o >= 0 && !v.pawn[f] && rent(v, f) !== rows.reduce((a, r) => (r[2] ? r[1] : a), 0) ? `<p>Gerade kostet es ${taler(rent(v, f))}.</p>` : '';
      return `${top}<table class="btb two">${rows.map(([a, b, on]) => `<tr class="${on ? 'on' : ''}"><td>${a}</td><td>${b}</td></tr>`).join('')}</table>${now}<p>${fieldText(f, v.cfg)} Verpfänden bringt ${half(x.price)}, Auslösen kostet ${redeemCost(f)}.</p>
<div class="bmem">${members[g].filter((k) => k !== f).map((k) => `<button type="button" data-field="${k}">${art.fieldSVG(k)}<span>${esc(shortName(k))}<small>${v.own[k] < 0 ? 'frei' : v.own[k] === v.me ? 'gehört dir' : `gehört ${esc(nameAt(v, v.own[k]))}`}</small></span></button>`).join('')}</div>
${tools ? `<div class="bbt wide">${tools}</div>` : ''}${o >= 0 && o !== v.me && this.canTrade() && tradable(v, f) ? btn('ask', `Mit ${esc(nameAt(v, o))} darüber handeln`, 'hot') : ''}${CLOSE}`;
    };
    this.open('field', draw(), { live: () => { this.redraw(draw()); return true; } });
    this.sheet.f = f;
  }

  // ---------- Blätter ----------
  open(id, html, { live = null, locked = false } = {}) {
    if (id !== 'trade') this.trade = null;
    this.sheet = { id, live, locked };
    this.blay.innerHTML = `<div class="bsh" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
    this.blay.hidden = false;
    this.paintTrade(); this.renderDock();
    this.blay.firstElementChild.focus({ preventScroll: true });
  }
  redraw(html) {
    const s = this.blay.firstElementChild; const y = s.scrollTop; const f = document.activeElement && s.contains(document.activeElement) ? { ...document.activeElement.dataset } : {};
    s.innerHTML = html; s.scrollTop = y;
    const k = Object.keys(f); if (k.length) { const b = [...s.querySelectorAll('button')].find((x) => k.every((q) => x.dataset[q] === f[q])); if (b) b.focus({ preventScroll: true }); }
    this.paintTrade();
  }
  close() { this.sheet = null; this.trade = null; this.blay.hidden = true; this.blay.innerHTML = ''; if (this.v) this.renderDock(); }
  menu() {
    const host = this.p && this.p.isHost; const m = (ui, text) => `<button type="button" data-ui="${ui}">${text}</button>`;
    this.open('menu', `<h3>Menü</h3><div class="bmn">${m('rules', 'Regeln')}${m('log', 'Verlauf')}${m('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${host ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}</div>${CLOSE}`);
  }
  logRows(n) { return this.log.slice(-n).reverse().map(([i, t]) => `<li>${i < 0 ? '<i></i>' : art.balloon(i)}<span>${esc(t)}</span></li>`).join(''); }
  logSheet() { this.open('log', `<h3>Verlauf</h3><ol class="blog">${this.logRows(80)}</ol>${CLOSE}`); }
  seatSheet(i) {
    const draw = () => {
      const { v, m } = this; const p = v.players[i]; const l = stallsOf(v, i); const host = this.p && this.p.isHost && !p.bot && i !== v.me; const me = i === v.me;
      return `<h3 class="bnmh">${art.balloon(i)}${me ? 'Du' : esc(p.name)}</h3>${v.out[i] ? '<p>Ausgeschieden.</p>' : `<table class="btb two"><tr><td>Geld</td><td>${v.cash[i]}</td></tr><tr><td>Buden und Lichterketten</td><td>${worth(v, i) - v.cash[i]}</td></tr><tr class="on"><td>Zusammen</td><td>${worth(v, i)}</td></tr></table>${v.tickets[i] ? `<p>${v.tickets[i] === 1 ? 'Eine Freikarte' : `${v.tickets[i]} Freikarten`} in der Tasche.</p>` : ''}${l.length ? `<div class="bchips look">${l.map((f) => `<button type="button" data-field="${f}" style="--c:${art.COLORS[FIELDS[f].g]}">${art.fieldSVG(f)}<b>${esc(shortName(f))}</b><small>${v.pawn[f] ? 'verpfändet' : v.lvl[f] ? art.lightsSVG(v.lvl[f]) : `bringt ${rent(v, f)}`}</small></button>`).join('')}</div>` : '<p>Noch keine Buden.</p>'}`}${m.away[i] ? `<p>Ein Computer spielt gerade für ${esc(p.name)}.</p>` : ''}${!me && !v.out[i] && this.canTrade() ? `<button type="button" class="pb hot" data-tradewith="${i}">Handeln</button>` : ''}${host && !v.out[i] ? `<button type="button" class="pb" data-ui="proxy" data-who="${i}" data-set="${m.away[i] === 'computer' ? 0 : 1}">${m.away[i] === 'computer' ? esc(p.name) + ' wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`;
    };
    this.open('seat', draw(), { live: () => { this.redraw(draw()); return true; } });
  }

  // ---------- Ende ----------
  renderEnd() {
    const { v } = this; const host = this.p && this.p.isHost; const list = ranking(v);
    const best = v.stat.reduce((a, x, i) => (x.best > v.stat[a].best ? i : a), 0); const laps = v.stat.reduce((a, x, i) => (x.laps > v.stat[a].laps ? i : a), 0);
    const h = `<div class="bec"><div class="bwin">${art.balloon(v.winner)}</div><h2>${v.winner === v.me ? 'Du hast gewonnen!' : esc(nameAt(v, v.winner)) + ' hat gewonnen!'}</h2>
<table class="btb res"><tr><th></th><th>Geld</th><th>Buden</th><th>Zusammen</th></tr>${list.map((i) => `<tr class="${i === v.me ? 'on' : ''}"><td>${art.balloon(i)}<span>${i === v.me ? 'Du' : esc(nameAt(v, i))}</span></td>${v.out[i] ? '<td colspan="3">pleite</td>' : `<td>${v.cash[i]}</td><td>${worth(v, i) - v.cash[i]}</td><td>${worth(v, i)}</td>`}</tr>`).join('')}</table>
<p class="bsmall">${v.stat[best].best ? `Höchster Eintritt: ${taler(v.stat[best].best)} für ${best === v.me ? 'dich' : esc(nameAt(v, best))}. ` : ''}${v.stat[laps].laps ? `Die meisten Runden: ${laps === v.me ? 'du' : esc(nameAt(v, laps))} mit ${v.stat[laps].laps}.` : ''}</p>
${host ? `${btn('again', 'Noch eine Partie', 'hot')}${btn('lobby', 'Zurück in den Warteraum')}` : '<p class="bsmall">Der Spielleiter entscheidet, wie es weitergeht.</p>'}${btn('look', 'Jahrmarkt ansehen', 'soft')}</div>`;
    this.set('bend', h); this.bend.hidden = false;
  }

  // ---------- Uhr ----------
  tick() {
    const { v } = this; if (!v) return;
    let t = `Runde ${v.round}`;
    if (v.phase === 'over') t = 'Feierabend';
    else if (v.last) t = 'Letzte Runde';
    else if (this.close_ !== null) { const s = Math.max(0, Math.ceil((this.close_ - performance.now()) / 1000)); t = s >= 60 ? `Noch ${Math.ceil(s / 60)} Minuten` : `Noch ${s} Sekunden`; }
    const p = this.el.querySelector('.btt p'); if (p.textContent !== t) p.textContent = t;
    const s = this.end === null || this.end === undefined ? null : Math.max(0, Math.ceil((this.end - performance.now()) / 1000));
    const on = [...this.bwho.querySelectorAll('.bpl.on')]; for (const e of this.bwho.querySelectorAll('.btime')) if (s === null || !on.includes(e.parentNode)) e.remove();
    if (s === null) return;
    for (const b of on) { let e = b.querySelector('.btime'); if (!e) { e = document.createElement('em'); e.className = 'btime'; b.appendChild(e); } e.textContent = s; e.classList.toggle('late', s <= 10); }
  }

  // ---------- Eingaben ----------
  input(e) {
    const { name, value } = e.target;
    if (name === 'bid' && this.bid) { this.bid.n = Number(value); this.snap(this.bid, 'n'); this.paintBid(); }
    if (name === 'cash' && this.trade) { this.trade.m = Number(value); this.snap(this.trade, 'm'); this.paintTrade(); }
  }
  // Beim Ziehen in Fünferschritten, nur die Enden bleiben genau.
  snap(o, k) { const lo = k === 'n' ? this.bid.low : -this.v.cash[this.trade.to]; const hi = k === 'n' ? this.bid.high : this.v.cash[this.v.me]; if (o[k] !== lo && o[k] !== hi) o[k] = clamp(Math.round(o[k] / 5) * 5, Math.min(lo, hi), hi); }
  click(e) {
    if (e.target === this.blay && this.sheet && !this.sheet.locked) { this.close(); return; }
    const cell = e.target.closest('.bcell'); if (cell && this.v) { this.fieldSheet(Number(cell.dataset.f)); return; }
    const t = e.target.closest('button');
    if (!t || !this.v || t.disabled) return;
    const d = t.dataset; const { v } = this; const o = v.offer;
    if (d.more) { this.bid.n = clamp(this.bid.n + Number(d.more), Math.min(this.bid.low, this.bid.high), this.bid.high); this.paintBid(); return; }
    if (d.cash) { this.trade.m = clamp(this.trade.m + Number(d.cash), -v.cash[this.trade.to], v.cash[v.me]); this.paintTrade(); return; }
    if (d.stall) { const l = this.trade[d.side]; const f = Number(d.stall); const k = l.indexOf(f); if (k < 0) l.push(f); else l.splice(k, 1); sfx.chip(); this.redraw(this.tradeHTML()); return; }
    if (d.with) { Object.assign(this.trade, { to: Number(d.with), get: [], m: 0 }); this.redraw(this.tradeHTML()); return; }
    if (d.tradewith) { this.tradeSheet(Number(d.tradewith)); return; }
    if (d.seat !== undefined) { this.seatSheet(Number(d.seat)); return; }
    if (d.field !== undefined) { this.fieldSheet(Number(d.field)); return; }
    if (d.do) { this.act({ t: d.do, f: Number(d.on) }); return; }
    if (d.lot !== undefined) { this.act({ t: 'lot', i: Number(d.lot) }); return; }
    switch (d.ui) {
      case 'close': this.close(); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open('rules', rulesHTML(v.cfg) + CLOSE); break;
      case 'log': this.logSheet(); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'back': if (this.p.back) this.p.back(); break;
      case 'stalls': this.stallSheet(); break;
      case 'trade': this.tradeSheet(); break;
      case 'ask': this.tradeSheet(v.own[this.sheet.f], [this.sheet.f]); break;
      case 'send': { const x = this.trade; const a = this.tradeOffer(); this.close(); this.act(x.id ? { t: 'counter', id: x.id, ...a } : { t: 'offer', to: x.to, ...a }); break; }
      case 'yes': case 'no': if (o) this.act({ t: 'answer', id: o.id, yes: d.ui === 'yes' }); break;
      case 'counter': if (o) this.tradeSheet(null, [], true); break;
      case 'cancel': if (o) this.act({ t: 'cancel', id: o.id }); break;
      case 'buy': case 'pass': case 'ok': case 'end': this.act({ t: d.ui }); break;
      case 'free': case 'payup': this.act({ t: 'ticket', use: d.ui === 'free' }); break;
      case 'go': case 'stay': this.act({ t: 'ride', go: d.ui === 'go' }); break;
      case 'bid': case 'nobid': if (v.auction) this.act({ t: 'bid', f: v.auction.f, n: d.ui === 'bid' ? this.bid.n : 0 }); break;
      case 'broke': this.open('broke', `<h3>Pleite anmelden?</h3><p>Dann bist du raus und schaust den anderen zu. Was dir noch gehört, bekommt, wem du etwas schuldest.</p>${btn('reallybroke', 'Ja, ich bin raus', 'hot')}${btn('close', 'Noch nicht', 'soft')}`, { live: () => this.my && this.v.phase === 'debt' }); break;
      case 'reallybroke': this.close(); this.act({ t: 'broke' }); break;
      case 'result': this.renderEnd(); break;
      case 'look': this.bend.hidden = true; break;
      case 'again': this.act({ t: 'again' }); break;
      case 'stop': this.open('stop', `<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die laufende Partie ist dann weg, der Raum und sein Code bleiben.</p>${btn('lobby', 'Beenden', 'hot')}${btn('close', 'Weiterspielen', 'soft')}`); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      case 'proxy': this.p.setProxy(Number(d.who), d.set === '1'); this.close(); break;
      default: break;
    }
  }
}
