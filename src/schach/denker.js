// Schach: der Computer in drei Stufen. Leicht sieht nur den eigenen Zug und verschätzt sich, Mittel auch die Antwort darauf,
// Schwer rechnet so tief, wie die Bedenkzeit reicht. Er weiß nicht mehr als ein Mensch, alles liegt offen.
//
// Alpha-Beta-Suche. Damit der Browser dabei nicht hängt, läuft sie in Häppchen: Weit oben im Baum ist sie ein Generator
// (tief), der zwischendurch anhalten kann, die kurzen Stücke unten (flach, ruhe) laufen am Stück.
import { WEISS, BAUER, SPRINGER, LAEUFER, TURM, DAME, KOENIG } from './brett.js';
import { Verlauf } from './verlauf.js';
import { VOLL } from './werte.js';
import { ausDemBuch } from './buch.js';

export const DENKZEIT = 1200;
const HAPPEN = 9; // ms am Stück
const MATT = 30000; const SICHER = MATT - 500; // ab SICHER ist ein Matt gefunden
const EXAKT = 1; const UNTEN = 2; const OBEN = 3;
const MAX_TIEFE = 40;
const SPRUNG = [33, 31, 18, 14, -33, -31, -18, -14]; const RICHTUNG = [16, 1, -16, -1, 17, 15, -17, -15];
const WERT = [0, 100, 325, 340, 500, 985, 5000];
const FREI_M = [0, 4, 8, 16, 32, 56, 90, 0]; const FREI_E = [0, 8, 16, 34, 62, 104, 160, 0]; // Freibauer nach Reihe
const NAH = Int8Array.from({ length: 128 }, (_, f) => Math.min(f & 7, 7 - (f & 7), (f >> 4) & 7, 7 - ((f >> 4) & 7))); // 0 Rand bis 3 Mitte

// Merktabelle: schon gerechnete Stellungen
const PLATZ = 1 << 18;
let tafel = null;
const neueTafel = () => { if (!tafel) tafel = { k1: new Int32Array(PLATZ), k2: new Int32Array(PLATZ), wert: new Int16Array(PLATZ), zug: new Int32Array(PLATZ), art: new Uint8Array(PLATZ) }; else tafel.art.fill(0); return tafel; };

export class Suche {
  constructor(p) {
    this.p = p; this.anfang = p.n; this.t = neueTafel(); this.knoten = 0; this.frist = Infinity;
    this.listen = Array.from({ length: 96 }, () => new Int32Array(256));
    this.rang = Array.from({ length: 96 }, () => new Int32Array(256));
    this.killer = new Int32Array(96 * 2); this.gut = new Int32Array(16 * 128);
    this.bw = new Int8Array(10); this.bs = new Int8Array(10); this.wvorn = new Int8Array(10); this.shinten = new Int8Array(10); this.whinten = new Int8Array(10); this.svorn = new Int8Array(10);
    this.bauern = new Int16Array(16);
  }

  // Eine angehaltene Suche hat noch Züge auf dem Brett.
  raeumAuf() { this.p.zurueckBis(this.anfang); return this; }

