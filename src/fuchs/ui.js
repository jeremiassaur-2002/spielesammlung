// Der Tisch des Fuchs-Würfelspiels. Zeichnet nur, was der Spielleiter schickt.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { askRoll, throwDice } from '../ui/dice.js';
import { nameOf } from '../names.js';
import { legalBid, matches, minCount } from './rules.js';
import { tip } from './bots.js';
import { ICON, cup, die, foxSVG, shaker } from './art.js';
import { esc, bidText, claim, diceWord, faceName, rulesHTML, tipText, turnText, verdict } from './text.js';

// ---------- Gebot einstellen ----------
// cur: Gebot auf dem Tisch oder null, sel: gerade eingestellt. Ergebnis ist immer erlaubt oder null.
const fit = (cur, n, v, total) => { const k = Math.max(n, minCount(cur, v)); return k <= total ? { n: k, v } : null; };
export function startBid(cur, total) {
  if (!cur) return { n: Math.max(1, Math.floor(total / 4)), v: 2 };
  return fit(cur, 1, cur.v, total) || [2, 3, 4, 5, 6, 1].map((v) => fit(cur, 1, v, total)).find(Boolean) || null;
}
export const stepBid = (cur, sel, d, total) => (legalBid(cur, sel.n + d, sel.v, total) ? { n: sel.n + d, v: sel.v } : sel);
export function faceBid(cur, sel, v, total) {
  if ((v === 1) !== (sel.v === 1)) return fit(cur, cur ? 1 : v === 1 ? Math.ceil(sel.n / 2) : Math.min(total, sel.n * 2 - 1), v, total);
  return fit(cur, Math.min(total, minCount(cur, v) + sel.n - minCount(cur, sel.v)), v, total);
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const CLOSE = '<button type="button" class="fb" data-ui="close">Schließen</button>';
const pips = (n, max) => `<span class="pips" role="img" aria-label="${diceWord(n).replace('einen', 'ein')}">${Array.from({ length: Math.max(n, max) }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

export class Board {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, m: null, p: null, lost: false, sent: false, sel: null, picks: new Set(), hint: null, ask: null, askKey: null, threw: null, rolling: false, count: null, timers: new Set(), html: {} });
    root.innerHTML = `<div class="ff">
      <header class="fh"><button type="button" class="fi" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="ft"><b>${esc(nameOf('fuchs'))}</b><span class="sub"></span></div><button type="button" class="fi" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="warn" role="status"></div>
      <div class="leute"></div>
      <div class="mid" aria-live="polite"></div>
      <div class="tray"><div class="tcup">${cup({ a: '#8a4a20', b: '#743b17', c: '#b56a34', fox: true })}</div><div class="mine"></div><div class="open"></div><p class="note"></p></div>
      <div class="foot"><div class="ask"></div><div class="ctl"></div></div>
      <div class="lay" hidden></div></div>`;
    this.el = root.firstElementChild;
    const q = (s) => this.el.querySelector(s);
    Object.assign(this, { mineEl: q('.mine'), askEl: q('.ask'), layEl: q('.lay'), subEl: q('.sub') });
    this.el.addEventListener('click', (e) => this.click(e));
    this.keys = (e) => { if (e.key === 'Escape' && !this.layEl.hidden) this.close(); };
    document.addEventListener('keydown', this.keys);
    this.tick = setInterval(() => this.clock(), 500);
  }
  connect(p) { this.p = p; if (this.v) this.render(); }
  destroy() {
    document.removeEventListener('keydown', this.keys);
    clearInterval(this.tick);
    this.stopAsk();
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }
  later(ms, f) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); return t; }
  set(sel, html) {
    if (this.html[sel] === html) return;
    this.html[sel] = html;
    this.el.querySelector(sel).innerHTML = html;
  }

  // ---------- Neuer Stand ----------
  get myTurn() { return this.v.phase === 'bieten' && this.v.me !== null && this.v.turn === this.v.me; }
  get mustRoll() { const { v } = this; return v.me !== null && ((v.phase === 'wurf' && v.p[v.me].n > 0 && !v.rolled[v.me]) || (v.phase === 'nachwurf' && v.turn === v.me)); }
  get cur() { return this.v.bids[this.v.bids.length - 1] || null; }

  show(v, m) {
    const old = this.v;
    this.v = v; this.m = m; this.sent = false;
    this.deadline = m.left === null || m.left === undefined ? null : Date.now() + m.left;
    const mine = `${v.phase}/${v.round}/${v.bids.length}/${v.turn}`;
    if (mine !== this.key) {
      this.key = mine; this.hint = null; this.picks.clear();
      this.sel = this.myTurn ? startBid(this.cur, v.total) : null;
      if (old && this.myTurn) sfx.turn();
      else if (old && v.bids.length > old.bids.length && v.round === old.round) sfx.chip();
    }
    // Neue eigene Würfel fallen lassen: am Anfang der Runde und nach dem Zeigen.
    const throwKey = v.my.length && !(v.phase === 'nachwurf' && v.turn === v.me) ? `${v.round}/${v.bids.filter((b) => b.seat === v.me && b.z).length}` : null;
    if (throwKey && this.threw !== throwKey) {
      const first = this.threw === null && old === null; // nach dem Neuladen liegen sie schon
      this.threw = throwKey;
      if (!first) this.throwMine();
    }
    if (v.phase === 'offen') { if (this.openKey !== v.round) this.reveal(!old); } else { this.openKey = null; this.count = null; }
    if (v.phase === 'ende' && old && old.phase !== 'ende') { this.threw = null; if (v.places[v.me] === 1) sfx.win(); }
    this.render();
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.sent = false; this.askKey = null; this.ctx.toast(err); }
    if (this.v) this.render();
  }
  act(a) { if (!this.p || this.sent) return; this.sent = true; this.p.act(a); if (this.v) this.render(); }

  throwMine() {
    const { v } = this;
    this.rolling = true; const id = {}; this.throwId = id;
    delete this.html['.mine'];
    sfx.deal(v.my.length);
    throwDice(this.mineEl, v.my, { draw: die }).then(() => { if (this.throwId !== id) return; this.rolling = false; this.mineEl._dice = null; if (this.v) this.render(); });
  }
  // Aufdecken: Die passenden Würfel leuchten einer nach dem anderen auf, dann steht das Urteil da.
  reveal(quick) {
    const { v } = this;
    this.openKey = v.round;
    const all = v.res.count;
    this.count = quick || calm() ? all : -1; // −1: Becher gehen hoch
    if (this.count === all) return;
    const step = Math.max(110, Math.min(380, 2600 / Math.max(1, all)));
    const next = () => {
      if (this.openKey !== v.round) return;
      this.count++;
      if (this.count) sfx.chip();
      this.render();
      if (this.count < all) this.later(step, next);
    };
    this.later(900, next);
  }
  get counted() { return this.count !== null && this.count >= this.v.res.count; }

  // ---------- Zeichnen ----------
  render() {
    const { v } = this;
    const open = v.phase === 'offen'; const end = v.phase === 'ende';
    const watch = v.me === null || (!v.my.length && !v.p[v.me].shown.length);
    this.el.className = `ff p-${v.phase}${watch || open || end ? ' notray' : ''}${v.p.length > 5 ? ' many' : ''}${this.myTurn ? ' go' : ''}`;
    this.clock();
    this.renderWarn();
    this.renderSeats();
    this.set('.mid', open ? this.openHTML() : end ? this.endHTML() : this.midHTML());
    this.renderTray();
    this.renderAsk();
    this.set('.ctl', this.ctlHTML());
  }
  clock() {
    const { v } = this;
    if (!v) return;
    const left = this.deadline === null ? null : Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));
    const base = v.phase === 'ende' ? 'Die Partie ist vorbei' : `Runde ${v.round}, ${v.total} Würfel`;
    const text = left === null || !this.m ? (v.phase === 'ende' ? base : base + ' im Spiel') : `${base}, noch ${left} s`;
    if (this.subEl.textContent !== text) this.subEl.textContent = text;
  }
  renderWarn() {
    const { v, m } = this;
    const out = [];
    if (this.lost) out.push('Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.');
    if (v.me !== null && m.away[v.me] === 'computer') out.push('Für dich spielt gerade ein Computer. <button type="button" data-ui="back">Selbst weiterspielen</button>');
    this.set('.warn', out.map((t) => `<p>${t}</p>`).join(''));
  }
  renderSeats() {
    const { v, m } = this; const N = v.p.length;
    // Die anderen in Sitzordnung: Wer links steht, ist nach mir dran.
    const order = v.me === null ? v.p.map((_, i) => i) : Array.from({ length: N - 1 }, (_, i) => (v.me + 1 + i) % N);
    const cards = order.map((i) => {
      const p = v.p[i];
      const last = v.bids.filter((b) => b.seat === i).pop();
      const on = v.turn === i;
      const gone = !p.n && v.phase !== 'offen';
      const say = gone ? 'raus' : v.phase === 'wurf' ? '' : last ? bidText(last.n, last.v) : '';
      const mark = v.phase === 'wurf' && p.n ? `<span class="mk" role="img" aria-label="${v.rolled[i] ? 'fertig' : 'würfelt noch'}">${v.rolled[i] ? ICON.check : ICON.wait}</span>` : '';
      const away = m.away[i] ? `<span class="aw">${m.away[i] === 'offline' ? 'offline' : 'Computer'}</span>` : '';
      const tag = this.p && this.p.isHost && !p.bot && p.n && i !== v.me ? 'button type="button"' : 'div';
      return `<${tag} class="st${on ? ' on' : ''}${gone ? ' gone' : ''}" ${tag === 'div' ? '' : `data-ui="seat" data-seat="${i}"`}><span class="cw">${cup()}${mark}</span><span class="tx"><b>${esc(p.name)}</b>${pips(p.n, v.cfg.dice)}<small>${esc(say)}</small></span>${away}${p.shown.length ? `<span class="sh">${p.shown.map(die).join('')}</span>` : ''}</${tag.split(' ')[0]}>`;
    });
    const n = order.length;
    this.el.querySelector('.leute').style.setProperty('--cols', n <= 4 ? n : Math.ceil(n / 2));
    this.set('.leute', cards.join(''));
  }
  midHTML() {
    const { v } = this; const b = this.cur;
    if (v.phase === 'wurf') {
      if (this.mustRoll) return `${shaker()}<p class="big">${v.round === 1 ? 'Alle würfeln' : 'Neue Runde'}</p><p class="sm">Du hast ${v.p[v.me].n === 1 ? 'noch einen Würfel' : diceWord(v.p[v.me].n)}. Nur du siehst, was fällt.</p>`;
      return `<p class="sm">${esc(turnText(v))}</p>`;
    }
    if (!b) return this.myTurn ? '<p class="big">Du beginnst</p><p class="sm">Wie viele Würfel einer Zahl liegen unter allen Bechern zusammen?</p>' : `<p class="big">${esc(v.p[v.turn].name)} beginnt</p>`;
    const [small, big] = claim(v, b);
    const k = Math.min(b.n, 12);
    return `<p class="sm">${esc(small)}</p><p class="big">${esc(big)}</p><div class="row${k > 6 ? ' two' : ''}" style="--k:${k > 6 ? Math.ceil(k / 2) : k}">${Array(k).fill(die(b.v)).join('')}</div>${b.n > 12 ? `<p class="sm xt">und ${b.n - 12} mehr</p>` : ''}${b.z ? `<p class="sm xt">${b.seat === v.me ? 'Du hast' : esc(v.p[b.seat].name) + ' hat'} ${diceWord(b.z)} gezeigt.</p>` : ''}`;
  }
  openHTML() {
    const { v } = this; const r = v.res;
    let lit = 0; const upto = Math.max(0, this.count);
    const rows = v.p.map((p, i) => {
      const own = [...v.dice[i], ...p.shown];
      if (!own.length) return '';
      return `<div class="rw"><span class="nm">${i === v.me ? 'Du' : esc(p.name)}</span><span class="ds">${own.map((d) => { const hit = matches(d, r.v); const on = hit && lit++ < upto; return `<span class="d${on ? ' hit' : ''}">${die(d)}</span>`; }).join('')}</span><span class="ls">${this.counted && r.loss[i] ? `−${r.loss[i]}` : ''}</span></div>`;
    }).join('');
    const [head, sub] = verdict(v);
    const who = r.doubter === v.me ? 'Du glaubst' : `${esc(v.p[r.doubter].name)} glaubt`;
    return `<p class="sm">${who} ${r.bidder === v.me ? 'dir' : esc(v.p[r.bidder].name)} nicht: mindestens ${esc(bidText(r.n, r.v))}?</p><p class="big cnt">${this.count < 0 ? 'Becher hoch!' : `${this.count} ${faceName(r.v, this.count)}`}</p><div class="rows">${rows}</div><div class="vd${this.counted ? ' in' : ''}"><b>${esc(head)}</b><span>${esc(sub)}</span></div>`;
  }
  endHTML() {
    const { v } = this;
    const list = v.p.map((p, i) => ({ p, i, at: v.places[i] })).sort((a, b) => a.at - b.at);
    const w = list[0];
    return `${foxSVG('win')}<p class="big">${w.i === v.me ? 'Du gewinnst!' : esc(w.p.name) + ' gewinnt!'}</p><ol class="pl">${list.map(({ p, i, at }) => `<li class="${at === 1 ? 'first' : ''}"><span>${at}.</span><b>${i === v.me ? 'Du' : esc(p.name)}</b><small>${p.wins === 1 ? '1 Sieg' : p.wins + ' Siege'}</small></li>`).join('')}</ol>`;
  }
  renderTray() {
    const { v } = this;
    const show = v.me === null ? [] : v.p[v.me].shown;
    const pick = this.myTurn && v.cfg.show && v.my.length > 1;
    if (!this.rolling) {
      this.mineEl.classList.add('dice');
      this.set('.mine', v.my.map((d, i) => (pick ? `<button type="button" class="die-box${this.picks.has(i) ? ' up' : ''}" data-ui="pick" data-i="${i}" aria-pressed="${this.picks.has(i)}">${die(d)}</button>` : `<span class="die-box">${die(d)}</span>`)).join(''));
    }
    this.mineEl.style.setProperty('--n', Math.max(5, v.my.length));
    this.set('.open', show.length ? `<span>Offen:</span>${show.map(die).join('')}` : '');
    this.set('.note', pick ? (this.picks.size ? 'Diese legst du offen hin, den Rest wirfst du neu.' : 'Antippen, um Würfel offen hinzulegen') : v.phase === 'nachwurf' && v.turn === v.me ? 'Diese Würfel wirfst du neu.' : v.bids.length || this.myTurn ? '' : 'Nur du siehst deine Würfel. Ein Fuchs zählt als jede Zahl.');
  }
  renderAsk() {
    const { v } = this;
    const key = this.mustRoll && !this.lost ? `${v.round}/${v.phase}/${v.bids.length}` : null;
    if (key === this.askKey) return;
    this.stopAsk();
    this.askKey = key;
    if (key) this.ask = askRoll(this.askEl, { mode: v.cfg.roll, label: v.phase === 'nachwurf' ? 'Neu würfeln' : 'Würfeln', hint: 'Schüttle dein Handy', onRoll: () => { this.ask = null; this.act({ t: 'wurf' }); } });
  }
  stopAsk() { if (this.ask) this.ask.stop(); this.ask = null; }

  ctlHTML() {
    const { v } = this; const me = v.me; const b = this.cur;
    const dis = this.sent || this.lost ? 'disabled' : '';
    const wait = (t) => `<p class="wait">${esc(t)}</p>`;
    if (v.phase === 'ende') return `<div class="btns">${v.host === me && me !== null ? `<button type="button" class="fb hot" data-ui="again" ${dis}>Noch eine Partie</button><button type="button" class="fb" data-ui="lobby">Zum Warteraum</button>` : wait('Der Spielleiter kann noch eine Partie starten.')}</div>`;
    if (v.phase === 'offen') {
      if (me === null || !v.need.includes(me)) return wait('Gleich geht es weiter.');
      const left = v.need.filter((i) => !v.ready.includes(i) && i !== me).map((i) => v.p[i].name);
      return v.ready.includes(me) ? wait(left.length ? `Warte auf ${left.join(', ')}` : 'Gleich geht es weiter.') : `<div class="btns"><button type="button" class="fb hot" data-ui="go" ${this.counted ? dis : 'disabled'}>Weiter</button></div>`;
    }
    if (this.mustRoll) return '';
    const doubt = (hot) => `<button type="button" class="fb ${hot ? 'hot' : 'line'}" data-ui="doubt" ${dis}>Glaub ich nicht!</button>`;
    if (!this.myTurn) {
      const any = v.phase === 'bieten' && v.cfg.doubt === 'jeder' && b && me !== null && v.p[me].n > 0 && b.seat !== me;
      const mine = me !== null && !v.p[me].n;
      return `${wait(v.phase === 'wurf' ? '' : (mine ? 'Du bist raus und schaust zu. ' : '') + turnText(v))}${any ? `<div class="btns">${doubt(false)}</div>` : ''}`;
    }
    const s = this.sel;
    if (!s) return `${wait('Höher geht es nicht mehr.')}<div class="btns">${doubt(true)}</div>`;
    const t = v.cfg.tips ? (this.hint ? `<p class="tip">${ICON.bulb}<span>${esc(tipText(v, this.hint))}</span></p>` : `<button type="button" class="tbtn" data-ui="tip">${ICON.bulb}Tipp</button>`) : '';
    const z = this.picks.size;
    return `<div class="say"><span class="lb">Dein Gebot</span>${this.hint ? '' : t}<span class="stp"><button type="button" data-ui="less" aria-label="weniger" ${legalBid(b, s.n - 1, s.v, v.total) ? '' : 'disabled'}>${ICON.minus}</button><output>${s.n}</output><button type="button" data-ui="more" aria-label="mehr" ${legalBid(b, s.n + 1, s.v, v.total) ? '' : 'disabled'}>${ICON.plus}</button></span></div>${this.hint ? t : ''}
<div class="faces">${[1, 2, 3, 4, 5, 6].map((f) => `<button type="button" data-ui="face" data-f="${f}" class="${s.v === f ? 'on' : ''}" aria-pressed="${s.v === f}" aria-label="${faceName(f)}" ${faceBid(b, s, f, v.total) ? '' : 'disabled'}>${die(f)}</button>`).join('')}</div>
<div class="btns"><button type="button" class="fb hot" data-ui="bid" ${dis}>${esc(bidText(s.n, s.v))} bieten${z ? `, ${z}&nbsp;zeigen` : ''}</button>${b ? doubt(false) : ''}</div>`;
  }

  // ---------- Eingaben ----------
  click(e) {
    const b = e.target.closest('button');
    if (!b || !this.v) { if (e.target === this.layEl) this.close(); return; }
    const { v } = this; const cur = this.cur;
    const change = (f) => { if (this.sel) { this.sel = f() || this.sel; this.redraw(b); } };
    switch (b.dataset.ui) {
      case 'less': change(() => stepBid(cur, this.sel, -1, v.total)); break;
      case 'more': change(() => stepBid(cur, this.sel, 1, v.total)); break;
      case 'face': change(() => faceBid(cur, this.sel, Number(b.dataset.f), v.total)); break;
      case 'pick': {
        const i = Number(b.dataset.i);
        if (this.picks.has(i)) this.picks.delete(i);
        else if (this.picks.size < v.my.length - 1) this.picks.add(i);
        else { this.ctx.toast('Mindestens ein Würfel wird neu geworfen.'); break; }
        this.redraw(b);
        break;
      }
      case 'tip': this.hint = tip(v); if (this.hint && this.hint.a.t === 'biete') this.sel = { n: this.hint.a.n, v: this.hint.a.v }; this.render(); break;
      case 'bid': if (this.sel) this.act({ t: 'biete', ...this.sel, ...(this.picks.size ? { z: [...this.picks] } : {}) }); break;
      case 'doubt': sfx.magic(); this.act({ t: 'zweifel', k: v.bids.length }); break;
      case 'go': this.act({ t: 'weiter' }); break;
      case 'again': this.act({ t: 'nochmal' }); break;
      case 'back': this.p.back(); break;
      case 'seat': this.seatSheet(Number(b.dataset.seat)); break;
      case 'proxy': this.close(); this.p.setProxy(Number(b.dataset.seat), !!b.dataset.on); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(v.cfg) + CLOSE); break;
      case 'close': this.close(); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip(); this.menu();
        break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die Partie ist dann weg, der Raum bleibt.</p><button type="button" class="fb hot" data-ui="lobby">Beenden</button><button type="button" class="fb" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }
  // Neu zeichnen, ohne dass Tastatur und Vorleseprogramm den Knopf verlieren.
  redraw(b) {
    const { ui, f, i } = b.dataset;
    this.render();
    const x = this.el.querySelector(`[data-ui="${ui}"]${f ? `[data-f="${f}"]` : ''}${i ? `[data-i="${i}"]` : ''}`);
    if (x && !x.disabled) x.focus({ preventScroll: true });
  }

  // ---------- Blätter ----------
  menu() {
    const m = (ui, label) => `<button type="button" class="fb" data-ui="${ui}">${label}</button>`;
    this.open(`<h3>Menü</h3>${m('rules', 'Regeln')}${m('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${this.p && this.p.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}${m('close', 'Schließen')}`);
  }
  seatSheet(i) {
    const p = this.v.p[i];
    if (!p) return;
    const on = this.m.away[i] === 'computer';
    this.open(`<h3>${esc(p.name)}</h3><p>${on ? 'Hier spielt gerade ein Computer.' : 'Dauert es zu lange? Dann kann ein Computer den Platz übernehmen, bis die Person zurück ist.'}</p><button type="button" class="fb hot" data-ui="proxy" data-seat="${i}" data-on="${on ? '' : 1}">${on ? 'Platz zurückgeben' : 'Computer spielen lassen'}</button>${CLOSE}`);
  }
  open(html) {
    if (this.layEl.hidden) this.from = document.activeElement;
    this.layEl.innerHTML = `<div class="sheet2" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    this.layEl.querySelector('button').focus({ preventScroll: true });
  }
  close() {
    this.layEl.hidden = true;
    this.layEl.innerHTML = '';
    if (this.from && this.from.isConnected) this.from.focus({ preventScroll: true });
  }
}
