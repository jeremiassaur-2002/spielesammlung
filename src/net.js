// Transport: mehrere öffentliche MQTT-Broker gleichzeitig (wss), Nachrichten AES-GCM-verschlüsselt.
// Live geprüft am 2026-12-19: diese drei verbinden; shiftr.io läuft über Port 443 (kommt auch durch strenge WLANs).
export const DEFAULT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  { url: 'wss://public.cloud.shiftr.io', username: 'public', password: 'public' },
];

const enc = new TextEncoder();
const dec = new TextDecoder();

export function hex(buf) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomId(bytes = 8) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return hex(a);
}

export function randomUint32() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

function toB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(str) {
  const s = atob(str);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

// Topic und Schlüssel werden aus dem Raum-Code abgeleitet: Fremde am Broker sehen nur Datensalat.
export async function roomKeys(code) {
  const c = code.trim().toUpperCase();
  const t = await crypto.subtle.digest('SHA-256', enc.encode('zauberstich/topic/v1/' + c));
  const k = await crypto.subtle.digest('SHA-256', enc.encode('zauberstich/key/v1/' + c));
  const key = await crypto.subtle.importKey('raw', k, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  return { topic: 'zst1/' + hex(t).slice(0, 24), key };
}

export async function seal(key, obj) {
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return toB64(out);
}

export async function unseal(key, text) {
  try {
    const b = fromB64(text);
    if (b.length < 13) return null;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
    return JSON.parse(dec.decode(pt));
  } catch {
    return null;
  }
}

export function payloadText(payload) {
  if (typeof payload === 'string') return payload;
  return dec.decode(payload);
}

export class BrokerPool {
  constructor({ urls, mqttLib, clientId, will, onMessage, onStatus }) {
    this.urls = urls;
    this.lib = mqttLib;
    this.clientId = clientId;
    this.will = will;
    this.onMessage = onMessage;
    this.onStatus = onStatus || (() => {});
    this.subs = new Set();
    this.clients = [];
  }

  connect() {
    this.clients = this.urls.map((entry, i) => {
      const b = typeof entry === 'string' ? { url: entry } : entry;
      const c = this.lib.connect(b.url, {
        ...(b.username ? { username: b.username, password: b.password } : {}),
        clientId: this.clientId + '-' + i,
        keepalive: 20,
        reconnectPeriod: 2500,
        connectTimeout: 8000,
        clean: true,
        protocolVersion: 4,
        will: this.will ? { topic: this.will.topic, payload: this.will.payload, qos: 0, retain: false } : undefined,
      });
      c.on('connect', () => {
        for (const t of this.subs) c.subscribe(t, { qos: 0 });
        this.onStatus();
      });
      c.on('message', (topic, payload) => this.onMessage(topic, payload));
      c.on('close', () => this.onStatus());
      c.on('error', () => {});
      return c;
    });
  }

  subscribe(topic) {
    this.subs.add(topic);
    for (const c of this.clients) if (c.connected) c.subscribe(topic, { qos: 0 });
  }

  publish(topic, text, retain = false) {
    for (const c of this.clients) c.publish(topic, text, { qos: 0, retain });
  }

  connectedCount() {
    return this.clients.filter((c) => c.connected).length;
  }

  close() {
    for (const c of this.clients) {
      try { c.end(true); } catch { /* egal */ }
    }
  }
}
