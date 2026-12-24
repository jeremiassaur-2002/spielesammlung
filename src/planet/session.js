// Planetensiedler: Verbindung zwischen Tisch und Spielleiter.
// Der volle Spielstand liegt nur beim Spielleiter. Jedes andere Handy bekommt per sendTo (verschlüsselt, Absender
// geprüft) allein seine eigene Sicht. Züge gehen als Wunsch an den Spielleiter; er prüft sie, würfelt und verteilt neu.
import { createGame, applyAction, waiting, stir, RuleError } from './engine.js';
import { viewFor } from './view.js';
import { botAction, botAnswer } from './bots.js';
import { normalize } from './config.js';
import { CARDS, GOALS, isPack } from './rules.js';

const TAG = 'planet';
const HELLO_MS = 4000; // Pulsschlag des Spielleiters; daran merkt ein Mitspieler, dass ihm eine Sicht fehlt
const ASK_MS = 900; // so oft fragt ein Mitspieler deshalb höchstens nach
const REFILL_MS = 220; // je Gerät eine Nachricht, dazu ein Vorrat von 14
const RESEND_MS = 1300;
const LOST_MS = 13000;
const GONE_MS = 1500; // offline (der Raum meldet das selbst erst nach einer Weile)
const HIDDEN_MS = 25000; // App nur im Hintergrund: kurz warten, vielleicht ist es gleich zurück
export const OFFER_MS = 10000; // so lange wartet ein Computer auf Antworten von Menschen
const cryptoWords = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)));
const newId = () => cryptoWords(2).map((x) => x.toString(36)).join('');
const int = Number.isInteger;

// Nur bekannte Felder mit bekannten Typen kommen aus dem Netz in die Regeln.
const TYPES = new Set(['start', 'roll', 'drop', 'storm', 'road', 'dome', 'station', 'dig', 'card', 'bank', 'offer', 'answer', 'deal', 'cancel', 'end']);
export function cleanAction(a) {
  if (!a || typeof a !== 'object' || !TYPES.has(a.t)) return null;
  const out = { t: a.t };
  for (const k of ['node', 'edge', 'cell', 'from', 'who', 'id', 'times']) if (int(a[k]) && a[k] >= 0 && a[k] < 1e9) out[k] = a[k];
  if (typeof a.card === 'string' && Object.hasOwn(CARDS, a.card)) out.card = a.card;
  if (a.yes === true) out.yes = true;
  if (isPack(a.res)) out.res = a.res.slice();
  for (const k of ['give', 'want']) { if (isPack(a[k])) out[k] = a[k].slice(); else if (int(a[k]) && a[k] >= 0 && a[k] < 5) out[k] = a[k]; }
  return out;
}

