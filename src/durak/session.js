// Durak: Verbindung zwischen Tisch und Spielleiter.
// Der volle Spielstand liegt nur beim Spielleiter. Jedes andere Handy bekommt per sendTo (verschlüsselt, Absender
// geprüft) allein seine eigene Sicht. Züge gehen als Wunsch an den Spielleiter; er prüft sie und verteilt neu.
import { createGame, applyAction, waiting, stageOf, layable, RuleError } from './engine.js';
import { viewFor, looksRight } from './view.js';
import { botAction, botThink, levelKind } from './bots.js';
import { normalize } from './config.js';
import { isCard } from './cards.js';

const TAG = 'durak';
const HELLO_MS = 4000; // Pulsschlag des Spielleiters; daran merkt ein Mitspieler, dass ihm eine Sicht fehlt
const ASK_MS = 900; // so oft fragt ein Mitspieler deshalb höchstens nach
const REFILL_MS = 220; // je Gerät eine Nachricht, dazu ein Vorrat von 14
const RESEND_MS = 1300;
const LOST_MS = 13000;
const GONE_MS = 1500; // offline (der Raum meldet das selbst erst nach einer Weile)
const HIDDEN_MS = 25000; // App nur im Hintergrund: kurz warten, vielleicht ist es gleich zurück
const cryptoWords = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)));
const newId = () => cryptoWords(2).map((x) => x.toString(36)).join('');
const LATE = 'Zu spät, es ist schon weitergegangen.';

// Nur bekannte Felder mit bekannten Typen kommen aus dem Netz in die Regeln.
const TYPES = new Set(['lay', 'beat', 'shift', 'take', 'done', 'swap']);
export function cleanAction(a) {
  if (!a || typeof a !== 'object' || !TYPES.has(a.t)) return null;
  const out = { t: a.t };
  if (isCard(a.card)) out.card = a.card;
  if (isCard(a.on)) out.on = a.on;
  if (Array.isArray(a.cards) && a.cards.length <= 6 && a.cards.every(isCard)) out.cards = a.cards.slice();
  return out;
}

export function openSession(ctx, handlers) {
  return ctx.isHost ? new Host(ctx, handlers) : new Client(ctx, handlers);
}

// ---------- Spielleiter ----------
export class Host {
  constructor(ctx, { onView, onStatus = () => {} }, { delay = 1, now = () => Date.now(), pulse = HELLO_MS, refill = REFILL_MS } = {}) {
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
    this.deadline = null;
    this.pace = { tab: -1, at: 0, extra: [] };
    this.s = this.restore() || createGame({ seed: cryptoWords(8), players: ctx.roster, cfg: ctx.cfg });
    this.seat = this.s.players.findIndex((p) => p.id === ctx.me);
    this.off = [this.room.on('game', (m) => this.receive(m)), this.room.on('update', () => this.presence())];
    this.beat = setInterval(() => { this.presence(); this.toAll({ k: 's', q: this.s.seq }); }, pulse);
    this.changed(null);
  }

