// Raum: Warteraum, Spielstart, Aktionsprotokoll, Anwesenheit, Computer-Vertretung, Nachladen.
import { createGame, applyAction, legal, slotFor, botAction, levelAction, quickAction, ENGINE_VERSION } from './game.js';
import { think, THINK_MS } from './ai/think.js';
import { cleanSay, SayLimiter, SEND_GAP_MS } from './say.js';
import { normalizeLevel, levelOf } from './levels.js';
import { BrokerPool, DEFAULT_BROKERS, roomKeys, seal, unseal, payloadText, randomId, randomUint32 } from './net.js';
import { orderEntries } from './seating.js';
import { normalizeCfg, cfgProblems } from './config.js';

const BOT_NAMES = ['Rosalind', 'Kasimir', 'Ottilie', 'Balduin', 'Frieda'];

// Zustand = Funktion aller empfangenen Aktionen. Pro Slot gewinnt die gültige Aktion mit der höchsten Priorität:
// erst die des eigenen Geräts des Platzes, dann die mit dem kleineren Schlüssel. So landen alle Geräte beim selben Ergebnis.
export class GameSync {
  constructor(start) {
    this.start = start;
    this.owners = start.roster.map((p) => (p.bot ? null : p.id));
    this.received = new Map();
    this.reset();
  }

  reset() {
    this.state = createGame({ seed: this.start.seed, players: this.start.roster, options: this.start.cfg });
    this.log = [];
    this.by = [];
  }

  ingest(slot, a, by) {
    if (!Number.isInteger(slot) || slot < 0 || !a || typeof a !== 'object') return false;
    const key = JSON.stringify(a) + '|' + by;
    let m = this.received.get(slot);
    if (!m) { m = new Map(); this.received.set(slot, m); }
    if (m.has(key)) return false;
    m.set(key, { a, by, key });
    if (slot < this.log.length) {
      const before = JSON.stringify(this.log);
      this.reset();
      this.drain();
      return JSON.stringify(this.log) !== before;
    }
    return slot === this.log.length ? this.drain() : false;
  }

  drain() {
    let changed = false;
    for (;;) {
      const m = this.received.get(this.log.length);
      if (!m) break;
      const r = this.choose(m);
      if (!r) break;
      this.state = r.state;
      this.log.push(r.a);
      this.by.push(r.by);
      changed = true;
    }
    return changed;
  }

  choose(m) {
    const prio = (x) => (this.owners[x.a.seat] && x.by === this.owners[x.a.seat] ? 0 : 1);
    const cands = [...m.values()].sort((x, y) => prio(x) - prio(y) || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
    for (const c of cands) {
      try { return { a: c.a, by: c.by, state: applyAction(this.state, c.a) }; } catch { /* ungültig, nächste */ }
    }
    return null;
  }

  hasGap() {
    for (const k of this.received.keys()) if (k > this.log.length) return true;
    return false;
  }
}

export class RoomClient {
  constructor(o) {
    this.code = o.code.trim().toUpperCase();
    this.deviceId = o.deviceId;
    this.name = o.name;
    this.urls = o.brokers || DEFAULT_BROKERS;
    this.lib = o.mqttLib;
    this.botDelay = o.botDelay || [700, 1400];
    this.thinkMs = o.thinkMs ?? THINK_MS;
    this.hbMs = o.hbMs || 4000;
    this.offlineMs = o.offlineMs || 12000;
    this.syncDelayMs = o.syncDelayMs ?? 1500;
    this.localCfg = o.cfg || null;
    this.timerScale = o.timerScale || 1;
    this.timerGraceMs = o.timerGraceMs ?? 3000;
    this.joinTs = o.joinTs || Date.now();
    this.lobbyMap = new Map();
    this.presence = new Map();
    this.tkMsgs = new Map();
    this.seatMsg = null;
    this.cfgMsg = null;
    this.startProblem = null;
    this.turnSeen = new Map();
    this.timeoutFired = new Set();
    this.startMsg = null;
    this.sync = null;
    this.pendingActs = new Map();
    this.seen = new Set();
    this.answered = new Set();
    this.listeners = {};
    this.timers = new Set();
    this.botTimers = new Map();
    this.wasOnline = new Map();
    this.awayMap = new Map();
    this.away = false;
    this.lastSyncReq = 0;
    this.error = null;
    this.closed = false;
    // Reaktionen (Emojis und Text): nicht im Spielprotokoll, Flut begrenzt.
    this.sayLimiter = new SayLimiter(6, 10000);
    this.lastSay = 0;
  }

  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  emit(ev, x) { for (const f of this.listeners[ev] || []) { try { f(x); } catch (e) { console.error(e); } } }

