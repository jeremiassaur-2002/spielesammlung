// Raum auf dem Handy mit der Android-App: im Internet offen wie jeder andere und auf Wunsch zugleich im WLAN, für alle, die
// ihre Seite von diesem Handy laden. Dieses Gerät reicht alles zwischen beiden Seiten weiter, ohne es zu öffnen: Unterschrieben
// und verschlüsselt haben es die Absender. Gleiche Schnittstelle wie BrokerPool.
import { BrokerPool, payloadText } from './net.js';

// Was der Vermittler aufhebt (send(…, true) in room.js). Bei Laufendem sagt MQTT nicht dazu, ob es aufgehoben wird.
const KEPT = /^((lobby|gcfg|tk)\/.+|cfg|gm|seat|start|end)$/;
const MAX_SEEN = 6000;
const HOLD_MS = 1500;

export class DuoPool {
  constructor(o, makeNet = (x) => new BrokerPool(x)) {
    this.o = o;
    this.subs = new Set();
    this.state = new Map(); // Thema → letzter aufgehobener Text, egal woher
    this.own = new Set(); // davon: von hier oder aus dem WLAN, also sicher der neueste Stand
    this.here = new Set(); // Geräte im WLAN
    this.seen = new Set(); // schon weitergereicht: Jeder Text ist durch seinen Zufallsanteil einmalig
    this.lan = null;
    if (o.will) this.fresh(o.will.payload);
    this.net = makeNet({ ...o, onMessage: (t, x, old) => this.fromNet(t, payloadText(x), old), fresh: () => [...this.own].map((t) => [t, this.state.get(t)]) });
  }

  // true, wenn der Text zum ersten Mal vorbeikommt
  fresh(text) {
    const k = text.slice(0, 40);
    if (this.seen.has(k)) return false;
    this.seen.add(k);
    if (this.seen.size > MAX_SEEN) this.seen = new Set([...this.seen].slice(-MAX_SEEN / 2));
    return true;
  }

  sub(topic) { return topic.slice(this.o.scope.length + 1); }
  wants(topic) { return this.subs.has(topic) || this.subs.has(topic.slice(0, topic.lastIndexOf('/')) + '/+'); }
  keep(topic, text) { if (text) this.state.set(topic, text); else { this.state.delete(topic); this.own.delete(topic); } }

  // WLAN-Seite öffnen, sofort oder mitten im Raum. make(o) liefert einen LanPool.
  openLan(make) {
    if (this.lan) this.lan.close();
    this.lan = make({ ...this.o, onMessage: (t, x, kept) => this.fromLan(t, x, kept), onStatus: () => { this.start(); this.o.onStatus(); }, clears: true });
    for (const t of [...this.subs, this.o.scope + '/m/+']) this.lan.subscribe(t);
    // Wer selbst im WLAN ist, meldet sich dort auch selbst wieder.
    for (const [t, x] of this.state) if (!this.here.has(this.sub(t).replace(/^lobby\//, ''))) this.lan.publish(t, x, true);
    if (this.connected) this.lan.connect();
  }

  closeLan() {
    if (!this.lan) return;
    this.lan.close();
    this.lan = null;
    this.o.onStatus();
  }

  connect() {
    this.connected = true;
    if (!this.lan) { this.start(); return; }
    // Zuerst das WLAN: Der eigene Vermittler hat immer den neuesten Stand.
    this.hold = setTimeout(() => this.start(), HOLD_MS);
    this.lan.connect();
  }

  start() {
    if (this.started || !this.connected) return;
    this.started = true;
    clearTimeout(this.hold);
    this.net.connect();
  }

  fromNet(topic, text, old = false) {
    if (text ? !this.fresh(text) : old) return;
    if (KEPT.test(this.sub(topic))) {
      // Nachzügler eines Vermittlers, der eine Weile weg war, überschreibt nichts Neueres.
      if (!old || !this.state.has(topic)) { this.keep(topic, text); this.own.delete(topic); if (this.lan) this.lan.publish(topic, text, true); }
    } else if (text && this.lan && this.lan.connectedCount()) this.lan.publish(topic, text);
    if (text && this.wants(topic)) this.o.onMessage(topic, text);
  }

  fromLan(topic, text, kept) {
    const sub = this.sub(topic);
    if (sub.startsWith('lobby/') && text && !this.lan.mine.has(topic)) {
      const id = sub.slice(6);
      if (!this.here.has(id)) { this.here.add(id); this.net.subscribe(this.o.scope + '/m/' + id); }
    }
    if (text && !this.fresh(text)) return;
    if (kept) { this.keep(topic, text); if (text) this.own.add(topic); }
    if (!(sub.startsWith('m/') && (this.here.has(sub.slice(2)) || this.wants(topic)))) this.net.publish(topic, text, kept);
    if (text && this.wants(topic)) this.o.onMessage(topic, text);
  }

  subscribe(topic) {
    this.subs.add(topic);
    this.net.subscribe(topic);
    if (this.lan) this.lan.subscribe(topic);
  }

  publish(topic, text, retain = false) {
    if (text) this.fresh(text);
    if (retain) { this.keep(topic, text); if (text) this.own.add(topic); }
    const near = this.lan && (retain || this.lan.connectedCount());
    if (near) this.lan.publish(topic, text, retain);
    const sub = this.sub(topic);
    if (!(near && sub.startsWith('m/') && this.here.has(sub.slice(2)))) this.net.publish(topic, text, retain);
  }

  connectedCount() { return this.net.connectedCount() + (this.lan ? this.lan.connectedCount() : 0); }

  close() {
    clearTimeout(this.hold);
    this.connected = false;
    this.net.close();
    if (this.lan) this.lan.close();
  }
}
