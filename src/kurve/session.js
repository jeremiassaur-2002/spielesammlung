// Spielstand eines Handys: eigene Linie rechnen, fremde abspielen, Pakete bauen und verarbeiten.
// Alles läuft über das Handy des Spielleiters: Es prüft jede Linie (guard.js) und gibt nur Geprüftes weiter.
// Kennt weder Bildschirm noch Verbindung. Verlorene oder doppelte Pakete schaden nicht (siehe Entwurf).
import { Effects, Trails, newHead, stepHead, touches, tenth, chance } from './rules.js';
import { Referee, swapGap, lasting, WHY } from './referee.js';
import { Guard, AHEAD, BEHIND } from './guard.js';
import { cleanPacket, cleanState, cleanWidth, MAX_TICKS } from './check.js';

const LAG = 2;          // so viele Schritte hinkt die Anzeige fremder Linien nach, damit sie gleichmäßig laufen
const MAX_PTS = 240;    // Punkte je Paket, beim Spielleiter doppelt so viele für alle Linien zusammen
const SILENT_MS = 2500; // so lange darf ein Mitspieler in der Runde schweigen, dann scheidet er aus
export const HERE_MS = 3000;
const BACK_MS = 6000, ALONE_MS = 5000, GRACE_MS = 5000;
const MAX_JUMP = 1e5;    // so weit darf die Fassung auf Zuruf höchstens springen

const newer = (a, b) => (a.v !== b.v ? a.v > b.v : a.by !== b.by ? a.by < b.by : false);

