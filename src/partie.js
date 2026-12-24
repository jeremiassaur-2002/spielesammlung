// Gemeinsamer Rahmen für Spiele, bei denen man nacheinander (oder gleichzeitig) Züge macht.
// Der volle Spielstand liegt nur beim Spielleiter. Jedes andere Handy bekommt per sendTo (verschlüsselt, Absender
// geprüft) allein seine eigene Sicht. Züge gehen als Wunsch an den Spielleiter; er prüft sie und verteilt neu.
// Das Spiel liefert nur seine Regeln (siehe docs/spiele-schnittstelle.md, Abschnitt „Partie“).

const PULSE_MS = 4000; // Pulsschlag des Spielleiters; daran merkt ein Mitspieler, dass ihm eine Sicht fehlt
const ASK_MS = 900; // so oft fragt ein Mitspieler deshalb höchstens nach
const REFILL_MS = 220; // je Gerät eine Nachricht, dazu ein Vorrat von 14
const RESEND_MS = 1300;
const LOST_MS = 13000;
const GONE_MS = 1500; // offline (der Raum meldet das selbst erst nach einer Weile)
const HIDDEN_MS = 25000; // App nur im Hintergrund: kurz warten, vielleicht ist es gleich zurück
const MAX_ACTION = 4000; // Zeichen je Zug

// Ein Zug, der nicht erlaubt ist. Der Text wird dem Spieler gezeigt.
export class RuleError extends Error {}

// ---------- Zufall ----------
const words = (n) => crypto.getRandomValues(new Uint32Array(n));
const newId = () => [...words(2)].map((x) => x.toString(36)).join('');

