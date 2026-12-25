// Der Tisch: zeichnet den Stand vom Spielleiter und meldet Wünsche an ihn.
import { AREAS, N, NEXT, ZONES, LANES } from './plan.js';
import { areasOf, weakOf, zoneDone, progress } from './auftrag.js';
import { whyNot, reach, canMove, areasOfSeat, countOf, flagsOf, income, zonesOf, foggy, byHand, START_MAX, HELP, SWAP, HOLD, mustHold } from './engine.js';
import { Welt, Mini } from './welt.js';
import { INK, side, flagSVG } from './farben.js';
import { esc, eventText, lossText, winText, whyText, rulesHTML, taskName, taskText, taskShort, taskState, nameAt, areaName, the, off, near, CARD_TEXT } from './text.js';
import { nameOf } from '../names.js';
import { askRoll, throwDice, dieSVG } from '../ui/dice.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';

const ICON = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.500h16M3 11h16M3 16.500h16" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>';
const WORLD = '<svg viewBox="0 0 22 22" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7.500V2h5.500M14.500 2H20v5.500M20 14.500V20h-5.500M7.500 20H2v-5.500"/></g></svg>';
const DECK = '<svg viewBox="0 0 34 30" aria-hidden="true"><g fill="#fff" stroke="#0c2c47" stroke-width="2.200" stroke-linejoin="round"><rect x="4" y="5" width="16" height="22" rx="3" transform="rotate(-10 12 16)"/><rect x="12" y="4" width="16" height="22" rx="3" transform="rotate(7 20 15)"/></g></svg>';
const CLOSE = '<div class="le-eb"><button type="button" class="le-b" data-ui="close">Schließen</button></div>';
const LEVEL = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };
const DOING = { setz: 'verteilt Fähnchen', angriff: 'greift an', abwehr: 'greift an', zieh: 'zieht nach', umzug: 'verschiebt' };
const MINE = { start: 'Fähnchen aufstellen', setz: 'Dein Zug: verteilen', angriff: 'Dein Zug: angreifen', abwehr: 'Du wirst angegriffen', zieh: 'Dein Zug: nachziehen', umzug: 'Dein Zug: verschieben', karte: 'Dein Zug: Karte spielen' };
const REST_MS = 1000; // So lange muss das Handy nach einem Wurf ruhig sein, bevor Schütteln wieder zählt.
const THROW_MS = 700;
const keyOf = (v) => [v.phase, v.turn, v.round, v.games.reduce((a, b) => a + b, 0)].join();
const PARTS = ['acts', 'sub', 'warn', 'chips', 'task', 'top', 'say', 'go', 'btns', 'time', 'cards', 'end', 'lay'];

