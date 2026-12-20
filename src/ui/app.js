// App-Steuerung: Start, Warteraum, Blätter (Menü, Regeln, Punkteblock), Verbindung.
import { RoomClient } from '../room.js';
import { ENGINE_VERSION } from '../engine.js';
import { cardInfo, cardName, SUIT_NAMES } from '../cards.js';
import { randomId } from '../net.js';
import { moved, shuffled, versionMismatch } from '../seating.js';
import { cardSVG } from './cardart.js';
import { setSound, soundOn, unlockAudio, sfx } from './sound.js';
import { Table, SEAT_COLORS, esc, initials, cardEl, effLabel } from './table.js';

const $ = (s) => document.querySelector(s);
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
const params = new URLSearchParams(location.search);
// ?p=2 usw.: getrenntes Profil auf demselben Gerät (zum Testen mit zwei Tabs)
const NS = 'zst' + (/^\w{1,8}$/.test(params.get('p') || '') ? '-' + params.get('p') : '') + '.';
const store = {
  get(k, d) { try { const v = localStorage.getItem(NS + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { if (v === null) localStorage.removeItem(NS + k); else localStorage.setItem(NS + k, JSON.stringify(v)); } catch { /* egal */ } },
};
const testBroker = params.get('broker');

let deviceId = store.get('device');
if (!deviceId) { deviceId = randomId(8); store.set('device', deviceId); }
setSound(store.get('sound', true));

let room = null;
const table = new Table({ toast, roundSummary, gameOver, cardInfo: showCardInfo, lastTrick: openLastTrick });

const RULE_TEXT = {
  wiz: 'Zauberer: Der erste Zauberer im Stich gewinnt, nur der Drache ist stärker. Darf immer gespielt werden.',
  narr: 'Narr: Verliert fast immer. Liegen nur Narren (oder Fee und Hexe) im Stich, gewinnt der erste Narr. Darf immer gespielt werden.',
  DRA: 'Drache: Höchste Karte im Spiel, schlägt sogar jeden Zauberer. Nur wenn die Fee im selben Stich liegt, gewinnt die Fee.',
  FEE: 'Fee: Noch niedriger als ein Narr. Liegt aber der Drache im selben Stich, gewinnt die Fee.',
  WER: 'Werwolf: Wer ihn bekommt, tauscht ihn vor den Ansagen gegen die Trumpfkarte und bestimmt Trumpf oder „kein Trumpf“.',
  JON: 'Jongleur: Zählt 7½ in einer Farbe, die du beim Ausspielen wählst. Nach dem Stich gibt jeder eine Karte nach links (nicht im letzten Stich der Runde).',
  BOM: 'Bombe: Den Stich bekommt niemand, er zählt für keine Ansage. Wer ihn sonst bekommen hätte, spielt als Nächstes aus.',
  WOL: 'Wolke: Zählt 9¾ in einer Farbe, die du beim Ausspielen wählst. Wer den Stich gewinnt, muss am Rundenende seine Ansage um 1 nach oben oder unten ändern. Liegt eine Bombe im Stich, passiert nichts.',
  GES: 'Gestaltenwandler: Du sagst beim Ausspielen, ob er als Zauberer oder als Narr zählt.',
  VAM: 'Vampir: Wird zu einer Kopie der Trumpfkarte, mit allen ihren Effekten. Liegt dort der Werwolf, wird sofort eine neue Trumpfkarte aufgedeckt, die ab diesem Stich gilt.',
  HEX: 'Hexe: Niedrigste Karte. Nach dem Stich legst du eine Handkarte in den Stich und nimmst dir eine beliebige Karte daraus.',
};
const ruleFor = (c) => {
  const i = cardInfo(c);
  if (i.type === 'num') return SUIT_NAMES[i.suit] + ' ' + i.value + ': Die höchste Karte der angespielten Farbe gewinnt, Trumpf schlägt alle anderen Farben. Du musst die angespielte Farbe bedienen, wenn du sie hast; Sonderkarten darfst du trotzdem immer spielen.';
  return RULE_TEXT[i.type === 'wiz' ? 'wiz' : i.type === 'narr' ? 'narr' : c];
};

// ---------- kleine Helfer ----------
function show(id) {
  for (const el of document.querySelectorAll('.screen')) el.classList.toggle('active', el.id === id);
  if (id === 'table') wakeLock(); else releaseWake();
}
const active = (id) => $('#' + id).classList.contains('active');

function toast(text, ms = 2800) {
  let box = active('table') ? $('#toasts') : document.getElementById('gtoasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'gtoasts'; box.className = 'toasts'; box.style.position = 'fixed'; box.style.zIndex = '60';
    document.body.appendChild(box);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), ms);
}

function openSheet(html, bind) {
  const sh = $('#sheet');
  sh.innerHTML = html;
  $('#overlay').hidden = false;
  sh.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheet));
  if (bind) bind(sh);
  const f = sh.querySelector('button');
  if (f) f.focus({ preventScroll: true });
}
function closeSheet() { $('#overlay').hidden = true; $('#sheet').innerHTML = ''; }
$('#overlay').addEventListener('click', (e) => { if (e.target.id === 'overlay') closeSheet(); });

