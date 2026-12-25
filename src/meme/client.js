// Runde: Sicht eines Handys auf die Partie. Empfängt Stand und eigene Hand, schickt Wünsche, bis sie beantwortet sind,
// und übernimmt die Führung, wenn dieses Handy Spielleiter ist und niemand sonst führt.
// Reihenfolge der Stände: erst die Amtszeit (ep), dann die Kennung des Führenden (h), dann die Nummer (n).
// Eine höhere Amtszeit kann jeder behaupten. Deshalb gilt sie nur vom Spielleiter des Raums, vom bisher Führenden oder
// wenn der Spielleiter des Raums ihm selbst folgt; der Führende selbst fragt die anderen, wem sie folgen, und die Mehrheit entscheidet.
import { neu, retten } from './engine.js';
import { karten } from './sprueche.js';
import { Leiter } from './host.js';
import { pruefeStand, pruefeHand } from './pruefung.js';
import { randomUint32 } from '../net.js';

export const ZEITEN = { puls: 2500, wieder: 1200, aufgeben: 20000, stille: 9000, melde: 2500, meldeLang: 7000, takt: 500, weg: 8000, frag: 600, sekunde: 1000, gnade: 1500 };
const zufall = () => randomUint32() / 4294967296;
const SPRUNG = 1000; // so viele Amtszeiten auf einmal glaubt niemand
const amt = (a, b) => a.ep - b.ep || (a.h < b.h ? -1 : a.h > b.h ? 1 : 0);
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

// Spielleiter der Partie: der am längsten anwesende Mitspieler. Wer nur im Raum ist, ohne mitzuspielen, zählt nicht.
export function spielleiter(room, roster, host) {
  const dabei = new Set(roster.filter((p) => !p.bot).map((p) => p.id));
  if (dabei.has(room.adminId)) return room.adminId;
  const da = (room.lobby || []).filter((e) => dabei.has(e.id) && e.online).sort((a, b) => a.joinTs - b.joinTs || (a.id < b.id ? -1 : 1));
  return da.length ? da[0].id : host;
}

export class Runde {
  constructor({ room, me, gameId, roster, cfg, getHost, speicher, rnd = zufall, zeiten = {} }) {
    Object.assign(this, { room, me, gameId, roster, cfg, getHost, speicher, rnd });
    this.z = { ...ZEITEN, ...zeiten };
    this.ids = new Set(roster.map((p) => p.id));
    this.menschen = roster.filter((p) => !p.bot && p.id !== me).map((p) => p.id);
    this.stand = null;
    this.ep = 0; this.h = ''; this.n = 0; this.hv = {};
    this.hand = null;
    this.handAmt = null;
    this.endet = null;
    this.tafel = {};
    this.gebucht = 0;
    this.leiter = null;
    this.anwaerter = null;
    this.zweifel = null; // jemand anderes behauptet zu führen: Rückfrage läuft
    this.lebt = 0;
    this.seit = Date.now();
    this.getaktet = this.seit;
    this.wach = this.seit; // seit wann dieses Handy ohne Pause läuft und andere sieht
    this.segen = null;   // wem der Spielleiter des Raums folgt, wenn er nicht selbst führt
    this.gefragt = 0;
    this.schlange = [];
    this.nr = Date.now();
    this.hoerer = { update: new Set(), nein: new Set() };
    this.zuGemacht = false;
    this.erinnere();
    this.ab = room.on('game', (x) => this.empfange(x));
    this.uhr = setInterval(() => this.takt(), this.z.takt);
    this.takt();
  }

  on(ev, f) { this.hoerer[ev].add(f); return () => this.hoerer[ev].delete(f); }
  melde(ev, x) { for (const f of this.hoerer[ev]) { try { f(x); } catch (e) { console.error(e); } } }

  close() {
    this.zuGemacht = true;
    clearInterval(this.uhr);
    if (typeof this.ab === 'function') this.ab();
    for (const w of this.schlange.splice(0)) w.fertig({ ok: false, grund: '' });
  }

  get istLeiter() { return !!this.leiter; }
  get fuehrer() { return this.h || null; }
  // Passt die Hand schon zum gezeigten Stand? Solange nicht, sind die Knöpfe gesperrt.
  get handFrisch() { return !!this.stand && !!this.hand && amt(this.handAmt, this) === 0 && this.handAmt.v === this.hv[this.me]; }
  // Kein anderer Mitspieler ist erreichbar. Dann ist meist die eigene Verbindung weg: nichts entscheiden, nur warten.
  get allein() { return this.menschen.length > 0 && !this.andere().length; }
  get wartet() { return this.schlange.length > 0; }

