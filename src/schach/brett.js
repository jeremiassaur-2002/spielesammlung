// Schach: das Brett. Stellung mit Hinziehen und Zurücknehmen, alle erlaubten Züge, Schreibweise. Regeln (rules.js) und
// Computer (denker.js) benutzen dasselbe Brett. Ohne Oberfläche, ohne Netz.
//
// Felder stehen auf einem 16er-Raster (a1 = 0, h1 = 7, a2 = 16 … h8 = 119): Wer rechts oder links hinausläuft, trifft ein
// Feld mit gesetztem Bit 0x88. Ein Zug ist eine Zahl: von | nach << 7 | Umwandlung << 14 | Art << 17 | geschlagen << 20 |
// Figur << 23. Nach außen heißt er „e2e4“ oder „e7e8d“.
import { WERT_M, WERT_E, MASSE } from './werte.js';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const WEISS = 0; export const SCHWARZ = 8;
export const BAUER = 1; export const SPRINGER = 2; export const LAEUFER = 3; export const TURM = 4; export const DAME = 5; export const KOENIG = 6;
const FEN_ZEICHEN = ' pnbrqk';
const KURZ = ' bsltdk'; // in Zugnamen
const LANG = '  SLTDK'; // in der Schreibweise für Menschen
const NORMAL = 0; const DOPPELT = 1; const EN_PASSANT = 2; const ROCHADE = 3;

export const vonOf = (m) => m & 127;
export const nachOf = (m) => (m >> 7) & 127;
export const umOf = (m) => (m >> 14) & 7;
export const artOf = (m) => (m >> 17) & 7;
export const beuteOf = (m) => (m >> 20) & 7;
export const figurOf = (m) => (m >> 23) & 7;
export const istRochade = (m) => artOf(m) === ROCHADE;
export const istEnPassant = (m) => artOf(m) === EN_PASSANT;
const pack = (von, nach, um, art, beute, figur) => von | (nach << 7) | (um << 14) | (art << 17) | (beute << 20) | (figur << 23);

export const feldName = (f) => 'abcdefgh'[f & 7] + ((f >> 4) + 1);
export const feldNr = (n) => (n.length === 2 ? 'abcdefgh'.indexOf(n[0]) + (n.charCodeAt(1) - 49) * 16 : -1);

const SPRUNG = [33, 31, 18, 14, -33, -31, -18, -14];
const GERADE = [16, 1, -16, -1]; const SCHRAEG = [17, 15, -17, -15]; const ALLE = [...GERADE, ...SCHRAEG];

// Rochaderechte: 1 und 2 Weiß kurz und lang, 4 und 8 Schwarz. Was ein Zug von oder auf ein Feld davon übrig lässt:
const BLEIBT = new Uint8Array(128).fill(15);
[[0, 2], [7, 1], [4, 3], [112, 8], [119, 4], [116, 12]].forEach(([f, weg]) => { BLEIBT[f] = 15 - weg; });

