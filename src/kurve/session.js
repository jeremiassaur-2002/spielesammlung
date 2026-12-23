// Spielstand eines Handys: eigene Linie rechnen, fremde abspielen, Pakete bauen und verarbeiten.
// Kennt weder Bildschirm noch Verbindung. Verlorene oder doppelte Pakete schaden nicht (siehe Entwurf).
import { Effects, Trails, newHead, stepHead, touches, tenth, ITEM_R } from './rules.js';
import { Referee, swapGap, lasting } from './referee.js';
import { cleanPacket, cleanWidth, MAX_TICKS } from './check.js';

const LAG = 2;          // so viele Schritte hinkt die Anzeige fremder Linien nach, damit sie gleichmäßig laufen
const MAX_PTS = 240;    // Punkte je Paket
const SILENT_MS = 2500; // so lange darf ein Mitspieler in der Runde schweigen, dann scheidet er aus
export const HERE_MS = 3000;
const FRESH_MS = 2500, STALE_MS = 6000, ALONE_MS = 5000;

const newer = (a, b) => (a.v !== b.v ? a.v > b.v : a.by !== b.by ? a.by < b.by : false);

export class Session {
  constructor({ gameId, n, me, cfg, isHost, hostSeat = () => -1, now = () => Date.now(), rnd = Math.random, onChange = () => {} }) {
    Object.assign(this, { gameId, n, me, cfg, isHost, hostSeat, now, rnd, onChange });
    this.S = null;
    this.ref = null;
    this.phase = 'wait';
    this.r = 0;
    this.T = 0;
    this.cd = 0;
    this.keys = { l: false, r: false };
    this.trails = new Trails();
    this.fx = new Effects();
    this.players = Array.from({ length: n }, () => ({ pts: [], have: 0, shown: 0, dead: false, dir: 0, heard: 0, sv: -1, ack: 0 }));
    this.claims = new Set();
    this.born = now();
    this.gossip = 0;
    this.lastHeard = this.born;
    this.catchUp = this.born + STALE_MS;
    this.urgent = false;
    this.redraw = 0; // zählt hoch, wenn alle Linien neu gezeichnet werden müssen
    this.resetRound(null);
  }

  here(i) { return i === this.me || this.now() - this.players[i].heard < HERE_MS; }
  get playing() { return this.me >= 0; }

  resetRound(S) {
    this.trails.reset();
    this.fx.reset();
    this.fxSeen = 0;
    this.cut = Array(this.n).fill(0);
    this.claims.clear();
    this.T = 0;
    this.runAt = 0;
    this.ranV = -1;
    this.redraw++;
    for (let i = 0; i < this.n; i++) {
      const p = this.players[i];
      const st = S ? S.st[i] : [0, 0, 0];
      Object.assign(p, { pts: [[st[0], st[1], 0]], have: 0, shown: 0, dead: false, dir: st[2], ack: 0 });
    }
    this.head = this.playing && S ? newHead(S.st[this.me]) : null;
  }

  // ---------- Stand des Schiedsrichters ----------
  // Nur der Spielleiter bestimmt. Ausnahmen: Ich habe noch keinen Stand, oder ich bin selbst Spielleiter und war gerade weg.
  trusts(seat) {
    if (!this.S || seat === this.hostSeat()) return true;
    return this.isHost() && this.now() < this.catchUp;
  }

  adopt(S, from) {
    if (this.S && !newer(S, this.S)) return;
    if (!this.trusts(from)) return;
    this.S = S;
    if (this.ref) this.ref = new Referee({ n: this.n, seat: this.me, cfg: this.cfg, rnd: this.rnd, state: S });
    this.apply();
  }

  // Örtlichen Zustand an S angleichen. Darf beliebig oft laufen.
  apply() {
    const S = this.S;
    this.appliedV = S.v;
    if (S.r !== this.r) { this.r = S.r; this.resetRound(S); this.phase = S.ph === 'run' ? 'count' : S.ph; }
    S.al.forEach((a, i) => {
      if (a) return;
      this.players[i].dead = true;
      if (i === this.me && this.head) this.head.dead = true;
    });
    if (S.ph === 'run') this.begin();
    else if (S.ph === 'count') { if (this.ranV !== S.v) { this.phase = 'count'; this.cd = S.cd; } }
    else this.phase = S.ph;
    for (const f of S.fx) if (f[0] > this.fxSeen) { this.fxSeen = f[0]; this.fire(f); }
    for (const id of this.claims) if (!S.it.some((it) => it[0] === id)) this.claims.delete(id);
    this.urgent = true;
    this.onChange();
  }