  // ---------- Schätzung aus Sicht dessen, der dran ist ----------
  wert() {
    const { p, bw, bs, whinten, svorn } = this; const { b } = p;
    let mg = p.mg; let eg = p.eg;
    bw.fill(0); bs.fill(0); whinten.fill(9); svorn.fill(-1); // je Linie: Zahl der Bauern, hinterster weißer, hinterster schwarzer
    let nb = 0; let lw = 0; let ls = 0; let tuerme = 0; let kraftW = 0; let kraftS = 0;
    for (let f = 0; f < 120; f++) {
      if (f & 0x88) { f += 7; continue; }
      const q = b[f];
      if (!q) continue;
      const a = q & 7; const w = q < 8; const z = w ? 1 : -1;
      if (a === BAUER) {
        const l = (f & 7) + 1; const r = f >> 4;
        if (w) { bw[l]++; if (r < whinten[l]) whinten[l] = r; } else { bs[l]++; if (r > svorn[l]) svorn[l] = r; }
        this.bauern[nb++] = f;
        continue;
      }
      if (a === KOENIG) continue;
      if (w) kraftW += WERT[a]; else kraftS += WERT[a];
      // Beweglichkeit
      let n = 0;
      if (a === SPRINGER) { for (let i = 0; i < 8; i++) { const t = f + SPRUNG[i]; if (!(t & 0x88) && (!b[t] || (b[t] < 8) !== w)) n++; } mg += z * (n * 4 - 16); eg += z * (n * 3 - 12); continue; }
      const ab = a === LAEUFER ? 4 : 0; const bis = a === TURM ? 4 : 8;
      for (let i = ab; i < bis; i++) for (let t = f + RICHTUNG[i]; !(t & 0x88); t += RICHTUNG[i]) { const x = b[t]; if (!x) { n++; continue; } if ((x < 8) !== w) n++; break; }
      if (a === LAEUFER) { mg += z * (n * 4 - 24); eg += z * (n * 4 - 24); if (w) lw++; else ls++; } else if (a === TURM) { mg += z * (n * 2 - 14); eg += z * (n * 4 - 28); tuerme++; } else { mg += z * (n - 14); eg += z * (n * 2 - 28); }
    }
    if (lw > 1) { mg += 24; eg += 42; } if (ls > 1) { mg -= 24; eg -= 42; }
    for (let i = 0; i < nb; i++) {
      const f = this.bauern[i]; const l = (f & 7) + 1; const r = f >> 4;
      if (b[f] < 8) {
        if (!bw[l - 1] && !bw[l + 1]) { mg -= 13; eg -= 15; }
        if (bw[l] > 1) { mg -= 6; eg -= 12; }
        if (svorn[l] < r + 1 && svorn[l - 1] < r + 1 && svorn[l + 1] < r + 1) { mg += FREI_M[r]; eg += FREI_E[r]; }
      } else {
        if (!bs[l - 1] && !bs[l + 1]) { mg += 13; eg += 15; }
        if (bs[l] > 1) { mg += 6; eg += 12; }
        if (whinten[l] > r - 1 && whinten[l - 1] > r - 1 && whinten[l + 1] > r - 1) { mg -= FREI_M[7 - r]; eg -= FREI_E[7 - r]; }
      }
    }
    if (tuerme) for (let f = 0; f < 120; f++) {
      if (f & 0x88) { f += 7; continue; }
      if ((b[f] & 7) !== TURM) continue;
      const l = (f & 7) + 1;
      if (b[f] < 8) { if (!bw[l]) mg += bs[l] ? 12 : 26; } else if (!bs[l]) mg -= bw[l] ? 12 : 26;
    }
    // Bauern vor dem König
    const kw = p.koenig[0]; const ks = p.koenig[8];
    const loch = (k, eigene, andere) => { let v = 0; for (let l = (k & 7); l <= (k & 7) + 2; l++) { if (l < 1 || l > 8) continue; if (!eigene[l]) v += andere[l] ? 16 : 26; } return v; };
    if (p.masse > 8) { mg -= loch(kw, bw, bs); mg += loch(ks, bs, bw); }
    let v = Math.round((mg * Math.min(p.masse, VOLL) + eg * Math.max(0, VOLL - p.masse)) / VOLL);
    // Endspiel mit klarem Vorteil: den anderen König an den Rand drängen und mit dem eigenen herankommen
    const plus = kraftW - kraftS;
    if (nb < 3 && Math.abs(plus) >= 400) {
      const opfer = plus > 0 ? ks : kw; const abstand = Math.max(Math.abs((kw & 7) - (ks & 7)), Math.abs((kw >> 4) - (ks >> 4))) + Math.abs((kw & 7) - (ks & 7)) + Math.abs((kw >> 4) - (ks >> 4));
      v += Math.sign(plus) * ((3 - NAH[opfer]) * 30 + (21 - abstand) * 6);
    } else if (!nb && Math.abs(plus) < 400) v = Math.round(v / 4); // reicht ohne Bauern meist nicht zum Matt
    return p.dran === WEISS ? v + 8 : 8 - v;
  }

