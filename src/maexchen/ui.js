// Der Tisch. Zeichnet nur, was der Spielleiter schickt. Alle Klassen beginnen mit mx-, weil styles.css überall gilt.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { askRoll, throwDice } from '../ui/dice.js';
import { nameOf } from '../names.js';
import { MIXED, PAIRS, TOP, beats, higher, lastClaim, valueOf } from './rules.js';
import { MENU, cloth, cup, die, mat, mugs } from './art.js';
import { esc, headline, prompt, rulesHTML, valueName, verdict } from './text.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const CLOSE = '<button type="button" class="mx-b" data-ui="close">Schließen</button>';

// ---------- Ansage wählen ----------
// Vorauswahl: die Wahrheit, wenn sie reicht, sonst das Kleinste, was geht.
export const startValue = (cur, has) => (has !== null && beats(has, cur) ? has : higher(cur)[0]);
// Reihen der Auswahl: gemischte Werte oder Pasche, höchstens sieben nebeneinander.
export function valueRows(cur, pairs) {
  const l = (pairs ? PAIRS : MIXED).filter((v) => beats(v, cur));
  if (l.length <= 7) return l.length ? [l] : [];
  const h = Math.ceil(l.length / 2);
  return [l.slice(0, h), l.slice(h)];
}

export class Board {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, m: null, p: null, lost: false, sent: false, sel: null, pairs: false, blind: false, ask: null, askKey: null, open: true, timers: new Set(), html: {}, cupIs: '' });
    root.innerHTML = `<div class="mx">
      <div class="mx-top"><header class="mx-head"><button type="button" class="mx-i" data-ui="menu" aria-label="Menü">${MENU}</button><div class="mx-title"><b>${esc(nameOf('maexchen'))}</b><span class="mx-sub"></span></div><button type="button" class="mx-i" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="mx-warn" role="status"></div><div class="mx-seats"></div></div>
      <div class="mx-table">${cloth()}<div class="mx-stage">${mat()}<div class="mx-dice"></div><p class="mx-under"></p>${cup()}</div><div class="mx-say" hidden></div><div class="mx-end"></div></div>
      <div class="mx-pan"><div class="mx-in"><div class="mx-talk" role="status"></div><div class="mx-ctl"></div><div class="mx-ask"></div><div class="mx-more"></div></div></div>
      <div class="mx-lay" hidden></div></div>`;
    this.el = root.firstElementChild;
    const q = (s) => this.el.querySelector(s);
    Object.assign(this, { diceEl: q('.mx-dice'), askEl: q('.mx-ask'), layEl: q('.mx-lay'), subEl: q('.mx-sub'), sayEl: q('.mx-say'), tableEl: q('.mx-table') });
    this.el.addEventListener('click', (e) => this.click(e));
    this.keys = (e) => { if (e.key === 'Escape' && !this.layEl.hidden) this.close(); };
    document.addEventListener('keydown', this.keys);
    this.size = new ResizeObserver(() => this.placeSay());
    this.size.observe(this.tableEl);
    this.tick = setInterval(() => this.clock(), 500);
  }
  connect(p) { this.p = p; if (this.v) this.render(); }
  destroy() {
    document.removeEventListener('keydown', this.keys);
    clearInterval(this.tick);
    this.size.disconnect();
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
  get mine() { const { v } = this; return v.me !== null && v.turn === v.me; }
  get cur() { const c = lastClaim(this.v); return c ? c.v : null; }

  show(v, m) {
    const old = this.v;
    this.v = v; this.m = m; this.sent = false;
    this.deadline = m.left === null || m.left === undefined ? null : Date.now() + m.left;
    const key = `${v.round}/${v.phase}/${v.claims.length}/${v.turn}/${v.roller}`;
    if (key !== this.key) {
      this.key = key; this.blind = false;
      if (this.mine && v.phase === 'sagen') this.choose(startValue(this.cur, valueOf(v.my)));
      if (v.phase === 'sagen') this.roll(!old);
      if (v.phase === 'offen') this.reveal(!old); else this.open = true;
      if (old && v.claims.length > old.claims.length && v.round === old.round) sfx.chip();
      if (old && this.mine && v.phase !== 'sagen') sfx.turn();
      if (old && v.phase === 'ende' && v.places[v.me] === 1) sfx.win();
    }
    this.render();
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.sent = false; this.askKey = null; this.ctx.toast(err); }
    if (this.v) this.render();
  }
  act(a) { if (!this.p || this.sent) return; this.sent = true; this.p.act(a); if (this.v) this.render(); }
  choose(x) { this.sel = x; this.pairs = PAIRS.includes(x) || !MIXED.some((y) => beats(y, this.cur)); }

  // Der Becher wackelt. Wer gewürfelt hat, sieht danach seine Würfel fallen.
  roll(quick) {
    const { v } = this; const id = {}; this.rollId = id;
    delete this.html['.mx-dice']; this.diceEl.innerHTML = '';
    if (quick || calm()) { this.shaking = false; return; }
    this.shaking = true;
    sfx.deal(6);
    this.later(620, () => {
      if (this.rollId !== id) return;
      this.shaking = false;
      if (v.my && this.v.phase === 'sagen') { this.falling = true; throwDice(this.diceEl, v.my, { draw: die, ms: 700 }).then(() => { if (this.rollId !== id) return; this.falling = false; this.diceEl._dice = null; if (this.v) this.render(); }); }
      this.render();
    });
  }
  // Aufdecken: kurz spannend, dann hebt sich der Becher, dann steht das Urteil da.
  reveal(quick) {
    const { v } = this;
    this.falling = false; this.shaking = false; this.rollId = {};
    this.open = quick || calm() || v.res.t === 'glaub';
    if (this.open) { if (!quick) sfx.bomb(); return; }
    this.later(1000, () => { if (this.v.phase !== 'offen' || this.v.round !== v.round) return; this.open = true; sfx[v.res.loser === v.me ? 'bomb' : 'magic'](); this.render(); });
  }

  // ---------- Zeichnen ----------
  render() {
    const { v } = this;
    this.el.className = `mx mx-p-${v.phase}${v.p.length > 4 ? ' mx-many' : ''}${this.mine ? ' mx-go' : ''}${this.mine || ['offen', 'ende'].includes(v.phase) ? '' : ' mx-idle'}`;
    this.clock();
    this.renderWarn();
    this.renderSeats();
    this.renderStage();
    this.set('.mx-end', v.phase === 'ende' ? this.endHTML() : '');
    const [big, small] = v.phase === 'offen' ? (this.open ? verdict(v) : ['Becher hoch!', `${v.res.by === v.me ? 'Du glaubst' : v.p[v.res.by].name + ' glaubt'} es nicht.`]) : prompt(v);
    const out = v.me !== null && !v.p[v.me].lives && !['offen', 'ende'].includes(v.phase);
    this.set('.mx-talk', big ? `<p class="mx-big">${esc(big)}</p><p class="mx-sm">${out ? 'Du bist raus und schaust zu.' : esc(small)}</p>` : '');
    this.set('.mx-ctl', this.ctlHTML());
    this.renderAsk();
    this.set('.mx-more', this.moreHTML());
  }
  clock() {
    const { v } = this;
    if (!v) return;
    const left = this.deadline === null ? null : Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));
    const text = headline(v) + (left === null ? '' : `, noch ${left} s`);
    if (this.subEl.textContent !== text) this.subEl.textContent = text;
  }
  renderWarn() {
    const { v, m } = this;
    const out = [];
    if (this.lost) out.push('Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.');
    if (v.me !== null && m.away[v.me] === 'computer') out.push('Für dich spielt gerade ein Computer. <button type="button" data-ui="back">Selbst weiterspielen</button>');
    this.set('.mx-warn', out.map((t) => `<p>${t}</p>`).join(''));
  }
  renderSeats() {
    const { v, m } = this; const N = v.p.length;
    // Sitzordnung ab mir: Rechts neben mir steht, wer nach mir dran ist.
    const order = v.p.map((_, i) => ((v.me ?? 0) + i) % N);
    const hold = v.phase === 'offen' && !this.open; // Verlust erst zeigen, wenn der Becher oben ist
    this.el.querySelector('.mx-seats').style.setProperty('--cols', N <= 4 ? N : Math.ceil(N / 2));
    this.set('.mx-seats', order.map((i) => {
      const p = v.p[i]; const lost = v.phase === 'offen' && i === v.res.loser;
      const n = p.lives + (hold && lost ? v.res.cost : 0);
      const tag = this.p && this.p.isHost && !p.bot && p.lives && i !== v.me ? 'button type="button"' : 'div';
      return `<${tag} class="mx-st${v.turn === i ? ' mx-on' : ''}${n ? '' : ' mx-out'}${lost && !hold ? ' mx-hit' : ''}" data-at="${i}" ${tag === 'div' ? '' : 'data-ui="seat"'}><b>${i === v.me ? 'Du' : esc(p.name)}</b>${mugs(n, v.cfg.lives)}${m.away[i] ? `<span class="mx-aw">${m.away[i] === 'offline' ? 'offline' : 'Computer'}</span>` : ''}</${tag.split(' ')[0]}>`;
    }).join(''));
  }
  renderStage() {
    const { v } = this; const r = v.res;
    const up = v.phase === 'offen' && this.open && r.dice;
    const see = v.phase === 'sagen' && v.my && !this.shaking;
    this.el.querySelector('.mx-stage').dataset.cup = this.shaking ? 'shake' : up || see ? 'tip' : v.phase === 'wurf' ? 'wait' : 'down';
    if (!this.falling) this.set('.mx-dice', (up ? r.dice : see ? v.my : []).map((d) => `<span class="die-box">${die(d)}</span>`).join(''));
    this.diceEl.classList.add('dice');
    this.set('.mx-under', see ? 'Nur für dich' : '');
    // Sprechblase unter dem, der zuletzt angesagt hat
    const c = lastClaim(v); const show = c && v.phase !== 'ende';
    this.sayEl.hidden = !show;
    if (show) {
      const before = v.claims.length > 1 ? v.claims[v.claims.length - 2].v : null;
      this.set('.mx-say', `<i></i><span class="mx-who">${c.seat === v.me ? 'Du' : esc(v.p[c.seat].name)}</span><span>${c.seat === v.me ? 'sagst' : 'sagt'}: <b>${esc(valueName(c.v))}</b></span>${c.blind ? '<small>ungesehen</small>' : before !== null ? `<small>vorher ${esc(valueName(before))}</small>` : ''}`);
      this.sayAt = c.seat;
      this.placeSay();
    }
  }
  placeSay() {
    if (this.sayEl.hidden || !this.v) return;
    const card = this.el.querySelector(`[data-at="${this.sayAt}"]`);
    if (!card) return;
    // Wird es eng, fällt zuerst die vorige Ansage weg, dann wird der Name gekürzt.
    this.sayEl.classList.remove('mx-tight');
    const who = this.sayEl.querySelector('.mx-who');
    if (who.scrollWidth > who.clientWidth) this.sayEl.classList.add('mx-tight');
    const t = this.tableEl.getBoundingClientRect(); const s = card.getBoundingClientRect(); const w = this.sayEl.offsetWidth;
    const x = s.left + s.width / 2 - t.left; const left = Math.max(8, Math.min(t.width - w - 8, x - w / 2));
    this.sayEl.style.left = left + 'px';
    this.sayEl.style.setProperty('--tip', Math.max(20, Math.min(w - 20, x - left)) + 'px');
  }
  endHTML() {
    const { v } = this;
    const list = v.p.map((p, i) => ({ p, i, at: v.places[i] })).sort((a, b) => a.at - b.at);
    const w = list[0];
    return `<div class="mx-card"><p class="mx-win">${w.i === v.me ? 'Du gewinnst!' : esc(w.p.name) + ' gewinnt!'}</p><ol class="mx-pl">${list.map(({ p, i, at }) => `<li class="${at === 1 ? 'mx-first' : ''}"><span>${at}.</span><b>${i === v.me ? 'Du' : esc(p.name)}</b><small>${p.wins === 1 ? '1 Sieg' : p.wins + ' Siege'}</small></li>`).join('')}</ol></div>`;
  }

  // ---------- Bedienung ----------
  get dis() { return this.sent || this.lost ? 'disabled' : ''; }
  picker(ui, text) {
    const cur = this.cur; const chip = (x) => `<button type="button" class="mx-c${this.sel === x ? ' mx-sel' : ''}" data-ui="value" data-v="${x}" aria-pressed="${this.sel === x}">${x === TOP ? esc(valueName(x)) : x}</button>`;
    const other = (this.pairs ? MIXED : PAIRS).some((x) => beats(x, cur));
    return `<div class="mx-vals">${valueRows(cur, this.pairs).map((r) => `<div>${r.map(chip).join('')}</div>`).join('')}<div>${other ? `<button type="button" class="mx-c" data-ui="kind">${this.pairs ? 'Kein Pasch' : 'Pasch'}</button>` : ''}${chip(TOP)}</div></div>
<button type="button" class="mx-b mx-hot" data-ui="${ui}" ${this.dis}>${esc(valueName(this.sel))} ${text}</button>`;
  }
  ctlHTML() {
    const { v } = this;
    const wait = (t) => `<p class="mx-wait">${esc(t)}</p>`;
    if (v.phase === 'ende') return v.host === v.me && v.me !== null ? `<button type="button" class="mx-b mx-hot" data-ui="again" ${this.dis}>Noch eine Partie</button><button type="button" class="mx-b" data-ui="lobby">Zum Warteraum</button>` : wait('Der Spielleiter kann noch eine Partie starten.');
    if (v.phase === 'offen') {
      if (v.me === null || !v.need.includes(v.me)) return wait('Gleich geht es weiter.');
      const left = v.need.filter((i) => !v.ready.includes(i) && i !== v.me).map((i) => v.p[i].name);
      return v.ready.includes(v.me) ? wait(left.length ? `Warte auf ${left.join(', ')}` : 'Gleich geht es weiter.') : `<button type="button" class="mx-b mx-hot" data-ui="go" ${this.open ? this.dis : 'disabled'}>Weiter</button>`;
    }
    if (!this.mine) return '';
    if (v.phase === 'sagen') return this.shaking ? '' : this.picker('say', 'ansagen');
    if (v.phase !== 'wahl') return '';
    if (this.blind) return `${this.picker('pass', v.my ? 'ansagen' : 'ungesehen ansagen')}<button type="button" class="mx-l" data-ui="unblind">Doch nicht</button>`;
    return `<button type="button" class="mx-b mx-hot" data-ui="doubt" ${this.dis}>${this.cur === TOP ? 'Nachsehen' : 'Glaub ich nicht!'}</button>${this.cur === TOP ? `<button type="button" class="mx-b" data-ui="trust" ${this.dis}>Glauben, ein Leben weg</button>` : ''}`;
  }
  moreHTML() {
    const { v } = this;
    return this.mine && v.phase === 'wahl' && v.cfg.blind && !this.blind && this.cur !== TOP ? `<button type="button" class="mx-l" data-ui="blind" ${this.dis}>${v.my ? 'Becher so weitergeben' : 'Ungesehen weitergeben'}</button>` : '';
  }
  // Schütteln oder Knopf. Als Antwort auf eine Ansage heißt Würfeln: Ich glaube es.
  renderAsk() {
    const { v } = this;
    const on = this.mine && !this.lost && !this.sent && (v.phase === 'wurf' || (v.phase === 'wahl' && this.cur !== TOP && !this.blind));
    const key = on ? `${v.round}/${v.phase}/${v.claims.length}` : null;
    if (key === this.askKey) return;
    this.stopAsk();
    this.askKey = key;
    if (key) this.ask = askRoll(this.askEl, { mode: v.cfg.roll, label: v.phase === 'wurf' ? 'Würfeln' : 'Glauben und würfeln', hint: v.phase === 'wurf' ? 'Schüttle dein Handy' : 'Schütteln heißt glauben', onRoll: () => { this.ask = null; this.act({ t: 'wurf' }); } });
  }
  stopAsk() { if (this.ask) this.ask.stop(); this.ask = null; }

  // ---------- Eingaben ----------
  click(e) {
    const b = e.target.closest('button');
    if (!b || !this.v) { if (e.target === this.layEl) this.close(); return; }
    switch (b.dataset.ui) {
      case 'value': this.sel = Number(b.dataset.v); this.redraw(b); break;
      case 'kind': { this.pairs = !this.pairs; const l = valueRows(this.cur, this.pairs)[0]; const has = this.v.my ? valueOf(this.v.my) : null; this.sel = l.includes(has) ? has : l[0]; this.redraw(b); break; }
      case 'say': this.act({ t: 'sag', v: this.sel }); break;
      case 'pass': this.act({ t: 'blind', v: this.sel }); break;
      case 'blind': this.blind = true; this.choose(startValue(this.cur, this.v.my ? valueOf(this.v.my) : null)); this.render(); break;
      case 'unblind': this.blind = false; this.render(); break;
      case 'doubt': this.act({ t: 'zweifel' }); break;
      case 'trust': this.act({ t: 'glaub' }); break;
      case 'go': this.act({ t: 'weiter' }); break;
      case 'again': this.act({ t: 'nochmal' }); break;
      case 'back': this.p.back(); break;
      case 'seat': this.seatSheet(Number(b.dataset.at)); break;
      case 'proxy': this.close(); this.p.setProxy(Number(b.dataset.seat), !!b.dataset.on); break;
      case 'menu': this.menu(); break;
      case 'rules': this.sheet(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'close': this.close(); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip(); this.menu();
        break;
      case 'stop': this.sheet('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die Partie ist dann weg, der Raum bleibt.</p><button type="button" class="mx-b mx-hot" data-ui="lobby">Beenden</button><button type="button" class="mx-b" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }
  // Neu zeichnen, ohne dass Tastatur und Vorleseprogramm den Knopf verlieren.
  redraw(b) {
    const { ui, v } = b.dataset;
    this.render();
    const x = this.el.querySelector(`[data-ui="${ui}"]${v ? `[data-v="${v}"]` : ''}`);
    if (x && !x.disabled) x.focus({ preventScroll: true });
  }

  // ---------- Blätter ----------
  menu() {
    const m = (ui, label) => `<button type="button" class="mx-b" data-ui="${ui}">${label}</button>`;
    this.sheet(`<h3>Menü</h3>${m('rules', 'Regeln')}${m('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${this.p && this.p.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}${m('close', 'Schließen')}`);
  }
  seatSheet(i) {
    const p = this.v.p[i];
    if (!p) return;
    const on = this.m.away[i] === 'computer';
    this.sheet(`<h3>${esc(p.name)}</h3><p>${on ? 'Hier spielt gerade ein Computer.' : 'Dauert es zu lange? Dann kann ein Computer den Platz übernehmen, bis die Person zurück ist.'}</p><button type="button" class="mx-b mx-hot" data-ui="proxy" data-seat="${i}" data-on="${on ? '' : 1}">${on ? 'Platz zurückgeben' : 'Computer spielen lassen'}</button>${CLOSE}`);
  }
  sheet(html) {
    if (this.layEl.hidden) this.from = document.activeElement;
    this.layEl.innerHTML = `<div class="mx-sheet" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    this.layEl.querySelector('button').focus({ preventScroll: true });
  }
  close() {
    this.layEl.hidden = true;
    this.layEl.innerHTML = '';
    if (this.from && this.from.isConnected) this.from.focus({ preventScroll: true });
  }
}
