// Transport: mehrere öffentliche MQTT-Broker gleichzeitig (wss), Nachrichten AES-GCM-verschlüsselt.
// Live geprüft am 2026-12-19: diese drei verbinden; shiftr.io läuft über Port 443 (kommt auch durch strenge WLANs).
export const DEFAULT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  { url: 'wss://public.cloud.shiftr.io', username: 'public', password: 'public' },
];

const enc = new TextEncoder();
const dec = new TextDecoder();

// Rechenwerk für die Verschlüsselung: das des Browsers; auf Seiten über http (Spielen ohne Internet) gibt es das nicht,
// dann der Ersatz in JavaScript, der nur dort geladen wird.
let subtleApi = null;
export function useSubtle(s) { subtleApi = s; }
async function subtle() {
  if (!subtleApi) subtleApi = globalThis.crypto.subtle || (await import('./softcrypto.js')).subtle;
  return subtleApi;
}

export async function sha256Hex(u8) { return hex(await (await subtle()).digest('SHA-256', u8)); }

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

export function toB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(str) {
  const s = atob(str);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

// Topic und Schlüssel werden aus dem Raum-Code abgeleitet: Fremde am Broker sehen nur Datensalat. Der Code ist kurz,
// deshalb ist die Ableitung absichtlich langsam (PBKDF2), damit sich Codes nicht schnell durchprobieren lassen.
export async function roomKeys(code, iterations = 600000) {
  const base = await (await subtle()).importKey('raw', enc.encode(code.trim().toUpperCase()), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await (await subtle()).deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('spielesammlung/raum/v2'), iterations }, base, 512));
  return keysFrom(bits);
}
// bits: So bekommen Mitspieler im WLAN den fertigen Schlüssel (door.js), statt selbst lange zu rechnen.
export async function keysFrom(bits) {
  const key = await (await subtle()).importKey('raw', bits.slice(0, 32), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  return { topic: 'zst2/' + hex(bits.slice(32, 44)), key, bits };
}

export async function seal(key, obj) {
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ct = new Uint8Array(await (await subtle()).encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return toB64(out);
}

export async function unseal(key, text) {
  try {
    const b = fromB64(text);
    if (b.length < 13) return null;
    const pt = await (await subtle()).decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
    return JSON.parse(dec.decode(pt));
  } catch {
    return null;
  }
}

// ---------- Post an ein einzelnes Gerät ----------
// Jedes Gerät hat ein eigenes Schlüsselpaar (ECDH P-256). Aus dem eigenen geheimen und dem fremden öffentlichen
// Schlüssel entsteht für je zwei Geräte ein gemeinsamer Schlüssel; der Raum-Code reicht zum Mitlesen nicht.
const EC = { name: 'ECDH', namedCurve: 'P-256' };

const SIG = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };

// saved: früher gespeicherte Schlüssel dieses Geräts; ohne (oder defekt) entstehen neue.
// pub = öffentlicher Teil zum Verschlüsseln und zum Prüfen der Unterschrift, mit Punkt getrennt.
export async function loadIdentity(saved) {
  if (saved && saved.pub && saved.jwk && saved.sigJwk) {
    try {
      return {
        ...saved,
        priv: await (await subtle()).importKey('jwk', saved.jwk, EC, false, ['deriveBits']),
        sig: await (await subtle()).importKey('jwk', saved.sigJwk, SIG, false, ['sign']),
      };
    } catch { /* neu anlegen */ }
  }
  const a = await (await subtle()).generateKey(EC, true, ['deriveBits']);
  const b = await (await subtle()).generateKey(SIG, true, ['sign', 'verify']);
  const raw = async (k) => toB64(new Uint8Array(await (await subtle()).exportKey('raw', k)));
  return {
    pub: (await raw(a.publicKey)) + '.' + (await raw(b.publicKey)),
    jwk: await (await subtle()).exportKey('jwk', a.privateKey), sigJwk: await (await subtle()).exportKey('jwk', b.privateKey),
    priv: a.privateKey, sig: b.privateKey,
  };
}

export async function sign(ident, text) {
  return toB64(new Uint8Array(await (await subtle()).sign(SIGN, ident.sig, enc.encode(text))));
}

const verifiers = new Map();
export async function verify(pub, text, sig) {
  try {
    if (!verifiers.has(pub)) {
      if (verifiers.size > 200) verifiers.clear();
      verifiers.set(pub, (await subtle()).importKey('raw', fromB64(pub.split('.')[1]), SIG, false, ['verify']));
    }
    return await (await subtle()).verify(SIGN, await verifiers.get(pub), fromB64(sig), enc.encode(text));
  } catch {
    return false;
  }
}

export async function pairKey(priv, pub) {
  const other = await (await subtle()).importKey('raw', fromB64(pub.split('.')[0]), EC, false, []);
  const bits = new Uint8Array(await (await subtle()).deriveBits({ name: 'ECDH', public: other }, priv, 256));
  const label = enc.encode('zauberstich/pair/v1/');
  const mix = new Uint8Array(label.length + bits.length);
  mix.set(label);
  mix.set(bits, label.length);
  const k = await (await subtle()).digest('SHA-256', mix);
  return (await subtle()).importKey('raw', k, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

// Geheimer Startwert einer Partie: 256 Bit, damit niemand ihn aus den eigenen Karten durchprobieren kann.
export function randomKey() {
  const a = new Uint32Array(8);
  crypto.getRandomValues(a);
  return [...a];
}

export function payloadText(payload) {
  if (typeof payload === 'string') return payload;
  return dec.decode(payload);
}

export class BrokerPool {
  // fresh(): Liste [Thema, Text], die ein Vermittler beim Verbinden bekommt. Dann staut sich für getrennte nichts an.
  constructor({ urls, mqttLib, clientId, will, onMessage, onStatus, fresh = null }) {
    this.fresh = fresh;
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
        if (this.fresh) for (const [t, x] of this.fresh()) c.publish(t, x, { qos: 0, retain: true });
        this.onStatus();
      });
      // drittes Feld: lag schon beim Vermittler, bevor wir kamen
      c.on('message', (topic, payload, packet) => this.onMessage(topic, payload, !!(packet && packet.retain)));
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
    for (const c of this.clients) if (!this.fresh || c.connected) c.publish(topic, text, { qos: 0, retain });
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