  later(fn, ms) {
    const t = setTimeout(() => { this.timers.delete(t); if (!this.closed) fn(); }, ms);
    this.timers.add(t);
    return t;
  }

  async pack(obj) {
    obj.mid = randomId(8);
    return seal(this.key, obj);
  }

  async send(topic, obj, retain = false) {
    const text = await this.pack(obj);
    this.seen.add(obj.mid);
    if (!this.closed) this.pool.publish(this.T + '/' + topic, text, retain);
  }

  async connect() {
    const { topic, key } = await roomKeys(this.code);
    this.T = topic;
    this.key = key;
    const will = { topic: topic + '/p', payload: await this.pack({ k: 'hb', id: this.deviceId, off: true }) };
    this.pool = new BrokerPool({
      urls: this.urls, mqttLib: this.lib, clientId: 'zst-' + randomId(5), will,
      onMessage: (t, p) => this.onRaw(t, p),
      onStatus: () => this.emit('update'),
    });
    this.pool.subscribe(topic + '/#');
    this.pool.connect();
    this.connectedAt = Date.now();
    this.presence.set(this.deviceId, Date.now());
    this.publishLobby();
    this.heartbeat();
    this.hbTimer = setInterval(() => this.heartbeat(), this.hbMs);
    this.watchTimer = setInterval(() => this.watch(), Math.max(100, Math.floor(this.hbMs / 2)));
    this.later(() => {
      this.requestSync();
      // Neuer Raum ohne Einstellungen: der Spielleiter bringt seine zuletzt benutzten mit.
      if (this.isAdmin && !this.cfgMsg && this.localCfg) this.setCfg(this.localCfg);
    }, this.syncDelayMs);
  }

  close() {
    this.closed = true;
    clearInterval(this.hbTimer);
    clearInterval(this.watchTimer);
    for (const t of this.timers) clearTimeout(t);
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.timers.clear();
    this.botTimers.clear();
    if (this.pool) this.pool.close();
  }

  // Warteraum verlassen: eigener Eintrag wird entfernt, solange kein Spiel mit mir läuft.
  leave() {
    if (this.pool && (!this.game || this.game.mySeat === null)) this.pool.publish(this.T + '/lobby/' + this.deviceId, '', true);
    setTimeout(() => this.close(), 300);
  }

  async onRaw(topic, payload) {
    if (this.closed || !topic.startsWith(this.T + '/')) return;
    const sub = topic.slice(this.T.length + 1);
    const text = payloadText(payload);
    if (!text) {
      if (sub.startsWith('lobby/') && this.lobbyMap.delete(sub.slice(6))) this.emit('update');
      return;
    }
    const msg = await unseal(this.key, text);
    if (!msg || this.closed) return;
    if (msg.mid) {
      if (this.seen.has(msg.mid)) return;
      this.seen.add(msg.mid);
      if (this.seen.size > 30000) this.seen = new Set([...this.seen].slice(-15000));
    }
    this.handle(msg);
  }

