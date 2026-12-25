// Der Skattisch. Zeichnet nur die eigene Sicht und meldet Wünsche an die Spielleitung.
import { Tisch, seatBox, tableGeo } from '../ui/tisch.js';
import { Hand } from '../ui/karten.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { BLATT, RUECKEN } from './blatt.js';
import { rat } from './bots.js';
import { ARTEN, sortiert, summe } from './spiel.js';
import { REIZ, mindestens } from './wertung.js';
import { CH, place, plaetze } from './layout.js';
import { GAME, STELLE, ergebnis, esc, faktorText, hinweis, imStich, kurz, listText, musst, nenne, plus, punkteText, rulesHTML, schild, stand, untertitel } from './text.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const INK = '#2e1708'; const HELL = '#ffe0a3';
const THEME = { rim: '#6d3c17', felt: 'url(#sk-holz)', line: 'transparent', plate: INK, ink: '#fff', onPlate: HELL, onInk: INK };
const MENU = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.5h16M3 11h16M3 16.5h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const HOLZ = '<svg class="sk-defs" width="0" height="0" aria-hidden="true"><defs><pattern id="sk-holz" width="390" height="64" patternUnits="userSpaceOnUse"><rect width="390" height="64" fill="#b9783a"/><path d="M0 1h390M130 1v63" stroke="#94591f" stroke-width="2.500"/><g fill="none" stroke="#94591f" stroke-width="1.500" opacity=".7"><path d="M0 20q60-8 126 2M0 42q40 10 126 0M138 16q90 14 252 2M138 34q60-6 120 4t132-2M138 52q120-10 252 0"/><ellipse cx="66" cy="31" rx="14" ry="4"/></g></pattern></defs></svg>';
const CLOSE = '<button type="button" class="sk-btn" data-ui="close">Zurück zum Tisch</button>';
const TEILE = ['sub', 'warn', 'table', 'tisch', 'felt', 'stock', 'trick', 'tag', 'low', 'info', 'panel', 'hand', 'row', 'lay'];

// Der gemeinsame Tisch, nur sitzen zwei Mitspieler weiter oben (siehe layout.js). Die Fächer zeichnet er deshalb selbst.
class Stammtisch extends Tisch {
  draw() {
    super.draw();
    const W = this.el.clientWidth; const H = this.el.clientHeight;
    if (!this.spots || !W || !H) return;
    const seats = [...this.spots.keys()]; const { small, w, h } = seatBox(seats.length, W, H); const g = tableGeo(W, H, h); const pts = plaetze(seats.length, W, H);
    seats.forEach((s, k) => { this.spots.set(s, pts[k]); Object.assign(this.box.children[k].style, { left: (pts[k].x - w / 2).toFixed(1) + 'px', top: (pts[k].y - h / 2).toFixed(1) + 'px' }); });
    this.svg.insertAdjacentHTML('beforeend', seats.map((s, k) => this.fan(this.x.seats[s].faecher, pts[k], g, small ? 0.62 : 0.9)).join(''));
  }
}