// Gemeinsamer Rahmen: gibt { act, view, stop, … } zurück. onView bekommt immer nur die eigene Sicht.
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
    this.barrier = 0;
    this.deadline = null; this.dkey = null;
    this.s = this.restore() || this.fresh();
    this.seat = this.s.players.findIndex((p) => p.id === ctx.me);
    this.off = this.room.on ? [this.room.on('game', (m) => this.receive(m)), this.room.on('update', () => this.presence())] : [];
    this.beat = setInterval(() => { this.presence(); this.toAll({ k: 's', q: this.s.seq }); }, pulse);
    this.changed(null);
  }

  fresh(after) {
    const players = this.ctx.roster.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, lvl: p.lvl }));
    return createGame({ seed: cryptoWords(4), players, cfg: normalize(this.ctx.cfg), after });
  }
  // Nach einem Neuladen geht es genau dort weiter.
  restore() {
    let x = null;
    try { x = this.ctx.load && this.ctx.load(); } catch { return null; }
    if (!x || x.g !== this.ctx.gameId || !x.s || x.s.v !== 1) return null;
    if (!Array.isArray(x.s.players) || x.s.players.map((p) => p.id).join() !== this.ctx.roster.map((p) => p.id).join()) return null;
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
      const err = a ? this.tryAction(seat, a, data.q) : 'Ungültiger Zug';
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
    v.left = this.deadline === null ? null : Math.max(0, this.deadline - this.now());
    this.s.players.forEach((p, i) => { const st = this.standIn(i); if (st) v.players[i].away = st; });
    return v;
  }

  // ---------- Züge ----------
  // q: Stand, auf den sich der Zug bezieht. Hat seitdem der Zug oder die Phase gewechselt, gilt er nicht mehr.
  tryAction(seat, a, q) {
    if (a.t !== 'answer' && !(int(q) && q >= this.barrier)) return 'Zu spät, es ist schon weitergegangen';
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
    const err = this.tryAction(this.seat, c, this.s.seq);
    if (err) { this.onStatus({ err }); this.poke(); }
  }
  // Neue Partie mit denselben Leuten
  again() {
    if (this.s.phase !== 'over') return;
    this.s = this.fresh(this.s);
    this.changed(null);
  }
  // Spielleiter lässt für jemanden einen Computer spielen (oder gibt den Platz zurück).
  setProxy(seat, on) {
    const p = this.s.players[seat];
    if (!p || p.bot || (seat === this.seat && on)) return;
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
    this.poke();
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
    if (s.phase === 'over') { this.deadline = null; return; }
    const w = waiting(s);
    // Die Zugzeit gilt nur für Menschen, die gerade etwas tun müssen, je Abschnitt eines Zugs.
    const people = w.filter((i) => !this.auto(i));
    const key = situation(s);
    if (!s.cfg.timer || !people.length) { this.deadline = null; this.dkey = null; } else if (this.dkey !== key || this.deadline === null) { this.dkey = key; this.deadline = this.now() + s.cfg.timer * 1000; }
    if (this.deadline !== null) this.later(Math.max(50, this.deadline - this.now()), () => { if (run === this.run) this.timeUp(people[0]); });
    for (const a of this.away.values()) { const rest = a.t + a.ms - this.now(); if (rest > 0) this.later(rest + 30, () => { this.plan(); this.share(); }); }

    if (s.offer) { this.planOffer(run); return; }
    const i = w.find((x) => this.auto(x));
    if (i === undefined) return;
    // Nach dem Würfeln Zeit zum Zuschauen, sonst zügig.
    const last = s.ev.length ? s.ev[s.ev.length - 1].e : '';
    let ms = 700 + Math.random() * 500;
    if (s.phase === 'setup') ms = 900;
    else if (['yield', 'roll', 'storm', 'steal', 'goal', 'dome', 'station'].includes(last)) ms = 1500 + Math.random() * 400;
    if (s.phase === 'drop') ms = 700;
    this.later(ms * this.delay, () => this.step(i, run));
  }
  // Offenes Angebot: Computer antworten nach kurzer Zeit, ein anbietender Computer wartet auf die Menschen.
  planOffer(run) {
    const s = this.s; const o = s.offer;
    const open = s.players.map((_, i) => i).filter((i) => i !== s.turn && o.answers[i] === undefined);
    const bots = open.filter((i) => this.auto(i));
    if (bots.length) {
      this.later((500 + Math.random() * 700) * this.delay, () => {
        if (run !== this.run) return;
        const i = bots[0];
        if (this.apply({ ...botAnswer(viewFor(this.s, i), this.auto(i) || s.cfg.standIn), seat: i })) this.apply({ t: 'answer', id: o.id, yes: false, seat: i });
      });
      return;
    }
    if (!this.auto(s.turn)) return;
    if (!this.offerEnd || this.offerEnd.id !== o.id) this.offerEnd = { id: o.id, t: this.now() + OFFER_MS * this.delay };
    const rest = open.length ? this.offerEnd.t - this.now() : 600 * this.delay;
    this.later(Math.max(10, rest), () => this.step(s.turn, run));
  }
  step(i, run) {
    if (run !== this.run) return;
    const lvl = this.auto(i) || this.s.cfg.standIn;
    const err = this.apply({ ...botAction(viewFor(this.s, i), lvl), seat: i });
    // Darf nie vorkommen. Falls doch, hängt der Tisch nicht: Ein einfacher Zug geht immer.
    if (err) { console.error('Computerzug abgelehnt', err); this.timeUp(i); }
  }
  // Zeit abgelaufen: das Nötigste tun, aber nichts für jemanden bauen.
  timeUp(i) {
    const s = this.s;
    const a = s.phase === 'main' ? { t: 'end' } : s.phase === 'roll' ? { t: 'roll' } : botAction(viewFor(s, i), s.cfg.standIn);
    const err = this.apply({ ...a, seat: i });
    if (err) console.error('Ersatzzug abgelehnt', err);
  }

  poke() { this.onView(this.view(this.seat < 0 ? null : this.seat)); }
  stop() {
    this.run++;
    this.clear();
    clearInterval(this.beat);
    for (const f of this.off) if (typeof f === 'function') f();
  }
}
// Die Lage, auf die sich ein Zug bezieht. Angebote, Antworten und Bauten ändern sie nicht.
const situation = (s) => [s.round, s.phase, s.turn, s.placed].join();

