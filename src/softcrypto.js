// Ersatz für crypto.subtle: Browser bieten es nur auf gesicherten Seiten (https) an. Beim Spielen ohne Internet kommt die
// Seite über http vom Handy des Spielleiters. Gleiche Aufrufe, gleiche Formate, nur das, was net.js braucht.
import { p256, sha256, pbkdf2Async, gcm } from '../vendor/noble.min.js';

const u8 = (x) => (x instanceof Uint8Array ? x : ArrayBuffer.isView(x) ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : new Uint8Array(x));
const nameOf = (alg) => (typeof alg === 'string' ? alg : alg.name);
const buf = (a) => a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength);
const url64 = (a) => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unurl64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const key = (type, algorithm, raw, extractable = true) => ({ type, algorithm: { name: algorithm }, extractable, raw });
const need = (ok, text) => { if (!ok) throw new Error(text); };

function publicKey(raw) {
  need(raw.length === 65 && raw[0] === 4, 'Schlüssel hat das falsche Format');
  p256.Point.fromBytes(raw).assertValidity(); // nur Punkte, die auf der Kurve liegen
  return raw;
}

export const subtle = {
  async digest(alg, data) {
    need(nameOf(alg) === 'SHA-256', 'nur SHA-256');
    return buf(sha256(u8(data)));
  },

  async importKey(format, data, alg, extractable = true) {
    const name = nameOf(alg);
    if (format === 'jwk') {
      need(data.kty === 'EC' && data.crv === 'P-256' && typeof data.d === 'string', 'Schlüssel hat das falsche Format');
      const d = unurl64(data.d);
      need(p256.utils.isValidSecretKey(d), 'Schlüssel hat das falsche Format');
      return key('private', name, d, extractable);
    }
    const raw = u8(data).slice();
    if (name === 'ECDH' || name === 'ECDSA') return key('public', name, publicKey(raw), extractable);
    if (name === 'AES-GCM') need(raw.length === 32, 'nur 256 Bit');
    return key('secret', name, raw, extractable);
  },

  async exportKey(format, k) {
    if (format === 'raw') return buf(k.raw);
    const pub = p256.getPublicKey(k.raw, false);
    return { kty: 'EC', crv: 'P-256', x: url64(pub.slice(1, 33)), y: url64(pub.slice(33)), d: url64(k.raw), ext: true };
  },

  async generateKey(alg) {
    const d = p256.utils.randomSecretKey();
    return { privateKey: key('private', nameOf(alg), d), publicKey: key('public', nameOf(alg), p256.getPublicKey(d, false)) };
  },

  async deriveBits(alg, k, bits) {
    if (alg.name === 'ECDH') return buf(p256.getSharedSecret(k.raw, alg.public.raw, false).slice(1, 1 + bits / 8));
    // In Stücken, damit das Handy dabei bedienbar bleibt.
    return buf(await pbkdf2Async(sha256, k.raw, u8(alg.salt), { c: alg.iterations, dkLen: bits / 8, asyncTick: 25 }));
  },

  async encrypt(alg, k, data) { return buf(gcm(k.raw, u8(alg.iv)).encrypt(u8(data))); },
  async decrypt(alg, k, data) { return buf(gcm(k.raw, u8(alg.iv)).decrypt(u8(data))); },

  async sign(alg, k, data) { return buf(p256.sign(u8(data), k.raw)); },
  async verify(alg, k, sig, data) {
    try { return p256.verify(u8(sig), u8(data), k.raw, { lowS: false }); } catch { return false; }
  },
};
