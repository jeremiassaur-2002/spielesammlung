// Spielen ohne Internet im Browser durchspielen: der echte Server der Android-App (LanServer.java), der Spielleiter in der
// nachgebauten App (https-Adresse, Brücke ZstAndroid), die Mitspieler über die Netzadresse dieses Computers, also wie auf
// den Handys ohne sicheren Kontext. Jede andere Adresse ist gesperrt; eine Anfrage dorthin gilt als Fehler.
// Aufruf: S=<Ordner für Bilder> [GAME=wizard] [GUESTS=2] [PLAY=60] [ROOT=<Ordner der App>] node tools/lan-browser.mjs
// WAY=wlan: statt des Hotspots das WLAN, in dem alle schon sind. Der Raum ist dann zugleich im Internet offen (Vermittler auf
// diesem Computer): einer scannt den QR-Code, einer tippt auf der Webseite den Code ein. Dazu falsche Codes und Fehler.
// NORTC=1 sperrt die direkte Verbindung der Kurve, dann läuft auch sie über den Server.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { networkInterfaces } from 'node:os';
import { createRequire } from 'node:module';
import { startLan } from './lan.mjs';

const { chromium } = createRequire('/')('playwright');
const S = process.env.S; const GAME = process.env.GAME || 'wizard'; const ROOT = process.env.ROOT || process.cwd();
const NAMES = ['Ben', 'Cleo', 'Dilan', 'Emma', 'Finn', 'Greta', 'Hugo', 'Ida', 'Jonas'].slice(0, Number(process.env.GUESTS || 2));
const HOME = 'https://jeremiassaur-2002.github.io/spielesammlung/';
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', webmanifest: 'application/json' };
const ip = Object.values(networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal).address;
const problems = [];
const bad = (...x) => { problems.push(x.join(' ')); console.log('FEHLER', ...x); };
const ok = (v, what) => { if (v) console.log('ok    ', what); else bad(what); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, what, ms = 15000) => { const end = Date.now() + ms; for (;;) { const x = await fn().catch(() => null); if (x) { console.log('ok    ', what); return x; } if (Date.now() > end) { bad('Zeit um:', what); return null; } await pause(100); } };

// ---------- Android-App im Kleinen ----------
const app = {
  mode: 'hotspot', test: false, lan: null, port: 0, spots: 0, next: null, error: null, page: null, joins: 0,
  state() {
    return JSON.stringify({ up: !!this.lan, hotspot: true, ...(this.error ? { error: this.error } : {}), ...(this.test ? { test: true } : {}), ...(this.lan ? { mode: this.mode, port: this.port, ips: [ip], ...(this.mode === 'hotspot' ? { ssid: 'AndroidShare_' + (4000 + this.spots), pass: 'k;9"x:' + this.spots + 'abc' } : {}) } : {}) });
  },
  tell() { return this.page.evaluate((x) => window.zstLanState && window.zstLanState(x), JSON.parse(this.state())).catch(() => {}); },
  async start(mode, version) {
    ok(/^[0-9a-f]{10}$/.test(version), 'Seite nennt ihre Fassung ' + version);
    await pause(300); this.mode = mode;
    this.error = this.next; this.next = null;
    if (!this.error) {
      this.lan = await startLan({ dir: ROOT, port: this.port });
      this.port = this.lan.port; this.spots++;
      this.lan.host.onText = (t) => { this.box.push(t); if (this.box.length === 1) setTimeout(() => { const l = this.box.splice(0); this.page.evaluate((x) => window.zstLanText && window.zstLanText(x), l).catch(() => {}); }, 0); };
    }
    await this.tell();
    this.error = null;
  },
  box: [],
  async stop() { const l = this.lan; this.lan = null; if (l) await l.close(); },
  async die() { await this.stop(); this.error = 'weg'; await this.tell(); this.error = null; },
};

