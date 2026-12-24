// Das Kinderzimmer. Zeichnet nur die eigene Sicht und meldet Wünsche an die Spielleitung.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { TRAITS, TRAIT_NAMES, AGES, cardOf, eventOf, URKUNDE, TROST } from './karten.js';
import { NAME_MAX, LOOKS, VORNAMEN, sum, traitOf, isDefence, whyNot, worth, cleanName } from './grund.js';
import { ICON, sign, medal, kidSVG, roomSVG } from './art.js';
import { GAME, esc, plus, num, points, listText, ageText, shy, face, hint, eventRules, jobsOf, rulesHTML } from './text.js';

const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const btn = (ui, text, cls = '', on = true, more = '') => `<button type="button" class="rz-btn ${cls}" data-ui="${ui}" ${more} ${on ? '' : 'disabled'}>${text}</button>`;
const CLOSE = btn('close', 'Zurück zum Spiel');
const LAYERS = ['taufe', 'alter', 'urkunde', 'aus']; // Fenster, die das Spiel selbst öffnet

function cardHTML(id, event, big = false) {
  const c = cardOf(id); const f = face(id, event);
  const cls = c.kind === 'streich' ? 'up' : c.kind === 'brav' ? 'down' : isDefence(id) ? 'def' : 'act';
  return { cls: `${cls} ${c.t ? 'tr-' + c.t : ''} ${f.head.length > 3 ? 'word' : ''}`, html: `<strong>${big ? f.head : f.head.replace(/(Sturm|Mit)(?=[a-zäöü])/, '$1&shy;')}</strong><span class="rz-ct">${big ? esc(c.title) : esc(shy(c.title))}</span><small>${f.foot}</small>` };
}