  schicke(id, o) { this.room.sendTo(id, { g: this.gameId, ...o }); }
  alle(o) { this.room.sendGame({ g: this.gameId, ...o }); }

  // ---------- Wünsche ----------
  // Löst mit { ok } oder { ok: false, grund } auf. Mehrere Wünsche gehen der Reihe nach hinaus.
  tu(a) {
    return new Promise((fertig) => {
      this.nr = Math.max(this.nr + 1, Date.now());
      this.schlange.push({ nr: this.nr, a, fertig, seit: Date.now(), gesendet: 0 });
      this.schiebe();
      this.melde('update');
    });
  }

  schiebe() {
    // Ist niemand erreichbar oder gerade strittig, wer führt, könnte die Zusage gleich nichts mehr wert sein.
    if (this.leiter && !this.allein && !this.zweifel) {
      for (const w of this.schlange.splice(0)) this.beantworte(w, this.leiter.fuehreAus(this.me, w.a));
      return;
    }
    const w = this.schlange[0];
    if (!w) return;
    const jetzt = Date.now();
    if (jetzt - w.seit > this.z.aufgeben) {
      this.schlange.shift();
      this.beantworte(w, { ok: false, grund: this.leiter ? 'Gerade ist sonst niemand verbunden.' : 'Keine Verbindung zum Spielleiter.' });
      this.schiebe();
      return;
    }
    if (jetzt - w.gesendet < this.z.wieder || !this.h || this.h === this.me) return;
    w.gesendet = jetzt;
    this.schicke(this.h, { m: 'tu', nr: w.nr, a: w.a });
  }

  beantworte(w, r) {
    const x = r.ok ? { ok: true } : { ok: false, grund: String(r.grund || 'Das ging nicht.') };
    w.fertig(x);
    if (!x.ok) this.melde('nein', x.grund);
    this.melde('update');
  }

  // ---------- Empfang ----------
  empfange({ from, data, priv }) {
    if (this.zuGemacht || !obj(data) || data.g !== this.gameId || from === this.me || !this.ids.has(from)) return;
    switch (data.m) {
      case 'stand':
      case 'puls': this.vomFuehrenden(from, data); break;
      case 'hand': if (priv) this.nimmHand(from, data); break;
      case 'antwort': {
        const w = this.schlange[0];
        if (priv && w && w.nr === data.nr) { this.schlange.shift(); this.beantworte(w, data); this.schiebe(); }
        break;
      }
      case 'frag': if (this.leiter) this.leiter.sendeAn(from); break;
      case 'wem': if (priv) this.schicke(from, { m: 'folge', ep: this.ep, h: this.h }); break;
      case 'folge':
        if (!priv || !this.ids.has(data.h) || !Number.isSafeInteger(data.ep)) break;
        if (!this.leiter) { if (from === this.getHost()) this.segen = data.h; break; }
        if (this.zweifel) { if (from !== this.zweifel.wer) this.zweifel.antworten.set(from, data.h); } // die eigene Stimme zählt nicht
        else if (data.h !== this.me && amt(data, this.leiter) > 0) this.zweifle(data.h, data.ep);
        break;
      case 'tu': if (priv && this.leiter && obj(data.a)) this.leiter.wunsch(from, data); break;
      case 'melde':
        if (this.leiter) this.leiter.sendeAn(from);
        // Die eigene Hand bekommt nur, wer im Raum wirklich Spielleiter ist.
        else if (priv && from === this.getHost()) this.schicke(from, { m: 'meldung', ep: this.ep, h: this.h, n: this.n, s: this.stand, hand: this.hand });
        break;
      case 'meldung': if (priv && this.anwaerter) this.anwaerter.meldungen.set(from, { ep: data.ep, h: data.h, n: data.n, s: pruefeStand(data.s, this.ids, this.cfg), hand: pruefeHand(data.hand) }); break;
      default: break;
    }
  }