// Die eigene Adresse dieses Computers nie über einen Proxy aus der Umgebung ansprechen.
// Der Vermittler steht hier auf diesem Computer, die Webseite tut so, als käme sie aus dem Internet: ohne Nachfrage erlauben.
const br = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets'], env: { ...process.env, no_proxy: ip, NO_PROXY: ip } });
const watch = (p, n) => {
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket connection|ERR_CONNECTION|ERR_INTERNET/.test(m.text())) bad(n, m.text()); });
  p.on('pageerror', (e) => bad(n, e.stack));
};
// host: die nachgebaute App; web: die Webseite im Internet ohne App
async function open(n, url, host, size = { width: 390, height: 844 }, web = false) {
  const c = await br.newContext({ viewport: size, deviceScaleFactor: 1, serviceWorkers: 'block', userAgent: host ? 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 ZauberstichApp/2' : undefined, hasTouch: true });
  await c.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if ((host || web) && u.href.startsWith(HOME)) {
      const p = u.pathname.slice('/spielesammlung/'.length) || 'index.html';
      if (p === '__lan') { await r.fulfill({ body: app.state(), contentType: 'application/json' }); return; }
      const f = join(ROOT, p);
      if (!existsSync(f)) { bad(n, '404', p); await r.fulfill({ status: 404 }); return; }
      await r.fulfill({ body: readFileSync(f), contentType: T[p.split('.').pop()] || 'application/octet-stream' });
      return;
    }
    if (!host && u.host === `${ip}:${app.port}`) { await r.continue(); return; }
    bad(n, 'will ins Internet:', u.href);
    await r.abort();
  });
  if (process.env.NORTC) await c.addInitScript(() => { delete window.RTCPeerConnection; });
  const p = await c.newPage();
  watch(p, n);
  p.on('response', (r) => { if (r.status() >= 400) bad(n, r.status(), r.url()); });
  if (host) {
    app.page = p;
    await p.exposeFunction('__lan', (what, a, b) => {
      if (what === 'start') app.start(a, b); else if (what === 'stop') app.stop(); else if (!app.lan) return; else if (what === 'join') { app.joins++; app.lan.host.join(); } else app.lan.host.send(a);
    });
    await p.addInitScript(() => {
      window.ZstAndroid = {
        share() {}, lanState() { const x = new XMLHttpRequest(); x.open('GET', '/spielesammlung/__lan', false); x.send(); return x.responseText; },
        lanStart: (m, v) => { window.__lan('start', m, v); }, lanStop: () => { window.__lan('stop'); }, lanJoin: () => { window.__lan('join'); }, lanSend: (t) => { window.__lan('send', t); },
      };
    });
  }
  await p.goto(url);
  return p;
}
const shot = (p, n) => (S ? p.screenshot({ path: join(S, n + '.png') }) : null);
const text = (p, s) => p.evaluate((x) => { const e = document.querySelector(x); return e && !e.closest('[hidden]') ? e.innerText : ''; }, s);
const on = (p, id) => p.evaluate((x) => document.getElementById(x).classList.contains('active'), id);
// QR-Code vom Bildschirm lesen, wie es die Kamera täte.
let jsQR = null;
try { jsQR = createRequire(join(process.env.NPM || process.cwd(), 'x.js'))('jsqr'); } catch { console.log('(ohne jsqr: Codes werden nicht gelesen, nur die Adresse)'); }
async function scan(p, box) {
  const el = p.locator(box + ' .lan-qr svg');
  await el.waitFor();
  if (!jsQR) return p.locator(box + ' [data-qr]').getAttribute('data-qr');
  const png = (await el.screenshot()).toString('base64');
  const px = await p.evaluate(async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return { w: c.width, h: c.height, d: [...g.getImageData(0, 0, c.width, c.height).data] }; }, png);
  const r = jsQR(new Uint8ClampedArray(px.d), px.w, px.h);
  return r && r.data;
}
// Spielt zufällig mit (nur Wizard).
const auto = (p) => p.evaluate(() => { window.__auto = setInterval(() => {
  const q = (x) => [...document.querySelectorAll(x)].filter((e) => !e.disabled && e.offsetParent);
  if (q('#overlay [data-lan], #lanSheet, #reallyLeave').length) return;
  const sheet = q('#overlay [data-close]')[0]; if (sheet) { sheet.click(); return; }
  const b = q('#panel button').filter((e) => !e.matches('[data-cancel],[data-hexback],[data-tip]')); if (b.length) { b[Math.floor(Math.random() * b.length)].click(); return; }
  const c = q('#hand button:not(.dim)'); if (c.length) (q('#hand .sel')[0] || c[Math.floor(Math.random() * c.length)]).click();
}, 120); });
const state = (p) => p.evaluate(() => [...document.querySelectorAll('.screen.active')].map((e) => e.id) + ' ' + (document.querySelector('#roundInfo') || document.body).innerText.replace(/\s+/g, ' '));