export class Session {
  // store {save, load}: letzter Stand auf diesem Gerät, damit der Spielleiter nach einem Neuladen niemanden fragen muss.
  constructor({ gameId, n, me, cfg, isHost, hostSeat = () => -1, now = () => Date.now(), rnd = Math.random, store = null, onChange = () => {} }) {
    Object.assign(this, { gameId, n, me, cfg, isHost, hostSeat, now, rnd, store, onChange });
    this.S = null;
    this.ref = null;
    this.phase = 'wait';
    this.r = 0;
    this.T = 0;
    this.cd = 0;
    this.keys = { l: false, r: false };
    this.trails = new Trails();
    this.fx = new Effects();
    this.players = Array.from({ length: n }, () => ({ pts: [], have: 0, shown: 0, dead: false, dir: 0, heard: -HERE_MS, sv: -1, acks: Array(n).fill(0) }));
    this.claims = new Set();
    this.born = now();
    this.gossip = 0;
    this.lastHeard = this.born;
    this.catchUp = this.born + BACK_MS;
    this.offers = new Map();
    this.outbidAt = 0;
    this.owed = 0; // Schritte, die diese Uhr nach einem Ruckler noch aufholt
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
      Object.assign(p, { pts: [[st[0], st[1], 0]], have: 0, shown: 0, dead: false, dir: st[2], acks: Array(this.n).fill(0) });
    }
    this.guard = null;
    this.head = this.playing && S ? newHead(S.st[this.me]) : null;
  }

  // ---------- Stand des Schiedsrichters ----------
  // Mitspieler nehmen ihn nur vom Spielleiter an, der Spielleiter von niemandem.
  // Ausnahme: Er war länger weg und ein anderer hat ihn vertreten. Dann müssen zwei Handys dasselbe sagen.
  adopt(S, from) {
    if (this.S && !newer(S, this.S)) return;
    if (this.isHost()) {
      if (!this.S || this.now() >= this.catchUp) return;
      const key = (x) => [x.r, x.by, ...x.sc].join();
      this.offers.set(from, key(S));
      if ([...this.offers.values()].filter((k) => k === key(S)).length < 2) return;
      this.offers.clear();
    } else if (from !== this.hostSeat()) return;
    this.S = S;
    if (this.ref) this.ref = new Referee({ n: this.n, seat: this.me, cfg: this.cfg, rnd: this.rnd, state: S });
    this.apply();
  }

  // Ein Mitspieler kennt eine neuere Fassung als der Spielleiter (der neu geladen hat): darüber gehen, sonst hören sie nicht mehr zu.
  outbid(sv, now) {
    const S = this.S;
    if (!this.ref || sv <= S.v || sv > S.v + MAX_JUMP || now < this.catchUp || now - this.outbidAt < 1000) return;
    this.outbidAt = now;
    S.v = sv + 1;
    this.sync();
  }

  // Örtlichen Zustand an S angleichen. Darf beliebig oft laufen.
  apply() {
    const S = this.S;
    this.appliedV = S.v;
    if (S.r !== this.r) { this.r = S.r; this.resetRound(S); this.phase = S.ph === 'run' ? 'count' : S.ph; }
    S.al.forEach((a, i) => {
      if (a) return;
      this.players[i].dead = true;
      this.trim(i, S.dt[i]);
      if (i === this.me && this.head) this.head.dead = true;
    });
    if (S.ph === 'run') this.begin();
    else if (S.ph === 'count') { if (this.ranV !== S.v) { this.phase = 'count'; this.cd = S.cd; } }
    else this.phase = S.ph;
    for (const f of S.fx) if (f[0] > this.fxSeen) { this.fxSeen = f[0]; this.fire(f); }
    for (const id of this.claims) if (!S.it.some((it) => it[0] === id)) this.claims.delete(id);
    this.urgent = true;
    if (this.store) this.store.save(S);
    this.onChange();
  }

  // Was nach dem letzten gültigen Schritt noch gezeichnet wurde, zählt nicht.
  trim(i, end) {
    const p = this.players[i];
    if (p.have <= end) return;
    p.pts.length = end + 1;
    p.have = end;
    p.shown = Math.min(p.shown, end);
    this.trails.keep((s) => s.seat !== i || s.tick <= end);
    this.redraw++;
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
      if (this.guard) this.guard.clear(this.cut);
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
    if (!this.isHost()) { this.ref = this.guard = null; return; }
    if (!this.ref) {
      const live = !!this.S; // ich war eben noch Mitspieler und übernehme mitten im Spiel
      if (live) this.S.T = this.T;
      const old = this.S || (this.store && cleanState(this.store.load(), this.n));
      // Neu geladen: anhalten, bis der Spielleiter wieder „Weiter“ drückt.
      if (old && !live && ['run', 'count'].includes(old.ph)) { old.ph = 'pause'; old.v++; }
      this.lost = !!old && !live;
      this.ref = new Referee({ n: this.n, seat: this.me, cfg: this.cfg, rnd: this.rnd, state: old || null });
      this.S = this.ref.S;
      this.apply();
      return;
    }
    const S = this.S;
    if (S.ph === 'run') {
      S.al.forEach((a, i) => {
        if (!a || i === this.me) return;
        const p = this.players[i];
        const slow = S.T - p.have > BEHIND && now - Math.max(this.guardAt, this.runAt) > GRACE_MS;
        if (slow || now - Math.max(p.heard, this.runAt) > SILENT_MS) this.ref.death(i, p.have, WHY.gone);
      });
    }
    this.sync();
  }

  // Prüfer dieser Runde. Kommt er mitten in der Runde dazu, übernimmt er die Linien, die schon da sind.
  get judge() {
    if (!this.guard) {
      const mid = this.S.T > 0;
      this.guard = new Guard(this.n, { mid });
      this.guardAt = mid ? this.now() : 0;
      this.players.forEach((p, i) => { for (let k = 1; k <= p.have; k++) if (k > this.cut[i]) this.guard.add(i, k, p.pts[k - 1], p.pts[k], 0); });
    }
    return this.guard;
  }

  sync() { if (this.ref && this.S.v !== this.appliedV) this.apply(); }
  next() {
    if (!this.ref) return false;
    // Nach dem Neuladen kennt er die Zeit der Runde nur aus den Linien der anderen.
    if (this.lost && this.S.ph === 'pause') this.S.T = Math.max(this.S.T, ...this.players.map((p) => p.have));
    this.lost = false;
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
    if (this.ref) this.judge.tick(this.S, this.fx.inset, this.owed);
    this.stepMe();
  }

  stepMe() {
    const h = this.head;
    if (!h || h.dead) return;
    const p = this.players[this.me];
    const seg = stepHead(h, this.me, this.keys, this.fx, this.trails, this.T, (t) => chance(this.S.sd, this.me, t));
    p.pts.push([tenth(seg.x), tenth(seg.y), tenth(seg.w)]);
    if (this.ref) this.judge.add(this.me, h.tick, p.pts[p.have], p.pts[p.have + 1], this.S.T);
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
    if (this.ref) { this.ref.death(this.me, this.players[this.me].have); this.sync(); }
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
  // Ein Paket für einen oder mehrere Plätze. Enthält alles, was der langsamste davon noch nicht hat:
  // vom Spielleiter alle geprüften Linien, von einem Mitspieler nur die eigene.
  pack(seats) {
    const m = { g: this.gameId, s: this.me, sv: this.S ? this.S.v : 0, r: this.r };
    if (!this.S) return m;
    const boss = this.isHost(), now = this.now();
    m.a = this.players.map((p) => p.have);
    m.q = [];
    const cap = boss ? Math.floor((MAX_PTS * 2) / Math.max(1, this.n - 1)) : MAX_PTS;
    this.players.forEach((p, j) => {
      if (j !== this.me && !boss) return;
      const to = seats.filter((i) => i !== j);
      if (!to.length) return;
      const from = Math.min(p.have, ...to.map((i) => this.players[i].acks[j]));
      if (boss && from === p.have) return;
      const out = [];
      for (let k = from + 1; k <= Math.min(p.have, from + cap); k++) for (const v of p.pts[k]) out.push(Math.round(v * 10));
      m.q.push([j, from, p.have, Math.round(p.dir * 1000), out]);
    });
    if (boss) m.o = this.players.reduce((s, _, i) => s + (this.here(i) ? 2 ** i : 0), 0);
    else if (this.playing) {
      if (this.players[this.me].dead) m.d = 1;
      if (this.claims.size) m.k = [...this.claims];
    }
    const behind = seats.some((i) => this.players[i].sv < this.S.v && this.players[i].sv >= 0);
    if (behind && (this.ref || now - this.gossip > 400)) { m.S = this.S; if (!this.ref) this.gossip = now; }
    return m;
  }

  receive(seat, raw) {
    if (seat === this.me || !this.players[seat]) return;
    const m = cleanPacket(raw, this.n, this.gameId);
    if (!m) return;
    const p = this.players[seat], now = this.now(), host = this.isHost();
    if (now - this.lastHeard > ALONE_MS) { this.catchUp = now + BACK_MS; this.offers.clear(); }
    this.lastHeard = p.heard = now;
    p.sv = m.sv;
    if (m.S) this.adopt(m.S, seat);
    if (host) this.outbid(m.sv, now);
    else if (seat !== this.hostSeat()) return;
    else if (m.here !== null) this.players.forEach((q, i) => { if (i !== this.me && Math.floor(m.here / 2 ** i) % 2) q.heard = now; });
    if (!this.S || m.r !== this.r) return;
    if (m.a) p.acks = m.a.map((v, j) => Math.min(v, this.players[j].have));
    if (host) { if (this.ref) this.take(seat, m); } else for (const q of m.lines) if (q.i !== this.me) this.follow(q);
  }

  point(p, q, k) {
    const to = [q.p[k * 3] / 10, q.p[k * 3 + 1] / 10, 0];
    to[2] = cleanWidth(p.pts[p.have], to, q.p[k * 3 + 2] / 10);
    return to;
  }

  // Geprüfte Linie vom Spielleiter.
  follow(q) {
    const p = this.players[q.i];
    for (let k = Math.max(0, p.have - q.f); k * 3 < q.p.length && q.f + k === p.have && p.have < MAX_TICKS; k++) { p.pts.push(this.point(p, q, k)); p.have++; }
    if (q.t >= p.have) p.dir = q.h;
  }

  // Meldung eines Mitspielers beim Spielleiter: jeden Schritt prüfen, beim ersten unmöglichen ist Schluss.
  take(seat, m) {
    const S = this.S, p = this.players[seat], g = this.judge;
    const q = m.lines.find((x) => x.i === seat);
    if (!q || !S.al[seat]) return;
    const end = q.f + q.p.length / 3;
    if (q.f <= p.have) g.see(seat, S.T, Math.max(p.have, end), q.t);
    let why = 0;
    for (let k = Math.max(0, p.have - q.f); k * 3 < q.p.length && q.f + k === p.have && p.have < MAX_TICKS && !why; k++) {
      if (p.have >= S.T + AHEAD && p.have >= g.seats[seat].trust) break; // zu weit voraus: später noch einmal
      const to = this.point(p, q, k);
      why = g.check(S, seat, p.have + 1, p.pts[p.have], to);
      p.pts.push(to);
      p.have++;
    }
    if (q.t >= p.have) p.dir = g.heading(seat, q.h);
    if (!why) for (const id of m.k) { const it = S.it.find((i) => i[0] === id); if (it && g.near(seat, p.pts, p.have, it)) this.ref.claim(seat, id, this.heads()); }
    const own = m.d && p.have >= q.t; // hat den Crash selbst gemeldet
    if (why || own) this.ref.death(seat, p.have, own ? WHY.self : why);
    this.sync();
  }
}
