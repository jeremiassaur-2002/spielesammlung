// Prüfer auf dem Handy des Spielleiters: Er rechnet jede fremde Linie nach und stoppt, was es nach den Regeln nicht gibt.
// Damit nützt eine umgebaute App nichts, die Crashs verschweigt, schneller fährt oder sich Lücken erfindet.
//
// Ehrliche Handys sehen fremde Linien und Wirkungen etwas später. Darum gilt überall: Im Zweifel für den Fahrer.
//  - Aus der Ankunft der Pakete schätzt er, wann ein Schritt wirklich gefahren wurde (Zeitspanne lo bis hi).
//  - Eine Berührung zählt nur, wenn sie trotz Rundung sicher ist und der Fahrer die Linie schon sehen konnte.
//  - Wirkungen von Powerups dürfen verspätet anfangen und enden.
import { FIELD, SPEED, SIZE, HIT, BORDER, ITEM_R, GAP_PROB, GAP_LEN, SIDE_ANGLE, POWERS, Trails, chance, tenth, turnBy } from './rules.js';
import { WHY, swapGap } from './referee.js';

// Alles in Schritten (60 je Sekunde).
export const AHEAD = 60;     // so weit darf ein Handy vor der Uhr des Spielleiters liegen
export const BEHIND = 240;   // so weit darf es zurückfallen, sonst scheidet es aus
export const FRESH = 40;     // so junge Linien muss niemand gesehen haben
export const OLD = 90;       // dazwischen: einmal in 20 Sekunden Nachsicht (Aussetzer im Netz), sonst zählt es
const AGAIN = 1200;
const WAY = 30;              // längster angenommener Weg eines Pakets, für die Zeitspanne
const LATE = 90;             // so spät darf eine Wirkung spätestens anfangen
const AFTER = 60;            // so lange darf sie nachlaufen, und so viel früher darf sie enden (Uhren laufen nach Rucklern verschieden)
const SWAP_LATE = 150;       // spätestens dann muss „Platz tauschen“ ausgeführt sein
const STRIKES = 30;          // so viele unmögliche Schritte, dann ist Schluss. Alle zwei Sekunden verfällt einer.
const BEND = 12;             // Lenkung wird über so viele Schritte gemessen, weil Punkte auf Zehntel gerundet sind
const ROUND = 0.16;          // größter Rundungsfehler einer Schrittlänge

const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const RING = [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * 1.09, Math.sin((i * Math.PI) / 4) * 1.09])];
const WIDTHS = [-2, -1, 0, 1, 2].map((e) => tenth(SIZE * 2 ** e));

export class Guard {
  // mid: Die Runde läuft schon (Spielleiter neu geladen oder gewechselt). Dann gilt, was bisher gefahren wurde.
  constructor(n, { mid = false } = {}) {
    this.trails = new Trails();
    this.inset = [];
    this.spawned = new Map();
    this.drift = 0;
    this.seats = Array.from({ length: n }, () => ({ trust: mid ? -1 : 0, turn: [], swaps: new Set(), near: new Set(), noLine: 0, strikes: 0, late: 0, lateAt: -AGAIN, reach: [], slot: -1, cur: Infinity, prev: Infinity }));
  }

  // Einmal je Schritt des Spielleiters. owed = Schritte, die seine eigene Uhr nach einem Ruckler noch aufholen muss.
  tick(S, inset, owed = 0) {
    this.drift = Math.max(owed, this.drift - 0.2);
    this.inset[S.T] = inset;
    for (const it of S.it) if (!this.spawned.has(it[0])) this.spawned.set(it[0], S.T);
  }

  clear(cut) { this.trails.clear(cut); }

  add(seat, k, a, b, T) { if (b[2] > 0) this.trails.add(seat, k, a[0], a[1], b[0], b[1], b[2]).at = T; }

  // Neues Paket: have = letzter Schritt, den der Spielleiter danach kennt, t = letzter Schritt laut Absender.
  see(seat, T, have, t) {
    const g = this.seats[seat];
    if (g.trust < 0) g.trust = Math.min(t, T + 1200);
    const slot = Math.floor(T / 60);
    if (slot !== g.slot) { g.prev = slot === g.slot + 1 ? g.cur : Infinity; g.cur = Infinity; g.slot = slot; }
    g.cur = Math.min(g.cur, T - have);
  }