  // Nach einem Neuladen geht es genau dort weiter.
  restore() {
    let x = null;
    try { x = this.ctx.load && this.ctx.load(); } catch { return null; }
    if (!x || x.g !== this.ctx.gameId || !x.s || x.s.v !== 1 || !Array.isArray(x.s.players)) return null;
    if (x.s.players.map((p) => p.id).join() !== this.ctx.roster.map((p) => p.id).join()) return null;
    try { if (!looksRight(viewFor(x.s, 0))) return null; } catch { return null; }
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
      const seq = this.s.seq;
      const err = this.tryAction(seat, data.a, data);
      this.errs.set(from, err ? { id: data.id, msg: err } : null);
      if (this.s.seq !== seq) return; // changed() hat die neue Sicht schon verteilt
    }
    this.sendView(from, seat);
  }
  sendView(id, seat) {
    const seen = this.acks.get(id);
    this.to(id, { k: 'v', v: this.view(seat), ack: seen ? seen[seen.length - 1] : undefined, err: this.errs.get(id) || undefined });
  }
  view(seat) {
    const v = viewFor(this.s, seat);
    v.left = this.deadline === null || (v.stage === 'more' && !(v.legal && v.legal.act && v.legal.lay.length)) ? null : Math.max(0, this.deadline - this.now());
    this.s.players.forEach((p, i) => { const st = this.standIn(i); if (st) v.players[i].away = st; });
    return v;
  }

  // ---------- Züge ----------
  // b: Angriff, auf den sich der Zug bezieht. q: Stand des Tisches, wichtig nur für „fertig“.
  tryAction(seat, raw, { b, q }) {
    const a = cleanAction(raw);
    if (!a) return 'Ungültiger Zug';
    if (b !== this.s.bout) return LATE;
    if (a.t === 'done' && q !== this.s.tab) return 'Es ist gerade etwas dazugekommen.';
    return this.apply({ ...a, seat });
  }
  apply(a) {
    const before = this.s;
    let s;
    try { s = applyAction(before, a); } catch (e) {
      if (e instanceof RuleError) return e.message;
      console.error(e);
      return 'Das hat nicht geklappt.';
    }
    this.s = s;
    this.changed(before);
    return null;
  }
  act(a) {
    if (this.seat < 0) return;
    const err = this.tryAction(this.seat, a, { b: a.b === undefined ? this.s.bout : a.b, q: a.q === undefined ? this.s.tab : a.q });
    if (err) { this.onStatus({ err }); this.poke(); }
  }
  next() { return this.apply({ t: 'next', seed: cryptoWords(8) }); }
  // Spielleiter lässt für jemanden einen Computer spielen (oder gibt den Platz zurück).
  setProxy(seat, on) {
    if (!this.s.players[seat] || this.s.players[seat].bot || (seat === this.seat && on)) return;
    if (on) this.proxy.add(seat); else if (!this.proxy.delete(seat)) return;
    this.changed(null);
  }

  // Verteilt den neuen Stand und plant, was ohne Menschen weitergeht.
  changed(before) {
    this.store();
    this.plan();
    if (!before || before.seq !== this.s.seq) this.share(); else this.poke();
  }
  share() {
    this.s.players.forEach((p, i) => { if (!p.bot && i !== this.seat) this.sendView(p.id, i); });
    for (const [id, t] of this.watchers) { if (this.now() - t > 60000) this.watchers.delete(id); else this.sendView(id, null); }
    this.poke();
  }
  poke() { this.onView(this.view(this.seat < 0 ? null : this.seat)); }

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
  auto(i) { const p = this.s.players[i]; return p.bot ? levelKind(p.lvl) : this.standIn(i) ? this.s.cfg.standIn : null; }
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
    const st = stageOf(s);
    const t = this.now();
    if (this.pace.tab !== s.tab || this.pace.round !== s.round) this.pace = { tab: s.tab, round: s.round, at: t, extra: s.players.map(() => Math.random()) };
    for (const a of this.away.values()) { const rest = a.t + a.ms - t; if (rest > 0) this.later(rest + 30, () => { this.plan(); this.share(); }); }
    if (st === 'end') { this.deadline = null; return; }
    // Zugzeit gilt nur für Menschen, die gerade etwas entscheiden müssen.
    const key = s.round + ':' + s.tab;
    const idle = (i) => !this.auto(i) && st === 'more' && !layable(s, i).length;
    const human = w.filter((i) => !this.auto(i) && !idle(i));
    if (!s.cfg.timer || !human.length) { this.deadline = null; this.dkey = null; } else if (this.dkey !== key || this.deadline === null) { this.dkey = key; this.deadline = t + s.cfg.timer * 1000; }
    if (this.deadline !== null) this.later(Math.max(50, this.deadline - t), () => { if (run === this.run) this.expire(human); });

    // Sind nur noch Computer im Spiel, geht es zügig zu Ende.
    const speed = this.delay * (s.players.some((p, i) => !s.out[i] && !this.auto(i)) ? 1 : 0.4);
    const boss = st === 'more' && w.includes(s.att) && !this.auto(s.att); // Der Angreifer legt zuerst nach, wenn er ein Mensch ist.
    for (const i of w) {
      const lvl = this.auto(i);
      let ms;
      if (idle(i)) ms = 900 + this.pace.extra[i] * 1300; // Wer nichts nachlegen kann, muss nichts tippen. Die Pause verrät nichts.
      else if (!lvl) continue;
      else if (st === 'more') ms = (boss ? 2600 : 800) + this.pace.extra[i] * 900;
      else ms = (st === 'lead' ? 1500 : 1000) + this.pace.extra[i] * 700;
      this.later(Math.max(0, ms * speed - (t - this.pace.at)), () => (lvl ? this.step(i, lvl, run) : run === this.run && this.apply({ t: 'done', seat: i })));
    }
  }
  // Zugzeit abgelaufen: Beim Nachlegen heißt das „fertig“, sonst spielt einmal die Vertretung.
  expire(seats) {
    for (const i of seats) {
      if (!waiting(this.s).includes(i)) return;
      this.apply(stageOf(this.s) === 'more' ? { t: 'done', seat: i } : { ...botAction(this.s, i, this.s.cfg.standIn, { rounds: 10 }), seat: i });
    }
  }
  async step(i, lvl, run) {
    if (run !== this.run) return;
    const s = this.s;
    const a = this.delay < 0.1 ? botAction(s, i, lvl, { rounds: 4 }) : await botThink(s, i, lvl, { stop: () => run !== this.run });
    if (run !== this.run) return;
    const err = this.apply({ ...a, seat: i });
    // Darf nie vorkommen. Falls doch, hängt der Tisch nicht: Ein einfacher Zug geht immer.
    if (err) { console.error('Computerzug abgelehnt', a, err); const st = stageOf(s); this.apply(st === 'lead' ? { t: 'lay', seat: i, cards: [s.hands[i][0]] } : { t: st === 'beat' ? 'take' : 'done', seat: i }); }
  }

  stop() {
    this.run++;
    this.clear();
    clearInterval(this.beat);
    for (const f of this.off) if (typeof f === 'function') f();
  }
}

// ---------- Mitspieler ----------
export class Client {
  constructor(ctx, { onView, onStatus = () => {} }, { now = () => Date.now(), resend = RESEND_MS, ask = ASK_MS } = {}) {
    this.resend = resend; this.ask = ask;
    this.ctx = ctx; this.room = ctx.room; this.host = ctx.host; this.onView = onView; this.onStatus = onStatus; this.now = now;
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
  hello() { this.asked = this.now(); this.send({ k: 'h' }); }
  receive({ from, data, priv }) {
    if (from !== this.host || !data || data.u !== TAG || data.g !== this.ctx.gameId) return;
    if (data.k === 's') {
      // Der Pulsschlag ist nicht geprüft. Er darf deshalb nur dazu führen, dass wir nachfragen.
      if (Number.isInteger(data.q) && (!this.v || data.q !== this.v.seq) && this.now() - this.asked > this.ask) this.hello();
      this.alive();
      return;
    }
    if (!priv || data.k !== 'v') return;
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
  // Solange ein Zug unterwegs ist, wartet der nächste.
  act(a) {
    if (!this.v || this.out) return;
    const id = newId();
    const { b, q, ...rest } = a;
    const msg = { k: 'a', id, b: b === undefined ? this.v.bout : b, q: q === undefined ? this.v.tab : q, a: rest };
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