// ---------- Im selben WLAN, ohne Hotspot ----------
if (process.env.WAY === 'wlan') {
  const { default: aedes } = await import('aedes'); const { WebSocketServer, createWebSocketStream } = await import('ws'); const http = await import('node:http');
  const broker = (aedes.default || aedes)(); const net = http.createServer(); const live = new Set(); let online = true;
  new WebSocketServer({ server: net, handleProtocols: (p) => p.values().next().value }).on('connection', (ws) => { if (!online) { ws.terminate(); return; } live.add(ws); broker.handle(createWebSocketStream(ws)); });
  await new Promise((r) => { net.listen(0, '127.0.0.1', r); });
  const site = `${HOME}?broker=ws://127.0.0.1:${net.address().port}`;
  const board = GAME === 'wizard' ? 'table' : 'play';
  const come = async (p, n, code) => { await p.waitForSelector('#start.active'); await p.fill('#nameInput', n); if (code) await p.fill('#codeInput', code); await p.click('#joinBtn'); await until(() => on(p, 'lobby'), n + ' ist im Warteraum'); };
  app.test = true;
  const A = await open('Anna', site, true);
  await A.click(`[data-game="${GAME}"]`); await A.fill('#nameInput', 'Anna'); await A.click('#createBtn');
  await until(async () => /Verbunden/.test(await text(A, '#lobbyConn')), 'Anna hat einen gewöhnlichen Raum im Internet');
  const code = (await text(A, '#roomCode')).trim();
  app.next = 'wlan';
  await A.click('#inviteBtn');
  await until(async () => /in keinem WLAN/.test(await text(A, '.lan-err')), 'ohne WLAN wird erklärt, was fehlt'); await shot(A, 'einladen-kein-wlan');
  await A.click('[data-again]');
  const url = await scan(A, '#inviteBox'); ok(url === `http://${ip}:${app.port}/#${code}`, 'QR-Code führt ins WLAN: ' + url); await shot(A, 'einladen-wlan');
  await A.click('[data-tab="netz"]'); ok(/alte Fassung/.test(await text(A, '#inviteBox')) && !(await A.locator('[data-share]').count()), 'Test-App warnt vor dem Link'); await shot(A, 'einladen-netz-test');
  app.test = false; await A.click('#sheet [data-close]'); await A.click('#inviteBtn'); await A.click('[data-tab="netz"]');
  ok((await scan(A, '#inviteBox')) === `${HOME}#${code}`, 'richtige App zeigt den Link als QR-Code'); await shot(A, 'einladen-netz');
  await A.click('#sheet [data-close]');
  const B = await open('Ben', url, false); await come(B, 'Ben');
  await until(async () => /Verbunden mit dem Handy/.test(await text(B, '#lobbyConn')), 'Ben ist über das WLAN verbunden');
  const C = await open('Cleo', site, false, undefined, true); await C.click(`[data-game="${GAME}"]`); await come(C, 'Cleo', code);
  for (const [n, p] of [['Anna', A], ['Ben', B], ['Cleo', C]]) await until(async () => { const t = await text(p, '#lobbyPlayers'); return ['Anna', 'Ben', 'Cleo'].every((x) => t.includes(x)) && (t.match(/leitet den Raum/g) || []).length === 1; }, n + ' sieht alle drei, Anna leitet');
  ok(/WLAN und im Internet/.test(await text(A, '#lobbyConn')), 'Anna sieht, dass beides offen ist'); await shot(A, 'beide-anna'); await shot(B, 'beide-ben'); await shot(C, 'beide-cleo');
  const D = await open('Dilan', `http://${ip}:${app.port}/`, false); await come(D, 'Dilan', 'ABCDE');
  await until(async () => /gibt es hier nicht/.test(await text(D, '#lobbyConn')), 'falscher Code im WLAN wird gemeldet'); ok(!(await text(D, '#startBtn')) && !(await text(D, '#addBotBtn')), 'kein eigener Raum aus Versehen'); await shot(D, 'falscher-code-wlan');
  const E = await open('Emma', site, false, undefined, true); await E.click(`[data-game="${GAME}"]`); await come(E, 'Emma', 'ABCDE');
  await until(async () => /ist niemand/.test(await text(E, '#lobbyNote')), 'falscher Code im Internet wird gemeldet'); await shot(E, 'falscher-code-netz');
  await A.click('#startBtn');
  for (const [n, p] of [['Anna', A], ['Ben', B], ['Cleo', C]]) await until(() => on(p, board), n + ' ist im Spiel');
  if (GAME === 'wizard') {
    for (const p of [A, B, C]) await auto(p);
    const all = (p) => p.evaluate(() => document.querySelector('.screen.active').innerText + document.querySelectorAll('.screen.active .card').length);
    const moves = async (p, what, ms = 25000) => { const was = await all(p); await until(async () => (await all(p)) !== was, what, ms); };
    await moves(A, 'es wird gespielt'); await moves(B, 'auch bei Ben'); await moves(C, 'auch bei Cleo');
    await B.reload(); await until(() => on(B, board), 'Ben ist nach Neuladen wieder im Spiel'); await auto(B);
    await A.reload(); await until(() => on(A, board), 'Anna ist nach Neuladen wieder im Spiel'); await auto(A);
    await moves(B, 'danach geht es bei Ben weiter'); await moves(C, 'und bei Cleo');
    await app.stop(); await A.reload(); await until(() => on(A, board), 'Anna ist nach einem Neustart der App wieder im Spiel'); await auto(A);
    await until(async () => !!app.lan, 'das WLAN ist von selbst wieder offen'); await moves(B, 'danach geht es bei Ben weiter', 40000); await moves(C, 'und bei Cleo');
  } else { await pause(2500); await shot(A, 'spiel-anna'); await shot(B, 'spiel-ben'); await shot(C, 'spiel-cleo'); }
  await A.evaluate(() => { clearInterval(window.__auto); window.zstBack(); }); await pause(300);
  if (await A.locator('[data-m="leave"]').count()) await A.click('[data-m="leave"]');
  await A.click('#reallyLeave'); await until(async () => !app.lan, 'beim Verlassen schließt auch das WLAN');
  // Über „Ohne Internet spielen“ und wirklich ohne Internet.
  online = false; for (const w of live) w.terminate();
  await A.click(`[data-game="${GAME}"]`).catch(() => {}); await A.click('#offBtn'); await A.click('[data-lan="wlan"]');
  const url2 = await scan(A, '#inviteBox'); await until(async () => /gerade ohne Internet/.test(await text(A, '#lobbyConn')), 'Raum ist auch ohne Internet offen'); await shot(A, 'nur-wlan');
  const F = await open('Finn', url2, false); await come(F, 'Finn');
  await A.click('#sheet [data-close]');
  await until(async () => (await text(A, '#lobbyPlayers')).includes('Finn') && (await text(F, '#lobbyPlayers')).includes('Anna'), 'Finn kommt ohne Internet dazu'); await shot(F, 'nur-wlan-finn');
  console.log(problems.length ? `${problems.length} Fehler:\n` + problems.join('\n') : 'Alles in Ordnung');
  await br.close(); await app.stop(); process.exit(problems.length ? 1 : 0);
}

