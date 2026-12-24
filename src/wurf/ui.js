// Noch ein Wurf: der Tisch. Zeichnet den Stand vom Spielleiter und meldet Wünsche an ihn.
import { LEN, pairsOf, shown, chanceOf, peaksOf } from './engine.js';
import { WORDS } from './config.js';
import { bergSVG, layersOf, climberSVG, badgeSVG, FIGURES, cx, cy } from './board.js';
import { esc, eventText, todoText, winText, rulesHTML } from './text.js';
import { nameOf } from '../names.js';
import { askRoll, throwDice, dieSVG } from '../ui/dice.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';

const ICON = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.500h16M3 11h16M3 16.500h16" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>';
const CLOSE = '<div class="eb"><button type="button" class="wb" data-ui="close">Schließen</button></div>';
const PARTS = ['sub', 'warn', 'chips', 'field', 'dice', 'say', 'go', 'camp', 'time', 'end', 'lay'];
const LEVEL = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };
const REST_MS = 1000; // So lange muss das Handy nach einem Wurf ruhig sein, bevor Schütteln wieder zählt.
const die = (n) => `<i>${dieSVG(n, { bg: '#fff', ink: '#1b1b1b' })}</i>`;

export class Table {
  constructor(root, ctx) {
    this.root = root; this.ctx = ctx; this.session = null;
    this.v = null; this.seen = 0; this.log = []; this.html = {}; this.timers = new Set(); this.lost = false;
    this.pick = null; // eigene Auswahl, bevor der Spielleiter sie bestätigt: { step, i }
    this.want = null; // nächster Zug, solange der letzte noch unterwegs ist
    this.left = null; // Wurf, in dem das Lager schon bestellt ist
    this.rolling = null; // { step }: Die Würfel rollen noch. step null: Das Ergebnis ist noch unterwegs.
    this.rest = 0; this.tapped = 0;
    this.ask = null; // Aufforderung zum Würfeln: { key, stop }
    this.team = new Map(); // Weg → Kletterer im Bild
    root.innerHTML = `<div class="wt">
      <header class="wh"><button type="button" class="wi" data-ui="menu" aria-label="Menü">${ICON}</button><div class="wn"><h1>${esc(nameOf('wurf'))}</h1><p class="sub"></p></div><button type="button" class="wi" data-ui="rules" aria-label="Regeln">?</button></header>
      <p class="warn" role="status" hidden></p>
      <div class="chips"></div>
      <div class="field">${bergSVG()}</div>
      <div class="dice"></div>
      <div class="say" aria-live="polite"></div>
      <div class="acts"><div class="go"></div><button type="button" class="wb camp" data-ui="camp" hidden></button><div class="time"></div></div>
      <div class="end" hidden></div>
      <div class="lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of PARTS) this[k + 'El'] = this.el.querySelector('.' + k);
    for (const k of ['flags', 'trail', 'camps', 'team']) this[k + 'G'] = this.fieldEl.querySelector('.' + k);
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
  set(name, html) { if (this.html[name] !== html) { this.html[name] = html; this[name + 'El'].innerHTML = html; } }

  // ---------- Neuer Stand ----------
  status({ err, lost }) {
    if (err) { this.pick = null; this.want = null; this.left = null; this.rolling = null; this.stopAsk(); this.ctx.toast(err); if (this.v) this.render(); }
    if (lost !== undefined) { this.lost = lost; if (this.v) this.renderWarn(); }
  }
  show(view, m) {
    const old = this.v;
    const v = { ...view, me: m.me, away: m.away, left: m.left };
    this.v = v;
    if (this.pick && (this.pick.step !== v.step || (v.sel === this.pick.i && !this.want))) this.pick = null;
    if (this.left !== v.step) this.left = null;
    const evs = v.ev.filter((e) => e.i > this.seen);
    if (evs.length) this.seen = evs[evs.length - 1].i;
    if (old && v.step !== old.step && evs.some((e) => e.e === 'roll')) {
      // Was vor dem Wurf geschah, steht gleich da. Das Ergebnis erst, wenn die Würfel liegen.
      const k = evs.findIndex((e) => e.e === 'roll');
      this.tell(evs.slice(0, k));
      this.roll(evs[k].dice, () => { this.tell(evs.slice(k)); this.sounds(evs.slice(k)); if (v.phase !== 'bust') sfx.chip(); });
    } else {
      if (this.rolling && old && v.step !== old.step) this.rolling = null;
      this.tell(evs);
      if (old) this.sounds(evs);
    }
    this.render();
    if (old && v.phase === 'start' && this.mine && (old.turn !== v.turn || old.phase === 'end')) sfx.turn();
    this.flush();
  }
  tell(evs) {
    for (const e of evs) { const t = eventText(e, this.v); if (t) this.log.push(t); }
    if (this.log.length > 120) this.log.splice(0, this.log.length - 120);
  }
  sounds(evs) { for (const e of evs) { if (e.e === 'peak') sfx.magic(); else if (e.e === 'camp') sfx.win(); else if (e.e === 'bust') sfx.bomb(); } }

  // ---------- Züge ----------
  // Es ist immer nur ein Zug unterwegs. Kommt schon der nächste, wartet der jüngste auf die Antwort.
  send(a) { if (this.session.busy) this.want = a; else this.session.act(a); }
  flush() {
    if (!this.want || !this.session || this.session.busy) return;
    const a = this.want; this.want = null;
    if (a.step === this.v.step) this.session.act(a);
  }
  // Die Würfel fallen und bleiben auf dem Ergebnis des Spielleiters liegen.
  roll(dice, done) {
    const r = { step: this.v.step };
    if (!this.rolling) sfx.deal(6);
    this.rolling = r; this.html.dice = null;
    this.diceEl.innerHTML = '<div class="cup"></div>';
    throwDice(this.diceEl.firstElementChild, dice, { ms: 700, draw: (n) => dieSVG(n, { ink: '#1b1b1b' }) }).then(() => {
      if (this.dead || this.rolling !== r) return;
      this.rolling = null; this.rest = performance.now() + REST_MS;
      done(); this.render();
    });
  }
  go(t) {
    const v = this.now;
    if (!this.mine || this.rolling || this.left !== null || !this.session) return;
    if (t === 'roll' ? !(v.phase === 'start' || (v.phase === 'pick' && v.sel !== null)) : v.phase !== 'pick' || v.sel === null) return;
    if (t === 'roll') { this.rolling = { step: null }; sfx.deal(6); } else this.left = v.step;
    this.stopAsk();
    this.send({ t, step: v.step, ...(v.phase === 'pick' ? { sel: v.sel } : {}) });
    this.render();
  }

  // ---------- Zeichnen ----------
  // Der Stand mit der eigenen, noch nicht bestätigten Auswahl.
  get now() { return this.pick && this.pick.step === this.v.step ? { ...this.v, sel: this.pick.i } : this.v; }
  get mine() { return this.v.me !== null && this.v.turn === this.v.me; }
  render() {
    if (this.dead) return;
    const v = this.now;
    this.el.classList.toggle('mine', this.mine && v.phase !== 'end');
    this.el.classList.toggle('touch', v.cfg.roll !== 'knopf' && navigator.maxTouchPoints > 0);
    this.set('sub', `${WORDS[v.cfg.peaks]} Gipfel gewinnen`);
    this.renderWarn();
    this.renderChips();
    this.renderField();
    this.renderDice();
    this.renderSay();
    this.renderActs();
    this.renderEnd();
  }
  renderWarn() {
    const v = this.v;
    const away = v.me !== null && v.away[v.me];
    let h = '';
    if (this.lost) h = 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.';
    else if (away) h = 'Ein Computer spielt gerade für dich. <button type="button" class="wl" data-ui="back">Selbst weiterspielen</button>';
    else if (v.me === null) h = 'Du schaust zu.';
    this.set('warn', h);
    this.warnEl.hidden = !h;
  }
  renderChips() {
    const v = this.v;
    const first = v.me === null ? 0 : v.me;
    const list = v.players.map((_, k) => (first + k) % v.n);
    this.chipsEl.dataset.n = v.n;
    this.set('chips', list.map((i) => {
      const p = v.players[i]; const on = v.turn === i && v.phase !== 'end'; const n = peaksOf(v, i);
      const note = v.away[i] === 'offline' ? 'offline' : v.away[i] ? 'Computer spielt' : '';
      return `<button type="button" class="who${on ? ' on' : ''}${note ? ' off' : ''}" data-seat="${i}" aria-label="${esc(p.name)}, ${n} von ${v.cfg.peaks} Gipfeln${on ? ', ist dran' : ''}${note ? ', ' + note : ''}">${badgeSVG(i)}<b>${i === v.me ? 'Du' : esc(p.name)}</b><span>${n}<small>/${v.cfg.peaks}</small></span></button>`;
    }).join(''));
  }
  renderField() {
    const v = this.now;
    // Solange die Würfel rollen, stehen die Kletterer noch auf dem alten Platz.
    const at = layersOf(v, this.rolling && this.rolling.step !== null ? v.climbers : shown(v));
    const falling = v.phase === 'bust' && !this.rolling;
    const layers = { flags: at.flags, trail: falling ? '' : at.trail, camps: at.camps };
    for (const k of ['flags', 'trail', 'camps']) if (this.html[k + 'G'] !== layers[k]) { this.html[k + 'G'] = layers[k]; this[k + 'G'].innerHTML = layers[k]; }
    const on = new Set(at.climbers.map((c) => c.lane));
    for (const g of this.fieldEl.querySelectorAll('.no')) {
      const l = Number(g.dataset.lane);
      const seat = v.peaks[l];
      g.classList.toggle('on', on.has(l));
      g.classList.toggle('taken', seat !== null);
      const f = seat === null ? null : FIGURES[seat % FIGURES.length];
      g.classList.toggle('dark', !!f && !!f.line);
      g.style.setProperty('--c', f ? f.color : '');
    }
    for (const [l, g] of this.team) if (!on.has(l)) { this.team.delete(l); g.remove(); }
    for (const c of at.climbers) {
      let g = this.team.get(c.lane);
      const move = (h) => { g.style.transform = `translate(${cx(c.lane)}px,${h > 0 ? cy(h) : cy(0) + 10}px)`; };
      if (!g) {
        g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'kl');
        g.innerHTML = `<g>${climberSVG()}</g>`;
        this.team.set(c.lane, g);
        move(c.from);
        this.teamG.appendChild(g);
        g.getBoundingClientRect(); // Startplatz festhalten, damit der erste Schritt zu sehen ist
      }
      g.classList.toggle('falls', falling);
      move(falling ? c.from : c.h);
    }
  }
  renderDice() {
    const v = this.now;
    if (this.rolling && this.rolling.step !== null) return; // throwDice zeichnet gerade
    let h = '';
    if (this.rolling) h = `<div class="cup wait">${[3, 6, 1, 4].map(die).join('')}</div>`;
    else if (v.phase === 'start') h = `<div class="cup rest">${[2, 5, 3, 6].map(die).join('')}</div>`;
    else if (v.phase !== 'end') h = pairsOf(v.dice).map((p, pair) => this.pairHTML(v, p, v.options.map((o, i) => ({ ...o, i })).filter((o) => o.pair === pair))).join('');
    this.set('dice', h);
  }
  // Eine Art, die vier Würfel zu teilen. Ist nur noch einer der beiden Wege frei, stehen beide zur Wahl.
  pairHTML(v, p, opts) {
    const me = this.mine && v.phase === 'pick';
    const [open, end] = me ? ['button type="button"', 'button'] : ['div', 'div'];
    const pic = `<span class="two">${p.dice.map((d) => `<span>${d.map(die).join('')}</span>`).join('')}</span>`;
    const sum = `${p.sums[0]} und ${p.sums[1]}`;
    if (!opts.length) return `<div class="pair none">${pic}<b>${sum}</b></div>`;
    const on = (o) => (o.i === v.sel ? ' on' : '');
    const attr = (o, label) => (me ? ` data-sel="${o.i}" aria-pressed="${o.i === v.sel}" aria-label="${label}"` : '');
    if (opts.length > 1) return `<div class="pair split${opts.map(on).join('')}">${pic}<span class="or">${opts.map((o) => `<${open} class="one${on(o)}"${attr(o, 'nur ' + o.lanes[0])}>${o.lanes[0]}</${end}>`).join('<small>oder</small>')}</span></div>`;
    const [o] = opts;
    const label = o.lanes.length === 2 ? sum : p.sums[0] === p.sums[1] ? `einmal ${o.lanes[0]}` : `nur ${o.lanes[0]}`;
    return `<${open} class="pair${on(o)}"${attr(o, label)}>${pic}<b>${label}</b></${end}>`;
  }
  renderSay() {
    const v = this.now;
    if (this.rolling) { this.set('say', `<p class="big">${this.mine ? 'Die Würfel rollen.' : esc(v.players[v.turn].name) + ' würfelt.'}</p><p class="small"></p>`); return; }
    let small = '';
    if (v.phase === 'start') small = this.log[this.log.length - 1] || '';
    else if (v.phase === 'pick' && v.sel !== null && v.cfg.chance) small = `Chance, dass es weitergeht: ${Math.round(chanceOf(v) * 100)} Prozent`;
    else if (v.phase === 'pick' && v.sel !== null && this.mine) small = 'Weiter oder aufhören?';
    this.set('say', `<p class="big">${esc(todoText(v))}</p><p class="small">${esc(small)}</p>`);
  }
  // Was das Lager gerade bringen würde.
  campLabel(v) {
    const top = Object.entries(shown(v)).filter(([l, h]) => h === LEN[l]).length;
    if (!top) return 'Lager aufschlagen';
    return peaksOf(v, v.turn) + top >= v.cfg.peaks ? 'Gipfel holen und gewinnen' : 'Gipfel erobern';
  }
  renderActs() {
    const v = this.now;
    const act = this.mine && (v.phase === 'start' || v.phase === 'pick');
    const free = act && !this.rolling && this.left === null;
    const picked = v.phase === 'pick' && v.sel !== null;
    const label = picked ? this.campLabel(v) : 'Lager aufschlagen';
    const gold = act && label !== 'Lager aufschlagen';
    this.goEl.classList.toggle('line', gold);
    const c = this.campEl;
    c.hidden = !(act && (v.phase === 'pick' || (this.rolling && v.rolls > 0)));
    c.disabled = !free || !picked;
    c.classList.toggle('line', !gold);
    if (c.textContent !== label) c.textContent = label;
    if (free && (v.phase === 'start' || picked)) this.startAsk(v);
    else { this.stopAsk(); this.set('go', act ? `<button type="button" class="roll-btn" disabled>${v.phase === 'start' && !this.rolling ? 'Würfeln' : 'Weiter klettern'}</button>` : ''); }
    this.renderTime();
  }
  // Schütteln, Knopf oder beides, je nach Einstellung und Gerät (../ui/dice.js).
  startAsk(v) {
    const key = v.step + v.phase;
    if (this.ask && this.ask.key === key) return;
    this.stopAsk();
    this.html.go = null;
    const first = v.phase === 'start';
    const a = askRoll(this.goEl, {
      mode: v.cfg.roll, label: first ? 'Würfeln' : 'Weiter klettern', hint: first ? 'Schüttle dein Handy' : 'Schütteln heißt weiter klettern',
      onRoll: () => {
        this.ask = null;
        const t = performance.now();
        const shaken = t - this.tapped > 100;
        // Wer nach dem letzten Wurf einfach weiterschüttelt, riskiert damit nicht gleich den nächsten.
        const early = !first && t < this.rest;
        if (early) this.rest = t + REST_MS;
        if (shaken && (early || !this.layEl.hidden)) this.renderActs(); else this.go('roll');
      },
    });
    this.ask = { key, stop: a.stop };
  }
  stopAsk() { if (this.ask) { this.ask.stop(); this.ask = null; this.html.go = null; } }
  // Der Balken der Zugzeit hängt am Wurf: Eine andere Auswahl lässt ihn einfach weiterlaufen.
  renderTime() {
    const { left, step, cfg } = this.v;
    if (left === null) { this.set('time', ''); this.clock = null; return; }
    if (this.clock && this.clock.step === step && left <= this.clock.left) return;
    this.clock = { step, left };
    this.html.time = null;
    this.set('time', `<span style="--from:${Math.min(1, left / (cfg.timer * 1000)).toFixed(3)};--ms:${Math.round(left)}ms"></span>`);
  }

  // ---------- Eingaben ----------
  click(e) {
    const t = e.target.closest('button');
    if (!t || !this.v) return;
    const d = t.dataset;
    if (d.sel !== undefined) { this.choose(Number(d.sel)); return; }
    if (d.seat !== undefined) { this.seat(Number(d.seat)); return; }
    switch (d.ui) {
      case 'camp': this.go('camp'); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'log': this.open(`<h3>Verlauf</h3><ol class="log">${this.log.slice(-60).reverse().map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${CLOSE}`); break;
      case 'score': this.open(`<h3>Stand</h3>${this.scoreHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.closeLay(); break;
      case 'back': this.session.back(); break;
      case 'again': this.session.act({ t: 'neu' }); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die laufende Partie ist dann weg, der Raum und sein Code bleiben.</p><button type="button" class="wb" data-ui="lobby">Beenden</button><button type="button" class="wb line" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.closeLay(); this.ctx.toLobby(); break;
      case 'leave': this.closeLay(); this.ctx.leave(); break;
      case 'proxy': this.session.setProxy(Number(d.who), d.on === '1'); this.closeLay(); break;
      default: break;
    }
  }
  choose(i) {
    const v = this.now;
    if (!this.mine || this.rolling || this.left !== null || v.phase !== 'pick' || v.sel === i) return;
    this.pick = { step: v.step, i };
    sfx.chip();
    this.send({ t: 'sel', step: v.step, sel: i });
    this.render();
    const again = this.diceEl.querySelector(`[data-sel="${i}"]`);
    if (again) again.focus({ preventScroll: true });
  }

  // ---------- Blätter ----------
  open(html) {
    this.layEl.innerHTML = `<div class="sh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    this.layEl.onclick = (e) => { if (e.target === this.layEl) this.closeLay(); };
    const b = this.layEl.querySelector('button');
    if (b) b.focus({ preventScroll: true });
    this.layEl.firstElementChild.scrollTop = 0;
  }
  closeLay() { this.layEl.hidden = true; this.layEl.innerHTML = ''; }
  menu() {
    const m = (ui, label) => `<button type="button" data-ui="${ui}">${label}</button>`;
    this.open(`<h3>Menü</h3><div class="mn">${m('rules', 'Regeln')}${m('log', 'Verlauf')}${m('score', 'Stand')}${m('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${this.session.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}</div>${CLOSE}`);
  }
  seat(i) {
    const v = this.v; const p = v.players[i];
    const host = this.session.isHost && !p.bot && i !== v.me;
    const lvl = p.bot ? `Computer${p.lvl ? ', ' + LEVEL[p.lvl] : ''}. ` : '';
    this.open(`<h3>${badgeSVG(i)} ${esc(p.name)}</h3><p>${lvl}${peaksOf(v, i)} von ${v.cfg.peaks} Gipfeln, ${v.stats[i].busts} Mal abgerutscht.</p>${host ? `<button type="button" class="wb" data-ui="proxy" data-who="${i}" data-on="${v.away[i] === 'computer' ? 0 : 1}">${v.away[i] === 'computer' ? esc(p.name) + ' wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`);
  }
  scoreHTML() {
    const v = this.v;
    const rows = v.players.map((p, i) => ({ p, i, n: peaksOf(v, i) })).sort((a, b) => b.n - a.n);
    return `<table><thead><tr><th>Name</th><th>Gipfel</th><th>Bester Zug</th><th>Abgerutscht</th></tr></thead><tbody>${rows.map(({ p, i, n }) => `<tr class="${v.winners && v.winners.includes(i) ? 'w' : ''}"><td>${badgeSVG(i)} ${esc(p.name)}${i === v.me ? ' (du)' : ''}</td><td>${n}</td><td>${v.stats[i].best}</td><td>${v.stats[i].busts}</td></tr>`).join('')}</tbody></table>`;
  }
  renderEnd() {
    const v = this.v;
    if (v.phase !== 'end') { this.endEl.hidden = true; this.over = null; this.began = true; return; }
    if (!this.over) {
      // Erst noch die Fahne auf dem Gipfel sehen, dann das Ergebnis.
      const o = { ready: false };
      this.over = o;
      this.later(this.began ? 1500 : 0, () => { if (this.over !== o) return; o.ready = true; this.closeLay(); if (this.v.winners.includes(this.v.me)) sfx.win(); this.renderEnd(); });
    }
    if (!this.over.ready) return;
    this.set('end', `<div class="ec"><div class="ef">${v.winners.map((i) => badgeSVG(i)).join('')}</div><h2>${esc(winText(v, v.winners))}</h2>${this.scoreHTML()}<div class="eb">${this.session && this.session.isHost
      ? '<button type="button" class="wb" data-ui="again">Noch eine Partie</button><button type="button" class="wb line" data-ui="lobby">Zum Warteraum</button>'
      : '<p>Der Spielleiter entscheidet, wie es weitergeht.</p><button type="button" class="wb line" data-ui="leave">Raum verlassen</button>'}</div></div>`);
    this.endEl.hidden = false;
  }
}
