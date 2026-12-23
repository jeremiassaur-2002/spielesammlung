// Nachgestellte Handys und Leitungen für die Tests der Kurve.
import assert from 'node:assert/strict';
import { Session } from '../src/kurve/session.js';
import { FIELD, POWER_IDS } from '../src/kurve/rules.js';

export const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

// Mehrere Handys mit nachgestelltem Netz: Verzögerung, Verlust, falsche Reihenfolge.
export class World {
  constructor(n, { delay = 60, jitter = 40, loss = 0, off = POWER_IDS, seed = 1, every = 2 } = {}) {
    this.t = 0; this.wire = []; this.seed = seed; this.rnd = seeded(seed); this.hostSeat = 0;
    Object.assign(this, { n, delay, jitter, loss, off, every });
    this.dead = new Set();
    this.disk = {}; // was die Handys gespeichert haben, übersteht ein Neuladen
    this.s = Array.from({ length: n }, (_, i) => this.make(i));
    this.steps = 0;
    this.bot = null;
    this.stall = {};       // Platz -> bis wann seine Leitung hängt
    this.pace = () => 1;   // Schritte je Bild, zum Nachstellen von Rucklern
    this.forge = null;     // verändert Pakete einer umgebauten App
  }
  make(i) {
    return new Session({ gameId: 'g', n: this.n, me: i, cfg: { off: this.off }, isHost: () => this.hostSeat === i, hostSeat: () => this.hostSeat, now: () => this.t, rnd: seeded(this.seed * 977 + i), store: { save: (S) => { this.disk[i] = JSON.stringify(S); }, load: () => JSON.parse(this.disk[i] || 'null') } });
  }
  step(k = 1) {
    while (k-- > 0) {
      this.t += 1000 / 60; this.steps++;
      this.wire = this.wire.filter((w) => {
        if (w.at > this.t) return true;
        if (!this.dead.has(w.to)) this.s[w.to].receive(w.from, JSON.parse(w.m));
        return false;
      });
      this.s.forEach((x, i) => {
        if (this.dead.has(i)) return;
        if (this.bot) this.bot(x, i);
        x.host(this.t);
        for (let q = this.pace(i); q > 0; q--) x.tick();
        if (this.steps % this.every) return;
        for (let j = 0; j < this.n; j++) {
          if (j === i || (i !== this.hostSeat && j !== this.hostSeat) || this.rnd() < this.loss) continue;
          const m = x.pack([j]), at = Math.max(this.t + this.delay + this.rnd() * this.jitter, this.stall[i] || 0, this.stall[j] || 0);
          this.wire.push({ at, from: i, to: j, m: JSON.stringify(this.forge ? this.forge(i, m, x) : m) });
        }
      });
    }
  }
  until(f, max = 6000) { let i = 0; while (!f()) { if (i++ > max) assert.fail('Zeit abgelaufen, Phase ' + this.s.map((x) => x.phase)); this.step(); } }
}
// einfacher Fahrer: weicht aus, damit Runden eine Weile dauern
export function drive(x) {
  const h = x.head;
  if (!h || h.dead) { x.keys = { l: false, r: false }; return; }
  const free = (d) => { for (let k = 14; k < 130; k += 5) { const a = h.x + Math.cos(d) * k, b = h.y + Math.sin(d) * k; if (a < 25 || b < 25 || a > FIELD - 25 || b > FIELD - 25 || x.trails.hit(a, b, -1)) return k; } return 130; };
  const f = free(h.dir), l = free(h.dir - 0.7), r = free(h.dir + 0.7);
  x.keys = { l: f < 130 && l >= r, r: f < 130 && r > l };
}
