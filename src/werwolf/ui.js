// Das Dorf auf dem Bildschirm. Zeichnet nur, was der Spielleiter schickt.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { nameOf } from '../names.js';
import { nightMove, secretOf, targetsOf } from './rules.js';
import { CLAW, ICON, SKY, badge, house, portrait } from './art.js';
import { layout, seatOrder } from './layout.js';
import { ROLLEN, chronicle, didWin, esc, goalText, headline, mmss, panel, readAloud, roleText, rulesHTML, voteList } from './text.js';

// Dunkel ist es nachts und dann, wenn die Werwölfe gewonnen haben.
const dark = (v) => ['rolle', 'nacht', 'hexe'].includes(v.phase) || (v.phase === 'ende' && v.win === 'wolf');
const CLOSE = '<button type="button" class="ww-k" data-ui="close">Schließen</button>';

// Kürzel für die Stimmen über den Häusern: so kurz wie möglich, aber eindeutig.
export function shorts(names) {
  return names.map((n, i) => { const g = [...n]; const same = (k) => names.some((m, j) => j !== i && [...m].slice(0, k).join('').toLowerCase() === g.slice(0, k).join('').toLowerCase()); return (same(1) ? g.slice(0, 2) : g.slice(0, 1)).join('') || '?'; });
}

// Lange Namen werden erst kleiner geschrieben und dann gekürzt.
let pen = null;
export function fitSize(name, room) {
  if (pen === null) pen = globalThis.document ? document.createElement('canvas').getContext('2d') : false;
  if (pen) pen.font = '800 16px "Alegreya Sans", sans-serif';
  const w = pen ? pen.measureText(name).width : name.length * 8;
  return Math.max(11, Math.min(16, Math.floor((32 * (room - 1)) / Math.max(1, w)) / 2));
}

// Was an einem Haus zu sehen ist. Nutzt nur die eigene Sicht.
export function houseState(v, x, i, ui) {
  const p = v.p[i]; const nacht = dark(v); const marks = []; const me = v.me;
  const known = p.role || (x.alle ? x.alle[i] : null);
  const wolf = (v.phase === 'nacht' || v.phase === 'hexe') && x.r === 'wolf' && p.alive && x.m.includes(i);
  if (known && known !== 'leiter') marks.push(badge(known));
  if (!known && x.seen) { const s = x.seen.filter((q) => q[0] === i).pop(); if (s) marks.push(typeof s[1] === 'string' ? badge(s[1]) : s[1] ? badge('wolf') : ICON.blick); }
  if (!known && x.r === 'wolf' && x.m.includes(i) && !wolf) marks.push(badge('wolf'));
  if (x.lieb === i || (x.lieb !== undefined && i === me) || (x.paar && x.paar.includes(i)) || (v.couple && v.couple.includes(i))) marks.push(ICON.herz);
  const z = ui.z ?? -1; const y = ui.y ?? -1; const live = me !== null && v.p[me].alive;
  let claw = false;
  if (v.phase === 'nacht') {
    if (x.r === 'wolf' && live) claw = z === i || (x.o || []).some((q) => q[1] === i);
    else if (x.wahl) claw = x.wahl.some((q) => q[1] === i);
    else if (z === i && live) marks.push(x.r === 'heiler' ? ICON.schild : x.r === 'seherin' ? ICON.blick : x.r === 'amor' && v.n === 1 ? ICON.herz : ICON.verdacht);
    if (y === i && live) marks.push(ICON.herz);
  }
  if (v.phase === 'hexe') { claw = x.opfer === i; if (ui.h && claw) marks.push(ICON.heil); if (y === i) marks.push(ICON.gift); }
  if (v.phase === 'schuss' && z === i) marks.push(ICON.ziel);
  // Stimmen: solange gewählt wird und während das Ergebnis verlesen wird.
  const voting = v.phase === 'tag' || v.phase === 'stich'; const showing = v.phase === 'bericht' && v.kind === 'urteil' && v.res;
  const list = voting ? v.votes : showing ? v.res.votes : null;
  const from = list ? list.map((q, k) => (q === i ? k : -1)).filter((k) => k >= 0) : [];
  const count = showing && !v.res.votes ? v.res.c[i] : 0;
  const fresh = v.phase === 'bericht' && v.news.some((q) => q.z === i);
  return { nacht, tot: !p.alive, wolf, claw, marks: marks.slice(0, 3), from, count, fresh, picked: z === i || y === i, voted: voting && p.alive && v.voted[i], pending: !!x.offen && x.offen.includes(i) };
}