// ---------- Ablauf ----------
const A = await open('Anna', HOME, true);
await A.click(`[data-game="${GAME}"]`);
await pause(300); await shot(A, 'start');
await A.click('#offBtn'); await until(async () => /Namen/.test(await text(A, '#startMsg')) || (await A.locator('[data-lan="hotspot"]').count()) > 0, 'Blatt öffnet');
await shot(A, 'oeffnen');
await A.click('[data-lan="hotspot"]'); await until(async () => /Namen/.test(await text(A, '#startMsg')), 'ohne Namen geht es nicht weiter');
await A.fill('#nameInput', 'Anna');
app.next = 'erlaubnis';
await A.click('#offBtn'); await A.click('[data-lan="hotspot"]');
await until(async () => /Erlaubnis/.test(await text(A, '.lan-err')), 'abgelehnte Erlaubnis wird erklärt'); await shot(A, 'erlaubnis');
await A.click('[data-lan="hotspot"]');
await until(() => on(A, 'lobby'), 'Warteraum ist offen');
await until(async () => /Offen für alle/.test(await text(A, '#lobbyConn')), 'eigene Seite ist verbunden');
const wifi = await scan(A, '#lanBox'); ok(wifi === 'WIFI:T:WPA;S:AndroidShare_4001;P:k\\;9\\"x\\:1abc;;', 'WLAN-Code: ' + wifi);
await shot(A, 'warteraum-wlan');
await A.click('#lanBox [data-step="2"]');
const url = await scan(A, '#lanBox'); const code = (await text(A, '#roomCode')).trim();
ok(url === `http://${ip}:${app.port}/#${code}`, 'Spiel-Code: ' + url); await shot(A, 'warteraum-spiel');
ok(!(await text(A, '#inviteBtn')), 'kein Einladen-Link ohne Internet');

