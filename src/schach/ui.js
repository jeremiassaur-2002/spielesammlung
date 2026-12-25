// Schach: das Brett auf dem Bildschirm. Zeichnet nur, was der Spielleiter schickt; einzig der eigene Zug steht schon beim
// Antippen da. Wer Schwarz hat, sieht das Brett gedreht.
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { nameOf } from '../names.js';
import { DAME, KOENIG, LAEUFER, SPRINGER, TURM, SCHWARZ, WEISS, beuteOf, istRochade, nachOf, umOf, vonOf } from './brett.js';
import { Verlauf } from './verlauf.js';
import { farbeVon } from './rules.js';
import { tipp } from './denker.js';
import { zeitText } from './uhr.js';
import { B, C, FELDER, H, ICON, X, brettSVG, figur, figurSVG, gewaehlt, imSchach, letzterZug, mitte, tippPfeil, unterFinger, ziel } from './art.js';
import { FIGUR, esc, feldText, frageAnMich, geschlagen, headline, notices, platzText, rulesHTML, subline, warum, zugListe } from './text.js';

const CLOSE = '<button type="button" class="kb" data-ui="close">Schließen</button>';
const LOOK_KEY = 'zst.schach.look';
const LOOKS = { petrol: 'Petrol', holz: 'Holz', sw: 'Schwarz-Weiß' };
const px = ({ x, y }) => `translate(${x}px, ${y}px)`;
const knopf = (ui, label, more = '', kl = 'kb') => `<button type="button" class="${kl}" data-ui="${ui}"${more}>${label}</button>`;

export class Brett {
  constructor(root, ctx) {
    Object.assign(this, { ctx, v: null, partie: null, lost: false, von: -1, ueber: -1, vor: null, um: null, hinweis: null, denkt: null, html: {}, focus: 4, figuren: new Map(), gezeigt: null, l: new Verlauf() });
    try { const x = localStorage.getItem(LOOK_KEY); this.look = Object.hasOwn(LOOKS, x) ? x : 'petrol'; } catch { this.look = 'petrol'; }
    const name = nameOf('schach');
    root.innerHTML = `<div class="sc">
      <header class="kh"><button type="button" class="ki" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="kopf"><b style="font-size:${Math.min(36, Math.floor(420 / name.length))}px">${esc(name)}</b><span class="rd"></span></div><button type="button" class="ki" data-ui="rules" aria-label="Regeln">?</button></header>
      <div class="nt" role="status"></div><div class="pl oben"></div>
      <div class="stage"><div class="bd"></div></div>
      <div class="pl unten"></div>
      <div class="foot"><div class="say" aria-live="polite"><b class="l1"></b><span class="l2"></span></div><button type="button" class="zl" data-ui="zuege" aria-label="Alle Züge ansehen"></button><div class="acts"></div></div>
      <div class="lay" hidden></div></div>`;
    this.el = root.firstElementChild;
    const q = (s) => this.el.querySelector(s);
    this.bd = q('.bd'); this.layEl = q('.lay');
    this.el.dataset.look = this.look;
    this.el.addEventListener('click', (e) => this.click(e));
    this.keys = (e) => { if (e.key !== 'Escape') return; if (!this.layEl.hidden) this.close(); else if (this.von >= 0) this.waehle(-1); };
    document.addEventListener('keydown', this.keys);
    this.takt = setInterval(() => this.uhren(), 100);
    this.bind();
  }
  connect(partie) { this.partie = partie; }
  destroy() {
    document.removeEventListener('keydown', this.keys);
    clearInterval(this.takt);
    if (this.denkt) this.denkt.halt = true;
    this.zu = true;
  }
  set(sel, html) {
    if (this.html[sel] === html) return false;
    this.html[sel] = html;
    this.el.querySelector(sel).innerHTML = html;
    return true;
  }
  get mine() { const { v } = this; return !!v && v.phase === 'play' && v.me !== null && v.dran === v.me && !this.vor && !this.lost; }
  get dreh() { return !!this.v && this.v.me !== null && farbeVon(this.v, this.v.me) === SCHWARZ; }