function startMsg(t) { $('#startMsg').textContent = t || ''; }

// ---------- Bildschirm-Sperre ----------
let wake = null;
async function wakeLock() {
  try {
    if ('wakeLock' in navigator && !wake && !document.hidden) {
      wake = await navigator.wakeLock.request('screen');
      wake.addEventListener('release', () => { wake = null; });
    }
  } catch { /* nicht unterstützt */ }
}
function releaseWake() { try { if (wake) wake.release(); } catch { /* egal */ } wake = null; }
document.addEventListener('visibilitychange', () => {
  if (room) room.setAway(document.hidden);
  if (document.hidden) return;
  if (active('table')) wakeLock();
  if (room) { room.heartbeat(); room.requestSync(); }
});

// ---------- Start ----------
$('#heroFan').innerHTML = ['N1', 'FEE', 'Z1', 'DRA', 'r13'].map((c, i) => `<div class="card" style="transform:translateX(-50%) rotate(${(i - 2) * 13}deg) translateY(${Math.abs(i - 2) * 5}px)">${cardSVG(c)}</div>`).join('');
const nameInput = $('#nameInput');
const codeInput = $('#codeInput');
nameInput.value = store.get('name', '');
nameInput.addEventListener('input', () => store.set('name', nameInput.value.trim()));
codeInput.addEventListener('input', () => { codeInput.value = codeInput.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 5); });
$('#startForm').addEventListener('submit', (e) => e.preventDefault());

function checkName() {
  const n = nameInput.value.trim().slice(0, 16);
  if (!n) { startMsg('Gib zuerst deinen Namen ein.'); nameInput.focus(); return null; }
  store.set('name', n);
  return n;
}
$('#createBtn').addEventListener('click', () => {
  if (!checkName()) return;
  const r = new Uint8Array(5);
  crypto.getRandomValues(r);
  enterRoom(Array.from(r, (x) => ALPHA[x % ALPHA.length]).join(''));
});
$('#joinBtn').addEventListener('click', () => {
  if (!checkName()) return;
  if (!CODE_RE.test(codeInput.value)) { startMsg('Der Raum-Code hat 5 Zeichen.'); codeInput.focus(); return; }
  enterRoom(codeInput.value);
});
codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#joinBtn').click(); });
$('#rulesBtn').addEventListener('click', openRules);

async function enterRoom(code) {
  unlockAudio();
  startMsg('');
  if (room) { room.close(); room = null; }
  const saved = store.get('room');
  const joinTs = saved && saved.code === code ? saved.joinTs : Date.now();
  store.set('room', { code, joinTs });
  const opts = { code, deviceId, name: store.get('name', 'Gast'), mqttLib: window.mqtt, joinTs };
  if (testBroker) { opts.brokers = [testBroker]; opts.botDelay = [250, 500]; }
  room = new RoomClient(opts);
  table.attach(room);
  room.on('update', onUpdate);
  try { history.replaceState(null, '', location.pathname + location.search + '#' + code); } catch { /* egal */ }
  show('lobby');
  renderLobby();
  try { await room.connect(); } catch (e) { $('#lobbyNote').textContent = 'Verbindung fehlgeschlagen: ' + e.message; }
}

