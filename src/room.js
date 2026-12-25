// Raum: Warteraum, Spielstart, Aktionsprotokoll, Anwesenheit, Computer-Vertretung, Nachladen.
// Karten: Nur das Gerät des Spielleiters kennt alle. Die anderen schicken ihm ihre Züge und bekommen je Schritt ihre
// eigene Sicht zurück, verschlüsselt mit einem Schlüssel, den nur diese zwei Geräte haben.
import { applyAction, legal, slotFor, botAction, levelAction, quickAction, stateForBot, ENGINE_VERSION } from './game.js';
import { HostMatch, ViewMatch } from './match.js';
import { think, THINK_MS } from './ai/think.js';
import { cleanSay, SayLimiter, SEND_GAP_MS } from './say.js';
import { normalizeLevel, levelOf, isThinker, playerEntry } from './levels.js';
import { BrokerPool, DEFAULT_BROKERS, roomKeys, seal, unseal, loadIdentity, pairKey, sign, verify, randomKey, payloadText, randomId } from './net.js';
import { goodId, cleanName, cleanRoster, defang } from './clean.js';
import { gameOf } from './games.js';
import { orderEntries } from './seating.js';
import { normalizeCfg, cfgProblems } from './config.js';

const MAX_TEXT = 600000; // größte Nachricht, die überhaupt entschlüsselt wird
const BOT_NAMES = ['Rosalind', 'Kasimir', 'Ottilie', 'Balduin', 'Frieda', 'Leopold', 'Mathilda', 'Anselm', 'Hedwig', 'Valentin', 'Theodora', 'Konrad', 'Philippa', 'Emil', 'Adelheid', 'Gustav']
// Worauf dieses Gerät hört; Post an andere (m/<id>) lädt es gar nicht erst.
const TOPICS = (id) => ['lobby/+', 'cfg', 'gm', 'gcfg/+', 'seat', 'start', 'end', 'p', 'tk/+', 'say', 'x', 'm/' + id];

// Speicher des Geräts mit Zwischenspeicher: Ist er voll oder gesperrt, läuft die Partie trotzdem weiter.
function keepInMemory(outer) {
  const mem = new Map();
  return {
    get: (k) => (mem.has(k) ? JSON.parse(mem.get(k)) : outer ? outer.get(k) : null),
    set: (k, v) => {
      mem.set(k, JSON.stringify(v));
      if (outer) try { outer.set(k, v); } catch (e) { console.error(e); }
    },
  };
}