export class Table {
  constructor(root, ctx) {
    Object.assign(this, { root, ctx, partie: null, v: null, m: null, b: BLATT.franz, html: {}, timers: new Set(), sent: false });
    this.reset();
    root.innerHTML = `<div class="sk">${HOLZ}
      <header class="sk-top"><button type="button" class="sk-ic" data-ui="menu" aria-label="Menü">${MENU}</button><div class="sk-title"><h1>${esc(GAME)}</h1><p class="sk-sub"></p></div><button type="button" class="sk-ic sk-q" data-ui="rules" aria-label="Regeln">?</button></header>
      <p class="sk-warn" role="status" hidden></p>
      <div class="sk-table"><div class="sk-tisch"></div><div class="sk-felt"><div class="sk-stock"></div><div class="sk-trick" role="img"></div><div class="sk-tag"></div></div></div>
      <div class="sk-low"><div class="sk-slot"><div class="sk-info" aria-live="polite"></div><div class="sk-panel"></div></div><div class="sk-hand"></div><div class="sk-row"></div></div>
      <div class="sk-lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of TEILE) this[k + 'El'] = this.el.querySelector('.sk-' + k);
    this.tisch = new Stammtisch(this.tischEl, { theme: THEME, back: RUECKEN, onSeat: (i) => this.seat(i) });
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => { if (e.key === 'Escape' && !this.layEl.hidden && this.lay !== 'end') this.close(); };
    document.addEventListener('keydown', this.onKey);
    this.obs = new ResizeObserver(() => { if (this.v) { this.drawTable(); this.renderHand(); } });
    this.obs.observe(this.tableEl);
  }
  connect(partie) { this.partie = partie; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    for (const t of this.timers) clearTimeout(t);
    document.removeEventListener('keydown', this.onKey);
    this.obs.disconnect(); this.tisch.stop(); if (this.hand) this.hand.stop();
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(k, html) { if (this.html[k] !== html) { this.html[k] = html; this[k + 'El'].innerHTML = html; } }
  name(i) { const p = this.ctx.roster[i]; return p ? String(p.name) : '?'; }
  // Eigene, noch nicht abgeschickte Auswahl
  reset() { Object.assign(this, { pick: null, weg: [], art: null, dazu: { ouvert: false, schneider: false, schwarz: false }, aus: false, say: null }); }

  // ---------- Neue Sicht ----------
  status({ err, lost }) {
    if (err) { this.sent = false; this.ctx.toast(err); if (this.v) this.render(); }
    if (lost !== undefined) { this.lost = lost; if (this.v) this.renderWarn(); }
  }
  show(v, m) {
    const old = this.v;
    this.v = v; this.m = m; this.sent = false; this.b = BLATT[v.cfg.blatt];
    if (!this.hand) this.hand = new Hand(this.handEl, { onTap: (c) => this.tap(c), face: this.b.face, name: this.b.name });
    this.end = m.left === null || m.left === undefined ? null : performance.now() + m.left;
    if (!old || old.game !== v.game || old.phase !== v.phase) { const keep = old && old.game === v.game && ['stiche', 'stich'].includes(v.phase) ? this.pick : null; this.reset(); this.pick = keep; }
    if (this.say === null || this.say <= v.reiz.w) this.say = REIZ.find((x) => x > v.reiz.w) || null;
    if (!v.mine || !v.mine.includes(this.pick)) this.pick = null;
    if (v.legal) { if (!v.legal.includes(this.pick)) this.pick = null; if (v.legal.length === 1) [this.pick] = v.legal; }
    this.render(old);
    if (old) this.after(old);
    if (v.phase === 'aus') { if (this.lay !== 'end') this.renderEnd(); } else if (this.lay === 'end') this.close();
  }
  get spielt() { return this.v.me !== null && this.v.act.includes(this.v.me); }
  get mine() { return this.v.me !== null && this.v.turn === this.v.me; }
  get w() { return nenne(this.v, this.ctx.roster); }
  after(old) {
    const v = this.v;
    if (old.game !== v.game) {
      sfx.deal(10);
      if (!calm()) [...this.handEl.children].forEach((c, i) => c.firstElementChild.animate([{ translate: '0 90px', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 260, delay: i * 35, easing: 'ease-out', fill: 'backwards' }));
    } else if (v.kontra > old.kontra) { sfx.chip(); this.ctx.toast(v.kontra === 1 ? 'Kontra!' : 'Re!'); }
    else if (v.trick.length > old.trick.length || (v.auf && !old.auf)) sfx.card();
    else if (v.phase === 'reizen' && v.k !== old.k) sfx.chip();
    if (v.phase === 'ende' && old.phase !== 'ende' && this.v.me !== null && v.res.punkte[v.me] > 0) sfx.win();
    if (this.mine && !(old.turn === old.me && old.game === v.game && old.phase === v.phase && old.k === v.k)) {
      sfx.turn(); if (navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } }
      if (this.lay === 'menu') this.close();
    }
  }

  // ---------- Zeichnen ----------
  render(old = null) {
    this.renderSub(); this.renderWarn(); this.renderInfo(); this.renderPanel(); this.renderHand(); this.renderRow(); this.drawTable(old);
  }
  renderSub() { this.set('sub', esc(untertitel(this.v, this.w, this.b))); }
  renderWarn() {
    const away = this.v.me !== null && this.m.away[this.v.me];
    const h = this.lost ? 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.' : away ? 'Ein Computer spielt gerade für dich. <button type="button" class="sk-ln" data-ui="back">Selbst weiterspielen</button>' : '';
    this.set('warn', h); this.warnEl.hidden = !h;
  }
  seatOf(i, eng) {
    const v = this.v; const ende = (v.phase === 'ende' || v.phase === 'aus') && v.res;
    const lines = ende ? [v.res.punkte[i] ? plus(v.res.punkte[i]) : '±0', punkteText(v.score[i])] : [this.m.away[i] ? 'Computer spielt' : schild(v, i, this.w), punkteText(v.score[i])].map((t) => (eng ? kurz(t) : t));
    return { name: this.name(i), lines, on: v.phase === 'stich' ? v.last.w === i : v.turn === i, dim: !v.act.includes(i) && !ende, faecher: ende ? 0 : v.offen && i === v.solo ? 0 : v.cnt[i] };
  }
  drawTable(old = null) {
    const v = this.v; const W = this.tableEl.clientWidth; const H = this.tableEl.clientHeight;
    if (!W || !H) return;
    const others = v.me === null ? v.n : v.n - 1; this.el.classList.toggle('sk-zwei', others === 2); const L = place(W, H, others, this.spielt); this.L = L;
    const seats = v.score.map((_, i) => this.seatOf(i, L.box.w < 80));
    L.faecher.forEach((ok, k) => { if (!ok) seats[v.me === null ? k : (v.me + 1 + k) % v.n].faecher = 0; });
    this.tisch.update({ me: v.me, seats });
    this.renderStock(L); this.renderTrick(L, old);
    const lies = v.phase === 'stiche' || v.phase === 'stich'; const f = faktorText(v);
    const tag = lies ? [f, v.trick.length && v.cfg.augen && v.sp.art !== 'null' ? `${imStich(v.trick)} Augen im Stich` : ''] : ['reizen', 'skat', 'druecken'].includes(v.phase) ? [v.doppelt ? 'Bock: zählt doppelt' : '', v.reiz.w ? `Gereizt: ${v.reiz.w}` : 'Noch nichts gereizt'] : [];
    this.tagEl.style.top = L.tagY + 'px'; this.tagEl.classList.toggle('sk-eng', L.tagH < 30);
    this.set('tag', tag.filter(Boolean).slice(L.tagH < 30 ? -1 : 0).map((t, i, a) => `<span class="${t === f || (a.length > 1 && !i) ? 'sk-mal' : ''}">${t}</span>`).join(''));
  }
  // Der Skat: beim Reizen groß in der Mitte, beim Spielen klein oben, am Ende offen.
  renderStock(L) {
    const v = this.v; const lies = v.phase === 'stiche' || v.phase === 'stich'; const ende = v.phase === 'ende' || v.phase === 'aus';
    const p = lies ? L.stock : L.mitte; const offen = ende && v.res.skat;
    if (!p || v.phase === 'druecken' || (ende && !offen)) { this.set('stock', ''); return; }
    const w = Math.max(24, p.w); const h = w * CH; Object.assign(this.stockEl.style, { left: p.x + 'px', top: p.y + 'px' });
    const card = (k) => (offen ? this.b.face(v.res.skat[k]) : this.b.back()); const d = offen ? 0.56 : 0.34;
    this.set('stock', `<div style="width:${(w * (1 + 2 * d)).toFixed(0)}px;height:${h.toFixed(0)}px">${[0, 1].map((k) => `<span style="width:${w.toFixed(0)}px;transform:translate(${(k ? w * 2 * d : 0).toFixed(1)}px,${k ? 2 : 0}px) rotate(${(k ? 6 : -8) * (offen ? 0.6 : 1)}deg)">${card(k)}</span>`).join('')}</div><b>${offen && v.res.art !== 'ramsch' && !v.res.sp.hand ? 'Gedrückt' : 'Skat'}</b>`);
  }
  slot(i) {
    const v = this.v; const n = v.me === null ? -1 : v.me;
    if (this.spielt) return i === v.me ? 2 : v.act[(v.act.indexOf(v.me) + 1) % 3] === i ? 0 : 1;
    // Wer zuschaut, sieht die drei in der Reihenfolge, in der sie um den Tisch sitzen.
    return v.act.slice().sort((a, b) => ((a - n - 1 + v.n) % v.n) - ((b - n - 1 + v.n) % v.n)).indexOf(i);
  }
  spot(i) { return i === this.v.me ? { x: this.L.cx, y: this.tableEl.clientHeight + 40 } : this.tisch.spot(i); }
  renderTrick(L, old) {
    const v = this.v; const el = this.trickEl; const have = new Map([...el.children].filter((x) => !x.dataset.weg).map((x) => [x.dataset.c, x]));
    const now = v.phase === 'ende' || v.phase === 'aus' ? [] : v.trick;
    el.setAttribute('aria-label', now.length ? 'Im Stich: ' + listText(now.map(([i, c]) => `${this.b.name(c)} von ${i === v.me ? 'dir' : this.name(i)}`)) : 'Noch keine Karte im Stich');
    for (const [i, c] of now) {
      const p = L.at[this.slot(i)]; let x = have.get(c); const neu = !x;
      if (neu) { x = document.createElement('span'); x.dataset.c = c; x.innerHTML = this.b.face(c); el.appendChild(x); }
      have.delete(c);
      Object.assign(x.style, { left: p.x.toFixed(1) + 'px', top: p.y.toFixed(1) + 'px', width: L.cw.toFixed(1) + 'px', rotate: p.a + 'deg', zIndex: p.z });
      x.classList.toggle('sk-hoch', v.phase === 'stich' && v.last.w === i);
      if (neu && old && !calm()) { const s = this.spot(i); x.animate([{ transform: `translate(${s.x - p.x}px,${s.y - p.y}px) scale(.6)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
    }
    // Der Stich wandert zu dem, der ihn gemacht hat.
    for (const x of have.values()) {
      if (!old || !v.last || old.game !== v.game || calm()) { x.remove(); continue; }
      x.dataset.weg = '1'; const s = this.spot(v.last.w); const at = { x: parseFloat(x.style.left), y: parseFloat(x.style.top) };
      x.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${s.x - at.x}px,${s.y - at.y}px) scale(.35)`, opacity: 0.1 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
      this.later(300, () => x.remove());
    }
  }
  renderInfo() {
    const v = this.v; const { w, b } = this; let h = '';
    if (v.phase === 'ende' || v.phase === 'aus') { this.set('info', ''); return; }
    const st = stand(v, w); const lies = v.phase === 'stiche' || v.phase === 'stich';
    if (st) h += `<div class="sk-aug"><p><b>${esc(st.l)}</b><b>${esc(st.r)}</b></p><div class="sk-bar"><i style="width:${(Math.min(120, st.x) / 1.2).toFixed(1)}%"></i>${st.ziel && st.ziel < 120 ? `<u style="left:${(st.ziel / 1.2).toFixed(1)}%"></u>` : ''}</div></div>`;
    else if (lies && v.sp.art === 'null') h += `<p class="sk-cap">${v.solo === v.me ? 'Du darfst' : esc(this.name(v.solo)) + ' darf'} keinen Stich machen.</p>`;
    if (v.offen && v.solo !== v.me) h += `<div class="sk-offen" role="img" aria-label="Offene Karten von ${esc(this.name(v.solo))}: ${esc(listText(sortiert(v.offen, v.sp.art).map(b.name)))}">${sortiert(v.offen, v.sp.art).map((c) => `<span>${b.face(c)}</span>`).join('')}</div>`;
    const t = hinweis(v, w, b);
    h += `<p class="sk-todo${this.mine ? ' sk-ich' : ''}">${esc(t)}${this.timeBar()}</p>`;
    if (!this.spielt) h += `<p class="sk-cap">${v.me === null ? 'Du schaust zu.' : v.dealer === v.me ? 'Du hast gegeben und setzt dieses Spiel aus.' : 'Du setzt dieses Spiel aus.'}</p>`;
    this.set('info', h);
  }
  timeBar() {
    const left = this.end === null ? 0 : Math.max(0, this.end - performance.now()); const all = this.v.cfg.timer * (['skat', 'druecken'].includes(this.v.phase) ? 2 : 1);
    return left && all ? `<i class="sk-time"><u style="--from:${Math.min(1, left / (all * 1000)).toFixed(3)};--ms:${Math.round(left)}ms"></u></i>` : '';
  }
  // ---------- Reizen, Drücken und Ansagen ----------
  // Was ein Spiel mit der eigenen Hand mindestens zählt (mit der gerade getroffenen Auswahl).
  wert(art) {
    const v = this.v; const hand = v.phase === 'skat'; const d = this.dazu; const nul = art === 'null';
    const sp = { art, hand, ouvert: d.ouvert && (nul || hand), schwarz: !nul && hand && (d.schwarz || d.ouvert), schneider: !nul && hand && (d.schneider || d.schwarz || d.ouvert) };
    return mindestens(v.mine, sp);
  }
  cells(tippen) {
    const v = this.v; const { b } = this; const zahl = v.cfg.hilfe;
    return `<div class="sk-cells">${ARTEN.map((a) => {
      const x = zahl ? this.wert(a) : 0; const s = ['grand', 'null'].includes(a);
      const cls = [s ? 'sk-wort' : '', this.art === a || (!tippen && this.tipp && this.tipp.art === a) ? 'sk-on' : '', zahl && x < v.reiz.w ? 'sk-tief' : ''].filter(Boolean).join(' ');
      const inner = `${s ? `<b>${b.art(a)}</b>` : b.zeichen(a)}${zahl ? `<strong>${x}</strong>` : s ? '' : `<small>${b.farbe(a)}</small>`}`;
      return tippen ? `<button type="button" class="${cls}" data-art="${a}" aria-pressed="${this.art === a}" aria-label="${b.art(a)}${zahl ? `, zählt ${x}` : ''}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${b.art(a)} zählt ${x}">${inner}</span>`;
    }).join('')}</div>`;
  }
  renderPanel() {
    const v = this.v; const { b, w } = this; let h = '';
    if (v.phase === 'ende' || v.phase === 'aus') {
      const r = ergebnis(v, w, b); const me = v.me;
      h = `<div class="sk-res"><h2>${esc(r.kopf)}</h2>${r.zeilen.map((z, i) => `<p class="${i ? '' : 'sk-fett'}">${esc(z)}</p>`).join('')}${me === null ? '' : `<p class="sk-konto">${v.res.punkte[me] ? `<strong class="${v.res.punkte[me] < 0 ? 'sk-minus' : ''}">${plus(v.res.punkte[me])}</strong> Du hast jetzt` : 'Du hast'} ${punkteText(v.score[me])}.</p>`}</div>`;
    } else if (v.phase === 'reizen' && this.spielt) {
      const da = v.reiz.last[v.me] !== 'passe';
      if (v.cfg.hilfe && da && (!this.tipp || this.tipp.game !== v.game)) { const r = rat(v.mine, v.act.indexOf(v.me)); this.tipp = { game: v.game, art: r && r.art }; }
      const t = v.cfg.hilfe && da ? ` So weit reicht dein Blatt. ${this.tipp.art ? `Am besten ${b.art(this.tipp.art)}.` : 'Gut sieht nichts davon aus.'}` : '';
      h = `<p class="sk-cap">Du bist ${STELLE[v.act.indexOf(v.me)]}.${t}</p>${v.cfg.hilfe && da ? this.cells(false) : ''}`;
    } else if (this.mine && v.phase === 'druecken') {
      h = this.cells(true) + (this.art === 'null' ? this.toggles(['ouvert']) : this.zuTief());
    } else if (this.mine && v.phase === 'skat') {
      h = this.aus ? this.cells(true) + this.toggles(this.art === 'null' ? ['ouvert'] : ['schneider', 'schwarz', 'ouvert']) : `<p class="sk-cap">Lässt du ihn liegen, zählt dein Spiel eine Stufe mehr.</p>`;
    }
    this.set('panel', h);
  }
  // Der Hinweis hilft beim Reizen, deshalb gibt es ihn nur mit Reizhilfe.
  zuTief() {
    const v = this.v; const { b } = this;
    if (!this.art || !v.cfg.hilfe) return '<p class="sk-cap"></p>';
    const x = this.wert(this.art);
    return `<p class="sk-cap${x < v.reiz.w ? ' sk-rot' : ''}">${x < v.reiz.w ? `${b.art(this.art)} zählt sicher nur ${x}, gereizt sind ${v.reiz.w}. Dir fehlt noch etwas.` : `${b.art(this.art)} zählt mindestens ${x}.`}</p>`;
  }
  toggles(list) {
    const T = { ouvert: 'Offen', schneider: 'Schneider', schwarz: 'Schwarz' }; const d = this.dazu;
    const on = (k) => d[k] || (this.art !== 'null' && ((k === 'schwarz' && d.ouvert) || (k === 'schneider' && (d.schwarz || d.ouvert))));
    return `<div class="sk-dazu"><span>Ansagen:</span>${list.map((k) => `<button type="button" data-dazu="${k}" aria-pressed="${on(k)}" class="${on(k) ? 'sk-on' : ''}">${T[k]}</button>`).join('')}</div>`;
  }
  renderHand() {
    const v = this.v; const zeigen = this.spielt && v.mine && !['ende', 'aus'].includes(v.phase);
    this.handEl.hidden = !zeigen; this.el.classList.toggle('sk-ohne', !zeigen);
    if (!zeigen || !this.hand) return;
    const H = this.el.clientHeight; const W = this.el.clientWidth;
    this.hand.cw = W > H ? (H < 540 ? 62 : 84) : H < 620 ? 56 : H < 740 ? 66 : 82;
    const art = v.sp ? v.sp.art : this.art || 'grand';
    this.hand.update({ cards: sortiert(v.mine, art), picked: v.phase === 'druecken' ? this.weg : this.pick ? [this.pick] : [], playable: v.legal });
  }
  renderRow() {
    const v = this.v; const { b } = this; const r = v.reiz;
    const btn = (ui, text, cls = '', on = true, more = '') => `<button type="button" class="sk-btn ${cls}" data-ui="${ui}" ${more} ${on && !this.sent ? '' : 'disabled'}>${text}</button>`;
    let h = '';
    if (v.phase === 'ende') { if (v.me !== null) h = btn('bereit', v.ready[v.me] ? 'Warte kurz …' : v.game >= v.total ? 'Zum Endstand' : 'Weiter', '', !v.ready[v.me]); } else if (v.phase === 'reizen' && this.mine) {
      if (r.am === 'hear') h = btn('passe', 'Passen', 'line') + btn('ja', `Ja, ${r.w}`);
      else {
        const k = REIZ.indexOf(this.say); const allein = r.stufe === 2;
        h = btn('passe', 'Passen', 'line') + (allein ? btn('sag', `Für ${this.say} spielen`) : `<button type="button" class="sk-step" data-step="-1" aria-label="weniger" ${REIZ[k - 1] > r.w ? '' : 'disabled'}>−</button>${btn('sag', this.say ? `${this.say} sagen` : 'Höher geht nicht', '', !!this.say)}<button type="button" class="sk-step" data-step="1" aria-label="mehr" ${this.say && k < REIZ.length - 1 ? '' : 'disabled'}>+</button>`);
      }
    } else if (v.phase === 'skat' && this.mine) {
      h = this.aus ? btn('zu', 'Zurück', 'line') + btn('los', this.art ? `${b.art(this.art)} Hand spielen` : 'Spiel wählen', 'breit', !!this.art) : btn('hand', 'Aus der Hand', 'line') + btn('nimm', 'Skat aufnehmen');
    } else if (v.phase === 'druecken' && this.mine) {
      const n = 2 - this.weg.length;
      h = btn('los', n ? (n === 2 ? 'Zwei Karten antippen' : 'Noch eine Karte') : this.art ? `${b.art(this.art)} spielen` : 'Spiel wählen', '', !n && !!this.art);
    } else if (v.phase === 'stiche' || v.phase === 'stich') {
      if (this.spielt) h = btn('karte', this.pick ? `${b.name(this.pick)} legen` : this.mine ? 'Karte antippen' : 'Warten', 'breit', this.mine && !!this.pick);
      h += v.kann ? btn('kontra', v.kann === 're' ? 'Re' : 'Kontra', 'line') : btn('letzter', 'Letzter Stich', 'line', !!v.last && v.phase !== 'stich');
    }
    this.set('row', h); this.rowEl.hidden = !h;
  }

  // ---------- Eingaben ----------
  send(a, frei = false) {
    if (!this.partie || (!frei && this.partie.busy)) return;
    this.sent = true; const v = this.v; this.partie.act(a);
    if (!this.dead && this.v === v) this.renderRow();
  }
  tap(c) {
    const v = this.v;
    if (this.sent) return;
    if (v.phase === 'druecken' && this.mine) { this.weg = this.weg.includes(c) ? this.weg.filter((x) => x !== c) : [...this.weg, c].slice(-2); sfx.card(); } else if ((v.phase === 'stiche' || v.phase === 'stich') && this.spielt) {
      if (v.legal && !v.legal.includes(c)) { this.ctx.toast(musst(v, this.b)); return; }
      if (this.pick === c && this.mine) { this.send({ t: 'karte', c }); return; }
      this.pick = this.pick === c ? null : c;
    } else return;
    this.renderHand(); this.renderRow();
  }
  click(e) {
    const t = e.target.closest('[data-ui],[data-step],[data-art],[data-dazu]');
    if (!t || !this.v) return;
    const v = this.v; const { ui, step, art, dazu } = t.dataset;
    if (step) { const x = REIZ[REIZ.indexOf(this.say) + Number(step)]; if (x > v.reiz.w) { this.say = x; this.renderRow(); const q = this.rowEl.querySelector(`[data-step="${step}"]`); if (q && !q.disabled) q.focus({ preventScroll: true }); } return; }
    if (art) { this.art = this.art === art ? null : art; if (this.art === 'null') this.dazu.schneider = this.dazu.schwarz = false; this.renderPanel(); this.renderHand(); this.renderRow(); return; }
    if (dazu) { this.schalte(dazu); this.renderPanel(); return; }
    switch (ui) {
      case 'passe': case 'ja': case 'nimm': this.send({ t: ui }); break;
      case 'sag': if (this.say) this.send({ t: 'sag', w: this.say }); break;
      case 'hand': case 'zu': this.aus = ui === 'hand'; if (!this.aus) this.reset(); this.renderPanel(); this.renderHand(); this.renderRow(); break;
      case 'los': {
        if (!this.art) break;
        const d = this.dazu; const druck = v.phase === 'druecken';
        this.send({ t: 'spiel', art: this.art, ouvert: d.ouvert && (!druck || this.art === 'null'), schneider: d.schneider && !druck, schwarz: d.schwarz && !druck, ...(druck ? { weg: this.weg } : {}) });
        break;
      }
      case 'karte': if (this.pick) this.send({ t: 'karte', c: this.pick }); break;
      case 'kontra': this.open(`<h3>${v.kann === 're' ? 'Re' : 'Kontra'} sagen?</h3><p>Das Spiel zählt dann ${v.kann === 're' ? 'noch einmal ' : ''}doppelt, für beide Seiten.</p><button type="button" class="sk-btn" data-ui="sagk" data-k="${v.kann}">${v.kann === 're' ? 'Re' : 'Kontra'}</button>${CLOSE.replace('sk-btn', 'sk-btn line')}`); break;
      case 'sagk': this.close(); this.send({ t: t.dataset.k === 're' ? 're' : 'kontra', g: v.game }, true); break;
      case 'bereit': this.send({ t: 'bereit', g: v.game }, true); break;
      case 'letzter': this.letzter(); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(v.cfg, this.b) + CLOSE); break;
      case 'points': this.open(`<h3>Punkte</h3><p>Spiel ${v.game} von ${v.total}</p>${this.listHTML()}${CLOSE}`); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.close(); break;
      case 'back': if (this.partie) this.partie.back(); break;
      case 'proxy': this.partie.setProxy(Number(t.dataset.who), t.dataset.on === '1'); this.close(); break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Der Raum und sein Code bleiben.</p><button type="button" class="sk-btn" data-ui="lobby">Beenden</button><button type="button" class="sk-btn line" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }
  // Schwarz schließt Schneider ein, offen beides. Beim Abwählen fällt weg, was darauf aufbaut.
  schalte(k) {
    const d = this.dazu;
    if (this.art === 'null') { d.ouvert = !d.ouvert; return; }
    const o = ['schneider', 'schwarz', 'ouvert']; const an = o.map((x, i) => o.slice(i).some((y) => d[y])); const i = o.indexOf(k); const n = an[i] ? i : i + 1;
    o.forEach((x, j) => { d[x] = j < n; });
  }

  // ---------- Fenster ----------
  open(html, kind = 'menu') { this.lay = kind; this.layEl.innerHTML = `<div class="sk-sheet" role="dialog" aria-modal="true">${html}</div>`; this.layEl.hidden = false; this.layEl.scrollTop = 0; }
  close() {
    this.lay = null; this.layEl.hidden = true; this.layEl.innerHTML = '';
    if (this.v && this.v.phase === 'aus') this.renderEnd();
  }
  letzter() {
    const v = this.v; const l = v.last;
    if (!l) return;
    this.open(`<h3>Letzter Stich</h3><div class="sk-drei">${l.cards.map(([i, c]) => `<figure class="${i === l.w ? 'sk-on' : ''}">${this.b.face(c)}<figcaption>${i === v.me ? 'Du' : esc(this.name(i))}</figcaption></figure>`).join('')}</div><p>${l.w === v.me ? 'Du hast' : esc(this.name(l.w)) + ' hat'} ihn gemacht${v.cfg.augen && v.sp.art !== 'null' ? `, ${summe(l.cards.map((x) => x[1]))} Augen` : ''}.</p>${CLOSE}`, 'last');
  }
  menu() {
    const b = (ui, t) => `<button type="button" class="sk-btn line" data-ui="${ui}">${t}</button>`;
    this.open(`<h3>Menü</h3>${b('points', 'Punktestand')}${b('rules', 'Regeln')}${b('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${this.ctx.isHost ? b('stop', 'Partie beenden, zurück in den Warteraum') : ''}${b('leave', 'Spiel verlassen')}${CLOSE}`);
  }
  seat(i) {
    const v = this.v; const p = this.ctx.roster[i]; const away = this.m.away[i];
    if (!p) return;
    const [g, l] = v.siege[i];
    this.open(`<h3>${esc(p.name)}</h3><p>${punkteText(v.score[i])}. Allein gespielt: ${g} gewonnen, ${l} verloren.</p>${this.ctx.isHost && !p.bot && i !== v.me ? `<button type="button" class="sk-btn line" data-ui="proxy" data-who="${i}" data-on="${away === 'computer' ? 0 : 1}">${away === 'computer' ? 'Wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`);
  }
  listHTML() {
    const v = this.v; const rank = v.rank || v.score.map((x, seat) => ({ seat, place: 1 + v.score.filter((y) => y > x).length })).sort((a, b) => a.place - b.place || a.seat - b.seat);
    return `<ol class="sk-list">${rank.map(({ seat: i, place: p }) => `<li class="${i === v.me ? 'sk-me' : ''}"><i>${p}.</i><span><b>${i === v.me ? 'Du' : esc(this.name(i))}</b><small>${v.siege[i][0]} gewonnen, ${v.siege[i][1]} verloren</small></span><strong>${v.score[i] < 0 ? '−' + -v.score[i] : v.score[i]}</strong></li>`).join('')}</ol>`;
  }
  renderEnd() {
    const v = this.v; if (!v.rank) return;
    const win = v.rank.filter((x) => x.place === 1).map((x) => x.seat);
    const head = win.length === 1 ? (win[0] === v.me ? 'Du gewinnst!' : `${esc(this.name(win[0]))} gewinnt!`) : `${esc(listText(win.map((i) => (i === v.me ? 'Du' : this.name(i)))))} ${win.includes(v.me) ? 'gewinnt' : 'gewinnen'}!`;
    this.open(`<h3>${head}</h3><p>Nach ${v.game} Spielen</p>${this.listHTML()}${this.ctx.isHost ? '<button type="button" class="sk-btn" data-ui="lobby">Zurück in den Warteraum</button>' : '<p>Der Spielleiter bringt euch zurück in den Warteraum.</p>'}`, 'end');
  }
}
