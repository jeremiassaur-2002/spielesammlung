// Uno: Verbindung zwischen Tisch und Spielleiter.
// Der volle Spielstand liegt nur beim Spielleiter. Jedes andere Handy bekommt per sendTo (verschlüsselt, Absender
// geprüft) allein seine eigene Sicht. Züge gehen als Wunsch an den Spielleiter; er prüft sie und verteilt neu.
import { createGame, applyAction, waiting, legalFor, inPlay, topOf, believer, stir, RuleError } from './engine.js';
import { viewFor } from './view.js';
import { botAction, botThink, botReaction, botCallsUno, levelKind } from './bots.js';
import { normalize } from './config.js';
import { isFace, COLOR_NAMES } from './cards.js';

const TAG = 'uno';
const HELLO_MS = 4000; // Pulsschlag des Spielleiters; daran merkt ein Mitspieler, dass ihm eine Sicht fehlt
const ASK_MS = 900; // so oft fragt ein Mitspieler deshalb höchstens nach
const REFILL_MS = 220; // je Gerät eine Nachricht, dazu ein Vorrat von 14
const RESEND_MS = 1300;
const LOST_MS = 13000;
const GONE_MS = 1500; // offline (der Raum meldet das selbst erst nach einer Weile)
const HIDDEN_MS = 25000; // App nur im Hintergrund: kurz warten, vielleicht ist es gleich zurück
const cryptoWords = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)));
const newId = () => cryptoWords(2).map((x) => x.toString(36)).join('');

// Nur bekannte Felder mit bekannten Typen kommen aus dem Netz in die Regeln.
const TYPES = new Set(['play', 'draw', 'pass', 'take', 'doubt', 'believe', 'press', 'color', 'place', 'accuse', 'done', 'give', 'uno', 'catch']);
export function cleanAction(a) {
  if (!a || typeof a !== 'object' || !TYPES.has(a.t)) return null;
  const out = { t: a.t };
  if (Number.isInteger(a.card) && a.card >= 0 && a.card < 1000) out.card = a.card;
  if (Number.isInteger(a.target) && a.target >= 0 && a.target < 32) out.target = a.target;
  if (typeof a.color === 'string' && a.color.length === 1) out.color = a.color;
  if (typeof a.claim === 'string' && a.claim.length <= 10) out.claim = a.claim;
  if (Array.isArray(a.cards) && a.cards.length <= 400 && a.cards.every((x) => Number.isInteger(x) && x >= 0 && x < 1000)) out.cards = a.cards.slice();
  return out;
}

// Gemeinsamer Rahmen: gibt { act, next, view, stop, … } zurück. onView bekommt immer nur die eigene Sicht.
export function openSession(ctx, handlers) {
  const host = ctx.host;
  return ctx.isHost ? new Host(ctx, host, handlers) : new Client(ctx, host, handlers);
}

// ---------- Spielleiter ----------
export class Host {
  constructor(ctx, host, { onView, onStatus = () => {} }, { delay = 1, now = () => Date.now(), pulse = HELLO_MS, refill = REFILL_MS } = {}) {
    this.ctx = ctx; this.room = ctx.room; this.onView = onView; this.onStatus = onStatus;
    this.delay = delay; this.now = now; this.refill = refill;
    this.isHost = true;
    this.timers = new Set();
    this.watchers = new Map(); // Zuschauer: Gerät → zuletzt gehört
    this.acks = new Map(); // Gerät → letzte Zug-Kennungen
    this.errs = new Map();
    this.bucket = new Map();
    this.away = new Map(); // Gerät → { t: seit wann weg, ms: wie lange der Tisch wartet }
    this.proxy = new Set(); // Plätze, für die der Spielleiter einen Computer spielen lässt
    this.run = 0;
    this.barrier = 0;
    this.deadline = null;
    const saved = this.restore();
    this.s = saved || this.fresh();
    this.seat = this.s.players.findIndex((p) => p.id === ctx.me);
    if (this.room.on) {
      this.off = [
        this.room.on('game', (m) => this.receive(m)),
        this.room.on('update', () => this.presence()),
      ];
    }
    this.beat = setInterval(() => { this.presence(); this.toAll({ k: 's', q: this.s.seq }); }, pulse);
    this.changed(null);
  }