  // ---------- Reihenfolge: Was viel verspricht, zuerst ----------
  ordne(ply, n, erster) {
    const liste = this.listen[ply]; const rang = this.rang[ply]; const { p } = this;
    for (let i = 0; i < n; i++) {
      const m = liste[i]; const beute = (m >> 20) & 7; const um = (m >> 14) & 7;
      if (m === erster) rang[i] = 1e9;
      else if (beute || um) {
        const figur = (m >> 23) & 7;
        const schlecht = beute && !um && WERT[figur] > WERT[beute] + 50 && p.bedroht((m >> 7) & 127, p.dran ^ 8);
        rang[i] = (schlecht ? -1e8 : 1e8) + WERT[beute] * 16 + (um === DAME ? 9000 : 0) - figur;
      } else rang[i] = m === this.killer[ply * 2] ? 9e7 : m === this.killer[ply * 2 + 1] ? 8e7 : this.gut[(p.b[m & 127] << 7) | ((m >> 7) & 127)];
    }
  }
  naechster(ply, i, n) {
    const liste = this.listen[ply]; const rang = this.rang[ply]; let k = i;
    for (let j = i + 1; j < n; j++) if (rang[j] > rang[k]) k = j;
    if (k !== i) { const m = liste[k]; liste[k] = liste[i]; liste[i] = m; const r = rang[k]; rang[k] = rang[i]; rang[i] = r; }
    return liste[i];
  }
  merkeGut(m, ply, tiefe) {
    if ((m >> 20) & 7 || (m >> 14) & 7) return;
    if (this.killer[ply * 2] !== m) { this.killer[ply * 2 + 1] = this.killer[ply * 2]; this.killer[ply * 2] = m; }
    const k = (this.p.b[m & 127] << 7) | ((m >> 7) & 127);
    this.gut[k] = Math.min(6e7, this.gut[k] + tiefe * tiefe);
  }
  // Stand diese Stellung in dieser Partie schon einmal da, oder zieht sich das Spiel zu lange hin?
  remis() {
    const { p } = this;
    if (p.halb >= 100) return true;
    for (let i = p.n - 4, ende = Math.max(0, p.n - p.halb); i >= ende; i -= 2) if (p.uK1[i] === p.k1 && p.uK2[i] === p.k2) return true;
    return false;
  }

  // ---------- Merktabelle ----------
  schau(tiefe, ply, alpha, beta) { // Wert, oder null; der gemerkte Zug steht danach in this.tipp
    const { p, t } = this; const i = p.k1 & (PLATZ - 1);
    this.tipp = 0;
    if (!t.art[i] || t.k1[i] !== p.k1 || t.k2[i] !== p.k2) return null;
    this.tipp = t.zug[i];
    if ((t.art[i] >> 2) < tiefe) return null;
    let v = t.wert[i]; const art = t.art[i] & 3;
    if (v > SICHER) v -= ply; else if (v < -SICHER) v += ply;
    return art === EXAKT || (art === UNTEN ? v >= beta : v <= alpha) ? v : null;
  }
  merke(tiefe, ply, v, zug, alpha, beta) {
    const { p, t } = this; const i = p.k1 & (PLATZ - 1);
    t.k1[i] = p.k1; t.k2[i] = p.k2; t.zug[i] = zug;
    t.wert[i] = v > SICHER ? v + ply : v < -SICHER ? v - ply : v;
    t.art[i] = (Math.max(0, tiefe) << 2) | (v >= beta ? UNTEN : v <= alpha ? OBEN : EXAKT);
  }