  vomFuehrenden(from, d) {
    if (d.h !== from || !Number.isSafeInteger(d.ep) || !Number.isSafeInteger(d.n) || d.ep < 1) return;
    const admin = this.getHost();
    if (from !== admin && this.stand && d.ep > this.ep + SPRUNG) return;
    if (this.leiter) {
      if (amt(d, this.leiter) <= 0) { this.leiter.sendeAn(from); return; }
      if (from !== admin || d.ep === this.leiter.ep) { this.zweifle(from, d.ep); return; }
      this.leiter = null; // der Spielleiter des Raums führt mit neuerer Amtszeit: wieder einfacher Mitspieler
      this.zweifel = null;
    } else if (this.anwaerter && from !== this.h) {
      // Wer gerade antreten will, hört erst alle an und folgt dann der Mehrheit (siehe antreten).
      if (d.m === 'stand') this.anwaerter.meldungen.set(from, { ep: d.ep, h: from, n: d.n, s: pruefeStand(d.s, this.ids, this.cfg), roh: d, hand: this.anwaerter.meldungen.get(from)?.hand || null });
      else this.frage(from);
      return;
    } else if (from !== admin && from !== this.h && amt(d, this) > 0) {
      if (admin === this.me) return; // dann trete ich selbst an, siehe takt
      if (this.segen !== from && Date.now() - (this.lebt || this.seit) < this.z.stille * 3) {
        this.frage(admin, 'wem'); // folgt der Spielleiter des Raums ihm, folge ich auch
        return;
      }
    }
    if (amt(d, this) < 0) {
      if (from === admin) this.schicke(from, { m: 'folge', ep: this.ep, h: this.h });
      return;
    }
    this.lebt = Date.now();
    this.anwaerter = null;
    if (d.m === 'stand' && obj(d.s) && obj(d.hv)) this.nimmStand(d);
    if (amt(d, this) > 0 || d.n > this.n || !this.handFrisch) this.frage(from);
    this.schiebe();
  }

  andere(ohne = null) { return this.roster.filter((p) => p.id !== this.me && p.id !== ohne && !p.bot && this.room.isOnline(p.id)).map((p) => p.id); }

  // Ich führe, aber jemand behauptet dasselbe mit neuerer Amtszeit. War ich weg, folgen ihm die anderen: Dann gebe ich ab.
  // Folgen sie weiter mir, setze ich mich mit einer noch neueren Amtszeit durch.
  zweifle(wer, ep) {
    if (this.zweifel || ep > this.leiter.ep + SPRUNG) return;
    this.zweifel = { wer, ep, seit: Date.now(), gesendet: 0, antworten: new Map() };
    this.klaere();
  }

  klaere() {
    const { wer, ep, seit, gesendet, antworten } = this.zweifel;
    const jetzt = Date.now();
    const andere = this.andere(wer);
    if (!andere.every((id) => antworten.has(id)) && jetzt - seit < this.z.melde) {
      if (jetzt - gesendet < this.z.melde / 4) return;
      this.zweifel.gesendet = jetzt;
      for (const id of andere) if (!antworten.has(id)) this.schicke(id, { m: 'wem' });
      return;
    }
    this.zweifel = null;
    const zahl = (h) => [...antworten.values()].filter((x) => x === h).length;
    // Antwortet niemand, gilt die neuere Amtszeit. Folgen die anderen noch einem Dritten (eben gewechselt), bleibt der
    // Spielleiter des Raums dran: Seinen ersten Stand haben sie nur noch nicht gesehen.
    const neuling = antworten.size > 0 && this.getHost() === this.me;
    if (zahl(wer) > zahl(this.me) || (!zahl(wer) && !zahl(this.me) && !neuling && ep > this.leiter.ep)) {
      this.leiter = null;
      this.folge(wer, ep);
      this.frage(wer);
    } else {
      this.leiter.ep = Math.max(this.leiter.ep, ep) + 1;
      this.leiter.haende = {}; // alle Hände noch einmal schicken, sie gehören zur neuen Amtszeit
      this.leiter.veroeffentliche();
    }
    this.schiebe();
  }

  folge(wer, ep) {
    this.ep = ep; this.h = wer; this.n = 0; this.hv = {};
    this.lebt = Date.now();
    this.melde('update');
  }

  nimmStand(d) {
    if (amt(d, this) === 0 && d.n <= this.n) return;
    const s = pruefeStand(d.s, this.ids, this.cfg);
    if (!s) return;
    this.ep = d.ep; this.h = d.h; this.n = d.n;
    this.stand = s;
    this.hv = d.hv;
    this.endet = typeof d.rest === 'number' ? Date.now() + Math.max(0, Math.min(d.rest, 600000)) : null;
    this.buche();
    this.merke();
    this.melde('update');
  }