  // ---------- Neuer Stand ----------
  show(view, m) {
    const v = { ...view, me: m.me === 0 || m.me === 1 ? m.me : null, away: m.away, players: this.ctx.roster };
    const old = this.v;
    const anders = !old || old.runde !== v.runde || old.zuege.length !== v.zuege.length || v.phase !== old.phase;
    this.v = v; this.seit = performance.now();
    // Der eigene Zug ist angekommen (oder abgelehnt worden)
    if (this.vor && (anders || !this.partie.busy)) this.vor = null;
    if (anders) { this.vergiss(); if (this.zieht) this.zieht = null; if (this.fragt) this.close(); }
    if (!old || this.gedreht !== this.dreh || old.runde !== v.runde) this.baue();
    if (this.vor) return this.render();
    this.folge(v.zuege);
    if (old && old.phase === 'play' && v.phase === 'end') { if (v.ende.sieger !== null && v.ende.sieger === v.me) sfx.win(); else sfx.magic(); } else if (old && anders && this.mine) sfx.turn();
    return this.render();
  }
  status({ err, lost }) {
    if (lost !== undefined) this.lost = lost;
    if (err) { this.ctx.toast(err); if (this.vor) { this.vor = null; this.folge(this.v.zuege); } }
    if (this.v) this.render();
  }
  vergiss() { this.von = -1; this.um = null; this.hinweis = null; if (this.denkt) { this.denkt.halt = true; this.denkt = null; } }

  // Bringt die Figuren auf diese Zugliste: ein Zug mehr gleitet, alles andere wird neu gestellt.
  folge(zuege) {
    const alt = this.gezeigt;
    if (alt && alt.length === zuege.length && zuege.every((z, i) => z === alt[i])) return;
    const einer = alt && zuege.length === alt.length + 1 && alt.every((z, i) => z === zuege[i]);
    this.l.folge(zuege);
    this.gezeigt = [...zuege];
    if (einer) this.gleite(this.l.letzter); else this.stelle();
  }
  baue() {
    this.gedreht = this.dreh; this.gezeigt = null;
    this.bd.innerHTML = `${brettSVG(this.dreh)}<div class="cs" role="group" aria-label="Schachbrett">${FELDER.map((f) => { const p = mitte(f, this.dreh); return `<button type="button" data-c="${f}" tabindex="-1" style="left:${(((p.x - C / 2) / B) * 100).toFixed(3)}%;top:${(((p.y - C / 2 + 4) / H) * 100).toFixed(3)}%"></button>`; }).join('')}</div>`;
    this.html = Object.fromEntries(Object.entries(this.html).filter(([k]) => !k.startsWith('.bd')));
    this.fg = this.bd.querySelector('.figuren');
    this.zellen = new Map([...this.bd.querySelectorAll('.cs button')].map((b) => [Number(b.dataset.c), b]));
    this.zellen.get(this.focus).tabIndex = 0;
  }
  setze(f, p) {
    this.fg.insertAdjacentHTML('beforeend', `<g class="fg">${figur(p)}</g>`);
    const el = this.fg.lastElementChild;
    el.style.transform = px(mitte(f, this.dreh));
    this.figuren.set(f, el);
    return el;
  }
  stelle() {
    this.fg.innerHTML = ''; this.figuren.clear();
    for (const f of FELDER) if (this.l.p.b[f]) this.setze(f, this.l.p.b[f]);
  }
  gleite(m) {
    const von = vonOf(m); const nach = nachOf(m); const dran = this.l.p.dran ^ 8; // wer gerade gezogen hat
    const opfer = beuteOf(m) && !this.figuren.has(nach) ? nach + (dran === WEISS ? -16 : 16) : nach;
    const weg = beuteOf(m) ? this.figuren.get(opfer) : null;
    if (weg) { this.figuren.delete(opfer); weg.classList.add('weg'); setTimeout(() => weg.remove(), 260); }
    const schieb = (a, b) => { const el = this.figuren.get(a); this.figuren.delete(a); this.figuren.set(b, el); this.fg.append(el); el.getBoundingClientRect(); el.style.transform = px(mitte(b, this.dreh)); return el; };
    const el = schieb(von, nach);
    if (istRochade(m)) schieb(nach > von ? von + 3 : von - 4, (von + nach) >> 1);
    if (umOf(m)) setTimeout(() => { if (this.figuren.get(nach) === el) el.innerHTML = figur(umOf(m) | dran); }, 170);
    if (beuteOf(m)) sfx.chip(); else sfx.card();
  }