const guests = [];
for (const n of NAMES) {
  const p = await open(n, url, false, guests.length ? { width: 360, height: 640 } : undefined);
  await p.waitForSelector('#start.active');
  if (!guests.length) {
    ok(await p.evaluate(() => !window.isSecureContext && !(crypto.subtle)), 'Mitspieler ohne sicheren Kontext, wie auf dem Handy');
    ok(!(await text(p, '#createBtn')) && !(await text(p, '#offBtn')) && !(await text(p, '#homeBackBtn')) && !(await text(p, '#apkLink')), 'Mitspieler sieht nur das Beitreten');
    await shot(p, 'beitreten');
  }
  await p.fill('#nameInput', n);
  await p.click('#joinBtn');
  await until(async () => /Verbunden mit dem Handy/.test(await text(p, '#lobbyConn')), n + ' ist verbunden');
  await until(async () => (await text(A, '#lobbyPlayers')).includes(n), 'Anna sieht ' + n);
  guests.push(p);
}
const [B, C] = guests;
await shot(B, 'warteraum-gast'); await shot(A, 'warteraum-voll');
ok(!(await text(B, '#lanBox')) && !(await text(B, '#inviteBtn')), 'Mitspieler sieht keine Codes');
if (process.env.BOT) { await A.click('#addBotBtn'); await A.click('[data-pick]'); await pause(500); }
await A.click('#startBtn');
const board = GAME === 'wizard' ? 'table' : 'play';
for (const [i, p] of [A, ...guests].entries()) await until(() => on(p, board), ['Anna', ...NAMES][i] + ' ist im Spiel');
await pause(2500); await shot(A, 'spiel-anna'); await shot(B, 'spiel-gast');