// Zufall für Spiele: gleichmäßig verteilt. next liefert uint32; ohne Angabe echter Zufall, im Test makeRng(1).
export function makeDice(next = () => words(1)[0]) {
  const int = (n) => { const lim = 0x100000000 - (0x100000000 % n); let x; do { x = next(); } while (x >= lim); return x % n; };
  return {
    int, // 0 … n−1
    die: () => int(6) + 1,
    dice: (n) => Array.from({ length: n }, () => int(6) + 1),
    chance: (p) => next() / 4294967296 < p,
    pick: (a) => a[int(a.length)],
    shuffle: (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = int(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; },
  };
}

const copy = (x) => JSON.parse(JSON.stringify(x));

export function openPartie(ctx, rules, handlers, opts) {
  return ctx.isHost ? new Host(ctx, rules, handlers, opts) : new Client(ctx, rules, handlers, opts);
}

// ---------- Spielleiter ----------
export class Host {
  constructor(ctx, rules, { onView, onStatus = () => {} }, { delay = 1, now = () => Date.now(), pulse = PULSE_MS, refill = REFILL_MS, rnd = makeDice() } = {}) {
    Object.assign(this, { ctx, rules, onView, onStatus, delay, now, refill, rnd });
    this.room = ctx.room;
    this.isHost = true;
    this.timers = new Set();
    this.watchers = new Map(); // Zuschauer: Gerät → zuletzt gehört
    this.acks = new Map(); // Gerät → letzte Zug-Kennungen
    this.errs = new Map();
    this.bucket = new Map();
    this.away = new Map(); // Gerät → { t: seit wann weg, ms: wie lange der Tisch wartet }
    this.proxy = new Set(); // Plätze, für die der Spielleiter einen Computer spielen lässt
    this.run = 0;
    this.deadline = null;
    this.players = ctx.roster.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, lvl: p.lvl }));
    const saved = this.restore();
    this.seq = saved ? saved.q : 1;
    this.barrier = this.seq;
    this.s = saved ? saved.s : rules.create({ players: copy(this.players), cfg: ctx.cfg, rnd });
    this.seat = this.players.findIndex((p) => p.id === ctx.me);
    this.off = [this.room.on('game', (m) => this.receive(m)), this.room.on('update', () => this.presence())];
    this.beat = setInterval(() => { this.presence(); this.toAll({ k: 's', q: this.seq }); }, pulse);
    this.changed();
  }

  // Nach einem Neuladen geht es genau dort weiter.
  restore() {
    let x = null;
    try { x = this.ctx.load && this.ctx.load(); } catch { return null; }
    if (!x || x.g !== this.ctx.gameId || !x.s || !Number.isInteger(x.q) || x.ids !== this.players.map((p) => p.id).join()) return null;
    try { this.rules.view(x.s, 0); this.rules.turn(x.s); } catch { return null; }
    return x;
  }
  store() {
    try { if (this.ctx.save) this.ctx.save({ g: this.ctx.gameId, q: this.seq, ids: this.players.map((p) => p.id).join(), s: this.s }); } catch { /* Speicher voll oder gesperrt: Das Spiel läuft trotzdem weiter. */ }
  }

  // ---------- Netz ----------
  toAll(o) { try { this.room.sendGame({ u: 'p', g: this.ctx.gameId, ...o }); } catch { /* ohne Netz */ } }
  to(id, o) { try { this.room.sendTo(id, { u: 'p', g: this.ctx.gameId, ...o }); } catch { /* ohne Netz */ } }
  allowed(from) {
    const t = this.now();
    const b = this.bucket.get(from) || { n: 14, t };
    b.n = Math.min(14, b.n + (t - b.t) / this.refill); b.t = t;
    this.bucket.set(from, b);
    if (b.n < 1) return false;
    b.n--;
    return true;
  }
  receive({ from, data, priv }) {
    // Nur einzeln zugestellte Nachrichten haben einen geprüften Absender.
    if (!priv || !data || data.u !== 'p' || data.g !== this.ctx.gameId || from === this.ctx.me || !this.allowed(from)) return;
    const seat = this.players.findIndex((p) => !p.bot && p.id === from);
    if (seat < 0) {
      if (data.k === 'h' && (this.watchers.has(from) || this.watchers.size < 24)) { this.watchers.set(from, this.now()); this.sendView(from, null); }
      return;
    }
    if (data.k === 'h') { this.sendView(from, seat); return; }
    if (data.k === 'w') { this.setProxy(seat, false); return; }
    if (data.k !== 'a' || typeof data.id !== 'string' || data.id.length > 24) return;
    const seen = this.acks.get(from) || [];
    if (!seen.includes(data.id)) {
      seen.push(data.id); if (seen.length > 8) seen.shift();
      this.acks.set(from, seen);
      const err = this.tryAction(seat, data.a, data.q);
      this.errs.set(from, err ? { id: data.id, msg: err } : null);
      if (!err) return; // changed() hat die neue Sicht schon verteilt
    }
    this.sendView(from, seat);
  }
  sendView(id, seat) {
    const seen = this.acks.get(id);
    this.to(id, { k: 'v', ...this.pack(seat), ack: seen ? seen[seen.length - 1] : undefined, err: this.errs.get(id) || undefined });
  }
  // v: Sicht des Spiels, m: was für alle Spiele gleich ist.
  pack(seat) {
    return { v: this.rules.view(this.s, seat), m: { q: this.seq, me: seat, left: this.deadline === null ? null : Math.max(0, this.deadline - this.now()), away: this.players.map((_, i) => this.standIn(i)) } };
  }

  // ---------- Züge ----------
  // q: Stand, auf den sich der Zug bezieht. Ist seitdem etwas Wichtiges passiert, gilt er nicht mehr.
  tryAction(seat, a, q) {
    if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.t !== 'string') return 'Ungültiger Zug';
    try { if (JSON.stringify(a).length > MAX_ACTION) return 'Ungültiger Zug'; } catch { return 'Ungültiger Zug'; }
    const free = !!this.rules.free && this.rules.free(a);
    if (!free && !(Number.isInteger(q) && q >= this.barrier)) return 'Zu spät, es ist schon weitergegangen';
    return this.apply(seat, a);
  }
  // Das Spiel darf den übergebenen Stand verändern: Bei einem Fehler wird er verworfen.
  apply(seat, a) {
    const next = copy(this.s);
    const before = this.situation(this.s);
    try {
      this.rules.act(next, seat, copy(a), this.rnd);
    } catch (e) {
      if (e instanceof RuleError) return e.message || 'Das geht gerade nicht';
      console.error(e);
      return 'Das hat nicht geklappt';
    }
    this.s = next;
    this.seq++;
    if (before === null || before !== this.situation(next)) this.barrier = this.seq;
    this.changed();
    return null;
  }
  // Ohne rules.situation macht jeder Zug die Züge ungültig, die noch vom alten Stand ausgehen.
  situation(s) { return this.rules.situation ? JSON.stringify(this.rules.situation(s)) : null; }
  act(a) {
    if (this.seat < 0) return;
    const err = this.tryAction(this.seat, a, this.seq);
    if (err) { this.onStatus({ err }); this.poke(); }
  }
  get busy() { return false; }
  // Spielleiter lässt für jemanden einen Computer spielen (oder gibt den Platz zurück).
  setProxy(seat, on) {
    if (!this.players[seat] || this.players[seat].bot || (seat === this.seat && on)) return;
    if (on) this.proxy.add(seat); else if (!this.proxy.delete(seat)) return;
    this.changed();
  }
  changed() { this.store(); this.plan(); this.share(); }
  share() {
    this.players.forEach((p, i) => { if (!p.bot && p.id !== this.ctx.me) this.sendView(p.id, i); });
    for (const [id, t] of this.watchers) { if (this.now() - t > 60000) this.watchers.delete(id); else this.sendView(id, null); }
    this.poke();
  }
  poke() { const x = copy(this.pack(this.seat < 0 ? null : this.seat)); this.onView(x.v, x.m); }

  // ---------- Computer und Vertretung ----------
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); return t; }
  clear() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); }
  // null: spielt selbst. 'offline' oder 'computer': Ein Computer spielt für diesen Menschen.
  standIn(i) {
    const p = this.players[i];
    if (p.bot || i === this.seat) return null;
    if (this.proxy.has(i)) return 'computer';
    const a = this.away.get(p.id);
    return a && this.now() - a.t >= a.ms ? 'offline' : null;
  }
  // Stufe, mit der ein Platz gerade von selbst spielt, sonst null.
  auto(i) { const p = this.players[i]; return p.bot ? p.lvl || 'mittel' : this.standIn(i) ? 'mittel' : null; }
  presence() {
    let flip = false;
    this.players.forEach((p, i) => {
      if (p.bot || i === this.seat) return;
      const on = !this.room.isOnline || this.room.isOnline(p.id);
      const ms = !on ? GONE_MS : this.room.isAway && this.room.isAway(p.id) ? HIDDEN_MS : 0;
      const a = this.away.get(p.id);
      if (!ms) { if (this.away.delete(p.id)) flip = true; return; }
      if (a && a.ms === ms) return;
      this.away.set(p.id, { t: a ? a.t : this.now(), ms });
      flip = true;
    });
    if (flip) { this.plan(); this.share(); }
  }
  plan() {
    this.clear();
    const run = ++this.run;
    const { s, rules } = this;
    const w = rules.over(s) ? [] : rules.turn(s);
    // Etwas passiert von selbst, zum Beispiel wird eine Runde nach kurzer Pause abgeräumt.
    const self = rules.auto ? rules.auto(s) : null;
    if (self) this.later(Math.max(0, self.ms) * (this.delay || 0), () => { if (run === this.run) this.report(-1, this.apply(-1, self.a), self.a); });
    // Zugzeit gilt nur für Menschen, die gerade etwas tun müssen.
    const sec = rules.clock ? rules.clock(s) : 0;
    const key = this.barrier + ':' + w.join();
    if (!sec || !w.some((i) => !this.auto(i))) { this.deadline = null; this.dkey = null; } else if (this.dkey !== key || this.deadline === null) { this.dkey = key; this.deadline = this.now() + sec * 1000; }
    if (this.deadline !== null) this.later(Math.max(50, this.deadline - this.now()), () => { const i = w.find((x) => !this.auto(x)); if (i !== undefined) this.step(i, 'mittel', run); });
    if (rules.over(s)) return;
    for (const a of this.away.values()) { const rest = a.t + a.ms - this.now(); if (rest > 0) this.later(rest + 30, () => { this.plan(); this.share(); }); }
    // Reaktionen außer der Reihe, je Stand einmal gewürfelt.
    if (rules.react) this.players.forEach((_, i) => {
      const lvl = this.auto(i);
      if (!lvl || w.includes(i)) return;
      const r = rules.react(s, i, lvl, this.rnd);
      if (r) this.later((r.ms || 1000) * this.delay, () => { if (run === this.run) this.apply(i, r.a); });
    });
    const i = w.find((x) => this.auto(x));
    if (i === undefined) return;
    const ms = rules.think ? rules.think(s, i, this.rnd) : 850 + this.rnd.int(650);
    this.later(ms * this.delay, () => this.step(i, this.auto(i) || 'mittel', run));
  }
  async step(i, lvl, run) {
    if (run !== this.run) return;
    let a = null;
    // Der Computer entscheidet nach der Sicht seines Platzes, nicht nach dem vollen Stand.
    try { a = await this.rules.bot(copy(this.rules.view(this.s, i)), lvl, this.rnd, { stop: () => run !== this.run }); } catch (e) { console.error(e); }
    if (run !== this.run) return;
    this.report(i, a ? this.apply(i, a) : 'kein Zug', a);
  }
  // Darf nie vorkommen. Falls doch, hängt der Tisch nicht: rules.safe liefert einen Zug, der immer geht.
  report(i, err, a) {
    if (!err) return;
    console.error('Zug abgelehnt', i, a, err);
    if (i >= 0 && this.rules.safe) this.apply(i, this.rules.safe(copy(this.rules.view(this.s, i))));
  }
  back() {}
  stop() {
    this.run++;
    this.clear();
    clearInterval(this.beat);
    for (const f of this.off) if (typeof f === 'function') f();
  }
}