  nimmHand(from, d) {
    const h = pruefeHand(d.hand);
    if (d.h !== from || !h || !Number.isSafeInteger(d.ep) || !Number.isSafeInteger(d.v)) return;
    if (this.leiter || (this.h && amt(d, this) < 0)) return;
    if (this.handAmt && (amt(d, this.handAmt) < 0 || (amt(d, this.handAmt) === 0 && d.v <= this.handAmt.v))) return;
    this.hand = h;
    this.handAmt = { ep: d.ep, h: d.h, v: d.v };
    this.merke();
    this.melde('update');
  }

  // Mitspieler sichern, was sie zuletzt gesehen haben. Laden sie neu, während der Spielleiter weg ist, geht damit
  // dieselbe Partie weiter. Der Führende sichert stattdessen den vollen Stand (siehe Leiter).
  merke() {
    const { ep, h, n, hv, stand, hand, handAmt, endet, tafel, gebucht } = this;
    if (stand) this.speicher.schreiben({ mit: { ep, h, n, hv, stand, hand, handAmt, endet, tafel, gebucht } });
  }

  erinnere() {
    let x = null;
    try { x = this.speicher.lesen()?.mit; } catch { return; }
    if (!obj(x) || !obj(x.hv) || !this.ids.has(x.h) || !Number.isSafeInteger(x.ep) || !Number.isSafeInteger(x.n)) return;
    const stand = pruefeStand(x.stand, this.ids, this.cfg);
    if (!stand) return;
    Object.assign(this, { stand, ep: x.ep, h: x.h, n: x.n, hv: x.hv, endet: x.endet ?? null, tafel: obj(x.tafel) ? x.tafel : {}, gebucht: x.gebucht || 0 });
    const hand = pruefeHand(x.hand);
    if (hand && obj(x.handAmt)) Object.assign(this, { hand, handAmt: x.handAmt });
  }

  frage(id, m = 'frag') {
    const jetzt = Date.now();
    if (jetzt - this.gefragt < this.z.frag) return;
    this.gefragt = jetzt;
    this.schicke(id, { m });
  }

  // Gewonnene Bilder mitschreiben: für die Siegertafel nach einem Wechsel des Führenden.
  buche() {
    const s = this.stand;
    if (s.tafel) { this.tafel = s.tafel; return; }
    if (s.ergebnis && s.runde > this.gebucht) {
      this.gebucht = s.runde;
      for (const x of s.ergebnis.spiele) if (s.ergebnis.keys.includes(x.key) && x.id) (this.tafel[x.id] ||= []).push({ bild: s.bild, text: x.text });
    }
    for (const id of Object.keys(this.tafel)) this.tafel[id].length = Math.min(this.tafel[id].length, s.punkte[id] || 0);
  }

  // ---------- Führung ----------
  takt() {
    if (this.zuGemacht) return;
    const jetzt = Date.now();
    if (this.allein || jetzt - this.getaktet > this.z.weg) this.wach = jetzt;
    this.getaktet = jetzt;
    if (this.leiter) {
      if (this.zweifel) this.klaere();
      if (this.leiter) { this.leiter.takt(); this.endet = this.leiter.endet; }
      this.schiebe();
      return;
    }
    this.schiebe();
    if (this.getHost() !== this.me) { this.anwaerter = null; return; }
    if (!this.anwaerter) {
      if (this.lebt && jetzt - this.lebt < this.z.stille) return;
      this.anwaerter = { seit: jetzt, gesendet: 0, meldungen: new Map() };
    }
    const w = this.anwaerter;
    const da = this.andere();
    const hat = (id) => w.meldungen.has(id);
    const alle = this.menschen.every(hat);
    // Ganz allein tritt niemand an. Die Frist läuft erst, wenn wieder jemand zu sehen ist.
    const einsam = !da.length && !alle;
    if (einsam) w.seit = jetzt;
    // Läuft schon eine Partie, länger warten: Wer sich nicht meldet, bekäme sonst neue Karten.
    const laeuft = !!this.stand || [...w.meldungen.values()].some((d) => obj(d.s));
    // Eben erst aufgewacht oder wieder im Netz: Wer da ist, zeigt sich erst nach und nach. Deshalb dann alle fragen.
    const kennt = jetzt - this.wach >= this.z.stille;
    if (alle || (kennt && da.every(hat)) || jetzt - w.seit >= (laeuft ? this.z.meldeLang : this.z.melde)) { this.antreten(w.meldungen); return; }
    if (jetzt - w.gesendet >= (einsam ? this.z.puls : this.z.melde / 4)) {
      w.gesendet = jetzt;
      for (const id of this.menschen) if (!hat(id)) this.schicke(id, { m: 'melde' });
    }
  }

