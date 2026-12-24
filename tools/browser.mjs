// Zwei Handys im Browser mit lokalem Vermittler: Startbildschirm, Raum, Beitritt, Start. Zum Ansehen und Suchen von Fehlern.
// Aufruf: S=<Ordner für Bilder> GAME=<wizard|kurve|meme|uno> [PLAY=60] [CFG='{"bid":"hidden"}'] node tools/browser.mjs
// PLAY (nur Wizard): beide Seiten spielen so viele Sekunden zufällig weiter, zwischendurch laden beide neu.
import http from 'node:http'; import {readFileSync,existsSync} from 'node:fs'; import {extname} from 'node:path'; import {createRequire} from 'node:module';
import aedesFactory from 'aedes'; import { WebSocketServer, createWebSocketStream } from 'ws';
const {chromium,devices}=createRequire('/')('playwright'); const S=process.env.S; const GAME=process.env.GAME||'wizard';
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/json','.woff2':'font/woff2'};
const web=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';p=(process.env.ROOT||process.cwd())+p;if(!existsSync(p)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[extname(p)]||'application/octet-stream'});r.end(readFileSync(p))}).listen(0);
const broker=(aedesFactory.default||aedesFactory)(); const bs=http.createServer(); new WebSocketServer({server:bs,handleProtocols:p=>p.values().next().value}).on('connection',ws=>broker.handle(createWebSocketStream(ws))); await new Promise(r=>bs.listen(0,r));
const base=`http://127.0.0.1:${web.address().port}/?broker=ws://127.0.0.1:${bs.address().port}`;
const br=await chromium.launch(); const mk=async(n)=>{const c=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:'block'});const p=await c.newPage();p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(n,m.type(),m.text())});p.on('pageerror',e=>console.log(n,'PAGEERR',e.stack));p.on('response',r=>{if(r.status()>=400)console.log(n,r.status(),r.url())});await p.goto(base);await p.waitForTimeout(700);return p};
const A=await mk('A'); await A.screenshot({path:S+'/home.png'});
const B=await mk('B');
await A.click(`[data-game="${GAME}"]`); await A.waitForTimeout(300); await A.screenshot({path:S+'/start.png'});
if(process.env.CFG)await A.evaluate(c=>localStorage.setItem('zst.cfg',c),process.env.CFG);
await A.fill('#nameInput','Anna'); await A.click('#createBtn'); await A.waitForTimeout(1500);
const code=(await A.textContent('#roomCode')).trim(); console.log('code',code);
await B.goto(base+'#'+code); await B.reload(); await B.waitForTimeout(800); await B.screenshot({path:S+'/join.png'});
await B.fill('#nameInput','Ben'); console.log('B code',await B.inputValue('#codeInput')); await B.click('#joinBtn'); await B.waitForTimeout(2500);
if(GAME==='meme'){const C=await mk('C');await C.goto(base+'#'+code);await C.reload();await C.fill('#nameInput','Cleo');await C.click('#joinBtn');await C.waitForTimeout(1500);}
if(GAME==='wizard'||GAME==='uno'){await A.click('#addBotBtn');await A.waitForTimeout(300);await A.screenshot({path:S+'/levels.png'});await A.click('[data-pick="allwissend"]');await A.waitForTimeout(500);}
await A.waitForTimeout(500);await A.screenshot({path:S+'/lobbyA.png'});await B.screenshot({path:S+'/lobbyB.png'});
if(process.env.SEATS){await A.click('#seatBtn');await A.waitForTimeout(400);await A.click('[data-seat="0"]');await A.click('[data-seat="1"]');await A.waitForTimeout(500);await A.screenshot({path:S+'/seats.png'});await A.click('#sheet [data-close]');}
await A.click('#startBtn'); await A.waitForTimeout(Number(process.env.WAIT||6000)); await A.screenshot({path:S+'/gameA.png'});await B.screenshot({path:S+'/gameB.png'});
if(process.env.PLAY){
 const auto=(p)=>p.evaluate(()=>{setInterval(()=>{const q=(x)=>[...document.querySelectorAll(x)].filter(e=>!e.disabled&&e.offsetParent);
  const sheet=q('#overlay [data-close]')[0]; if(sheet){sheet.click();return;}
  const b=q('#panel button').filter(e=>!e.matches('[data-cancel],[data-hexback],[data-tip]')); if(b.length){b[Math.floor(Math.random()*b.length)].click();return;}
  const c=q('#hand button:not(.dim)'); if(c.length)(q('#hand .sel')[0]||c[Math.floor(Math.random()*c.length)]).click();},120);});
 const rd=(p)=>p.evaluate(()=>[...document.querySelectorAll('.screen.active')].map(e=>e.id)+' '+(document.querySelector('#roundInfo')||document.querySelector('.topbar')||document.body).innerText.slice(0,60).replace(/\s+/g,' ')+' | '+(document.querySelector('#overlay:not([hidden])')?.innerText||'').slice(0,40));
 await auto(A);await auto(B); const end=Date.now()+Number(process.env.PLAY)*1000; let k=0;
 while(Date.now()<end){await A.waitForTimeout(5000);k++;console.log('A',await rd(A),'B',await rd(B)); if(k===3){await B.reload();await B.waitForTimeout(3000);await auto(B);} if(k===5){await A.reload();await A.waitForTimeout(3000);await auto(A);} }
 await A.screenshot({path:S+'/playA.png'});await B.screenshot({path:S+'/playB.png'});
}
console.log('done'); if(!process.env.KEEP){await br.close();process.exit()}
