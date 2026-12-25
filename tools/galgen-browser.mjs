// Drei Handys und ein Computer spielen eine Partie Wörterraten über einen lokalen Vermittler. Auf jedem Handy wird
// alles mitgeschnitten, was es entschlüsselt: Kein Ratender darf das Wort vor der Auflösung bekommen.
// Aufruf: S=<Ordner für Bilder> node tools/galgen-browser.mjs
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname } from 'node:path';
import { createRequire } from 'node:module';
import aedesFactory from 'aedes';
import { WebSocketServer, createWebSocketStream } from 'ws';

const { chromium } = createRequire('/')('playwright');
const S = process.env.S;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/json', '.woff2': 'font/woff2' };
const web = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  p = process.cwd() + p;
  if (!existsSync(p)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[extname(p)] || 'application/octet-stream' });
  r.end(readFileSync(p));
}).listen(0);
const broker = (aedesFactory.default || aedesFactory)();
const bs = http.createServer();
new WebSocketServer({ server: bs, handleProtocols: (p) => p.values().next().value }).on('connection', (ws) => broker.handle(createWebSocketStream(ws)));
await new Promise((r) => { bs.listen(0, r); });
let funk = ''; // alles, was über den Vermittler läuft
broker.on('publish', (p) => { funk += p.payload.toString('latin1'); });
const base = `http://127.0.0.1:${web.address().port}/?broker=ws://127.0.0.1:${bs.address().port}`;

const fehler = [];
const br = await chromium.launch();
async function handy(name) {
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await c.addInitScript(() => {
    const alt = TextDecoder.prototype.decode;
    window.gehoert = [];
    TextDecoder.prototype.decode = function decode(...a) { const s = alt.apply(this, a); window.gehoert.push(s); return s; };
  });
  const p = await c.newPage();
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/AudioContext/.test(m.text())) /* Ton erst nach einem Tipp */ fehler.push(`${name} ${m.type()} ${m.text()}`); });
  p.on('pageerror', (e) => fehler.push(`${name} ${e.stack}`));
  await p.goto(base);
  await p.waitForTimeout(500);
  return p;
}
const names = ['Anna', 'Ben', 'Cleo'];
const P = [];
for (const n of names) P.push(await handy(n));
const [A, B, C] = P;
const shot = (p, f) => (S ? p.screenshot({ path: `${S}/${f}.png` }) : null);

// Raum öffnen, beitreten, Computer dazu, Schneemann einstellen, starten
await A.click('[data-game="galgen"]');
await A.fill('#nameInput', 'Anna');
await A.click('#createBtn');
await A.waitForTimeout(1200);
const code = (await A.textContent('#roomCode')).trim();
for (const [p, n] of [[B, 'Ben'], [C, 'Cleo']]) {
  await p.goto(`${base}#${code}`);
  await p.reload();
  await p.waitForTimeout(500);
  await p.fill('#nameInput', n);
  await p.click('#joinBtn');
  await p.waitForTimeout(1200);
}
await A.click('#addBotBtn');
await A.click('[data-pick="mittel"]');
await A.waitForTimeout(500);
await A.click('#cfgBtn');
await A.waitForTimeout(400);
await A.click('[data-k="bild"][data-v="schneemann"]');
await A.waitForTimeout(200);
await shot(A, 'einstellungen');
await A.click('#sheet button:has-text("Übernehmen")');
await A.waitForTimeout(600);
await shot(A, 'raum');
await shot(B, 'raum-gast');
await A.click('#startBtn');
await A.waitForSelector('.gm', { timeout: 15000 });
await A.waitForTimeout(1500);

