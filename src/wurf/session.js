// Noch ein Wurf: Verbindung zwischen Tisch und Spielleiter.
// Gewürfelt und geprüft wird nur auf dem Handy des Spielleiters. Alle anderen schicken Wünsche und bekommen den neuen
// Stand zurück. Geheimes gibt es in diesem Spiel nicht, deshalb sieht jeder dasselbe.
import { createGame, applyAction, LANES, LEN, RuleError } from './engine.js';
import { botAction } from './bots.js';
import { normalize } from './config.js';

const TAG = 'wurf';
const HELLO_MS = 4000; // Pulsschlag des Spielleiters; daran merkt ein Mitspieler, dass ihm ein Stand fehlt
const ASK_MS = 900; // so oft fragt ein Mitspieler deshalb höchstens nach
const REFILL_MS = 220; // je Gerät eine Nachricht, dazu ein Vorrat von 14
const RESEND_MS = 1300;
const LOST_MS = 13000;
const GONE_MS = 1500; // offline (der Raum meldet das selbst erst nach einer Weile)
const HIDDEN_MS = 25000; // App nur im Hintergrund: kurz warten, vielleicht ist es gleich zurück
// Tempo am Tisch: Würfel rollen lassen, Wahl zeigen, Absturz zeigen
const PACE = { start: 1000, pick: 1700, chosen: 950, bust: 2900 };
const words = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)));
const newId = () => words(2).map((x) => x.toString(36)).join('');

// Vier Würfel aus dem Zufall des Geräts. Der kleine Rest über dem größten Vielfachen von 6 wird verworfen.
export function throwDice() {
  const out = [];
  while (out.length < 4) for (const b of crypto.getRandomValues(new Uint8Array(8))) if (b < 252 && out.length < 4) out.push(1 + (b % 6));
  return out;
}

// Nur bekannte Felder mit bekannten Typen kommen aus dem Netz in die Regeln.
const TYPES = new Set(['roll', 'sel', 'camp']);
export function cleanAction(a) {
  if (!a || typeof a !== 'object' || !TYPES.has(a.t)) return null;
  const out = { t: a.t };
  if (Number.isInteger(a.step)) out.step = a.step;
  if (Number.isInteger(a.sel) && a.sel >= 0 && a.sel < 6) out.sel = a.sel;
  return out;
}

// Was ein Platz bekommt. Dass ein Computer eine Sonderstufe hat, erfährt am Tisch niemand.
export function viewFor(s, seat) {
  return {
    seq: s.seq, step: s.step, cfg: s.cfg, me: seat, n: s.n,
    players: s.players.map((p) => ({ name: p.name, bot: !!p.bot, ...(p.bot && ['leicht', 'mittel', 'schwer'].includes(p.lvl) ? { lvl: p.lvl } : {}) })),
    turn: s.turn, phase: s.phase, dice: s.dice, options: s.options, sel: s.sel, climbers: s.climbers, rolls: s.rolls,
    camps: s.camps, peaks: s.peaks, winners: s.winners, stats: s.stats, ev: s.ev,
  };
}

const int = Number.isInteger;
const all = (a, n, fn) => Array.isArray(a) && (n === null || a.length === n) && a.every(fn);
const diceOk = (d) => all(d, 4, (x) => int(x) && x >= 1 && x <= 6);
// Prüft einen Stand, bevor der Tisch ihn zeichnet: Zahlen dort, wo Zahlen hingehören, und nichts außerhalb des Bergs.
export function looksRight(v) {
  if (!v || typeof v !== 'object' || !int(v.n) || v.n < 2 || v.n > 6) return false;
  const seat = (i) => int(i) && i >= 0 && i < v.n;
  const lane = (l) => int(l) && l >= 2 && l <= 12;
  const own = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  return int(v.seq) && int(v.step) && int(v.rolls) && (v.me === null || seat(v.me)) && seat(v.turn) && ['start', 'pick', 'bust', 'end'].includes(v.phase)
    && all(v.players, v.n, (p) => own(p) && typeof p.name === 'string' && (p.lvl === undefined || typeof p.lvl === 'string') && (p.away === undefined || typeof p.away === 'string'))
    && all(v.camps, v.n, (c) => own(c) && LANES.every((l) => int(c[l]) && c[l] >= 0 && c[l] <= LEN[l]))
    && own(v.peaks) && LANES.every((l) => v.peaks[l] === null || seat(v.peaks[l]))
    && own(v.climbers) && Object.keys(v.climbers).length <= 3 && Object.entries(v.climbers).every(([l, h]) => lane(+l) && int(h) && h >= 1 && h <= LEN[l])
    && (v.dice === null || diceOk(v.dice)) && (v.phase === 'start' || v.phase === 'end' || diceOk(v.dice))
    && all(v.options, null, (o) => own(o) && int(o.pair) && o.pair >= 0 && o.pair < 3 && all(o.lanes, null, lane) && o.lanes.length <= 2) && v.options.length <= 6
    && (v.sel === null || (int(v.sel) && v.sel >= 0 && v.sel < v.options.length)) && (v.winners === null || all(v.winners, null, seat))
    && (v.left === undefined || v.left === null || Number.isFinite(v.left))
    && all(v.stats, v.n, (x) => own(x) && int(x.turns) && int(x.busts) && int(x.best))
    && all(v.ev, null, (e) => own(e) && int(e.i) && typeof e.e === 'string' && (e.seat === undefined || seat(e.seat)) && (e.lane === undefined || lane(e.lane)) && (e.n === undefined || int(e.n))
      && (e.dice === undefined || diceOk(e.dice)) && (e.lanes === undefined || all(e.lanes, null, lane)) && (e.seats === undefined || all(e.seats, null, seat)));
}