function onUpdate() {
  if (!room) return;
  if (room.error === 'version') { versionSheet(); return; }
  const g = room.game;
  if (g && g.mySeat !== null) {
    if (!active('table')) { closeSheet(); show('table'); }
    table.update();
  } else {
    if (!active('lobby')) show('lobby');
    renderLobby();
  }
}

function leaveRoom() {
  closeSheet();
  if (room) { room.leave(); room = null; }
  table.attach(null);
  store.set('room', null);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* egal */ }
  show('start');
}

function confirmLeave() {
  const inGame = room && room.game && room.game.mySeat !== null && room.game.state.phase !== 'over';
  openSheet(`<h3>${inGame ? 'Spiel verlassen?' : 'Raum verlassen?'}</h3><p>${inGame ? `Mit dem Code ${room.code} kommst du jederzeit zurück. Solange du weg bist, können die anderen den Computer für dich spielen lassen.` : 'Du kannst mit dem Code jederzeit wieder beitreten.'}</p>
    <div class="choice"><button type="button" data-close>Bleiben</button><button type="button" id="reallyLeave">Verlassen</button></div>`, (sh) => {
    sh.querySelector('#reallyLeave').addEventListener('click', leaveRoom);
  });
}

// ---------- Warteraum ----------
function rnd() { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }

function renderLobby() {
  if (!room) return;
  $('#roomCode').textContent = room.code;
  const conn = room.pool ? room.pool.connectedCount() : 0;
  $('#lobbyConn').innerHTML = conn ? `<span class="dot"></span>Verbunden (${conn} von ${room.urls.length} Servern)` : '<span class="dot off"></span>Verbinde …';
  const lob = room.lobby;
  const admin = room.isAdmin;
  const leader = lob.find((e) => e.id === room.adminId);
  const ids = lob.map((e) => e.id);
  let seatNo = 0;
  $('#lobbyPlayers').innerHTML = lob.map((e, i) => {
    const no = e.online ? ++seatNo : '';
    const tools = admin ? `<div class="row-tools">
        <button type="button" class="mv" data-mv="-1" data-id="${esc(e.id)}" aria-label="${esc(e.name)} einen Platz nach vorne" ${i === 0 ? 'disabled' : ''}>▲</button>
        <button type="button" class="mv" data-mv="1" data-id="${esc(e.id)}" aria-label="${esc(e.name)} einen Platz nach hinten" ${i === lob.length - 1 ? 'disabled' : ''}>▼</button>
        ${e.bot ? `<button type="button" class="x" data-rm="${esc(e.id)}" aria-label="${esc(e.name)} entfernen" title="Entfernen">✕</button>` : ''}</div>` : '';
    return `<li class="${e.online ? '' : 'gone'}"><span class="seatno" title="Platz">${no}</span>
      <div class="avatar ${e.online ? '' : 'off'}" style="background:${SEAT_COLORS[i % 6]}">${esc(initials(e.name))}</div>
      <div><div class="who">${esc(e.name)}${e.id === deviceId ? ' (du)' : ''}</div>
      <div class="sub">${e.bot ? 'Computer' : e.online ? '<span class="dot"></span>da' : '<span class="dot off"></span>offline'}${leader && e.id === leader.id ? ' · leitet den Raum' : ''}${!e.bot && e.v && e.v !== ENGINE_VERSION ? ' · andere Version' : ''}</div></div>
      ${tools}</li>`;
  }).join('');
  $('#lobbyPlayers').querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => room.removeBot(b.dataset.rm)));
  $('#lobbyPlayers').querySelectorAll('[data-mv]').forEach((b) => b.addEventListener('click', () => room.setSeatOrder(moved(ids, b.dataset.id, Number(b.dataset.mv)))));
  $('#seatTools').hidden = !admin || lob.length < 2;
  const count = lob.filter((e) => e.online).length;
  const stale = versionMismatch(lob, ENGINE_VERSION);
  $('#versionWarn').hidden = !stale.length;
  $('#versionNames').textContent = stale.join(', ');
  let note;
  if (room.game && room.game.mySeat === null) note = 'In diesem Raum läuft schon ein Spiel ohne dich.';
  else if (admin) note = count < 3 ? 'Es braucht mindestens 3 Spieler. Lade Freunde ein oder nimm Computer dazu.' : count > 6 ? 'Höchstens 6 Spieler: Die ersten 6 spielen mit.' : 'Alle da? Dann los.';
  else note = leader ? 'Warte, bis ' + leader.name + ' das Spiel startet.' : 'Verbinde …';
  $('#lobbyNote').textContent = note;
  $('#addBotBtn').hidden = !admin || lob.length >= 6;
  $('#startBtn').hidden = !admin;
  $('#startBtn').disabled = count < 3 || stale.length > 0;
  $('.lobby-actions').style.gridTemplateColumns = admin && lob.length < 6 ? '1fr 1fr' : '1fr';
}
$('#shuffleBtn').addEventListener('click', () => {
  if (!room) return;
  const lob = room.lobby;
  const on = lob.filter((e) => e.online).map((e) => e.id);
  room.setSeatOrder(shuffled(on, rnd).concat(lob.filter((e) => !e.online).map((e) => e.id)));
});
$('#reloadLobbyBtn').addEventListener('click', () => location.reload());
$('#addBotBtn').addEventListener('click', () => room && room.addBot());
$('#startBtn').addEventListener('click', () => { unlockAudio(); if (room && !room.startGame()) toast('Es braucht 3 bis 6 Spieler, die gerade da sind.'); });
$('#leaveLobbyBtn').addEventListener('click', confirmLeave);
$('#inviteBtn').addEventListener('click', invite);

