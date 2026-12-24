// Vier Murmeln: Verbindung zwischen Brett und Spielleiter.
// Der gültige Stand liegt beim Spielleiter. Die anderen schicken ihm ihre Züge als Wunsch; er prüft Absender,
// Reihenfolge und Regel und verteilt den neuen Stand. Selbst ausgerechnete Stände nimmt er von niemandem an.
import { createGame, applyAction, openTubes, viewFor, looksRight, RuleError, COLS } from './engine.js';
import { botThink, hintFor, THINK_MS } from './bots.js';

const TAG = 'murmeln';
const PULSE_MS = 4000; // Pulsschlag des Spielleiters; daran merkt ein Mitspieler, dass ihm ein Stand fehlt
const ASK_MS = 900; // so oft fragt er deshalb höchstens nach
const RESEND_MS = 1300;
const REFILL_MS = 220; // je Gerät eine Nachricht, dazu ein Vorrat von 14
const LOST_MS = 13000;
const STAND_IN = 'mittel'; // so spielt der Computer, der für jemanden einspringt
const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), (x) => x.toString(36)).join('');

export function cleanAction(a) {
  if (!a || typeof a !== 'object') return null;
  if (a.t === 'drop') return Number.isInteger(a.col) && a.col >= 0 && a.col < COLS ? { t: 'drop', col: a.col } : null;
  return a.t === 'hint' || a.t === 'next' ? { t: a.t } : null;
}

export const openSession = (ctx, handlers) => (ctx.isHost ? new Host(ctx, handlers) : new Client(ctx, handlers));

// ---------- Spielleiter ----------
export class Host {
  constructor(ctx, { onView, onStatus = () => {} }, { delay = 1, pulse = PULSE_MS, refill = REFILL_MS, thinkMs = THINK_MS, first } = {}) {
    Object.assign(this, { ctx, room: ctx.room, onView, onStatus, delay, refill, thinkMs });
    this.isHost = true;
    this.busy = false;
    this.bucket = new Map();
    this.done = new Map(); // Gerät → Kennungen seiner letzten Züge
    this.errs = new Map();
    this.gone = [false, false];
    this.proxy = [false, false]; // Plätze, für die gerade ein Computer spielt
    this.run = 0; // zählt mit jedem Stand hoch, alte Rechnungen verfallen dadurch
    this.s = this.restore() || createGame({ players: ctx.roster, cfg: ctx.cfg, first: first ?? crypto.getRandomValues(new Uint8Array(1))[0] & 1 });
    this.seat = this.s.players.findIndex((p) => p.id === ctx.me);
    this.off = [this.room.on('game', (m) => this.receive(m)), this.room.on('update', () => this.presence())];
    this.beat = setInterval(() => this.toAll({ k: 's', q: this.s.seq }), pulse);
    this.gone = this.whoIsGone();
    this.changed();
  }

  restore() {
    try {
      const x = this.ctx.load();
      if (!x || x.g !== this.ctx.gameId || !x.s || x.s.v !== 1) return null;
      const same = x.s.players.length === 2 && x.s.players.every((p, i) => p.id === this.ctx.roster[i].id);
      return same && looksRight(viewFor(x.s, 0)) ? x.s : null;
    } catch { return null; }
  }

  toAll(o) { this.room.sendGame({ u: TAG, g: this.ctx.gameId, ...o }); }
  to(id, o) { this.room.sendTo(id, { u: TAG, g: this.ctx.gameId, ...o }); }
  allowed(from) {
    const t = Date.now();
    const b = this.bucket.get(from) || { n: 14, t };
    b.n = Math.min(14, b.n + (t - b.t) / this.refill) - 1;
    b.t = t;
    this.bucket.set(from, b);
    if (b.n >= 0) return true;
    b.n = 0;
    return false;
  }