  handle(msg) {
    switch (msg.k) {
      case 'lobby': {
        const cur = this.lobbyMap.get(msg.id);
        if (!cur || msg.ts >= cur.ts) this.lobbyMap.set(msg.id, msg);
        this.emit('update');
        break;
      }
      case 'cfg':
        if (msg.cfg && (!this.cfgMsg || msg.ts >= this.cfgMsg.ts)) { this.cfgMsg = msg; this.emit('update'); }
        break;
      case 'seat':
        if (Array.isArray(msg.order) && (!this.seatMsg || msg.ts >= this.seatMsg.ts)) { this.seatMsg = msg; this.emit('update'); }
        break;
      case 'start': this.onStart(msg); break;
      case 'act': this.onAct(msg.g, msg.slot, msg.a, msg.by); break;
      case 'hb':
        if (msg.id !== this.deviceId) {
          this.presence.set(msg.id, msg.off ? 0 : Date.now());
          const was = this.awayMap.get(msg.id);
          this.awayMap.set(msg.id, !!msg.away);
          if (was !== !!msg.away) { this.emit('update'); this.driveBots(); }
          this.watch();
        }
        break;
      case 'tk': {
        const k = msg.g + ':' + msg.seat;
        const cur = this.tkMsgs.get(k);
        if (!cur || msg.ts >= cur.ts) { this.tkMsgs.set(k, msg); this.afterChange(); }
        break;
      }
      case 'syncreq': this.onSyncReq(msg); break;
      case 'say': this.onSay(msg); break;
      case 'syncres':
        this.answered.add(msg.rid);
        for (const [slot, a, by] of msg.acts || []) this.onAct(msg.g, slot, a, by);
        break;
      default: break;
    }
  }

  // ---------- Warteraum ----------
  // Warteraum in Sitzordnung (vom Spielleiter festgelegt), Neue hinten nach Beitrittszeit.
  get lobby() {
    const entries = [...this.lobbyMap.values()]
      .map((e) => ({ id: e.id, name: e.name, bot: !!e.bot, lvl: e.bot ? normalizeLevel(e.lvl) : undefined, joinTs: e.joinTs, v: e.v, online: e.bot || this.isOnline(e.id) }));
    return orderEntries(entries, this.seatMsg ? this.seatMsg.order : null);
  }

  // Spielleiter ist der am frühesten beigetretene anwesende Mensch (unabhängig von der Sitzordnung).
  get adminId() {
    const humans = [...this.lobbyMap.values()].filter((e) => !e.bot && this.isOnline(e.id))
      .sort((a, b) => a.joinTs - b.joinTs || (a.id < b.id ? -1 : 1));
    return humans.length ? humans[0].id : null;
  }

  get isAdmin() { return this.adminId === this.deviceId; }

  // Gültige Einstellungen: die veröffentlichten; solange es keine gibt, die eigenen nur als Spielleiter.
  get cfg() { return normalizeCfg(this.cfgMsg ? this.cfgMsg.cfg : this.isAdmin ? this.localCfg : null); }

  setCfg(cfg) {
    if (!this.isAdmin) return false;
    const msg = { k: 'cfg', cfg: normalizeCfg(cfg), by: this.deviceId, ts: Date.now() };
    this.cfgMsg = msg;
    this.localCfg = msg.cfg;
    this.send('cfg', msg, true);
    this.emit('update');
    return true;
  }

  setSeatOrder(ids) {
    if (!this.isAdmin || !Array.isArray(ids)) return false;
    const msg = { k: 'seat', order: ids.slice(0, 12), by: this.deviceId, ts: Date.now() };
    this.seatMsg = msg;
    this.send('seat', msg, true);
    this.emit('update');
    return true;
  }

  publishLobby() {
    const msg = { k: 'lobby', id: this.deviceId, name: this.name, joinTs: this.joinTs, v: ENGINE_VERSION, bot: false, ts: Date.now() };
    this.lobbyMap.set(msg.id, msg);
    this.send('lobby/' + msg.id, msg, true);
    this.emit('update');
  }

  rename(name) {
    this.name = name;
    this.publishLobby();
  }

  addBot(lvl = 'mittel') {
    const lobby = this.lobby;
    if (!this.isAdmin || lobby.length >= 6) return false;
    const used = new Set(lobby.map((e) => e.name));
    const name = BOT_NAMES.find((x) => !used.has(x)) || 'Computer';
    const msg = { k: 'lobby', id: 'bot-' + randomId(3), name, joinTs: Date.now(), bot: true, lvl: normalizeLevel(lvl), ts: Date.now() };
    this.lobbyMap.set(msg.id, msg);
    this.send('lobby/' + msg.id, msg, true);
    this.emit('update');
    return true;
  }