// Prüft eine Sicht, bevor der Tisch sie zeichnet: Zahlen dort, wo Zahlen hingehören, und keine Verweise ins Leere.
export function looksRight(v) {
  const num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e9;
  const nat = (x) => int(x) && x >= 0 && x < 1e9;
  if (!v || typeof v !== 'object' || !nat(v.seq) || !int(v.n) || v.n < 2 || v.n > 6) return false;
  const seat = (i) => int(i) && i >= 0 && i < v.n;
  const each = (a, k, f) => Array.isArray(a) && a.length === k && a.every(f);
  const pack = (a) => isPack(a);
  const b = v.b;
  if (!b || !Array.isArray(b.nodes) || !Array.isArray(b.edges) || !Array.isArray(b.cells) || b.cells.length > 60 || b.nodes.length > 130 || b.edges.length > 200) return false;
  const N = b.nodes.length; const C = b.cells.length;
  const node = (k) => int(k) && k >= 0 && k < N; const cell = (k) => int(k) && k >= 0 && k < C;
  if (!b.nodes.every((p) => each(p, 2, num)) || !b.edges.every((e) => each(e, 2, node))) return false;
  if (!b.cells.every((c) => c && Array.isArray(c.n) && c.n.length > 2 && c.n.length < 14 && c.n.every(node) && num(c.x) && num(c.y) && int(c.res) && c.res >= -1 && c.res < 5 && int(c.num) && c.num >= 0 && c.num <= 12)) return false;
  return Array.isArray(b.rim) && b.rim.length > 0 && b.rim.every(cell) && cell(b.pole) && b.cells[b.pole].res === -1
    && each(v.own, N, (o) => o === -1 || seat(o)) && each(v.lvl, N, (l) => l === 0 || l === 1 || l === 2) && each(v.road, b.edges.length, (o) => o === -1 || seat(o))
    && cell(v.storm) && int(v.ship) && v.ship >= 0 && v.ship < b.rim.length && seat(v.turn) && seat(v.first) && nat(v.round) && nat(v.placed) && nat(v.offers) && nat(v.pile)
    && ['setup', 'roll', 'drop', 'storm', 'main', 'over'].includes(v.phase) && (v.dice === null || each(v.dice, 2, (d) => int(d) && d >= 1 && d <= 6))
    && (v.me === null || seat(v.me)) && (v.winner === null || seat(v.winner)) && each(v.rolls, 13, nat) && (v.left === null || nat(Math.round(v.left)))
    && each(v.players, v.n, (p) => p && typeof p.name === 'string') && each(v.count, v.n, nat) && each(v.hands, v.n, nat)
    && each(v.res, v.n, (r) => r === null || pack(r)) && each(v.cards, v.n, (c) => c === null || (Array.isArray(c) && c.length < 60 && c.every((x) => typeof x === 'string' && Object.hasOwn(CARDS, x))))
    && (v.me === null || (!!v.res[v.me] && !!v.cards[v.me]))
    && Array.isArray(v.goals) && v.goals.length <= 7 && v.goals.every((g) => g && Object.hasOwn(GOALS, g.id) && (g.by === null || seat(g.by)))
    && each(v.stat, v.n, (x) => x && nat(x.dug) && nat(x.ship) && nat(x.robbed))
    && !!v.drop && typeof v.drop === 'object' && Object.entries(v.drop).every(([k, x]) => seat(Number(k)) && nat(x))
    && (v.offer === null || (nat(v.offer.id) && pack(v.offer.give) && pack(v.offer.want) && !!v.offer.answers && typeof v.offer.answers === 'object'
      && Object.entries(v.offer.answers).every(([k, a]) => seat(Number(k)) && (a === 0 || a === 1 || (a && pack(a.give) && pack(a.want))))))
    && Array.isArray(v.ev) && v.ev.length <= 60 && v.ev.every((e) => e && int(e.i) && typeof e.e === 'string'
      && ['seat', 'from', 'who'].every((k) => e[k] === undefined || seat(e[k])) && (e.cell === undefined || cell(e.cell)) && (e.node === undefined || node(e.node)) && (e.edge === undefined || (nat(e.edge) && e.edge < b.edges.length))
      && (e.r === undefined || (int(e.r) && e.r >= 0 && e.r < 5)) && (e.card === undefined || Object.hasOwn(CARDS, e.card)) && (e.id === undefined || Object.hasOwn(GOALS, e.id))
      && (e.cells === undefined || (Array.isArray(e.cells) && e.cells.every(cell))) && (e.got === undefined || each(e.got, v.n, pack)) && (e.dice === undefined || each(e.dice, 2, (d) => int(d) && d >= 1 && d <= 6))
      && ['give', 'want', 'get'].every((k) => e[k] === undefined || pack(e[k]) || (int(e[k]) && e[k] >= 0 && e[k] < 5)));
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
      if (int(data.q) && (!this.v || data.q !== this.v.seq) && this.now() - this.asked > this.ask) this.hello();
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
    // Der Planet bleibt dasselbe Objekt, solange er gleich ist: Nachbarschaften werden nur einmal berechnet.
    const b = this.v && JSON.stringify(this.v.b) === JSON.stringify(data.v.b) ? this.v.b : data.v.b;
    this.v = { ...data.v, b, cfg: normalize(data.v.cfg) };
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
    const msg = { k: 'a', id, q: this.v.seq, a };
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