  // Rückstand des Handys: kleinster Wert der letzten ein bis zwei Sekunden, damit ein Stau nicht zählt.
  lag(seat) { const g = this.seats[seat], l = Math.min(g.cur, g.prev); return l === Infinity ? 0 : l; }

  // Früheste Zeit beim Spielleiter, zu der Schritt k gefahren wurde. Kein Handy fängt vor ihm an, also höchstens
  // so viel früher, wie seine eigene Uhr gerade nachgeht.
  earliest(seat, k, hi) {
    const lag = this.lag(seat);
    return Math.min(hi, k + Math.max(lag - WAY, Math.min(0, lag) - this.drift - 2));
  }

  // Was für den Platz zwischen lo und hi gegolten haben kann. Tempo und Dicke als Zweierpotenz [kleinste, größte].
  scope(S, seat, lo, hi) {
    const o = { speed: [0, 0], size: [0, 0], side: false, invisible: false, ghost: false, sine: false };
    for (const [, pow, by, at] of S.fx) {
      const p = POWERS[pow];
      if (!p.dur || (p.who === 'self' && by !== seat) || (p.who === 'others' && by === seat)) continue;
      if (hi < at || lo > at + p.dur + AFTER) continue;
      const sure = lo >= at + LATE && hi <= at + p.dur - AFTER;
      for (const key of ['speed', 'size']) {
        if (!p[key]) continue;
        const e = Math.log2(p[key]);
        if (sure || e < 0) o[key][0] += e;
        if (sure || e > 0) o[key][1] += e;
      }
      if (p.flag in o) o[p.flag] = true;
    }
    for (const key of ['speed', 'size']) o[key] = o[key].map((e) => Math.min(2, Math.max(-2, e)));
    return o;
  }