  // Stufe eines Computers ändern (nur Spielleiter).
  setBotLevel(id, lvl) {
    const cur = this.lobbyMap.get(id);
    if (!this.isAdmin || !cur || !cur.bot) return false;
    const msg = { ...cur, lvl: normalizeLevel(lvl), ts: Math.max(Date.now(), (cur.ts || 0) + 1) };
    this.lobbyMap.set(id, msg);
    this.send('lobby/' + id, msg, true);
    this.emit('update');
    return true;
  }

  removeBot(id) {
    if (!this.isAdmin || !this.lobbyMap.get(id)?.bot) return;
    this.lobbyMap.delete(id);
    this.pool.publish(this.T + '/lobby/' + id, '', true);
    this.emit('update');
  }

  startGame() {
    if (!this.isAdmin) return false;
    const roster = this.lobby.filter((e) => e.online).slice(0, 6).map((e) => ({ id: e.id, name: e.name, bot: e.bot, ...(e.bot ? { lvl: e.lvl } : {}) }));
    const problems = cfgProblems(this.cfg, roster.length);
    this.startProblem = problems[0] || null;
    if (problems.length) { this.emit('update'); return false; }
    const msg = { k: 'start', gameId: randomId(4), seed: randomUint32(), roster, cfg: normalizeCfg(this.cfg, roster.length), v: ENGINE_VERSION, ts: Date.now() };
    this.send('start', msg, true);
    this.onStart(msg);
    return true;
  }

  // ---------- Spiel ----------
  onStart(msg) {
    const cur = this.startMsg;
    if (cur && (msg.ts < cur.ts || (msg.ts === cur.ts && msg.gameId <= cur.gameId))) return;
    this.startMsg = msg;
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.botTimers.clear();
    if (msg.v !== ENGINE_VERSION) {
      this.sync = null;
      this.versionOlder = String(msg.v || '') < ENGINE_VERSION;
      this.error = 'version';
      this.emit('update');
      return;
    }
    this.error = null;
    this.sync = new GameSync(msg);
    for (const [slot, a, by] of this.pendingActs.get(msg.gameId) || []) this.sync.ingest(slot, a, by);
    this.pendingActs.delete(msg.gameId);
    this.afterChange();
  }

  get game() {
    if (!this.sync) return null;
    const roster = this.startMsg.roster;
    const i = roster.findIndex((p) => p.id === this.deviceId);
    return { state: this.sync.state, roster, mySeat: i < 0 ? null : i, gameId: this.startMsg.gameId, log: this.sync.log };
  }

  get takeover() {
    const out = {};
    if (!this.startMsg) return out;
    for (const m of this.tkMsgs.values()) if (m.g === this.startMsg.gameId) out[m.seat] = !!m.on;
    return out;
  }

  onAct(g, slot, a, by) {
    if (!this.sync || this.startMsg.gameId !== g) {
      if (!this.pendingActs.has(g)) this.pendingActs.set(g, []);
      this.pendingActs.get(g).push([slot, a, by]);
      return;
    }
    if (this.sync.ingest(slot, a, by)) this.afterChange();
  }

  // Reaktion an alle schicken: true, 'wait' (zu schnell) oder false (kein Platz, leer).
  say(txt) {
    const g = this.game;
    if (!g || g.mySeat === null || this.closed) return false;
    const t = cleanSay(txt);
    if (!t) return false;
    const now = Date.now();
    if (now - this.lastSay < SEND_GAP_MS) return 'wait';
    this.lastSay = now;
    this.send('say', { k: 'say', id: this.deviceId, g: g.gameId, txt: t, ts: now });
    this.emit('say', { id: this.deviceId, seat: g.mySeat, txt: t, mine: true });
    return true;
  }

  onSay(msg) {
    const g = this.game;
    if (!g || msg.g !== g.gameId || typeof msg.id !== 'string' || msg.id === this.deviceId) return;
    const seat = g.roster.findIndex((p) => p.id === msg.id && !p.bot);
    if (seat < 0) return;
    const txt = cleanSay(msg.txt);
    if (!txt || !this.sayLimiter.allow(msg.id)) return;
    this.emit('say', { id: msg.id, seat, txt, mine: false });
  }

  act(action) {
    const g = this.game;
    if (!g || g.mySeat === null || action.seat !== g.mySeat) return false;
    const slot = slotFor(g.state, g.mySeat);
    if (slot === null) return false;
    this.publishAct(slot, action);
    return true;
  }