// Zufallszahlen für die Schlüssel, immer dieselben
let saat = 20261224;
const zufall = () => { saat = (saat + 0x6d2b79f5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; };
const zahlen = (n) => Int32Array.from({ length: n }, zufall);
const Z1 = zahlen(16 * 128); const Z2 = zahlen(16 * 128); const R1 = zahlen(16); const R2 = zahlen(16); const E1 = zahlen(128); const E2 = zahlen(128);
const DRAN1 = zufall(); const DRAN2 = zufall();

export class Stellung {
  constructor(fen = START) {
    this.b = new Int8Array(128);
    this.koenig = new Int16Array(16).fill(-1); // [WEISS], [SCHWARZ]
    this.k1 = 0; this.k2 = 0; this.mg = 0; this.eg = 0; this.masse = 0; // Bewertung aus Sicht von Weiß, siehe werte.js
    this.n = 0;
    this.platz(256);
    const [brett, dran, recht, ep, halb, voll] = fen.split(' ');
    brett.split('/').forEach((reihe, r) => {
      let f = (7 - r) * 16;
      for (const z of reihe) {
        if (z >= '1' && z <= '8') { f += Number(z); continue; }
        this.setz(f, FEN_ZEICHEN.indexOf(z.toLowerCase()) | (z === z.toLowerCase() ? SCHWARZ : WEISS));
        f++;
      }
    });
    this.dran = dran === 'b' ? SCHWARZ : WEISS;
    this.recht = ['K', 'Q', 'k', 'q'].reduce((x, z, i) => x | (recht.includes(z) ? 1 << i : 0), 0);
    this.halb = Number(halb) || 0; this.voll = Number(voll) || 1;
    this.ep = ep && ep !== '-' ? this.epFeld(feldNr(ep), this.dran) : -1;
    if (this.dran) { this.k1 ^= DRAN1; this.k2 ^= DRAN2; }
    this.k1 ^= R1[this.recht]; this.k2 ^= R2[this.recht];
    if (this.ep >= 0) { this.k1 ^= E1[this.ep]; this.k2 ^= E2[this.ep]; }
  }
  // Speicher für zurückgenommene Züge
  platz(groesse) {
    for (const [k, Art] of [['uZug', Int32Array], ['uK1', Int32Array], ['uK2', Int32Array], ['uMg', Int32Array], ['uEg', Int32Array], ['uRecht', Int8Array], ['uEp', Int16Array], ['uHalb', Int32Array]]) {
      const neu = new Art(groesse); if (this[k]) neu.set(this[k]); this[k] = neu;
    }
  }
  setz(f, p) { this.b[f] = p; this.k1 ^= Z1[p * 128 + f]; this.k2 ^= Z2[p * 128 + f]; this.mg += WERT_M[p * 128 + f]; this.eg += WERT_E[p * 128 + f]; this.masse += MASSE[p & 7]; if ((p & 7) === KOENIG) this.koenig[p & 8] = f; }
  nimm(f) { const p = this.b[f]; this.b[f] = 0; this.k1 ^= Z1[p * 128 + f]; this.k2 ^= Z2[p * 128 + f]; this.mg -= WERT_M[p * 128 + f]; this.eg -= WERT_E[p * 128 + f]; this.masse -= MASSE[p & 7]; }
  // En passant merkt sich die Stellung nur, wenn ein Bauer von dran danebensteht.
  epFeld(f, dran) {
    const zurueck = dran === WEISS ? -16 : 16; const bauer = BAUER | dran; const { b } = this;
    return (!((f + zurueck - 1) & 0x88) && b[f + zurueck - 1] === bauer) || (!((f + zurueck + 1) & 0x88) && b[f + zurueck + 1] === bauer) ? f : -1;
  }

  fen() {
    const reihen = [];
    for (let r = 7; r >= 0; r--) {
      let t = ''; let leer = 0;
      for (let l = 0; l < 8; l++) {
        const p = this.b[r * 16 + l];
        if (!p) { leer++; continue; }
        if (leer) { t += leer; leer = 0; }
        t += p & 8 ? FEN_ZEICHEN[p & 7] : FEN_ZEICHEN[p].toUpperCase();
      }
      reihen.push(t + (leer || ''));
    }
    const recht = [...'KQkq'].filter((_, i) => this.recht & (1 << i)).join('') || '-';
    return `${reihen.join('/')} ${this.dran ? 'b' : 'w'} ${recht} ${this.ep >= 0 ? feldName(this.ep) : '-'} ${this.halb} ${this.voll}`;
  }

  // Steht das Feld f unter Angriff von farbe?
  bedroht(f, farbe) {
    const { b } = this;
    const v = farbe === WEISS ? -16 : 16; // von dort schlägt ein Bauer
    if (!((f + v - 1) & 0x88) && b[f + v - 1] === (BAUER | farbe)) return true;
    if (!((f + v + 1) & 0x88) && b[f + v + 1] === (BAUER | farbe)) return true;
    for (let i = 0; i < 8; i++) { const t = f + SPRUNG[i]; if (!(t & 0x88) && b[t] === (SPRINGER | farbe)) return true; }
    for (let i = 0; i < 8; i++) {
      const d = ALLE[i]; let t = f + d;
      if (t & 0x88) continue;
      if (b[t] === (KOENIG | farbe)) return true;
      while (!(t & 0x88)) {
        const p = b[t];
        if (p) { if ((p & 8) === farbe) { const a = p & 7; if (a === DAME || a === (i < 4 ? TURM : LAEUFER)) return true; } break; }
        t += d;
      }
    }
    return false;
  }
  schach(farbe = this.dran) { return this.bedroht(this.koenig[farbe], farbe ^ 8); }

  // Alle Züge, ohne zu prüfen, ob der eigene König danach im Schach steht. laut: nur Schlagen und Umwandeln in eine Dame.
  zuege(liste, laut = false) {
    const { b, dran } = this; let n = 0;
    const vor = dran === WEISS ? 16 : -16; const start = dran === WEISS ? 1 : 6; const letzte = dran === WEISS ? 7 : 0;
    const bauer = (von, nach, art, beute) => {
      if (nach >> 4 === letzte) for (let um = DAME; um >= (laut ? DAME : SPRINGER); um--) liste[n++] = pack(von, nach, um, NORMAL, beute, BAUER);
      else liste[n++] = pack(von, nach, 0, art, beute, BAUER);
    };
    for (let f = 0; f < 120; f++) {
      if (f & 0x88) { f += 7; continue; }
      const p = b[f];
      if (!p || (p & 8) !== dran) continue;
      const a = p & 7;
      if (a === BAUER) {
        if (!b[f + vor]) {
          if (!laut || (f + vor) >> 4 === letzte) bauer(f, f + vor, NORMAL, 0);
          if (!laut && f >> 4 === start && !b[f + 2 * vor]) liste[n++] = pack(f, f + 2 * vor, 0, DOPPELT, 0, BAUER);
        }
        for (let s = -1; s <= 1; s += 2) {
          const t = f + vor + s;
          if (t & 0x88) continue;
          const q = b[t];
          if (q) { if ((q & 8) !== dran) bauer(f, t, NORMAL, q & 7); } else if (t === this.ep) liste[n++] = pack(f, t, 0, EN_PASSANT, BAUER, BAUER);
        }
        continue;
      }
      if (a === SPRINGER || a === KOENIG) {
        const w = a === SPRINGER ? SPRUNG : ALLE;
        for (let i = 0; i < 8; i++) {
          const t = f + w[i];
          if (t & 0x88) continue;
          const q = b[t];
          if (q ? (q & 8) !== dran : !laut) liste[n++] = pack(f, t, 0, NORMAL, q & 7, a);
        }
        continue;
      }
      const ab = a === LAEUFER ? 4 : 0; const bis = a === TURM ? 4 : 8;
      for (let i = ab; i < bis; i++) {
        const d = ALLE[i];
        for (let t = f + d; !(t & 0x88); t += d) {
          const q = b[t];
          if (!q) { if (!laut) liste[n++] = pack(f, t, 0, NORMAL, 0, a); continue; }
          if ((q & 8) !== dran) liste[n++] = pack(f, t, 0, NORMAL, q & 7, a);
          break;
        }
      }
    }
    if (!laut) {
      // Rochade: Recht noch da, Weg frei, König nicht im Schach und nicht über ein bedrohtes Feld. Das Zielfeld prüft legal().
      const mein = dran === WEISS ? this.recht & 3 : this.recht >> 2;
      const k = dran === WEISS ? 4 : 116; const er = dran ^ 8;
      if (mein && !this.bedroht(k, er)) {
        if (mein & 1 && !b[k + 1] && !b[k + 2] && !this.bedroht(k + 1, er)) liste[n++] = pack(k, k + 2, 0, ROCHADE, 0, KOENIG);
        if (mein & 2 && !b[k - 1] && !b[k - 2] && !b[k - 3] && !this.bedroht(k - 1, er)) liste[n++] = pack(k, k - 2, 0, ROCHADE, 0, KOENIG);
      }
    }
    return n;
  }

  // Führt den Zug aus. false: Der eigene König stünde im Schach (der Zug ist trotzdem ausgeführt und muss zurückgenommen werden).
  zieh(m) {
    const n = this.n++;
    if (n === this.uZug.length) this.platz(n * 2);
    this.uZug[n] = m; this.uK1[n] = this.k1; this.uK2[n] = this.k2; this.uMg[n] = this.mg; this.uEg[n] = this.eg; this.uRecht[n] = this.recht; this.uEp[n] = this.ep; this.uHalb[n] = this.halb;
    const von = m & 127; const nach = (m >> 7) & 127; const um = (m >> 14) & 7; const art = (m >> 17) & 7; const { dran } = this;
    const p = this.b[von];
    if (this.ep >= 0) { this.k1 ^= E1[this.ep]; this.k2 ^= E2[this.ep]; this.ep = -1; }
    this.halb = (p & 7) === BAUER || (m >> 20) & 7 ? 0 : this.halb + 1;
    if (art === EN_PASSANT) this.nimm(nach + (dran === WEISS ? -16 : 16)); else if (this.b[nach]) this.nimm(nach);
    this.nimm(von);
    this.setz(nach, um ? um | dran : p);
    if (art === ROCHADE) { const turm = nach > von ? von + 3 : von - 4; this.nimm(turm); this.setz((von + nach) >> 1, TURM | dran); }
    const recht = this.recht & BLEIBT[von] & BLEIBT[nach];
    if (recht !== this.recht) { this.k1 ^= R1[this.recht] ^ R1[recht]; this.k2 ^= R2[this.recht] ^ R2[recht]; this.recht = recht; }
    this.dran = dran ^ 8; this.k1 ^= DRAN1; this.k2 ^= DRAN2;
    if (art === DOPPELT) { const e = this.epFeld((von + nach) >> 1, this.dran); if (e >= 0) { this.ep = e; this.k1 ^= E1[e]; this.k2 ^= E2[e]; } }
    if (dran === SCHWARZ) this.voll++;
    return !this.bedroht(this.koenig[dran], this.dran);
  }
  zurueck() {
    const n = --this.n; const m = this.uZug[n]; const { b } = this;
    const von = m & 127; const nach = (m >> 7) & 127; const um = (m >> 14) & 7; const art = (m >> 17) & 7; const beute = (m >> 20) & 7;
    this.dran ^= 8; const { dran } = this;
    if (dran === SCHWARZ) this.voll--;
    const p = um ? BAUER | dran : b[nach];
    b[von] = p; b[nach] = 0;
    if (um) this.masse += MASSE[BAUER] - MASSE[um];
    if ((p & 7) === KOENIG) this.koenig[dran] = von;
    if (beute) { b[art === EN_PASSANT ? nach + (dran === WEISS ? -16 : 16) : nach] = beute | (dran ^ 8); this.masse += MASSE[beute]; }
    if (art === ROCHADE) { b[(von + nach) >> 1] = 0; b[nach > von ? von + 3 : von - 4] = TURM | dran; }
    this.k1 = this.uK1[n]; this.k2 = this.uK2[n]; this.mg = this.uMg[n]; this.eg = this.uEg[n]; this.recht = this.uRecht[n]; this.ep = this.uEp[n]; this.halb = this.uHalb[n];
  }
  // Aussetzen, nur für den Computer: Wie gut steht der andere, wenn ich gar nichts tue?
  passe() {
    const n = this.n++;
    if (n === this.uZug.length) this.platz(n * 2);
    this.uZug[n] = 0; this.uK1[n] = this.k1; this.uK2[n] = this.k2; this.uEp[n] = this.ep; this.uHalb[n] = this.halb;
    if (this.ep >= 0) { this.k1 ^= E1[this.ep]; this.k2 ^= E2[this.ep]; this.ep = -1; }
    this.dran ^= 8; this.k1 ^= DRAN1; this.k2 ^= DRAN2; this.halb = 0;
  }
  passeZurueck() { const n = --this.n; this.dran ^= 8; this.k1 = this.uK1[n]; this.k2 = this.uK2[n]; this.ep = this.uEp[n]; this.halb = this.uHalb[n]; }
  // Zurück bis zu diesem Stand, wenn eine Suche mittendrin aufgehört hat
  zurueckBis(n) { while (this.n > n) if (this.uZug[this.n - 1]) this.zurueck(); else this.passeZurueck(); }

  // ---------- Für Regeln und Anzeige ----------
  legal() {
    const liste = []; const n = this.zuege(liste); const gut = [];
    for (let i = 0; i < n; i++) { if (this.zieh(liste[i])) gut.push(liste[i]); this.zurueck(); }
    return gut;
  }
  name(m) { return feldName(vonOf(m)) + feldName(nachOf(m)) + (umOf(m) ? KURZ[umOf(m)] : ''); }
  // Der erlaubte Zug zu einem Namen, 0 wenn es ihn nicht gibt.
  finde(name) { return this.legal().find((m) => this.name(m) === name) || 0; }
  // Schreibweise für Menschen: Sf3, exd5, 0-0, e8D+, Dh4#
  san(m) {
    const f = figurOf(m); const von = vonOf(m); const nach = nachOf(m); const schlag = beuteOf(m) ? 'x' : '';
    let t;
    if (istRochade(m)) t = nach > von ? '0-0' : '0-0-0';
    else if (f === BAUER) t = (schlag ? 'abcdefgh'[von & 7] + schlag : '') + feldName(nach) + (umOf(m) ? LANG[umOf(m)] : '');
    else {
      const andere = this.legal().filter((x) => figurOf(x) === f && nachOf(x) === nach && vonOf(x) !== von).map(vonOf);
      const name = feldName(von);
      const zusatz = !andere.length ? '' : !andere.some((x) => (x & 7) === (von & 7)) ? name[0] : !andere.some((x) => x >> 4 === von >> 4) ? name[1] : name;
      t = LANG[f] + zusatz + schlag + feldName(nach);
    }
    this.zieh(m);
    const s = this.schach(); const ende = s && !this.legal().length;
    this.zurueck();
    return t + (ende ? '#' : s ? '+' : '');
  }
  // Wer hat was? Läufer nach Feldfarbe getrennt.
  zaehl(farbe) {
    const z = { [BAUER]: 0, [SPRINGER]: 0, [LAEUFER]: 0, [TURM]: 0, [DAME]: 0, hell: 0, dunkel: 0 };
    for (let f = 0; f < 120; f++) {
      if (f & 0x88) { f += 7; continue; }
      const p = this.b[f];
      if (!p || (p & 8) !== farbe || (p & 7) === KOENIG) continue;
      z[p & 7]++;
      if ((p & 7) === LAEUFER) z[((f & 7) + (f >> 4)) % 2 ? 'hell' : 'dunkel']++;
    }
    return z;
  }
  // Gibt es überhaupt eine Zugfolge, mit der farbe mattsetzt? (Der andere darf dabei auch schlecht spielen.)
  kannMatt(farbe) {
    const a = this.zaehl(farbe); const x = this.zaehl(farbe ^ 8);
    if (a[BAUER] || a[TURM] || a[DAME]) return true;
    // Springer allein: Der andere muss sich mit eigenen Figuren einsperren können, mit einer Dame geht das nicht.
    if (a[SPRINGER]) return a[SPRINGER] + a[LAEUFER] > 1 || !!(x[BAUER] || x[SPRINGER] || x[LAEUFER] || x[TURM]);
    if (!a[LAEUFER]) return false;
    return !!(a.hell && a.dunkel) || !!(x[BAUER] || x[SPRINGER]) || !!(a.hell ? x.dunkel : x.hell);
  }
  totesMaterial() { return !this.kannMatt(WEISS) && !this.kannMatt(SCHWARZ); }
  // Zwei Stellungen sind gleich, wenn dieselben Figuren gleich stehen, derselbe dran ist und dieselben Züge möglich sind.
  schluessel() {
    const t = this.fen().split(' ').slice(0, 3).join(' ');
    return this.ep >= 0 && this.legal().some((m) => artOf(m) === EN_PASSANT) ? `${t} ${feldName(this.ep)}` : t;
  }
}