export class Table {
  constructor(root, ctx) {
    Object.assign(this, { root, ctx, partie: null, v: null, m: null, sel: null, seen: 0, html: {}, timers: new Set(), sent: false, lay: null, sceneKey: '', cards: new Map() });
    root.innerHTML = `<div class="rz">
      <header class="rz-top"><button type="button" class="rz-ic" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="rz-title"><h1>${esc(GAME)}</h1><p class="rz-sub"></p></div><button type="button" class="rz-ic rz-q" data-ui="rules" aria-label="Regeln">?</button></header>
      <p class="rz-warn" role="status" hidden></p>
      <div class="rz-kids" role="group" aria-label="Die anderen Kinder"></div>
      <button type="button" class="rz-event" data-ui="event"></button>
      <div class="rz-stage"><div class="rz-bg"></div><button type="button" class="rz-me" data-kid="-1"></button><div class="rz-panel"></div></div>
      <div class="rz-scene" aria-live="polite" hidden></div>
      <div class="rz-low"><div class="rz-say"><p class="rz-todo" role="status"></p><p class="rz-did"></p><div class="rz-time"></div></div><div class="rz-fan" role="group" aria-label="Deine Karten"></div><div class="rz-acts"></div></div>
      <div class="rz-lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of ['sub', 'warn', 'kids', 'bg', 'me', 'panel', 'event', 'scene', 'todo', 'did', 'time', 'fan', 'acts', 'lay', 'stage']) this[k + 'El'] = this.el.querySelector('.rz-' + k);
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.addEventListener('submit', (e) => e.preventDefault());
    this.onKey = (e) => { if (e.key === 'Escape' && this.lay && !LAYERS.includes(this.lay)) this.close(); };
    document.addEventListener('keydown', this.onKey);
    this.obs = new ResizeObserver(() => { if (this.v) this.placeFan(); });
    this.obs.observe(this.fanEl);
  }
  connect(partie) { this.partie = partie; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    for (const t of this.timers) clearTimeout(t);
    this.obs.disconnect();
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); }
  set(k, html) { if (this.html[k] !== html) { this.html[k] = html; this[k + 'El'].innerHTML = html; } }

  parent(i) { const p = this.ctx.roster[i]; return p ? String(p.name) : '?'; }
  child(i) { const k = this.v.kids[i]; return k ? String(k.name) : '?'; }
  get focus() { return this.v.me === null ? this.v.turn : this.v.me; }
  get event() { return this.v.event ? eventOf(this.v.event) : null; }
  get mine() { return this.v.phase === 'zug' && this.v.turn === this.v.me; }
  get hit() { return this.v.phase === 'abwehr' && this.v.play.to === this.v.me; }
  // Wer liegt bei der Urkunde dieses Alters vorn?
  get leads() { const e = this.event; if (!e) return []; const a = this.v.kids.map((k) => traitOf(k, e.t)); const m = Math.max(...a); return m > 0 ? a.flatMap((x, i) => (x === m ? [i] : [])) : []; }
  mood(i) { const p = this.v.play; return p && p.out === 'ok' && p.d[i] ? p.d[i] < 0 : sum(this.v.kids[i]) < 0; }

  // ---------- Neue Sicht ----------
  status({ err, lost }) {
    if (err) { this.sent = false; this.ctx.toast(err); if (this.v) this.render(); }
    if (lost !== undefined) { this.lost = lost; if (this.v) this.renderWarn(); }
  }
  show(v, m) {
    const old = this.v;
    this.v = v; this.m = m; this.sent = false;
    this.end = m.left === null || m.left === undefined ? null : performance.now() + m.left;
    const evs = v.evs.filter((e) => e.i > this.seen);
    if (v.evs.length) this.seen = v.evs[v.evs.length - 1].i;
    if (this.sel && (!v.hand.includes(this.sel) || (old && old.turn !== v.turn))) this.sel = null;
    this.render();
    if (old) this.effects(evs);
    const need = (x) => x && x.me !== null && ((x.phase === 'zug' && x.turn === x.me) || (x.phase === 'abwehr' && x.play.to === x.me));
    if (need(v) && (!need(old) || old.phase !== v.phase)) { sfx.turn(); if (old && navigator.vibrate) { try { navigator.vibrate(v.phase === 'abwehr' ? [30, 40, 30] : 25); } catch { /* egal */ } } }
    this.layers(old);
  }
  effects(evs) {
    for (const e of evs) {
      if (e.t === 'angriff') sfx.card();
      if (e.t === 'selber') sfx.magic();
      if (e.t === 'karte') {
        if (e.out === 'noe') sfx.bomb(); else sfx.card();
        e.d.forEach((x, i) => { if (x) this.pop(i, x); });
      }
      if (e.t === 'alter') sfx.deal(4);
      if (e.t === 'urkunde' && e.seats.includes(this.v.me)) sfx.win();
      if (e.t === 'aus' && this.v.win.includes(this.v.me)) sfx.win();
    }
  }
  // Punkte steigen neben dem Kind auf.
  pop(i, x) {
    if (calm()) return;
    const at = this.kidsEl.querySelector(`[data-kid="${i}"]`); // Beim eigenen Kind steht es schon auf der Karte.
    if (!at) return;
    const a = at.getBoundingClientRect(); const b = this.el.getBoundingClientRect();
    const p = document.createElement('b');
    p.className = `rz-pop ${x < 0 ? 'neg' : ''}`; p.textContent = plus(x); p.setAttribute('aria-hidden', 'true');
    p.style.left = `${a.left - b.left + a.width * 0.5}px`; p.style.top = `${a.top - b.top + a.height * 0.6}px`;
    this.el.appendChild(p);
    p.animate([{ transform: 'translate(-50%, 0) scale(.4)', opacity: 0 }, { transform: 'translate(-50%, -10px) scale(1.15)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%, -18px) scale(1)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%, -34px) scale(1)', opacity: 0 }], { duration: 1300, easing: 'ease-out' }).onfinish = () => p.remove();
    this.later(1500, () => p.remove());
  }

  // ---------- Zeichnen ----------
  render() {
    const v = this.v;
    this.set('sub', v.phase === 'taufe' ? 'Gleich geht es los' : v.phase === 'aus' ? 'Alle sind groß' : `${ageText(v.age)}, Runde ${v.round} von ${v.cfg.rounds}`);
    this.el.dataset.phase = v.phase;
    this.renderWarn();
    this.renderKids();
    this.renderStage();
    this.renderScene();
    this.renderSay();
    this.renderFan();
    this.renderActs();
  }
  renderWarn() {
    const away = this.v.me !== null && this.m.away[this.v.me];
    const h = this.lost ? 'Der Spielleiter ist gerade nicht da. Das Spiel wartet so lange.' : away ? 'Ein Computer spielt gerade für dich. <button type="button" class="rz-ln" data-ui="back">Selbst weiterspielen</button>' : '';
    this.set('warn', h);
    this.warnEl.hidden = !h;
  }
  // Geht die gewählte Karte auf dieses Kind?
  aim(i) { return this.mine && this.sel && !this.sent && cardOf(this.sel).kind !== 'frei' && !whyNot(this.v.kids, this.v.me, this.sel, i); }
  renderKids() {
    const v = this.v; const e = this.event;
    // In Sitzordnung, links von einem selbst beginnend.
    const list = Array.from({ length: v.n - 1 }, (_, i) => (this.focus + 1 + i) % v.n);
    this.kidsEl.classList.toggle('many', list.length > 3);
    this.kidsEl.classList.toggle('three', list.length === 3);
    this.kidsEl.style.setProperty('--n', list.length);
    this.set('kids', list.map((i) => {
      const k = v.kids[i]; const on = (v.phase === 'zug' || v.phase === 'zeigen') && v.turn === i; const aim = this.aim(i);
      const off = this.mine && this.sel && !aim;
      const away = this.m.away[i] ? '<i>Computer spielt</i>' : `<i>von ${esc(this.parent(i))}</i>`;
      const lead = e && this.leads.includes(i);
      return `<button type="button" class="rz-chip ${on ? 'on' : ''} ${aim ? 'aim' : ''} ${off ? 'off' : ''}" data-kid="${i}" aria-label="${esc(k.name)}, ${points(sum(k))}${aim ? ', Karte hierhin spielen' : ''}">${kidSVG(k.look, v.age, this.mood(i))}<b>${esc(k.name)}</b>${away}<span class="rz-cs"><strong>${num(sum(k))}</strong>${e ? `<em class="${lead ? 'lead' : ''}">${sign(e.t)}${num(traitOf(k, e.t))}</em>` : ''}</span></button>`;
    }).join(''));
  }
  renderStage() {
    const v = this.v; const f = this.focus; const k = v.kids[f]; const e = this.event;
    this.set('bg', roomSVG(v.age));
    this.set('me', `${kidSVG(k.look, v.age, this.mood(f), `${v.me === null ? '' : 'Dein Kind '}${k.name}`)}`);
    this.meEl.dataset.kid = f;
    const bonus = k.urk.reduce((a, u) => a + u[2], 0);
    const lead = this.leads.includes(f);
    this.set('panel', `<h2>${esc(k.name)}</h2>${TRAITS.map((t, i) => `<p class="${e && e.t === t ? 'goal' : ''}">${sign(t)}<span>${TRAIT_NAMES[t]}</span>${e && e.t === t && lead ? medal() : ''}<b>${num(k.v[i])}</b></p>`).join('')}${bonus ? `<p>${medal('rz-sign')}<span>${k.urk.some((u) => u[1] !== '-') ? (k.urk.length > 1 ? 'Urkunden' : 'Urkunde') : 'Trost'}</span><b>${num(bonus)}</b></p>` : ''}<p class="sum"><span>Nervfaktor</span><b>${num(sum(k))}</b></p>`);
    this.eventEl.hidden = !e;
    if (e) this.set('event', `${sign(e.t)}<span><b>${esc(e.title)}</b> ${eventRules(v.event)[1]}</span>`);
  }
  // Die zuletzt gespielte Karte groß in der Mitte.
  renderScene() {
    const v = this.v; const p = v.play;
    if (!p || !(v.phase === 'abwehr' || v.phase === 'zeigen')) { this.sceneEl.hidden = true; this.sceneKey = ''; this.html.scene = ''; this.sceneEl.innerHTML = ''; return; }
    const c = cardOf(p.c);
    const actor = c.kind === 'streich' || c.kind === 'brav' ? p.to : p.from;
    const x = cardHTML(p.c, this.event, true);
    const def = p.chain.length ? p.chain[p.chain.length - 1] : null;
    const me = v.me;
    let foot;
    if (p.out === null) foot = this.hit ? '' : `<p>${esc(this.child(p.to))} darf sich wehren.</p>`;
    else if (p.out === 'noe') foot = '<p>Die Karte zählt nicht.</p>';
    else if (p.out === 'leer') foot = '<p>Da war gar nichts. Glück gehabt.</p>';
    else if (c.kind === 'frei') foot = `<p>${p.by === me ? 'Du spielst' : esc(this.parent(p.by)) + ' spielt'} gleich zwei Karten.</p>`;
    else {
      const t = p.old ? cardOf(p.old).t : c.t;
      foot = `<p class="res">${p.d.map((d, i) => (d ? `<span>${esc(this.child(i))} ${sign(t)}<b class="${d < 0 ? 'neg' : ''}">${plus(d)}</b></span>` : '')).join('')}</p>${p.old ? `<p>${c.kind === 'mit' ? 'Nachgemacht' : 'Gestrichen'}: „${esc(cardOf(p.old).title)}“</p>` : ''}`;
    }
    const who = p.by === me ? 'Du spielst' : `${esc(this.parent(p.by))} spielt`;
    const stamp = def ? `<div class="rz-stamp ${cardOf(def[1]).kind}"><b>${cardOf(def[1]).kind === 'noe' ? 'Nö!' : 'Selber!'}</b><span>${esc(cardOf(def[1]).title)}</span></div>` : '';
    this.set('scene', `<p class="who">${who}${p.chain.length % 2 && cardOf(p.chain[0][1]).kind === 'selber' ? ', es geht zurück' : ''}</p><div class="rz-act">${kidSVG(v.kids[actor].look, v.age, c.kind === 'brav' && p.out !== 'noe')}<h3>${esc(this.child(actor))}</h3></div><div class="rz-card big ${x.cls}">${x.html}</div>${stamp}${foot}`);
    this.sceneEl.hidden = false;
    const key = `${p.by}:${p.c}`;
    if (key !== this.sceneKey && !calm()) this.sceneEl.animate([{ transform: 'translateY(26px) rotate(-3deg) scale(.86)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
    this.sceneKey = key;
    const s = this.sceneEl.querySelector('.rz-stamp');
    if (s && this.stampKey !== key + p.chain.length) { this.stampKey = key + p.chain.length; if (!calm()) s.animate([{ transform: 'rotate(-14deg) scale(2.2)', opacity: 0 }, { transform: 'rotate(-7deg) scale(1)', opacity: 1 }], { duration: 220, easing: 'ease-in' }); }
  }
  lines() {
    const v = this.v; const me = v.me; const p = v.play;
    if (v.phase === 'abwehr') {
      if (this.hit) {
        const c = cardOf(p.c); const kid = this.child(me);
        const what = c.kind === 'brav' ? `Sonst bekommt ${kid} ${TRAIT_NAMES[c.t]} ${plus(worth(c, this.event))}.` : c.kind === 'klau' ? `Sonst verliert ${kid} 3 Punkte ${TRAIT_NAMES[c.t]}.` : 'Sonst zählt sein letzter Streich nicht mehr.';
        return ['Lässt du das durchgehen?', what];
      }
      return [`${this.parent(p.to)} überlegt.`, ''];
    }
    if (v.phase === 'zug') {
      if (!this.mine) return [`${this.parent(v.turn)} ist dran.`, v.plays > 1 ? 'Es kommen zwei Karten.' : me === null ? 'Du schaust zu.' : ''];
      if (!this.sel) return ['Du bist dran.', v.plays > 1 ? 'Du darfst zwei Karten spielen.' : 'Such eine Karte aus.'];
      return hint(this.sel);
    }
    if (v.phase === 'zeigen') return [v.turn === me ? 'Dein Zug' : `${this.parent(v.turn)} ist dran.`, ''];
    return ['', ''];
  }
  renderSay() {
    const [a, b] = this.lines();
    this.todoEl.textContent = a; this.didEl.textContent = b;
    const left = this.end === null ? 0 : Math.max(0, this.end - performance.now());
    const full = (this.v.phase === 'abwehr' ? Math.min(this.v.cfg.timer || 25, 25) : this.v.cfg.timer || 90) * 1000;
    this.set('time', left && (this.v.phase === 'abwehr' || this.v.phase === 'zug') ? `<i style="--from:${Math.min(1, left / full).toFixed(3)};--ms:${Math.round(left)}ms"></i>` : '');
  }

  // Die Hand: Karten behalten ihre Knöpfe, damit neue sichtbar dazukommen.
  renderFan() {
    const v = this.v; const old = this.cards; const now = new Map();
    const can = (id) => (this.hit ? isDefence(id) : this.mine);
    v.hand.forEach((id, i) => {
      let b = old.get(id); const isNew = !b;
      if (isNew) { b = document.createElement('button'); b.type = 'button'; b.dataset.card = id; } else old.delete(id);
      const x = cardHTML(id, this.event); const c = cardOf(id);
      const cls = `rz-card ${x.cls} ${this.sel === id ? 'sel' : ''} ${this.hit && isDefence(id) ? 'ready' : ''} ${!can(id) ? 'rest' : ''}`;
      b.className = cls;
      if (b.dataset.h !== x.html) { b.dataset.h = x.html; b.innerHTML = x.html; }
      b.setAttribute('aria-pressed', this.sel === id); b.setAttribute('aria-label', `${face(id, this.event).head} ${face(id, this.event).foot}: ${c.title}`);
      now.set(id, b);
      if (this.fanEl.children[i] !== b) this.fanEl.insertBefore(b, this.fanEl.children[i] || null);
      if (isNew && this.ready && !calm()) b.animate([{ translate: '0 90px', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 280, easing: 'ease-out' });
    });
    for (const b of old.values()) b.remove();
    this.cards = now; this.ready = true;
    this.placeFan();
  }
  placeFan() {
    const list = [...this.fanEl.children]; const n = list.length; if (!n) return;
    const W = this.fanEl.clientWidth; const land = this.fanEl.clientHeight;
    const w = Math.min(Math.max(Math.round(land * 0.62), 90), Math.floor((W - 14) / n + 9));
    this.fanEl.style.setProperty('--kw', w + 'px');
    const step = n > 1 ? Math.min(w - 9, (W - w - 10) / (n - 1)) : 0;
    list.forEach((b, i) => {
      const o = i - (n - 1) / 2; const sel = b.classList.contains('sel') || b.classList.contains('ready');
      b.style.left = `${W / 2 + o * step - w / 2}px`;
      b.style.transform = `translateY(${sel ? -14 : Math.round(Math.abs(o) * 5)}px) rotate(${sel ? 0 : (o * (n > 4 ? 2 : 3.4)).toFixed(1)}deg)`;
      b.style.zIndex = sel ? 9 : i + 1;
    });
    // Lange Texte auf kleinen Karten: erst enger setzen, dann die Fußzeile weglassen.
    for (const c of ['tight', 'bare']) for (const b of list) b.classList.remove(c);
    for (const c of ['tight', 'bare']) for (const b of list.filter((x) => x.scrollHeight > x.clientHeight + 1)) b.classList.add(c);
  }
  renderActs() {
    const v = this.v; const go = !this.sent; let h = '';
    if (this.hit) {
      const kinds = [...new Set(v.hand.filter(isDefence).map((c) => cardOf(c).kind))];
      h = kinds.map((k) => btn('wehr', k === 'noe' ? 'Nö!' : 'Selber!', '', go, `data-c="${v.hand.find((c) => cardOf(c).kind === k)}"`)).join('') + btn('gut', 'Na gut', 'line', go);
    } else if (this.mine) {
      const c = this.sel && cardOf(this.sel);
      if (c && c.kind === 'streich') h = btn('own', `${esc(this.child(v.me))} macht das`, '', go);
      else if (c && c.kind === 'frei') h = btn('own', 'Ausspielen', '', go);
      else if (!c) h = btn('neu', 'Alle Karten tauschen, Zug vorbei', 'line', go);
      else h = btn('unsel', 'Andere Karte', 'line');
    }
    this.set('acts', h);
  }

  // ---------- Eingaben ----------
  send(a) { if (!this.partie || this.partie.busy || this.sent) return; this.sent = true; this.partie.act(a); if (!this.dead) { this.renderKids(); this.renderActs(); } }
  pick(id) {
    if (this.hit) { if (isDefence(id)) this.send({ t: 'nein', c: id }); else this.ctx.toast('Damit kannst du dich nicht wehren'); return; }
    if (!this.mine) return;
    this.sel = this.sel === id ? null : id;
    this.renderKids(); this.renderSay(); this.renderFan(); this.renderActs();
  }
  onKid(i) {
    if (this.mine && this.sel) {
      if (this.aim(i)) { this.send({ t: 'spiel', c: this.sel, to: i }); return; }
      if (cardOf(this.sel).kind !== 'frei' && !isDefence(this.sel)) { this.ctx.toast(whyNot(this.v.kids, this.v.me, this.sel, i) || 'Warte kurz'); return; }
    }
    if (this.v.phase !== 'taufe') this.album(i);
  }
  click(e) {
    if (!this.v) return;
    const card = e.target.closest('[data-card]');
    if (card) { this.pick(card.dataset.card); return; }
    const look = e.target.closest('[data-look]');
    if (look) { this.look = Number(look.dataset.look); this.drawTaufe(); return; }
    const kid = e.target.closest('[data-kid]');
    if (kid) { this.onKid(Number(kid.dataset.kid)); return; }
    const t = e.target.closest('[data-ui]');
    if (!t) return;
    switch (t.dataset.ui) {
      case 'own': if (this.sel) this.send({ t: 'spiel', c: this.sel, to: this.v.me }); break;
      case 'unsel': this.pick(this.sel); break;
      case 'neu': this.open(`<h3>Alle Karten tauschen?</h3><p>Du bekommst ${this.v.hand.length} neue Karten, aber dein Zug ist vorbei.</p>${btn('neu2', 'Tauschen')}${btn('close', 'Doch nicht', 'line')}`); break;
      case 'neu2': this.close(); if (this.mine) this.send({ t: 'neu' }); break;
      case 'gut': this.send({ t: 'gut' }); break;
      case 'wehr': this.send({ t: 'nein', c: t.dataset.c }); break;
      case 'los': this.send({ t: 'los' }); t.disabled = true; break;
      case 'taufen': this.baptise(); break;
      case 'name': { const i = this.layEl.querySelector('input'); const free = VORNAMEN.filter((n) => n !== i.value && !this.v.kids.some((k) => k.name === n)); i.value = free[Math.floor(Math.random() * free.length)]; break; }
      case 'event': if (this.event) this.open(`${this.eventHTML()}${CLOSE}`); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE, 'rules'); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'close': this.close(); break;
      case 'back': if (this.partie) this.partie.back(); break;
      case 'proxy': this.partie.setProxy(Number(t.dataset.who), t.dataset.on === '1'); this.close(); break;
      case 'stop': this.open(`<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Der Raum und sein Code bleiben.</p>${btn('lobby', 'Beenden')}${btn('close', 'Weiterspielen', 'line')}`); break;
      case 'lobby': this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }

  // ---------- Fenster ----------
  open(html, kind = 'menu', cls = '') { this.lay = kind; this.layEl.innerHTML = `<div class="rz-sheet ${cls}" role="dialog" aria-modal="true">${html}</div>`; this.layEl.hidden = false; this.layEl.scrollTop = 0; }
  close() { this.lay = null; this.layHTML = ''; this.layEl.hidden = true; this.layEl.innerHTML = ''; if (this.v) this.layers(null); }
  // Fenster, die zum Spielablauf gehören. Selbst geöffnete bleiben, bis man sie schließt.
  layers() {
    const v = this.v; const want = LAYERS.includes(v.phase) ? v.phase : null;
    if (this.lay && !LAYERS.includes(this.lay)) return;
    if (!want) { if (this.lay) { this.lay = null; this.layHTML = ''; this.layEl.hidden = true; this.layEl.innerHTML = ''; } return; }
    if (want === 'taufe') { if (this.lay !== 'taufe') this.openTaufe(); else this.drawTaufe(); return; }
    const html = want === 'alter' ? this.eventHTML() + this.waitHTML('Los geht es') : want === 'urkunde' ? this.awardHTML() + this.waitHTML('Weiter') : this.endHTML();
    if (this.lay === want && this.layHTML === html) return;
    const same = this.lay === want;
    this.open(html, want, want); this.layHTML = html;
    if (!same && !calm()) this.layEl.firstElementChild.animate([{ transform: 'translateY(30px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
  }
  waitHTML(label) {
    const v = this.v;
    if (v.me !== null && !v.ready[v.me]) return btn('los', label, '', !this.sent);
    const w = v.ready.flatMap((x, i) => (x || this.m.away[i] ? [] : [this.parent(i)]));
    return `<p class="rz-wait">${w.length ? `Warte auf ${esc(listText(w))}.` : 'Gleich geht es weiter.'}</p>`;
  }
  openTaufe() {
    const v = this.v; if (v.me === null) { this.open('<h3>Die Kinder bekommen Namen</h3>', 'taufe'); return; }
    const k = v.kids[v.me]; this.look = k.look;
    this.open(`<h3>Das ist dein Kind</h3><div class="rz-baby"></div><label for="rzName">Wie heißt es?</label><div class="rz-name"><input id="rzName" type="text" maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done"><button type="button" class="rz-ic" data-ui="name" aria-label="Anderer Vorschlag">${ICON.dice}</button></div><div class="rz-looks" role="group" aria-label="Gesicht"></div><div class="rz-ok"></div>`, 'taufe', 'taufe');
    this.layEl.querySelector('input').value = k.name;
    this.layEl.querySelector('input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
    this.drawTaufe();
  }
  drawTaufe() {
    const v = this.v; const q = (x) => this.layEl.querySelector(x);
    if (this.lay !== 'taufe' || v.me === null || !q('.rz-baby')) return;
    const done = v.ready[v.me];
    const taken = v.kids.flatMap((k, i) => (i !== v.me && v.ready[i] ? [k.look] : []));
    if (done || taken.includes(this.look)) this.look = v.kids[v.me].look;
    q('.rz-baby').innerHTML = kidSVG(this.look, 0, false, 'Dein Kind');
    q('.rz-looks').innerHTML = Array.from({ length: LOOKS }, (_, i) => `<button type="button" data-look="${i}" class="${i === this.look ? 'on' : ''}" aria-pressed="${i === this.look}" aria-label="Gesicht ${i + 1}${taken.includes(i) ? ', schon vergeben' : ''}" ${done || taken.includes(i) ? 'disabled' : ''}>${kidSVG(i, 0, false)}</button>`).join('');
    q('input').disabled = done; q('[data-ui="name"]').disabled = done;
    q('.rz-ok').innerHTML = done ? this.waitHTML('') : btn('taufen', 'Das nehme ich', '', !this.sent);
  }
  baptise() {
    const name = cleanName(this.layEl.querySelector('input').value);
    if (!name) { this.ctx.toast('Dein Kind braucht einen Namen'); return; }
    this.send({ t: 'los', name, look: this.look });
    this.drawTaufe();
  }
  eventHTML() {
    const v = this.v; const e = this.event; const [goal, twist] = eventRules(v.event);
    return `<p class="rz-age">${ageText(v.age)}</p><h3>${esc(e.title)}</h3><p class="rz-story">${esc(e.text)}</p><ul class="rz-rules"><li>${medal()}<span>${goal}</span></li><li>${sign(e.t)}<span>${twist}</span></li></ul>`;
  }
  awardHTML() {
    const v = this.v; const a = v.award; const names = a.seats.map((i) => this.child(i));
    const faces = a.seats.map((i) => kidSVG(v.kids[i].look, v.age, false)).join('');
    const trost = a.trost.length ? `<p class="rz-story">${esc(listText(a.trost.map((i) => this.child(i))))} ${a.trost.length > 1 ? 'waren' : 'war'} am bravsten und ${a.trost.length > 1 ? 'bekommen' : 'bekommt'} ${TROST} Trostpunkte.</p>` : '';
    return `<p class="rz-age">Urkunde: ${TRAIT_NAMES[a.t]}</p>${a.seats.length ? `<div class="rz-faces">${faces}</div><h3>${esc(listText(names))}</h3><p class="rz-story">Mit ${a.best} ${a.best === 1 ? 'Punkt' : 'Punkten'} ganz vorn, dafür gibt es ${names.length > 1 ? 'je ' : ''}${URKUNDE} Punkte.</p>` : '<h3>Niemand</h3><p class="rz-story">Alle waren zu brav. Das üben wir noch.</p>'}${trost}${this.rankHTML()}`;
  }
  rankHTML(jobs = false) {
    const v = this.v; const work = jobs ? jobsOf(v.kids, v.cfg) : []; const order = v.kids.map((_, i) => i).sort((a, b) => sum(v.kids[b]) - sum(v.kids[a]) || (v.win ? v.win.includes(b) - v.win.includes(a) : 0));
    return `<ol class="rz-list">${order.map((i) => { const k = v.kids[i]; const u = k.urk.filter((x) => x[1] !== '-').length; return `<li class="${i === v.me ? 'me' : ''}">${kidSVG(k.look, v.age, sum(k) < 0)}<span><b>${esc(k.name)}</b><small>${jobs ? `${esc(work[i])}` : `von ${esc(this.parent(i))}`}</small>${jobs ? `<small>von ${esc(this.parent(i))}</small>` : ''}</span><em>${medal().repeat(u)}</em><strong>${num(sum(k))}</strong></li>`; }).join('')}</ol>`;
  }
  endHTML() {
    const v = this.v; const w = v.win; const me = w.includes(v.me);
    const head = w.length > 1 ? `${esc(listText(w.map((i) => this.child(i))))} nerven am meisten!` : `${esc(this.child(w[0]))} nervt am meisten!`;
    const sub = me ? (w.length > 1 ? 'Du gewinnst mit. Herzlichen Glückwunsch, irgendwie.' : 'Du gewinnst. Herzlichen Glückwunsch, irgendwie.') : `${esc(listText(w.map((i) => this.parent(i))))} ${w.length > 1 ? 'gewinnen' : 'gewinnt'}.`;
    return `<div class="rz-faces">${w.map((i) => kidSVG(v.kids[i].look, 3, false)).join('')}</div><h3>${head}</h3><p class="rz-story">${sub}</p>${this.rankHTML(true)}${this.ctx.isHost ? btn('lobby', 'Zurück in den Warteraum') : '<p class="rz-wait">Der Spielleiter bringt euch zurück in den Warteraum.</p>'}`;
  }
  // Was ein Kind bisher angestellt hat.
  album(i) {
    const v = this.v; const k = v.kids[i]; const p = this.ctx.roster[i]; const away = this.m.away[i];
    const byAge = AGES.map((_, a) => {
      const l = k.hist.filter((x) => x[3] === a);
      return l.length ? `<h4>${ageText(a)}</h4><ul class="rz-hist">${l.map((x) => { const c = cardOf(x[0]); return `<li class="${x[4] ? 'gone' : ''}">${sign(c.t)}<span>${esc(c.title)}</span><b>${plus(x[1])}</b></li>`; }).join('')}</ul>` : '';
    }).reverse().join('');
    const host = this.ctx.isHost && p && !p.bot && i !== v.me ? btn('proxy', away === 'computer' ? `${esc(p.name)} wieder selbst spielen lassen` : `Computer für ${esc(p.name)} spielen lassen`, 'line', true, `data-who="${i}" data-on="${away === 'computer' ? 0 : 1}"`) : '';
    this.open(`<div class="rz-ah">${kidSVG(k.look, v.age, sum(k) < 0)}<div><h3>${esc(k.name)}</h3><p>${i === v.me ? 'Dein Kind' : `Kind von ${esc(this.parent(i))}`}, ${points(sum(k))}</p></div></div><div class="rz-four">${TRAITS.map((t, j) => `<span>${sign(t)}<b>${num(k.v[j])}</b><small>${TRAIT_NAMES[t]}</small></span>`).join('')}</div>${byAge || '<p class="rz-story">Hat noch nichts angestellt.</p>'}${host}${CLOSE}`, 'album');
  }
  menu() { this.open(`<h3>Menü</h3>${btn('rules', 'Regeln', 'line')}${btn('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'), 'line')}${this.ctx.isHost ? btn('stop', 'Partie beenden, zurück in den Warteraum', 'line') : ''}${btn('leave', 'Spiel verlassen', 'line')}${CLOSE}`); }
}
