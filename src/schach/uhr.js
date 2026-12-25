// Schach: die Uhr des Spielleiters. Sie zählt nur, solange sein Handy wach ist: Sperrt er den Bildschirm oder lädt er neu,
// steht die Partie still, und niemand verliert dabei Bedenkzeit.
const LUECKE = 3000; // meldet sich das Handy länger nicht, hat es geschlafen
const SICHERN = 2000;

export class Spielzeit {
  // laden() liefert den letzten gesicherten Stand oder null, sichern(ms) legt ihn ab.
  constructor({ laden = () => null, sichern = () => {}, echt = () => Date.now() } = {}) {
    const x = laden();
    this.t = Number.isFinite(x) && x > 0 ? x : 0;
    this.echt = echt; this.sichern = sichern;
    this.zuletzt = echt(); this.gesichert = this.zuletzt;
  }
  jetzt() {
    const e = this.echt(); const d = e - this.zuletzt;
    this.zuletzt = e;
    if (d > 0 && d <= LUECKE) this.t += d;
    if (e - this.gesichert >= SICHERN || e < this.gesichert) { this.gesichert = e; this.sichern(this.t); }
    return this.t;
  }
  starte() { this.takt = setInterval(() => this.jetzt(), 500); return this; }
  stop() { clearInterval(this.takt); }
}

// 9:12, ab der letzten halben Minute mit Zehnteln: 0:08,4
export function zeitText(ms) {
  if (ms < 30000) { const z = Math.ceil(ms / 100); return `0:${String(Math.floor(z / 10)).padStart(2, '0')},${z % 10}`; }
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