  publishAct(slot, a) {
    const g = this.startMsg.gameId;
    this.send('g/' + g + '/a/' + slot + '/' + this.deviceId, { k: 'act', g, slot, a, by: this.deviceId }, true);
    this.onAct(g, slot, a, this.deviceId);
  }

  setTakeover(seat, on) {
    if (!this.startMsg) return;
    const msg = { k: 'tk', g: this.startMsg.gameId, seat, on: !!on, by: this.deviceId, ts: Date.now() };
    this.send('g/' + msg.g + '/tk/' + seat, msg, true);
    this.handle(msg);
  }

  afterChange() {
    this.pendingTurns();
    this.emit('update');
    const g = this.game;
    if (g && g.mySeat !== null && this.takeover[g.mySeat] && !this.away) this.setTakeover(g.mySeat, false);
    this.driveBots();
  }

  isOnline(id) {
    if (id === this.deviceId) return !this.closed;
    // Noch nichts gehört (gerade erst verbunden): als anwesend annehmen, bis die Wartezeit um ist.
    if (!this.presence.has(id)) return Date.now() - (this.connectedAt || 0) < this.offlineMs;
    return Date.now() - this.presence.get(id) < this.offlineMs;
  }

  controlledByBot(seat) {
    return !!(this.startMsg.roster[seat].bot || this.takeover[seat]);
  }

  isAway(id) {
    return id === this.deviceId ? this.away : !!this.awayMap.get(id);
  }

  // App im Hintergrund: weiter anwesend, aber die Computer-Spieler steuert jemand mit offener App.
  setAway(away) {
    if (this.away === !!away) return;
    this.away = !!away;
    this.heartbeat();
    const g = this.game;
    if (!this.away && g && g.mySeat !== null && this.takeover[g.mySeat]) this.setTakeover(g.mySeat, false);
    this.emit('update');
    this.driveBots();
  }

  amDriver() {
    if (!this.startMsg) return false;
    const humans = this.startMsg.roster.filter((p) => !p.bot && this.isOnline(p.id));
    const present = humans.filter((p) => !this.isAway(p.id));
    const pool = present.length ? present : humans;
    return pool.length > 0 && pool[0].id === this.deviceId;
  }

  driveBots() {
    if (!this.sync || this.closed) return;
    const st = this.sync.state;
    if (st.phase === 'over' || !this.amDriver()) return;
    const L = legal(st);
    const seats = L.multi || [L.seat];
    for (const seat of seats) {
      if (seat === null || !this.controlledByBot(seat)) continue;
      const slot = slotFor(st, seat);
      const key = this.startMsg.gameId + ':' + slot + ':' + seat;
      if (this.botTimers.has(key)) continue;
      if (levelOf(st, seat) === 'ultra') { this.thinkBot(st, seat, slot, key); continue; }
      const [lo, hi] = this.botDelay;
      const t = setTimeout(() => {
        this.botTimers.delete(key);
        if (this.closed || !this.sync) return;
        const cur = this.sync.state;
        if (slotFor(cur, seat) !== slot || !this.controlledByBot(seat) || !this.amDriver()) return;
        let a;
        try { a = botAction(cur, seat); } catch { return; }
        this.publishAct(slot, a);
      }, lo + Math.floor(Math.random() * (hi - lo + 1)));
      this.botTimers.set(key, t);
    }
  }

  // Ultra: sofort im Hintergrund rechnen; der Zug erscheint nach der längeren aus Bedenkzeit und Rechenzeit.
  // Hat sich inzwischen etwas geändert (anderer Zug, neue Partie, Mensch übernimmt), wird das Ergebnis verworfen.
  thinkBot(st, seat, slot, key) {
    const gid = this.startMsg.gameId;
    const [lo, hi] = this.botDelay;
    const wait = lo + Math.floor(Math.random() * (hi - lo + 1));
    const t0 = Date.now();
    const token = {};
    this.botTimers.set(key, token);
    const stale = () => this.closed || !this.sync || !this.startMsg || this.startMsg.gameId !== gid;
    think(st, seat, { budgetMs: this.thinkMs }).catch(() => null).then((a) => {
      if (stale() || this.botTimers.get(key) !== token) return;
      const t = setTimeout(() => {
        this.botTimers.delete(key);
        if (stale()) return;
        const cur = this.sync.state;
        if (slotFor(cur, seat) !== slot || !this.controlledByBot(seat) || !this.amDriver()) return;
        let act = a;
        try { applyAction(cur, act); } catch { act = null; }
        if (!act) { try { act = levelAction(cur, seat, 'experte'); } catch { return; } }
        this.publishAct(slot, act);
      }, Math.max(0, wait - (Date.now() - t0)));
      this.botTimers.set(key, t);
    });
  }