// ---------- Mitspieler ----------
export class Client {
  constructor(ctx, rules, { onView, onStatus = () => {} }, { now = () => Date.now(), resend = RESEND_MS, ask = ASK_MS } = {}) {
    Object.assign(this, { ctx, rules, onView, onStatus, now, resend, ask });
    this.room = ctx.room; this.host = ctx.host;
    this.isHost = false;
    this.v = null; this.m = null; this.out = null; this.lost = false;
    this.heard = this.now(); this.asked = 0;
    this.off = [this.room.on('game', (m) => this.receive(m)), this.room.on('update', () => this.check())];
    // Aus dem Hintergrund zurück: sofort den neuen Stand holen.
    if (typeof document !== 'undefined') {
      const f = () => { if (!document.hidden) this.hello(); };
      document.addEventListener('visibilitychange', f);
      this.off.push(() => document.removeEventListener('visibilitychange', f));
    }
    this.hello();
    this.beat = setInterval(() => this.tick(), Math.min(500, resend));
  }
  send(o) { try { this.room.sendTo(this.host, { u: 'p', g: this.ctx.gameId, ...o }); } catch { /* nächster Versuch folgt */ } }
  hello() { this.asked = this.now(); this.send({ k: 'h' }); }
  receive({ from, data, priv }) {
    if (from !== this.host || !data || data.u !== 'p' || data.g !== this.ctx.gameId) return;
    if (data.k === 's') {
      if (Number.isInteger(data.q) && (!this.m || data.q !== this.m.q) && this.now() - this.asked > this.ask) this.hello();
      this.alive();
      return;
    }
    const m = data.m;
    if (!priv || data.k !== 'v' || !data.v || typeof data.v !== 'object' || !m || !Number.isInteger(m.q) || !Array.isArray(m.away)) return;
    this.alive();
    if (this.out && data.ack === this.out.id) {
      const err = data.err && data.err.id === this.out.id ? String(data.err.msg).slice(0, 160) : null;
      this.out = null;
      if (err) this.onStatus({ err });
    }
    if (this.m && m.q < this.m.q) return; // Überholte Nachricht
    if (this.rules.valid && !this.rules.valid(data.v)) return;
    this.v = data.v; this.m = m;
    this.poke();
  }
  alive() { this.heard = this.now(); this.check(); }
  check() {
    const quiet = this.now() - this.heard;
    const lost = quiet > LOST_MS || (quiet > 5000 && (!!this.room.hostGone || (!!this.room.isOnline && !this.room.isOnline(this.host))));
    if (lost !== this.lost) { this.lost = lost; this.onStatus({ lost }); if (!lost) this.hello(); }
  }
  tick() {
    const t = this.now();
    if (this.out && t - this.out.t > this.resend) {
      if (this.out.tries >= 14) { this.out = null; this.onStatus({ err: 'Der Spielleiter antwortet nicht. Versuch es gleich noch einmal.' }); this.poke(); } else { this.out.t = t; this.out.tries++; this.send(this.out.msg); }
    }
    if (!this.v && t - this.asked > 1500) this.hello();
    this.check();
  }
  // Solange ein Zug unterwegs ist, wartet der nächste (außer rules.free).
  act(a) {
    if (!this.v || this.m.me === null) return;
    const free = !!this.rules.free && this.rules.free(a);
    if (this.out && !free) return;
    const id = newId();
    const msg = { k: 'a', id, q: this.m.q, a };
    if (this.out) { this.send(msg); return; }
    this.out = { id, msg, t: this.now(), tries: 0 };
    this.send(msg);
  }
  get busy() { return !!this.out; }
  back() { this.send({ k: 'w' }); } // Platz vom Computer zurückholen
  setProxy() {}
  poke() { if (this.v) this.onView(this.v, this.m); }
  stop() {
    clearInterval(this.beat);
    for (const f of this.off) if (typeof f === 'function') f();
  }
}