  // Führung übernehmen. Alle Meldungen (und was dieses Handy selbst weiß) stimmen ab, welche Amtszeit gilt. Führt deren
  // Führender noch, folge ich ihm. Sonst weiter mit dem eigenen gesicherten Stand, mit einem geretteten oder ganz neu.
  antreten(meldungen) {
    this.anwaerter = null;
    let alt = null;
    try { alt = this.speicher.lesen(); } catch { alt = null; }
    if (!alt || !obj(alt.S) || !Number.isSafeInteger(alt.ep)) alt = null;
    const stimmen = [...meldungen.values()].filter((d) => Number.isSafeInteger(d.ep) && d.ep > 0 && this.ids.has(d.h) && Number.isSafeInteger(d.n));
    const eigen = [alt && { ep: alt.ep, h: this.me, n: alt.n, s: null }, this.stand && { ep: this.ep, h: this.h, n: this.n, s: this.stand }].filter(Boolean).sort((a, b) => amt(b, a))[0];
    if (eigen) stimmen.push(eigen);
    const gruppen = new Map();
    for (const d of stimmen) { const k = d.ep + ' ' + d.h; if (!gruppen.has(k)) gruppen.set(k, []); gruppen.get(k).push(d); }
    const gilt = [...gruppen.values()].sort((a, b) => b.length - a.length || amt(b[0], a[0]))[0] || null;
    const fuehrt = gilt && gilt[0].h !== this.me && meldungen.get(gilt[0].h);
    if (fuehrt && fuehrt.h === gilt[0].h && fuehrt.ep === gilt[0].ep && fuehrt.roh) {
      this.folge(fuehrt.h, fuehrt.ep);
      if (obj(fuehrt.roh.hv)) this.nimmStand(fuehrt.roh);
      this.frage(fuehrt.h);
      return;
    }
    // Der neueste Stand der geltenden Amtszeit. Ab drei Meldungen zählt der zweitneueste, einer allein kann nichts erfinden.
    const staende = (gilt || []).filter((d) => d.s).sort((a, b) => b.n - a.n);
    const best = staende[staende.length > 2 ? 1 : 0] || null;
    let S;
    let letzte = {};
    if (alt && (!best || (alt.ep === best.ep && best.h === this.me))) {
      S = alt.S;
      letzte = alt.letzte || {};
    } else if (best) {
      const haende = Object.fromEntries([...meldungen].filter(([, d]) => obj(d.hand)).map(([id, d]) => [id, d.hand]));
      if (this.hand) haende[this.me] = this.hand;
      S = retten(best.s, haende, { players: this.roster, cfg: this.cfg, karten: karten(this.cfg), tafel: this.tafel, rnd: this.rnd });
    } else {
      S = neu({ players: this.roster, cfg: this.cfg, karten: karten(this.cfg), rnd: this.rnd });
    }
    const ep = Math.max(0, best ? best.ep : 0, alt && Number.isSafeInteger(alt.ep) ? alt.ep : 0) + 1;
    let erster = true;
    const L = new Leiter({
      S, ep, letzte, me: this.me, room: this.room, getHost: this.getHost, speicher: this.speicher, rnd: this.rnd, zeiten: this.z,
      allein: () => this.allein, schicke: (id, o) => this.schicke(id, o), alle: (o) => this.alle(o),
      lokal: () => { if (!erster) this.spiegle(); },
    });
    erster = false;
    this.leiter = L;
    L.stelleUhr();
    if (L.endet) L.veroeffentliche();
    this.spiegle();
    this.schiebe();
  }

  // Der Führende sieht denselben Stand wie alle, ohne Umweg über das Netz.
  spiegle() {
    const L = this.leiter;
    if (!L) return;
    const { s, hv } = L.standMsg();
    this.ep = L.ep; this.h = this.me; this.n = L.n;
    this.stand = s;
    this.hv = { ...hv };
    this.hand = L.haende[this.me].h;
    this.handAmt = { ep: L.ep, h: this.me, v: hv[this.me] };
    this.endet = L.endet;
    this.lebt = Date.now();
    this.buche();
    this.melde('update');
  }
}