  // Wartende Plätze mit Slot; merkt sich, wann dieses Gerät einen Zug zuerst gesehen hat.
  pendingTurns() {
    if (!this.sync) return [];
    const st = this.sync.state;
    if (st.phase === 'over') return [];
    const L = legal(st);
    const out = [];
    for (const seat of L.multi || [L.seat]) {
      if (seat === null) continue;
      const slot = slotFor(st, seat);
      const key = this.startMsg.gameId + ':' + slot + ':' + seat;
      if (!this.turnSeen.has(key)) this.turnSeen.set(key, Date.now());
      out.push({ seat, slot, key, since: this.turnSeen.get(key) });
    }
    if (this.turnSeen.size > 400) this.turnSeen = new Map([...this.turnSeen].slice(-200));
    return out;
  }

  // Zugzeit: Für abwesende Menschen (offline oder App im Hintergrund) spielt das steuernde Gerät nach Ablauf.
  enforceTimer() {
    if (!this.sync || this.closed) return;
    const t = this.sync.state.opts.timer;
    const turns = this.pendingTurns();
    if (!t || !t.sec || !this.amDriver()) return;
    const limit = t.sec * 1000 * this.timerScale + this.timerGraceMs;
    for (const { seat, slot, key, since } of turns) {
      const p = this.startMsg.roster[seat];
      if (p.bot || this.takeover[seat] || this.timeoutFired.has(key)) continue;
      if (this.isOnline(p.id) && !this.isAway(p.id)) continue;
      if (Date.now() - since < limit) continue;
      const cur = this.sync.state;
      if (slotFor(cur, seat) !== slot) continue;
      let a;
      try { a = quickAction(cur, seat); } catch { continue; }
      this.timeoutFired.add(key);
      this.publishAct(slot, { ...a, auto: true, ...(t.mode === 'penalty' ? { late: 1 } : {}) });
    }
  }

  heartbeat() {
    if (!this.closed) this.send('p', { k: 'hb', id: this.deviceId, ts: Date.now(), away: this.away });
  }

  watch() {
    let changed = false;
    for (const id of new Set([...this.presence.keys(), ...this.lobbyMap.keys()])) {
      const on = this.isOnline(id);
      if (this.wasOnline.get(id) !== on) { this.wasOnline.set(id, on); changed = true; }
    }
    if (this.sync && this.sync.hasGap() && Date.now() - this.lastSyncReq > 3000) this.requestSync();
    if (changed) { this.emit('update'); this.driveBots(); }
    this.enforceTimer();
  }

  requestSync() {
    if (!this.sync) return;
    this.lastSyncReq = Date.now();
    this.send('sync', { k: 'syncreq', g: this.startMsg.gameId, have: this.sync.log.length, from: this.deviceId, rid: randomId(4) });
  }

  onSyncReq(msg) {
    if (msg.from === this.deviceId || !this.sync || msg.g !== this.startMsg.gameId) return;
    if (this.sync.log.length <= msg.have) return;
    const reply = () => {
      if (this.answered.has(msg.rid) || this.sync.log.length <= msg.have) return;
      this.answered.add(msg.rid);
      const acts = this.sync.log.slice(msg.have).map((a, i) => [msg.have + i, a, this.sync.by[msg.have + i]]);
      this.send('sync', { k: 'syncres', g: msg.g, rid: msg.rid, acts });
    };
    if (this.amDriver()) reply(); else this.later(reply, 300 + Math.floor(Math.random() * 700));
  }
}