export class RoomClient {
  constructor(o) {
    this.code = o.code.trim().toUpperCase();
    this.deviceId = o.deviceId;
    this.name = o.name;
    this.urls = o.brokers || DEFAULT_BROKERS;
    this.lib = o.mqttLib;
    this.findKeys = o.keys || (() => roomKeys(this.code)); // Mitspieler im WLAN bekommen den Schlüssel vom Spielleiter
    this.botDelay = o.botDelay || [700, 1400];
    this.thinkMs = o.thinkMs ?? THINK_MS;
    this.hbMs = o.hbMs || 4000;
    this.offlineMs = o.offlineMs || 12000;
    this.syncDelayMs = o.syncDelayMs ?? 1500;
    this.localCfg = o.cfg || null;
    this.timerScale = o.timerScale || 1;
    this.timerGraceMs = o.timerGraceMs ?? 3000;
    this.joinTs = o.joinTs || Date.now();
    this.joining = !!o.joining; // mit einem Code neu dazugekommen: hinter alle, die schon da sind
    this.settleMs = o.settleMs ?? 10000;
    // store: { get(k), set(k, v) } auf diesem Gerät (Schlüsselpaar, laufende Partie des Spielleiters).
    this.store = keepInMemory(o.store);
    // Testfassung ohne Netz: Spiele ohne Computergegner starten auch allein und bringen Testspieler selbst mit.
    this.solo = !!o.solo;
    this.makePool = o.makePool || ((x) => new BrokerPool(x)); // die Testfassung bringt ihre eigene Verbindung mit
    this.localGame = o.game || null;
    this.gameMsg = null;
    this.gcfg = new Map();
    this.rules = {}; // Einstellungen anderer Spiele: id → settings des Moduls
    this.pubs = new Map();
    this.pairs = new Map();
    this.tx = Promise.resolve();
    this.rx = Promise.resolve();
    this.lobbyMap = new Map();
    this.presence = new Map();
    this.tkMsgs = new Map();
    this.seatMsg = null;
    this.cfgMsg = null;
    this.startProblem = null;
    this.turnSeen = new Map();
    this.timeoutFired = new Set();
    this.startMsg = null;
    this.stopTs = 0;
    this.host = null; // HostMatch, nur auf dem Gerät des Spielleiters
    this.sync = null; // ViewMatch, eigene Sicht
    this.reveal = null; // nach dem Ende: Startwert und Züge fürs Archiv
    this.sent = [];
    this.outbox = new Map();
    this.earlyPosts = [];
    this.seen = new Set();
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

  on(ev, fn) {
    (this.listeners[ev] ||= []).push(fn);
    return () => { this.listeners[ev] = this.listeners[ev].filter((f) => f !== fn); };
  }
  emit(ev, x) { for (const f of this.listeners[ev] || []) { try { f(x); } catch (e) { console.error(e); } } }

  later(fn, ms) {
    const t = setTimeout(() => { this.timers.delete(t); if (!this.closed) fn(); }, ms);
    this.timers.add(t);
    return t;
  }

  // Jede Nachricht an alle trägt eine Unterschrift des Geräts, gebunden an diesen Raum.
  async pack(obj) {
    obj.mid = randomId(8);
    obj.from = this.deviceId;
    if (obj.k !== 'x') obj.pk = this.ident.pub;
    const m = JSON.stringify(obj);
    return seal(this.key, { m, s: await sign(this.ident, this.T + m) });
  }

  // Absender prüfen: Der zuerst gesehene Schlüssel eines Geräts gilt in diesem Raum dauerhaft.
  async open(box) {
    if (!box || typeof box.m !== 'string' || typeof box.s !== 'string') return null;
    let msg;
    try { msg = JSON.parse(box.m); } catch { return null; }
    if (!msg || !goodId(msg.from)) return null;
    const known = this.pubs.get(msg.from);
    const pub = known || (typeof msg.pk === 'string' ? msg.pk : null);
    if (!pub || !(await verify(pub, this.T + box.m, box.s))) return null;
    if (!known) this.pin(msg.from, pub);
    return msg;
  }

  pin(id, pub) {
    if (this.pubs.size > 200) return;
    this.pubs.set(id, pub);
    this.store.set('pins', { code: this.code, list: [...this.pubs] });
  }

  // Was beim Betreten schon im Raum war, ist angekommen.
  get settled() { return !!this.upAt && Date.now() - this.upAt > this.settleMs; }

  // Darf dieses Gerät den Raum einstellen? Frisch verbunden ist noch nicht bekannt, wer leitet.
  mayLead(id) {
    if (Date.now() - (this.connectedAt || 0) < 5000) return true;
    const a = this.adminId;
    return !a || a === id || (a !== this.deviceId && Date.now() - (this.presence.get(a) || 0) >= this.offlineMs);
  }

  // Nachrichten gehen in der Reihenfolge raus, in der sie geschickt wurden.
  queue(fn) {
    this.tx = this.tx.then(() => (this.closed ? null : fn())).catch((e) => console.error(e));
    return this.tx;
  }

  send(topic, obj, retain = false) {
    return this.queue(async () => {
      const text = await this.pack(obj);
      this.seen.add(obj.mid);
      this.pool.publish(this.T + '/' + topic, text, retain);
    });
  }

  // ---------- Post an ein einzelnes Gerät ----------
  // Öffentlicher Schlüssel eines Geräts: in einer Partie der aus der Startnachricht, sonst der zuerst gesehene.
  pubOf(id) {
    const p = this.startMsg && this.startMsg.roster.find((x) => x.id === id);
    return (p && p.pub) || this.pubs.get(id) || null;
  }

  async pairWith(id) {
    const pub = this.pubOf(id);
    if (!pub || !this.ident) return null;
    if (!this.pairs.has(pub)) this.pairs.set(pub, pairKey(this.ident.priv, pub));
    return this.pairs.get(pub);
  }

  post(to, obj) {
    return this.queue(async () => {
      const key = await this.pairWith(to);
      if (!key) return;
      const mid = randomId(8);
      const box = await seal(key, { ...obj, from: this.deviceId, to, mid });
      const text = await seal(this.key, { k: 'pm', from: this.deviceId, mid, box });
      this.pool.publish(this.T + '/m/' + to, text, false);
    });
  }

  async onPost(msg) {
    if (typeof msg.from !== 'string' || msg.from === this.deviceId) return;
    let key = null;
    try { key = await this.pairWith(msg.from); } catch { return; }
    const x = key && await unseal(key, msg.box);
    if (!x || this.closed || x.from !== msg.from || x.to !== this.deviceId || x.mid !== msg.mid) return;
    switch (x.k) {
      case 'game': this.emit('game', { from: x.from, data: x.data, priv: true }); break;
      case 'act': this.onAct(x); break;
      case 'need': this.onNeed(x); break;
      case 'ack': if (this.startMsg && x.g === this.startMsg.gameId) this.outbox.delete(x.slot); break;
      case 'v': this.onView(x); break;
      default: break;
    }
  }

  // Für die anderen Spiele: an alle im Raum bzw. nur an ein Gerät. Nichts davon bleibt beim Broker liegen.
  sendGame(data) { return this.send('x', { k: 'x', from: this.deviceId, data }); }
  sendTo(id, data) {
    if (id === this.deviceId) { this.emit('game', { from: id, data, priv: true }); return Promise.resolve(); }
    return this.post(id, { k: 'game', data });
  }

  async connect() {
    const { topic, key, bits } = await this.findKeys();
    if (this.closed) return;
    this.T = topic;
    this.key = key;
    const saved = this.store.get('ident');
    this.ident = await loadIdentity(saved);
    if (!saved || saved.pub !== this.ident.pub) this.store.set('ident', { pub: this.ident.pub, jwk: this.ident.jwk, sigJwk: this.ident.sigJwk });
    const pins = this.store.get('pins');
    if (pins && pins.code === this.code && Array.isArray(pins.list)) this.pubs = new Map(pins.list);
    this.pubs.set(this.deviceId, this.ident.pub);
    const will = { topic: topic + '/p', payload: await this.pack({ k: 'hb', id: this.deviceId, off: true }) };
    if (this.closed) return;
    this.pool = this.makePool({
      scope: topic, code: this.code, bits,
      urls: this.urls, mqttLib: this.lib, clientId: 'zst-' + randomId(5), will,
      onMessage: (t, p) => this.onRaw(t, p),
      onStatus: () => {
        if (!this.upAt && this.pool && this.pool.connectedCount()) { this.upAt = Date.now(); this.connectedAt = this.upAt; }
        this.emit('update');
      },
    });
    for (const t of TOPICS(this.deviceId)) this.pool.subscribe(topic + '/' + t);
    this.pool.connect();
    this.connectedAt = Date.now();
    this.presence.set(this.deviceId, Date.now());
    this.publishLobby();
    this.heartbeat();
    this.hbTimer = setInterval(() => this.heartbeat(), this.hbMs);
    this.watchTimer = setInterval(() => this.watch(), Math.max(100, Math.floor(this.hbMs / 2)));
    this.later(() => {
      this.stepBack();
      this.requestSync();
      // Neuer Raum: der Spielleiter bringt das gewählte Spiel und seine zuletzt benutzten Einstellungen mit.
      if (this.isAdmin && !this.gameMsg && this.localGame) this.setGame(this.localGame);
      if (this.isAdmin && !this.cfgMsg && this.localCfg) this.setCfg(this.localCfg);
    }, this.syncDelayMs);
  }

  // Neu mit Code beigetreten: Geht die eigene Uhr nach, wäre dieses Gerät sonst aus Versehen Spielleiter.
  stepBack() {
    if (!this.joining || this.match) return;
    const times = [...this.lobbyMap.values()].filter((e) => !e.bot && e.id !== this.deviceId && this.isOnline(e.id)).map((e) => e.joinTs);
    if (!times.length) return;
    this.joining = false;
    const after = Math.min(Math.max(...times), Date.now() + 86400000) + 1;
    if (after <= this.joinTs) return;
    this.joinTs = after;
    this.publishLobby();
    this.emit('joinTs', after);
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
    if (this.pool && (!this.match || this.match.mySeat === null)) this.bye(this.deviceId);
    setTimeout(() => this.close(), 300);
  }

  // Eintrag im Warteraum abmelden; der leere Text räumt ihn beim Broker weg.
  bye(id) {
    this.send('lobby/' + id, { k: 'bye', id });
    this.queue(() => this.pool.publish(this.T + '/lobby/' + id, '', true));
  }

  // Eingehendes wird der Reihe nach entschlüsselt, damit nichts überholt.
  onRaw(topic, payload) {
    this.rx = this.rx.then(() => this.receive(topic, payload)).catch((e) => console.error(e));
  }

  async receive(topic, payload) {
    if (this.closed || !topic.startsWith(this.T + '/')) return;
    const sub = topic.slice(this.T.length + 1);
    const text = payloadText(payload);
    if (!text || text.length > MAX_TEXT) return;
    let msg = await unseal(this.key, text);
    if (!msg || this.closed) return;
    if (msg.k !== 'pm') msg = await this.open(msg);
    if (!msg || this.closed || typeof msg.mid !== 'string' || this.seen.has(msg.mid)) return;
    this.seen.add(msg.mid);
    if (this.seen.size > 12000) this.seen = new Set([...this.seen].slice(-6000));
    if (msg.k === 'pm') await this.onPost(msg); else this.handle(msg);
  }

  // Nachricht an alle; msg.from ist geprüft.
  handle(msg) {
    const newer = (cur) => Number.isFinite(msg.ts) && (!cur || msg.ts >= cur.ts);
    switch (msg.k) {
      case 'lobby': {
        if (!goodId(msg.id) || !Number.isFinite(msg.joinTs)) break;
        if (msg.bot ? !this.mayLead(msg.from) : msg.id !== msg.from) break;
        const cur = this.lobbyMap.get(msg.id);
        if (!newer(cur) || (cur && !!cur.bot !== !!msg.bot) || (!cur && this.lobbyMap.size >= 60)) break;
        // Die Beitrittszeit bestimmt den Spielleiter: Sie lässt sich nachträglich nicht vorverlegen, und wer erst nach mir
        // auftaucht, steht immer hinter dem jetzigen Spielleiter, egal welche Zeit sein Gerät nennt.
        const lead = !cur && this.settled ? this.lobbyMap.get(this.adminId) : null;
        const floor = cur ? cur.joinTs : lead ? lead.joinTs + 1 : -Infinity;
        this.lobbyMap.set(msg.id, { ...msg, name: cleanName(msg.name), joinTs: Math.max(floor, msg.joinTs) });
        this.emit('update');
        break;
      }
      case 'bye': {
        const cur = this.lobbyMap.get(msg.id);
        if (cur && (cur.bot ? this.mayLead(msg.from) : msg.id === msg.from)) { this.lobbyMap.delete(msg.id); this.emit('update'); }
        break;
      }
      case 'cfg':
        if (msg.cfg && newer(this.cfgMsg) && this.mayLead(msg.from)) { this.cfgMsg = msg; this.emit('update'); }
        break;
      case 'seat':
        if (Array.isArray(msg.order) && newer(this.seatMsg) && this.mayLead(msg.from)) { this.seatMsg = msg; this.emit('update'); }
        break;
      case 'gm':
        if (typeof msg.game === 'string' && newer(this.gameMsg) && this.mayLead(msg.from)) { this.gameMsg = msg; this.emit('update'); }
        break;
      case 'gcfg':
        if (msg.cfg && goodId(msg.game) && newer(this.gcfg.get(msg.game)) && this.mayLead(msg.from)) { this.gcfg.set(msg.game, msg); this.emit('update'); }
        break;
      case 'start':
        if (msg.host === msg.from && this.mayLead(msg.from)) this.onStart(msg);
        break;
      case 'stop':
        if ((this.startMsg && msg.from === this.startMsg.host) || this.mayLead(msg.from)) this.onStop(msg);
        break;
      case 'end':
        if (!Array.isArray(msg.log)) break;
        if (this.startMsg && msg.g === this.startMsg.gameId) { if (msg.from === this.startMsg.host) { this.reveal = msg; this.emit('update'); } } else this.lastEnd = msg;
        break;
      case 'x': this.emit('game', { from: msg.from, data: msg.data, priv: false }); break;
      case 'hb':
        if (msg.id === msg.from && msg.id !== this.deviceId) {
          this.presence.set(msg.id, msg.off ? 0 : Date.now());
          const was = this.awayMap.get(msg.id);
          this.awayMap.set(msg.id, !!msg.away);
          if (was !== !!msg.away) this.emit('update');
          // Der Spielleiter nennt den Stand der Partie: Fehlt hier etwas, nachfragen.
          if (this.sync && this.startMsg && msg.id === this.startMsg.host && msg.g === this.startMsg.gameId && msg.n > this.sync.n) this.requestSync();
          this.watch();
        }
        break;
      case 'tk': {
        const p = this.startMsg && msg.g === this.startMsg.gameId && this.startMsg.roster[msg.seat];
        // Für jemanden, der da ist und selbst spielt, kann niemand sonst den Computer einschalten.
        if (p && msg.on && msg.from !== p.id && p.id !== this.deviceId && this.isOnline(p.id) && !this.isAway(p.id)) break;
        // Ich bin selbst da: die Vertretung gleich wieder beenden.
        if (p && msg.on && msg.from !== p.id && p.id === this.deviceId && !this.away) { this.setTakeover(msg.seat, false); break; }
        const k = msg.g + ':' + msg.seat;
        if (newer(this.tkMsgs.get(k))) { this.tkMsgs.set(k, msg); this.afterChange(); }
        break;
      }
      case 'say': if (msg.id === msg.from) this.onSay(msg); break;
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

  // Spiel, das der Raum gerade eingestellt hat; der Spielleiter kann es im Warteraum wechseln.
  get gameId() { return gameOf(this.gameMsg ? this.gameMsg.game : this.localGame || 'wizard').id; }

  setGame(id) {
    if (!this.isAdmin) return false;
    const msg = { k: 'gm', game: gameOf(id).id, by: this.deviceId, ts: Date.now() };
    this.gameMsg = msg;
    this.send('gm', msg, true);
    this.emit('update');
    return true;
  }

  // Einstellungen eines anderen Spiels als Wizard.
  gameCfg(id = this.gameId, n) {
    const raw = this.gcfg.has(id) ? this.gcfg.get(id).cfg : this.store.get('cfg-' + id);
    const r = this.rules[id];
    return r && r.normalize ? r.normalize(raw || {}, n) : raw || {};
  }

  setGameCfg(id, cfg) {
    if (!this.isAdmin) return false;
    const msg = { k: 'gcfg', game: id, cfg, by: this.deviceId, ts: Date.now() };
    this.gcfg.set(id, msg);
    this.store.set('cfg-' + id, cfg);
    this.send('gcfg/' + id, msg, true);
    this.emit('update');
    return true;
  }

  setSeatOrder(ids) {
    if (!this.isAdmin || !Array.isArray(ids)) return false;
    const msg = { k: 'seat', order: ids.slice(0, 40), by: this.deviceId, ts: Date.now() };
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
    const g = gameOf(this.gameId);
    if (!this.isAdmin || !g.bots || lobby.length >= g.max) return false;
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
    this.bye(id);
    this.emit('update');
  }

  // So viele Mitspieler braucht ein Spiel hier mindestens.
  minPlayers(g = gameOf(this.gameId)) { return this.alone && !g.bots ? 1 : g.min; }

  // Testfassung ohne zweites Gerät
  get alone() { return this.solo && this.lobby.filter((e) => !e.bot && e.online).length <= 1; }

  startGame() {
    if (!this.isAdmin) return false;
    const g = gameOf(this.gameId);
    const wizard = g.id === 'wizard';
    const roster = this.lobby.filter((e) => e.online && (g.bots || !e.bot)).slice(0, g.max)
      .map((e) => ({ id: e.id, name: e.name, bot: e.bot, ...(e.bot ? { lvl: e.lvl } : { pub: this.pubs.get(e.id) || null }) }));
    const min = this.minPlayers(g);
    const n = min < g.min ? Math.max(roster.length, g.min) : roster.length;
    const cfg = wizard ? normalizeCfg(this.cfg, n) : this.gameCfg(g.id, n);
    const r = this.rules[g.id];
    const problems = wizard ? cfgProblems(this.cfg, n)
      : n < g.min ? [`Es braucht mindestens ${g.min} Spieler.`] : (r && r.problems && r.problems(cfg, n)) || [];
    this.startProblem = problems[0] || null;
    if (problems.length) { this.emit('update'); return false; }
    const msg = { k: 'start', game: g.id, gameId: randomId(6), host: this.deviceId, roster, cfg, v: ENGINE_VERSION, ts: Math.max(Date.now(), this.stopTs + 1) };
    // Der Startwert (daraus folgt jede Karte) bleibt auf diesem Gerät.
    if (wizard) this.store.set('match', { gameId: msg.gameId, seed: randomKey(), log: [], buf: [] });
    this.send('start', msg, true);
    this.onStart(msg);
    return true;
  }

  // ---------- Partie (alle Spiele) ----------
  onStart(msg) {
    const cur = this.startMsg;
    if (msg.ts <= this.stopTs) return;
    if (cur && (msg.ts < cur.ts || (msg.ts === cur.ts && msg.gameId <= cur.gameId))) return;
    const roster = cleanRoster(msg.roster);
    if (!roster || !goodId(msg.gameId)) return;
    this.clearMatch();
    msg = { ...msg, roster, game: gameOf(msg.game).id };
    this.startMsg = msg;
    if (msg.v !== ENGINE_VERSION) {
      this.versionOlder = String(msg.v || '') < ENGINE_VERSION;
      this.error = 'version';
      this.emit('update');
      return;
    }
    if (msg.game !== 'wizard') { this.emit('update'); return; }
    this.sync = new ViewMatch();
    if (msg.host === this.deviceId) {
      const saved = this.store.get('match');
      if (!saved || saved.gameId !== msg.gameId) { this.sync = null; this.error = 'lost'; this.emit('update'); return; }
      this.host = new HostMatch({ seed: saved.seed, roster: msg.roster, cfg: msg.cfg }, saved);
      const me = msg.roster.findIndex((p) => p.id === this.deviceId);
      if (me >= 0) this.sync.full(this.host.log.length, this.host.views[me]);
      this.pushViews();
    } else {
      const early = this.earlyPosts.filter((x) => x.g === msg.gameId);
      this.earlyPosts = [];
      for (const x of early) this.onView(x);
    }
    if (this.lastEnd && this.lastEnd.g === msg.gameId) this.reveal = this.lastEnd;
    this.afterChange();
  }

  clearMatch() {
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.botTimers.clear();
    this.outbox.clear();
    this.startMsg = null;
    this.sync = null;
    this.host = null;
    this.reveal = null;
    this.sent = [];
    this.error = null;
  }

  // Partie beenden: alle kommen in den Warteraum zurück, Raum und Code bleiben.
  stopGame() {
    const m = this.startMsg;
    if (!m || !(m.host === this.deviceId || this.isAdmin)) return false;
    const msg = { k: 'stop', g: m.gameId, by: this.deviceId, ts: Math.max(Date.now(), m.ts) };
    this.send('start', msg, true);
    this.onStop(msg);
    return true;
  }

  onStop(msg) {
    if (!Number.isFinite(msg.ts) || msg.ts <= this.stopTs) return;
    this.stopTs = msg.ts;
    if (this.startMsg && this.startMsg.ts <= msg.ts) { this.clearMatch(); this.emit('update'); }
  }

  // Laufende Partie, egal welches Spiel.
  get match() {
    const m = this.startMsg;
    if (!m) return null;
    const i = m.roster.findIndex((p) => p.id === this.deviceId);
    return { game: m.game || 'wizard', gameId: m.gameId, host: m.host, roster: m.roster, cfg: m.cfg, mySeat: i < 0 ? null : i };
  }

  get isHost() { return !!this.startMsg && this.startMsg.host === this.deviceId; }

  // Der Spielleiter der Partie ist weg: ohne sein Gerät geht es nicht weiter.
  get hostGone() {
    const h = this.startMsg && this.startMsg.host;
    return !!h && h !== this.deviceId && (!this.isOnline(h) || this.isAway(h));
  }

  // Spielstand anderer Spiele beim Spielleiter, übersteht ein Neuladen.
  saveMatch(data) { if (this.startMsg) this.store.set('match-' + this.startMsg.game, { gameId: this.startMsg.gameId, data }); }
  loadMatch() {
    const x = this.startMsg && this.store.get('match-' + this.startMsg.game);
    return x && x.gameId === this.startMsg.gameId ? x.data : null;
  }

  // ---------- Wizard ----------
  get game() {
    if (!this.sync) return null;
    const { roster, mySeat, gameId } = this.match;
    if (mySeat !== null && !this.sync.state) return null; // Karten sind noch unterwegs
    return { state: this.sync.state, roster, mySeat, gameId, frames: this.sync.frames };
  }

  get takeover() {
    const out = {};
    if (!this.startMsg) return out;
    for (const m of this.tkMsgs.values()) if (m.g === this.startMsg.gameId) out[m.seat] = !!m.on;
    return out;
  }

  // Eigene Sicht vom Spielleiter: ganz (n, st) oder als Schritte.
  onView(x) {
    if (!this.startMsg || x.g !== this.startMsg.gameId) {
      this.earlyPosts.push(x);
      if (this.earlyPosts.length > 20) this.earlyPosts.shift();
      return;
    }
    if (!this.sync || this.host || x.from !== this.startMsg.host) return;
    let moved = false;
    const safe = defang({ st: x.st || null, steps: Array.isArray(x.steps) ? x.steps : [] });
    if (safe.st) moved = this.sync.full(x.n, { ...safe.st, players: this.startMsg.roster.map(playerEntry) });
    for (const s of safe.steps) moved = this.sync.step(s) || moved;
    for (const slot of this.outbox.keys()) if (slot < this.sync.n) this.outbox.delete(slot);
    if (moved) this.afterChange();
    if (this.sync.gap) this.requestSync();
  }

  viewMsg(seat, have) {
    const h = this.host;
    const steps = have >= 0 ? h.since(seat, have) : null;
    return { k: 'v', g: this.startMsg.gameId, ...(steps ? { steps } : { n: h.log.length, st: h.views[seat] }) };
  }

  pushViews() {
    const n = this.host.log.length;
    this.startMsg.roster.forEach((p, seat) => {
      if (p.bot) return;
      const have = this.sent[seat] ?? -1;
      if (p.id === this.deviceId) { for (const s of this.host.since(seat, this.sync.n) || []) this.sync.step(s); return; }
      // Wer weg ist, fragt nach der Rückkehr selbst nach.
      if (have >= n || (have >= 0 && !this.isOnline(p.id))) return;
      this.sent[seat] = n;
      this.post(p.id, this.viewMsg(seat, have));
    });
  }

  onNeed(x) {
    if (!this.host || x.g !== this.startMsg.gameId) return;
    const seat = this.startMsg.roster.findIndex((p) => p.id === x.from);
    if (seat < 0) return;
    const have = Number.isInteger(x.have) ? x.have : -1;
    if (have >= this.host.log.length) return;
    this.sent[seat] = this.host.log.length;
    this.post(x.from, this.viewMsg(seat, have));
  }

  // Zug eines Mitspielers (nur beim Spielleiter). Der Absender ist durch den Schlüssel geprüft.
  onAct(x) {
    if (!this.host || x.g !== this.startMsg.gameId || !x.a) return;
    const seat = this.startMsg.roster.findIndex((p) => p.id === x.from && !p.bot);
    if (seat < 0 || x.a.seat !== seat) return;
    this.hostOffer(x.slot, x.a);
    if (x.slot < this.host.log.length || this.host.waiting(x.slot, seat)) this.post(x.from, { k: 'ack', g: x.g, slot: x.slot });
  }

  hostOffer(slot, a) {
    const moved = this.host.offer(slot, a);
    this.store.set('match', { gameId: this.startMsg.gameId, seed: this.host.start.seed, ...this.host.dump() });
    if (!moved) return;
    this.pushViews();
    if (this.host.state.phase === 'over' && !this.reveal) {
      // Vorbei: Jetzt dürfen alle alles sehen, damit das Archiv die Partie nachspielen kann.
      this.reveal = { k: 'end', g: this.startMsg.gameId, seed: this.host.start.seed, log: this.host.log };
      this.send('end', { ...this.reveal }, true);
    }
    this.afterChange();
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
    if (this.host) { this.hostOffer(slot, action); return true; }
    this.outbox.set(slot, action);
    this.flushOutbox();
    return true;
  }

  // Eigene Züge, bis der Spielleiter sie bestätigt (Nachrichten können verloren gehen).
  flushOutbox() {
    if (!this.startMsg) return;
    for (const [slot, a] of this.outbox) this.post(this.startMsg.host, { k: 'act', g: this.startMsg.gameId, slot, a });
  }

  setTakeover(seat, on) {
    if (!this.startMsg) return;
    const old = this.tkMsgs.get(this.startMsg.gameId + ':' + seat);
    const msg = { k: 'tk', g: this.startMsg.gameId, seat, on: !!on, by: this.deviceId, ts: Math.max(Date.now(), old ? old.ts : 0) };
    this.send('tk/' + seat, msg, true);
    this.handle({ ...msg, from: this.deviceId });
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

  // App im Hintergrund: weiter anwesend, aber gerade nicht am Tisch.
  setAway(away) {
    if (this.away === !!away) return;
    this.away = !!away;
    this.heartbeat();
    const g = this.game;
    if (!this.away && g && g.mySeat !== null && this.takeover[g.mySeat]) this.setTakeover(g.mySeat, false);
    this.emit('update');
    this.driveBots();
  }

  driveBots() {
    if (!this.host || this.closed) return;
    const st = this.host.state;
    if (st.phase === 'over') return;
    const L = legal(st);
    const seats = L.multi || [L.seat];
    for (const seat of seats) {
      if (seat === null || !this.controlledByBot(seat)) continue;
      const slot = slotFor(st, seat);
      const key = this.startMsg.gameId + ':' + slot + ':' + seat;
      if (this.botTimers.has(key) || this.host.waiting(slot, seat)) continue;
      if (isThinker(levelOf(st, seat))) { this.thinkBot(st, seat, slot, key); continue; }
      const [lo, hi] = this.botDelay;
      const t = setTimeout(() => {
        this.botTimers.delete(key);
        if (this.closed || !this.host) return;
        const cur = this.host.state;
        if (slotFor(cur, seat) !== slot || !this.controlledByBot(seat)) return;
        let a;
        try { a = botAction(stateForBot(cur, seat), seat); } catch { return; }
        this.hostOffer(slot, a);
      }, lo + Math.floor(Math.random() * (hi - lo + 1)));
      this.botTimers.set(key, t);
    }
  }

  // Ultra und Allwissend: sofort im Hintergrund rechnen; der Zug erscheint nach der längeren aus Bedenkzeit und Rechenzeit.
  // Hat sich inzwischen etwas geändert (anderer Zug, neue Partie, Mensch übernimmt), wird das Ergebnis verworfen.
  thinkBot(st, seat, slot, key) {
    const gid = this.startMsg.gameId;
    const [lo, hi] = this.botDelay;
    const wait = lo + Math.floor(Math.random() * (hi - lo + 1));
    const t0 = Date.now();
    const token = {};
    this.botTimers.set(key, token);
    const stale = () => this.closed || !this.host || !this.startMsg || this.startMsg.gameId !== gid;
    think(stateForBot(st, seat), seat, { budgetMs: this.thinkMs }).catch(() => null).then((a) => {
      if (stale() || this.botTimers.get(key) !== token) return;
      const t = setTimeout(() => {
        this.botTimers.delete(key);
        if (stale()) return;
        const cur = this.host.state;
        if (slotFor(cur, seat) !== slot || !this.controlledByBot(seat)) return;
        let act = a;
        try { applyAction(cur, act); } catch { act = null; }
        if (!act) { try { act = levelAction(stateForBot(cur, seat), seat, 'experte'); } catch { return; } }
        this.hostOffer(slot, act);
      }, Math.max(0, wait - (Date.now() - t0)));
      this.botTimers.set(key, t);
    });
  }

  // Wartende Plätze mit Slot; merkt sich, wann dieses Gerät einen Zug zuerst gesehen hat.
  pendingTurns() {
    if (!this.sync || !this.sync.state) return [];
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

  // Zugzeit: Für abwesende Menschen (offline oder App im Hintergrund) spielt das Gerät des Spielleiters nach Ablauf.
  enforceTimer() {
    if (!this.sync || !this.sync.state || this.closed) return;
    const t = this.sync.state.opts.timer;
    const turns = this.pendingTurns();
    if (!t || !t.sec || !this.host) return;
    const limit = t.sec * 1000 * this.timerScale + this.timerGraceMs;
    for (const { seat, slot, key, since } of turns) {
      const p = this.startMsg.roster[seat];
      if (p.bot || this.takeover[seat] || this.timeoutFired.has(key)) continue;
      if (this.isOnline(p.id) && !this.isAway(p.id)) continue;
      if (Date.now() - since < limit) continue;
      const cur = this.host.state;
      if (slotFor(cur, seat) !== slot) continue;
      let a;
      try { a = quickAction(stateForBot(cur, seat), seat); } catch { continue; }
      this.timeoutFired.add(key);
      this.hostOffer(slot, { ...a, auto: true, ...(t.mode === 'penalty' ? { late: 1 } : {}) });
    }
  }

  heartbeat() {
    if (!this.closed) this.send('p', { k: 'hb', id: this.deviceId, ts: Date.now(), away: this.away, ...(this.host ? { g: this.startMsg.gameId, n: this.host.log.length } : {}) });
  }

  watch() {
    let changed = false;
    for (const id of new Set([...this.presence.keys(), ...this.lobbyMap.keys()])) {
      const on = this.isOnline(id);
      if (this.wasOnline.get(id) !== on) { this.wasOnline.set(id, on); changed = true; }
    }
    if (this.sync && !this.host && this.sync.gap) this.requestSync();
    if (this.outbox.size && !this.host) this.flushOutbox();
    if (changed) { this.emit('update'); this.driveBots(); }
    this.enforceTimer();
  }

  // Fehlende Schritte beim Spielleiter holen.
  requestSync() {
    if (!this.sync || this.host || this.match.mySeat === null) return;
    if (Date.now() - this.lastSyncReq < Math.min(1000, this.hbMs)) return;
    this.lastSyncReq = Date.now();
    this.post(this.startMsg.host, { k: 'need', g: this.startMsg.gameId, have: this.sync.n });
  }
}