  receive({ from, data, priv }) {
    // Nur einzeln zugestellte Nachrichten haben einen geprüften Absender.
    if (!priv || !data || data.u !== TAG || data.g !== this.ctx.gameId || from === this.ctx.me) return;
    const seat = this.s.players.findIndex((p) => !p.bot && p.id === from);
    if (seat < 0 || !this.allowed(from)) return;
    if (data.k === 'h') { this.sendView(seat); return; }
    if (data.k !== 'a' || typeof data.id !== 'string' || data.id.length > 24) return;
    const seen = this.done.get(from) || [];
    if (!seen.includes(data.id)) {
      this.done.set(from, [...seen, data.id].slice(-8));
      const err = this.wish(seat, data.a, data.q);
      this.errs.set(from, err && { id: data.id, msg: err });
      if (err === null) return; // changed() hat den neuen Stand schon verteilt
    }
    this.sendView(seat);
  }
  sendView(seat) {
    const { id } = this.s.players[seat];
    this.to(id, { k: 'v', v: this.view(seat), ack: (this.done.get(id) || []).at(-1), err: this.errs.get(id) || undefined });
  }
  view(seat) { return { ...viewFor(this.s, seat), away: this.gone.map((g, i) => (this.proxy[i] ? 'computer' : g ? 'offline' : null)) }; }

  // Wunsch eines Menschen. q: der Stand, auf den er sich bezieht. Liefert null oder den Grund der Ablehnung,
  // undefined heißt: angenommen, das Ergebnis kommt gleich.
  wish(seat, raw, q) {
    const a = cleanAction(raw);
    if (!a) return 'Ungültiger Zug';
    if (q !== this.s.seq) return a.t === 'next' ? undefined : 'Zu spät, es ist schon weitergegangen';
    return a.t === 'hint' ? this.hint(seat) : this.apply({ ...a, seat });
  }
  apply(a) {
    try { this.s = applyAction(this.s, a); } catch (e) {
      if (e instanceof RuleError) return e.message;
      throw e;
    }
    this.changed();
    return null;
  }
  hint(seat) {
    // Erst fragen, ob es überhaupt geht, dann rechnen.
    try { applyAction(this.s, { t: 'hint', seat, col: openTubes(this.s)[0], why: 'gut' }); } catch (e) { return e.message; }
    if (this.searching === this.s.seq) return undefined;
    const { seq } = this.s;
    this.searching = seq;
    hintFor(this.s, seat, { budgetMs: this.thinkMs, stop: () => this.stopped || this.s.seq !== seq })
      .then((h) => { if (h) this.apply({ t: 'hint', seat, ...h }); });
    return undefined;
  }

  // Zug vom eigenen Brett
  act(a) {
    if (this.seat < 0) return;
    const err = this.wish(this.seat, a, this.s.seq);
    if (err) { this.onStatus({ err }); this.poke(); }
  }
  // Ein Computer springt für jemanden ein, der weg ist.
  setProxy(seat, on) {
    if (on && !this.gone[seat]) return;
    this.proxy[seat] = on;
    this.changed();
  }

  changed() {
    this.run++;
    this.ctx.save({ g: this.ctx.gameId, s: this.s });
    this.s.players.forEach((p, i) => { if (!p.bot && i !== this.seat) this.sendView(i); });
    this.poke();
    this.drive();
  }
  poke() { this.onView(this.view(this.seat < 0 ? null : this.seat)); }

  whoIsGone() { return this.s.players.map((p, i) => !p.bot && i !== this.seat && (!this.room.isOnline(p.id) || this.room.isAway(p.id))); }
  presence() {
    const gone = this.whoIsGone();
    if (gone.join() === this.gone.join()) return;
    this.gone = gone;
    this.proxy = this.proxy.map((on, i) => on && gone[i]);
    this.changed();
  }