  begin() {
    if (this.phase === 'run') return;
    this.phase = 'run';
    this.runAt = this.now();
    // Viel zu spät dazugekommen (App neu geladen): diese Runde nur zuschauen.
    if (this.S.T - this.T > 90) { this.T = this.S.T; if (this.head && !this.head.dead) this.crash(); }
  }

  fire([, pow, seat, at, extra]) {
    if (pow === 'b_clear') {
      this.cut = this.cut.map((c, i) => Math.max(c, extra[i] || 0));
      this.trails.clear(this.cut);
      this.redraw++;
    } else if (pow === 'r_swap') {
      const to = seat === this.me ? extra[1] : extra[0] === this.me ? extra[2] : null;
      const h = this.head;
      if (to && h && !h.dead) { h.x = to[0]; h.y = to[1]; h.dir = to[2]; h.noLine = h.tick + swapGap; h.moved = true; }
    } else {
      const left = lasting(pow) - Math.max(0, this.S.T - at);
      if (left > 0) this.fx.add(pow, seat, this.T, left);
    }
  }

  // ---------- Spielleiter ----------
  host(now) {
    if (!this.playing) return;
    if (!this.isHost()) { this.ref = null; return; }
    if (!this.ref) {
      const make = (state) => { this.ref = new Referee({ n: this.n, seat: this.me, cfg: this.cfg, rnd: this.rnd, state }); this.S = this.ref.S; this.apply(); };
      if (this.S) { this.S.T = this.T; make(this.S); return; }
      // Neu geladen? Dann hat noch jemand den Stand und schickt ihn. Sonst frisch anfangen.
      const others = this.players.filter((_, i) => i !== this.me);
      const known = others.some((p) => p.sv > 0);
      const all = others.every((p) => p.sv === 0);
      const age = now - this.born;
      if ((all && !known) || (!known && age > FRESH_MS) || age > STALE_MS) make(null);
      return;
    }
    const S = this.ref.S;
    if (S.ph === 'run') {
      S.al.forEach((a, i) => { if (a && i !== this.me && now - Math.max(this.players[i].heard, this.runAt) > SILENT_MS) this.ref.death(i); });
    }
    this.sync();
  }

  sync() { if (this.ref && this.S.v !== this.appliedV) this.apply(); }
  next() {
    if (!this.ref) return false;
    const ok = this.ref.next(this.players.map((_, i) => this.here(i)));
    this.sync();
    return ok;
  }
  pause() { if (this.ref && this.ref.pause()) this.sync(); }

  heads() {
    return this.players.map((p, i) => {
      if (i === this.me && this.head) return { x: this.head.x, y: this.head.y, dir: this.head.dir, have: p.have };
      const q = p.pts[p.have];
      return { x: q[0], y: q[1], dir: p.dir, have: p.have };
    });
  }

  // ---------- ein Schritt, 60-mal je Sekunde ----------
  tick() {
    if (!this.S) return;
    if (this.ref) { this.ref.tick(); this.sync(); }
    if (this.phase === 'count') {
      if (this.ref) this.cd = this.S.cd;
      else if (--this.cd <= 0) { this.ranV = this.S.v; this.begin(); this.onChange(); }
      return;
    }
    this.playOthers();
    if (this.phase !== 'run') return;
    this.T++;
    if (!this.ref) this.S.T = this.T;
    this.fx.step(this.T);
    this.stepMe();
  }

  stepMe() {
    const h = this.head;
    if (!h || h.dead) return;
    const p = this.players[this.me];
    const seg = stepHead(h, this.me, this.keys, this.fx, this.trails, this.T, this.rnd);
    p.pts.push([tenth(seg.x), tenth(seg.y), tenth(seg.w)]);
    p.have++;
    p.shown = p.have;
    p.dir = h.dir;
    if (seg.dead) { this.crash(); return; }
    const st = this.fx.of(this.me, this.T);
    for (const [id, , x, y] of [...this.S.it]) {
      if (this.claims.has(id) || !touches(h, st, { x, y })) continue;
      this.claims.add(id);
      if (this.ref) { this.ref.claim(this.me, id, this.heads()); this.sync(); }
    }
  }