  // ---------- Suche ----------
  // Nur noch Schlagen und Umwandeln, bis es ruhig ist. Sonst hielte er einen gedeckten Bauern für ein Geschenk.
  ruhe(ply, alpha, beta) {
    this.knoten++;
    let best = this.wert();
    if (best >= beta || ply >= 90) return best;
    const start = best;
    if (best > alpha) alpha = best;
    const { p } = this; const liste = this.listen[ply]; const n = p.zuege(liste, true);
    this.ordne(ply, n, 0);
    for (let i = 0; i < n; i++) {
      const m = this.naechster(ply, i, n);
      if (this.rang[ply][i] < 0) break; // Tausch, der Material verliert
      if (start + WERT[(m >> 20) & 7] + ((m >> 14) & 7 ? 900 : 0) + 180 < alpha) continue;
      const ok = p.zieh(m);
      const v = ok ? -this.ruhe(ply + 1, -beta, -alpha) : 0;
      p.zurueck();
      if (!ok) continue;
      if (v > best) { best = v; if (v > alpha) { alpha = v; if (v >= beta) break; } }
    }
    return best;
  }

  flach(tiefe, ply, alpha, beta) {
    const { p } = this;
    if (this.remis()) return 0;
    const inNot = p.schach();
    if (inNot && ply < 60) tiefe++;
    if (tiefe <= 0) return this.ruhe(ply, alpha, beta);
    this.knoten++;
    const g = this.schau(tiefe, ply, alpha, beta);
    if (g !== null) return g;
    const erster = this.tipp;
    let satt = false;
    if (!inNot && Math.abs(beta) < SICHER) {
      const jetzt = this.wert();
      if (jetzt - 130 * tiefe >= beta) return jetzt;
      satt = tiefe === 1 && jetzt + 140 <= alpha; // Ruhige Züge holen das nicht mehr auf
    }
    const n = p.zuege(this.listen[ply]);
    this.ordne(ply, n, erster);
    const alt = alpha; let best = -MATT; let bester = 0; let geht = 0;
    for (let i = 0; i < n; i++) {
      const m = this.naechster(ply, i, n);
      const ok = p.zieh(m);
      if (!ok) { p.zurueck(); continue; }
      geht++;
      if (satt && geht > 1 && !((m >> 20) & 7) && !((m >> 14) & 7) && !p.schach()) { p.zurueck(); if (best < alpha - 1) best = Math.max(best, alt - 1); continue; }
      let v;
      if (geht === 1) v = -this.flach(tiefe - 1, ply + 1, -beta, -alpha);
      else { v = -this.flach(tiefe - 1, ply + 1, -alpha - 1, -alpha); if (v > alpha && v < beta) v = -this.flach(tiefe - 1, ply + 1, -beta, -alpha); }
      p.zurueck();
      if (v > best) { best = v; bester = m; if (v > alpha) { alpha = v; if (v >= beta) { this.merkeGut(m, ply, tiefe); break; } } }
    }
    if (!geht) return inNot ? ply - MATT : 0;
    this.merke(tiefe, ply, best, bester, alt, beta);
    return best;
  }

