// Runde: Sicht eines Handys auf die Partie. Empfängt Stand und eigene Hand, schickt Wünsche, bis sie beantwortet sind,
// und übernimmt die Führung, wenn dieses Handy Spielleiter ist und niemand sonst führt.
// Reihenfolge der Stände: erst die Amtszeit (ep), dann die Kennung des Führenden (h), dann die Nummer (n).
import { neu, retten } from './engine.js';
import { karten } from './sprueche.js';
import { Leiter } from './host.js';
import { pruefeStand, pruefeHand } from './pruefung.js';
import { randomUint32 } from '../net.js';

export const ZEITEN = { puls: 2500, wieder: 1200, aufgeben: 20000, stille: 9000, melde: 2500, meldeLang: 7000, takt: 500, weg: 8000, frag: 600, sekunde: 1000, gnade: 1500 };
const zufall = () => randomUint32() / 4294967296;
const amt = (a, b) => a.ep - b.ep || (a.h < b.h ? -1 : a.h > b.h ? 1 : 0);
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

export class Runde {
  constructor({ room, me, gameId, roster, cfg, getHost, speicher, rnd = zufall, zeiten = {} }) {
    Object.assign(this, { room, me, gameId, roster, cfg, getHost, speicher, rnd });
    this.z = { ...ZEITEN, ...zeiten };
    this.ids = new Set(roster.map((p) => p.id));
    this.stand = null;
    this.ep = 0; this.h = ''; this.n = 0; this.hv = {};
    this.hand = null;
    this.handAmt = null;
    this.endet = null;
    this.tafel = {};
    this.gebucht = 0;
    this.leiter = null;
    this.anwaerter = null;
    this.lebt = 0;
    this.gefragt = 0;
    this.schlange = [];
    this.nr = Date.now();
    this.hoerer = { update: new Set(), nein: new Set() };
    this.zuGemacht = false;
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
    if (this.leiter) {
      for (const w of this.schlange.splice(0)) this.beantworte(w, this.leiter.fuehreAus(this.me, w.a));
      return;
    }
    const w = this.schlange[0];
    if (!w) return;
    const jetzt = Date.now();
    if (jetzt - w.seit > this.z.aufgeben) {
      this.schlange.shift();
      this.beantworte(w, { ok: false, grund: 'Keine Verbindung zum Spielleiter.' });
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
    if (this.leiter) {
      if (amt(d, this.leiter) <= 0) { this.leiter.sendeAn(from); return; }
      this.leiter = null; // jemand führt mit neuerer Amtszeit: wieder einfacher Mitspieler
    } else if (this.stand && amt(d, this) > 0 && from !== this.getHost() && Date.now() - this.lebt < this.z.stille && this.h !== this.me) {
      return; // ein lebender Führender wird nur vom Spielleiter des Raums abgelöst
    }
    if (amt(d, this) < 0) return;
    this.lebt = Date.now();
    this.anwaerter = null;
    if (d.m === 'stand' && obj(d.s) && obj(d.hv)) this.nimmStand(d);
    if (amt(d, this) > 0 || d.n > this.n || !this.handFrisch) this.frage(from);
    this.schiebe();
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
    this.melde('update');
  }

  nimmHand(from, d) {
    const h = pruefeHand(d.hand);
    if (d.h !== from || !h || !Number.isSafeInteger(d.ep) || !Number.isSafeInteger(d.v)) return;
    if (this.leiter || (this.h && amt(d, this) < 0)) return;
    if (this.handAmt && (amt(d, this.handAmt) < 0 || (amt(d, this.handAmt) === 0 && d.v <= this.handAmt.v))) return;
    this.hand = h;
    this.handAmt = { ep: d.ep, h: d.h, v: d.v };
    this.melde('update');
  }

  frage(id) {
    const jetzt = Date.now();
    if (jetzt - this.gefragt < this.z.frag) return;
    this.gefragt = jetzt;
    this.schicke(id, { m: 'frag' });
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
    if (this.leiter) { this.leiter.takt(); return; }
    this.schiebe();
    if (this.getHost() !== this.me) { this.anwaerter = null; return; }
    const jetzt = Date.now();
    if (!this.anwaerter) {
      if (this.lebt && jetzt - this.lebt < this.z.stille) return;
      this.anwaerter = { seit: jetzt, gesendet: 0, meldungen: new Map() };
    }
    const w = this.anwaerter;
    const andere = this.roster.filter((p) => p.id !== this.me && !p.bot && this.room.isOnline(p.id)).map((p) => p.id);
    // Läuft schon eine Partie, länger warten: Wer sich nicht meldet, bekäme sonst neue Karten.
    const laeuft = !!this.stand || [...w.meldungen.values()].some((d) => obj(d.s));
    if (andere.every((id) => w.meldungen.has(id)) || jetzt - w.seit >= (laeuft ? this.z.meldeLang : this.z.melde)) { this.antreten(w.meldungen); return; }
    if (jetzt - w.gesendet >= this.z.melde / 4) {
      w.gesendet = jetzt;
      for (const id of andere) if (!w.meldungen.has(id)) this.schicke(id, { m: 'melde' });
    }
  }

  // Führung übernehmen: eigener gesicherter Stand, sonst aus den Meldungen gerettet, sonst eine neue Partie.
  antreten(meldungen) {
    this.anwaerter = null;
    const staende = [...meldungen.values()].filter((d) => obj(d.s) && Number.isSafeInteger(d.ep) && d.ep > 0 && this.ids.has(d.h) && Number.isSafeInteger(d.n));
    if (this.stand) staende.push({ ep: this.ep, h: this.h, n: this.n, s: this.stand });
    staende.sort((a, b) => amt(b, a) || b.n - a.n);
    const best = staende[0] || null;
    let alt = null;
    try { alt = this.speicher.lesen(); } catch { alt = null; }
    let S;
    let letzte = {};
    if (alt && obj(alt.S) && (!best || amt(alt, best) >= 0)) {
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
      schicke: (id, o) => this.schicke(id, o), alle: (o) => this.alle(o),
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