  // Ein Schritt von a nach b (je [x, y, Dicke]). Liefert 0 oder den Grund, warum hier Schluss ist.
  check(S, seat, k, a, b) {
    const g = this.seats[seat], T = S.T;
    if (k % 120 === 0 && g.strikes > 0) g.strikes--;
    if (k <= g.trust) { this.add(seat, k, a, b, T); g.turn = []; g.reach[k] = HIT * 4; return 0; }
    const hi = T, lo = this.earliest(seat, k, hi);
    const can = this.scope(S, seat, lo, hi);
    const top = SPEED * 2 ** can.speed[1];
    g.reach[k] = HIT * 2 ** can.size[1];
    let odd = false, jump = false;

    // Platz tauschen. Wer ohnehin gerade am Zielort vorbeifährt, kann gesprungen sein oder auch nicht.
    const open = S.fx.filter((f) => f[1] === 'r_swap' && !g.swaps.has(f[0]) && (f[2] === seat || f[4][0] === seat));
    const to = (f) => (f[2] === seat ? f[4][1] : f[4][2]);
    const took = open.findLastIndex((f) => Math.hypot(b[0] - to(f)[0], b[1] - to(f)[1]) <= top + ROUND);
    if (took >= 0) {
      const sure = Math.hypot(b[0] - a[0], b[1] - a[1]) > SPEED * 4 + ROUND;
      open.slice(0, took + 1).forEach((f) => (sure ? g.swaps : g.near).add(f[0]));
      g.noLine = k + swapGap;
      g.turn = [];
      this.add(seat, k, a, b, T);
      return 0;
    }
    if (open.some((f) => lo > f[3] + SWAP_LATE && !g.near.has(f[0]))) return WHY.move;

    // Tempo
    let dx = b[0] - a[0], dy = b[1] - a[1];
    if (can.side) {
      if (Math.abs(dx) > FIELD / 2) { dx -= Math.sign(dx) * FIELD; jump = true; }
      if (Math.abs(dy) > FIELD / 2) { dy -= Math.sign(dy) * FIELD; jump = true; }
    }
    const step = Math.hypot(dx, dy);
    if (step > SPEED * 4 + ROUND) return WHY.move;
    let fits = false;
    for (let e = can.speed[0]; e <= can.speed[1]; e++) fits ||= Math.abs(step - SPEED * 2 ** e) <= ROUND;
    if (!fits) odd = true;

    // Wand
    if (!can.side) {
      let inset = Infinity;
      for (let t = Math.max(0, Math.floor(lo) - LATE); t <= hi; t++) if (this.inset[t] < inset) inset = this.inset[t];
      const wall = BORDER + HIT + (inset === Infinity ? 0 : inset) - 0.1;
      if (b[0] < wall || b[1] < wall || b[0] > FIELD - wall || b[1] > FIELD - wall) return WHY.line;
    }

    // Lenkung
    const err = 0.15 / Math.max(step, 0.3);
    const dir = Math.atan2(dy, dx);
    const first = k === 1 ? { dir: S.st[seat][2], sum: 0, err: 0 } : null;
    const last = g.turn[g.turn.length - 1] || first;
    const now = { dir: last ? last.dir + wrap(dir - last.dir) : dir, sum: (last ? last.sum : 0) + turnBy(can.sine ? 2 : 1, 2 ** can.size[0]), err };
    for (const q of [last, g.turn[0]]) if (q && Math.abs(now.dir - q.dir) > now.sum - q.sum + q.err + err + 0.01) odd = true;
    g.turn.push(now);
    if (g.turn.length > BEND) g.turn.shift();

    // Dicke und Lücken
    let free = false;
    if (b[2] > 0) {
      const e = WIDTHS.findIndex((w) => Math.abs(w - b[2]) < 0.01) - 2;
      if (e < can.size[0] || e > can.size[1]) odd = true;
    } else {
      free = can.invisible || k <= g.noLine;
      const len = Math.ceil(GAP_LEN * 2 ** (can.size[1] - can.speed[0])) + 1;
      for (let t = k; !free && t > 0 && t >= k - len; t--) free = chance(S.sd, seat, t) < GAP_PROB;
      if (!free && !jump) odd = true;
    }
    if (odd && ++g.strikes > STRIKES) return WHY.move;

    // Berührung
    if (!free && !jump && step > 0.3) {
      const seen = (age) => (s) => (s.seat === seat ? !can.ghost && s.tick <= k - 4 : s.at <= lo - age);
      const r = HIT * 2 ** can.size[0], unit = [dx / step, dy / step];
      if (this.touch(b, a, unit, step, r, seen(OLD))) return WHY.line;
      if (this.touch(b, a, unit, step, r, seen(FRESH))) {
        if (k - g.lateAt > BEND) { if (k - g.lateAt < AGAIN) return WHY.line; g.late++; }
        g.lateAt = k;
      }
    }
    this.add(seat, k, a, b, T);
    return 0;
  }

  // Dieselben Fühler wie beim Fahrer selbst. Zählt nur, wenn der Fühler auch mit größtem Rundungsfehler auf der Linie liegt.
  touch(b, a, [ux, uy], step, r, only) {
    const on = (x, y, m) => RING.every(([cx, cy]) => this.trails.hit(x + cx * m, y + cy * m, -1, { only }));
    const feel = (ang, d) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      return on(b[0] + (ux * c - uy * s) * d, b[1] + (uy * c + ux * s) * d, 0.08 + (0.15 * d) / step);
    };
    if (feel(0, r) || feel(0, 1) || feel(-SIDE_ANGLE, r) || feel(SIDE_ANGLE, r)) return true;
    for (let d = SPEED; d < step - 0.2; d += SPEED) if (on(a[0] + ux * d, a[1] + uy * d, 0.25)) return true;
    return false;
  }

  // Fahrtrichtung nach der Linie. Was das Handy selbst angibt, gilt nur, wenn es dazu passt.
  heading(seat, told) {
    const q = this.seats[seat].turn.at(-1);
    return q && Math.abs(wrap(told - q.dir)) > q.err + 0.3 ? q.dir : told;
  }

  // War der Fahrer an diesem Powerup, nachdem es erschienen ist?
  near(seat, pts, have, it) {
    const g = this.seats[seat], from = (this.spawned.get(it[0]) ?? 0) - this.lag(seat) - WAY;
    for (let k = have; k >= 0 && k > have - 120 && k >= from; k--) {
      if (Math.hypot(pts[k][0] - it[2], pts[k][1] - it[3]) < ITEM_R + (g.reach[k] || HIT) + 0.2) return true;
    }
    return false;
  }
}
