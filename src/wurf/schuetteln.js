// Schütteln erkennen. Vorläufig nur für dieses Spiel: Sobald die gemeinsame Würfeltechnik der Sammlung da ist, ersetzt sie
// diese Datei. Schütteln startet nur den Wurf, das Ergebnis kommt immer vom Spielleiter.
const HARD = 14; // m/s² Änderung zwischen zwei Messungen, die als kräftiger Ruck zählt
const NEED = 4; // so viele Rucke
const SPAN = 900; // in so vielen Millisekunden
const REST = 1200; // danach Pause, damit ein langes Schütteln nur einmal zählt

// Reiner Zähler, ohne Browser testbar: bekommt Beschleunigung und Zeit, sagt, ob gerade geschüttelt wurde.
export function shakeCounter() {
  let last = null; let hits = []; let quiet = 0;
  return (x, y, z, t) => {
    const was = last; last = [x, y, z];
    if (!was || t < quiet) return false;
    if (Math.hypot(x - was[0], y - was[1], z - was[2]) < HARD) return false;
    hits = hits.filter((h) => t - h < SPAN); hits.push(t);
    if (hits.length < NEED) return false;
    hits = []; quiet = t + REST;
    return true;
  };
}

// state: 'nein' (kein Sensor oder abgelehnt), 'fragen' (iPhone will erst einen Tipp), 'warten' (noch keine Messung), 'ja'
export class Shaker {
  constructor(onShake, onState = () => {}) {
    this.onShake = onShake; this.onState = onState;
    const E = typeof window !== 'undefined' ? window.DeviceMotionEvent : undefined;
    const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
    this.state = !E || !touch ? 'nein' : typeof E.requestPermission === 'function' ? 'fragen' : 'warten';
    const count = shakeCounter();
    this.hear = (e) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null || a.x === undefined) return;
      if (this.state !== 'ja') this.set('ja');
      if (count(a.x, a.y, a.z, performance.now())) this.onShake();
    };
    if (this.state === 'warten') this.listen();
  }
  set(s) { this.state = s; this.onState(s); }
  listen() {
    window.addEventListener('devicemotion', this.hear);
    this.timer = setTimeout(() => { if (this.state === 'warten') this.set('nein'); }, 1500);
  }
  // Muss aus einem Tipp heraus kommen, sonst fragt das iPhone nicht.
  async ask() {
    if (this.state !== 'fragen') return;
    let ok = false;
    try { ok = (await window.DeviceMotionEvent.requestPermission()) === 'granted'; } catch { /* abgelehnt */ }
    if (!ok) { this.set('nein'); return; }
    this.set('warten');
    this.listen();
  }
  stop() { clearTimeout(this.timer); if (typeof window !== 'undefined') window.removeEventListener('devicemotion', this.hear); }
}
