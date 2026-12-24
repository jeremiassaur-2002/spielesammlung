// Noch ein Wurf: der Tisch. Zeichnet den Stand vom Spielleiter und meldet Wünsche an ihn.
import { LEN, pairsOf, shown, chanceOf, peaksOf } from './engine.js';
import { WORDS } from './config.js';
import { bergSVG, layersOf, climberSVG, badgeSVG, dieSVG, FIGURES, cx, cy } from './board.js';
import { esc, eventText, todoText, winText, rulesHTML } from './text.js';
import { Shaker } from './schuetteln.js';
import { gameOf } from '../games.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ROLL_MS = 760; // so lange kullern die Würfel
const ICON = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.500h16M3 11h16M3 16.500h16" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>';
const CLOSE = '<button type="button" class="wb" data-ui="close">Schließen</button>';
const PARTS = ['sub', 'warn', 'chips', 'field', 'dice', 'say', 'acts', 'end', 'lay'];

export class Table {
  constructor(root, ctx) {
    this.root = root; this.ctx = ctx; this.session = null;
    this.v = null; this.seen = 0; this.log = []; this.html = {}; this.timers = new Set(); this.lost = false;
    this.pick = null; // eigene Auswahl, bevor der Spielleiter sie bestätigt
    this.rolling = null; // { step, until }: Die Würfel kullern noch
    this.team = new Map(); // Weg → Kletterer im Bild
    root.innerHTML = `<div class="wt">
      <header class="wh"><button type="button" class="wi" data-ui="menu" aria-label="Menü">${ICON}</button><div class="wn"><h1>${esc(gameOf('wurf').name)}</h1><p class="sub"></p></div><button type="button" class="wi" data-ui="rules" aria-label="Regeln">?</button></header>
      <p class="warn" role="status" hidden></p>
      <div class="chips"></div>
      <div class="field">${bergSVG()}</div>
      <div class="dice"></div>
      <div class="say" aria-live="polite"></div>
      <div class="acts"></div>
      <div class="end" hidden></div>
      <div class="lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of PARTS) this[k + 'El'] = this.el.querySelector('.' + k);
    for (const k of ['flags', 'trail', 'camps', 'team']) this[k + 'G'] = this.fieldEl.querySelector('.' + k);
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => { if (e.key === 'Escape' && !this.layEl.hidden) this.closeLay(); };
    document.addEventListener('keydown', this.onKey);
  }
  connect(session) { this.session = session; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    for (const t of this.timers) clearTimeout(t);
    clearInterval(this.tumble);
    if (this.shaker) this.shaker.stop();
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(name, html) { if (this.html[name] !== html) { this.html[name] = html; this[name + 'El'].innerHTML = html; } }

  // ---------- Neuer Stand ----------
  status({ err, lost }) {
    if (err) { this.pick = null; this.stopRolling(); this.ctx.toast(err); if (this.v) this.render(); }
    if (lost !== undefined) { this.lost = lost; if (this.v) this.renderWarn(); }
  }
  show(v) {
    const old = this.v;
    this.v = v;
    this.deadline = v.left === null || v.left === undefined ? null : performance.now() + v.left;
    if (this.pick && (this.pick.step !== v.step || v.sel === this.pick.i)) this.pick = null;
    if (!old) this.mode();
    const evs = v.ev.filter((e) => e.i > this.seen);
    if (evs.length) this.seen = evs[evs.length - 1].i;
    const rolled = old && v.step !== old.step && evs.some((e) => e.e === 'roll');
    if (rolled) {
      // Was vor dem Wurf geschah, steht gleich da. Das Ergebnis erst, wenn die Würfel liegen.
      const k = evs.findIndex((e) => e.e === 'roll');
      this.tell(evs.slice(0, k));
      this.roll(v.step, () => { this.tell(evs.slice(k)); this.settled(evs.slice(k)); });
    } else {
      if (this.rolling && this.rolling.step !== v.step) this.stopRolling();
      this.tell(evs);
      if (old) this.sounds(evs);
    }
    this.render();
    if (old && v.turn === v.me && old.turn !== v.me && v.phase === 'start') { sfx.turn(); if (navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } } }
  }
  tell(evs) {
    for (const e of evs) { const t = eventText(e, this.v); if (t) this.log.push(t); }
    if (this.log.length > 120) this.log.splice(0, this.log.length - 120);
  }
  sounds(evs) {
    for (const e of evs) { if (e.e === 'peak') sfx.magic(); else if (e.e === 'camp') sfx.win(); else if (e.e === 'bust') sfx.bomb(); }
  }

  // ---------- Würfel ----------
  // Kullern beginnt beim eigenen Tipp sofort (step null) und endet, wenn das Ergebnis da ist, frühestens nach ROLL_MS.
  roll(step, done) {
    const t = performance.now();
    const from = this.rolling && this.rolling.step === null ? this.rolling.t : t;
    clearInterval(this.tumble);
    const r = { step, t: from };
    this.rolling = r;
    if (t === from) sfx.deal(6);
    if (step === null) this.later(6000, () => { if (this.rolling === r) { this.stopRolling(); this.render(); } });
    this.tumble = setInterval(() => this.renderDice(), 80);
    if (step === null) return;
    this.later(calm() ? 0 : Math.max(250, ROLL_MS - (t - from)), () => { if (this.rolling !== r) return; this.stopRolling(); done(); this.render(); });
  }
  stopRolling() { clearInterval(this.tumble); this.rolling = null; }
  settled(evs) { this.sounds(evs); if (!evs.some((e) => e.e === 'bust')) sfx.chip(); }

  // ---------- Zeichnen ----------
  // Der Stand mit der eigenen, noch nicht bestätigten Auswahl.
  get now() { return this.pick && this.pick.step === this.v.step ? { ...this.v, sel: this.pick.i } : this.v; }
  get mine() { return this.v.me !== null && this.v.turn === this.v.me; }
  render() {
    const v = this.now;
    this.el.classList.toggle('mine', this.mine && v.phase !== 'end');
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
    const away = v.me !== null ? v.players[v.me].away : null;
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
      const note = p.away === 'offline' ? 'offline' : p.away ? 'Computer spielt' : '';
      return `<button type="button" class="chip${on ? ' on' : ''}${note ? ' off' : ''}" data-seat="${i}" aria-label="${esc(p.name)}, ${n} von ${v.cfg.peaks} Gipfeln${on ? ', ist dran' : ''}${note ? ', ' + note : ''}">${badgeSVG(i)}<b>${i === v.me ? 'Du' : esc(p.name)}</b><span>${n}/${v.cfg.peaks}</span></button>`;
    }).join(''));
  }
  renderField() {
    const v = this.now;
    // Solange die Würfel kullern, stehen die Kletterer noch auf dem alten Platz.
    const at = layersOf(v, this.rolling ? v.climbers : shown(v));
    const falling = v.phase === 'bust' && !this.rolling;
    const layers = { flags: at.flags, trail: falling ? '' : at.trail, camps: at.camps };
    for (const k of ['flags', 'trail', 'camps']) if (this.html[k + 'G'] !== layers[k]) { this.html[k + 'G'] = layers[k]; this[k + 'G'].innerHTML = layers[k]; }
    const on = new Set(at.climbers.map((c) => c.lane));
    for (const g of this.fieldEl.querySelectorAll('.no')) {
      const l = Number(g.dataset.lane);
      const seat = v.peaks[l];
      g.classList.toggle('on', on.has(l));
      g.classList.toggle('taken', seat !== null);
      g.style.setProperty('--c', seat === null ? '' : FIGURES[seat % FIGURES.length].color);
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
    let h;
    if (this.rolling) h = `<div class="cup roll">${[0, 1, 2, 3].map((k) => `<i style="--k:${k}">${dieSVG(1 + Math.floor(Math.random() * 6))}</i>`).join('')}</div>`;
    else if (v.phase === 'end') h = '';
    else if (v.phase === 'start') h = `<div class="cup rest">${[2, 5, 3, 6].map((n) => `<i>${dieSVG(n)}</i>`).join('')}</div>`;
    else {
      const me = this.mine && v.phase === 'pick';
      h = pairsOf(v.dice).map((p, pair) => {
        const opts = v.options.map((o, i) => ({ ...o, i })).filter((o) => o.pair === pair);
        const pic = `<span class="two"><span>${p.dice[0].map(dieSVG).join('')}</span><span>${p.dice[1].map(dieSVG).join('')}</span></span>`;
        const sum = `${p.sums[0]} und ${p.sums[1]}`;
        const tag = me ? 'button type="button"' : 'div';
        const end = me ? 'button' : 'div';
        if (!opts.length) return `<div class="pair none" aria-label="${sum} geht nicht">${pic}<b>${sum}</b></div>`;
        // Nur ein Weg frei: Man sucht sich einen der beiden aus.
        if (opts.length > 1) return `<div class="pair split${opts.some((o) => o.i === v.sel) ? ' on' : ''}">${pic}<span class="or">${opts.map((o) => `<${tag} class="one${o.i === v.sel ? ' on' : ''}" data-sel="${o.i}" ${me ? `aria-pressed="${o.i === v.sel}" aria-label="Nur ${o.lanes[0]}"` : ''}>${o.lanes[0]}</${end}>`).join('')}</span></div>`;
        const o = opts[0];
        const half = o.lanes.length === 1 ? (p.sums[0] === p.sums[1] ? `einmal ${o.lanes[0]}` : `nur ${o.lanes[0]}`) : sum;
        return `<${tag} class="pair${o.i === v.sel ? ' on' : ''}" data-sel="${o.i}" ${me ? `aria-pressed="${o.i === v.sel}"` : ''}>${pic}<b>${half}</b></${end}>`;
      }).join('');
    }
    this.set('dice', h);
  }
  renderSay() {
    const v = this.now;
    if (this.rolling) { this.set('say', `<p class="big">${this.mine ? 'Die Würfel rollen.' : esc(v.players[v.turn].name) + ' würfelt.'}</p>`); return; }
    let small = '';
    if (v.phase === 'pick' && v.sel !== null && v.cfg.chance) small = `Chance, dass es weitergeht: ${Math.round(chanceOf(v) * 100)} Prozent`;
    else if (v.phase === 'start') small = this.log.slice(-1)[0] || (v.cfg.dice !== 'knopf' && this.mine && this.canShake ? 'Schüttle dein Handy.' : '');
    else if (v.phase === 'pick' && this.mine && v.sel !== null) small = this.canShake ? 'Schütteln heißt weiter klettern.' : 'Weiter oder aufhören?';
    this.set('say', `<p class="big">${esc(todoText(v))}</p><p class="small">${esc(small)}</p>`);
  }
  // Was das Lager gerade bringen würde.
  campLabel(v) {
    const top = Object.entries(shown(v)).filter(([l, h]) => h === LEN[l]).length;
    if (top && peaksOf(v, v.turn) + top >= v.cfg.peaks) return ['Gipfel holen und gewinnen', 'gold'];
    return top ? [top > 1 ? 'Gipfel erobern' : 'Gipfel erobern', 'gold'] : ['Lager aufschlagen', 'line'];
  }
  renderActs() {
    const v = this.now;
    let h = '';
    if (this.mine && !this.rolling && (v.phase === 'start' || v.phase === 'pick')) {
      const off = v.phase === 'pick' && v.sel === null ? 'disabled' : '';
      const only = v.cfg.dice === 'schuetteln' && this.canShake;
      const ask = v.cfg.dice !== 'knopf' && this.shaker && this.shaker.state === 'fragen';
      const word = v.phase === 'start' ? 'Würfeln' : 'Weiter klettern';
      const [label, cls] = off ? ['Lager aufschlagen', 'line'] : v.phase === 'pick' ? this.campLabel(v) : ['', ''];
      const go = ask && v.cfg.dice === 'schuetteln' ? `<button type="button" class="wb" data-ui="allow">Schütteln erlauben</button>`
        : only ? `<div class="shake${off}" role="status">${v.phase === 'start' ? 'Schütteln zum Würfeln' : 'Schütteln zum Klettern'}</div>`
          : `<button type="button" class="wb${cls === 'gold' ? ' line' : ''}" data-act="roll" ${off}>${word}</button>`;
      h = go + (v.phase === 'pick' ? `<button type="button" class="wb ${cls === 'gold' ? '' : 'line'}" data-act="camp" ${off}>${label}</button>` : ask && v.cfg.dice === 'beides' ? '<button type="button" class="wb line" data-ui="allow">Schütteln erlauben</button>' : '');
      if (this.deadline !== null && v.cfg.timer) h += this.clock();
    } else if (this.deadline !== null && v.cfg.timer && v.phase !== 'end' && !this.rolling) h = this.clock();
    this.set('acts', h);
  }
  clock() {
    const left = Math.max(0, this.deadline - performance.now());
    // Die Uhr hängt am Wurf. Bei gleichem Wurf bleibt sie stehen, statt neu zu starten.
    if (!this.clk || this.clk.step !== this.v.step) this.clk = { step: this.v.step, html: `<span class="clock" style="--from:${Math.min(1, left / (this.v.cfg.timer * 1000)).toFixed(3)};--ms:${Math.round(left)}ms"></span>` };
    return this.clk.html;
  }

  // ---------- Eingaben ----------
  // Einstellung „Wie wird gewürfelt“: Der Sensor läuft nur, wenn geschüttelt werden darf.
  mode() {
    if (this.v.cfg.dice === 'knopf' || this.v.me === null) return;
    this.shaker = new Shaker(() => this.shaken(), () => { if (this.v && !this.dead) { this.renderSay(); this.renderActs(); } });
  }
  get canShake() { return !!this.shaker && this.shaker.state === 'ja'; }
  shaken() { if (this.v && this.layEl.hidden) this.go('roll'); }
  go(t) {
    const v = this.now;
    if (!this.mine || this.rolling || !this.session) return;
    if (t === 'roll' ? !(v.phase === 'start' || (v.phase === 'pick' && v.sel !== null)) : v.phase !== 'pick' || v.sel === null) return;
    const a = { t, step: v.step, ...(v.phase === 'pick' ? { sel: v.sel } : {}) };
    if (t === 'roll') { this.roll(null); this.render(); }
    this.session.act(a);
  }
  click(e) {
    const t = e.target.closest('button');
    if (!t || !this.v) return;
    const d = t.dataset;
    if (d.sel !== undefined) {
      const i = Number(d.sel);
      if (!this.mine || this.rolling || this.v.phase !== 'pick' || this.now.sel === i) return;
      this.pick = { step: this.v.step, i };
      sfx.chip();
      this.session.act({ t: 'sel', step: this.v.step, sel: i });
      this.render();
      const again = this.diceEl.querySelector(`[data-sel="${i}"]`);
      if (again) again.focus({ preventScroll: true });
      return;
    }
    if (d.act) { this.go(d.act); return; }
    if (d.seat !== undefined) { this.seat(Number(d.seat)); return; }
    switch (d.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'log': this.open(`<h3>Verlauf</h3><ol class="log">${this.log.slice(-60).reverse().map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${CLOSE}`); break;
      case 'score': this.open(`<h3>Stand</h3>${this.scoreHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'allow': this.shaker.ask(); break;
      case 'close': this.closeLay(); break;
      case 'back': if (this.session.back) this.session.back(); break;
      case 'again': this.session.next(); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die laufende Partie ist dann weg, der Raum und sein Code bleiben.</p><button type="button" class="wb" data-ui="lobby">Beenden</button><button type="button" class="wb line" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.closeLay(); this.ctx.toLobby(); break;
      case 'leave': this.closeLay(); this.ctx.leave(); break;
      case 'proxy': this.session.setProxy(Number(d.who), d.on === '1'); this.closeLay(); break;
      default: break;
    }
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
    const lvl = p.bot ? `Computer${p.lvl ? ', ' + { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' }[p.lvl] : ''}. ` : '';
    this.open(`<h3>${badgeSVG(i)} ${esc(p.name)}</h3><p>${lvl}${peaksOf(v, i)} von ${v.cfg.peaks} Gipfeln, ${v.stats[i].busts} Mal abgerutscht.</p>${host ? `<button type="button" class="wb" data-ui="proxy" data-who="${i}" data-on="${p.away === 'computer' ? 0 : 1}">${p.away === 'computer' ? esc(p.name) + ' wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`);
  }
  scoreHTML() {
    const v = this.v;
    const rows = v.players.map((p, i) => ({ p, i, n: peaksOf(v, i) })).sort((a, b) => b.n - a.n);
    return `<table><thead><tr><th>Name</th><th>Gipfel</th><th>Bester Zug</th><th>Abgerutscht</th></tr></thead><tbody>${rows.map(({ p, i, n }) => `<tr class="${v.winners && v.winners.includes(i) ? 'w' : ''}"><td>${badgeSVG(i)} ${esc(p.name)}${i === v.me ? ' (du)' : ''}</td><td>${n}</td><td>${v.stats[i].best}</td><td>${v.stats[i].busts}</td></tr>`).join('')}</tbody></table>`;
  }
  renderEnd() {
    const v = this.v;
    if (v.phase !== 'end') { this.endEl.hidden = true; this.over = false; return; }
    if (!this.over) { this.over = true; this.ready = false; this.later(this.seenAny ? 900 : 0, () => { this.ready = true; this.closeLay(); if (v.winners.includes(v.me)) sfx.win(); this.renderEnd(); }); }
    if (!this.ready) return;
    this.set('end', `<div class="ec"><div class="ef">${v.winners.map((i) => badgeSVG(i)).join('')}</div><h2>${esc(winText(v, v.winners))}</h2>${this.scoreHTML()}${this.session && this.session.isHost
      ? '<button type="button" class="wb" data-ui="again">Noch eine Partie</button><button type="button" class="wb line" data-ui="lobby">Zum Warteraum</button>'
      : '<p>Der Spielleiter entscheidet, wie es weitergeht.</p><button type="button" class="wb line" data-ui="leave">Raum verlassen</button>'}</div>`);
    this.endEl.hidden = false;
  }
}