  // Ist ein Computer dran, rechnet er und wartet dabei so lange, dass man die letzte Murmel fallen sieht.
  async drive() {
    const { s, run } = this;
    const p = s.phase === 'play' && s.players[s.turn];
    if (!p || !(p.bot || this.proxy[s.turn])) return;
    const stop = () => this.stopped || run !== this.run;
    const pause = new Promise((ok) => { setTimeout(ok, (1000 + Math.random() * 500) * this.delay); });
    const [col] = await Promise.all([botThink(s, s.turn, p.bot ? p.lvl : STAND_IN, { budgetMs: this.thinkMs, stop }), pause]);
    if (!stop()) this.apply({ t: 'drop', seat: s.turn, col });
  }

  stop() {
    this.stopped = true;
    clearInterval(this.beat);
    for (const f of this.off) f();
  }
}

// ---------- Mitspieler ----------
export class Client {
  constructor(ctx, { onView, onStatus = () => {} }, { resend = RESEND_MS, ask = ASK_MS } = {}) {
    Object.assign(this, { ctx, room: ctx.room, onView, onStatus, resend, ask });
    this.isHost = false;
    this.v = null;
    this.out = null; // Zug, der noch nicht bestätigt ist
    this.lost = false;
    this.heard = Date.now();
    this.off = [this.room.on('game', (m) => this.receive(m)), this.room.on('update', () => this.check())];
    if (typeof document !== 'undefined') {
      // Aus dem Hintergrund zurück: sofort den neuen Stand holen.
      const f = () => { if (!document.hidden) this.hello(); };
      document.addEventListener('visibilitychange', f);
      this.off.push(() => document.removeEventListener('visibilitychange', f));
    }
    this.hello();
    this.beat = setInterval(() => this.tick(), Math.min(500, resend));
  }
  get busy() { return !!this.out; }
  send(o) { this.room.sendTo(this.ctx.host, { u: TAG, g: this.ctx.gameId, ...o }); }
  hello() { this.asked = Date.now(); this.send({ k: 'h' }); }

  receive({ from, data, priv }) {
    if (from !== this.ctx.host || !data || data.u !== TAG || data.g !== this.ctx.gameId) return;
    if (data.k === 's') {
      this.alive();
      if ((!this.v || data.q !== this.v.seq) && Date.now() - this.asked > this.ask) this.hello();
      return;
    }
    if (!priv || data.k !== 'v' || !looksRight(data.v)) return;
    this.alive();
    if (this.out && data.ack === this.out.id) {
      const err = data.err && data.err.id === this.out.id ? String(data.err.msg).slice(0, 160) : null;
      this.out = null;
      if (err) this.onStatus({ err });
    }
    if (this.v && data.v.seq < this.v.seq) return; // überholte Nachricht
    this.v = data.v;
    this.onView(this.v);
  }
  alive() { this.heard = Date.now(); this.check(); }
  check() {
    const quiet = Date.now() - this.heard;
    const lost = quiet > LOST_MS || (quiet > 5000 && !this.room.isOnline(this.ctx.host));
    if (lost === this.lost) return;
    this.lost = lost;
    this.onStatus({ lost });
    if (!lost) this.hello();
  }
  tick() {
    const { out } = this;
    if (out && Date.now() - out.t > this.resend) {
      if (++out.tries > 14) {
        this.out = null;
        this.onStatus({ err: 'Der Spielleiter antwortet nicht. Versuch es gleich noch einmal.' });
        this.poke();
      } else { out.t = Date.now(); this.send(out.msg); }
    }
    if (!this.v && Date.now() - this.asked > this.ask) this.hello();
    this.check();
  }
  // Solange ein Zug unterwegs ist, wartet der nächste.
  act(a) {
    if (!this.v || this.out) return;
    const id = newId();
    this.out = { id, t: Date.now(), tries: 0, msg: { k: 'a', id, q: this.v.seq, a } };
    this.send(this.out.msg);
  }
  poke() { if (this.v) this.onView(this.v); }
  stop() {
    clearInterval(this.beat);
    for (const f of this.off) f();
  }
}
