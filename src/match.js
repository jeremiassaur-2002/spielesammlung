// Eine laufende Wizard-Partie: HostMatch rechnet beim Spielleiter mit allen Karten, ViewMatch zeigt auf jedem
// Gerät nur die eigene Sicht.
import { createGame, applyAction, slotFor } from './game.js';
import { viewFor, diffView, patchView } from './view.js';

const KEEP = 60; // so viele letzte Schritte lassen sich nachliefern

export class HostMatch {
  // start: { seed, roster, cfg }; saved: { log, buf } nach einem Neuladen.
  constructor(start, saved = {}) {
    this.start = start;
    this.state = createGame({ seed: start.seed, players: start.roster, options: start.cfg });
    this.log = [];
    this.buf = new Map(); // Slot → Züge, die noch nicht an der Reihe sind (verdeckte Ansagen, Jongleur)
    this.views = start.roster.map((_, i) => viewFor(this.state, i));
    this.steps = start.roster.map(() => []);
    for (const a of saved.log || []) this.apply(a);
    for (const [slot, a] of saved.buf || []) this.offer(slot, a);
  }

  apply(a) {
    this.state = applyAction(this.state, a);
    this.log.push(a);
    const n = this.state.actionCount;
    this.views.forEach((old, i) => {
      const v = viewFor(this.state, i);
      this.steps[i].push({ n, d: diffView(old, v), ...(a.auto ? { auto: a.seat } : {}) });
      if (this.steps[i].length > KEEP) this.steps[i].shift();
      this.views[i] = v;
    });
  }

  // Zug für einen Slot. Der erste gültige Zug zählt, gespielt ist gespielt. Liefert, ob der Stand weiterging.
  offer(slot, a) {
    if (!Number.isInteger(slot) || slot < this.log.length || !a || typeof a !== 'object') return false;
    const list = this.buf.get(slot) || [];
    if (slot > this.log.length) {
      // Vorausgeschickte Züge nur dort, wo mehrere gleichzeitig handeln.
      if (slotFor(this.state, a.seat) !== slot || list.some((x) => x.seat === a.seat)) return false;
      this.buf.set(slot, [...list, a]);
      return false;
    }
    this.buf.set(slot, [...list, a]);
    let moved = false;
    for (;;) {
      const at = this.log.length;
      const cands = this.buf.get(at);
      if (!cands) break;
      this.buf.delete(at);
      const ok = cands.some((c) => { try { this.apply(c); return true; } catch { return false; } });
      if (!ok) break;
      moved = true;
    }
    return moved;
  }

  // Ist für diesen Platz schon ein Zug vorgemerkt?
  waiting(slot, seat) { return (this.buf.get(slot) || []).some((a) => a.seat === seat); }

  // Schritte ab Stand have für einen Platz; null = zu alt, dann hilft nur die ganze Sicht.
  since(seat, have) {
    const list = this.steps[seat].filter((x) => x.n > have);
    return list.length === this.log.length - have ? list : null;
  }

  dump() { return { log: this.log, buf: [...this.buf].flatMap(([slot, l]) => l.map((a) => [slot, a])) }; }
}

export class ViewMatch {
  constructor() {
    this.state = null;
    this.n = -1;
    this.frames = new Map(); // n → { st, auto }: für die Animationen am Tisch
    this.early = new Map();
  }

  put(n, st, auto) {
    this.state = st;
    this.n = n;
    this.frames.set(n, { st, auto });
    this.frames.delete(n - KEEP);
  }

  full(n, st) {
    if (!Number.isInteger(n) || n <= this.n || !st) return false;
    this.put(n, st);
    this.drain();
    return true;
  }

  step(x) {
    if (!x || !Number.isInteger(x.n) || x.n <= this.n) return false;
    this.early.set(x.n, x);
    return this.drain();
  }

  drain() {
    let moved = false;
    while (this.state) {
      const x = this.early.get(this.n + 1);
      if (!x) break;
      this.put(x.n, patchView(this.state, x.d), x.auto);
      moved = true;
    }
    for (const k of this.early.keys()) if (k <= this.n) this.early.delete(k);
    return moved;
  }

  get gap() { return this.early.size > 0 || !this.state; }
}