// Eigene Wörter, die sonst nirgends vorkommen
const WORT = { Anna: 'QUITTENMUS', Ben: 'ZWERGPINGUIN', Cleo: 'JUBELSTURM' };
const stand = (p) => p.evaluate(() => {
  const g = document.querySelector('.gm');
  const t = (s) => g.querySelector(s).innerText;
  return { k: ` ${g.className} `, titel: t('.gm-titel span'), wort: t('.gm-wort').replace(/\s+/g, ''), n: g.querySelectorAll('.gm-slot').length, blatt: t('.gm-blatt').replace(/\n+/g, ' ') };
});
let offen = null; // Wort, das gerade geraten wird: { von, wort }
let lecks = 0; let runden = 0; let geprueft = 0; let neuGeladen = false;
async function pruefe() {
  for (const i of [1, 2]) { // der Spielleiter (0) kennt alles, er gilt als fair
    if (names[i] === offen.von) continue;
    const n = await P[i].evaluate((w) => window.gehoert.filter((s) => s.toUpperCase().includes(w)).length + (document.documentElement.innerHTML.toUpperCase().includes(w) ? 1 : 0), offen.wort);
    if (n) { lecks++; console.log('LECK', names[i], offen.wort); }
    geprueft++;
  }
}
const ende = Date.now() + 150000;
while (Date.now() < ende) {
  const st = [];
  for (const p of P) st.push(await stand(p));
  if (st[0].k.includes(' p-ende ')) break;
  if (st[0].k.includes(' p-offen ')) {
    if (offen) {
      console.log('aufgelöst:', st[0].blatt);
      runden++; offen = null;
      if (runden === 1) for (const [i, p] of P.entries()) await shot(p, `offen-${names[i]}`);
    }
    for (const p of P) await p.evaluate(() => document.querySelector('[data-ui="go"]:not(:disabled)')?.click());
    await A.waitForTimeout(500);
    continue;
  }
  if (offen) await pruefe();
  for (const [i, p] of P.entries()) {
    if (st[i].k.includes(' ich-denke ')) {
      if (i === 0) await shot(p, 'ausdenken');
      const w = WORT[names[i]];
      await p.fill('#gm-w', w.toLowerCase());
      await p.fill('#gm-h', 'mein Hinweis');
      await p.click('.gm-form .hot');
      offen = { von: names[i], wort: w };
      await A.waitForTimeout(700);
      await shot(p, `mein-wort-${names[i]}`);
      for (const [k, q] of P.entries()) { const s = await stand(q); console.log(names[k], 'sieht:', s.wort || '-', `(${s.n} Felder)`, s.titel); }
    } else if (st[i].k.includes(' dran ') && st[i].k.includes(' p-raten ')) {
      if (!neuGeladen && i === 1 && offen) {
        neuGeladen = true;
        await p.reload();
        await p.waitForSelector('.gm', { timeout: 15000 });
        await p.waitForTimeout(1200);
        console.log('Ben hat neu geladen:', (await stand(p)).titel);
        await pruefe();
        continue;
      }
      const b = await p.$$('.gm-tasten button:not(:disabled)');
      if (b.length) { await b[Math.floor(Math.random() * b.length)].click(); await p.waitForTimeout(250); }
      if (i === 1 && runden === 1) await shot(p, 'raten-Ben');
    }
  }
  await A.waitForTimeout(150);
}
for (const [i, p] of P.entries()) await shot(p, `ende-${names[i]}`);
console.log('Ende:', (await stand(A)).blatt);
await A.click('[data-ui="again"]');
await A.waitForTimeout(1500);
console.log('Noch eine Partie:', (await stand(B)).titel);
await A.click('[data-ui="menu"]');
await A.click('[data-ui="stop"]');
await A.click('.gm-sheet [data-ui="lobby"]');
await A.waitForTimeout(1200);
console.log('Zurück im Warteraum:', await B.evaluate(() => [...document.querySelectorAll('.screen.active')].map((e) => e.id).join()));
for (const w of Object.values(WORT)) if (funk.toUpperCase().includes(w)) { lecks++; console.log('LECK beim Vermittler', w); }
console.log(`${runden} Wörter, ${geprueft} Prüfungen, ${lecks} Lecks, ${fehler.length} Fehler im Browser`);
for (const f of fehler) console.log(f);
await br.close();
process.exit(lecks || fehler.length || runden < 3 ? 1 : 0);
