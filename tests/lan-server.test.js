// Der Server aus der Android-App, am Computer gestartet: liefert die Seite aus und vermittelt zwischen den Handys.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import { WebSocket } from 'ws';
import { startLan, hasJava } from '../tools/lan.mjs';

const skip = hasJava() ? false : 'braucht javac';
const until = async (fn, ms = 4000) => { const end = Date.now() + ms; for (;;) { const x = fn(); if (x) return x; if (Date.now() > end) throw new Error('Zeit um'); await new Promise((r) => setTimeout(r, 15)); } };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function phone(lan, { origin = `http://127.0.0.1:${lan.port}` } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${lan.port}/lan`, { origin });
  const got = [];
  ws.on('message', (d) => got.push(String(d)));
  ws.on('error', () => {});
  await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('unexpected-response', (_, r) => reject(new Error(String(r.statusCode)))); });
  await until(() => got.length);
  return { ws, got, say: (t) => ws.send(t), closed: () => ws.readyState === 3 };
}
const raw = (port, text) => new Promise((resolve) => {
  const s = net.connect(port, '127.0.0.1', () => s.write(text));
  let out = '';
  s.on('data', (d) => { out += d; });
  s.on('close', () => resolve(out));
  s.on('error', () => resolve(out));
  setTimeout(() => s.destroy(), 1500);
});

test('Webserver: Startseite mit Merker und passender Sicherheitsregel, Dateien mit richtigem Typ', { skip }, async (t) => {
  const lan = await startLan();
  t.after(() => lan.close());
  const r = await fetch(lan.url);
  const html = await r.text();
  assert.equal(r.status, 200);
  assert.match(html, /<meta name="zst-lan" content="1">/);
  assert.match(html, new RegExp(`connect-src 'self' ws://127\\.0\\.0\\.1:${lan.port} `));
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const js = await fetch(lan.url + 'src/net.js?v=1');
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.match(js.headers.get('cache-control'), /immutable/);
  assert.match(await js.text(), /BrokerPool/);
  assert.equal((await fetch(lan.url + 'icons/icon-192.png')).headers.get('content-type'), 'image/png');
  assert.equal((await fetch(lan.url + 'gibtsnicht.js')).status, 404);
});

test('Webserver: keine Wege aus dem Ordner, kein fremder Name, nur GET', { skip }, async (t) => {
  const lan = await startLan();
  t.after(() => lan.close());
  const host = `Host: 127.0.0.1:${lan.port}\r\n`;
  for (const p of ['/../package.json', '/src/../../etc/passwd', '/%2e%2e/package.json', '//etc/passwd', '/.git/config', '/src/.x', '/src//net.js']) {
    assert.match(await raw(lan.port, `GET ${p} HTTP/1.1\r\n${host}Connection: close\r\n\r\n`), /^HTTP\/1\.1 404/, p);
  }
  assert.match(await raw(lan.port, 'GET / HTTP/1.1\r\nHost: boese.example\r\n\r\n'), /^HTTP\/1\.1 400/);
  assert.match(await raw(lan.port, 'GET / HTTP/1.1\r\n\r\n'), /^HTTP\/1\.1 400/);
  assert.match(await raw(lan.port, `POST / HTTP/1.1\r\n${host}\r\n`), /^HTTP\/1\.1 405/);
  assert.equal(await raw(lan.port, 'x'.repeat(20000)), '');
  assert.equal((await fetch(lan.url)).status, 200, 'läuft danach weiter');
});

test('Vermittler: Abos, Aufgehobenes für Spätere, kein Echo, auch zur Seite des Spielleiters', { skip }, async (t) => {
  const lan = await startLan();
  t.after(() => lan.close());
  const host = []; lan.host.onText = (x) => host.push(x);
  lan.host.join();
  lan.host.send('Sr/+');
  lan.host.send('Rr/cfg\n{"a":"ü\\n"}');
  const a = await phone(lan);
  assert.match(a.got[0], /^H[0-9a-f]{16}$/);
  assert.equal(a.got[0], await until(() => host[0]));
  a.say('Sr/+');
  await until(() => a.got.length === 2);
  assert.equal(a.got[1], 'Rr/cfg\n{"a":"ü\\n"}');
  a.say('Pr/p\nhallo\nzweite Zeile');
  a.say('Pr/tief/er\nkommt nicht an');
  a.say('Px/p\nkommt nicht an');
  a.say('Rr/cfg\n');
  await until(() => host.length === 3);
  assert.equal(host[1], 'Pr/p\nhallo\nzweite Zeile');
  assert.equal(host[2], 'Rr/cfg\n');
  assert.equal(a.got.length, 2, 'kein Echo');
  const b = await phone(lan);
  b.say('Sr/+');
  await pause(150);
  assert.equal(b.got.length, 1, 'Geleertes ist vergessen');
});

test('Vermittler: große Nachrichten in Stücken, letzter Wille, neue Verbindung löst die alte still ab', { skip }, async (t) => {
  const lan = await startLan();
  t.after(() => lan.close());
  const a = await phone(lan);
  const b = await phone(lan);
  b.say('Sr/p'); b.say('Sr/x');
  const big = 'ä'.repeat(300000);
  a.ws.send('Pr/x\n' + big.slice(0, 1000), { fin: false });
  a.ws.send(big.slice(1000), { fin: true });
  await until(() => b.got.length === 2);
  assert.equal(b.got[1], 'Pr/x\n' + big);
  a.say('Igeraet1'); a.say('Wr/p\nweg');
  const a2 = await phone(lan);
  a2.say('Igeraet1'); a2.say('Wr/p\nweg2');
  await until(a.closed);
  await pause(150);
  assert.equal(b.got.length, 2, 'Ablösen meldet niemanden ab');
  a2.ws.terminate();
  await until(() => b.got.length === 3);
  assert.equal(b.got[2], 'Pr/p\nweg2');
});

test('Vermittler: fremde Seiten, Unsinn und Fluten werden getrennt, die anderen spielen weiter', { skip }, async (t) => {
  const lan = await startLan();
  t.after(() => lan.close());
  await assert.rejects(phone(lan, { origin: 'http://boese.example' }), /403/);
  await assert.rejects(phone(lan, { origin: null }), /403/);
  const good = await phone(lan);
  good.say('Sr/x');
  for (const bad of ['Quatsch', 'P', 'P' + 'x'.repeat(500) + '\nx', 'Pr/x\n' + 'x'.repeat(800000)]) {
    const p = await phone(lan);
    p.say(bad);
    await until(p.closed);
  }
  const bin = await phone(lan);
  bin.ws.send(Buffer.from([1, 2, 3]));
  await until(bin.closed);
  const flood = await phone(lan);
  for (let i = 0; i < 20000 && flood.ws.readyState === 1; i++) { flood.say('Pr/y\n' + i); if (i % 500 === 0) await pause(1); }
  await until(flood.closed);
  const other = await phone(lan);
  other.say('Pr/x\nnoch da');
  await until(() => good.got.includes('Pr/x\nnoch da'));
});

test('Vermittler: höchstens 40 Geräte, beim Schließen sind alle getrennt', { skip }, async (t) => {
  const lan = await startLan();
  t.after(() => lan.close());
  const all = await Promise.all(Array.from({ length: 40 }, () => phone(lan)));
  await assert.rejects(phone(lan), /503/);
  all[0].ws.close();
  await until(all[0].closed);
  await pause(100);
  await phone(lan);
  lan.stop();
  await until(() => all.every((p) => p.closed()));
  await assert.rejects(new Promise((_, no) => { http.get(lan.url, () => {}).on('error', no); }));
});