export class Village {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, x: {}, m: null, p: null, lost: false, ui: {}, want: null, html: {}, nodes: [], key: '' });
    root.innerHTML = `<div class="ww" data-zeit="nacht">${SKY.tag}${SKY.nacht}
      <header class="ww-kopf"><button type="button" class="ww-i" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="ww-t"><h1>${esc(nameOf('werwolf'))}</h1><p class="ww-s"></p></div><button type="button" class="ww-i" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="ww-warn" role="status"></div>
      <main class="ww-dorf"></main>
      <section class="ww-unten"><div class="ww-sag" aria-live="polite"></div><p class="ww-uhr"></p><div class="ww-row"></div><div class="ww-btns"></div><div class="ww-tools"></div></section>
      <div class="ww-lage" hidden></div></div>`;
    this.el = root.firstElementChild;
    const q = (s) => this.el.querySelector(s);
    Object.assign(this, { dorf: q('.ww-dorf'), lage: q('.ww-lage'), uhr: q('.ww-uhr'), kopf: q('.ww-s') });
    this.el.addEventListener('click', (e) => this.click(e));
    // Karte gedrückt halten, um die eigene Rolle zu sehen
    const hold = (on) => (e) => { const c = on ? e.target.closest?.('.ww-karte') : this.held; if (!c) return; if (on) { if (e.type === 'keydown' && e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); } this.flip(on ? c : null); };
    this.el.addEventListener('pointerdown', hold(true)); this.el.addEventListener('keydown', hold(true));
    this.release = hold(false);
    for (const t of ['pointerup', 'pointercancel', 'keyup', 'blur']) window.addEventListener(t, this.release);
    document.addEventListener('visibilitychange', this.release);
    this.el.addEventListener('contextmenu', (e) => { if (e.target.closest('.ww-karte')) e.preventDefault(); });
    this.keys = (e) => { if (e.key === 'Escape' && !this.lage.hidden) this.close(); };
    document.addEventListener('keydown', this.keys);
    this.tick = setInterval(() => { this.clock(); this.sync(); }, 250);
    this.sizes = new ResizeObserver(() => { if (this.v) this.renderHouses(); });
    this.sizes.observe(this.dorf);
  }
  connect(p) { this.p = p; if (this.v) this.render(); }
  destroy() {
    clearInterval(this.tick);
    this.sizes.disconnect();
    document.removeEventListener('keydown', this.keys);
    document.removeEventListener('visibilitychange', this.release);
    for (const t of ['pointerup', 'pointercancel', 'keyup', 'blur']) window.removeEventListener(t, this.release);
  }
  set(sel, html) {
    if (this.html[sel] === html) return;
    this.html[sel] = html;
    this.el.querySelector(sel).innerHTML = html;
  }

  // ---------- Neuer Stand ----------
  get boss() { return !!this.v && this.v.me !== null && this.v.me === this.v.host; }
  show(v, m) {
    const old = this.v; const x = secretOf(v);
    this.v = v; this.m = m; this.x = x;
    this.deadline = v.left === null ? null : Date.now() + v.left;
    const key = `${v.game}/${v.phase}/${v.n}`;
    if (key !== this.key) {
      this.key = key; this.want = null;
      // Nach einem Neuladen steht da, was schon angetippt war.
      const vote = v.votes && v.me !== null ? v.votes[v.me] : null;
      this.ui = { z: x.z ?? vote ?? -1, y: x.y ?? -1, h: !!x.h, sent: x.z ?? -1, seen: false };
      if (old) this.sounds(old);
    } else if (!this.want && (v.phase === 'nacht' || v.phase === 'hexe') && x.d) Object.assign(this.ui, { z: x.z, y: x.y, h: !!x.h, sent: x.z });
    this.render();
    if (this.votesOpen) { if (voteList(v).length) this.lage.firstElementChild.firstElementChild.innerHTML = this.votesHTML(); else this.close(); }
    this.sync();
  }
  votesHTML() { return `<h3>Wer gegen wen?</h3>${voteList(this.v).map((k) => `<h4>${esc(k.titel)}</h4><p>${esc(k.wer)}</p>`).join('')}`; }
  sounds(old) {
    const { v } = this;
    if (v.phase === 'nacht' || v.phase === 'tag' || v.phase === 'stich') sfx.turn();
    else if (v.phase === 'bericht' && v.news.length) sfx.bomb();
    else if (v.phase === 'ende' && old.phase !== 'ende' && v.me !== null && didWin(v, v.me)) sfx.win();
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.want = null; const x = this.x; if (x.z !== undefined) Object.assign(this.ui, { z: x.z, y: x.y, h: !!x.h }); this.ctx.toast(err); }
    if (this.v) this.render();
  }
  // Nachts schickt jeder jeden Tipp sofort, damit das Rudel sieht, worauf die anderen zeigen, und niemand auffällt.
  // Ist gerade noch ein Zug unterwegs, geht der neueste danach hinaus.
  push(done) { const u = this.ui; this.want = nightMove(u.z, u.y, u.h, done); this.wantKey = this.key; this.sync(); }
  sync() {
    if (!this.want || !this.p || this.p.busy) return;
    const a = this.want; this.want = null;
    if (this.wantKey !== this.key) return;
    this.ui.sent = this.ui.z;
    this.p.act(a);
  }

  // ---------- Zeichnen ----------
  render() {
    const { v, x, ui } = this;
    this.el.dataset.zeit = dark(v) ? 'nacht' : 'tag';
    this.el.dataset.phase = v.phase;
    this.set('.ww-warn', this.warnHTML());
    this.renderHouses();
    const t = panel(v, x, ui, this.boss); this.t = t;
    const tell = v.me !== null && v.me === v.teller;
    const loud = tell ? readAloud(v) : '';
    const missing = tell && x.offen && x.offen.length && v.phase !== 'rolle' ? (x.offen.length > 6 ? `${x.offen.length} fehlen noch.` : `Es ${x.offen.length > 1 ? 'fehlen' : 'fehlt'}: ${x.offen.map((i) => v.p[i].name).join(', ')}.`) : '';
    const lines = t.lines.map((l) => `<p class="ww-gross">${esc(l.text)}</p>${l.role ? `<p>${esc(l.role)}</p>` : ''}`).join('');
    this.set('.ww-sag', loud ? `<p class="ww-klein">Lies vor:</p><p class="ww-vor">${esc(loud)}</p>${missing || v.phase === 'rolle' ? `<p>${esc(missing || t.small)}</p>` : ''}`
      : `${t.big ? `<p class="ww-gross">${esc(t.big)}</p>` : ''}${lines}${t.small ? `<p>${esc(t.small)}</p>` : ''}${t.note && v.phase !== 'tag' && v.phase !== 'stich' ? `<p class="ww-klein">${esc(t.note)}</p>` : ''}`);
    const btn = (b) => `<button type="button" class="ww-k ${b.kind}" data-ui="${b.act}" ${b.off ? 'disabled' : ''} ${b.kind === 'on' ? 'aria-pressed="true"' : ''}>${esc(b.label)}</button>`;
    this.set('.ww-row', (t.row || []).map(btn).join(''));
    let btns = t.buttons.map(btn).join('');
    if (v.phase === 'ende') btns = `${this.boss ? btn({ act: 'again', label: 'Noch eine Partie', kind: 'hot' }) : ''}${btns}${this.ctx.isHost ? btn({ act: 'lobby', label: 'Zum Warteraum', kind: 'plain' }) : ''}`;
    this.set('.ww-btns', btns);
    this.el.querySelector('.ww-btns').classList.toggle('viele', v.phase === 'ende' && this.ctx.isHost);
    this.set('.ww-tools', `${v.me !== null && !tell && v.phase !== 'ende' && v.phase !== 'rolle' ? btn({ act: 'card', label: 'Meine Rolle', kind: 'link' }) : ''}${(t.tools || []).map(btn).join('')}`);
    this.clock();
  }
  warnHTML() {
    const out = [];
    if (this.lost) out.push('Der Spielleiter ist gerade nicht erreichbar. Das Dorf wartet.');
    else if (this.ctx.solo) out.push('Testfassung: Die anderen sind Testspieler.');
    return out.map((t) => `<p>${t}</p>`).join('');
  }
  clock() {
    const { v } = this;
    if (!v) return;
    const head = headline(v);
    if (this.kopf.textContent !== head) this.kopf.textContent = head;
    const ms = this.deadline === null ? null : this.deadline - Date.now(); const vote = v.phase === 'tag' || v.phase === 'stich';
    let text = vote && this.t ? this.t.note : '';
    if (ms !== null && !v.soon && (vote || v.phase === 'nacht' || v.phase === 'hexe' || v.phase === 'schuss')) text = `${text ? text + ', noch' : 'Noch'} ${mmss(ms)}`;
    if (this.uhr.textContent !== text) this.uhr.textContent = text;
    this.uhr.classList.toggle('knapp', ms !== null && ms < 10000 && !v.soon);
  }
  renderHouses() {
    const { v, x, ui, m } = this; const W = this.dorf.clientWidth; const H = this.dorf.clientHeight;
    if (!W || !H) return;
    // Rolle ansehen: Statt des Dorfs liegt die eigene Karte da.
    const card = v.phase === 'rolle' && v.me !== null && v.me !== v.teller;
    this.el.classList.toggle('mit-karte', card);
    if (card !== !!this.cardEl) { if (card) { this.cardEl = document.createElement('div'); this.cardEl.className = 'ww-platz'; this.dorf.append(this.cardEl); this.cardEl.innerHTML = this.cardHTML(); } else { this.cardEl.remove(); this.cardEl = null; this.held = null; } }
    const order = seatOrder(v.p.length, v.me, v.teller); const L = layout(order.length, W, H);
    const can = targetsOf(v, x); const open = !(x.d && !(x.r === 'wolf' && v.phase === 'nacht')); const short = shorts(v.p.map((p) => p.name));
    order.forEach((i, k) => {
      let b = this.nodes[i];
      if (!b) { b = this.nodes[i] = document.createElement('button'); b.type = 'button'; b.className = 'ww-haus'; b.dataset.seat = i; this.dorf.append(b); }
      const s = houseState(v, x, i, ui); const pos = L.slots[k]; const me = i === v.me; const p = v.p[i]; const tap = !card && open && can.includes(i);
      b.style.cssText = `left:${(pos.x - L.cell / 2).toFixed(1)}px;top:${(pos.y - L.h).toFixed(1)}px;width:${L.cell.toFixed(1)}px;--hw:${L.w.toFixed(1)}px;--hh:${L.h.toFixed(1)}px;--fs:${me ? 16 : fitSize(p.name, L.cell - 14)}px`;
      b.classList.toggle('tot', s.tot); b.classList.toggle('ich', me); b.classList.toggle('wahl', s.picked); b.classList.toggle('geht', tap); b.classList.toggle('neu', s.fresh); b.classList.toggle('offen', s.pending); b.classList.toggle('zu', !!v.tied && v.phase === 'stich' && !v.tied.includes(i));
      b.disabled = !tap;
      const off = m && m.away[i] === 'offline';
      const role = p.role ? ROLLEN[p.role].name : '';
      const full = s.from.length > Math.max(2, Math.floor((L.cell + 2) / 21)); // Passen die Kürzel nicht nebeneinander, steht dort nur die Zahl.
      const votes = s.from.length && !full ? `<span class="ww-st">${s.from.map((q) => `<i>${esc(q === v.me ? 'Du' : short[q])}</i>`).join('')}</span>` : s.from.length || s.count ? `<span class="ww-st"><i class="zahl">${s.from.length || s.count}</i></span>` : '';
      const html = `<span class="ww-bau">${house(i, s)}${s.claw ? `<span class="ww-kralle">${CLAW}</span>` : ''}${s.marks.length ? `<span class="ww-marken">${s.marks.join('')}</span>` : ''}${votes}</span><span class="ww-schild">${s.voted ? '<svg class="ww-ok" viewBox="-9 -9 18 18" aria-hidden="true"><circle r="9" fill="#fff"/><circle r="7.500" fill="#2f7a3f"/><path d="M-3.700.300-1 3 4-2.700" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}<b>${esc(me ? 'Du' : p.name)}</b></span>${off ? '<span class="ww-weg">offline</span>' : ''}`;
      if (b._h !== html) { b._h = html; b.innerHTML = html; }
      const label = [me ? 'Dein Haus' : p.name, s.tot ? 'tot' : '', role, s.picked ? 'ausgewählt' : '', s.from.length ? `Stimmen von ${s.from.map((q) => (q === v.me ? 'dir' : v.p[q].name)).join(', ')}` : '', s.voted ? 'hat gestimmt' : '', off ? 'offline' : ''].filter(Boolean).join(', ');
      if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
      b.setAttribute('aria-pressed', String(s.picked));
    });
  }

  // ---------- Eigene Karte ----------
  cardHTML() {
    const { v, x } = this; const r = x.r;
    if (!r) return '';
    const pals = r === 'wolf' && x.m.length ? `<p><b>Dein Rudel:</b> ${esc(x.m.map((i) => v.p[i].name).join(', '))}</p>` : '';
    const love = x.lieb !== undefined ? `<p><b>Verliebt in:</b> ${esc(v.p[x.lieb].name)}</p>` : '';
    return `<div class="ww-karte" role="button" tabindex="0" aria-label="Karte gedrückt halten, um deine Rolle zu sehen"><div class="ww-rueck"><svg viewBox="-60 -60 120 120" aria-hidden="true"><circle r="46" fill="#ffe7a0"/><g transform="translate(0 6) scale(.72)"><path d="M-34 40C-36 18-26 4-12-6-10-20-4-30 6-42L4-54 14-46 30-62 27-44C26-34 22-28 18-22 20-6 18 10 20 40H8C8 28 4 22-2 20-10 24-14 30-14 40ZM-34 40C-48 38-52 26-46 14-42 24-38 28-30 28Z" fill="#141b38"/></g></svg><b>Gedrückt halten</b></div>
      <div class="ww-vorn" aria-hidden="true">${portrait(r)}<h2>${ROLLEN[r].name}</h2><p>${esc(roleText(r, v.cfg))}</p>${pals}${love}<p class="ww-ziel">${esc(this.goal(x))}</p></div></div>`;
  }
  // Ein Werwolf weiß, ob seine Liebe zum Rudel gehört. Alle anderen erfahren nicht, welche Rolle ihre Liebe hat.
  goal(x) {
    if (x.lieb === undefined) return goalText(x.r);
    if (x.r !== 'wolf') return `${goalText(x.r)} Ist deine Liebe ein Werwolf, gewinnt ihr nur zu zweit.`;
    return x.m.includes(x.lieb) ? goalText('wolf') : 'Deine Liebe gehört nicht zum Rudel: Ihr gewinnt nur zu zweit.';
  }
  flip(c) {
    if (this.held) { this.held.classList.remove('auf'); this.held.querySelector('.ww-vorn').setAttribute('aria-hidden', 'true'); }
    this.held = c;
    if (!c) return;
    c.classList.add('auf'); c.querySelector('.ww-vorn').removeAttribute('aria-hidden');
    if (!this.ui.seen) { this.ui.seen = true; if (this.v.phase === 'rolle') this.render(); }
  }

  // ---------- Eingaben ----------
  tap(i) {
    const { v, x, ui } = this;
    if (!dark(v)) sfx.chip(); // Nachts bleibt es still: Wer öfter tippt, wäre am Tisch zu hören.
    if (v.phase === 'nacht' && x.r === 'amor' && v.n === 1) {
      if (ui.z === i) { ui.z = ui.y; ui.y = -1; } else if (ui.y === i) ui.y = -1; else if (ui.z < 0) ui.z = i; else ui.y = i;
      this.push(false);
    } else if (v.phase === 'nacht' || v.phase === 'hexe') {
      if (ui.z !== i && ui.y >= 0) ui.y = -1; // Gift gilt nur für das Haus, das gerade gewählt ist
      ui.z = i; this.push(false);
    } else ui.z = i;
    this.render();
  }
  act(a) { if (this.p && !this.p.busy) this.p.act(a); else this.ctx.toast('Einen Moment, der letzte Tipp ist noch unterwegs.'); }
  click(e) {
    const b = e.target.closest('button');
    if (!b || !this.v) { if (e.target === this.lage) this.close(); return; }
    if (b.dataset.seat) { this.tap(Number(b.dataset.seat)); return; }
    const { v, x, ui } = this;
    switch (b.dataset.ui) {
      case 'ready': this.act({ t: 'rolle' }); break;
      case 'done': this.push(true); break;
      case 'heal': ui.h = !ui.h; if (ui.h && ui.y === x.opfer) ui.y = -1; if (ui.z < 0) { const l = targetsOf(v, x); if (l.length) ui.z = l.includes(x.opfer) ? x.opfer : l[0]; } this.push(false); this.render(); break;
      case 'poison': ui.y = ui.y >= 0 ? -1 : ui.z; this.push(false); this.render(); break;
      case 'vote': if (ui.z >= 0) this.act({ t: 'wahl', z: ui.z }); break;
      case 'abstain': ui.z = -1; this.act({ t: 'wahl', z: -1 }); this.render(); break;
      case 'shoot': if (ui.z >= 0) this.act({ t: 'schuss', z: ui.z }); break;
      case 'noshoot': this.act({ t: 'schuss', z: -1 }); break;
      case 'go': case 'count': this.act({ t: 'weiter' }); break;
      case 'more': this.act({ t: 'mehr' }); break;
      case 'again': this.act({ t: 'neu' }); break;
      case 'card': this.open(`${this.cardHTML()}${CLOSE}`, 'ww-nurkarte'); break;
      case 'log': this.open(`<h3>Was ist passiert?</h3>${chronicle(v).map((k) => `<h4>${esc(k.titel)}</h4>${k.zeilen.map((z) => `<p>${esc(z)}</p>`).join('')}`).join('')}${CLOSE}`); break;
      case 'votes': this.open(`<div class="ww-liste">${this.votesHTML()}</div>${CLOSE}`); this.votesOpen = true; break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(v.cfg, v.p.length) + CLOSE); break;
      case 'close': this.close(); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip(); this.menu();
        break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die Partie ist dann weg, der Raum bleibt.</p><button type="button" class="ww-k hot" data-ui="lobby">Beenden</button><button type="button" class="ww-k" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }

  // ---------- Blätter ----------
  menu() {
    const b = (ui, label) => `<button type="button" class="ww-k" data-ui="${ui}">${label}</button>`;
    this.open(`<h3>Menü</h3>${b('rules', 'Regeln')}${b('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${this.ctx.isHost ? b('stop', 'Partie beenden') : ''}${b('leave', 'Raum verlassen')}${b('close', 'Schließen')}`);
  }
  open(html, cls = '') {
    if (this.lage.hidden) this.from = document.activeElement;
    this.votesOpen = false;
    this.lage.innerHTML = `<div class="ww-blatt ${cls}" role="dialog" aria-modal="true">${html}</div>`;
    this.lage.hidden = false;
    this.lage.querySelector('button').focus({ preventScroll: true });
    this.lage.firstElementChild.scrollTop = 0;
  }
  close() {
    this.flip(null);
    this.votesOpen = false;
    this.lage.hidden = true;
    this.lage.innerHTML = '';
    if (this.from && this.from.isConnected) this.from.focus({ preventScroll: true });
  }
}