  fresh() {
    const players = this.ctx.roster.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, lvl: p.lvl }));
    return createGame({ seed: cryptoWords(4), players, cfg: normalize(this.ctx.cfg) });
  }

  // Nach einem Neuladen geht es genau dort weiter.
  restore() {
    let x = null;
    try { x = this.ctx.load && this.ctx.load(); } catch { return null; }
    if (!x || x.g !== this.ctx.gameId || !x.s || x.s.v !== 1) return null;
    const ids = this.ctx.roster.map((p) => p.id).join();
    if (!Array.isArray(x.s.players) || x.s.players.map((p) => p.id).join() !== ids) return null;
    try { viewFor(x.s, 0); } catch { return null; }
    return x.s;
  }
  store() { try { if (this.ctx.save) this.ctx.save({ g: this.ctx.gameId, s: this.s }); } catch { /* Speicher voll oder gesperrt: Das Spiel läuft trotzdem weiter. */ } }

  // ---------- Netz ----------
  toAll(o) { try { this.room.sendGame({ u: TAG, g: this.ctx.gameId, ...o }); } catch { /* ohne Netz */ } }
  to(id, o) { try { this.room.sendTo(id, { u: TAG, g: this.ctx.gameId, ...o }); } catch { /* ohne Netz */ } }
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
    if (!priv || !data || data.u !== TAG || data.g !== this.ctx.gameId || from === this.ctx.me || !this.allowed(from)) return;
    const seat = this.s.players.findIndex((p) => !p.bot && p.id === from);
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
      const a = cleanAction(data.a);
      const err = a ? this.tryAction(seat, a, data.q, data.a) : 'Ungültiger Zug';
      this.errs.set(from, err ? { id: data.id, msg: err } : null);
      if (!err) return; // changed() hat die neue Sicht schon verteilt
    }
    this.sendView(from, seat);
  }
  sendView(id, seat) {
    const seen = this.acks.get(id);
    const err = this.errs.get(id);
    this.to(id, { k: 'v', v: this.view(seat), ack: seen ? seen[seen.length - 1] : undefined, err: err || undefined });
  }
  view(seat) {
    const v = viewFor(this.s, seat);
    v.history = v.history.slice(-20);
    v.left = this.deadline === null ? null : Math.max(0, this.deadline - this.now());
    this.s.players.forEach((p, i) => { const st = this.standIn(i); if (st) v.players[i].away = st; });
    return v;
  }

  // ---------- Züge ----------
  // q: Stand, auf den sich der Zug bezieht. Ist seitdem etwas Wichtiges passiert, gilt er nicht mehr.
  tryAction(seat, a, q, raw = {}) {
    const free = a.t === 'uno' || a.t === 'catch';
    if (!free && !(Number.isInteger(q) && q >= this.barrier)) return 'Zu spät, es ist schon weitergegangen';
    if (a.t === 'catch' && Number.isInteger(raw.who) && raw.who !== this.s.open) return 'Zu spät, es ist schon weitergegangen';
    return this.apply({ ...a, seat });
  }
  apply(a) {
    const before = this.s;
    let s;
    try {
      stir(before, cryptoWords(4));
      s = applyAction(before, a);
    } catch (e) {
      if (e instanceof RuleError) return e.message;
      console.error(e);
      return 'Das hat nicht geklappt';
    }
    this.s = s;
    this.changed(before);
    return null;
  }
  act(a) {
    const c = cleanAction(a);
    if (!c || this.seat < 0) return;
    const err = this.tryAction(this.seat, c, a.q === undefined ? this.s.seq : a.q, a);
    if (err) { this.onStatus({ err }); this.onView(this.view(this.seat)); }
  }
  next() { return this.apply({ t: 'next' }); }
  // Spielleiter lässt für jemanden einen Computer spielen (oder gibt den Platz zurück).
  setProxy(seat, on) {
    if (!this.s.players[seat] || this.s.players[seat].bot || seat === this.seat && on) return;
    if (on) this.proxy.add(seat); else if (!this.proxy.delete(seat)) return;
    this.changed(this.s);
  }

  // Verteilt den neuen Stand und plant, was ohne Menschen weitergeht.
  changed(before) {
    if (!before || situation(before) !== situation(this.s)) this.barrier = this.s.seq;
    this.store();
    this.plan();
    this.share();
  }
  share() {
    for (let i = 0; i < this.s.n; i++) { const p = this.s.players[i]; if (!p.bot && p.id !== this.ctx.me) this.sendView(p.id, i); }
    for (const [id, t] of this.watchers) { if (this.now() - t > 60000) this.watchers.delete(id); else this.sendView(id, null); }
    this.onView(this.view(this.seat < 0 ? null : this.seat));
  }

  // ---------- Computer und Vertretung ----------
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); return t; }
  clear() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); }
  standIn(i) {
    const p = this.s.players[i];
    if (p.bot || i === this.seat) return null;
    if (this.proxy.has(i)) return 'computer';
    const a = this.away.get(p.id);
    return a && this.now() - a.t >= a.ms ? 'offline' : null;
  }
  // Stufe, mit der ein Platz gerade von selbst spielt, sonst null.
  auto(i) { const p = this.s.players[i]; return p.bot ? p.lvl || 'mittel' : this.standIn(i) ? this.s.cfg.standIn : null; }
  humanCan(fn) { return this.s.players.some((p, i) => !this.auto(i) && fn(i)); }
  presence() {
    let flip = false;
    this.s.players.forEach((p, i) => {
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
    const s = this.s;
    const w = waiting(s);
    // Zugzeit gilt nur für Menschen, die gerade etwas tun müssen.
    const key = s.phase + ':' + w.join() + ':' + s.turn + ':' + (s.phase === 'press' ? s.press.left : '') + ':' + s.round;
    if (!s.cfg.timer || !w.some((i) => !this.auto(i))) { this.deadline = null; this.dkey = null; } else if (this.dkey !== key || this.deadline === null) { this.dkey = key; this.deadline = this.now() + s.cfg.timer * 1000; }
    if (this.deadline !== null) this.later(Math.max(50, this.deadline - this.now()), () => { for (const i of w) if (!this.auto(i)) { this.step(i, s.cfg.standIn, true, run); return; } });
    if (s.phase === 'end') return;
    for (const a of this.away.values()) { const rest = a.t + a.ms - this.now(); if (rest > 0) this.later(rest + 30, () => { this.plan(); this.share(); }); }
    // Reaktionen außer der Reihe, je Stand einmal gewürfelt.
    let quick = Infinity;
    for (let i = 0; i < s.n; i++) {
      const lvl = this.auto(i);
      if (!lvl || w.includes(i)) continue;
      const a = botReaction(s, i, lvl);
      if (!a) continue;
      const ms = (a.t === 'catch' ? 1100 : a.t === 'doubt' ? 1800 : 500) + Math.random() * 1100;
      quick = Math.min(quick, ms);
      this.later(ms * this.delay, () => { if (run === this.run) this.apply(a); });
    }
    const i = w.find((x) => this.auto(x));
    if (i === undefined) return;
    let ms = 850 + Math.random() * 650;
    if (s.phase === 'press' || s.phase === 'place' || s.phase === 'give') ms = 550 + Math.random() * 350;
    // Große Runden: Die Computer spielen flotter, sonst wartet man zu lange.
    if (s.n > 8) ms *= 0.65; else if (s.n > 5) ms *= 0.85;
    // Menschen brauchen Zeit zum Eingreifen: UNO erwischen, Ansagen anzweifeln, dazwischenwerfen.
    if (s.phase === 'claim') ms = this.humanCan((x) => x !== s.claim.seat && x !== believer(s) && inPlay(s, x)) ? 4200 : 1300;
    if (s.open !== null && this.humanCan((x) => legalFor(s, x).catch === s.open || legalFor(s, x).uno)) ms = Math.max(ms, 2800);
    // Immer gleich lang, sonst verriete die Pause, dass jemand die passende Karte hat.
    if (s.cfg.jump && this.humanCan((x) => inPlay(s, x))) ms = Math.max(ms, 1700);
    if (quick < Infinity) ms = Math.max(ms, quick + 300);
    // Sind nur noch Computer im Spiel, geht es zügig zu Ende.
    if (!this.humanCan((x) => inPlay(s, x))) ms *= 0.45;
    this.later(ms * this.delay, () => this.step(i, this.auto(i) || s.cfg.standIn, false, run));
  }

  async step(i, lvl, quick, run) {
    if (run !== this.run) return;
    const s = this.s;
    const slow = levelKind(lvl) === 'schwer' || levelKind(lvl) === 'alle';
    const a = quick || !slow || !this.delay ? botAction(s, i, lvl, { rounds: quick ? 10 : 24 }) : await botThink(s, i, lvl, { budgetMs: 420, stop: () => run !== this.run });
    if (run !== this.run) return;
    if (botCallsUno(s, i, lvl) && a.t === 'play') {
      stir(this.s, cryptoWords(4));
      try { this.s = applyAction(this.s, { t: 'uno', seat: i }); } catch { /* schon gerufen */ }
    }
    const err = this.apply({ ...a, seat: i });
    // Darf nie vorkommen. Falls doch, hängt der Tisch nicht: Ein einfacher Zug geht immer.
    if (err) { console.error('Computerzug abgelehnt', a, err); this.apply(botAction(this.s, waiting(this.s)[0], 'mittel')); }
  }

  poke() { this.onView(this.view(this.seat < 0 ? null : this.seat)); }
  stop() {
    this.run++;
    this.clear();
    clearInterval(this.beat);
    for (const f of this.off || []) if (typeof f === 'function') f();
  }
}
// Die Lage, auf die sich ein Zug bezieht. Rufe und gleichzeitiges Ablegen der anderen ändern sie nicht.
const situation = (s) => JSON.stringify([s.round, s.phase, s.turn, topOf(s), s.color, s.dir, s.side, s.pending && s.pending.n, s.claim && s.claim.id, s.press && s.press.left, s.lc && s.lc.by]);

// Prüft eine Sicht, bevor der Tisch sie zeichnet: nur bekannte Karten und Farben, Zahlen dort, wo Zahlen hingehören.
const int = Number.isInteger;
const hue = (c) => c === null || c === undefined || c === '' || (typeof c === 'string' && Object.hasOwn(COLOR_NAMES, c));
const some = (o, fn) => o === null || o === undefined || (typeof o === 'object' && fn(o));
export function looksRight(v) {
  const seat = (i) => int(i) && i >= 0 && i < v.n;
  const seats = (a) => Array.isArray(a) && a.every(seat);
  return !!v && typeof v === 'object' && int(v.seq) && int(v.n) && v.n >= 2 && v.n <= 16
    && Array.isArray(v.players) && v.players.length === v.n && v.players.every((p) => p && typeof p.name === 'string' && int(p.count) && int(p.score) && int(p.wins)
      && (p.backs === undefined || (Array.isArray(p.backs) && p.backs.length === p.count && p.backs.every(isFace))))
    && (v.me === null || seat(v.me)) && (v.turn === null || seat(v.turn)) && (v.side === 0 || v.side === 1) && (v.dir === 1 || v.dir === -1)
    && isFace(v.top) && hue(v.color) && seats(v.waiting) && (v.winners === null || seats(v.winners))
    && some(v.pending, (p) => hue(p.color)) && some(v.press, (p) => seat(p.by) && seat(p.to))
    && some(v.claim, (c) => seat(c.seat) && isFace(c.f) && hue(c.color)) && some(v.lc, (l) => seats(l.placed) && hue(l.color))
    && Array.isArray(v.hand) && v.hand.every((c) => c && int(c.id) && isFace(c.f) && (c.o === undefined || isFace(c.o)))
    && some(v.legal, (l) => Array.isArray(l.plays) && Array.isArray(l.jump) && some(l.give, (g) => seat(g.to) && int(g.n)))
    && Array.isArray(v.ev) && v.ev.every((e) => e && int(e.i) && hue(e.color) && (e.f === undefined || isFace(e.f)) && ['seat', 'to', 'by', 'from', 'target'].every((k) => e[k] === undefined || e[k] === null || seat(e[k])))
    && Array.isArray(v.history) && v.history.every((h) => h && seats(h.winners));
}

// ---------- Mitspieler ----------
export class Client {
  constructor(ctx, host, { onView, onStatus = () => {} }, { now = () => Date.now(), resend = RESEND_MS, ask = ASK_MS } = {}) {
    this.resend = resend; this.ask = ask;
    this.ctx = ctx; this.room = ctx.room; this.host = host; this.onView = onView; this.onStatus = onStatus; this.now = now;
    this.isHost = false;
    this.v = null; this.out = null; this.lost = false;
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
  send(o) { try { this.room.sendTo(this.host, { u: TAG, g: this.ctx.gameId, ...o }); } catch { /* nächster Versuch folgt */ } }
  hello() { this.asked = this.now(); this.send({ k: 'h', q: this.v ? this.v.seq : 0 }); }
  receive({ from, data, priv }) {
    if (from !== this.host || !data || data.u !== TAG || data.g !== this.ctx.gameId) return;
    if (data.k === 's') {
      // Der Pulsschlag ist nicht geprüft. Er darf deshalb nur dazu führen, dass wir nachfragen.
      if (Number.isInteger(data.q) && (!this.v || data.q !== this.v.seq) && this.now() - this.asked > this.ask) this.hello();
      this.alive();
      return;
    }
    if (!priv || data.k !== 'v' || !data.v || typeof data.v !== 'object') return;
    this.alive();
    if (this.out && data.ack === this.out.id) {
      const err = data.err && data.err.id === this.out.id ? String(data.err.msg).slice(0, 160) : null;
      this.out = null;
      if (err) this.onStatus({ err });
    }
    if (!looksRight(data.v)) return;
    if (this.v && data.v.seq < this.v.seq) return; // Überholte Nachricht
    this.v = { ...data.v, cfg: normalize(data.v.cfg) };
    this.onView(this.v);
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
  // Solange ein Zug unterwegs ist, wartet der nächste (außer UNO und Erwischen).
  act(a) {
    if (!this.v) return;
    if (this.out && a.t !== 'uno' && a.t !== 'catch') return;
    const id = newId();
    const msg = { k: 'a', id, q: a.q === undefined ? this.v.seq : a.q, a: { ...a, q: undefined } };
    if (this.out) { this.send(msg); return; }
    this.out = { id, msg, t: this.now(), tries: 0 };
    this.send(msg);
  }
  get busy() { return !!this.out; }
  back() { this.send({ k: 'w' }); }
  poke() { if (this.v) this.onView(this.v); }
  stop() {
    clearInterval(this.beat);
    for (const f of this.off) if (typeof f === 'function') f();
  }
}
