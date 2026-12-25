// Leiter: führt auf dem Handy des Spielleiters den vollen Spielstand. Prüft Wünsche, schickt allen die öffentliche
// Sicht und jedem einzeln nur die eigene Hand, sichert nach jeder Änderung auf dem eigenen Gerät.
import { tu, weg, sicht, hand } from './engine.js';

export class Leiter {
  // schicke(id, obj): verschlüsselt an ein Gerät. alle(obj): an den Raum. lokal(): eigene Anzeige auffrischen.
  // allein(): Ist gerade kein anderer Mitspieler erreichbar?
  constructor({ S, ep, n = 0, letzte = {}, me, room, getHost, speicher, rnd, zeiten, schicke, alle, lokal, allein = () => false }) {
    Object.assign(this, { S, ep, n, letzte: { ...letzte }, me, h: me, room, getHost, speicher, rnd, z: zeiten, schicke, alle, lokal, allein });
    this.hv = {};
    this.haende = {};
    this.fehltSeit = new Map();
    this.gepulst = 0;
    this.endet = null;
    this.getaktet = Date.now();
    this.angehalten = false; // Uhr angehalten, weil niemand sonst erreichbar war
    this.veroeffentliche();
  }

  // Den Knopf „Weiter“ darf drücken, wer im Raum Spielleiter ist oder den Stand führt.
  leitet(id) { return id === this.me || id === this.getHost() ? id : this.me; }

  aendere(S, neu = true) {
    if (S === this.S) return;
    const vorher = this.S;
    this.S = S;
    if (S.phase !== vorher.phase || S.runde !== vorher.runde) this.stelleUhr();
    if (neu) this.veroeffentliche();
  }

  stelleUhr() {
    this.endet = this.S.phase === 'legen' && this.S.cfg.zeit ? Date.now() + this.S.cfg.zeit * this.z.sekunde : null;
  }

  veroeffentliche() {
    this.n++;
    const geaendert = [];
    for (const { id } of this.S.players) {
      const h = hand(this.S, id);
      const text = JSON.stringify(h);
      if (this.haende[id]?.text === text) continue;
      this.haende[id] = { h, text };
      this.hv[id] = (this.hv[id] || 0) + 1;
      geaendert.push(id);
    }
    this.speicher.schreiben({ S: this.S, ep: this.ep, h: this.me, n: this.n, letzte: this.letzte });
    this.alle(this.standMsg());
    for (const id of geaendert) if (id !== this.me) this.schicke(id, this.handMsg(id));
    this.gepulst = Date.now();
    this.lokal();
  }

  kopf(m) { return { m, ep: this.ep, h: this.me, n: this.n }; }
  standMsg() { return { ...this.kopf('stand'), s: sicht(this.S), hv: this.hv, rest: this.endet ? Math.max(0, this.endet - Date.now()) : null }; }
  handMsg(id) { return { ...this.kopf('hand'), v: this.hv[id], hand: this.haende[id].h }; }

  sendeAn(id) {
    this.schicke(id, this.standMsg());
    if (this.haende[id]) this.schicke(id, this.handMsg(id));
  }

  // Aktion ausführen: { ok: true } oder { ok: false, grund }.
  fuehreAus(id, a) {
    try {
      this.aendere(tu(this.S, id, a, { rnd: this.rnd, host: this.leitet(id) }));
      return { ok: true };
    } catch (e) {
      return { ok: false, grund: e.message };
    }
  }

  // Wunsch eines anderen Handys. Jeder Wunsch hat eine steigende Nummer und wirkt höchstens einmal.
  wunsch(id, { nr, a }) {
    if (!Number.isSafeInteger(nr)) return;
    this.fehltSeit.delete(id);
    const alt = this.letzte[id];
    if (alt && nr <= alt.nr) { if (nr === alt.nr) this.schicke(id, { m: 'antwort', nr, ...alt.r }); return; }
    this.letzte[id] = { nr, r: { ok: true } };
    const r = this.fuehreAus(id, a);
    this.letzte[id] = { nr, r };
    this.schicke(id, { m: 'antwort', nr, ...r });
  }

  takt() {
    const jetzt = Date.now();
    const seit = jetzt - this.getaktet;
    this.getaktet = jetzt;
    if (this.allein()) {
      // Vermutlich fehlt nur diesem Handy das Netz: niemanden abmelden, Uhr anhalten, bis wieder jemand da ist.
      this.fehltSeit.clear();
      if (this.endet) { this.endet += seit; this.angehalten = true; }
      this.pulse(jetzt);
      return;
    }
    if (this.angehalten) { this.angehalten = false; this.veroeffentliche(); }
    let S = this.S;
    for (const { id } of S.players) {
      if (id === this.me || this.room.isOnline(id)) {
        this.fehltSeit.delete(id);
        S = weg(S, id, false, { rnd: this.rnd });
        continue;
      }
      if (!this.fehltSeit.has(id)) this.fehltSeit.set(id, jetzt);
      if (jetzt - this.fehltSeit.get(id) >= this.z.weg) S = weg(S, id, true, { rnd: this.rnd });
    }
    this.aendere(S);
    if (this.endet && this.S.phase === 'legen' && jetzt > this.endet + this.z.gnade) this.fuehreAus(this.me, { t: 'ohne' });
    this.pulse(jetzt);
  }

  pulse(jetzt) { if (jetzt - this.gepulst >= this.z.puls) { this.gepulst = jetzt; this.alle(this.kopf('puls')); } }
}
