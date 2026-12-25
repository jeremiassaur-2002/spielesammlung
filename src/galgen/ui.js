// Die Tafel. Zeichnet nur, was der Spielleiter schickt.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { nameOf } from '../names.js';
import { ABC, WORDS, isLetter, letterCount, toWord, wordProblem } from './wort.js';
import { guessProblem, tells, cleanHint, HINT_MAX } from './rules.js';
import { DENKEN, ICON, zeichne } from './art.js';
import { esc, headline, lastText, listNames, points, rulesHTML, turnText, verdict } from './text.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const CLOSE = '<button type="button" class="gm-btn" data-ui="close">Schließen</button>';
const FELD = 'autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"';

// Das Wort in Zeilen aus ganzen Teilen. zeichen: Liste aus Buchstaben, '' für verdeckt, ' ' und '-'.
export function slotsHTML(zeichen, { geheim = null, ri = [], neu = [] } = {}) {
  const teile = [[]];
  zeichen.forEach((c, i) => { if (c === ' ') teile.push([]); else teile[teile.length - 1].push([c, i]); });
  const max = Math.max(...teile.map((t) => t.length));
  const slot = ([c, i]) => {
    if (c === '-') return '<span class="gm-fest">-</span>';
    const zu = c === '' || (isLetter(c) && !ri.includes(c)); // verdeckt oder erst bei der Auflösung gezeigt
    const b = c || (geheim ? [...geheim][i] : '');
    return `<span class="gm-slot${zu ? ' zu' : ''}${!c && b ? ' geheim' : ''}${neu.includes(i) ? ' neu' : ''}">${b || '&nbsp;'}</span>`;
  };
  return `<div class="gm-slots" style="--n:${max}">${teile.map((t) => `<span class="gm-teil">${t.map(slot).join('')}</span>`).join('')}</div>`;
}
export function wortText(v) {
  const n = v.wort.filter((c) => c !== ' ' && c !== '-').length; const zu = v.wort.filter((c) => c === '').length;
  if (v.phase !== 'raten') return v.wort.join('');
  return `${n} Buchstaben, ${zu} fehlen: ${v.wort.map((c) => (c === '' ? 'Lücke' : c === ' ' ? 'Leerzeichen' : c)).join(' ')}`;
}