export function openSession(ctx, handlers) {
  return ctx.isHost ? new Host(ctx, ctx.host, handlers) : new Client(ctx, ctx.host, handlers);
}

// ---------- Spielleiter ----------
export class Host {
  constructor(ctx, host, { onView, onStatus = () => {} }, { delay = 1, now = () => Date.now(), pulse = HELLO_MS, refill = REFILL_MS } = {}) {
    this.ctx = ctx; this.room = ctx.room; this.onView = onView; this.onStatus = onStatus;
    this.delay = delay; this.now = now; this.refill = refill;
    this.isHost = true;
    this.roll4 = throwDice;
    this.timers = new Set();
    this.watchers = new Map(); // Zuschauer: Gerät → zuletzt gehört
    this.acks = new Map(); // Gerät → letzte Zug-Kennungen
    this.errs = new Map();
    this.bucket = new Map();
    this.away = new Map(); // Gerät → { t: seit wann weg, ms: wie lange der Tisch wartet }
    this.proxy = new Set(); // Plätze, für die der Spielleiter einen Computer spielen lässt
    this.run = 0;
    this.deadline = null;
    this.tired = null; // Platz, dessen Zugzeit in diesem Zug abgelaufen ist
    this.plot = null; // was ein Computer mit dem jetzigen Wurf vorhat
    this.s = this.restore() || this.fresh();
    this.seat = this.s.players.findIndex((p) => p.id === ctx.me);
    this.off = [this.room.on('game', (m) => this.receive(m)), this.room.on('update', () => this.presence())];
    this.beat = setInterval(() => { this.presence(); this.toAll({ k: 's', q: this.s.seq }); }, pulse);
    this.changed();
  }

