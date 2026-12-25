// Der Tisch. Zeichnet nur, was der Spielleiter schickt. Alle Klassen beginnen mit wm-, weil styles.css überall gilt.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { askRoll, throwDice } from '../ui/dice.js';
import { nameOf } from '../names.js';
import { PLATES, canRoll, chanceOf, countOf, freeFaces, wormsOf, hasWorm, leftOf, offers, openPlates, sumOf, topOf, withFace } from './rules.js';
import { MENU, plateG, plateSVG, die, animalSVG, pantrySVG, wormSVG } from './art.js';
import { esc, eventText, faceName, pileText, plates, rulesHTML, sayText, takeLabel, winText } from './text.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const CLOSE = '<div class="wm-eb"><button type="button" class="wm-b" data-ui="close">Schließen</button></div>';
const PARTS = ['sub', 'warn', 'chips', 'tray', 'dice', 'say', 'go', 'take', 'time', 'end', 'lay'];
const LEVEL = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };
const REST_MS = 1000; // So lange muss das Handy nach einem Wurf ruhig sein, bevor Schütteln wieder zählt.

export class Table {
  constructor(root, ctx) {
    this.root = root; this.ctx = ctx; this.session = null;
    this.v = null; this.seen = 0; this.log = []; this.html = {}; this.timers = new Set(); this.lost = false;
    this.pick = null; // eigene Auswahl, bevor der Spielleiter sie bestätigt: { key, face }
    this.want = null; // nächster Zug, solange der letzte noch unterwegs ist: { key, a }
    this.sent = null; // Lage, in der schon ein Teller bestellt ist
    this.rolling = null; // { old }: Die Würfel rollen noch, Kammer und Stapel zeigen so lange den alten Stand. {}: Das Ergebnis ist noch unterwegs.
    this.fresh = null; // Teller, der gerade zu jemandem fliegt
    this.rest = 0; this.tapped = 0;
    this.ask = null; // Aufforderung zum Würfeln: { key, stop }
    root.innerHTML = `<div class="wm">
      <header class="wm-h"><button type="button" class="wm-i" data-ui="menu" aria-label="Menü">${MENU}</button><div class="wm-t"><h1>${esc(nameOf('wurm'))}</h1><p class="wm-sub"></p></div><button type="button" class="wm-i" data-ui="rules" aria-label="Regeln">?</button></header>
      <p class="wm-warn" role="status" hidden></p>
      <div class="wm-left"><div class="wm-chips"></div><div class="wm-shop">${pantrySVG()}</div></div>
      <div class="wm-tray"></div>
      <div class="wm-dice"></div>
      <div class="wm-say" aria-live="polite"></div>
      <div class="wm-acts"><div class="wm-go"></div><div class="wm-take"></div><div class="wm-time"></div></div>
      <div class="wm-end" hidden></div>
      <div class="wm-lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of PARTS) this[k + 'El'] = this.el.querySelector('.wm-' + k);
    this.spots = PLATES.map((b) => this.el.querySelector(`[data-plate="${b}"]`));
    this.el.addEventListener('click', () => { this.tapped = performance.now(); }, true);
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => { if (e.key === 'Escape' && !this.layEl.hidden) this.closeLay(); };
    document.addEventListener('keydown', this.onKey);
  }
  connect(session) { this.session = session; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    for (const t of this.timers) clearTimeout(t);
    this.stopAsk();
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(name, html) { if (this.html[name] === html) return false; this.html[name] = html; this[name + 'El'].innerHTML = html; return true; }

  // ---------- Neuer Stand ----------
  status({ err, lost }) {
    if (err) { this.pick = null; this.want = null; this.sent = null; this.rolling = null; this.stopAsk(); this.ctx.toast(err); if (this.v) this.render(); }
    if (lost !== undefined) { this.lost = lost; if (this.v) this.renderWarn(); }
  }
  show(view, m) {
    const old = this.v;
    // key: die Lage ohne die Auswahl. Bleibt sie gleich, gilt auch ein Zug noch, der gerade unterwegs ist.
    const v = { ...view, me: m.me, away: m.away, left: m.left, key: JSON.stringify([view.phase, view.turn, view.kept, view.dice, view.p.map((p) => p.pile.length)]) };
    this.v = v;
    if (this.pick && (this.pick.key !== v.key || (v.sel === this.pick.face && !this.want))) this.pick = null;
    if (this.sent !== v.key) this.sent = null;
    const evs = v.ev.filter((e) => e.i > this.seen);
    if (evs.length) this.seen = evs[evs.length - 1].i;
    const k = evs.findIndex((e) => e.e === 'wurf');
    this.fresh = null;
    if (old && k >= 0 && v.dice) {
      // Was vor dem Wurf geschah, steht gleich da. Das Ergebnis erst, wenn die Würfel liegen.
      this.tell(evs.slice(0, k));
      this.roll(v.dice, old, () => { this.tell(evs.slice(k)); this.effects(evs.slice(k)); if (v.phase === 'wahl') sfx.chip(); });
    } else {
      if (this.rolling && old && v.key !== old.key) this.rolling = null;
      this.tell(evs);
      if (old) this.effects(evs);
    }
    this.render();
    if (old && v.phase === 'start' && this.mine && old.phase !== 'start') sfx.turn();
    this.flush();
  }
  tell(evs) {
    for (const e of evs) { const t = eventText(e, this.v); if (t) this.log.push(t); }
    if (this.log.length > 120) this.log.splice(0, this.log.length - 120);
  }
  effects(evs) {
    for (const e of evs) {
      if (e.e === 'nimm') { if (e.from === null) sfx.win(); else sfx.magic(); this.fresh = e.plate; this.fly(e.plate, e.from === null ? this.spot(e.plate) : this.chip(e.from), () => this.chip(e.seat)); }
      if (e.e === 'patzer') { sfx.bomb(); if (e.back !== null) this.fly(e.back, this.chip(e.seat), () => this.spot(e.back)); }
    }
  }
  chip(seat) { return this.chipsEl.querySelector(`[data-seat="${seat}"]`); }
  spot(plate) { return this.spots[plate - 21]; }
  // Ein Teller fliegt sichtbar von einem Platz zum anderen.
  fly(plate, from, to) {
    if (!from || calm() || document.hidden) return;
    const a = from.getBoundingClientRect();
    requestAnimationFrame(() => {
      const target = to(); if (this.dead || !target) return;
      const b = target.getBoundingClientRect(); const o = this.el.getBoundingClientRect();
      const x = document.createElement('div');
      x.className = 'wm-fly'; x.innerHTML = plateSVG(plate); this.el.appendChild(x);
      const at = (r) => `translate(${r.x + r.width / 2 - o.x - 22}px, ${r.y + r.height / 2 - o.y - 32}px)`;
      const mid = `translate(${(a.x + a.width / 2 + b.x + b.width / 2) / 2 - o.x - 22}px, ${Math.min(a.y, b.y) - o.y - 40}px)`;
      x.animate([{ transform: at(a) + ' scale(1)' }, { transform: mid + ' scale(1.5) rotate(-12deg)' }, { transform: at(b) + ' scale(.8)' }], { duration: 620, easing: 'ease-in-out' }).finished.catch(() => {}).then(() => x.remove());
    });
  }

  // ---------- Züge ----------
  // Es ist immer nur ein Zug unterwegs. Kommt schon der nächste, wartet der jüngste auf die Antwort.
  send(a) { if (this.session.busy) this.want = { key: this.v.key, a }; else this.session.act(a); }
  flush() {
    if (!this.want || !this.session || this.session.busy) return;
    const { key, a } = this.want; this.want = null;
    if (key === this.v.key) this.session.act(a);
  }
  // Die Würfel fallen und bleiben auf dem Ergebnis des Spielleiters liegen.
  roll(dice, old, done) {
    const r = { old };
    if (!this.rolling) sfx.deal(6);
    this.rolling = r; this.html.dice = null;
    this.diceEl.innerHTML = '<div class="wm-cup"></div>';
    throwDice(this.diceEl.firstElementChild, dice, { ms: 700, draw: die }).then(() => {
      if (this.dead || this.rolling !== r) return;
      this.rolling = null; this.rest = performance.now() + REST_MS;
      done(); this.render();
    });
  }
  get free() { return this.mine && !this.rolling && this.sent === null && !!this.session; }
  goOn() {
    const v = this.now;
    if (!this.free || !(v.phase === 'start' || (v.phase === 'wahl' && v.sel !== null && canRoll(withFace(v, v.sel))))) return;
    this.rolling = {}; sfx.deal(6);
    this.stopAsk();
    this.send({ t: 'wurf', ...(v.phase === 'wahl' ? { face: v.sel } : {}) });
    this.render();
  }
  takePlate(plate) {
    const v = this.now;
    if (!this.free || v.phase !== 'wahl' || v.sel === null) return;
    this.sent = v.key;
    this.stopAsk();
    this.send({ t: 'nimm', face: v.sel, plate });
    this.render();
  }

  // ---------- Zeichnen ----------
  // Der Stand mit der eigenen, noch nicht bestätigten Auswahl.
  get now() { return this.pick && this.pick.key === this.v.key ? { ...this.v, sel: this.pick.face } : this.v; }
  get mine() { return this.v.me !== null && this.v.turn === this.v.me && (this.v.phase === 'start' || this.v.phase === 'wahl'); }
  render() {
    if (this.dead) return;
    const v = this.now;
    // Solange die Würfel rollen, verraten Kammer und Stapel noch nicht, was der Wurf angerichtet hat.
    const t = this.rolling && this.rolling.old ? { ...v, row: this.rolling.old.row, p: this.rolling.old.p, phase: 'wahl', res: null, sel: null } : v;
    this.el.classList.toggle('wm-mine', this.mine);
    this.el.classList.toggle('wm-touch', v.cfg.roll !== 'knopf' && navigator.maxTouchPoints > 0);
    this.kept = v.phase === 'wahl' && v.sel !== null && !this.rolling ? withFace(v, v.sel) : v.kept;
    this.off = v.phase === 'wahl' && v.sel !== null && !this.rolling ? offers(v, this.kept) : [];
    const n = openPlates(t).length;
    this.set('sub', v.phase === 'ende' ? 'Alles verteilt' : `Noch ${plates(n)} in der Kammer`);
    this.renderWarn();
    this.renderChips(t);
    this.renderShop(t);
    this.renderTray(v);
    this.renderDice(v);
    this.renderSay(v);
    this.renderActs(v);
    this.renderEnd();
  }
  renderWarn() {
    const v = this.v;
    const away = v.me !== null && v.away[v.me];
    let h = '';
    if (this.lost) h = 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.';
    else if (away) h = 'Ein Computer spielt gerade für dich. <button type="button" class="wm-l" data-ui="back">Selbst weiterspielen</button>';
    else if (v.me === null) h = 'Du schaust zu.';
    this.set('warn', h);
    this.warnEl.hidden = !h;
  }
  renderChips(v) {
    const n = v.p.length; const first = v.me === null ? 0 : v.me;
    this.chipsEl.dataset.n = n;
    this.set('chips', v.p.map((_, k) => (first + k) % n).map((i) => {
      const p = v.p[i]; const top = topOf(p); const on = v.turn === i && v.phase !== 'ende';
      const note = v.away[i] === 'offline' ? 'offline' : v.away[i] ? 'Computer spielt' : '';
      const rob = this.off.some((o) => o.from === i);
      const mood = on && v.phase === 'patzer' ? 'sauer' : '';
      return `<button type="button" class="wm-who${on ? ' wm-on' : ''}${note ? ' wm-gone' : ''}${rob ? ' wm-rob' : ''}" data-seat="${i}" aria-label="${esc(p.name)}, ${pileText(p)}${top === null ? '' : ', oben liegt die ' + top}${on ? ', ist dran' : ''}${note ? ', ' + note : ''}">${animalSVG(i, mood)}<span class="wm-n"><b>${i === v.me ? 'Du' : esc(p.name)}</b><small>${wormsOf(p)}<span> ${wormsOf(p) === 1 ? 'Wurm' : 'Würmer'}</span>${wormSVG}</small></span><span class="wm-top${top !== null && top === this.fresh ? ' wm-new' : ''}">${top === null ? '' : plateSVG(top)}</span></button>`;
    }).join(''));
  }
  renderShop(v) {
    PLATES.forEach((b, i) => {
      const g = this.spots[i]; const h = v.row[i] === 2 ? '' : plateG(b, { shut: v.row[i] === 1 });
      if (this.html['b' + b] !== h) { this.html['b' + b] = h; g.lastElementChild.innerHTML = h; }
      g.classList.toggle('wm-hit', this.off.some((o) => o.plate === b && o.from === null));
    });
  }
  // Was in diesem Zug schon beiseite liegt, dazu blass die aktuelle Auswahl.
  renderTray(v) {
    if (v.phase === 'ende') { this.set('tray', ''); return; }
    const old = v.kept.flatMap(([f, n]) => Array.from({ length: n }, () => `<i>${die(f)}</i>`));
    const neu = this.kept === v.kept ? [] : Array.from({ length: this.kept[this.kept.length - 1][1] }, () => `<i class="wm-ghost">${die(v.sel)}</i>`);
    const rest = Array.from({ length: Math.max(0, 8 - old.length - neu.length) }, () => '<i class="wm-hole"></i>');
    const sum = sumOf(this.kept);
    this.set('tray', `<div class="wm-kept">${[...old, ...neu, ...rest].join('')}</div><p class="wm-sum${hasWorm(this.kept) ? '' : ' wm-noworm'}" aria-label="Summe ${sum}${hasWorm(this.kept) ? '' : ', noch ohne Wurm'}">${sum}</p>`);
  }
  renderDice(v) {
    if (this.rolling && this.rolling.old) return; // throwDice zeichnet gerade
    const left = leftOf(v.kept);
    let h = '';
    if (this.rolling || v.phase === 'start') h = `<div class="wm-cup ${this.rolling ? 'wm-wait' : 'wm-idle'}">${[6, 3, 1, 5, 6, 2, 4, 6].slice(0, this.rolling ? leftOf(this.kept) : left).map((n) => `<span class="die-box">${die(n)}</span>`).join('')}</div>`;
    else if (v.phase !== 'ende') {
      const free = freeFaces(v); const me = this.mine && this.sent === null;
      h = `<div class="wm-groups" style="--d:${v.dice.length <= 3 ? 62 : v.dice.length <= 5 ? 54 : 46}px">${[...new Set(v.dice)].map((f) => {
        const n = countOf(v.dice, f); const ok = free.includes(f) && v.phase === 'wahl'; const on = v.sel === f;
        const pic = `<span class="wm-g">${`<i>${die(f)}</i>`.repeat(n)}</span>`;
        if (!ok) return `<div class="wm-pick wm-no" aria-label="${n} ${faceName(f, n)}, liegt schon beiseite">${pic}</div>`;
        return me ? `<button type="button" class="wm-pick${on ? ' wm-on' : ''}" data-face="${f}" aria-pressed="${on}" aria-label="${n} ${faceName(f, n)} beiseitelegen">${pic}</button>` : `<div class="wm-pick${on ? ' wm-on' : ''}">${pic}</div>`;
      }).join('')}</div>`;
    }
    this.set('dice', h);
  }
  renderSay(v) {
    let [big, small] = sayText(v);
    if (this.rolling) { big = this.v.turn === this.v.me ? 'Die Würfel rollen.' : `${v.p[v.turn].name} würfelt.`; small = ''; } else if (v.phase === 'start') small = this.log[this.log.length - 1] || 'Wer am Ende die meisten Würmer hat, gewinnt.';
    else if (v.cfg.chance && v.phase === 'wahl' && v.sel !== null && canRoll(this.kept)) small = `Der nächste Wurf klappt zu ${Math.min(99, Math.round(chanceOf(this.kept) * 100))} Prozent.`;
    this.set('say', `<p class="wm-big">${esc(big)}</p><p class="wm-small">${esc(small)}</p>`);
  }
  renderActs(v) {
    const picked = v.phase === 'wahl' && v.sel !== null;
    const roll = this.mine && (v.phase === 'start' || (v.phase === 'wahl' && (!picked || canRoll(this.kept))));
    this.set('take', this.mine && picked ? this.off.map((o) => { const [big, small] = takeLabel(o, v); return `<button type="button" class="wm-b wm-buy" data-take="${o.plate}"${this.free ? '' : ' disabled'}><span>${esc(big)}</span><small>${esc(small)}</small></button>`; }).join('') : '');
    this.takeEl.hidden = !this.html.take;
    this.goEl.hidden = !roll;
    if (roll && this.free && (v.phase === 'start' || picked)) this.startAsk(v);
    else { this.stopAsk(); this.set('go', roll ? `<button type="button" class="roll-btn" disabled>${v.phase === 'start' ? 'Würfeln' : 'Weiter würfeln'}</button>` : ''); }
    this.renderTime();
  }
  // Schütteln, Knopf oder beides, je nach Einstellung und Gerät (../ui/dice.js).
  startAsk(v) {
    if (this.ask && this.ask.key === v.key) return;
    this.stopAsk();
    this.html.go = null;
    const first = v.phase === 'start';
    const a = askRoll(this.goEl, {
      mode: v.cfg.roll, label: first ? 'Würfeln' : 'Weiter würfeln', hint: first ? 'Schüttle dein Handy' : 'Schütteln heißt weiter würfeln',
      onRoll: () => {
        this.ask = null;
        const t = performance.now();
        const shaken = t - this.tapped > 100;
        // Wer nach dem letzten Wurf einfach weiterschüttelt, riskiert damit nicht gleich den nächsten.
        const early = !first && t < this.rest;
        if (early) this.rest = t + REST_MS;
        if (shaken && (early || !this.layEl.hidden)) this.renderActs(this.now); else this.goOn();
      },
    });
    this.ask = { key: v.key, stop: a.stop };
  }
  stopAsk() { if (this.ask) { this.ask.stop(); this.ask = null; this.html.go = null; } }
  // Der Balken der Zugzeit hängt am Wurf: Eine andere Auswahl lässt ihn einfach weiterlaufen.
  renderTime() {
    const { left, key, cfg } = this.v;
    if (left === null) { this.set('time', ''); this.clock = null; return; }
    if (this.clock && this.clock.key === key && left <= this.clock.left) return;
    this.clock = { key, left };
    this.html.time = null;
    this.set('time', `<span style="--from:${Math.min(1, left / (cfg.timer * 1000)).toFixed(3)};--ms:${Math.round(left)}ms"></span>`);
  }

  // ---------- Eingaben ----------
  click(e) {
    const t = e.target.closest('button');
    if (!t || !this.v) return;
    const d = t.dataset;
    if (d.face !== undefined) { this.choose(Number(d.face)); return; }
    if (d.take !== undefined) { this.takePlate(Number(d.take)); return; }
    if (d.seat !== undefined) { this.seat(Number(d.seat)); return; }
    switch (d.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'log': this.open(`<h3>Verlauf</h3><ol class="wm-log">${this.log.slice(-60).reverse().map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${CLOSE}`); break;
      case 'score': this.open(`<h3>Stand</h3>${this.scoreHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.closeLay(); break;
      case 'back': this.session.back(); break;
      case 'again': this.session.act({ t: 'neu' }); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die laufende Partie ist dann weg, der Raum und sein Code bleiben.</p><button type="button" class="wm-b" data-ui="lobby">Beenden</button><button type="button" class="wm-b wm-line" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.closeLay(); this.ctx.toLobby(); break;
      case 'leave': this.closeLay(); this.ctx.leave(); break;
      case 'proxy': this.session.setProxy(Number(d.who), d.on === '1'); this.closeLay(); break;
      default: break;
    }
  }
  choose(face) {
    const v = this.now;
    if (!this.free || v.phase !== 'wahl' || v.sel === face) return;
    this.pick = { key: v.key, face };
    sfx.chip();
    this.stopAsk();
    this.send({ t: 'sel', face });
    this.render();
    const again = this.diceEl.querySelector(`[data-face="${face}"]`);
    if (again) again.focus({ preventScroll: true });
  }

  // ---------- Blätter ----------
  open(html) {
    this.layEl.innerHTML = `<div class="wm-sh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    this.layEl.onclick = (e) => { if (e.target === this.layEl) this.closeLay(); };
    const b = this.layEl.querySelector('button');
    if (b) b.focus({ preventScroll: true });
    this.layEl.firstElementChild.scrollTop = 0;
  }
  closeLay() { this.layEl.hidden = true; this.layEl.innerHTML = ''; }
  menu() {
    const m = (ui, label) => `<button type="button" data-ui="${ui}">${label}</button>`;
    this.open(`<h3>Menü</h3><div class="wm-mn">${m('rules', 'Regeln')}${m('log', 'Verlauf')}${m('score', 'Stand')}${m('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${this.session.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}</div>${CLOSE}`);
  }
  seat(i) {
    const v = this.v; const p = v.p[i];
    const host = this.session.isHost && !p.bot && i !== v.me; const pc = v.away[i] === 'computer';
    const lvl = p.bot ? `Computer${p.lvl ? ', ' + LEVEL[p.lvl] : ''}. ` : '';
    const pile = p.pile.length ? `<div class="wm-pile">${p.pile.slice().reverse().map((b) => plateSVG(b)).join('')}</div><p>Links steht der oberste. Nur den kann man klauen.</p>` : '';
    this.open(`<h3>${animalSVG(i)} ${esc(p.name)}</h3><p>${lvl}${pileText(p).replace(/^k/, 'K')}, ${p.busts} Patzer, ${p.steals} Mal geklaut.</p>${pile}${host ? `<button type="button" class="wm-b" data-ui="proxy" data-who="${i}" data-on="${pc ? 0 : 1}">${pc ? esc(p.name) + ' wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`);
  }
  scoreHTML() {
    const v = this.v;
    const rows = v.p.map((p, i) => ({ p, i, n: wormsOf(p), top: Math.max(0, ...p.pile) })).sort((a, b) => b.n - a.n || b.top - a.top);
    return `<table><thead><tr><th>Name</th><th>Würmer</th><th>Teller</th><th>Höchster</th><th>Geklaut</th></tr></thead><tbody>${rows.map(({ p, i, n, top }) => `<tr class="${v.winners && v.winners.includes(i) ? 'wm-w' : ''}"><td>${animalSVG(i)} ${esc(p.name)}${i === v.me ? ' (du)' : ''}</td><td>${n}</td><td>${p.pile.length}</td><td>${top || '–'}</td><td>${p.steals}</td></tr>`).join('')}</tbody></table>`;
  }
  renderEnd() {
    const v = this.v;
    if (v.phase !== 'ende') { this.endEl.hidden = true; this.over = null; this.began = true; return; }
    if (!this.over) {
      // Erst noch den letzten Teller fliegen sehen, dann das Ergebnis.
      const o = { ready: false };
      this.over = o;
      this.later(this.began ? 1500 : 0, () => { if (this.over !== o) return; o.ready = true; this.closeLay(); if (this.v.winners.includes(this.v.me)) sfx.win(); this.renderEnd(); });
    }
    if (!this.over.ready) return;
    this.set('end', `<div class="wm-ec"><div class="wm-ef">${v.winners.map((i) => animalSVG(i)).join('')}</div><h2>${esc(winText(v, v.winners))}</h2>${this.scoreHTML()}<div class="wm-eb">${this.session && this.session.isHost
      ? '<button type="button" class="wm-b" data-ui="again">Noch eine Partie</button><button type="button" class="wm-b wm-line" data-ui="lobby">Zum Warteraum</button>'
      : '<p>Der Spielleiter entscheidet, wie es weitergeht.</p><button type="button" class="wm-b wm-line" data-ui="leave">Raum verlassen</button>'}</div></div>`);
    this.endEl.hidden = false;
  }
}