  // ---------- Zeichnen ----------
  get zuegeVon() { return this.von < 0 ? [] : this.erlaubt().filter((m) => vonOf(m) === this.von); }
  erlaubt() { const k = this.gezeigt.join(); if (!this.cache || this.cache.k !== k) this.cache = { k, z: this.l.p.legal() }; return this.cache.z; }
  render() {
    const { v } = this;
    const oben = v.me === null ? 1 - v.weiss : 1 - v.me;
    this.el.querySelector('.rd').textContent = subline(v);
    this.platte('.oben', oben); this.platte('.unten', 1 - oben);
    this.set('.nt', notices(v, this.lost).map((x) => `<p>${esc(x.text)}${x.act ? ` <button type="button" data-ui="${x.act}">${x.label}</button>` : ''}</p>`).join(''));
    this.marken(); this.texte(); this.uhren();
  }
  platte(sel, i) {
    const { v } = this; const f = farbeVon(v, i); const g = geschlagen(this.l, f);
    const beute = g.figuren.length ? `<span class="bt" role="img" aria-label="Geschlagen: ${g.figuren.map((p) => FIGUR[p & 7].name).join(', ')}">${g.figuren.map((p, k) => `<i${k && (g.figuren[k - 1] & 7) === (p & 7) ? ' class="eng"' : ''}>${figurSVG(p)}</i>`).join('')}${g.plus ? `<b>+${g.plus}</b>` : ''}</span>` : '';
    this.set(sel, `<span class="ic ${f === WEISS ? 'w' : 's'}">${figurSVG(KOENIG | f)}</span><span class="nm"><b>${i === v.me ? 'Du' : esc(v.players[i].name)}</b><small>${esc(platzText(v, i))}</small></span>${beute}${v.uhr ? '<time class="uhr"></time>' : ''}`);
    this.el.querySelector(sel).classList.toggle('on', v.dran === i);
    this.el.querySelector(sel).classList.toggle('sieg', !!v.ende && v.ende.sieger === i);
    this.el.querySelector(sel).dataset.seat = i;
  }
  uhren() {
    const { v } = this;
    if (!v || !v.uhr) return;
    for (const el of this.el.querySelectorAll('.pl')) {
      const i = Number(el.dataset.seat); const u = el.querySelector('.uhr');
      if (!u) continue;
      const rest = Math.max(0, v.uhr.rest[i] - (v.uhr.laeuft === i && !this.lost ? performance.now() - this.seit : 0));
      const t = zeitText(rest);
      if (u.textContent !== t) u.textContent = t;
      u.classList.toggle('knapp', rest < 30000);
    }
  }
  marken() {
    const { v, l, dreh } = this; const m = l.letzter; const zuege = this.zuegeVon; const frei = this.mine;
    const koenig = l.p.schach() ? imSchach(l.p.koenig[l.p.dran], dreh) : '';
    this.set('.bd .marken', (m ? letzterZug([vonOf(m), nachOf(m)], dreh) : '') + (this.von >= 0 ? gewaehlt(this.von, dreh) : '') + (this.ueber >= 0 && this.zieht && this.zieht.weit ? unterFinger(this.ueber, dreh) : '') + koenig);
    const ziele = frei && v.cfg.felder === 'an' ? [...new Set(zuege.map(nachOf))] : [];
    this.set('.bd .ziele', ziele.map((f) => ziel(f, dreh, !!beuteOf(zuege.find((x) => nachOf(x) === f)))).join(''));
    this.set('.bd .tippfeil', this.hinweis && frei ? tippPfeil(vonOf(this.hinweis), nachOf(this.hinweis), dreh) : '');
    for (const [f, b] of this.zellen) b.setAttribute('aria-label', feldText(l, f) + (f === this.von ? ', gewählt' : ziele.includes(f) ? ', möglich' : ''));
  }
  texte() {
    const { v, l } = this; const frage = frageAnMich(v); const host = this.partie.isHost; const more = this.ctx.roster.length > 2;
    let h = frage || headline(this.vor ? { ...v, dran: 1 - v.me } : v, l, this.von >= 0 && this.mine ? { von: this.von, zuege: this.zuegeVon } : null);
    if (this.um) h = { big: 'Was soll aus dem Bauern werden?', small: 'Meistens ist die Dame am stärksten.' };
    else if (!frage && this.hinweis && this.mine && this.von < 0) h = { big: `Tipp: ${l.p.san(this.hinweis)}`, small: `${FIGUR[l.p.b[vonOf(this.hinweis)] & 7].name}, dem Pfeil nach.` };
    else if (!frage && this.denkt && this.mine) h = { big: 'Du bist dran', small: 'Ich suche einen guten Zug.' };
    this.set('.l1', esc(h.big)); this.set('.l2', esc(h.small));
    const liste = zugListe(l.sans); const ab = Math.max(0, liste.length - 3);
    this.set('.zl', liste.slice(ab).map((x, i) => `<span${ab + i === liste.length - 1 ? ' class="neu"' : ''}>${esc(x)}</span>`).join(''));
    this.el.querySelector('.zl').hidden = !liste.length;
    this.el.querySelector('.acts').classList.remove('eng');
    if (v.phase === 'end') {
      this.set('.acts', v.bots[0] && v.bots[1] ? '<p>Gleich geht es weiter.</p>'
        : (v.me === null ? '' : knopf('next', 'Noch eine Partie', '', 'kb hot')) + (host ? knopf(more ? 'swap' : 'lobby', more ? 'Andere spielen lassen' : 'Zum Warteraum') : ''));
      return;
    }
    if (v.me === null) { this.set('.acts', ''); return; }
    if (this.um) { this.set('.acts', [DAME, TURM, LAEUFER, SPRINGER].map((a) => knopf('um', figurSVG(a | l.p.dran), ` data-a="${a}" aria-label="${FIGUR[a].name}"`, 'kb um')).join('')); return; }
    if (frage) { this.set('.acts', knopf('ja', frage.ja, ` data-auf="${frage.auf}" data-n="${frage.n}"`, 'kb hot') + knopf('nein', frage.nein, ` data-auf="${frage.auf}" data-n="${frage.n}"`)); return; }
    const tipps = v.cfg.tipps === 'an'; const zurueck = v.cfg.zurueck === 'an'; const eng = tipps || zurueck;
    const gezogen = v.zuege.length > (farbeVon(v, v.me) === WEISS ? 0 : 1);
    const aus = (x) => (x ? ' disabled' : '');
    this.el.querySelector('.acts').classList.toggle('eng', eng);
    this.set('.acts', (tipps ? knopf('tipp', 'Tipp', aus(!this.mine || !!this.denkt)) : '') + (zurueck ? knopf('zurueck', v.bitte ? 'Gefragt' : 'Zug zurück', `${aus(!gezogen || !!v.bitte)} aria-label="Zug zurücknehmen"`) : '')
      + knopf('remis', eng ? 'Remis' : v.angebot ? 'Remis angeboten' : 'Remis anbieten', aus(v.zuege.length < 2 || !!v.angebot || v.zuege.length < v.wieder[v.me])) + knopf('aufgeben', 'Aufgeben'));
  }