  fresh() {
    const players = this.ctx.roster.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, lvl: p.lvl }));
    return createGame({ players, cfg: normalize(this.ctx.cfg), first: words(1)[0] % players.length });
  }
  // Nach einem Neuladen geht es genau dort weiter.
  restore() {
    let x = null;
    try { x = this.ctx.load && this.ctx.load(); } catch { return null; }
    if (!x || x.g !== this.ctx.gameId || !x.s || x.s.v !== 1 || !Array.isArray(x.s.players)) return null;
    if (x.s.players.map((p) => p.id).join() !== this.ctx.roster.map((p) => p.id).join()) return null;
    try { return looksRight(viewFor(x.s, null)) ? x.s : null; } catch { return null; }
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
      const err = a ? this.apply({ ...a, seat }) : 'Ungültiger Zug';
      this.errs.set(from, err ? { id: data.id, msg: err } : null);
      if (!err) return; // changed() hat den neuen Stand schon verteilt
    }
    this.sendView(from, seat);
  }
  sendView(id, seat) {
    this.to(id, { k: 'v', v: this.view(seat), ack: this.acks.get(id), err: this.errs.get(id) || undefined });
  }
  view(seat) {
    const v = viewFor(this.s, seat);
    v.left = this.deadline === null ? null : Math.max(0, this.deadline - this.now());
    this.s.players.forEach((p, i) => { const st = this.standIn(i); if (st) v.players[i].away = st; });
    return v;
  }

  // ---------- Züge ----------
  apply(a) {
    let s;
    try { s = applyAction(this.s, a, () => this.roll4()); } catch (e) {
      if (e instanceof RuleError) return e.message;
      console.error(e);
      return 'Das hat nicht geklappt';
    }
    if (s.turn !== this.s.turn) this.tired = null;
    this.s = s;
    this.changed();
    return null;
  }
  act(raw) {
    const a = cleanAction(raw);
    if (!a || this.seat < 0) return;
    const err = this.apply({ ...a, seat: this.seat });
    if (err) { this.onStatus({ err }); this.poke(); }
  }
  // Neue Partie mit denselben Leuten.
  next() {
    if (this.s.phase !== 'end') return;
    const seq = this.s.seq; const step = this.s.step; const evn = this.s.evn;
    this.s = { ...this.fresh(), seq: seq + 1, step: step + 1, evn };
    this.tired = null;
    this.changed();
  }
  // Spielleiter lässt für jemanden einen Computer spielen (oder gibt den Platz zurück).
  setProxy(seat, on) {
    const p = this.s.players[seat];
    if (!p || p.bot || (on && seat === this.seat)) return;
    if (on) this.proxy.add(seat); else if (!this.proxy.delete(seat)) return;
    this.changed();
  }
  changed() { this.store(); this.plan(); this.share(); }
  share() {
    this.s.players.forEach((p, i) => { if (!p.bot && p.id !== this.ctx.me) this.sendView(p.id, i); });
    for (const [id, t] of this.watchers) { if (this.now() - t > 60000) this.watchers.delete(id); else this.sendView(id, null); }
    this.poke();
  }

  // ---------- Computer und Vertretung ----------
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); }
  clear() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); }
  standIn(i) {
    const p = this.s.players[i];
    if (p.bot || i === this.seat) return null;
    if (this.proxy.has(i)) return 'computer';
    const a = this.away.get(p.id);
    return a && this.now() - a.t >= a.ms ? 'offline' : null;
  }
  // Stufe, mit der ein Platz gerade von selbst spielt, sonst null.
  auto(i) { const p = this.s.players[i]; return p.bot ? p.lvl || 'mittel' : this.standIn(i) || this.tired === i ? this.s.cfg.standIn : null; }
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

  // Plant, was ohne Menschen weitergeht.
  plan() {
    this.clear();
    const run = ++this.run;
    const s = this.s;
    const go = (ms, fn) => this.later(ms * this.delay, () => { if (run === this.run) fn(); });
    if (s.phase === 'end') { this.deadline = null; return; }
    if (s.phase === 'bust') { this.deadline = null; go(PACE.bust, () => this.apply({ t: 'next' })); return; }
    for (const a of this.away.values()) { const rest = a.t + a.ms - this.now(); if (rest > 0) this.later(rest + 30, () => { this.plan(); this.share(); }); }
    const lvl = this.auto(s.turn);
    if (!lvl) {
      // Zugzeit: je Wurf neu, umentscheiden verlängert sie nicht.
      if (!s.cfg.timer) { this.deadline = null; return; }
      if (this.dkey !== s.step || this.deadline === null) { this.dkey = s.step; this.deadline = this.now() + s.cfg.timer * 1000; }
      this.later(Math.max(20, this.deadline - this.now()), () => { if (run === this.run) { this.tired = s.turn; this.plan(); this.share(); } });
      return;
    }
    this.deadline = null;
    // Erst die Wahl zeigen, dann weiterwürfeln oder Lager aufschlagen, damit alle mitkommen.
    const all = s.players.every((_, i) => this.auto(i)); // schaut niemand mehr selbst zu, geht es zügig
    const chosen = this.plot && this.plot.step === s.step;
    go(PACE[s.phase === 'start' ? 'start' : chosen ? 'chosen' : 'pick'] * (all ? 0.5 : s.n > 4 ? 0.8 : 1), () => {
      const a = chosen ? this.plot.a : botAction(s, lvl);
      const show = s.phase === 'pick' && !chosen;
      this.plot = { step: s.step, a };
      const err = this.apply(show ? { t: 'sel', sel: a.sel, seat: s.turn, step: s.step } : { ...a, seat: s.turn, step: s.step });
      // Darf nie vorkommen. Falls doch, hängt der Tisch nicht.
      if (err) { console.error('Computerzug abgelehnt', a, err); this.plot = null; this.apply({ t: s.phase === 'start' ? 'roll' : 'camp', seat: s.turn, step: s.step, sel: s.options.length ? 0 : undefined }); }
    });
  }

  poke() { this.onView(this.view(this.seat < 0 ? null : this.seat)); }
  stop() {
    this.run++;
    this.clear();
    clearInterval(this.beat);
    for (const f of this.off) if (typeof f === 'function') f();
  }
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
  hello() { this.asked = this.now(); this.send({ k: 'h' }); }
  receive({ from, data, priv }) {
    if (from !== this.host || !data || data.u !== TAG || data.g !== this.ctx.gameId) return;
    if (data.k === 's') {
      // Der Pulsschlag darf nur dazu führen, dass wir nachfragen.
      if (int(data.q) && (!this.v || data.q !== this.v.seq) && this.now() - this.asked > this.ask) this.hello();
      this.alive();
      return;
    }
    if (!priv || data.k !== 'v') return;
    this.alive();
    if (this.out && Array.isArray(data.ack) && data.ack.includes(this.out.id)) {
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
  // Ein Zug wartet auf seine Bestätigung. Nur eine bloße Auswahl darf vom nächsten Zug überholt werden.
  act(raw) {
    const a = cleanAction(raw);
    if (!this.v || !a || (this.out && this.out.msg.a.t !== 'sel')) return;
    const id = newId();
    this.out = { id, msg: { k: 'a', id, a }, t: this.now(), tries: 0 };
    this.send(this.out.msg);
  }
  get busy() { return !!this.out; }
  back() { this.send({ k: 'w' }); }
  poke() { if (this.v) this.onView(this.v); }
  stop() {
    clearInterval(this.beat);
    for (const f of this.off) if (typeof f === 'function') f();
  }
}