if (GAME === 'wizard') {
  for (const p of [A, ...guests]) await auto(p);
  const all = (p) => p.evaluate(() => document.querySelector('.screen.active').innerText + document.querySelectorAll('.screen.active .card').length);
  const moves = async (p, what, ms = 25000) => { const was = await all(p); await until(async () => (await all(p)) !== was, what, ms); };
  await moves(A, 'es wird gespielt');
  await B.reload(); await until(() => on(B, board), 'Ben ist nach Neuladen wieder im Spiel'); await auto(B);
  await A.reload(); await until(() => on(A, board), 'Anna ist nach Neuladen wieder im Spiel'); await auto(A);
  await moves(A, 'danach geht es weiter'); await moves(C || B, 'auch bei den anderen');
  // Hotspot geht aus und wieder an.
  await app.die();
  await until(async () => /ausgegangen/.test(await text(A, '.lan-err')), 'Anna erfährt, dass der Hotspot aus ist'); await shot(A, 'hotspot-weg');
  await A.mouse.click(195, 40); ok(await A.locator('[data-lan="hotspot"]').count(), 'Blatt lässt sich nicht aus Versehen wegtippen');
  await until(async () => /Keine Verbindung zum Handy/.test(await text(B, '.lan-lost')), 'Ben erfährt, woran es liegt'); await shot(B, 'gast-ohne-verbindung');
  await A.click('[data-lan="hotspot"]');
  await until(async () => /AndroidShare_4002/.test(await scan(A, '#lanSheet')), 'neue Codes werden gleich gezeigt'); await shot(A, 'neue-codes');
  await until(async () => !(await text(B, '.lan-lost')), 'Bens Hinweis verschwindet wieder');
  await A.click('#sheet [data-close]');
  await moves(A, 'nach neuem Hotspot geht es weiter'); await moves(B, 'auch bei Ben');
  // Die App wird ganz beendet und neu gestartet.
  await app.stop(); await A.reload();
  await until(async () => new RegExp('Dein Raum ' + code).test(await text(A, '#sheet')), 'nach App-Neustart: Raum wieder öffnen'); await shot(A, 'raum-wieder-oeffnen');
  await A.click('[data-lan="hotspot"]');
  await until(() => on(A, board), 'Partie ist wieder da', 30000); await auto(A);
  await moves(A, 'nach App-Neustart geht es weiter', 40000); await moves(B, 'auch bei Ben', 40000);
  const end = Date.now() + Number(process.env.PLAY || 20) * 1000;
  while (Date.now() < end) { await pause(5000); console.log('      ', await state(A), '|', await state(B)); }
}
if (GAME === 'kurve') {
  await A.click('[data-a="next"]'); await pause(5000); await shot(A, 'kurve-anna'); await shot(B, 'kurve-gast');
  const pts = (p) => p.evaluate(() => document.querySelector('.kv-scores').innerText.replace(/\(du\)|\s+/g, ' '));
  await until(async () => /[1-9]/.test((await pts(A)).replace(/[A-Za-z]/g, '')), 'jemand punktet', 40000);
  await pause(4000); console.log('      ', await pts(A), '|', await pts(B), '|', await text(B, '.kv-card'));
  ok((await pts(A)).replace(/ /g, '') === (await pts(B)).replace(/ /g, ''), 'alle sehen denselben Spielstand'); await shot(B, 'kurve-ende');
}
if (GAME === 'meme') {
  const p = (await Promise.all([A, ...guests].map(async (x) => ((await x.getByText('Eigenes Meme').count()) ? x : null)))).find(Boolean);
  await p.getByText('Eigenes Meme').click(); await pause(500);
  await p.setInputFiles('input[type="file"]', { name: 'foto.png', mimeType: 'image/png', buffer: readFileSync(join(ROOT, 'icons/icon-192.png')) });
  await pause(2500); await shot(p, 'meme-eigen'); console.log('      ', (await text(p, '#sheet, .blatt, #play')).replace(/\s+/g, ' ').slice(0, 200));
}
// Verlassen: Anna schließt den Raum.
await A.evaluate(() => { clearInterval(window.__auto); window.zstBack(); });
if (GAME === 'wizard') await A.click('#sheet [data-m="leave"]').catch(() => {});
await until(async () => /Raum schließen/.test(await text(A, '#sheet')), 'Warnung vor dem Schließen'); await shot(A, 'schliessen');
await A.click('#reallyLeave');
await until(() => on(A, 'home'), 'Anna ist auf dem Startbildschirm');
await until(async () => !app.lan, 'Server ist aus');
await pause(3000); await shot(B, 'gast-nach-schluss');
if (process.env.LOG) writeFileSync(process.env.LOG, JSON.stringify(problems, null, 1));
console.log(problems.length ? problems.length + ' Probleme' : 'Alles in Ordnung');
await br.close();
process.exit(problems.length ? 1 : 0);
