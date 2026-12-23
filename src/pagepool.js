// Verbindung für die Testfassung auf claude.ai: Dort sind die Vermittler gesperrt, aber alle Geräte, die dieselbe Seite
// offen haben, erreichen sich über die Seite. Gleiche Schnittstelle wie BrokerPool. Was sonst der Vermittler aufhebt
// (Warteraum, Start), hebt hier jedes Gerät auf und schickt es denen, die neu dazukommen.
const PART = 3300; // eine Sendung der Seite fasst höchstens 4096 Bytes
const GAP_MS = 45;

const matches = (sub, topic) => sub === topic
  || (sub.endsWith('/+') && topic.startsWith(sub.slice(0, -1)) && !topic.slice(sub.length - 1).includes('/'));

export class PagePool {
  // page: das Objekt der Seite (claude.use('room')); scope: Anfang aller Themen dieses Raums
  constructor(page, scope, { onMessage, onStatus }) {
    this.page = page;
    this.scope = scope;
    this.onMessage = onMessage;
    this.onStatus = onStatus || (() => {});
    this.subs = new Set();
    this.mine = new Set(); // selbst veröffentlicht: ab und zu wiederholen, falls es jemand verpasst hat
    this.kept = new Map(); // Thema → letzter aufgehobener Text
    this.queue = [];
    this.parts = [];
    this.open = new Map(); // halb angekommene Sendungen
    this.no = 0;
    this.up = false;
    this.off = false;
    this.stops = [];
  }

  connect() {
    this.stops = [
      this.page.on('z', (e) => { if (!e.sameTab) this.part(e.peer, e.data); }),
      this.page.on('hi', (e) => {
        if (e.sameTab || !e.data || e.data.s !== this.scope) return;
        clearTimeout(this.again);
        this.again = setTimeout(() => { for (const [t, p] of this.kept) this.queue.push({ t, p, r: 1 }); }, 100 + Math.random() * 300);
      }),
    ];
    this.up = true;
    this.pump = setInterval(() => this.flush(), GAP_MS);
    this.rep = setInterval(() => { for (const t of this.mine) if (this.kept.has(t)) this.queue.push({ t, p: this.kept.get(t), r: 1 }); }, 8000);
    this.hello();
    // Zweimal fragen, was schon da ist: Sendungen können verloren gehen.
    this.second = setTimeout(() => this.hello(), 1500);
    setTimeout(() => this.onStatus(), 0);
  }

  hello() { this.emit('hi', { s: this.scope }); }

  emit(topic, data, again = true) {
    if (this.off) return;
    Promise.resolve().then(() => this.page.emit(topic, data)).catch((e) => {
      if (again && e && e.code !== 'invalid_argument') setTimeout(() => this.emit(topic, data, false), 400);
    });
  }

  // Alles Wartende zusammen verschicken, in Stücken, die klein genug sind.
  flush() {
    if (!this.parts.length && this.queue.length) {
      const text = JSON.stringify(this.queue.splice(0));
      const n = Math.ceil(text.length / PART);
      const id = ++this.no;
      for (let i = 0; i < n; i++) this.parts.push({ s: this.scope, id, i, n, d: text.slice(i * PART, (i + 1) * PART) });
    }
    const p = this.parts.shift();
    if (p) this.emit('z', p);
  }

  part(peer, x) {
    if (this.off || !x || x.s !== this.scope || typeof x.d !== 'string' || !Number.isInteger(x.n) || x.n < 1 || x.n > 400 || !Number.isInteger(x.i) || x.i < 0 || x.i >= x.n) return;
    const key = peer + ':' + x.id;
    const got = this.open.get(key) || { list: [], left: x.n };
    if (got.list[x.i] === undefined) { got.list[x.i] = x.d; got.left--; }
    this.open.set(key, got);
    if (this.open.size > 40) this.open.delete(this.open.keys().next().value);
    if (got.left > 0) return;
    this.open.delete(key);
    let msgs;
    try { msgs = JSON.parse(got.list.join('')); } catch { return; }
    if (Array.isArray(msgs)) for (const m of msgs) this.take(m);
  }

  take(m) {
    if (!m || typeof m.t !== 'string' || typeof m.p !== 'string') return;
    if (m.r) { if (this.kept.get(m.t) !== m.p) this.mine.delete(m.t); this.keep(m.t, m.p); }
    if (m.p && [...this.subs].some((s) => matches(s, m.t))) this.onMessage(m.t, m.p);
  }

  keep(t, p) {
    if (!p) this.kept.delete(t);
    else if (this.kept.has(t) || this.kept.size < 200) this.kept.set(t, p);
  }

  subscribe(topic) { this.subs.add(topic); }

  publish(t, p, retain = false) {
    if (retain) { this.keep(t, p); this.mine.add(t); }
    this.queue.push({ t, p, ...(retain ? { r: 1 } : {}) });
  }

  connectedCount() { return this.up && !this.off ? 1 : 0; }

  close() {
    this.off = true;
    clearInterval(this.pump);
    clearInterval(this.rep);
    clearTimeout(this.again);
    clearTimeout(this.second);
    for (const stop of this.stops) if (typeof stop === 'function') stop();
  }
}