export class Board {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, m: null, p: null, lost: false, sent: false, timers: new Set(), html: {}, neu: [], form: null, f: 0, raf: 0 });
    root.innerHTML = `<div class="gm">
      <header class="gm-kopf"><button type="button" class="gm-ico" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="gm-titel"><b>${esc(nameOf('galgen'))}</b><span></span></div><button type="button" class="gm-ico" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="gm-warn" role="status"></div>
      <div class="gm-leute"></div>
      <div class="gm-mitte"><div class="gm-bild"></div><div class="gm-rest"></div></div>
      <p class="gm-zeile" aria-live="polite"></p>
      <div class="gm-wort" role="img"></div>
      <div class="gm-tasten">${[...ABC].map((b) => `<button type="button" data-b="${b}">${b}${ICON.strich}</button>`).join('')}</div>
      <div class="gm-blatt" aria-live="polite"></div>
      <div class="gm-fuss"></div>
      <div class="gm-lay" hidden></div></div>`;
    this.el = root.firstElementChild;
    const q = (s) => this.el.querySelector(s);
    Object.assign(this, { subEl: q('.gm-titel span'), layEl: q('.gm-lay'), bildEl: q('.gm-bild'), blattEl: q('.gm-blatt'), wortEl: q('.gm-wort') });
    this.tasten = Object.fromEntries([...this.el.querySelectorAll('[data-b]')].map((b) => [b.dataset.b, b]));
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.addEventListener('submit', (e) => { e.preventDefault(); this.submit(e.target); });
    this.el.addEventListener('input', () => this.typed());
    this.keys = (e) => this.key(e);
    document.addEventListener('keydown', this.keys);
    this.tick = setInterval(() => this.clock(), 500);
  }
  connect(p) { this.p = p; if (this.v) this.render(); }
  destroy() {
    document.removeEventListener('keydown', this.keys);
    clearInterval(this.tick);
    cancelAnimationFrame(this.raf);
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }
  later(ms, f) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); }
  set(sel, html) {
    if (this.html[sel] === html) return;
    this.html[sel] = html;
    this.el.querySelector(sel).innerHTML = html;
  }

  // ---------- Neuer Stand ----------
  get myTurn() { return this.v.me !== null && this.v.turn === this.v.me; }
  show(v, m) {
    const old = this.v;
    this.v = v; this.m = m; this.sent = false;
    this.deadline = m.left === null || m.left === undefined ? null : Date.now() + m.left;
    const key = JSON.stringify([v.nr, v.phase, v.turn, v.last]);
    if (key !== this.key) {
      this.key = key;
      const gleich = old && old.nr === v.nr && old.wort.length === v.wort.length;
      this.neu = gleich ? v.wort.map((c, i) => (c && old.wort[i] === '' ? i : -1)).filter((i) => i >= 0) : [];
      if (this.wer === 'raten' && !(v.phase === 'raten' && this.myTurn)) this.close();
      if (old) {
        if (v.phase === 'offen' && old.phase !== 'offen') { if (v.res.by !== null) sfx.win(); else sfx.bomb(); } else if (v.phase === 'raten' && v.last && JSON.stringify(v.last) !== JSON.stringify(old.last)) { if (v.last.n) sfx.chip(); else sfx.card(); }
        if (this.myTurn && (old.turn !== v.turn || old.phase !== v.phase)) this.later(250, () => sfx.turn());
      }
    }
    this.render();
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.sent = false; if (this.meldung(err) === false) this.ctx.toast(err); }
    if (this.v) this.render();
  }
  act(a) { if (!this.p || this.sent || this.lost) return; this.sent = true; this.p.act(a); if (this.v) this.render(); }

  // ---------- Zeichnen ----------
  render() {
    const { v } = this;
    const ausdenken = v.phase === 'wort' && this.myTurn;
    this.el.className = `gm p-${v.phase}${ausdenken ? ' ich-denke' : ''}${v.p.length > 3 && v.p.length < 9 ? ' eng' : ''}${this.myTurn ? ' dran' : ''}`;
    this.clock();
    this.renderWarn();
    this.renderLeute();
    this.renderBild();
    this.set('.gm-zeile', this.zeile());
    this.set('.gm-wort', v.wort.length ? slotsHTML(v.wort, { geheim: v.geheim, ri: v.ri, neu: this.neu }) : '');
    this.wortEl.setAttribute('aria-label', v.wort.length ? wortText(v) : '');
    this.renderTasten();
    this.renderBlatt(ausdenken);
    this.set('.gm-fuss', this.fuss());
  }
  clock() {
    const { v } = this;
    if (!v) return;
    const left = this.deadline === null ? null : Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));
    const text = v.phase === 'wort' && left !== null ? `${headline(v)}, noch ${left} s` : headline(v);
    if (this.subEl.textContent !== text) this.subEl.textContent = text;
    const uhr = this.el.querySelector('.gm-uhr');
    if (uhr) uhr.textContent = left === null ? '' : `noch ${left} s`;
  }
  renderWarn() {
    const { v, m } = this; const out = [];
    if (this.lost) out.push('Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.');
    if (v.me !== null && m.away[v.me] === 'computer') out.push('Für dich spielt gerade ein Computer. <button type="button" data-ui="back">Selbst weiterspielen</button>');
    this.set('.gm-warn', out.map((t) => `<p>${t}</p>`).join(''));
  }
  // Alle in Sitzordnung, man selbst zuerst
  renderLeute() {
    const { v, m } = this; const N = v.p.length;
    const at = v.me === null ? 0 : v.me;
    const html = Array.from({ length: N }, (_, k) => (at + k) % N).map((i) => {
      const p = v.p[i]; const on = v.turn === i;
      const plus = v.phase === 'offen' && v.plus[i] ? `<em>+${v.plus[i]}</em>` : '';
      const denkt = v.von === i && v.phase !== 'ende';
      const tag = this.p && this.p.isHost && !p.bot && i !== v.me ? 'button' : 'div';
      return `<${tag} ${tag === 'button' ? `type="button" data-ui="seat" data-seat="${i}" ` : ''}class="gm-wer${on ? ' an' : ''}"${on ? ' aria-current="true"' : ''}>${denkt ? `<span class="gm-stift" role="img" aria-label="hat sich das Wort ausgedacht">${ICON.stift}</span>` : ''}<span class="gm-name">${i === v.me ? 'Du' : esc(p.name)}</span><b aria-label="${points(p.pkt)}">${p.pkt}</b>${plus}${m.away[i] ? `<small>${m.away[i] === 'offline' ? 'offline' : 'Computer'}</small>` : ''}</${tag}>`;
    }).join('');
    const el = this.el.querySelector('.gm-leute');
    el.style.setProperty('--sp', N <= 4 ? N : N < 7 ? 3 : 4);
    if (this.html['.gm-leute'] === html) return;
    const x = el.scrollLeft;
    this.set('.gm-leute', html);
    el.scrollLeft = x;
    const an = el.querySelector('.an');
    if (an && el.scrollWidth > el.clientWidth + 2) el.scrollTo({ left: an.offsetLeft - (el.clientWidth - an.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
  }
  renderBild() {
    const { v } = this; const { bild, fehler: max } = v.cfg;
    if (v.phase === 'wort') { this.bildKey = null; this.f = 0; cancelAnimationFrame(this.raf); this.set('.gm-bild', DENKEN); this.set('.gm-rest', ''); return; }
    const rest = max - v.fehler;
    this.set('.gm-rest', v.phase === 'raten' ? `<span>Noch</span><b>${rest}</b><span>Fehler bis zum Ende</span><small>Wort ${v.nr} von ${v.total}</small><strong class="gm-uhr"></strong>` : '');
    this.clock();
    const key = `${v.nr}/${v.fehler}/${v.phase === 'offen' || v.phase === 'ende'}`;
    if (key === this.bildKey) return;
    const vorher = this.bildKey ? this.bildKey.split('/') : null; this.bildKey = key;
    const neu = !!vorher && vorher[0] === String(v.nr) && Number(vorher[1]) === v.fehler - 1;
    delete this.html['.gm-bild'];
    cancelAnimationFrame(this.raf);
    if (bild !== 'schneemann' || !neu || calm()) { this.f = v.fehler; this.bildEl.innerHTML = zeichne(bild, v.fehler, max, { neu, frei: !!v.res && v.res.by !== null }); return; }
    // Schmelzen: in einer guten Sekunde vom alten zum neuen Stand
    const von = this.f; const t0 = performance.now();
    const schritt = (t) => {
      const k = Math.min(1, (t - t0) / 1100); const e = 1 - (1 - k) ** 3;
      this.f = k === 1 ? v.fehler : von + (v.fehler - von) * e;
      this.bildEl.innerHTML = zeichne(bild, k < 1 ? Math.min(this.f, max * 0.998) : this.f, max);
      if (k < 1) this.raf = requestAnimationFrame(schritt);
    };
    this.raf = requestAnimationFrame(schritt);
  }
  zeile() {
    const { v } = this;
    if (v.phase !== 'raten') return '';
    const l = lastText(v);
    const art = v.last && !v.last.n ? 'falsch' : 'gut';
    return `${l ? `<span class="${art}">${esc(l)}</span>` : ''}${this.myTurn ? `<span>${l ? 'Du bist dran' : 'Du bist dran. Tipp einen Buchstaben an.'}</span>` : ''}`;
  }
  renderTasten() {
    const { v } = this; const frei = v.phase === 'raten' && this.myTurn && !this.sent && !this.lost;
    for (const b of ABC) {
      const el = this.tasten[b]; const ja = v.ri.includes(b); const nein = v.fa.includes(b);
      el.className = ja ? 'ja' : nein ? 'nein' : '';
      el.disabled = ja || nein || !frei;
      el.setAttribute('aria-label', b + (ja ? ', richtig' : nein ? ', falsch' : ''));
    }
  }
  renderBlatt(ausdenken) {
    const { v } = this;
    if (ausdenken) {
      if (this.form !== v.nr) { this.form = v.nr; delete this.html['.gm-blatt']; this.set('.gm-blatt', this.formHTML()); }
      const b = this.blattEl.querySelector('.hot');
      if (b) b.disabled = this.sent || this.lost;
      return;
    }
    this.form = null;
    this.set('.gm-blatt', v.phase === 'offen' ? this.offenHTML() : v.phase === 'ende' ? this.endeHTML() : '');
  }
  formHTML() {
    return `<form data-form="wort" class="gm-form"><h2>Denk dir ein Wort aus</h2>
<label for="gm-w">Dein Wort</label><input id="gm-w" class="gm-feld" maxlength="30" ${FELD} enterkeyhint="next">
<label for="gm-h">Hinweis, wenn du magst</label><input id="gm-h" class="gm-feld klein" maxlength="${HINT_MAX}" autocomplete="off" placeholder="zum Beispiel: ein Tier" enterkeyhint="done">
<p class="gm-hilfe" role="status">Die anderen sehen nur, wie viele Buchstaben es hat.</p>
<div class="gm-knoepfe"><button type="submit" class="gm-btn hot">Fertig</button><button type="button" class="gm-btn" data-ui="vorschlag">Vorschlag</button></div></form>`;
  }
  offenHTML() {
    const { v } = this; const [a, b] = verdict(v);
    const plus = v.p.map((p, i) => [i, v.plus[i]]).filter(([, n]) => n).sort((x, y) => y[1] - x[1]);
    return `<h2>${esc(a)}</h2>${b ? `<p>${esc(b)}</p>` : ''}${plus.length && v.res.by !== null ? `<ul class="gm-plus">${plus.map(([i, n]) => `<li>${i === v.me ? 'Du' : esc(v.p[i].name)} <b>+${n}</b></li>`).join('')}</ul>` : ''}`;
  }
  endeHTML() {
    const { v } = this;
    const list = v.p.map((p, i) => ({ p, i, at: v.places[i] })).sort((a, b) => a.at - b.at);
    const erste = list.filter((x) => x.at === 1).map((x) => (x.i === v.me ? 'Du' : x.p.name));
    const h = erste.length > 1 ? 'Unentschieden!' : erste[0] === 'Du' && list[0].i === v.me ? 'Du gewinnst!' : `${erste[0]} gewinnt!`;
    return `<h2>${esc(h)}</h2><ol class="gm-liste">${list.map(({ p, i, at }) => `<li class="${at === 1 ? 'erster' : ''}"><span>${at}.</span><b>${i === v.me ? 'Du' : esc(p.name)}</b><small>${points(p.pkt)}${p.siege > 1 ? `, ${p.siege} Siege` : ''}</small></li>`).join('')}</ol>`;
  }
  fuss() {
    const { v } = this; const { me } = v;
    const dis = this.sent || this.lost ? 'disabled' : '';
    const warte = (t) => `<p class="gm-warte">${esc(t)}</p>`;
    if (v.phase === 'ende') return v.host === me && me !== null ? `<div class="gm-knoepfe"><button type="button" class="gm-btn hot" data-ui="again" ${dis}>Noch eine Partie</button><button type="button" class="gm-btn" data-ui="lobby">Zum Warteraum</button></div>` : warte('Der Spielleiter kann noch eine Partie starten.');
    if (v.phase === 'offen') {
      if (me === null || !v.need.includes(me)) return warte('Gleich geht es weiter.');
      const left = v.need.filter((i) => !v.ready.includes(i) && i !== me).map((i) => v.p[i].name);
      return v.ready.includes(me) ? warte(left.length ? `Warte auf ${left.length > 4 ? left.length + ' andere' : listNames(left)}` : 'Gleich geht es weiter.') : `<div class="gm-knoepfe"><button type="button" class="gm-btn hot" data-ui="go" ${dis}>${v.nr < v.total ? 'Nächstes Wort' : 'Zum Ergebnis'}</button></div>`;
    }
    if (!this.myTurn) return warte(turnText(v));
    return v.phase === 'raten' ? `<div class="gm-knoepfe"><button type="button" class="gm-btn hot" data-ui="wort" ${dis}>Ganzes Wort raten</button></div>` : '';
  }

  // ---------- Eingaben ----------
  // Fehler im offenen Formular zeigen statt als Hinweis über der Tafel. false: kein Formular offen.
  meldung(text, gut = false) {
    const el = this.layEl.querySelector('.gm-hilfe') || (this.form !== null && this.blattEl.querySelector('.gm-hilfe'));
    if (!el) return false;
    el.textContent = text; el.classList.toggle('schlecht', !gut);
    return true;
  }
  typed() {
    const f = this.layEl.querySelector('.gm-raten');
    const el = f ? f.querySelector('input') : this.blattEl.querySelector('#gm-w');
    if (!el || !this.v) return;
    const w = toWord(el.value); const n = w ? letterCount(w) : 0;
    if (f) { const slots = this.v.wort.filter((c) => c !== ' ' && c !== '-').length; this.meldung(w === null ? 'Nur Buchstaben, Leerzeichen und Bindestriche' : `${n} von ${slots} Buchstaben`, w !== null); return; }
    this.meldung(w === null ? wordProblem(w) : n ? `${n} Buchstaben` : 'Die anderen sehen nur, wie viele Buchstaben es hat.', w !== null);
  }
  submit(form) {
    const { v } = this;
    if (!v || this.sent) return;
    if (form.dataset.form === 'wort') {
      const w = toWord(form.querySelector('#gm-w').value); const h = cleanHint(form.querySelector('#gm-h').value);
      const bad = wordProblem(w) || (v.schon.includes(w) ? 'Dieses Wort hattet ihr schon' : tells(h, w) ? 'Der Hinweis verrät das Wort' : null);
      if (bad) { this.meldung(bad); form.querySelector('#gm-w').focus(); return; }
      if (document.activeElement) document.activeElement.blur();
      this.act({ t: 'wort', w, h });
      return;
    }
    const w = toWord(form.querySelector('input').value); const bad = guessProblem(v, w);
    if (bad) { this.meldung(bad); return; }
    this.act({ t: 'w', w });
  }
  letter(b) {
    const { v } = this;
    if (!v || v.phase !== 'raten' || !this.myTurn || v.ri.includes(b) || v.fa.includes(b)) return;
    this.act({ t: 'b', b });
  }
  // Am Computer geht auch die Tastatur.
  key(e) {
    if (e.key === 'Escape' && !this.layEl.hidden) { this.close(); return; }
    if (!this.layEl.hidden || e.ctrlKey || e.metaKey || e.altKey || e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '')) return;
    const b = e.key === 'ß' ? 'ß' : e.key.toUpperCase();
    if (isLetter(b)) { e.preventDefault(); this.letter(b); }
  }
  click(e) {
    const b = e.target.closest('button');
    if (!b || !this.v) { if (e.target === this.layEl) this.close(); return; }
    if (b.dataset.b) { this.letter(b.dataset.b); return; }
    switch (b.dataset.ui) {
      case 'wort': this.ratenSheet(); break;
      case 'vorschlag': this.vorschlag(); break;
      case 'go': this.act({ t: 'weiter' }); break;
      case 'again': this.act({ t: 'nochmal' }); break;
      case 'back': this.p.back(); break;
      case 'seat': this.seatSheet(Number(b.dataset.seat)); break;
      case 'proxy': this.close(); this.p.setProxy(Number(b.dataset.seat), !!b.dataset.on); break;
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(this.v.cfg) + CLOSE); break;
      case 'close': this.close(); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip(); this.menu();
        break;
      case 'stop': this.open('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die Partie ist dann weg, der Raum bleibt.</p><button type="button" class="gm-btn hot" data-ui="lobby">Beenden</button><button type="button" class="gm-btn" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }
  // Wem nichts einfällt: ein Wort aus der Liste, auf dem eigenen Handy ausgesucht. Man kann es noch ändern.
  vorschlag() {
    const frei = WORDS.filter((x) => !this.v.schon.includes(x.w));
    const x = frei[Math.floor(Math.random() * frei.length)];
    if (!x) return;
    this.blattEl.querySelector('#gm-w').value = x.w; this.blattEl.querySelector('#gm-h').value = x.art;
    this.typed();
  }

  // ---------- Blätter ----------
  ratenSheet() {
    const { v } = this;
    this.open(`<form data-form="raten" class="gm-raten"><h3>Ganzes Wort raten</h3>${slotsHTML(v.wort, { ri: v.ri })}<label for="gm-g">Dein Tipp</label><input id="gm-g" class="gm-feld" maxlength="40" ${FELD} enterkeyhint="send"><p class="gm-hilfe" role="status">Ist es falsch, zählt das als ein Fehler.</p>${v.fw.length ? `<p>Schon falsch: ${v.fw.map(esc).join(', ')}</p>` : ''}<div class="gm-knoepfe"><button type="submit" class="gm-btn hot">Raten</button><button type="button" class="gm-btn" data-ui="close">Abbrechen</button></div></form>`, 'raten');
    this.layEl.querySelector('input').focus();
  }
  menu() {
    const m = (ui, label) => `<button type="button" class="gm-btn" data-ui="${ui}">${label}</button>`;
    this.open(`<h3>Menü</h3>${m('rules', 'Regeln')}${m('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${this.p && this.p.isHost ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}${m('close', 'Schließen')}`);
  }
  seatSheet(i) {
    const p = this.v.p[i];
    if (!p) return;
    const on = this.m.away[i] === 'computer';
    this.open(`<h3>${esc(p.name)}</h3><p>${on ? 'Hier spielt gerade ein Computer.' : 'Dauert es zu lange? Dann kann ein Computer den Platz übernehmen, bis die Person zurück ist.'}</p><button type="button" class="gm-btn hot" data-ui="proxy" data-seat="${i}" data-on="${on ? '' : 1}">${on ? 'Platz zurückgeben' : 'Computer spielen lassen'}</button>${CLOSE}`);
  }
  open(html, wer = 'sonst') {
    if (this.layEl.hidden) this.from = document.activeElement;
    this.wer = wer;
    this.layEl.innerHTML = `<div class="gm-sheet${wer === 'raten' ? ' oben' : ''}" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    this.layEl.querySelector('button, input').focus({ preventScroll: true });
  }
  close() {
    this.wer = null;
    this.layEl.hidden = true;
    this.layEl.innerHTML = '';
    if (this.from && this.from.isConnected) this.from.focus({ preventScroll: true });
  }
}