export class Table {
  constructor(root, ctx) {
    this.root = root; this.ctx = ctx; this.session = null;
    this.v = null; this.seen = 0; this.log = []; this.html = {}; this.timers = new Set(); this.lost = false;
    this.hold = null; // Fähnchen vor dem Wurf, solange die Würfel noch rollen
    this.fight = null; // der Kampf, der gerade zu sehen ist: Wurf aus dem Verlauf, dazu rolling
    this.wait = false; // eigener Zug ist unterwegs
    this.rest = 0; this.tapped = 0; this.ask = null; this.news = ''; this.info = null;
    this.clear();
    root.innerHTML = `<div class="le">
      <header class="le-h"><button type="button" class="le-i" data-ui="menu" aria-label="Menü">${ICON}</button><div class="le-n"><h1>${esc(nameOf('laender'))}</h1><p class="le-sub"></p></div><button type="button" class="le-i" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="le-chips"></div>
      <div class="le-mini"></div>
      <div class="le-map"><div class="le-w"></div><p class="le-warn" role="status" hidden></p><button type="button" class="le-i le-world" data-ui="world" aria-label="Ganze Karte zeigen" hidden>${WORLD}</button><button type="button" class="le-cards" data-ui="cards" hidden></button></div>
      <button type="button" class="le-task" data-ui="task"></button>
      <div class="le-p"><div class="le-top"></div><div class="le-say" aria-live="polite"></div><div class="le-acts"><div class="le-go"></div><div class="le-btns"></div><div class="le-time"></div></div></div>
      <div class="le-end" hidden></div>
      <div class="le-lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of PARTS) this[k + 'El'] = this.el.querySelector('.le-' + k);
    this.worldEl = this.el.querySelector('.le-world');
    this.mini = new Mini(this.el.querySelector('.le-mini'), (x, y) => this.welt.center(x, y));
    this.welt = new Welt(this.el.querySelector('.le-w'), { onTap: (a) => this.tap(a), onMove: (r) => { this.mini.frame(r); this.zoomed(); } });
    this.zoomed();
    this.el.addEventListener('click', () => { this.tapped = performance.now(); }, true);
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => { if (e.key === 'Escape') { if (!this.layEl.hidden) this.closeLay(); else if (this.v && (this.card || this.sel !== null)) { this.drop(); this.render(); } } };
    document.addEventListener('keydown', this.onKey);
  }
  connect(session) { this.session = session; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    for (const t of this.timers) clearTimeout(t);
    this.stopAsk(); this.welt.stop();
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); return t; }
  set(name, html) { if (this.html[name] !== html) { this.html[name] = html; this[name + 'El'].innerHTML = html; } }
  // Auswahl: sel und aim (Gebiete), n (Anzahl), card (Karte, die gerade gespielt wird)
  drop() { this.sel = null; this.aim = null; this.n = null; this.card = null; this.info = null; }
  clear() { this.drop(); this.put = new Map(); this.trail = []; }

  // ---------- Neuer Stand ----------
  status({ err, lost }) {
    if (err) { this.wait = false; if (this.fight && this.fight.rolling === 'wait') this.fight = null; this.ctx.toast(err); if (this.v) this.render(); }
    if (lost !== undefined) { this.lost = lost; if (this.v) this.renderWarn(); }
  }
  show(view, m) {
    const old = this.v;
    const v = { ...view, me: m.me, away: m.away, left: m.left };
    this.v = v;
    if (!this.session || !this.session.busy) this.wait = false;
    const evs = v.ev.filter((e) => e.i > this.seen);
    if (evs.length) this.seen = evs[evs.length - 1].i;
    const fresh = !old || keyOf(old) !== keyOf(v);
    if (fresh) this.clear();
    if (!old) this.tell(evs, false);
    else {
      const k = evs.findLastIndex((e) => e.e === 'wurf' || e.e === 'greift');
      if (k < 0) { this.tell(evs); if (evs.some((e) => e.e !== 'zieht nach')) this.fight = null; }
      else { this.land(); this.tell(evs.slice(0, k)); this.throw(evs[k], evs.slice(k), old); }
      this.watch(evs);
    }
    this.settle(evs);
    this.render();
    if (!old) this.look();
    if (old && fresh && this.job && (v.turn !== old.turn || old.phase === 'start' || old.phase === 'ende' || v.phase === 'abwehr')) sfx.turn();
  }
  tell(evs, loud = true) {
    const { v } = this;
    for (const e of evs) {
      const t = eventText(e, v);
      if (!t) continue;
      this.log.push(t);
      if (e.e !== 'voll') this.news = e.e === 'wurf' ? lossText(e, v) : t;
      if (!loud) continue;
      if (e.e === 'zieht' && e.card) this.ctx.toast(t);
      if (e.e === 'erobert') { if (e.seat === v.me) sfx.win(); else sfx.card(); } else if (e.e === 'raus') sfx.bomb(); else if (e.e === 'karte' || e.e === 'haelt') sfx.magic(); else if (e.e === 'umzug' || e.e === 'setzt' || e.e === 'zieht nach') sfx.chip();
    }
    if (this.log.length > 160) this.log.splice(0, this.log.length - 160);
  }
  // Die Würfel fallen und bleiben auf dem Ergebnis des Spielleiters liegen. Erst dann ändern sich die Fähnchen.
  throw(e, evs, old) {
    const f = { ...e, rolling: 'roll', evs, half: this.fight && this.fight.e === 'greift' && !this.fight.rolling && e.e === 'wurf' };
    if (!this.fight || this.fight.rolling !== 'wait') sfx.deal(5);
    this.fight = f; this.hold = { own: old.own, fl: old.fl };
    this.render();
    const [A, D] = this.topEl.querySelectorAll('.le-d');
    const jobs = [];
    if (A && !f.half) jobs.push(throwDice(A, f.a, { ms: THROW_MS, draw: this.pip(f.seat) }));
    if (D && f.d) jobs.push(throwDice(D, f.d, { ms: THROW_MS, draw: this.pip(f.foe) }));
    Promise.all(jobs).then(() => { if (!this.dead && this.fight === f && f.rolling) { this.land(); this.render(); } });
  }
  land() {
    const f = this.fight;
    this.hold = null;
    if (!f || f.rolling !== 'roll') return;
    f.rolling = null; this.html.top = null; this.rest = performance.now() + REST_MS;
    this.tell(f.evs);
    if (f.e === 'wurf') { this.welt.loss(f.from, f.x); this.welt.loss(f.to, f.y); }
  }
  pip(seat) { const s = side(seat); return (n) => dieSVG(n, { bg: s.bg, ink: s.ink }); }
  // Die Karte zeigt, wo gerade etwas passiert.
  watch(evs) {
    const e = evs.findLast((x) => ['wurf', 'greift', 'karte', 'umzug', 'setzt'].includes(x.e));
    if (!e || e.seat === this.v.me) return;
    const list = e.e === 'setzt' ? [e.put.reduce((a, b) => (b[1] > a[1] ? b : a))[0]] : [e.from, e.to, e.a].filter((x) => Number.isInteger(x));
    this.welt.show(list);
  }
  // Quer passt die ganze Welt ins Bild. Wer hineingezoomt hat, kommt mit einem Knopf zurück.
  zoomed() { if (this.welt) this.worldEl.hidden = !this.welt.wide || !!this.welt.whole; }
  // Der Ausschnitt mit den meisten eigenen Gebieten
  look() {
    const { v, welt } = this;
    if (welt.wide || !welt.size.w) return;
    const w = welt.size.w / welt.cam.k; const h = welt.size.h / welt.cam.k; let best = null;
    for (const a of AREAS) {
      const [x, y] = a.pin; let n = 0; let sx = 0; let sy = 0;
      for (const b of AREAS) if (Math.abs(b.pin[0] - x) < w * 0.4 && Math.abs(b.pin[1] - y) < h * 0.4 && (v.me === null || v.own[b.id] === v.me)) { n++; sx += b.pin[0]; sy += b.pin[1]; }
      if (n && (!best || n > best.n)) best = { n, x: sx / n, y: sy / n };
    }
    if (best) { welt.cam = { ...welt.cam, x: best.x, y: best.y }; welt.place(); }
  }
  // Auswahl an den neuen Stand anpassen
  settle(evs) {
    const { v } = this; const me = v.me;
    if (this.card && !(v.hand[me] || []).includes(this.card)) this.drop();
    if (this.job !== 'angriff') { if (evs.some((e) => e.e === 'erobert' && e.seat === me)) this.next = evs.find((e) => e.e === 'erobert').a; return; }
    const won = evs.find((e) => e.e === 'erobert' && e.seat === me);
    const go = won ? won.a : this.next;
    if (go !== null && go !== undefined) { this.drop(); if (this.targets(go).length) this.sel = go; }
    this.next = null;
    if (v.ballon && evs.some((e) => e.e === 'karte' && e.card === 'ballon')) { this.sel = v.ballon.from; this.aim = v.ballon.to; }
    if (this.sel !== null && !this.targets(this.sel).length) { this.sel = null; this.aim = null; }
    if (this.aim !== null && whyNot(v, me, this.sel, this.aim)) this.aim = null;
  }

  // ---------- Was gerade zu tun ist ----------
  get job() {
    const { v } = this;
    if (!v || v.me === null || v.phase === 'ende' || v.away[v.me]) return null;
    if (v.phase === 'start') return v.ready[v.me] ? null : 'start';
    if (v.phase === 'abwehr') return v.own[v.fight.to] === v.me ? 'abwehr' : null;
    if (v.turn !== v.me) return null;
    return this.card ? 'karte' : v.phase;
  }
  get left() { const { v } = this; let n = v.phase === 'start' ? v.rest[v.me] : v.pool; for (const k of this.put.values()) n -= k; return n; }
  targets(from) { const { v } = this; const t = NEXT[from].filter((b) => !whyNot(v, v.me, from, b)); if (v.ballon && v.ballon.from === from && !whyNot(v, v.me, from, v.ballon.to)) t.push(v.ballon.to); return t; }
  // Stärkstes eigenes Gebiet, das dieses hier angreifen kann
  source(to) { const { v } = this; let b = null; for (const a of areasOfSeat(v, v.me)) if (!whyNot(v, v.me, a, to) && (b === null || v.fl[a] > v.fl[b])) b = a; return b; }
  send(a) {
    if (!this.session || this.wait || this.session.busy) return false;
    this.wait = true; this.stopAsk();
    this.session.act(a);
    return true;
  }

  // ---------- Tippen auf die Karte ----------
  tap(a) {
    const { v, job } = this;
    if (!v) return;
    const me = v.me; const mine = v.own[a] === me; const say = (t) => this.ctx.toast(t);
    this.info = a;
    if (!job || this.wait || this.busyDice) { this.render(); return; }
    sfx.chip();
    switch (job) {
      case 'start': case 'setz':
        if (!mine) { say('Fähnchen gehen nur auf eigene Gebiete'); break; }
        if (this.left < 1) { say('Alle Fähnchen sind verteilt'); break; }
        if (job === 'start' && v.fl[a] + (this.put.get(a) || 0) >= START_MAX) { say(`Am Anfang höchstens ${START_MAX} auf ein Gebiet`); break; }
        this.put.set(a, (this.put.get(a) || 0) + 1); this.trail.push([a, 1]);
        break;
      case 'angriff':
        if (mine) {
          if (this.sel === a) { this.sel = null; this.aim = null; } else if (this.targets(a).length) { this.sel = a; this.aim = null; } else say(foggy(v, a) ? 'Dort liegt dichter Nebel' : NEXT[a].every((b) => v.own[b] === me) ? 'Daneben liegt kein fremdes Gebiet' : v.fl[a] < 2 ? 'Zum Angreifen brauchst du dort mindestens zwei Fähnchen' : 'Von dort aus geht gerade kein Angriff');
        } else {
          const from = this.sel !== null && !whyNot(v, me, this.sel, a) ? this.sel : this.source(a);
          if (from === null) { say(foggy(v, a) ? 'Dort liegt dichter Nebel' : NEXT[a].some((b) => v.own[b] === me) ? 'Daneben hast du nicht genug Fähnchen' : 'Da kommst du nicht hin'); break; }
          this.sel = from; this.aim = a;
        }
        break;
      case 'umzug':
        if (!mine) { say('Verschieben geht nur zwischen eigenen Gebieten'); break; }
        if (this.sel === a) this.drop();
        else if (this.sel !== null && reach(v, me, this.sel).has(a)) { this.aim = a; this.n = v.fl[this.sel] - 1; } else if (v.fl[a] > 1 && reach(v, me, a).size) { this.sel = a; this.aim = null; } else say(this.sel !== null ? 'Dorthin führt kein Weg über eigene Gebiete' : v.fl[a] < 2 ? 'Ein Fähnchen muss stehen bleiben' : 'Von dort führt kein Weg zu einem anderen eigenen Gebiet');
        break;
      case 'karte': this.tapCard(a); break;
      default: break;
    }
    this.render();
  }
  tapCard(a) {
    const { v, card } = this; const me = v.me; const mine = v.own[a] === me; const say = (t) => this.ctx.toast(t);
    if (card === 'hilfe') { if (mine) this.aim = a; else say('Such ein eigenes Gebiet aus'); return; }
    if (card === 'nebel') { if (!foggy(v, a)) this.aim = a; else say('Dort liegt schon Nebel'); return; }
    if (card === 'ueber') {
      const to = mine ? null : NEXT[a].filter((b) => v.own[b] === me).sort((x, y) => v.fl[y] - v.fl[x])[0];
      if (mine && this.sel !== null && NEXT[this.sel].includes(a)) this.aim = a;
      else if (mine) say('Such ein fremdes Gebiet neben einem eigenen aus');
      else if (to === undefined) say('Daneben hast du kein Gebiet');
      else if (v.fl[a] < 2) say('Dort steht nur noch ein Fähnchen, das bleibt');
      else { this.sel = a; this.aim = to; }
      return;
    }
    if (card === 'ballon') {
      if (mine) { if (v.fl[a] < 2) say('Zum Angreifen brauchst du dort mindestens zwei Fähnchen'); else { this.sel = a; this.aim = null; } } else if (this.sel === null) say('Tippe zuerst auf dein Gebiet'); else if (NEXT[this.sel].includes(a)) say('Dorthin kommst du auch ohne Ballon'); else this.aim = a;
      return;
    }
    if (!mine) say('Such zwei eigene Gebiete aus');
    else if (this.sel === null) { if (v.fl[a] > 1) this.sel = a; else say('Ein Fähnchen muss stehen bleiben'); } else if (this.sel === a) { this.sel = null; this.aim = null; } else { this.aim = a; this.n = v.fl[this.sel] - 1; }
  }
  // Gebiete, die gerade wählbar sind
  can() {
    const { v, job } = this; const me = v.me;
    if (!job || this.wait || this.busyDice) return null;
    if (job === 'start' || job === 'setz') return this.left > 0 ? areasOfSeat(v, me).filter((a) => job === 'setz' || v.fl[a] + (this.put.get(a) || 0) < START_MAX) : [];
    if (job === 'angriff') return this.sel === null ? areasOfSeat(v, me).filter((a) => this.targets(a).length) : this.aim === null ? this.targets(this.sel) : [];
    if (job === 'umzug') return this.sel === null ? areasOfSeat(v, me).filter((a) => v.fl[a] > 1 && reach(v, me, a).size) : [...reach(v, me, this.sel)];
    if (job !== 'karte') return null;
    const all = AREAS.map((a) => a.id);
    switch (this.card) {
      case 'hilfe': return areasOfSeat(v, me);
      case 'nebel': return all.filter((a) => !foggy(v, a));
      case 'ueber': return all.filter((a) => v.own[a] !== me && v.fl[a] > 1 && NEXT[a].some((b) => v.own[b] === me));
      case 'ballon': return this.sel === null ? areasOfSeat(v, me).filter((a) => v.fl[a] > 1) : all.filter((a) => v.own[a] !== me && !NEXT[this.sel].includes(a) && !foggy(v, a));
      case 'wagen': return areasOfSeat(v, me).filter((a) => (this.sel === null ? v.fl[a] > 1 : a !== this.sel));
      default: return [];
    }
  }
  get busyDice() { return !!this.fight && !!this.fight.rolling; }

  // ---------- Zeichnen ----------
  render() {
    if (this.dead || !this.v) return;
    const { v, job } = this;
    const own = job && !this.busyDice;
    this.el.classList.toggle('on', !!job);
    this.el.classList.toggle('touch', v.cfg.roll !== 'knopf' && navigator.maxTouchPoints > 0);
    const round = v.cfg.runden ? `Runde ${v.round} von ${v.cfg.runden}, ` : '';
    const sub = v.phase === 'ende' ? 'Die Partie ist vorbei' : job ? MINE[job] : v.phase === 'start' ? 'Alle stellen auf' : `${round}${nameAt(v, v.turn)} ${DOING[v.phase]}`;
    this.set('sub', esc(sub));
    this.renderWarn(); this.renderChips(); this.renderTask(); this.renderPanel(own); this.renderMap(); this.renderCards(); this.renderTime(); this.renderEnd();
  }
  renderWarn() {
    const { v } = this; let h = ''; let alarm = false;
    if (this.lost) h = 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.';
    else if (v.me !== null && v.away[v.me]) h = 'Ein Computer spielt gerade für dich. <button type="button" class="le-l" data-ui="back">Selbst weiterspielen</button>';
    else if (v.claim && v.phase !== 'ende') { alarm = true; h = v.claim.seat === v.me ? `Auftrag geschafft! Halte ihn, bis du wieder dran bist.` : `${esc(nameAt(v, v.claim.seat))} gewinnt beim nächsten Zug mit „${esc(taskName(v.claim.task))}“. ${weakOf(v.claim.task, v.own, v.claim.seat, v.n).one ? 'Erobert ein Gebiet' : 'Erobert mehrere Gebiete'} mit Ausrufezeichen!`; } else if (v.me === null) h = 'Du schaust zu.';
    else if (v.out.includes(v.me) && v.phase !== 'ende') h = 'Du bist raus und schaust jetzt zu.';
    this.set('warn', h); this.warnEl.hidden = !h; this.warnEl.classList.toggle('hot', alarm);
  }
  renderChips() {
    const { v } = this; const at = this.hold || v; const first = v.me === null ? 0 : v.me;
    const list = v.players.map((_, k) => (first + k) % v.n);
    this.chipsEl.dataset.n = v.n;
    this.set('chips', list.map((i) => {
      const p = v.players[i]; const on = v.phase === 'start' ? !v.ready[i] : v.phase !== 'ende' && v.turn === i; const n = countOf(at, i); const s = side(i); const out = v.out.includes(i);
      const note = out ? 'raus' : v.away[i] === 'offline' ? 'offline' : v.away[i] ? 'Computer spielt' : '';
      return `<button type="button" class="le-c${on ? ' on' : ''}${note ? ' off' : ''}${out ? ' out' : ''}" style="--c:${s.bg};--i:${s.ink}" data-seat="${i}" aria-label="${esc(p.name)}, ${n} Gebiete${on ? ', ist dran' : ''}${note ? ', ' + note : ''}">${flagSVG(i, on ? INK : '#fff')}<span><b>${i === v.me ? 'Du' : esc(p.name)}</b><i>${n}</i></span></button>`;
    }).join(''));
  }
  renderMap() {
    const { v, job } = this; const at = this.hold || v; const f = this.fight;
    let sel = this.sel; let aim = this.aim; let arrow = null; let mark = []; let alarm = [];
    if (f && (f.rolling || !job || (f.seat === v.me && sel === f.from && aim === f.to))) { sel = f.from; aim = f.to; arrow = { from: f.from, to: f.to }; } else if (v.phase === 'abwehr') { sel = v.fight.from; aim = v.fight.to; arrow = { from: sel, to: aim }; } else if (v.phase === 'zieh' && v.take) { sel = v.take.from; aim = v.take.to; if (job) arrow = { from: sel, to: aim }; } else if (sel !== null && aim !== null) arrow = { from: sel, to: aim };
    if (arrow) { arrow.hot = v.own[arrow.from] !== v.own[arrow.to]; arrow.far = !NEXT[arrow.from].includes(arrow.to); }
    if (v.me !== null && v.task[v.me] && !v.out.includes(v.me)) mark = areasOf(v.task[v.me], at.own, v.me);
    if (v.claim && v.claim.seat !== v.me && v.phase !== 'ende') alarm = weakOf(v.claim.task, at.own, v.claim.seat, v.n).areas;
    // Beim Nachziehen und Verschieben zählen die Fahnen gleich mit.
    let fl = at.fl;
    if (this.n !== null && !this.hold && (job === 'zieh' || (sel !== null && aim !== null))) { fl = fl.slice(); fl[sel] -= this.n; fl[aim] += this.n; }
    this.welt.update({ own: at.own, fl, add: Object.fromEntries(this.put), sel, aim, can: this.can(), mark, sign: v.me === null ? '' : v.task[v.me], alarm, fog: v.nebel.map((x) => x.a), names: (i) => nameAt(v, i), arrow });
    this.mini.update(at.own);
  }
  renderTask() {
    const { v } = this; const me = v.me; let h = '';
    if (me !== null && v.task[me]) {
      const p = progress((this.hold || v).own, me, v.task[me], v.n);
      h = `<small>Dein geheimer Auftrag</small><b>${esc(taskName(v.task[me]))}</b><p>${esc(taskShort(v.task[me], v.n))}</p><span class="le-pips">${Array.from({ length: p.of }, (_, i) => `<i class="${i < p.n ? 'y' : ''}"></i>`).join('')}<em>${p.n} von ${p.of}</em></span>`;
    } else if (v.cfg.ziel === 'alles') h = `<small>Ziel</small><b>Alles erobern</b><p>Wer als Letzter noch Gebiete hat, gewinnt.${me === null ? '' : ` Du hast ${countOf(this.hold || v, me)} von ${N}.`}</p>`;
    else h = '<small>Ziel</small><b>Geheime Aufträge</b><p>Jeder hat einen eigenen Auftrag. Am Ende werden alle aufgedeckt.</p>';
    this.set('task', h);
  }
  renderCards() {
    const { v } = this; const hand = v.me === null ? null : v.hand[v.me];
    const n = hand ? hand.length : 0; const live = n && (this.job === 'setz' || this.job === 'angriff') && !this.busyDice;
    this.cardsEl.hidden = !n;
    this.cardsEl.classList.toggle('live', !!live);
    this.set('cards', `${DECK}<b>${n}</b>`);
    this.cardsEl.setAttribute('aria-label', n === 1 ? 'Eine Karte auf der Hand' : n + ' Karten auf der Hand');
  }

  // ---------- Das Feld unten ----------
  group(seat, a, n, dice, spare) {
    const { v } = this; const s = side(seat);
    return `<div class="le-g"><p>${seat === v.me && seat !== null ? 'Du' : esc(nameAt(v, seat))}, ${a.where}</p><div class="le-d">${(dice || Array(n).fill(0)).map((d, i) => `<span class="die-box${dice && i >= spare ? ' le-x' : ''}${dice ? '' : ' le-o'}">${dieSVG(d, { bg: s.bg, ink: s.ink })}</span>`).join('')}</div></div>`;
  }
  versus(from, to, seat, foe, a, d) {
    const { v } = this; const k = a && d ? Math.min(a.length, d.length) : 9;
    return this.group(seat, { where: off(from) }, Math.min(3, Math.max(1, v.fl[from] - 1)), a, k) + this.group(foe, { where: near(to) }, Math.min(2, Math.max(1, v.fl[to])), d, k);
  }
  stepper(from, to, min, max) {
    const { v } = this; const n = (this.n = Math.min(max, Math.max(min, this.n === null ? max : this.n)));
    const b = (d, t, label, dis) => `<button type="button" class="le-s" data-step="${d}" aria-label="${label}"${dis ? ' disabled' : ''}>${t}</button>`;
    return `<div class="le-step"><p>${esc(areaName(from))}<b>${v.fl[from] - n}</b></p>${b(-1, '−', 'Eins weniger', n <= min)}<output>${n}</output>${b(1, '+', 'Eins mehr', n >= max)}<p>${esc(areaName(to))}<b>${v.fl[to] + n}</b></p></div>`;
  }
  scene(own) {
    const { v, job } = this; const me = v.me; const f = this.fight;
    const line = me !== null && v.task[me] ? `Dein Auftrag „${taskName(v.task[me])}“: ${taskState(this.hold ? { ...v, own: this.hold.own } : v, me)}` : '';
    const s = { top: '', big: this.news, small: line, line, btns: [], roll: null };
    const btn = (ui, label, kind = '', off_ = false) => s.btns.push({ ui, label, kind, off: off_ || this.wait });
    if (f && f.rolling) {
      s.top = this.versus(f.from, f.to, f.seat, f.foe === undefined ? this.v.own[f.to] : f.foe, f.a || null, f.d || null);
      s.big = f.seat === me ? (f.half ? this.news : `Du greifst ${the(f.to)} an.`) : `${nameAt(v, f.seat)} greift ${f.foe === me && me !== null ? 'dich an, ' + near(f.to) : the(f.to) + ' an'}.`;
      if (f.seat === me) this.rollButtons(s, f, true);
      return s;
    }
    if (!own) {
      if (v.phase === 'abwehr') { s.top = this.versus(v.fight.from, v.fight.to, v.turn, v.own[v.fight.to], v.fight.a, null); s.big = v.turn === me ? `${nameAt(v, v.own[v.fight.to])} würfelt die Abwehr.` : `${nameAt(v, v.turn)} greift ${the(v.fight.to)} an.`; } else if (f && f.e === 'wurf') s.top = this.versus(f.from, f.to, f.seat, f.foe, f.a, f.d);
      if (v.phase === 'start' && me !== null) { const who = v.players.filter((_, i) => !v.ready[i]).map((p) => p.name); s.big = who.length ? `Warten auf ${who.length > 3 ? who.length + ' andere' : who.join(' und ')}.` : 'Gleich geht es los.'; } else if (v.phase === 'start') s.big = 'Alle stellen gerade ihre Fähnchen auf.';
      if (this.info !== null) s.small = this.about(this.info);
      return s;
    }
    if (job === 'start' || job === 'setz') {
      const n = this.left; const all = job === 'start' ? v.rest[me] : v.pool;
      // Bei der Aufstellung ist der Auftrag zu sehen, denn danach richtet man sich.
      if (job === 'setz') s.top = `<div class="le-pool" role="img" aria-label="Noch ${n} Fähnchen">${all <= 10 ? Array.from({ length: all }, (_, i) => `<span class="${i < n ? '' : 'gone'}">${flagSVG(me)}</span>`).join('') : `<span>${flagSVG(me)}</span><b>${n}</b>`}</div>`;
      s.big = n ? (n === all ? `Verteil ${all === 1 ? 'ein Fähnchen' : all + ' Fähnchen'}.` : `Noch ${n} übrig.`) : 'Alles verteilt. Passt das so?';
      s.small = n ? (job === 'start' ? `Tippe auf deine Gebiete, höchstens ${START_MAX} auf eins.` : this.trail.length ? line : 'Tippe auf deine Gebiete, jeder Tipp stellt eins hin.') : line;
      btn('undo', 'Zurück', 'line', !this.trail.length);
      if (!n) btn('placed', 'Fertig'); else if (job === 'start') btn('spread', 'Rest zufällig', this.trail.length ? '' : 'line'); else btn('rest', this.trail.length ? `Rest ${near(this.trail[this.trail.length - 1][0])}` : 'Fertig', '', !this.trail.length);
      return s;
    }
    if (job === 'abwehr') {
      s.top = this.versus(v.fight.from, v.fight.to, v.turn, me, v.fight.a, null);
      s.big = `${nameAt(v, v.turn)} greift ${the(v.fight.to)} an.`; s.small = 'Würfle deine Abwehr.';
      s.roll = { key: 'abwehr' + v.step, label: 'Abwehren', hint: 'Schüttle für deine Abwehr', act: () => this.send({ t: 'abwehr' }) };
      return s;
    }
    if (job === 'zieh') {
      const { from, to, min, max } = v.take;
      s.top = this.stepper(from, to, min, max);
      s.big = `Du hast ${the(to)} erobert.`; s.small = `Wie viele ziehen ein? Mindestens ${min}.`;
      btn('few', 'Nur ' + min, 'line', this.n === min); if (this.n < max) btn('many', 'Alle ' + max, 'line'); btn('follow', 'Fertig');
      return s;
    }
    if (job === 'umzug') {
      if (this.sel !== null && this.aim !== null) { s.top = this.stepper(this.sel, this.aim, 1, v.fl[this.sel] - 1); s.big = `Von ${areaName(this.sel)} nach ${areaName(this.aim)}`; s.small = 'Danach ist dein Zug vorbei.'; btn('drop', 'Abbrechen', 'line'); btn('shift', 'Verschieben'); return s; }
      s.big = this.sel === null ? 'Willst du noch Fähnchen verschieben?' : `Wohin ${off(this.sel)}?`;
      s.small = this.sel === null ? 'Einmal geht das, über eigene Gebiete.' : 'Tippe auf ein markiertes Gebiet.';
      if (this.sel !== null) btn('drop', 'Abbrechen', 'line');
      btn('end', 'Zug beenden');
      return s;
    }
    if (job === 'karte') { this.cardScene(s, btn); return s; }
    // Angreifen
    if (this.sel !== null && this.aim !== null) {
      const same = f && f.e === 'wurf' && f.seat === me && f.from === this.sel && f.to === this.aim;
      s.top = same ? this.versus(f.from, f.to, me, f.foe, f.a, f.d) : this.versus(this.sel, this.aim, me, v.own[this.aim], null, null);
      if (!same) s.big = `${v.fl[this.sel] - 1} ${v.fl[this.sel] === 2 ? 'greift' : 'greifen'} an, ${v.fl[this.aim]} ${v.fl[this.aim] === 1 ? 'hält' : 'halten'} dagegen.`;
      this.rollButtons(s, { from: this.sel, to: this.aim }, false, same);
      return s;
    }
    const any = areasOfSeat(v, me).some((a) => this.targets(a).length);
    if (this.sel !== null) { s.big = `Wen greifst du ${off(this.sel)} an?`; s.small = 'Tippe auf ein markiertes Gebiet.'; } else if (any) { s.big = 'Wen greifst du an?'; s.small = 'Tippe auf ein fremdes Gebiet neben einem eigenen.'; } else s.big = 'Du kannst niemanden mehr angreifen.';
    btn('stop-fight', any ? 'Nicht mehr angreifen' : canMove(v, me) ? 'Weiter' : 'Zug beenden', any ? 'line' : '');
    return s;
  }
  rollButtons(s, { from, to }, rolling, again = false) {
    const { v } = this; const hand = byHand(v, to);
    const label = again || rolling ? 'Nochmal angreifen' : 'Angreifen';
    if (rolling || this.wait) s.btns.push({ ui: 'none', label, kind: '', off: true });
    else s.roll = { key: [v.step, from, to].join(), label, hint: 'Schüttle dein Handy', again, act: () => this.attack('angriff') };
    if (!hand && (rolling ? this.storm : v.fl[from] > 4)) s.btns.push({ ui: 'storm', label: 'Durch\u00adwürfeln', kind: 'line', off: rolling || this.wait });
    s.btns.push({ ui: 'stop-fight', label: 'Aufhören', kind: 'line', off: rolling || this.wait });
  }
  attack(t) {
    const from = this.sel; const to = this.aim; const { v } = this;
    if (this.job !== 'angriff' || from === null || to === null || this.wait || this.busyDice) return;
    this.storm = v.fl[from] > 4;
    this.fight = { from, to, seat: v.me, foe: v.own[to], rolling: 'wait' };
    sfx.deal(5);
    if (!this.send({ t, from, to })) this.fight = null;
    else if (this.fight && this.fight.rolling === 'wait') this.render();
  }
  cardScene(s, btn) {
    const { v, card, sel, aim } = this; const [name, , how] = CARD_TEXT[card]; let ready = aim !== null;
    s.top = `<div class="le-play">${this.cardHTML(card)}</div>`; s.big = name; s.small = how;
    if (card === 'hilfe' && aim !== null) s.small = `${HELP} Fähnchen ${near(aim)}.`;
    if (card === 'nebel' && aim !== null) s.small = `Nebel ${near(aim)}, bis du wieder dran bist.`;
    if (card === 'ueber' && aim !== null) s.small = `${Math.min(SWAP, v.fl[sel] - 1)} Fähnchen laufen ${off(sel)} über, Ziel: ${areaName(aim)}.`;
    if (card === 'ballon') s.small = sel === null ? 'Tippe auf das Gebiet, von dem aus du angreifst.' : aim === null ? 'Und jetzt auf dein Ziel, irgendwo auf der Welt.' : `Von ${areaName(sel)} nach ${areaName(aim)}.`;
    if (card === 'wagen') { if (aim !== null) { s.top = this.stepper(sel, aim, 1, v.fl[sel] - 1); s.small = `Von ${areaName(sel)} nach ${areaName(aim)}.`; } else if (sel !== null) s.small = 'Und jetzt auf das Ziel.'; }
    if (card === 'wind') { ready = true; s.small = CARD_TEXT.wind[1]; }
    btn('drop', 'Abbrechen', 'line'); btn('play', 'Ausspielen', '', !ready);
  }
  about(a) { const { v } = this; const z = ZONES[AREAS[a].zone]; return `${areaName(a)}: ${v.own[a] === v.me && v.me !== null ? 'gehört dir' : nameAt(v, v.own[a])}. Zone ${z.name} (+${z.bonus})`; }
  renderPanel(own) {
    const s = this.scene(own);
    this.el.classList.toggle('has-top', !!s.top);
    this.el.classList.toggle('stack', /le-g|le-step/.test(s.top));
    this.topEl.classList.toggle('le-wait', !!this.fight && this.fight.rolling === 'wait');
    // Während die Würfel fallen, bleibt ihr Bild stehen.
    if (!(this.fight && this.fight.rolling === 'roll' && this.html.top === '#roll')) this.set('top', s.top);
    if (this.fight && this.fight.rolling === 'roll') this.html.top = '#roll';
    // Steht der Auftrag schon groß da, wird er nicht noch einmal wiederholt.
    this.set('say', `<p class="le-big">${esc(s.big)}</p>${s.small && s.small === s.line ? (s.top ? `<button type="button" class="le-small" data-ui="task">${esc(s.line)}</button>` : '<p class="le-small"></p>') : `<p class="le-small">${esc(s.small)}</p>`}`);
    if (s.roll) this.startAsk(s.roll); else this.stopAsk();
    const n = s.btns.length + (s.roll ? 1 : 0);
    this.actsEl.dataset.n = n;
    this.set('btns', s.btns.map((b) => `<button type="button" class="le-b ${b.kind}" data-ui="${b.ui}"${b.off ? ' disabled' : ''}>${esc(b.label)}</button>`).join(''));
  }
  // Schütteln, Knopf oder beides, je nach Einstellung und Gerät (../ui/dice.js).
  startAsk(r) {
    if (this.ask && this.ask.key === r.key) return;
    this.stopAsk();
    const a = askRoll(this.goEl, {
      mode: this.v.cfg.roll, label: r.label, hint: r.hint,
      onRoll: () => {
        this.ask = null;
        const t = performance.now(); const shaken = t - this.tapped > 100;
        // Wer nach dem letzten Wurf einfach weiterschüttelt, riskiert damit nicht gleich den nächsten.
        const early = shaken && !!r.again && t < this.rest;
        if (early) this.rest = t + REST_MS;
        if (early || (shaken && !this.layEl.hidden)) this.render(); else r.act();
      },
    });
    this.ask = { key: r.key, stop: a.stop };
  }
  stopAsk() { if (this.ask) { const a = this.ask; this.ask = null; a.stop(); } }
  renderTime() {
    const { left, step, cfg, phase } = this.v;
    if (left === null || left === undefined) { this.set('time', ''); this.clock = null; return; }
    if (this.clock && this.clock.step === step && left <= this.clock.left) return;
    this.clock = { step, left }; this.html.time = null;
    this.set('time', `<span style="--from:${Math.min(1, left / (cfg.timer * (phase === 'start' ? 2000 : 1000))).toFixed(3)};--ms:${Math.round(left)}ms"></span>`);
  }

  // ---------- Knöpfe ----------
  click(e) {
    const t = e.target.closest('button');
    if (!t || !this.v || t.disabled) return;
    const d = t.dataset; const { v } = this;
    if (d.step !== undefined) { this.n += Number(d.step); sfx.chip(); this.render(); const b = this.topEl.querySelector(`[data-step="${d.step}"]`); if (b && !b.disabled) b.focus({ preventScroll: true }); return; }
    if (d.seat !== undefined) { this.seat(Number(d.seat)); return; }
    if (d.card !== undefined) { this.pickCard(d.card); return; }
    const list = () => [...this.put];
    switch (d.ui) {
      case 'undo': { const x = this.trail.pop(); if (x) { const k = this.put.get(x[0]) - x[1]; if (k > 0) this.put.set(x[0], k); else this.put.delete(x[0]); } this.render(); break; }
      case 'rest': { const a = this.trail[this.trail.length - 1][0]; const n = this.left; this.put.set(a, this.put.get(a) + n); this.trail.push([a, n]); this.render(); break; }
      case 'spread': this.spread(); break;
      case 'placed': if (this.left === 0 && this.send({ t: v.phase, put: list() })) this.render(); break;
      case 'storm': this.attack('sturm'); break;
      case 'stop-fight': case 'end': this.send({ t: 'fertig' }); break;
      case 'few': this.n = v.take.min; this.render(); break;
      case 'many': this.n = v.take.max; this.render(); break;
      case 'follow': this.send({ t: 'zieh', n: this.n }); break;
      case 'shift': this.send({ t: 'umzug', from: this.sel, to: this.aim, n: this.n }); break;
      case 'drop': this.drop(); this.render(); break;
      case 'play': this.play(); break;
      case 'cards': this.showCards(); break;
      case 'world': this.welt.whole = true; this.welt.glide({ x: 0, y: 0, k: 0 }); this.worldEl.hidden = true; break;
      case 'task': this.taskSheet(); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(v) + CLOSE); break;
      case 'log': this.open(`<h3>Verlauf</h3><ol class="le-log">${this.log.slice(-80).reverse().map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${CLOSE}`); break;
      case 'score': this.open(`<h3>Stand</h3>${this.scoreHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.closeLay(); break;
      case 'back': this.session.back(); break;
      case 'again': this.session.act({ t: 'neu' }); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die laufende Partie ist dann weg, der Raum und sein Code bleiben.</p><button type="button" class="le-b" data-ui="lobby">Beenden</button><button type="button" class="le-b line" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.closeLay(); this.ctx.toLobby(); break;
      case 'leave': this.closeLay(); this.ctx.leave(); break;
      case 'map': this.endEl.hidden = true; this.over.shut = true; this.render(); break;
      case 'result': this.over.shut = false; this.render(); break;
      case 'proxy': this.session.setProxy(Number(d.who), d.on === '1'); this.closeLay(); break;
      default: break;
    }
  }
  // Den Rest der Aufstellung zufällig auf die eigenen Gebiete, lieber an die Grenzen
  spread() {
    const { v } = this; const me = v.me; const room = () => areasOfSeat(v, me).filter((a) => v.fl[a] + (this.put.get(a) || 0) < START_MAX);
    while (this.left > 0) {
      const all = room(); if (!all.length) break;
      const edge = all.filter((a) => NEXT[a].some((b) => v.own[b] !== me)); const from = edge.length ? edge : all;
      const a = from[Math.floor(Math.random() * from.length)];
      this.put.set(a, (this.put.get(a) || 0) + 1); this.trail.push([a, 1]);
    }
    this.render();
  }

  // ---------- Karten ----------
  cardHTML(c) { return `<span class="le-k" data-c="${c}"><svg viewBox="-20 -20 40 40" aria-hidden="true">${ART[c]}</svg></span>`; }
  showCards() {
    const { v } = this; const hand = v.hand[v.me] || []; const live = (this.job === 'setz' || this.job === 'angriff' || this.job === 'karte') && !this.busyDice;
    this.open(`<h3>Deine Karten</h3><p>${live ? 'Spiel davon so viele, wie du willst.' : 'Spielen kannst du sie in deinem Zug, beim Verteilen und Angreifen.'}</p>${hand.map((c) => `<div class="le-hc">${this.cardHTML(c)}<p><b>${CARD_TEXT[c][0]}</b>${CARD_TEXT[c][1]}</p>${live ? `<button type="button" class="le-b" data-card="${c}">Spielen</button>` : ''}</div>`).join('')}${CLOSE}`);
  }
  pickCard(c) {
    this.closeLay();
    const { v } = this;
    if (!this.job || !(v.hand[v.me] || []).includes(c)) return;
    if (c === 'wind' && v.wind) { this.ctx.toast('Du hast schon Rückenwind'); return; }
    if (this.trail.length) { this.put = new Map(); this.trail = []; }
    this.drop(); this.fight = null; this.card = c; this.render();
  }
  play() {
    const { card, sel, aim, n } = this; const a = { t: 'karte', card };
    if (card === 'hilfe' || card === 'nebel') a.a = aim; else if (card !== 'wind') { a.from = sel; a.to = aim; if (card === 'wagen') a.n = n; }
    if (this.send(a)) this.render();
  }

  // ---------- Blätter ----------
  open(html) {
    this.layEl.innerHTML = `<div class="le-sh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    this.layEl.onclick = (e) => { if (e.target === this.layEl) this.closeLay(); };
    const b = this.layEl.querySelector('button');
    if (b) b.focus({ preventScroll: true });
    this.layEl.firstElementChild.scrollTop = 0;
  }
  closeLay() { this.layEl.hidden = true; this.layEl.innerHTML = ''; }
  menu() {
    const m = (ui, label) => `<button type="button" data-ui="${ui}">${label}</button>`;
    this.open(`<h3>Menü</h3><div class="le-mn">${m('rules', 'Regeln')}${m('log', 'Verlauf')}${m('score', 'Stand')}${m('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${this.session.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}</div>${CLOSE}`);
  }
  taskSheet() {
    const { v } = this; const me = v.me; const t = me === null ? null : v.task[me];
    if (!t) { this.open(rulesHTML(v) + CLOSE); return; }
    const list = areasOf(t, v.own, me);
    const row = (own) => list.filter((a) => (v.own[a] === me) === own).map((a) => esc(areaName(a))).join(', ');
    const zones = t === 'reise' ? `<p>Schon dabei: ${ZONES.filter((z) => zoneDone(v.own, me, z)).map((z) => esc(z.name)).join(', ') || 'noch keine Zone'}.</p>` : `${row(true) ? `<p><b>Hast du:</b> ${row(true)}</p>` : ''}<p><b>Zählt auch:</b> ${row(false) || 'nichts mehr'}</p>`;
    const kap = t === 'kapitaen' ? `<p>Linien: ${LANES.map(([a, b]) => `${esc(areaName(a))} und ${esc(areaName(b))}`).join(', ')}.</p>` : '';
    this.open(`<h3>${esc(taskName(t))}</h3><p>${esc(taskText(t, v.n))} Bisher ${taskState(v, me)}.</p>${kap || zones}<p>${mustHold(v) ? `Gilt der Auftrag noch, wenn du das nächste Mal dran bist, hast du gewonnen. Ab Runde ${HOLD[v.cfg.sieg] + 1} zählt er sofort.` : 'Schaffst du ihn in deinem Zug, hast du gewonnen.'} Auf der Karte haben die Gebiete ein rundes weißes Zeichen.</p>${CLOSE}`);
  }
  seat(i) {
    const { v } = this; const p = v.players[i]; const host = this.session.isHost && !p.bot && i !== v.me;
    const lvl = p.bot ? `Computer${p.lvl ? ', ' + LEVEL[p.lvl] : ''}. ` : ''; const z = zonesOf(v, i); const n = countOf(v, i);
    const task = i !== v.me && v.task[i] ? `<p>Auftrag „${esc(taskName(v.task[i]))}“: ${esc(taskText(v.task[i], v.n))} Bisher ${taskState(v, i)}.</p>` : '';
    this.open(`<h3>${flagSVG(i)} ${esc(p.name)}</h3><p>${lvl}${n ? `${n} Gebiete, ${flagsOf(v, i)} Fähnchen, ${v.cards[i] === 1 ? 'eine Karte' : (v.cards[i] || 'keine') + ' Karten'}. Bekommt im nächsten Zug ${income(v, i)} Fähnchen.` : 'Ist raus.'}</p>${z.length ? `<p>Ganze Zonen: ${z.map((x) => `${x.name} (+${x.bonus})`).join(', ')}</p>` : ''}${task}${host ? `<button type="button" class="le-b" data-ui="proxy" data-who="${i}" data-on="${v.away[i] === 'computer' ? 0 : 1}">${v.away[i] === 'computer' ? esc(p.name) + ' wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`);
  }
  scoreHTML() {
    const { v } = this;
    const rows = v.players.map((p, i) => ({ p, i, n: countOf(v, i), f: flagsOf(v, i) })).sort((a, b) => (v.winners ? v.winners.includes(b.i) - v.winners.includes(a.i) : 0) || b.n - a.n || b.f - a.f);
    const many = v.games.some((g) => g > 0); const end = v.phase === 'ende';
    return `<table class="le-t"><thead><tr><th>Name</th><th>Gebiete</th>${end ? '' : '<th>Fähnchen</th>'}<th>Erobert</th>${many ? '<th>Siege</th>' : ''}</tr></thead><tbody>${rows.map(({ p, i, n, f }) => `<tr class="${v.winners && v.winners.includes(i) ? 'w' : ''}"><td>${flagSVG(i)} ${esc(p.name)}${i === v.me ? ' (du)' : ''}${end && v.task[i] ? `<small>${esc(taskName(v.task[i]))}, ${taskState(v, i)}</small>` : ''}</td><td>${n}</td>${end ? '' : `<td>${f}</td>`}<td>${v.stat[i].won}</td>${many ? `<td>${v.games[i]}</td>` : ''}</tr>`).join('')}</tbody></table>`;
  }
  renderEnd() {
    const { v } = this;
    if (v.phase !== 'ende') { this.endEl.hidden = true; this.over = null; this.began = true; return; }
    if (this.busyDice) return;
    if (!this.over) {
      // Erst noch die Karte sehen, dann das Ergebnis.
      const o = { ready: false, shut: false }; this.over = o;
      this.later(this.began ? 1800 : 0, () => { if (this.over !== o) return; o.ready = true; this.closeLay(); if (this.v.winners.includes(this.v.me)) sfx.win(); this.render(); });
    }
    if (!this.over.ready) return;
    this.set('end', `<div class="le-ec"><div class="le-ef">${v.winners.map((i) => flagSVG(i)).join('')}</div><h2>${esc(winText(v))}</h2><p>${esc(whyText(v))}</p>${this.scoreHTML()}<div class="le-eb">${this.session && this.session.isHost
      ? '<button type="button" class="le-b" data-ui="again">Noch eine Partie</button><button type="button" class="le-b line" data-ui="lobby">Zum Warteraum</button>'
      : '<p>Der Spielleiter entscheidet, wie es weitergeht.</p><button type="button" class="le-b line" data-ui="leave">Raum verlassen</button>'}<button type="button" class="le-l" data-ui="map">Karte ansehen</button></div></div>`);
    this.endEl.hidden = this.over.shut;
    if (this.over.shut) this.set('btns', '<button type="button" class="le-b" data-ui="result">Zum Ergebnis</button>');
  }
}

// Bilder der Karten
const L = 'fill="none" stroke="#0c2c47" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"';
const ART = {
  hilfe: `<path d="M-15-4Q0-22 15-4Q10-8 5-4Q0-8-5-4Q-10-8-15-4Z" fill="#ffc21f" stroke="#0c2c47" stroke-width="2.200" stroke-linejoin="round"/><path d="M-14-4-6 6M14-4 6 6M-5-4-3 6M5-4 3 6" ${L} stroke-width="1.600"/><rect x="-7.500" y="6" width="15" height="11" rx="1.500" fill="#e0312f" stroke="#0c2c47" stroke-width="2.200"/>`,
  ueber: `<path d="M-13 16V-14" ${L}/><path d="M-12-14H3l-4 5 4 5h-15Z" fill="#fff1d0" stroke="#0c2c47" stroke-width="2.200" stroke-linejoin="round"/><path d="M-4 9H13M7 3l6 6-6 6" ${L}/>`,
  ballon: `<path d="M0-18C10-18 14-10 13-4 12 2 5 6 4 9H-4C-5 6-12 2-13-4-14-10-10-18 0-18Z" fill="#e0312f" stroke="#0c2c47" stroke-width="2.200"/><path d="M0-18C-6-12-6 0-2 9M0-18C6-12 6 0 2 9" ${L} stroke-width="1.600"/><rect x="-4.500" y="12" width="9" height="6" rx="1.500" fill="#ffc21f" stroke="#0c2c47" stroke-width="2"/>`,
  nebel: `<path d="M-13 3a6.500 6.500 0 0 1 1-13 8.500 8.500 0 0 1 16-3 7 7 0 0 1 10 6 5.500 5.500 0 0 1 0 10Z" fill="#fff" stroke="#0c2c47" stroke-width="2.200" stroke-linejoin="round"/><path d="M-14 9H9M-8 15H14" ${L}/>`,
  wind: `<path d="M-16-5H4a5 5 0 1 0-5-6M-16 2H11a5 5 0 1 1-5 6M-16 9H-3a4 4 0 1 1-4 5" ${L}/>`,
  wagen: `<path d="M-17-9H3V8H-17Z" fill="#6a3fb5" stroke="#0c2c47" stroke-width="2.200" stroke-linejoin="round"/><path d="M3-4H11L17 3V8H3Z" fill="#ffc21f" stroke="#0c2c47" stroke-width="2.200" stroke-linejoin="round"/><circle cx="-10" cy="9" r="4" fill="#fff" stroke="#0c2c47" stroke-width="2.400"/><circle cx="9" cy="9" r="4" fill="#fff" stroke="#0c2c47" stroke-width="2.400"/>`,
};
