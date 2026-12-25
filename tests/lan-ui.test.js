// Oberfläche für das Spielen ohne Internet: Angaben der App, Texte der beiden QR-Codes, Blätter, Bedienung über die Brücke.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Lan, cleanState, wifiText, lanUrl, openHTML, helpHTML, boxHTML, inviteHTML, qrSVG, LAN_ERRORS } from '../src/ui/lan.js';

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

test('Einladen: im WLAN direkt zu diesem Handy, im Internet der Link, Test-App warnt vor der alten Fassung', () => {
  const link = 'https://jeremiassaur-2002.github.io/spielesammlung/#ABCDE';
  const { w, lan } = fake({ state: { ...UP, mode: 'wlan', ips: ['192.168.178.23', '10.0.0.7'], test: true } });
  const html = (tab, l = lan) => inviteHTML({ code: 'ABCDE', link, tab, lan: l });
  assert.match(html('wlan'), /data-qr="http:\/\/192\.168\.178\.23:8377\/#ABCDE".*<b>192\.168\.178\.23:8377<\/b>.*data-ip/s);
  lan.pick = 1; assert.match(html('wlan'), /data-qr="http:\/\/10\.0\.0\.7:8377/);
  assert.match(html('netz'), /alte Fassung.*ABCDE/s);
  assert.ok(!html('netz').includes('data-qr') && !html('netz').includes('data-share'));
  w.ZstAndroid.lanState = () => JSON.stringify({ up: false, hotspot: true, error: 'wlan' }); lan.refresh();
  assert.match(html('wlan'), /in keinem WLAN.*data-again/s);
  assert.ok(html('netz').includes(`data-qr="${link}"`) && html('netz').includes('data-share'));
  lan.busy = true; assert.match(html('wlan'), /Einen Moment/);
  // Ohne Android-App gibt es nur den Weg über das Internet, auch wenn jemand anderes verlangt.
  const web = { app: null, state: { up: false }, pick: 0 };
  assert.ok(html('wlan', web).includes(`data-qr="${link}"`) && !html('wlan', web).includes('data-tab'));
});

test('Einladen in einen offenen Raum ist etwas anderes als einen Raum öffnen', () => {
  const { w, lan } = fake();
  lan.start('wlan', 'v', true); assert.equal(lan.adds, true);
  w.zstLanState({ ...UP, mode: 'wlan' }); assert.equal(lan.adds, true);
  lan.start('hotspot', 'v'); assert.equal(lan.adds, false);
});

test('Spielleiter hinterlegt den Schlüssel zum Raum, sobald sein Vermittler da ist', async () => {
  const { w, lan, calls } = fake({ state: UP });
  const pool = lan.makePool({ scope: 'zst2/r', code: 'ABCDE', bits: new Uint8Array(64), onMessage() {} });
  pool.connect(); w.zstLanText(['Heins']);
  const sent = () => calls.filter(([c]) => c === 'send').map(([, t]) => t);
  const end = Date.now() + 5000;
  while (!sent().some((t) => /^Rzst2\/[0-9a-f]{24}\/key\n/.test(t)) && Date.now() < end) await new Promise((r) => { setTimeout(r, 20); });
  assert.ok(sent().some((t) => /^Rzst2\/[0-9a-f]{24}\/key\n/.test(t)));
  pool.close();
});
