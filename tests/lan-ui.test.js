// Oberfläche für das Spielen ohne Internet: Angaben der App, Texte der beiden QR-Codes, Blätter, Bedienung über die Brücke.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Lan, cleanState, wifiText, lanUrl, openHTML, helpHTML, boxHTML, qrSVG, LAN_ERRORS } from '../src/ui/lan.js';

const UP = { up: true, hotspot: true, mode: 'hotspot', port: 8377, ips: ['192.168.43.1', '10.0.0.7'], ssid: 'AndroidShare_1', pass: 'geheim' };
function fake({ guest = false, state = { up: false, hotspot: true } } = {}) {
  const calls = []; const box = {};
  const app = { lanStart: (...a) => calls.push(['start', ...a]), lanStop: () => calls.push(['stop']), lanState: () => JSON.stringify(state), lanJoin: () => calls.push(['join']), lanSend: (t) => calls.push(['send', t]) };
  const w = { document: { querySelector: () => (guest ? {} : null) }, location: { host: '192.168.43.1:8377' }, ZstAndroid: guest ? undefined : app };
  const store = { get: (k) => box[k] || null, set: (k, v) => { box[k] = v; } };
  const seen = [];
  return { w, calls, box, seen, lan: new Lan(w, store, (s) => seen.push(s)) };
}

test('Angaben der App: nur, was die erwartete Form hat', () => {
  assert.deepEqual(cleanState(null), { up: false, hotspot: false });
  const s = cleanState({ ...UP, up: 'ja', port: '1; x', ips: ['192.168.1.2', 'boese.example', 7], ssid: 5 });
  assert.equal(s.up, false); assert.equal(s.port, 0); assert.deepEqual(s.ips, ['192.168.1.2']); assert.equal(s.ssid, null);
});

test('QR-Codes: Sonderzeichen im WLAN-Namen und Passwort, Adresse mit Raum-Code', async () => {
  assert.equal(wifiText('Annas; "Netz"', 'a:b,c\\d'), 'WIFI:T:WPA;S:Annas\\; \\"Netz\\";P:a\\:b\\,c\\\\d;;');
  assert.equal(wifiText('Offen', null), 'WIFI:T:nopass;S:Offen;;');
  assert.equal(lanUrl(UP, 'ABCDE'), 'http://192.168.43.1:8377/#ABCDE');
  assert.equal(lanUrl(UP, 'ABCDE', 3), 'http://10.0.0.7:8377/#ABCDE');
  const svg = await qrSVG('WIFI:T:WPA;S:Müllers Netz;P:x;;');
  assert.match(svg, /^<svg viewBox="0 0 (\d+) \1"/);
});

test('Blätter: Fehler erklärt, fremder Text entschärft, Hotspot nur, wo es geht', () => {
  for (const [k, t] of Object.entries(LAN_ERRORS)) assert.ok(openHTML({ hotspot: true, error: k }).includes(t.slice(0, 20)), k);
  assert.ok(openHTML({ hotspot: true, error: 'unbekannt' }).includes(LAN_ERRORS.server.slice(0, 20)));
  assert.ok(!openHTML({ hotspot: false }).includes('data-lan="hotspot"'));
  assert.match(openHTML({ hotspot: true }, 'ABCDE'), /Dein Raum ABCDE ist zu.*data-lan="leave"/s);
  assert.ok(!helpHTML({ apk: false }).includes('zauberstich.apk'));
  assert.match(helpHTML({ apk: true, old: true }), /alte Fassung.*zauberstich\.apk/s);
  const { lan } = fake({ state: { ...UP, ssid: '<img src=x>' } });
  lan.step = 1;
  const html = boxHTML(lan, 'ABCDE');
  assert.ok(!html.includes('<img')); assert.ok(html.includes('&lt;img'));
});

test('Spielleiter: öffnen, Neustart meldet die alte Verbindung ab, schließen räumt auf', async () => {
  const { w, lan, calls, seen, box } = fake();
  assert.equal(lan.guest, false);
  lan.start('hotspot', 'abc');
  assert.deepEqual(calls.pop(), ['start', 'hotspot', 'abc']); assert.equal(lan.busy, true);
  w.zstLanState(UP);
  assert.equal(lan.busy, false); assert.equal(seen.length, 1); assert.equal(lan.state.up, true);
  const got = [];
  const pool = lan.makePool({ scope: 'r', onMessage: (t, x) => got.push([t, x]) });
  pool.connect();
  assert.deepEqual(calls.pop(), ['join']);
  w.zstLanText(['Heins', 'Pr/x\nhallo']);
  assert.deepEqual(got, [['r/x', 'hallo']]); assert.equal(pool.connectedCount(), 1);
  pool.publish('r/start', 'P', true);
  assert.deepEqual(box.lan.mine, [['r/start', 'P']]);
  w.zstLanState({ up: false, hotspot: true, error: 'weg' });
  assert.equal(pool.connectedCount(), 0); assert.equal(lan.state.error, 'weg');
  w.zstLanState(UP);
  await new Promise((r) => { setTimeout(r, 400); });
  assert.deepEqual(calls.pop(), ['join']);
  pool.close();
  lan.stop(1);
  await new Promise((r) => { setTimeout(r, 10); });
  assert.deepEqual(calls.pop(), ['stop']); assert.equal(box.lan, null);
});

test('Gleich wieder öffnen: Das verzögerte Schließen des alten Raums trifft den neuen nicht', async () => {
  const { w, lan, calls } = fake();
  w.zstLanState(UP);
  lan.stop(5); lan.start('wlan', 'v');
  await new Promise((r) => { setTimeout(r, 20); });
  assert.deepEqual(calls, [['start', 'wlan', 'v']]);
});

test('Mitspieler: erkennt die Seite vom Handy des Spielleiters, ohne App', () => {
  const { lan } = fake({ guest: true });
  assert.equal(lan.guest, true); assert.equal(lan.app, null);
  lan.stop();
});