  // ---------- Eingaben ----------
  waehle(f) { this.von = f; this.um = null; this.hinweis = null; this.marken(); this.texte(); }
  feld(e) {
    const b = this.bd.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * B - X; const y = ((e.clientY - b.top) / b.height) * H - 4;
    const s = Math.floor(x / C); const z = Math.floor(y / C);
    if (s < 0 || s > 7 || z < 0 || z > 7) return -1;
    return this.dreh ? z * 16 + (7 - s) : (7 - z) * 16 + s;
  }
  eigen(f) { const p = f >= 0 ? this.l.p.b[f] : 0; return !!p && (p & 8) === this.l.p.dran; }
  bind() {
    this.bd.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary || !this.mine) return;
      const f = this.feld(e);
      const vorher = this.von;
      if (this.um) this.um = null;
      if (this.eigen(f)) { if (f !== vorher) this.waehle(f); this.zieht = { id: e.pointerId, f, vorher, x: e.clientX, y: e.clientY, weit: false }; } else this.zieht = { id: e.pointerId, f: -1, ziel: f, vorher, x: e.clientX, y: e.clientY, weit: false };
      this.bd.setPointerCapture(e.pointerId);
    });
    this.bd.addEventListener('pointermove', (e) => {
      const d = this.zieht;
      if (!d || d.id !== e.pointerId || !this.mine || d.f < 0) return;
      if (!d.weit && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
      const el = this.figuren.get(d.f); const b = this.bd.getBoundingClientRect(); const s = B / b.width;
      if (!d.weit) { d.weit = true; el.classList.add('griff'); this.fg.append(el); }
      // Am Finger ist die Figur größer und etwas höher, sonst sieht man sie nicht.
      const hoch = e.pointerType === 'touch' ? 34 : 4;
      el.style.transform = `translate(${(e.clientX - b.left) * s}px, ${(e.clientY - b.top) * s - 4 - hoch}px) scale(1.45)`;
      const u = this.feld(e);
      if (u !== this.ueber) { this.ueber = u; this.marken(); }
    });
    const los = (e, gilt) => {
      const d = this.zieht;
      if (!d || d.id !== e.pointerId) return;
      this.zieht = null; this.ueber = -1; this.losAt = Date.now();
      const el = d.f >= 0 ? this.figuren.get(d.f) : null;
      if (el) { el.classList.remove('griff'); if (d.weit) el.style.transform = px(mitte(d.f, this.dreh)); }
      if (!gilt || !this.mine) { if (this.v) this.marken(); return; }
      const f = this.feld(e);
      if (d.weit) { if (f >= 0 && f !== d.f) this.versuch(d.f, f, true); else this.marken(); return; }
      if (d.f >= 0) { if (d.f === d.vorher) this.waehle(-1); return; }
      if (d.vorher >= 0 && f === d.ziel && f >= 0) this.versuch(d.vorher, f); else if (d.vorher >= 0) this.waehle(-1);
    };
    this.bd.addEventListener('pointerup', (e) => los(e, true));
    this.bd.addEventListener('pointercancel', (e) => los(e, false));
    this.bd.addEventListener('contextmenu', (e) => e.preventDefault());
    // Tastatur und Vorleseprogramme: Pfeile laufen über das Brett, Eingabe wählt.
    this.bd.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 16, ArrowDown: -16 }[e.key];
      if (!d || !e.target.dataset.c) return;
      e.preventDefault();
      const f = Number(e.target.dataset.c) + (this.dreh ? -d : d);
      if (f & 0x88 || f < 0) return;
      this.zellen.get(this.focus).tabIndex = -1;
      this.focus = f;
      this.zellen.get(f).tabIndex = 0; this.zellen.get(f).focus();
    });
  }
  tippAuf(f) { // ohne Finger: Tastatur, Vorleseprogramm
    if (this.eigen(f)) this.waehle(f === this.von ? -1 : f); else if (this.von >= 0) this.versuch(this.von, f);
  }
  versuch(von, nach, gezogen = false) {
    const wahl = this.erlaubt().filter((m) => vonOf(m) === von && nachOf(m) === nach);
    if (!wahl.length) {
      if (!gezogen || !this.eigen(nach)) this.ctx.toast(warum(this.l, von, nach));
      this.waehle(von);
      return;
    }
    if (umOf(wahl[0])) { this.von = von; this.hinweis = null; this.um = wahl; this.marken(); this.texte(); this.el.querySelector('.acts button').focus({ preventScroll: true }); return; }
    this.zieh(wahl[0], gezogen);
  }
  zieh(m, gezogen = false) {
    const { v, partie } = this;
    if (!this.mine || partie.busy) return;
    const zug = this.l.p.name(m); const von = vonOf(m);
    this.vergiss();
    // Losgelassen steht die Figur schon da, sie soll nicht noch einmal hinübergleiten.
    if (gezogen) { const el = this.figuren.get(von); el.classList.add('fest'); setTimeout(() => el.classList.remove('fest'), 60); }
    // Bei Mitspielern antwortet der Spielleiter erst gleich; der Zug steht trotzdem sofort da.
    if (!partie.isHost) { this.vor = zug; this.folge([...v.zuege, zug]); }
    partie.act({ t: 'zug', zug });
    this.render();
  }
  async tippe() {
    if (!this.mine || this.denkt) return;
    const d = { halt: false }; this.denkt = d;
    this.von = -1; this.hinweis = null; this.marken(); this.texte();
    let name = null;
    try { name = await tipp([...this.v.zuege], { stop: () => d.halt }); } catch (e) { console.error(e); }
    if (this.zu || this.denkt !== d) return;
    this.denkt = null;
    if (name && this.mine) this.hinweis = this.l.p.finde(name) || null;
    this.marken(); this.texte();
  }

  click(e) {
    const b = e.target.closest('button');
    if (!b || !this.v) { if (e.target === this.layEl) this.close(); return; }
    if (b.dataset.c !== undefined) { if (Date.now() - (this.losAt || 0) > 600 && this.mine) this.tippAuf(Number(b.dataset.c)); return; }
    if (b.dataset.look) { this.setLook(b.dataset.look); return; }
    const { v, partie } = this; const { runde } = v;
    switch (b.dataset.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open(rulesHTML(v.cfg, (a) => figurSVG(a)) + CLOSE); break;
      case 'close': this.close(); break;
      case 'zuege': this.open(`<h3>Alle Züge</h3><ol class="alle">${zugListe(this.l.sans).map((x) => `<li>${esc(x.replace(/^\d+\. /, ''))}</li>`).join('')}</ol><p class="erkl">K König, D Dame, T Turm, L Läufer, S Springer, ohne Buchstabe Bauer. x geschlagen, + Schach, # matt, <span>0-0</span> Rochade.</p>${CLOSE}`); { const o = this.layEl.querySelector('.alle'); o.scrollTop = o.scrollHeight; } break;
      case 'um': { const m = (this.um || []).find((x) => umOf(x) === Number(b.dataset.a)); if (m) this.zieh(m); break; }
      case 'tipp': this.tippe(); break;
      case 'zurueck': partie.act({ t: 'zurueck', runde }); break;
      case 'remis': partie.act({ t: 'remis', runde }); break;
      case 'aufgeben': this.open(`<h3>Aufgeben?</h3><p>Dann gewinnt ${esc(v.players[1 - v.me].name)} diese Partie.</p>${knopf('gibauf', 'Ja, aufgeben', ` data-runde="${runde}"`, 'kb hot')}${knopf('close', 'Weiterspielen')}`); this.fragt = true; break;
      case 'gibauf': this.close(); partie.act({ t: 'aufgeben', runde: Number(b.dataset.runde) }); break;
      case 'ja': case 'nein': partie.act({ t: 'antwort', auf: b.dataset.auf, ja: b.dataset.ui === 'ja', n: Number(b.dataset.n) }); break;
      case 'next': partie.act({ t: 'weiter' }); break;
      case 'back': partie.back(); break;
      case 'proxy': partie.setProxy(Number(b.dataset.seat), !!b.dataset.on); this.close(); break;
      case 'sound':
        setSound(!soundOn());
        try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ }
        sfx.chip();
        this.menu('sound');
        break;
      case 'swap': this.open(`<h3>Andere spielen lassen</h3><p>Alle kommen zurück in den Warteraum. Unter „Plätze ändern“ setzt du die zwei nach vorn, die als Nächste spielen. Die Punkte sind dann weg.</p>${knopf('lobby', 'Zum Warteraum', '', 'kb hot')}${CLOSE}`); break;
      case 'stop': this.open(`<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die Partie und die Punkte sind dann weg, der Raum bleibt.</p>${knopf('lobby', 'Beenden', '', 'kb hot')}${knopf('close', 'Weiterspielen')}`); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      default: break;
    }
  }
  setLook(look) {
    this.look = Object.hasOwn(LOOKS, look) ? look : 'petrol';
    try { localStorage.setItem(LOOK_KEY, this.look); } catch { /* egal */ }
    this.el.dataset.look = this.look;
    this.menu(this.look);
  }

  // ---------- Blätter ----------
  menu(focus) {
    const { v } = this;
    const look = (id) => `<button type="button" class="lk" data-look="${id}" aria-pressed="${this.look === id}"><span class="mini" data-look-farbe="${id}"><i>${figurSVG(SPRINGER)}</i><i>${figurSVG(SPRINGER | SCHWARZ)}</i></span>${LOOKS[id]}</button>`;
    // Der Spielleiter kann für Leute, die nicht mehr ziehen, einen Computer spielen lassen.
    const stand = !this.partie.isHost ? '' : [0, 1].map((i) => (v.bots[i] || i === v.me || v.away[i] === 'offline' ? '' : knopf('proxy', esc(v.away[i] ? `${v.players[i].name} spielt wieder selbst` : `Computer für ${v.players[i].name} spielen lassen`), ` data-seat="${i}" data-on="${v.away[i] ? '' : 1}"`))).join('');
    this.open(`<h3>Menü</h3><div class="lks" role="group" aria-label="Brett auf diesem Handy">${Object.keys(LOOKS).map(look).join('')}</div>${knopf('rules', 'Regeln')}${knopf('sound', `Ton: ${soundOn() ? 'an' : 'aus'}`)}${stand}${this.partie.isHost ? knopf('stop', 'Partie beenden') : ''}${knopf('leave', 'Raum verlassen')}${CLOSE}`);
    const again = focus && this.layEl.querySelector(`[data-look="${focus}"], [data-ui="${focus}"]`);
    if (again) again.focus({ preventScroll: true });
  }
  open(html) {
    if (this.layEl.hidden) this.back = document.activeElement;
    this.fragt = false;
    this.layEl.innerHTML = `<div class="sh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    this.layEl.querySelector('button').focus({ preventScroll: true });
  }
  close() {
    this.layEl.hidden = true; this.fragt = false;
    this.layEl.innerHTML = '';
    if (this.back && this.back.isConnected) this.back.focus({ preventScroll: true });
  }
}