  crash() {
    this.head.dead = true;
    this.players[this.me].dead = true;
    this.claims.clear();
    this.urgent = true;
    if (this.ref) { this.ref.death(this.me); this.sync(); }
    this.onChange();
  }

  // Fremde Linien gleichmäßig nachzeichnen, bei Rückstand schneller.
  playOthers() {
    this.players.forEach((p, i) => {
      if (i === this.me) return;
      const wait = p.dead || this.phase !== 'run' ? 0 : LAG;
      const gap = p.have - p.shown - wait;
      if (gap <= 0) return;
      for (let k = 1 + Math.floor(gap / 8); k > 0 && p.shown < p.have; k--) {
        const a = p.pts[p.shown], b = p.pts[++p.shown];
        if (b[2] > 0 && p.shown > this.cut[i]) this.trails.add(i, p.shown, a[0], a[1], b[0], b[1], b[2]);
      }
    });
  }

  // ---------- Pakete ----------
  // Ein Paket für einen oder mehrere Plätze. Enthält alles, was der langsamste davon noch nicht hat.
  pack(seats) {
    const m = { g: this.gameId, s: this.me, sv: this.S ? this.S.v : 0, r: this.r };
    if (this.S) {
      const p = this.players[this.me];
      if (p) {
        const from = Math.min(p.have, ...seats.map((i) => this.players[i].ack));
        const end = Math.min(p.have, from + MAX_PTS);
        const out = [];
        for (let k = from + 1; k <= end; k++) { const q = p.pts[k]; out.push(Math.round(q[0] * 10), Math.round(q[1] * 10), Math.round(q[2] * 10)); }
        Object.assign(m, { f: from, p: out, t: p.have, h: Math.round(p.dir * 1000), a: this.players.map((q) => q.have) });
        if (p.dead) m.d = 1;
        if (this.claims.size) m.k = [...this.claims];
      }
      const behind = seats.some((i) => this.players[i].sv < this.S.v && this.players[i].sv >= 0);
      const now = this.now();
      if (behind && (this.ref || now - this.gossip > 400)) { m.S = this.S; if (!this.ref) this.gossip = now; }
    }
    return m;
  }

  receive(seat, raw) {
    if (seat === this.me || !this.players[seat]) return;
    const m = cleanPacket(raw, this.n, this.gameId);
    if (!m) return;
    const p = this.players[seat], now = this.now();
    if (now - this.lastHeard > ALONE_MS) this.catchUp = now + ALONE_MS;
    this.lastHeard = p.heard = now;
    p.sv = m.sv;
    if (m.S) this.adopt(m.S, seat);
    const q = m.path;
    if (!this.S || m.r !== this.r || !q) return;
    if (this.playing) p.ack = Math.min(this.players[this.me].have, q.a[this.me]);
    for (let k = Math.max(0, p.have - q.f); k * 3 < q.p.length && q.f + k === p.have && p.have < MAX_TICKS; k++) {
      const to = [q.p[k * 3] / 10, q.p[k * 3 + 1] / 10, 0];
      to[2] = cleanWidth(p.pts[p.have], to, q.p[k * 3 + 2] / 10);
      p.pts.push(to);
      p.have++;
    }
    if (q.t >= p.have) p.dir = q.h;
    const done = q.d && p.have >= q.t;
    if (done) p.dead = true;
    if (!this.ref) return;
    for (const id of q.k) if (this.near(p, id)) this.ref.claim(seat, id, this.heads());
    if (done) this.ref.death(seat);
    this.sync();
  }

  // War der Spieler in der letzten Zeit wirklich an diesem Powerup?
  near(p, id) {
    const it = this.S.it.find((i) => i[0] === id);
    if (!it) return false;
    for (let k = p.have; k >= 0 && k > p.have - 120; k--) if (Math.hypot(p.pts[k][0] - it[2], p.pts[k][1] - it[3]) < ITEM_R + 30) return true;
    return false;
  }
}
