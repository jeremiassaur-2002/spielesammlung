// Spieltisch: Darstellung, Animationen, Eingaben.
import { legal, slotFor, quickAction, isExtreme } from '../game.js';
import { levelOf, isThinker, publicLevelName } from '../levels.js';
import { cardInfo, cardName, SUIT_NAMES, SUITS, X_SUITS } from '../cards.js';
import { chipsHTML, supplyHTML, predictPanelHTML, returnPanelHTML, addChip, removeChip, draftAction, xEventText, EMPTY_DRAFT } from './xview.js';
import { cardSVG, backSVG, SUIT_COLOR, suitGlyph } from './cardart.js';
import { sparkKind, sparkParticles, isSpecialCard } from './effects.js';
import { sfx } from './sound.js';
import { slotModel, placeSeats, placeSlots, dealSequence } from './seatview.js';
import { suitAskTitle, elsterPanelHTML, dirigentPanelHTML, houseEventTexts, waitingText } from './houseview.js';
import { tipAllowed, tipFor, tipText, tipTarget } from './tip.js';
import { bubbleKind, bubbleMs } from './sayview.js';

export const SEAT_COLORS = ['#b8322a', '#2b5da8', '#2e7d4f', '#9a6a12', '#6b3fa0', '#1f7a7a'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const num = (x) => (x < 0 ? '−' + Math.abs(x) : String(x));
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const initials = (name) => (String(name || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2) || '?').toUpperCase();
export const cardEl = (id, cls = '') => `<div class="card ${cls}" data-card="${id}">${cardSVG(id)}</div>`;
export const glyphSVG = (suit, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${suitGlyph(suit, 12, 12, 10, SUIT_COLOR[suit])}</svg>`;

const ROBO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="12" y="1.5" width="0" height="0"/><circle cx="12" cy="3" r="1.7" fill="currentColor"/><rect x="11.1" y="3" width="1.8" height="4" fill="currentColor"/><rect x="3.5" y="7" width="17" height="12.5" rx="3.5" fill="currentColor"/><circle cx="9" cy="13.2" r="2" fill="#20160a"/><circle cx="15" cy="13.2" r="2" fill="#20160a"/><rect x="1.5" y="11" width="2" height="4.5" rx="1" fill="currentColor"/><rect x="20.5" y="11" width="2" height="4.5" rx="1" fill="currentColor"/></svg>';

// Ansage-Zeile (gestrichelte Felder, gefüllt mit Kartenrückseiten).
export function slotsHTML(m, cls = '') {
  if (m.kind === 'none') return `<div class="slots ${cls} none" aria-hidden="true"></div>`;
  if (m.kind === 'hidden') return `<div class="slots ${cls} hid">angesagt</div>`;
  if (m.kind === 'bar') return `<div class="slots ${cls} bar"><i style="width:${Math.round((100 * m.filled) / (m.filled + m.empty))}%"></i></div>`;
  let h = '';
  if (m.kind === 'zero') h += '<span class="z">0</span>';
  for (let i = 0; i < m.filled; i++) h += '<i class="f"></i>';
  for (let i = 0; i < m.empty; i++) h += '<i class="e"></i>';
  for (let i = 0; i < Math.min(m.over, 4); i++) h += '<i class="o"></i>';
  if (m.over > 4) h += `<span class="more">+${m.over - 4}</span>`;
  return `<div class="slots ${cls} ${m.kind}">${h}</div>`;
}

const HIGH = ['DRA', 'Z1', 'Z2', 'Z3', 'Z4', 'GES', 'VAM', 'SCH', 'WOL', 'JON', 'KOB'];
const LOW = ['N1', 'N2', 'N3', 'N4', 'ELS', 'DIR', 'SWR', 'EIS', 'FEE', 'HEX', 'BOM'];
const OATH = '<span class="oath" title="Schwur: doppelte Punkte in dieser Runde">×2</span>';

function sortHand(hand, trump, order = SUITS) {
  const rank = (c) => {
    const h = HIGH.indexOf(c);
    if (h >= 0) return h;
    const l = LOW.indexOf(c);
    if (l >= 0) return 900 + l;
    const i = cardInfo(c);
    const si = i.suit === trump ? -1 : order.indexOf(i.suit);
    return 100 + (si + 1) * 20 + i.value;
  };
  return hand.slice().sort((a, b) => rank(a) - rank(b));
}

export function effLabel(p) {
  const t = cardInfo(p.card).type;
  if (!p.eff) return '';
  if (t === 'jon' || t === 'wol' || t === 'kob' || t === 'sch') return 'als ' + SUIT_NAMES[p.eff.suit];
  if (t === 'ges') return p.eff.k === 'wiz' ? 'als Zauberer' : 'als Narr';
  if (t === 'vam') return p.copy ? '= ' + cardName(p.copy) + (p.eff.k === 'num' && ['jon', 'wol', 'kob', 'sch'].includes(cardInfo(p.copy).type) ? ' (' + SUIT_NAMES[p.eff.suit] + ')' : p.eff.k === 'wiz' && cardInfo(p.copy).type === 'ges' ? ' (Zauberer)' : p.eff.k === 'narr' && cardInfo(p.copy).type === 'ges' ? ' (Narr)' : '') : '';
  return '';
}

export class Table {
  constructor(ui) {
    this.ui = ui;
    const $ = (id) => document.getElementById(id);
    this.el = { felt: $('felt'), seats: $('seats'), center: $('center'), deck: $('deck'), hand: $('hand'), mybar: $('mybar'), status: $('status'), panel: $('panel'), fly: $('fly'), round: $('roundInfo'), trump: $('trumpChip') };
    this.room = null;
    this.reset();
    window.addEventListener('resize', () => { if (this.shown) this.render(this.shown, { quiet: true }); });
    this.el.hand.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  reset() {
    this.clock = null;
    this.autoMap = new WeakMap();
    this.shown = null; this.queue = []; this.running = false; this.gameId = null;
    this.sel = null; this.submitted = new Set(); this.hexeGive = null; this.passSel = null; this.ask = null; this.fromRect = null; this.tip = null;
    this.notified = null; this.tapHintShown = false;
  }

  attach(room) { this.room = room; this.reset(); }

  get me() { const g = this.room && this.room.game; return g ? g.mySeat : null; }
  name(seat) { return seat === this.me ? 'Du' : (this.shown ? this.shown.players[seat].name : '?'); }

  update() {
    const g = this.room && this.room.game;
    if (!g) return;
    if (g.gameId !== this.gameId || !this.shown) {
      this.reset();
      this.gameId = g.gameId;
      this.shown = g.state;
      if (g.state.actionCount === 0 && g.state.events.some((e) => e.e === 'deal')) {
        this.queue = [g.state];
        this.pump();
        return;
      }
      this.render(this.shown, {});
      return;
    }
    const target = g.state;
    const tail = this.queue.length ? this.queue[this.queue.length - 1] : this.shown;
    if (target.actionCount < tail.actionCount || (target.actionCount === tail.actionCount && target !== tail && JSON.stringify(target.history) !== JSON.stringify(tail.history))) {
      this.queue = []; this.shown = target; this.render(target, {}); return;
    }
    if (target.actionCount > tail.actionCount) {
      // Zwischenschritte für die Animationen; fehlt einer (nach einer Unterbrechung), springt der Tisch zum Stand.
      for (let i = tail.actionCount + 1; i <= target.actionCount; i++) {
        const f = g.frames.get(i);
        if (!f) { this.queue = [target]; break; }
        if (f.auto !== undefined) this.autoMap.set(f.st, f.auto);
        this.queue.push(f.st);
      }
      this.pump();
    } else if (!this.running) {
      this.render(this.shown, { quiet: true });
    }
  }

  async pump() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        const fast = this.queue.length > 5;
        const st = this.queue.shift();
        this.shown = st;
        try { await this.showFrame(st, !fast && !document.hidden); } catch (e) { console.error(e); }
      }
    } finally { this.running = false; }
    this.render(this.shown, {});
  }

  async showFrame(st, animate) {
    const types = new Set(st.events.map((e) => e.e));
    const playEv = st.events.find((e) => e.e === 'play');
    const ltEv = st.events.find((e) => e.e === 'trick');
    if (ltEv) this.rememberTrick(ltEv, st);
    if (types.has('trick') && animate) {
      const lt = ltEv;
      const prev = this.trickView(st, lt, types.has('roundEnd'));
      this.render(prev, { noControls: true, centerPlays: lt.plays, winner: lt.bomb ? null : lt.winner, bomb: lt.bomb, hideHand: types.has('roundEnd') });
      if (playEv) await this.animatePlayIn(playEv.seat);
      this.showWinner(lt);
      await sleep(lt.bomb ? 2600 : 2200);
      await this.animateCollect(lt);
      if (lt.bomb) { sfx.bomb(); this.ui.toast('Bombe! Den Stich bekommt niemand. ' + this.name(lt.next) + ' spielt aus.'); } else sfx.win();
    } else if (playEv && animate) {
      this.render(st, { noControls: true });
      await this.animatePlayIn(playEv.seat);
    }
    for (const e of st.events) this.eventToast(e, st);
    const autoSeat = this.autoMap.get(st);
    if (autoSeat !== undefined && autoSeat !== this.me) this.ui.toast('Zeit abgelaufen: Der Computer spielt für ' + st.players[autoSeat].name + '.');
    if (types.has('roundEnd')) this.ui.roundSummary(st);
    if (types.has('deal') && animate) {
      this.render(st, { noControls: true, hideHand: true });
      await this.animateDeal(st);
      this.el.hand.classList.add('deal-in');
      setTimeout(() => this.el.hand.classList.remove('deal-in'), 600);
    }
    this.render(st, { noControls: this.queue.length > 0 });
    if (types.has('gameOver')) this.ui.gameOver(st);
    if (animate) {
      const ms = types.has('trump') || types.has('werwolf') || types.has('vreveal') || types.has('hexe') || types.has('pass') ? 650 : types.has('bid') || types.has('predict') || types.has('return') ? 220 : 120;
      await sleep(ms);
    }
  }

  // Ansicht während der Stichanzeige: Stichzahl des Gewinners noch ohne diesen Stich; endete damit die Runde,
  // zeigen die Plätze noch die alte Runde (aus dem Punkteblock), nicht schon die neu gegebene.
  trickView(st, lt, roundEnded) {
    // Schatztruhe: der Stich zählt doppelt; Elster: der Stich gehört noch niemandem, solange sie entscheidet.
    const owner = lt.elster !== null && lt.elster !== undefined ? null : lt.winner;
    const dec = (arr) => arr.map((t, i) => (!lt.bomb && i === owner ? Math.max(0, t - (lt.count || 1)) : t));
    if (isExtreme(st)) {
      if (!roundEnded) return { ...st, won: dec(st.won) };
      const h = st.history[st.history.length - 1];
      if (!h) return st;
      return {
        ...st, round: h.round, dealer: h.dealer, phase: 'show', turn: null, won: dec(h.won), chips: h.chips, magician: h.magician,
        scores: h.totals.map((t, i) => t - h.points[i]), hands: st.hands.map(() => []), trick: { leader: lt.plays[0].seat, plays: lt.plays },
      };
    }
    if (!roundEnded) return { ...st, tricks: dec(st.tricks) };
    const h = st.history[st.history.length - 1];
    if (!h) return st;
    // phase 'show' wie bei Extreme: nach dem letzten Stich der Partie ist niemand mehr am Zug (turn null).
    return {
      ...st, round: h.round, dealer: h.dealer, phase: 'show', turn: null, bids: h.bidsBefore || h.bids, tricks: dec(h.tricks),
      scores: h.totals.map((t, i) => t - h.delta[i]), hands: st.hands.map(() => []), trumpCard: null, trumpSuit: h.trumpSuit,
      trick: { leader: lt.plays[0].seat, plays: lt.plays }, deck: st.deck,
    };
  }

  rememberTrick(lt, st) {
    this.lastTrickShown = { plays: lt.plays, winner: lt.bomb ? null : lt.winner, bomb: lt.bomb, names: st.players.map((p, i) => (i === this.me ? 'Du' : p.name)) };
    const b = document.getElementById('lastBtn');
    if (b) b.disabled = false;
  }

  showWinner(lt) {
    const txt = lt.bomb ? 'Bombe – den Stich bekommt niemand' : lt.winner === this.me ? 'Du gewinnst den Stich' : esc(this.name(lt.winner)) + ' gewinnt den Stich';
    this.el.status.innerHTML = `<div class="winmsg ${lt.bomb ? 'bomb' : ''}">${txt}</div>`;
    const seat = this.el.seats.querySelector(`.seat[data-seat="${lt.winner}"]`);
    if (seat && !lt.bomb) seat.classList.add('won');
    if (!lt.bomb && lt.winner === this.me) { const pill = this.el.mybar.querySelector('.pill'); if (pill) pill.classList.add('won'); }
  }

  eventToast(e, st) {
    const nm = (s) => this.name(s);
    if (isExtreme(st)) {
      if (e.e === 'play') { sfx.card(); return; }
      if (e.e === 'predict') sfx.chip();
      if (e.e === 'late') { if (st.opts.timer.mode === 'penalty') this.ui.toast((e.seat === this.me ? 'Du hattest' : nm(e.seat) + ' hatte') + ' zu lange: +' + e.n * st.opts.timer.pen + ' Strafpunkte.'); return; }
      const t = xEventText(e, st, this.me, nm);
      if (t) this.ui.toast(t, e.e === 'predict' ? 3400 : 2800);
      return;
    }
    switch (e.e) {
      case 'werwolf': sfx.magic(); this.ui.toast(e.seat === this.me ? 'Du hast den Werwolf: Er tauscht mit der Trumpfkarte. Bestimme Trumpf.' : nm(e.seat) + ' hat den Werwolf und tauscht ihn gegen die Trumpfkarte.'); break;
      case 'trump': this.ui.toast((e.seat === this.me ? 'Du wählst' : nm(e.seat) + ' wählt') + (e.suit ? ' Trumpf: ' + SUIT_NAMES[e.suit] : ' kein Trumpf')); break;
      case 'vreveal': sfx.magic(); this.ui.toast('Vampir auf Werwolf: neue Trumpfkarte ' + (e.card ? cardName(e.card) : '–')); break;
      case 'vcopy': this.ui.toast('Der Vampir wird zu ' + cardName(e.card)); break;
      case 'deal': if (st.blind && st.round === 1) this.ui.toast('Hellsehen: Du siehst die Karten der anderen, aber nicht deine eigene.', 4200); break;
      case 'play':
        if (e.copy) this.ui.toast(nm(e.seat) + (e.seat === this.me ? ' spielst' : ' spielt') + ' den Vampir: Er kopiert ' + cardName(e.copy));
        else sfx.card();
        break;
      case 'hexe': sfx.magic(); this.ui.toast(e.give === e.take ? nm(e.seat) + ' tauscht mit der Hexe nichts.' : nm(e.seat) + ' legt ' + cardName(e.give) + ' in den Stich und nimmt ' + cardName(e.take) + '.'); break;
      case 'pass': sfx.deal(st.players.length); this.ui.toast('Jongleur: Jeder hat eine Karte nach links gegeben.'); break;
      case 'wolke':
        if (st.opts.bid === 'secret' && e.seat !== this.me) this.ui.toast('Wolke: ' + nm(e.seat) + ' ändert die Ansage um ' + (e.d > 0 ? '+1' : '−1') + '.');
        else this.ui.toast('Wolke: ' + nm(e.seat) + (e.seat === this.me ? ' änderst' : ' ändert') + ' die Ansage auf ' + e.bid + '.');
        break;
      case 'bidsOpen': if (st.opts.bid === 'hidden') this.ui.toast('Alle haben angesagt: ' + st.players.map((p, i) => (i === this.me ? 'du' : p.name) + ' ' + e.bids[i]).join(', ') + '.', 4200); break;
      case 'late': if (st.opts.timer.mode === 'penalty') this.ui.toast((e.seat === this.me ? 'Du hattest' : nm(e.seat) + ' hatte') + ' zu lange: −' + e.n * st.opts.timer.pen + ' Punkte.'); break;
      case 'bid': sfx.chip(); break;
      case 'trick':
        for (const t of houseEventTexts(e, this.me, nm)) this.ui.toast(t, 3600);
        if (e.wolke) this.ui.toast('Wolke im Stich: ' + (e.elster !== null && e.elster !== undefined ? 'Wer ihn behält,' : nm(e.winner)) + (e.wolkeNow ? ' ändert jetzt die Ansage um 1.' : ' ändert am Rundenende die Ansage um 1.'));
        if (e.jongleur) this.ui.toast('Jongleur: Jeder gibt gleich eine Karte nach links.');
        break;
      case 'elster':
        if (e.take && this.lastTrickShown) this.lastTrickShown.taker = e.seat;
        for (const t of houseEventTexts(e, this.me, nm)) this.ui.toast(t, 3200);
        break;
      case 'dirigent': case 'oath':
        for (const t of houseEventTexts(e, this.me, nm)) this.ui.toast(t, 3200);
        break;
      default: break;
    }
  }

  // ---------- Geometrie ----------
  geom() {
    const r = this.el.felt.getBoundingClientRect();
    const portrait = r.height >= r.width * 0.9;
    return { w: r.width, h: r.height, portrait };
  }

  trickW() {
    if (!this.probe) {
      this.probe = document.createElement('div');
      this.probe.style.cssText = 'position:absolute;visibility:hidden;width:var(--tw);height:1px;left:0;top:0';
      this.el.felt.appendChild(this.probe);
    }
    return this.probe.offsetWidth || 48;
  }

  rel(seat, st) {
    const n = st.players.length;
    const me = this.me === null ? 0 : this.me;
    return (seat - me + n) % n;
  }

  layout(st) {
    const { w, h, portrait } = this.geom();
    const n = st.players.length;
    const key = [w, h, n].join('x');
    if (this.lay && this.lay.key === key) return this.lay;
    const bw = portrait ? 84 : 132;
    const bh = portrait ? 124 : 66;
    const tw = this.trickW();
    this.lay = { key, portrait, seats: placeSeats(n, portrait, w, h, bw, bh), slots: placeSlots(n, portrait, w, h, tw, tw * 1.4, bw, bh) };
    return this.lay;
  }

  seatPos(seat, st) { return this.layout(st).seats[this.rel(seat, st) - 1]; }

  slotPos(seat, st) { return this.layout(st).slots[this.rel(seat, st)]; }

  // ---------- Zeichnen ----------
  render(st, o = {}) {
    if (!st || !this.room || !this.room.game) return;
    const interactive = !o.noControls && !this.running && this.queue.length === 0;
    this.renderTop(st);
    this.renderDeck(st);
    this.renderSeats(st);
    this.renderCenter(o.centerPlays || st.trick.plays, st, o);
    this.renderMyBar(st);
    if (!o.quiet || !this.ask) this.renderHand(st, interactive, o.hideHand);
    this.renderPanel(st, interactive);
    this.renderStatus(st, interactive);
    if (interactive) this.notifyTurn(st);
    this.clockSetup(st, interactive);
  }

  renderTop(st) {
    const conn = this.room.pool ? this.room.pool.connectedCount() : 0;
    this.el.round.innerHTML = `<span class="conn-dot ${conn ? '' : 'bad'}" title="${conn ? 'verbunden' : 'keine Verbindung'}"></span> Runde <b>${st.round}</b>/${st.numRounds}`;
    let t;
    if (isExtreme(st)) t = glyphSVG('r') + '<span>Trumpf: <b>Rot</b> (immer)</span>';
    else if (st.phase === 'trump' || st.phase === 'vtrump') t = '<span>Trumpf wird gewählt …</span>';
    else if (st.trumpSuit) t = glyphSVG(st.trumpSuit) + '<span>Trumpf: <b>' + SUIT_NAMES[st.trumpSuit] + '</b></span>';
    else t = '<span>Kein Trumpf</span>';
    this.el.trump.innerHTML = t;
  }

  renderDeck(st) {
    const tc = st.trumpCard;
    const lay = this.layout(st);
    const { w, h, portrait } = this.geom();
    const first = lay.seats[0];
    const bh = portrait ? 124 : 66;
    const top = Math.min(Math.max(first.y + bh / 2 + 4, h * (portrait ? 0.44 : 0.5)), h * (portrait ? 0.62 : 0.6));
    this.el.deck.style.left = Math.max(8, w * 0.03) + 'px';
    this.el.deck.style.top = top + 'px';
    this.el.deck.classList.toggle('x', isExtreme(st));
    if (isExtreme(st)) { this.el.deck.innerHTML = supplyHTML(st.supply, st.magician === null && st.phase === 'predict'); return; }
    let farb = '';
    if (tc && st.trumpSuit && !(cardInfo(tc).type === 'num' && cardInfo(tc).suit === st.trumpSuit)) farb = `<div class="farb" style="background:${SUIT_COLOR[st.trumpSuit]}" title="Trumpffarbe">${glyphSVG(st.trumpSuit, 18).replace(SUIT_COLOR[st.trumpSuit], '#fff')}</div>`;
    const cap = st.phase === 'trump' || st.phase === 'vtrump' ? 'Trumpf wird gewählt' : st.trumpSuit ? 'Trumpf: ' + SUIT_NAMES[st.trumpSuit] : 'Kein Trumpf';
    const left = st.deck.length;
    this.el.deck.innerHTML = `<div class="stack" title="${left} Karten übrig">${(left ? [0, 1, 2] : []).map((i) => `<div class="card" style="top:${-i * 2}px;left:${-i * 1.5}px">${backSVG()}</div>`).join('')}</div>`
      + (tc ? `<div class="tcard">${cardEl(tc)}${farb}</div>` : '<div class="tcard none"></div>') + `<div class="tcap">${cap}</div>`;
  }

  // Sieht man die Ansage dieses Platzes? Verdeckt: erst wenn alle angesagt haben; geheim: erst am Rundenende.
  bidOpts(st, seat) {
    if (seat === this.me || st.phase === 'over') return {};
    if (st.opts.bid === 'hidden' && st.phase === 'bid') return { hidden: true };
    if (st.opts.bid === 'secret') return st.phase === 'bid' ? { hidden: true } : { secret: true };
    return {};
  }

  seatInfo(st, seat) {
    const p = st.players[seat];
    const tk = this.room.takeover;
    const online = p.bot || this.room.isOnline(p.id);
    const away = !p.bot && online && this.room.isAway && this.room.isAway(p.id);
    const robo = p.bot || !!tk[seat];
    // Computer: seine Stufe unter dem Namen (das Roboter-Zeichen sitzt am Bild). Vertretung: „Computer“.
    const sub = p.bot ? publicLevelName(levelOf(st, seat)) : robo ? 'Computer' : !online ? 'offline' : away ? 'nicht da' : '';
    return { p, online, robo, sub };
  }

  renderSeats(st) {
    const L = legal(st);
    const turnSeats = new Set(L.multi ? L.multi : L.seat === null ? [] : [L.seat]);
    const lay = this.layout(st);
    this.noteTakeovers(st);
    const fresh = this.freshTricks(st);
    let html = '';
    st.players.forEach((p, seat) => {
      if (seat === this.me) return;
      const pos = this.seatPos(seat, st);
      const info = this.seatInfo(st, seat);
      if (isExtreme(st)) { html += this.xSeatHTML(st, seat, pos, info, lay, turnSeats); return; }
      const m = slotModel(st.bids[seat], st.tricks[seat], this.bidOpts(st, seat));
      const cards = st.hands[seat].length;
      const dealer = seat === st.dealer;
      const fore = st.blind && cards ? `<div class="forehead" title="Karte von ${esc(p.name)}">${cardEl(st.hands[seat][0])}</div>` : '';
      const penTxt = this.penText(st, seat);
      html += `<div class="seat ${lay.portrait ? 'v' : 'h'} ${turnSeats.has(seat) ? 'turn' : ''} ${dealer ? 'dealer' : ''} ${info.robo ? 'robo' : ''}" data-seat="${seat}" style="left:${pos.x}px;top:${pos.y}px">
        ${dealer ? '<div class="plaque" title="Geber">Geber</div>' : ''}
        <div class="avatar ${info.online || info.robo ? '' : 'off'} ${fore ? 'has-fore' : ''}" style="background:${SEAT_COLORS[seat % 6]}">${fore ? '' : esc(initials(p.name))}${info.robo ? `<span class="robo" title="Computer">${ROBO}</span>` : ''}${cards ? `<span class="cnt" title="${cards} Karten">${cards}</span>` : ''}${fore}</div>
        <div class="nm">${esc(p.name)}</div>
        <div class="sc"><b class="${st.scores[seat] < 0 ? 'neg' : ''}">${num(st.scores[seat])}</b>${penTxt}${st.oath && st.oath[seat] ? OATH : ''}<span class="bl ${m.kind === 'slots' || m.kind === 'bar' || m.kind === 'zero' ? (m.over ? 'over' : m.empty === 0 ? 'hit' : '') : ''}">${m.kind === 'none' ? (st.phase === 'bid' && turnSeats.has(seat) ? '…' : '') : m.kind === 'secret' ? m.filled + ' Stich' + (m.filled === 1 ? '' : 'e') : m.label}</span></div>
        ${slotsHTML(m, fresh.has(seat) ? 'pop' : '')}<div class="tbar" data-tbar="${seat}" hidden><i></i></div>${info.sub ? `<div class="ribbon ${info.robo ? 'rb' : 'gone'}">${info.sub}</div>` : ''}</div>`;
    });
    this.el.seats.innerHTML = html;
  }

  // Laufender Zeitabzug dieser Runde (nur bei Punktabzug; bei Extreme Strafpunkte dazu).
  penText(st, seat) {
    const t = st.opts.timer;
    const x = st.pen && st.pen[seat];
    if (!(t && t.mode === 'penalty' && x)) return '';
    return isExtreme(st) ? `<span class="pen" title="Strafpunkte für Zugzeit">+${x * t.pen}</span>` : `<span class="pen" title="Zeitabzug">−${x * t.pen}</span>`;
  }

  // Extreme: Platz mit Strafpunkten, gewonnenen Stichen und Chips statt Ansage-Feldern.
  xSeatHTML(st, seat, pos, info, lay, turnSeats) {
    const p = st.players[seat];
    const cards = st.hands[seat].length;
    const dealer = seat === st.dealer;
    const mag = st.magician === seat;
    const waiting = st.phase === 'predict' && !st.predicted[seat];
    const won = st.won[seat];
    return `<div class="seat x ${lay.portrait ? 'v' : 'h'} ${turnSeats.has(seat) ? 'turn' : ''} ${dealer ? 'dealer' : ''} ${info.robo ? 'robo' : ''}" data-seat="${seat}" style="left:${pos.x}px;top:${pos.y}px">
        ${dealer ? '<div class="plaque" title="Geber">Geber</div>' : ''}
        <div class="avatar ${info.online || info.robo ? '' : 'off'}" style="background:${SEAT_COLORS[seat % 6]}">${esc(initials(p.name))}${info.robo ? `<span class="robo" title="Computer">${ROBO}</span>` : ''}${cards ? `<span class="cnt" title="${cards} Karten">${cards}</span>` : ''}</div>
        <div class="nm">${esc(p.name)}</div>
        <div class="sc"><b title="Strafpunkte">${st.scores[seat]}</b>${this.penText(st, seat)}<span class="bl">${waiting ? (turnSeats.has(seat) ? 'überlegt …' : 'noch offen') : won + ' Stich' + (won === 1 ? '' : 'e')}</span></div>
        ${chipsHTML(st.chips[seat], { magician: mag })}<div class="tbar" data-tbar="${seat}" hidden><i></i></div>${info.sub ? `<div class="ribbon ${info.robo ? 'rb' : 'gone'}">${info.sub}</div>` : ''}</div>`;
  }

  // Wechsel einer Computer-Vertretung als Hinweis melden.
  noteTakeovers(st) {
    const tk = this.room.takeover;
    const key = this.gameId;
    if (!this.tkSeen || this.tkSeen.key !== key) { this.tkSeen = { key, map: { ...tk } }; return; }
    const prev = this.tkSeen.map;
    for (let seat = 0; seat < st.players.length; seat++) {
      if (st.players[seat].bot || !!prev[seat] === !!tk[seat]) continue;
      const nm = seat === this.me ? 'dich' : st.players[seat].name;
      if (tk[seat]) this.ui.toast('Computer spielt jetzt für ' + nm + '.');
      else this.ui.toast(seat === this.me ? 'Du spielst wieder selbst.' : st.players[seat].name + ' spielt wieder selbst.');
    }
    this.tkSeen.map = { ...tk };
  }

  // Plätze, deren Stichzahl seit dem letzten Zeichnen gestiegen ist (für die kurze Animation).
  freshTricks(st) {
    const out = new Set();
    if (!st.tricks) return out;
    const prev = this.prevTricks;
    if (prev && prev.round === st.round && prev.gameId === this.gameId) st.tricks.forEach((t, i) => { if (t > prev.t[i]) out.add(i); });
    this.prevTricks = { round: st.round, gameId: this.gameId, t: st.tricks.slice() };
    return out;
  }

  renderCenter(plays, st, o) {
    let html = '';
    for (const p of plays) {
      const pos = this.slotPos(p.seat, st);
      const lbl = effLabel(p);
      html += `<div class="slot ${o.winner === p.seat ? 'win' : ''} ${o.bomb ? 'bombed' : ''} ${isSpecialCard(p.card) ? 'sp' : ''}" data-seat="${p.seat}" style="left:${pos.x}px;top:${pos.y}px">${cardEl(p.card)}${lbl ? `<span class="lbl">${esc(lbl)}</span>` : ''}</div>`;
    }
    this.el.center.innerHTML = html;
  }

  renderMyBar(st) {
    const me = this.me;
    if (me === null) { this.el.mybar.innerHTML = ''; return; }
    const L = legal(st);
    const myTurn = L.multi ? L.multi.includes(me) : L.seat === me;
    const info = this.seatInfo(st, me);
    if (isExtreme(st)) { this.xMyBar(st, me, myTurn, info); return; }
    const m = slotModel(st.bids[me], st.tricks[me]);
    const fresh = this.prevMine && this.prevMine.round === st.round && st.tricks[me] > this.prevMine.t;
    this.prevMine = { round: st.round, t: st.tricks[me] };
    const bl = m.kind === 'none' ? 'Ansage offen' : 'Stiche ' + m.label;
    this.el.mybar.innerHTML = `<div class="pill ${myTurn ? 'turn' : ''} ${info.robo ? 'robo' : ''}">
      <div class="avatar" style="background:${SEAT_COLORS[me % 6]}">${esc(initials(st.players[me].name))}${info.robo ? `<span class="robo" title="Computer">${ROBO}</span>` : ''}</div>
      <div class="mine"><div class="sc"><b class="${st.scores[me] < 0 ? 'neg' : ''}">${num(st.scores[me])}</b><span class="pk">Punkte</span>${this.penText(st, me)}${st.oath && st.oath[me] ? OATH : ''}<span class="bl ${m.over ? 'over' : m.kind !== 'none' && m.empty === 0 && m.kind !== 'hidden' ? 'hit' : ''}">${bl}</span></div>
      ${slotsHTML(m, 'big' + (fresh ? ' pop' : ''))}</div>
      ${me === st.dealer ? '<div class="plaque" title="Du gibst">Geber</div>' : ''}
      ${info.robo ? '<div class="robotag">Computer spielt für dich</div>' : ''}<div class="tbar mine" data-tbar="${me}" hidden><i></i></div></div>`;
  }

  xMyBar(st, me, myTurn, info) {
    const won = st.won[me];
    const open = st.phase === 'predict' && !st.predicted[me];
    this.el.mybar.innerHTML = `<div class="pill x ${myTurn ? 'turn' : ''} ${info.robo ? 'robo' : ''}">
      <div class="avatar" style="background:${SEAT_COLORS[me % 6]}">${esc(initials(st.players[me].name))}${info.robo ? `<span class="robo" title="Computer">${ROBO}</span>` : ''}</div>
      <div class="mine"><div class="sc"><b title="Strafpunkte">${st.scores[me]}</b><span class="pk">Strafpunkte</span>${this.penText(st, me)}<span class="bl">${open ? 'Vorhersage offen' : 'Stiche ' + won}</span></div>
      ${chipsHTML(st.chips[me], { magician: st.magician === me, big: true })}</div>
      ${me === st.dealer ? '<div class="plaque" title="Du gibst">Geber</div>' : ''}
      ${info.robo ? '<div class="robotag">Computer spielt für dich</div>' : ''}<div class="tbar mine" data-tbar="${me}" hidden><i></i></div></div>`;
  }

  // Reaktion als Sprechblase am Platz des Absenders (eigene über der eigenen Leiste).
  showSay(x) {
    const layer = document.getElementById('says');
    if (!layer || !this.shown) return;
    const anchor = x.seat === this.me ? this.el.mybar.querySelector('.pill') : this.el.seats.querySelector(`.seat[data-seat="${x.seat}"]`);
    if (!anchor) return;
    const f = this.el.felt.getBoundingClientRect();
    const r = anchor.getBoundingClientRect();
    const kind = bubbleKind(x.txt);
    const b = document.createElement('div');
    b.className = 'saybub ' + kind;
    b.dataset.seat = String(x.seat);
    b.textContent = x.txt;
    const up = r.top - f.top > 96;
    b.style.top = (up ? r.top - f.top - 6 : r.bottom - f.top + 6) + 'px';
    b.classList.add(up ? 'up' : 'down');
    const old = layer.querySelector(`.saybub[data-seat="${x.seat}"]`);
    if (old) old.remove();
    layer.appendChild(b);
    // Waagrecht am Platz ausrichten, aber ganz auf dem Tisch lassen; der Pfeil zeigt weiter auf den Platz.
    const half = b.offsetWidth / 2;
    const want = r.left + r.width / 2 - f.left;
    const cx = Math.max(half + 6, Math.min(f.width - half - 6, want));
    b.style.left = cx + 'px';
    b.style.setProperty('--ax', Math.round(Math.max(12 - half, Math.min(half - 12, want - cx))) + 'px');
    setTimeout(() => b.remove(), calm() ? bubbleMs(kind, x.txt) + 1000 : bubbleMs(kind, x.txt));
  }

  clearSays() { const layer = document.getElementById('says'); if (layer) layer.innerHTML = ''; }

  // Trainer-Tipp: nur wenn der Spielleiter ihn für dieses Gerät freigegeben hat.
  tipOn(st) { const me = this.me; return me !== null && !!st && st.phase !== 'over' && tipAllowed(st.opts, st.players[me] && st.players[me].id); }
  tipNow(dec) { return this.tip && dec && this.tip.key === this.gameId + ':' + dec.slot ? this.tip : null; }
  tipRow(st, dec) {
    if (!dec || !this.tipOn(st)) return '';
    const t = this.tipNow(dec);
    return `<div class="tiprow"><button type="button" class="tipbtn" data-tip>Tipp</button>${t ? `<span class="tiptxt">${esc(t.text)}</span>` : ''}</div>`;
  }
  askTip() {
    const st = this.shown;
    const dec = this.myDecision(st);
    if (!dec) return;
    let a;
    try { a = tipFor(st, this.me); } catch { this.ui.toast('Gerade gibt es keinen Tipp.'); return; }
    this.tip = { key: this.gameId + ':' + dec.slot, a, text: tipText(a, st, this.me, (s) => this.name(s)), target: tipTarget(a) };
    this.renderHand(st, true); this.renderPanel(st, true); this.renderStatus(st, true);
  }
  markTip(dec) {
    const t = this.tipNow(dec);
    if (!t || !t.target.sel) return;
    const b = this.el.panel.querySelector(t.target.sel);
    if (b) b.classList.add('tip');
  }

  myDecision(st) {
    const me = this.me;
    if (me === null || !st || st.phase === 'over') return null;
    const L = legal(st);
    const slot = slotFor(st, me);
    if (slot === null || this.submitted.has(this.gameId + ':' + slot)) return null;
    if (L.multi ? !L.multi.includes(me) : L.seat !== me) return null;
    return { L, slot, kind: L.phase };
  }

  send(a) {
    const d = this.myDecision(this.shown);
    if (!d) return;
    const t = this.timerCfg(this.shown);
    if (t && t.mode === 'penalty' && this.clock && this.clock.key === this.gameId + ':' + d.slot && this.clock.late) a = { ...a, late: this.clock.late };
    if (this.room.act(a)) {
      this.clock = null;
      this.submitted.add(this.gameId + ':' + d.slot);
      this.sel = null; this.ask = null; this.passSel = null; this.hexeGive = null; this.xdraft = null;
      this.render(this.shown, { quiet: true });
    }
  }

  renderHand(st, interactive, hide) {
    const me = this.me;
    const hand = me === null || hide ? [] : isExtreme(st) ? sortHand(st.hands[me], 'r', X_SUITS) : sortHand(st.hands[me], st.trumpSuit);
    const dec = interactive ? this.myDecision(st) : null;
    const legalSet = dec && dec.kind === 'play' ? new Set(dec.L.plays) : null;
    if (this.sel && !hand.includes(this.sel)) this.sel = null;
    const mark = (c) => (dec && dec.kind === 'pass' && this.passSel === c) || (dec && dec.kind === 'hexe' && this.hexeGive === c) || this.sel === c;
    const tip = this.tipNow(dec);
    const tipCard = tip ? tip.target.card : null;
    this.el.hand.innerHTML = hand.map((c) => (st.blind
      ? `<button type="button" class="card blind ${mark(c) ? 'sel' : ''}" data-card="${c}" aria-label="Deine verdeckte Karte">${backSVG()}</button>`
      : `<button type="button" class="card ${legalSet && !legalSet.has(c) ? 'dim' : ''} ${mark(c) ? 'sel' : ''} ${tipCard === c ? 'tip' : ''}" data-card="${c}" aria-label="${esc(cardName(c))}">${cardSVG(c)}</button>`)).join('');
    this.layoutHand();
    for (const b of this.el.hand.querySelectorAll('button.card')) this.bindCard(b);
  }

  layoutHand() {
    const cards = [...this.el.hand.children];
    const k = cards.length;
    const W = this.el.hand.clientWidth;
    const cw = cards[0] ? cards[0].offsetWidth : parseFloat(getComputedStyle(this.el.felt).getPropertyValue('--cw')) || 60;
    const ch = cw * 1.4;
    const rows = k > 11 && this.geom().portrait ? 2 : 1;
    const per = Math.ceil(k / rows);
    const handH = rows === 2 ? ch * 1.48 + 12 : ch + 12;
    this.el.felt.style.setProperty('--handH', handH + 'px');
    this.el.hand.style.height = handH + 'px';
    const off = handH + 6;
    const barH = this.el.mybar.offsetHeight || 50;
    this.el.mybar.style.bottom = off + 'px';
    this.el.status.style.bottom = (off + barH + 6) + 'px';
    this.el.panel.style.bottom = (off + barH + 8) + 'px';
    cards.forEach((el, idx) => {
      const row = rows === 2 ? (idx < per ? 0 : 1) : 0;
      const i = rows === 2 ? (row === 0 ? idx : idx - per) : idx;
      const cnt = rows === 2 ? (row === 0 ? per : k - per) : k;
      const step = cnt > 1 ? Math.min(cw * 0.68, (W - 16 - cw) / (cnt - 1)) : 0;
      const total = cw + step * (cnt - 1);
      const x0 = (W - total) / 2;
      const mid = (cnt - 1) / 2;
      const rot = (i - mid) * Math.min(3, 34 / Math.max(cnt, 1));
      const arc = rows === 2 && row === 0 ? 0 : Math.min(6, (i - mid) * (i - mid) * (cnt > 9 ? 0.2 : 0.8));
      const lift = el.classList.contains('sel') ? -22 : 0;
      const baseY = rows === 2 && row === 0 ? -(ch * 0.48) : 0;
      el.style.left = x0 + i * step + 'px';
      el.style.transform = `translateY(${baseY + arc + lift}px) rotate(${rot}deg)`;
      el.style.zIndex = String(row * 100 + i + (el.classList.contains('sel') ? 60 : 0));
    });
  }

  bindCard(b) {
    let timer = null; let long = false;
    const card = b.dataset.card;
    b.addEventListener('pointerdown', () => { long = false; if (b.classList.contains('blind')) return; timer = setTimeout(() => { long = true; this.ui.cardInfo(card); }, 480); });
    const cancel = () => clearTimeout(timer);
    b.addEventListener('pointerleave', cancel);
    b.addEventListener('pointercancel', cancel);
    b.addEventListener('pointerup', cancel);
    b.addEventListener('click', (e) => { e.preventDefault(); if (long) return; this.tap(card, b); });
  }

  tap(card, el) {
    const st = this.shown;
    const dec = this.myDecision(st);
    if (!dec || this.running || this.queue.length) return;
    if (dec.kind === 'play') {
      if (!dec.L.plays.includes(card)) {
        const lead = dec.L.plays.find((c) => cardInfo(c).type === 'num');
        if (isExtreme(st)) this.ui.toast(lead ? 'Du musst ' + SUIT_NAMES[cardInfo(lead).suit] + ' bedienen.' : 'Diese Karte geht gerade nicht.');
        else this.ui.toast(lead ? 'Du musst ' + SUIT_NAMES[cardInfo(lead).suit] + ' bedienen oder eine Sonderkarte spielen.' : 'Diese Karte geht gerade nicht.');
        return;
      }
      if (this.sel !== card) { this.sel = card; this.renderHand(st, true); this.renderStatus(st, true); return; }
      this.fromRect = el.getBoundingClientRect();
      const need = dec.L.needs && dec.L.needs[card];
      if (need) { this.ask = { card, need }; this.renderPanel(st, true); return; }
      this.send({ t: 'play', seat: this.me, card });
    } else if (dec.kind === 'pass') {
      this.passSel = card; this.renderHand(st, true); this.renderPanel(st, true);
    } else if (dec.kind === 'hexe') {
      this.hexeGive = card; this.renderHand(st, true); this.renderPanel(st, true);
    }
  }

  suitButtons(attr) {
    return `<div class="suits">${SUITS.map((s) => `<button type="button" ${attr}="${s}" style="background:${SUIT_COLOR[s]}">${glyphSVG(s, 26).replace(SUIT_COLOR[s], '#fff')}<span>${SUIT_NAMES[s]}</span></button>`).join('')}</div>`;
  }

  renderPanel(st, interactive) {
    const P = this.el.panel;
    const dec = interactive ? this.myDecision(st) : null;
    if (!dec) { P.hidden = true; P.innerHTML = ''; this.ask = null; return; }
    const me = this.me;
    if (isExtreme(st)) { this.xPanel(st, dec, P); return; }
    let html = '';
    const tcName = st.trumpCard ? cardName(st.trumpCard) : '';
    switch (dec.kind) {
      case 'bid': {
        const { max, forbidden } = dec.L.bid;
        const k = st.handSize;
        const sim = st.opts.bid === 'hidden' || st.opts.bid === 'secret';
        const sum = st.bids.reduce((a, b) => a + (b ?? 0), 0);
        const info = sim
          ? (st.opts.bid === 'hidden' ? 'Alle sagen gleichzeitig an. Die anderen sehen deine Ansage, sobald alle angesagt haben.' : 'Alle sagen gleichzeitig an. Die Ansagen bleiben bis zum Ende der Runde geheim.')
          : 'Bisher angesagt: ' + sum + '.';
        html = `<h3>Deine Ansage</h3><p>Wie viele Stiche machst du? Runde ${st.round}: ${k} Karte${k === 1 ? '' : 'n'}. ${info}</p>
          ${st.blind ? '<p class="hint">Hellsehen: Deine eigene Karte siehst du nicht, die der anderen schon.</p>' : ''}
          ${max > k ? `<p class="hint">Mit der Schatztruhe sind bis zu ${max} Stiche möglich.</p>` : ''}
          <div class="nums">${Array.from({ length: max + 1 }, (_, n) => `<button type="button" data-bid="${n}" ${n === forbidden ? 'disabled' : ''}>${n}</button>`).join('')}</div>
          ${forbidden !== null ? `<p class="hint">±1-Regel: ${forbidden} geht nicht, sonst ginge die Summe genau auf.</p>` : ''}`;
        break;
      }
      case 'trump': {
        const wer = st.trumpCard === 'WER';
        html = `<h3>Du bestimmst Trumpf</h3><p>${wer ? 'Du hattest den Werwolf und hast ihn gegen die Trumpfkarte getauscht.' : 'Die Trumpfkarte ist ' + (tcName === 'Zauberer' ? 'ein Zauberer' : 'der ' + tcName) + '.'}</p>
          ${this.suitButtons('data-trump')}${dec.L.allowNone ? '<div class="choice"><button type="button" class="wide" data-trump="none">Kein Trumpf</button></div>' : ''}`;
        break;
      }
      case 'vtrump':
        html = `<h3>Vampir: neuer Trumpf</h3><p>Aufgedeckt wurde ${tcName}. Du bestimmst die Trumpffarbe.</p>${this.suitButtons('data-vtrump')}`;
        break;
      case 'vcopy': {
        const entry = st.trick.plays[st.trick.plays.length - 1];
        html = `<h3>Vampir wird ${cardName(entry.copy)}</h3>` + (dec.L.need === 'suit' ? `<p>In welcher Farbe zählt er?</p>${this.suitButtons('data-vcopy')}` : `<p>Zauberer oder Narr?</p><div class="choice"><button type="button" data-vmode="wiz">Zauberer</button><button type="button" data-vmode="narr">Narr</button></div>`);
        break;
      }
      case 'pass': {
        const left = st.players[(me + 1) % st.players.length].name;
        html = `<h3>Jongleur</h3><p>Tippe die Karte an, die du an ${esc(left)} weitergibst.</p><div class="choice"><button type="button" class="wide" data-pass ${this.passSel ? '' : 'disabled'}>${this.passSel ? esc(cardName(this.passSel)) + ' weitergeben' : 'Karte wählen'}</button></div>`;
        break;
      }
      case 'hexe': {
        if (!this.hexeGive) { html = '<h3>Hexe</h3><p>Tippe die Handkarte an, die du in den Stich legst. Danach nimmst du dir eine andere Karte aus dem Stich.</p>'; break; }
        html = `<h3>Hexe</h3><p>Du legst ${esc(cardName(this.hexeGive))} hinein. Welche Karte nimmst du dir aus dem Stich?</p>
          <div class="pick">${dec.L.take.map((c) => `<button type="button" data-take="${c}" aria-label="${esc(cardName(c))}">${cardEl(c)}</button>`).join('')}</div>
          <div class="choice"><button type="button" class="wide" data-hexback>Andere Handkarte wählen</button></div>`;
        break;
      }
      case 'wolke': {
        const b = st.bids[me];
        const now = !!(st.pending && st.pending.wolkeQueue);
        const left = st.hands[me].length;
        html = now
          ? `<h3>Wolke</h3><p>Du hast den Stich mit der Wolke gewonnen und musst deine Ansage jetzt um 1 ändern. Bisher ${st.tricks[me]} Stich${st.tricks[me] === 1 ? '' : 'e'}, noch ${left} Karte${left === 1 ? '' : 'n'} auf der Hand.</p><div class="choice">${dec.L.wolke.map((d) => `<button type="button" data-wolke="${d}">Ansage auf ${b + d}</button>`).join('')}</div>`
          : `<h3>Wolke</h3><p>Du musst deine Ansage um 1 ändern. Du hast ${st.tricks[me]} Stich${st.tricks[me] === 1 ? '' : 'e'} gemacht.</p><div class="choice">${dec.L.wolke.map((d) => `<button type="button" data-wolke="${d}">Ansage auf ${b + d}${b + d === st.tricks[me] ? ' ✓' : ''}</button>`).join('')}</div>`;
        break;
      }
      case 'elster': html = elsterPanelHTML(st, me, dec.L, (s) => this.name(s)); break;
      case 'dirigent': html = dirigentPanelHTML(st, me, dec.L, (s) => this.name(s)); break;
      case 'play':
        if (!this.ask) { P.hidden = true; P.innerHTML = ''; return; }
        if (this.ask.need === 'suit') {
          html = `<h3>${esc(suitAskTitle(this.ask.card, st))}</h3><p>In welcher Farbe zählt die Karte?</p>${this.suitButtons('data-psuit')}`;
        } else {
          html = `<h3>${cardInfo(this.ask.card).type === 'vam' ? 'Vampir (Gestaltenwandler)' : 'Gestaltenwandler'}</h3><p>Soll er als Zauberer oder als Narr zählen?</p><div class="choice"><button type="button" data-pmode="wiz">Zauberer</button><button type="button" data-pmode="narr">Narr</button></div>`;
        }
        html += '<div class="choice"><button type="button" class="wide" data-cancel>Abbrechen</button></div>';
        break;
      default: break;
    }
    if (html) html += this.tipRow(st, dec);
    P.innerHTML = html;
    P.hidden = !html;
    const on = (sel, fn) => P.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
    on('[data-tip]', () => this.askTip());
    this.markTip(dec);
    on('[data-bid]', (b) => this.send({ t: 'bid', seat: me, n: Number(b.dataset.bid) }));
    on('[data-trump]', (b) => this.send({ t: 'trump', seat: me, suit: b.dataset.trump === 'none' ? null : b.dataset.trump }));
    on('[data-vtrump]', (b) => this.send({ t: 'vtrump', seat: me, suit: b.dataset.vtrump }));
    on('[data-vcopy]', (b) => this.send({ t: 'vcopy', seat: me, suit: b.dataset.vcopy }));
    on('[data-vmode]', (b) => this.send({ t: 'vcopy', seat: me, mode: b.dataset.vmode }));
    on('[data-pass]', () => this.passSel && this.send({ t: 'pass', seat: me, card: this.passSel }));
    on('[data-take]', (b) => this.send({ t: 'hexe', seat: me, give: this.hexeGive, take: b.dataset.take }));
    on('[data-hexback]', () => { this.hexeGive = null; this.renderHand(st, true); this.renderPanel(st, true); });
    on('[data-wolke]', (b) => this.send({ t: 'wolke', seat: me, d: Number(b.dataset.wolke) }));
    on('[data-elster]', (b) => this.send({ t: 'elster', seat: me, take: b.dataset.elster === '1' }));
    on('[data-lead]', (b) => this.send({ t: 'dirigent', seat: me, lead: Number(b.dataset.lead) }));
    on('[data-psuit]', (b) => this.send({ t: 'play', seat: me, card: this.ask.card, suit: b.dataset.psuit }));
    on('[data-pmode]', (b) => this.send({ t: 'play', seat: me, card: this.ask.card, mode: b.dataset.pmode }));
    on('[data-cancel]', () => { this.ask = null; this.sel = null; this.renderHand(st, true); this.renderPanel(st, true); });
  }

  // Extreme: Vorhersage (Chips wählen, nehmen, Magier) und Rückgabe-Wahl.
  xPanel(st, dec, P) {
    const me = this.me;
    if (dec.kind === 'predict') {
      const draft = this.xdraft && this.xdraft.key === this.gameId + ':' + dec.slot ? this.xdraft.d : EMPTY_DRAFT;
      const set = (d) => { this.xdraft = { key: this.gameId + ':' + dec.slot, d }; this.xPanel(st, dec, P); };
      P.innerHTML = predictPanelHTML(st, me, draft, dec.L, (i) => (i === me ? 'Du' : st.players[i].name));
      P.hidden = false;
      const on = (sel, fn) => P.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
      on('[data-xplus]', (b) => set(addChip(dec.L, st, me, draft, b.dataset.xplus)));
      on('[data-xminus]', (b) => set(removeChip(draft, b.dataset.xminus)));
      on('[data-xfrom]', (b) => { const [c, v] = b.dataset.xfrom.split(':'); set(addChip(dec.L, st, me, draft, c, Number(v))); });
      on('[data-xmage]', () => this.send({ t: 'predict', seat: me, magician: true }));
      on('[data-xsend]', () => this.send(draftAction(me, draft)));
      this.xTip(st, dec, P);
      return;
    }
    if (dec.kind === 'return') {
      P.innerHTML = returnPanelHTML(dec.L.options);
      P.hidden = false;
      P.querySelectorAll('[data-xret]').forEach((b) => b.addEventListener('click', () => this.send({ t: 'return', seat: me, chip: b.dataset.xret })));
      this.xTip(st, dec, P);
      return;
    }
    P.hidden = true; P.innerHTML = '';
  }

  xTip(st, dec, P) {
    const row = this.tipRow(st, dec);
    if (!row) return;
    P.insertAdjacentHTML('beforeend', row);
    const b = P.querySelector('[data-tip]');
    if (b) b.addEventListener('click', () => this.askTip());
    this.markTip(dec);
  }

  renderStatus(st, interactive) {
    const L = legal(st);
    const me = this.me;
    const dec = interactive ? this.myDecision(st) : null;
    let txt = '';
    let tkBtn = '';
    if (st.phase === 'over') txt = 'Spiel vorbei';
    else if (dec) {
      if (dec.kind === 'predict') txt = 'Du sagst vorher';
      else if (dec.kind === 'play') txt = this.sel ? 'Nochmal tippen zum Ausspielen' : (st.trick.plays.length ? 'Du bist dran' : 'Du spielst aus');
    } else {
      const waiting = L.multi ? L.multi.filter((s) => s !== me) : L.seat === null || L.seat === me ? [] : [L.seat];
      const names = waiting.map((s) => st.players[s].name);
      const one = names[0] ? esc(names[0]) : '';
      switch (st.phase) {
        case 'bid': txt = L.multi ? (names.length ? 'Warte auf ' + names.map(esc).join(', ') + ' …' : '') : one ? one + ' sagt an …' : ''; break;
        case 'trump': txt = one + ' bestimmt Trumpf …'; break;
        case 'vtrump': case 'vcopy': txt = one + ' entscheidet über den Vampir …'; break;
        case 'pass': txt = names.length ? 'Warte auf ' + names.map(esc).join(', ') + ' …' : ''; break;
        case 'hexe': txt = one + ' tauscht mit der Hexe …'; break;
        case 'wolke': txt = one + ' ändert die Ansage …'; break;
        case 'elster': case 'dirigent': txt = waitingText(st.phase, one); break;
        case 'predict': txt = one ? one + ' sagt vorher …' : ''; break;
        case 'return': txt = one ? one + ' gibt einen Chip zurück …' : ''; break;
        default: txt = one ? one + ' ist dran' : ''; break;
      }
      // Ultra rechnet bis zu 3 Sekunden: sagen, dass er nachdenkt.
      const w0 = waiting.length === 1 ? waiting[0] : null;
      if (w0 !== null && ['bid', 'play', 'predict', 'return'].includes(st.phase) && isThinker(levelOf(st, w0))
        && (st.players[w0].bot || this.room.takeover[w0])) txt = one + ' denkt nach …';
      const tk = this.room.takeover;
      const gone = (s) => !st.players[s].bot && !tk[s] && (!this.room.isOnline(st.players[s].id) || this.room.isAway(st.players[s].id));
      const off = waiting.filter(gone);
      if (off.length && interactive) {
        const s = off[0];
        tkBtn = `<div class="tk"><button type="button" class="btn small" data-tk="${s}">Computer spielt für ${esc(st.players[s].name)}</button></div>`;
        txt = esc(st.players[s].name) + (this.room.isOnline(st.players[s].id) ? ' ist gerade nicht in der App.' : ' ist offline.');
      }
      // Nur das Gerät des Spielleiters kennt alle Karten: Ist es weg, pausiert die Partie.
      if (this.room.hostGone && interactive) {
        tkBtn = '';
        const h = this.room.match.roster.find((p) => p.id === this.room.match.host);
        txt = `Pause: ${esc(h ? h.name : 'Der Spielleiter')} leitet das Spiel und ist gerade nicht da.`;
      }
    }
    if (dec && dec.kind === 'play' && !this.ask) { const row = this.tipRow(st, dec); if (row) tkBtn += `<div class="tk">${row}</div>`; }
    this.el.status.innerHTML = `<div>${txt}</div>${tkBtn}`;
    const b = this.el.status.querySelector('[data-tk]');
    if (b) b.addEventListener('click', () => this.room.setTakeover(Number(b.dataset.tk), true));
    const tb = this.el.status.querySelector('[data-tip]');
    if (tb) tb.addEventListener('click', () => this.askTip());
  }

  notifyTurn(st) {
    const dec = this.myDecision(st);
    if (!dec) return;
    const key = this.gameId + ':' + dec.slot;
    if (this.notified === key) return;
    this.notified = key;
    // Selbst geöffnete Blätter (Menü, Punkteblock …) schließen, damit man den Tisch sieht.
    if (this.ui.returnToTable) this.ui.returnToTable();
    sfx.turn();
    if (navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } }
  }

  // ---------- Zugzeit ----------
  timerCfg(st) { const t = st && st.opts && st.opts.timer; return t && t.sec ? t : null; }

  // Startet die eigene Uhr, sobald ich wirklich handeln kann (nach den Animationen).
  clockSetup(st, interactive) {
    if (!this.timerCfg(st) || st.phase === 'over') { this.clock = null; return; }
    if (!this.tickTimer) this.tickTimer = setInterval(() => this.tick(), 250);
    if (!interactive) return;
    const dec = this.myDecision(st);
    const tk = this.room.takeover;
    if (!dec || (this.me !== null && tk[this.me])) { this.clock = null; return; }
    const key = this.gameId + ':' + dec.slot;
    if (!this.clock || this.clock.key !== key) this.clock = { key, start: performance.now(), late: 0 };
  }

  tick() {
    const st = this.shown;
    const t = this.timerCfg(st);
    if (!t || !this.room || !this.room.game || st.phase === 'over') { this.bars({}); return; }
    const total = t.sec * 1000 * (this.timerScale || 1);
    const shown = {};
    if (this.clock && !this.running && !this.queue.length) {
      const dec = this.myDecision(st);
      if (!dec || this.clock.key !== this.gameId + ':' + dec.slot) this.clock = null;
      else {
        const el = performance.now() - this.clock.start;
        if (el >= total) this.expire(st, t);
        else shown[this.me] = 1 - el / total;
      }
    }
    const tk = this.room.takeover;
    for (const p of this.room.pendingTurns ? this.room.pendingTurns() : []) {
      if (p.seat === this.me || st.players[p.seat].bot || tk[p.seat]) continue;
      shown[p.seat] = Math.max(0, Math.min(1, 1 - (Date.now() - p.since) / total));
    }
    this.bars(shown);
  }

  bars(map) {
    for (const el of this.el.felt.querySelectorAll('[data-tbar]')) {
      const f = map[Number(el.dataset.tbar)];
      el.hidden = f === undefined;
      if (f !== undefined) { el.firstElementChild.style.width = (f * 100).toFixed(1) + '%'; el.classList.toggle('low', f < 0.25); }
    }
  }

  // Zeit abgelaufen: Computer spielt, oder Punktabzug und neue Runde der Uhr (nach 3 Mal spielt der Computer).
  expire(st, t) {
    if (t.mode === 'penalty') {
      this.clock.late++;
      this.clock.start = performance.now();
      sfx.turn();
      if (this.clock.late < 3) { this.ui.toast('Zeit abgelaufen: −' + t.pen + ' Punkte. Die Zeit läuft neu.'); return; }
      this.ui.toast('Zum dritten Mal zu lange: Der Computer spielt diesen Zug.');
    } else {
      this.ui.toast('Zeit abgelaufen: Der Computer spielt diesen Zug für dich.');
    }
    let a;
    try { a = quickAction(st, this.me); } catch { return; }
    this.sel = null; this.ask = null; this.passSel = null; this.hexeGive = null;
    this.send({ ...a, auto: true });
  }

  // ---------- Animationen ----------
  rectOfSeat(seat) {
    if (seat === this.me) {
      const r = this.el.mybar.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    const el = this.el.seats.querySelector(`[data-seat="${seat}"] .avatar`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  async animatePlayIn(seat) {
    const slot = this.el.center.querySelector(`.slot[data-seat="${seat}"] .card`);
    if (!slot || !slot.animate) return;
    const to = slot.getBoundingClientRect();
    let from = seat === this.me && this.fromRect ? { x: this.fromRect.left + this.fromRect.width / 2, y: this.fromRect.top + this.fromRect.height / 2 } : this.rectOfSeat(seat);
    this.fromRect = null;
    if (!from) return;
    const dx = from.x - (to.left + to.width / 2);
    const dy = from.y - (to.top + to.height / 2);
    await slot.animate([{ transform: `translate(${dx}px, ${dy}px) scale(.55) rotate(-12deg)`, opacity: 0.5 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' }).finished.catch(() => {});
    this.sparkle(seat);
  }

  // Funken bei Zauberer und Drache – nur im Kerzenlicht und ohne reduzierte Bewegung.
  sparkle(seat) {
    if (calm() || !document.body.classList.contains('theme-kerze')) return;
    const slot = this.el.center.querySelector(`.slot[data-seat="${seat}"]`);
    const card = slot && slot.querySelector('.card');
    const kind = card && sparkKind(card.dataset.card);
    if (!kind) return;
    const box = document.createElement('div');
    box.className = 'sparks';
    box.style.left = slot.style.left; box.style.top = slot.style.top;
    box.innerHTML = sparkParticles(kind).map((p) => `<i style="--dx:${p.dx}px;--dy:${p.dy}px;--d:${p.delay}ms;--s:${p.size}px;--c:${p.color}"></i>`).join('');
    this.el.felt.appendChild(box);
    setTimeout(() => box.remove(), 1300);
  }

  // Stichkarten drehen sich um und wandern verdeckt in die Ansage-Zeile des Gewinners.
  async animateCollect(lt) {
    const slots = [...this.el.center.querySelectorAll('.slot')];
    if (!slots.length || !slots[0].animate || calm()) { this.el.center.innerHTML = ''; return; }
    if (lt.bomb) {
      await Promise.all(slots.map((el) => el.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(.2) rotate(40deg)', opacity: 0 }], { duration: 420, fill: 'forwards' }).finished.catch(() => {})));
      this.el.center.innerHTML = '';
      return;
    }
    const tgtEl = lt.winner === this.me ? this.el.mybar.querySelector('.slots') || this.el.mybar : this.el.seats.querySelector(`.seat[data-seat="${lt.winner}"] .slots`) || this.el.seats.querySelector(`.seat[data-seat="${lt.winner}"]`);
    const tr = tgtEl ? tgtEl.getBoundingClientRect() : null;
    const target = tr ? { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 } : this.rectOfSeat(lt.winner);
    // umdrehen
    await Promise.all(slots.map((el) => el.animate([{ transform: 'translate(-50%,-50%) scaleX(1)' }, { transform: 'translate(-50%,-50%) scaleX(0)' }], { duration: 130, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})));
    for (const el of slots) { const c = el.querySelector('.card'); if (c) c.innerHTML = backSVG(); const l = el.querySelector('.lbl'); if (l) l.remove(); el.classList.remove('win'); }
    await Promise.all(slots.map((el) => el.animate([{ transform: 'translate(-50%,-50%) scaleX(0)' }, { transform: 'translate(-50%,-50%) scaleX(1)' }], { duration: 130, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {})));
    if (!target) { this.el.center.innerHTML = ''; return; }
    await Promise.all(slots.map((el, i) => {
      const r = el.getBoundingClientRect();
      const dx = target.x - (r.left + r.width / 2);
      const dy = target.y - (r.top + r.height / 2);
      return el.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.22) rotate(${(i % 2 ? 1 : -1) * 8}deg)`, opacity: 0.35 }], { duration: 460, delay: i * 40, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).finished.catch(() => {});
    }));
    this.el.center.innerHTML = '';
  }

  // Extreme: alle Karten werden gegeben, es gibt keinen Stapel; die Karten fliegen vom Geber reihum.
  async animateDealX(st, fr) {
    const n = st.players.length;
    const src = this.rectOfSeat(st.dealer) || { x: fr.left + fr.width / 2, y: fr.top + fr.height * 0.45 };
    const each = st.hands.reduce((m, h) => Math.max(m, h.length), 0);
    const seq = dealSequence(st.dealer, n, each);
    const step = Math.min(110, 2200 / seq.length);
    const w = parseFloat(getComputedStyle(this.el.felt).getPropertyValue('--dw')) || 40;
    sfx.deal(Math.min(seq.length, 18));
    const handR = this.el.hand.getBoundingClientRect();
    await Promise.all(seq.map((seat, i) => {
      const t = seat === this.me ? { x: handR.left + handR.width / 2 + ((i % 5) - 2) * 14, y: handR.top + handR.height / 2 } : (this.rectOfSeat(seat) || { x: fr.left + fr.width / 2, y: fr.top + 60 });
      const el = document.createElement('div');
      el.className = 'card';
      el.style.width = w + 'px';
      el.style.opacity = '0';
      el.innerHTML = backSVG();
      this.el.fly.appendChild(el);
      const rot = ((i * 37) % 30) - 15;
      return el.animate([
        { transform: `translate(${src.x - fr.left - w / 2}px, ${src.y - fr.top - w * 0.7}px)`, opacity: 1 },
        { transform: `translate(${t.x - fr.left - w / 2}px, ${t.y - fr.top - w * 0.7}px) rotate(${rot}deg) scale(.8)`, opacity: 0.15 },
      ], { duration: 340, delay: i * step, easing: 'cubic-bezier(.25,.7,.3,1)', fill: 'forwards' }).finished.catch(() => {}).then(() => el.remove());
    }));
  }

  async animateDeal(st) {
    const deckEl = this.el.deck;
    if (!deckEl.animate || calm()) return;
    const fr = this.el.fly.getBoundingClientRect();
    const stackEl = deckEl.querySelector('.stack');
    if (!stackEl) { await this.animateDealX(st, fr); return; }
    const d0 = stackEl.getBoundingClientRect();
    const seatC = this.rectOfSeat(st.dealer) || { x: d0.left + d0.width / 2, y: d0.top + d0.height / 2 };
    // Stapel liegt vor dem Geber (etwas zur Tischmitte hin), nicht auf seinem Feld
    const mid = { x: fr.left + fr.width / 2, y: fr.top + fr.height * 0.45 };
    const src = { x: seatC.x + (mid.x - seatC.x) * 0.34, y: seatC.y + (mid.y - seatC.y) * 0.34 };
    const n = st.players.length;
    const each = st.hands.reduce((m, h) => Math.max(m, h.length), 0) || st.round;
    const seq = dealSequence(st.dealer, n, each);
    const step = Math.min(110, 2200 / seq.length);
    const w = d0.width;
    const dx = src.x - (d0.left + w / 2);
    const dy = src.y - (d0.top + d0.height / 2);
    const tcard = deckEl.querySelector('.tcard');
    const cap = deckEl.querySelector('.tcap');
    if (tcard) tcard.style.visibility = 'hidden';
    if (cap) cap.style.visibility = 'hidden';
    // Stapel wandert zum Geber
    await deckEl.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(1.15)` }], { duration: 320, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {});
    sfx.deal(Math.min(seq.length, 18));
    const handR = this.el.hand.getBoundingClientRect();
    const jobs = seq.map((seat, i) => {
      const t = seat === this.me ? { x: handR.left + handR.width / 2 + ((i % 5) - 2) * 14, y: handR.top + handR.height / 2 } : (this.rectOfSeat(seat) || { x: fr.left + fr.width / 2, y: fr.top + 60 });
      const el = document.createElement('div');
      el.className = 'card';
      el.style.width = w + 'px';
      el.style.opacity = '0';
      el.innerHTML = backSVG();
      this.el.fly.appendChild(el);
      const x0 = src.x - fr.left - w / 2; const y0 = src.y - fr.top - w * 0.7;
      const x1 = t.x - fr.left - w / 2; const y1 = t.y - fr.top - w * 0.7;
      const rot = ((i * 37) % 30) - 15;
      return el.animate([
        { transform: `translate(${x0}px, ${y0}px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${x1}px, ${y1}px) rotate(${rot}deg) scale(.8)`, opacity: 0.15 },
      ], { duration: 340, delay: i * step, easing: 'cubic-bezier(.25,.7,.3,1)', fill: 'forwards' }).finished.catch(() => {}).then(() => el.remove());
    });
    await Promise.all(jobs);
    // Stapel zurück, Trumpfkarte aufdecken
    await deckEl.animate([{ transform: `translate(${dx}px, ${dy}px) scale(1.15)` }, { transform: 'none' }], { duration: 300, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
    deckEl.getAnimations().forEach((a) => a.cancel());
    if (cap) cap.style.visibility = '';
    if (tcard) {
      tcard.style.visibility = '';
      await tcard.animate([{ transform: 'rotateY(90deg) scale(1.2)' }, { transform: 'rotateY(0deg) scale(1)' }], { duration: 380, easing: 'ease-out' }).finished.catch(() => {});
    }
  }
}
