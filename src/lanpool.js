// Verbindung beim Spielen ohne Internet: Auf dem Handy des Spielleiters läuft der Vermittler (android/…/LanHub.java), alle
// anderen sind per WebSocket mit ihm verbunden, seine eigene Seite direkt über die App. Gleiche Schnittstelle wie BrokerPool.
import { randomId } from './net.js';

const RETRY_MS = [300, 700, 1500, 2500];
const MAX_WAITING = 300;
const SILENT_MS = 4000;
const DEAD_MS = 25000; // der Vermittler meldet sich alle 10 Sekunden

// Handys im WLAN: Die Seite kam vom Handy des Spielleiters, dorthin geht auch die Verbindung.
export const wsLink = (url, WS = globalThis.WebSocket) => (on) => {
  const ws = new WS(url);
  // Bleibt die Verbindung im Aufbau hängen (Funkloch), neu versuchen.
  const t = setTimeout(() => { if (ws.readyState === 0) ws.close(); }, SILENT_MS);
  ws.onmessage = (e) => on.text(String(e.data));
  ws.onclose = () => { clearTimeout(t); on.down(); };
  return { send: (x) => ws.send(x), close: () => ws.close() };
};

// Der Spielleiter selbst: über die Android-App. bridge: { lanJoin(), lanSend(text), up() }, Antworten kommen über
// bridge.onText, und bridge.onDown meldet, dass der Server aus ist oder neu gestartet wurde.
export const appLink = (bridge) => (on) => {
  if (bridge.up && !bridge.up()) throw new Error('Server ist aus');
  bridge.onText = (t) => on.text(t);
  bridge.onDown = () => on.down();
  bridge.lanJoin();
  return { send: (x) => bridge.lanSend(x), close: () => { bridge.onText = () => {}; bridge.onDown = () => {}; } };
};

// keep: { get(), set(x) } merkt sich auf dem Gerät des Spielleiters, was der Vermittler aufheben soll. Beendet Android die App,
// ist der Vermittler weg; nach dem Neustart hat der Raum damit wieder alles, auch die laufende Partie.
export class LanPool {
  constructor({ link, will, onMessage, onStatus, scope = '', keep = null, deadMs = DEAD_MS, clears = false }) {
    this.deadMs = deadMs;
    this.clears = clears; // auch melden, wenn etwas Aufgehobenes geleert wird
    this.link = link;
    this.will = will;
    this.onMessage = onMessage;
    this.onStatus = onStatus || (() => {});
    this.id = randomId(8);
    this.subs = new Set();
    this.mine = new Map(); // selbst Veröffentlichtes, das der Vermittler aufheben soll
    this.waiting = [];
    this.up = false;
    this.off = false;
    this.tries = 0;
    this.server = null;
    this.scope = scope;
    this.keep = keep;
    const old = keep && keep.get();
    if (old && old.scope === scope && Array.isArray(old.mine)) { this.mine = new Map(old.mine); this.server = old.server; }
  }

  remember() { if (this.keep && !this.off) this.keep.set({ scope: this.scope, server: this.server, mine: [...this.mine] }); }

  connect() {
    if (this.off) return;
    let alive = true;
    const down = () => {
      if (!alive) return;
      alive = false;
      this.conn = null;
      const was = this.up;
      this.up = false;
      if (this.off) return;
      clearInterval(this.watch);
      this.again = setTimeout(() => this.connect(), RETRY_MS[Math.min(this.tries++, RETRY_MS.length - 1)]);
      if (was) this.onStatus();
    };
    let last = Date.now();
    try {
      this.conn = this.link({ text: (t) => { last = Date.now(); if (alive && !this.off) this.take(t); }, down });
    } catch { down(); return; }
    // Nach gesperrtem Bildschirm ist die Verbindung oft tot, ohne dass der Browser es meldet.
    const conn = this.conn;
    clearInterval(this.watch);
    this.watch = setInterval(() => {
      if (Date.now() - last < this.deadMs) return;
      try { conn.close(); } catch { /* egal */ }
      down();
    }, this.deadMs / 5);
  }

  take(t) {
    const cut = t.indexOf('\n');
    const topic = t.slice(1, cut < 0 ? undefined : cut);
    if (t[0] === 'H') { this.hello(topic); return; }
    if (cut < 0 || (t[0] !== 'P' && t[0] !== 'R')) return;
    const text = t.slice(cut + 1);
    if (t[0] === 'R' && this.mine.has(topic) && this.mine.get(topic) !== text) { this.mine.delete(topic); this.remember(); } // jemand anderes hat es neu gesetzt
    if (text || this.clears) this.onMessage(topic, text, t[0] === 'R');
  }

  hello(server) {
    const fresh = server !== this.server;
    this.server = server;
    if (fresh) this.remember();
    this.tries = 0;
    this.up = true;
    this.send('I' + this.id);
    if (this.will) this.send('W' + this.will.topic + '\n' + this.will.payload);
    // Vor dem Abonnieren: Ein neu gestarteter Vermittler weiß nichts mehr, also bringt jeder mit, was von ihm stammt.
    if (fresh) for (const [topic, text] of this.mine) this.send('R' + topic + '\n' + text);
    for (const s of this.subs) this.send('S' + s);
    for (const x of this.waiting.splice(0)) this.send(x);
    this.onStatus();
  }

  send(x) {
    try { this.conn.send(x); } catch { /* Verbindung bricht gerade ab, es wird neu verbunden */ }
  }

  subscribe(topic) {
    this.subs.add(topic);
    if (this.up) this.send('S' + topic);
  }

  publish(topic, text, retain = false) {
    if (this.off) return;
    if (retain) { if (text) this.mine.set(topic, text); else this.mine.delete(topic); this.remember(); }
    const x = (retain ? 'R' : 'P') + topic + '\n' + text;
    if (this.up) { this.send(x); return; }
    // Aufzuhebendes geht beim ersten Verbinden über mine raus, danach muss es in die Warteschlange.
    if (retain && text && this.server === null) return;
    this.waiting.push(x);
    if (this.waiting.length > MAX_WAITING) this.waiting.shift();
  }

  connectedCount() { return this.up && !this.off ? 1 : 0; }

  close() {
    this.off = true;
    this.up = false;
    clearTimeout(this.again);
    clearInterval(this.watch);
    if (this.conn) { try { this.conn.close(); } catch { /* schon zu */ } }
  }
}