function copyText(t) {
  try { if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(t); return true; } } catch { /* weiter */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

async function invite() {
  if (!room) return;
  const url = location.origin + location.pathname + '#' + room.code;
  const text = 'Spiel Zauberstich mit mir! Raum-Code: ' + room.code;
  if (window.ZstAndroid && window.ZstAndroid.share) { window.ZstAndroid.share(text + '\n' + url); return; }
  if (navigator.share) {
    try { await navigator.share({ title: 'Zauberstich', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  toast(copyText(text + ' ' + url) ? 'Einladung kopiert: Füge sie z. B. in WhatsApp ein.' : 'Raum-Code: ' + room.code);
}

// ---------- Tisch-Menü ----------
$('#menuBtn').addEventListener('click', openMenu);
$('#lastBtn').addEventListener('click', openLastTrick);
function openMenu() {
  if (!room) return;
  openSheet(`<h3>Menü</h3><div class="menu">
    <button type="button" data-m="pad">Punkteblock</button>
    <button type="button" data-m="last">Letzter Stich</button>
    <button type="button" data-m="rules">Regeln und Sonderkarten</button>
    <button type="button" data-m="invite">Einladen (Code ${esc(room.code)})</button>
    <button type="button" data-m="sound">Ton: ${soundOn() ? 'an' : 'aus'}</button>
    <button type="button" data-m="leave">Spiel verlassen</button></div>
    <button type="button" class="btn" data-close>Zurück zum Tisch</button>`, (sh) => {
    sh.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.m;
      if (m === 'pad') openPad();
      if (m === 'last') openLastTrick();
      if (m === 'rules') openRules();
      if (m === 'invite') { closeSheet(); invite(); }
      if (m === 'sound') { setSound(!soundOn()); store.set('sound', soundOn()); b.textContent = 'Ton: ' + (soundOn() ? 'an' : 'aus'); if (soundOn()) sfx.chip(); }
      if (m === 'leave') confirmLeave();
    }));
  });
}

function padTable(st) {
  const head = st.players.map((p) => `<th>${esc(p.name)}</th>`).join('');
  let rows = '';
  for (let r = 1; r <= st.numRounds; r++) {
    const h = st.history[r - 1];
    const cur = !h && r === st.round && st.phase !== 'over';
    rows += `<tr class="${cur ? 'now' : ''}"><td>${r}</td>${st.players.map((p, i) => {
      if (h) return `<td class="pad">${h.totals[i]}<small>${h.bids[i]}/${h.tricks[i]} · <span class="${h.delta[i] > 0 ? 'plus' : 'minus'}">${h.delta[i] > 0 ? '+' : ''}${h.delta[i]}</span></small></td>`;
      if (cur) return `<td><small>${st.bids[i] === null ? '–' : st.bids[i]}/${st.tricks[i]}</small></td>`;
      return '<td></td>';
    }).join('')}</tr>`;
  }
  return `<div class="scroll"><table class="pad"><thead><tr><th>R</th>${head}</tr></thead><tbody>${rows}</tbody></table></div><p class="hint">Unter jeder Summe: Ansage/Stiche und die Punkte der Runde.</p>`;
}

function openPad() {
  const st = table.shown;
  if (!st) return;
  openSheet(`<h3>Punkteblock</h3>${padTable(st)}<button type="button" class="btn" data-close>Schließen</button>`);
}

function roundSummary(st) {
  const h = st.history[st.history.length - 1];
  if (!h) return;
  const rows = st.players.map((p, i) => `<tr><td>${esc(p.name)}</td><td>${h.bidsBefore[i] !== h.bids[i] ? h.bidsBefore[i] + '→' : ''}${h.bids[i]}</td><td>${h.tricks[i]}</td><td class="${h.delta[i] > 0 ? 'plus' : 'minus'}">${h.delta[i] > 0 ? '+' : ''}${h.delta[i]}</td><td><b>${h.totals[i]}</b></td></tr>`).join('');
  openSheet(`<h3>Runde ${h.round} vorbei</h3><table><thead><tr><th>Spieler</th><th>Ansage</th><th>Stiche</th><th>Punkte</th><th>Gesamt</th></tr></thead><tbody>${rows}</tbody></table>
    <button type="button" class="btn" data-close>Weiter</button>`);
}

function gameOver(st) {
  const order = st.players.map((p, i) => ({ p, i, s: st.scores[i] })).sort((a, b) => b.s - a.s);
  const podium = order.map((x, k) => `<div><span class="pl">${k + 1}.</span><span>${esc(x.p.name)}${x.i === table.me ? ' (du)' : ''}</span><b>${x.s}</b></div>`).join('');
  const admin = room && room.isAdmin;
  openSheet(`<h3>Spiel vorbei</h3><p>${esc(order[0].p.name)} gewinnt mit ${order[0].s} Punkten.</p><div class="podium">${podium}</div>
    <div class="choice">${admin ? '<button type="button" id="againBtn">Nochmal spielen</button>' : ''}<button type="button" id="padBtn">Punkteblock</button><button type="button" class="wide" id="homeBtn">Zum Start</button></div>
    ${admin ? '' : '<p class="hint">Eine neue Partie startet, wer den Raum leitet.</p>'}`, (sh) => {
    const again = sh.querySelector('#againBtn');
    if (again) again.addEventListener('click', () => { closeSheet(); room.startGame(); });
    sh.querySelector('#padBtn').addEventListener('click', openPad);
    sh.querySelector('#homeBtn').addEventListener('click', leaveRoom);
  });
}

function openLastTrick() {
  const lt = table.lastTrickShown;
  if (!lt) { toast('Es wurde noch kein Stich gespielt.'); return; }
  const rows = lt.plays.map((p) => {
    const lbl = effLabel(p);
    const win = p.seat === lt.winner;
    return `<div class="lt ${win ? 'w' : ''}">${cardEl(p.card)}<div class="who"><b>${esc(lt.names[p.seat])}</b>${lbl ? `<span>${esc(lbl)}</span>` : ''}${win ? '<em>gewinnt</em>' : ''}</div></div>`;
  }).join('');
  const head = lt.bomb ? 'Bombe: Den Stich hat niemand bekommen.' : (lt.winner === table.me ? 'Du hast ihn gewonnen.' : esc(lt.names[lt.winner]) + ' hat ihn gewonnen.');
  openSheet(`<h3>Letzter Stich</h3><p>${head} Reihenfolge wie gespielt:</p><div class="ltlist">${rows}</div><button type="button" class="btn" data-close>Schließen</button>`);
}

function showCardInfo(card) {
  openSheet(`<div class="cardinfo">${cardEl(card)}<div><h3>${esc(cardName(card))}</h3><p>${esc(ruleFor(card))}</p></div></div><button type="button" class="btn" data-close>Alles klar</button>`);
}

function openRules() {
  const sp = ['DRA', 'FEE', 'WER', 'JON', 'BOM', 'WOL', 'GES', 'VAM', 'HEX'].map((c) => `<div class="sp">${cardEl(c)}<p>${esc(RULE_TEXT[c])}</p></div>`).join('');
  openSheet(`<div class="rules"><h3>So wird gespielt</h3>
    <p>Ziel: In jeder Runde genau so viele Stiche machen, wie du vorher ansagst.</p>
    <h4>Ablauf einer Runde</h4>
    <ul><li>Runde 1: jeder 1 Karte, Runde 2: 2 Karten, und so weiter. Bei 3 Spielern gibt es 20 Runden, bei 4 sind es 15, bei 5 sind es 12, bei 6 sind es 10.</li>
    <li>Die nächste Karte vom Stapel bestimmt Trumpf. Zauberer, Drache, Werwolf, Jongleur, Wolke, Gestaltenwandler oder Vampir: Der Geber wählt die Farbe. Narr, Fee, Bombe oder Hexe: kein Trumpf.</li>
    <li>Ansagen reihum, links vom Geber beginnend. ±1-Regel: Die Summe aller Ansagen darf nie genau der Kartenzahl entsprechen; der Geber sagt zuletzt an und wird eingeschränkt.</li>
    <li>Wer links vom Geber sitzt, spielt aus. Die angespielte Farbe musst du bedienen, wenn du kannst. Zauberer, Narren und alle Sonderkarten darfst du immer spielen.</li></ul>
    <h4>Wer gewinnt den Stich?</h4>
    <ul><li>Der erste Zauberer, sonst der höchste Trumpf, sonst die höchste Karte der angespielten Farbe.</li>
    <li>Wird ein Narr ausgespielt, bestimmt die nächste Zahlenkarte die Farbe. Liegen nur Narren im Stich, gewinnt der erste.</li></ul>
    <h4>Punkte</h4><p>Richtig angesagt: 20 Punkte plus 10 pro Stich. Daneben: 10 Punkte Abzug pro Stich Abweichung.</p>
    <h4>Sonderkarten</h4>${sp}
    <p class="hint">Tipp: Halte eine Karte gedrückt, um ihre Regel zu sehen.</p></div>
    <button type="button" class="btn" data-close>Schließen</button>`);
}

function versionSheet() {
  openSheet('<h3>Neue Version</h3><p>Dieses Spiel wurde mit einer neueren Version gestartet. Lade die App neu, dann geht es weiter.</p><button type="button" class="btn" id="reloadBtn">Neu laden</button>', (sh) => {
    sh.querySelector('#reloadBtn').addEventListener('click', () => location.reload());
  });
}

// Android-Zurück-Taste (aus der APK aufgerufen)
window.zstBack = () => {
  if (!$('#overlay').hidden) { closeSheet(); return true; }
  if (active('table')) {
    if (table.ask) { table.ask = null; table.sel = null; table.render(table.shown, {}); return true; }
    openMenu();
    return true;
  }
  if (active('lobby')) { confirmLeave(); return true; }
  return false;
};

// ---------- Start: wieder einsteigen oder Einladung ----------
const saved = store.get('room');
const hashCode = (location.hash.match(/^#([A-HJ-NP-Z2-9]{5})$/) || [])[1];
if (hashCode && (!saved || saved.code !== hashCode)) {
  codeInput.value = hashCode;
  startMsg(store.get('name') ? '' : 'Gib deinen Namen ein und tippe auf „Beitreten“.');
  if (store.get('name')) $('#joinBtn').focus(); else nameInput.focus();
} else if (saved && saved.code && store.get('name')) {
  enterRoom(saved.code);
}