  * tief(tiefe, ply, alpha, beta, passen = true) {
    const { p } = this;
    if (this.remis()) return 0;
    const inNot = p.schach();
    if (inNot && ply < 60) tiefe++;
    if (tiefe < 2 || ply >= 60) return this.flach(inNot && ply < 60 ? tiefe - 1 : Math.min(tiefe, 2), ply, alpha, beta);
    this.knoten++;
    if (performance.now() >= this.frist) yield;
    const g = this.schau(tiefe, ply, alpha, beta);
    if (g !== null) return g;
    let erster = this.tipp;
    // Steht er so gut, dass selbst Aussetzen reicht, lohnt das genaue Rechnen nicht. (Nicht im Bauernendspiel: Zugzwang.)
    if (passen && !inNot && beta - alpha === 1 && Math.abs(beta) < SICHER && p.masse > 4 && this.wert() >= beta) {
      p.passe();
      const v = -(yield* this.tief(tiefe - 3 - (tiefe > 6 ? 1 : 0), ply + 1, -beta, -beta + 1, false));
      p.passeZurueck();
      if (v >= beta) return v > SICHER ? beta : v;
    }
    if (!erster && tiefe >= 5) { yield* this.tief(tiefe - 3, ply, alpha, beta, false); this.schau(99, ply, alpha, beta); erster = this.tipp; }
    const n = p.zuege(this.listen[ply]);
    this.ordne(ply, n, erster);
    const alt = alpha; let best = -MATT; let bester = 0; let geht = 0;
    for (let i = 0; i < n; i++) {
      const m = this.naechster(ply, i, n); const wild = (m >> 20) & 7 || (m >> 14) & 7 || this.rang[ply][i] > 7e7;
      const ok = p.zieh(m);
      if (!ok) { p.zurueck(); continue; }
      geht++;
      let v;
      if (geht === 1) v = -(yield* this.tief(tiefe - 1, ply + 1, -beta, -alpha));
      else {
        // Spät in der Liste kommt selten etwas Gutes: erst flacher ansehen
        const weniger = geht > 3 && !wild && !inNot && !p.schach() ? (geht > 12 && tiefe > 4 ? 2 : 1) : 0;
        v = -(yield* this.tief(tiefe - 1 - weniger, ply + 1, -alpha - 1, -alpha));
        if (v > alpha && weniger) v = -(yield* this.tief(tiefe - 1, ply + 1, -alpha - 1, -alpha));
        if (v > alpha && v < beta) v = -(yield* this.tief(tiefe - 1, ply + 1, -beta, -alpha));
      }
      p.zurueck();
      if (v > best) { best = v; bester = m; if (v > alpha) { alpha = v; if (v >= beta) { this.merkeGut(m, ply, tiefe); break; } } }
    }
    if (!geht) return inNot ? ply - MATT : 0;
    this.merke(tiefe, ply, best, bester, alt, beta);
    return best;
  }

  // Rechnet Zug für Zug tiefer. this.stand: [{ m, v }], der beste zuerst; v stimmt genau für alle, die höchstens spanne
  // schlechter sind als der beste.
  * vertiefe({ bis = MAX_TIEFE, spanne = 0 } = {}) {
    let liste = this.p.legal().map((m) => ({ m, v: 0 }));
    this.stand = liste; this.tiefe = 0;
    if (!liste.length) return;
    for (let d = 1; d <= bis; d++) {
      let best = -MATT; const fertig = [];
      for (const { m } of liste) {
        this.p.zieh(m);
        let v; const unten = Math.max(-MATT, best - spanne);
        if (!fertig.length || spanne) v = -(yield* this.tief(d - 1, 1, -MATT, -unten + (spanne ? 1 : 0)));
        else { v = -(yield* this.tief(d - 1, 1, -best - 1, -best)); if (v > best) v = -(yield* this.tief(d - 1, 1, -MATT, -best)); }
        this.p.zurueck();
        // Schon mitten in einer Tiefe zählt, was besser ist als der bisher beste.
        const neu = { m, v };
        if (v > best) { best = v; if (fertig.length || d === 1) this.stand = [neu, ...this.stand.filter((x) => x.m !== m)]; }
        fertig.push(neu);
      }
      liste = fertig.map((x, i) => [x, i]).sort(([x, i], [y, j]) => y.v - x.v || i - j).map(([x]) => x);
      this.stand = liste; this.tiefe = d;
      if (liste.length === 1 || Math.abs(best) > SICHER) return;
    }
  }
}

