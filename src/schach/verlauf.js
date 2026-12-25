// Schach: Der Verlauf einer Partie. Gespeichert und verschickt werden nur die Zugnamen („e2e4“), alles andere folgt daraus:
// Stellung, Schreibweise, Wiederholungen und ob die Partie zu Ende ist.
import { Stellung, WEISS, SCHWARZ } from './brett.js';

export const ZUGNAME = /^[a-h][1-8][a-h][1-8][dtls]?$/;
const RUHIG = 100; // so viele Halbzüge ohne Bauernzug und Schlagen, also 50 Züge von jedem

export class Verlauf {
  constructor() { this.p = new Stellung(); this.zuege = []; this.sans = []; this.zahlen = []; this.keys = [this.p.schluessel()]; }
  // Bringt den Verlauf auf diese Zugliste. Der gemeinsame Anfang bleibt stehen. false: Ein Zug darin ist nicht erlaubt.
  folge(zuege) {
    let gleich = 0;
    while (gleich < zuege.length && gleich < this.zuege.length && zuege[gleich] === this.zuege[gleich]) gleich++;
    while (this.zuege.length > gleich) { this.p.zurueck(); this.zuege.pop(); this.sans.pop(); this.zahlen.pop(); this.keys.pop(); }
    for (let i = gleich; i < zuege.length; i++) if (!this.weiter(zuege[i])) return false;
    return true;
  }
  weiter(name) {
    const m = typeof name === 'string' && ZUGNAME.test(name) ? this.p.finde(name) : 0;
    if (!m) return false;
    this.sans.push(this.p.san(m));
    this.p.zieh(m);
    this.zuege.push(name); this.zahlen.push(m); this.keys.push(this.p.schluessel());
    return true;
  }
  get dran() { return this.p.dran; }
  get letzter() { return this.zahlen[this.zahlen.length - 1] || 0; }
  // Wie oft stand die jetzige Stellung schon da?
  get wieOft() { const k = this.keys[this.keys.length - 1]; return this.keys.filter((x) => x === k).length; }
  // null: Es geht weiter. Sonst { art, sieger: WEISS, SCHWARZ oder null }.
  ende() {
    const { p } = this;
    if (!p.legal().length) return p.schach() ? { art: 'matt', sieger: p.dran === WEISS ? SCHWARZ : WEISS } : { art: 'patt', sieger: null };
    if (p.totesMaterial()) return { art: 'material', sieger: null };
    if (this.wieOft >= 3) return { art: 'dreimal', sieger: null };
    if (p.halb >= RUHIG) return { art: 'fuenfzig', sieger: null };
    return null;
  }
}