// ---------- Stufen ----------
const PLAN = { leicht: { bis: 1, spanne: 400 }, mittel: { bis: 2, spanne: 120 }, schwer: { bis: MAX_TIEFE, spanne: 0 } };
const BUCH = { leicht: 2, mittel: 6, schwer: 12 }; // so viele Halbzüge weit kennt er Eröffnungen
function waehle(stand, lvl, rnd) {
  if (lvl === 'schwer') return stand[0].m;
  // Leicht übersieht jeden vierten Zug etwas Wichtiges, sonst schätzt er nur ungenau.
  const daneben = lvl === 'mittel' ? 45 : rnd.chance(0.25) ? 330 : 110;
  if (stand[0].v > SICHER && (lvl === 'mittel' || rnd.chance(0.7))) return stand[0].m;
  return stand.map(({ m, v }) => ({ m, v: v + rnd.int(2 * daneben + 1) - daneben })).sort((x, y) => y.v - x.v)[0].m;
}

const pause = () => new Promise((ok) => { setTimeout(ok, 0); });
async function rechne(s, plan, ms, stop) {
  const ende = performance.now() + ms; const lauf = s.vertiefe(plan);
  while (!stop()) {
    s.frist = performance.now() + HAPPEN;
    const { done } = lauf.next();
    if (done || (s.tiefe > 0 && performance.now() > ende)) { s.raeumAuf(); return true; }
    await pause();
  }
  s.raeumAuf();
  return false;
}
const stellung = (zuege) => { const v = new Verlauf(); if (!v.folge(zuege)) throw new Error('Zugliste ungültig'); return v.p; };

// Zug des Computers als Name. rest: Zeit auf seiner Schachuhr in ms. null: abgebrochen.
export async function botZug(zuege, lvl, rnd, { stop = () => false, ms = DENKZEIT, rest = Infinity } = {}) {
  const l = PLAN[lvl] ? lvl : 'mittel';
  if (zuege.length < BUCH[l]) { const z = ausDemBuch(zuege, rnd); if (z) return z; }
  const p = stellung(zuege); const s = new Suche(p);
  if (!await rechne(s, PLAN[l], Math.min(ms, rest / 30), stop)) return null;
  return p.name(waehle(s.stand, l, rnd));
}
// Tipp für einen Menschen: der beste Zug, den die Stufe Schwer in kurzer Zeit findet.
export async function tipp(zuege, { stop = () => false, ms = 700 } = {}) {
  const p = stellung(zuege); const s = new Suche(p);
  return await rechne(s, PLAN.schwer, ms, stop) && s.stand.length ? p.name(s.stand[0].m) : null;
}
// Ohne Pausen, für Tests und kurze Fragen. knoten: ungefähre Obergrenze der Stellungen
export function sofort(p, { bis = 6, spanne = 0, knoten = Infinity } = {}) {
  const s = new Suche(p); const lauf = s.vertiefe({ bis, spanne });
  if (knoten < Infinity) s.frist = 0;
  for (;;) { const { done } = lauf.next(); if (done || (s.knoten > knoten && s.tiefe > 0)) return s.raeumAuf(); }
}
export function botSofort(zuege, lvl, rnd, knoten = 60000) {
  if (zuege.length < BUCH[lvl]) { const z = ausDemBuch(zuege, rnd); if (z) return z; }
  const p = stellung(zuege);
  return p.name(waehle(sofort(p, { ...PLAN[lvl], knoten }).stand, lvl, rnd));
}
// Nimmt der Computer dieses Remis an? Wenn er schlechter steht, oder wenn sich lange nichts tut.
export function nimmtRemis(zuege, farbe) {
  const p = stellung(zuege); const s = sofort(p, { bis: 4, knoten: 15000 });
  const v = (s.stand.length ? s.stand[0].v : 0) * (p.dran === farbe ? 1 : -1);
  return v < -60 || (Math.abs(v) < 40 && (zuege.length >= 80 || p.masse <= 6));
}
