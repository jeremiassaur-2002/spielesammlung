// App-Steuerung: Start, Warteraum, Blätter (Menü, Regeln, Punkteblock), Verbindung.
import { RoomClient } from '../room.js';
import { ENGINE_VERSION } from '../engine.js';
import { GAMES, HOME_ORDER, gameOf, loadGame, playersText } from '../games.js';
import { mountHome, tileColor } from './home.js';
import { nameOf } from '../names.js';
import { Tisch } from './tisch.js';
import { cardInfo, cardName, SUIT_NAMES } from '../cards.js';
import { chipsHTML } from './xview.js';
import { publicLevelName } from '../levels.js';
import { levelChipHTML, levelSheetHTML } from './levelview.js';
import { isSolo, showApkLink } from './mode.js';
import { PagePool } from '../pagepool.js';
import { randomId } from '../net.js';
import { Lan, openHTML, waitHTML, helpHTML, drawBox, inviteHTML, qrSVG, watchLink } from './lan.js';
import { DuoPool } from '../duopool.js';
import { stayAwake } from './wach.js';
import { moved, swapped, shuffled, versionMismatch } from '../seating.js';
import { normalizeCfg, cfgChips, EDITIONS } from '../config.js';
import { makeEntry, addEntry, tricksOf } from '../archive.js';
import { computeStats, statsHTML } from '../stats.js';
import { sayFormHTML, sayLogHTML } from './sayview.js';
import { ranking, rankingHTML } from '../ranking.js';
import { tipsFor, tipsSheetHTML } from '../tips.js';
import { cfgFormHTML, applyCfgInput, rulesHTML, specialText } from './settings.js';
import { cardSVG, setSkin, getSkin, resolveSkin, SKIN_NAMES } from './cardart.js';
import { normalizeLook, TABLE_CHOICES, CARD_CHOICES, CARD_HINT } from './look.js';
import { setSound, soundOn, unlockAudio, sfx } from './sound.js';
import { Table, SEAT_COLORS, esc, initials, cardEl, effLabel } from './table.js';

const $ = (s) => document.querySelector(s);
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
const params = new URLSearchParams(location.search);
// ?p=2 usw.: getrenntes Profil auf demselben Gerät (zum Testen mit zwei Tabs)
const NS = 'zst' + (/^\w{1,8}$/.test(params.get('p') || '') ? '-' + params.get('p') : '') + '.';
// In der Testfassung ist jeder Tab ein eigenes Gerät, damit man auch allein mit mehreren Tabs testen kann.
const box = (k) => (window.ZST_SOLO && !['archive', 'look', 'sound', 'botLvl', 'say'].includes(k) ? sessionStorage : localStorage);
const store = {
  get(k, d) { try { const v = box(k).getItem(NS + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { if (v === null) box(k).removeItem(NS + k); else box(k).setItem(NS + k, JSON.stringify(v)); } catch { /* egal */ } },
};
// ?broker= nur für Tests auf dem eigenen Rechner, damit kein Link jemanden auf einen fremden Server lenkt.
const testBroker = /^ws:\/\/(127\.0\.0\.1|localhost):\d+$/.test(params.get('broker') || '') ? params.get('broker') : null;

let deviceId = store.get('device');
if (!deviceId) { deviceId = randomId(8); store.set('device', deviceId); }
setSound(store.get('sound', true));

let room = null;
const table = new Table({ toast, roundSummary, gameOver, cardInfo: showCardInfo, lastTrick: openLastTrick, returnToTable });

// Konfiguration, die gerade gilt: laufende Partie, sonst Warteraum, sonst Standard.
function currentCfg() {
  if (table.shown && table.shown.opts) return table.shown.opts;
  if (room) return room.cfg;
  return normalizeCfg(store.get('cfg', null));
}
const ruleFor = (c) => {
  const i = cardInfo(c);
  if (currentCfg().game === 'extreme') return SUIT_NAMES[i.suit] + ' ' + i.value + (i.suit === 'r' ? ': Rot ist immer Trumpf. Die höchste rote Karte gewinnt den Stich.' : ': Die höchste Karte der angespielten Farbe gewinnt, wenn keine rote Karte im Stich liegt. Du musst die angespielte Farbe bedienen, wenn du kannst.');
  if (i.type === 'num') return SUIT_NAMES[i.suit] + ' ' + i.value + ': Die höchste Karte der angespielten Farbe gewinnt, Trumpf schlägt alle anderen Farben. Du musst die angespielte Farbe bedienen, wenn du sie hast; Sonderkarten darfst du trotzdem immer spielen.';
  if (i.type === 'wiz') return 'Zauberer: Der erste Zauberer im Stich gewinnt, nur der Drache ist stärker. Darf immer gespielt werden.';
  if (i.type === 'narr') return 'Narr: Verliert fast immer. Liegen nur Narren (oder Fee und Hexe) im Stich, gewinnt der erste Narr. Darf immer gespielt werden.';
  return specialText(c, currentCfg());
};

// ---------- kleine Helfer ----------
function show(id) {
  for (const el of document.querySelectorAll('.screen')) el.classList.toggle('active', el.id === id);
  if (id === 'table' || id === 'play') wakeLock(); else releaseWake();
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

// o.keep: Blatt kommt vom Spiel (Rundenabschluss, Spielende, Version) und bleibt offen, wenn man dran ist.
let sheetKeep = false;
function openSheet(html, bind, o = {}) {
  const sh = $('#sheet');
  const top = sh.scrollTop;
  sh.innerHTML = html;
  sheetKeep = !!o.keep;
  $('#overlay').hidden = false;
  sh.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheet));
  if (bind) bind(sh);
  if (o.keepScroll) { sh.scrollTop = top; return; }
  sh.scrollTop = 0;
  const f = sh.querySelector('button');
  if (f) f.focus({ preventScroll: true });
}
function closeSheet() { $('#overlay').hidden = true; $('#sheet').innerHTML = ''; sheetKeep = false; if (lanBroken()) openLan(); }
// Frisch am Zug: ein selbst geöffnetes Blatt schließen, damit der Tisch zu sehen ist.
function returnToTable() {
  if ($('#overlay').hidden || sheetKeep) return;
  closeSheet();
}
$('#overlay').addEventListener('click', (e) => { if (e.target.id === 'overlay') closeSheet(); });

function startMsg(t) { $('#startMsg').textContent = t || ''; }

// ---------- Ohne Internet spielen (Hotspot der Android-App, siehe ui/lan.js) ----------
const lan = new Lan(window, store, (st) => {
  if (lan.adds) { // Einladen in einen Raum, der schon offen ist
    if (!room || lanRoom) { lan.stop(0); return; }
    if (st.up) addLan();
    renderLobby();
    drawInvite();
    return;
  }
  const code = lanWas();
  if (!st.up) { openLan(); return; }
  if (room && lanRoom) { closeSheet(); renderLobby(); invite(); return; } // Raum wieder offen: neue Codes zeigen
  closeSheet();
  // Im selben WLAN ist der Raum zugleich im Internet offen, dann gilt auch der Code allein. Der Hotspot kommt ohne aus.
  if (st.mode === 'wlan' && !code) { enterRoom(newCode(), pickedGame, false, true); inviteTab = 'wlan'; invite(); return; }
  enterRoom(code || newCode(), code ? null : pickedGame, true);
});
let lanRoom = false; // der offene Raum läuft ohne Internet
let duo = null; // Verbindung eines Raums in der App: Internet, auf Wunsch zugleich das WLAN
let door = null; // Mitspieler ohne Internet: wartet auf den Schlüssel vom Handy des Spielleiters
let doorState = null;
const version = () => new URL(import.meta.url).searchParams.get('v') || '';
let withLan = false; // auch im WLAN offen, sobald Raum und Server so weit sind
function addLan() {
  withLan = true;
  if (!duo || duo.lan || !lan.state.up) return;
  duo.openLan((o) => lan.makePool(o));
  store.set('room', { ...store.get('room'), wlan: 1 });
}
// Raum, der schon einmal offen war (jetzt gerade oder vor einem Neustart der App).
function lanWas() { const s = store.get('room'); return room && lanRoom ? room.code : !room && s && s.lan ? s.code : null; }
const lanBroken = () => !!room && lanRoom && !!lan.app && !lan.state.up && !lan.busy;
function openLan() {
  if (!lan.app) { openSheet(helpHTML({ apk: apkHere || lan.oldApp, old: lan.oldApp })); return; }
  openSheet(openHTML(lan.state, lanWas()), (sh) => {
    sh.querySelectorAll('[data-lan]').forEach((b) => b.addEventListener('click', () => {
      const mode = b.dataset.lan;
      if (mode === 'reload') { location.reload(); return; }
      if (mode === 'leave') { leaveRoom(); return; }
      if (!checkName()) { closeSheet(); return; }
      openSheet(waitHTML(mode), null, { keep: true });
      lan.start(mode, version());
    }));
  }, { keep: true });
}
$('#offBtn').addEventListener('click', openLan);
const lanConn = (conn) => (conn ? `<span class="dot"></span>${lan.app ? 'Offen für alle in deinem WLAN' : 'Verbunden mit dem Handy des Spielleiters'}` : `<span class="dot off"></span>${lan.app ? 'Verbinde …' : 'Suche das Handy des Spielleiters. Bist du noch in seinem WLAN?'}`);
if (lan.guest) watchLink(window, () => !room || (room.pool ? room.pool.connectedCount() > 0 : !!doorState));
const duoConn = () => (duo.net.connectedCount() ? 'Offen im WLAN und im Internet' : 'Offen in deinem WLAN, gerade ohne Internet');
// Die Android-App hat eine neue Fassung geladen: gleich übernehmen, wenn gerade nichts läuft.
window.zstUpdated = () => { if (!room && !lan.busy && $('#overlay').hidden && active('home')) location.reload(); };

// ---------- Bildschirm-Sperre ----------
let wake = null;
async function wakeLock() {
  if (lan.guest) { stayAwake(true); return; }
  try {
    if ('wakeLock' in navigator && !wake && !document.hidden) {
      wake = await navigator.wakeLock.request('screen');
      wake.addEventListener('release', () => { wake = null; });
    }
  } catch { /* nicht unterstützt */ }
}
function releaseWake() { stayAwake(false); try { if (wake) wake.release(); } catch { /* egal */ } wake = null; }
document.addEventListener('visibilitychange', () => {
  if (room) room.setAway(document.hidden);
  if (document.hidden) return;
  if (active('table') || active('play')) wakeLock();
  if (room) { room.heartbeat(); room.requestSync(); }
});

// ---------- Start ----------
function drawHeroFan() {
  $('#heroFan').innerHTML = ['N1', 'FEE', 'Z1', 'DRA', 'r13'].map((c, i) => `<div class="card" style="transform:translateX(-50%) rotate(${(i - 2) * 13}deg) translateY(${Math.abs(i - 2) * 5}px)">${cardSVG(c)}</div>`).join('');
}

// ---------- Aussehen (nur dieses Gerät) ----------
const lookNow = () => normalizeLook(store.get('look', null));
// „Passend zur Ausgabe“ richtet sich nach der laufenden Partie, sonst nach dem Warteraum.
function lookCfg() {
  if (room && room.game && room.game.state && room.game.state.opts) return room.game.state.opts;
  return currentCfg();
}
function applyLook(redraw = true) {
  const l = lookNow();
  document.body.classList.toggle('theme-kerze', l.table === 'kerze');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = l.table === 'kerze' ? '#1a1009' : '#2e1c10';
  const skin = resolveSkin(l.cards, lookCfg());
  if (skin === getSkin()) return;
  setSkin(skin);
  drawHeroFan();
  if (redraw && table.shown) table.render(table.shown, { quiet: true });
}
function openLook(keepScroll = false) {
  const l = lookNow();
  const autoSkin = resolveSkin('auto', lookCfg());
  const pv = (skin) => `<span class="pv" aria-hidden="true">${['b7', 'Z1', 'DRA'].map((c) => `<span class="card">${cardSVG(c, skin)}</span>`).join('')}</span>`;
  const tables = TABLE_CHOICES.map((t) => `<button type="button" class="lk ${l.table === t.id ? 'on' : ''}" data-table="${t.id}" aria-pressed="${l.table === t.id}"><span class="sw ${t.id}" aria-hidden="true"></span><b>${esc(t.name)}</b><small>${esc(t.hint)}</small></button>`).join('');
  const cards = CARD_CHOICES.map((id) => `<button type="button" class="lk ${l.cards === id ? 'on' : ''}" data-cards="${id}" aria-pressed="${l.cards === id}">${pv(id === 'auto' ? autoSkin : id)}<b>${esc(SKIN_NAMES[id])}</b><small>${esc(id === 'auto' ? 'jetzt: ' + SKIN_NAMES[autoSkin] : CARD_HINT[id])}</small></button>`).join('');
  openSheet(`<h3>Aussehen</h3><p class="hint">Gilt nur auf diesem Gerät, die anderen wählen ihr eigenes.</p><h4 class="sub">Tisch</h4><div class="looks">${tables}</div><h4 class="sub">Karten</h4><div class="looks">${cards}</div><button type="button" class="btn" data-close>Fertig</button>`, (sh) => {
    const pick = (patch) => { store.set('look', { ...lookNow(), ...patch }); applyLook(); openLook(true); };
    sh.querySelectorAll('[data-table]').forEach((b) => b.addEventListener('click', () => pick({ table: b.dataset.table })));
    sh.querySelectorAll('[data-cards]').forEach((b) => b.addEventListener('click', () => pick({ cards: b.dataset.cards })));
  }, { keepScroll });
}
applyLook(false);
drawHeroFan();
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
function newCode() {
  const r = new Uint8Array(5);
  crypto.getRandomValues(r);
  return Array.from(r, (x) => ALPHA[x % ALPHA.length]).join('');
}
$('#createBtn').addEventListener('click', () => { if (checkName()) enterRoom(newCode(), pickedGame); });
$('#joinBtn').addEventListener('click', () => {
  if (!checkName()) return;
  if (!CODE_RE.test(codeInput.value)) { startMsg('Der Raum-Code hat 5 Zeichen.'); codeInput.focus(); return; }
  enterRoom(codeInput.value);
});
codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#joinBtn').click(); });
// Fassung ohne Server (Seite auf claude.ai): kein Beitreten, keine Einladung, Mitspieler sind Computer.
const SOLO = isSolo(window);
let page = null; // Testfassung: Verbindung zu anderen Geräten, die dieselbe Seite offen haben
let pageReady = Promise.resolve();
if (SOLO && window.claude && window.claude.use) {
  pageReady = window.claude.use('room').then((p) => {
    if (!p) return;
    page = p;
    $('.join-row').hidden = false;
    $('#createBtn').textContent = 'Raum erstellen';
    $('#soloNote').textContent = 'Testfassung. Mit mehreren Geräten: Öffne diese Seite auch auf dem zweiten Gerät und tritt dort mit dem Code bei.';
    for (const el of [$('#roomCode'), $('.lobby-label')]) el.hidden = false;
  }).catch((e) => console.warn(e));
}
if (SOLO) {
  $('.join-row').hidden = true;
  $('#soloNote').hidden = false;
  $('#createBtn').textContent = 'Neues Spiel';
  for (const el of [$('#roomCode'), $('.lobby-label'), $('#inviteBtn')]) el.hidden = true;
}
const apkLink = $('#apkLink'); // fehlt in der Fassung ohne Server
const apkHere = !lan.guest && showApkLink({ solo: SOLO, ua: navigator.userAgent, platform: navigator.platform, touch: navigator.maxTouchPoints || 0 });
if (apkLink) apkLink.hidden = !apkHere;
$('#rulesBtn').addEventListener('click', openRules);
$('#archiveBtn').addEventListener('click', openArchive);
$('#statsBtn').addEventListener('click', () => openSheet(statsHTML(computeStats(archiveList(), deviceId)) + '<button type="button" class="btn" data-close>Schließen</button>'));
$('#lookBtn').addEventListener('click', () => openLook());

// open: Das WLAN ist schon offen oder kommt gleich dazu.
async function enterRoom(code, game = null, offline = lan.guest, open = false) {
  unlockAudio();
  startMsg('');
  // Testfassung: kurz warten, ob die Seite andere Geräte erreichen kann.
  if (SOLO && !page) await Promise.race([pageReady, new Promise((r) => { setTimeout(r, 3000); })]);
  closePlugin();
  if (room) { room.close(); room = null; }
  const saved = store.get('room');
  const joinTs = saved && saved.code === code ? saved.joinTs : Date.now();
  const keep = (t) => store.set('room', { code, joinTs: t, ...(offline ? { lan: 1 } : open || (duo && duo.lan) ? { wlan: 1 } : {}) });
  duo = null; withLan = open; inviteTab = null;
  keep(joinTs);
  lanRoom = offline;
  if (door) door.close();
  door = null; doorState = null;
  if (!offline && !open) lan.stop();
  const opts = { code, deviceId, name: store.get('name', 'Gast'), mqttLib: window.mqtt, joinTs, cfg: store.get('cfg', null), store, game, joining: !game && !(saved && saved.code === code) };
  if (testBroker) { opts.brokers = [testBroker]; opts.botDelay = [250, 500]; }
  if (SOLO) { opts.brokers = []; opts.solo = true; if (page) opts.makePool = (o) => new PagePool(page, o.scope, o); }
  if (lan.app && !SOLO) opts.makePool = (o) => { duo = new DuoPool(o); if (withLan) addLan(); return duo; };
  if (offline) opts.makePool = (o) => lan.makePool(o);
  if (lan.guest) {
    door = lan.knock(code, (s) => { doorState = s === 'weg' ? null : s; renderLobby(); });
    opts.keys = () => door.keys;
  }
  // ?ts=0.1 (nur zum Testen): Zugzeit verkürzt
  const ts = Number(params.get('ts'));
  if (ts > 0 && ts < 1) { opts.timerScale = ts; opts.timerGraceMs = 300; table.timerScale = ts; }
  room = new RoomClient(opts);
  for (const id of Object.keys(plugins)) if (plugins[id].settings) room.rules[id] = plugins[id].settings;
  table.attach(room);
  room.on('update', onUpdate);
  sayLog = [];
  table.clearSays();
  room.on('say', onSay);
  room.on('joinTs', keep);
  try { history.replaceState(null, '', location.pathname + location.search + '#' + code); } catch { /* egal */ }
  show('lobby');
  renderLobby();
  try { await room.connect(); } catch (e) { $('#lobbyNote').textContent = 'Verbindung fehlgeschlagen: ' + e.message; }
}

// ---------- Spielarchiv ----------
function archiveList() { const l = store.get('archive', []); return Array.isArray(l) ? l : []; }
function archiveWrite(list) {
  let l = list;
  for (let i = 0; i < 4 && l.length; i++) {
    try { localStorage.setItem(NS + 'archive', JSON.stringify(l)); return true; } catch { l = l.slice(0, Math.max(1, Math.floor(l.length / 2))); }
  }
  return false;
}
const archived = new Set();
function archiveGame() {
  const g = room && room.game;
  if (!g || g.mySeat === null || g.state.phase !== 'over') return;
  // Erst ohne Stiche; sobald der Spielleiter die Partie offenlegt, mit allem zum Nachspielen.
  const rev = room.reveal;
  const key = g.gameId + (rev ? '+' : '');
  if (archived.has(key) || archived.has(g.gameId + '+')) return;
  archived.add(key);
  try {
    const entry = makeEntry({ gameId: g.gameId, seed: rev ? rev.seed : null, cfg: g.state.opts, roster: g.roster, mySeat: g.mySeat, log: rev ? rev.log : [], state: g.state });
    archiveWrite(addEntry(archiveList(), entry));
  } catch (e) { console.warn('Archiv', e); }
}

const fmtDate = (ts) => { const d = new Date(ts); const p = (x) => String(x).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`; };
const cfgTitle = (c) => { const n = normalizeCfg(c); if (n.game === 'extreme') return nameOf('wizard') + ' Extreme'; return EDITIONS[n.edition].name + (n.variant !== 'normal' ? ', ' + { hellsehen: 'Hellsehen', einfarbig: 'Einfarbig', maximus: nameOf('wizard') + ' Maximus' }[n.variant] : ''); };

function openArchive() {
  const list = archiveList();
  const rows = list.map((e) => {
    const order = e.totals.map((t, i) => ({ t, i })).sort((a, b) => (normalizeCfg(e.cfg).game === 'extreme' ? a.t - b.t : b.t - a.t));
    const place = e.mySeat === null || e.mySeat === undefined ? null : order.findIndex((x) => x.i === e.mySeat) + 1;
    const win = e.winners.map((i) => e.roster[i].name).join(' und ');
    return `<button type="button" class="arow" data-id="${esc(e.id)}"><span class="ad">${fmtDate(e.ts)}</span><b>${esc(cfgTitle(e.cfg))}</b><span>${esc(e.roster.map((p) => p.name).join(', '))}</span><span class="aw">Sieg: ${esc(win)}${place ? ` · du: Platz ${place}` : ''}</span></button>`;
  }).join('');
  openSheet(`<h3>Spielarchiv</h3>${list.length ? `<div class="alist">${rows}</div>` : '<p>Noch keine Partien. Jede beendete Partie wird hier auf diesem Gerät gespeichert.</p>'}<button type="button" class="btn" data-close>Schließen</button>`, (sh) => {
    sh.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => openArchiveEntry(b.dataset.id)));
  });
}

function openArchiveEntry(id) {
  const e = archiveList().find((x) => x.id === id);
  if (!e) { openArchive(); return; }
  const xg = normalizeCfg(e.cfg).game === 'extreme';
  const rank = rankingHTML(ranking({ kind: xg ? 'extreme' : 'wizard', names: e.roster.map((p) => p.name), history: e.history, totals: e.totals }), e.mySeat);
  const canReplay = !!(e.log && e.log.length);
  const rounds = e.history.map((h) => `<button type="button" data-round="${h.round}">${h.round}</button>`).join('');
  openSheet(`<h3>${esc(cfgTitle(e.cfg))}</h3><p class="hint">${fmtDate(e.ts)}</p><p class="rules-chips light">${cfgChips(normalizeCfg(e.cfg)).map((t) => `<span>${esc(t)}</span>`).join('')}</p>
    ${rank}
    <h4 class="sub">Punkteblock</h4>${padHTML(e.roster.map((p) => p.name), e.history, e.history.length, null)}
    ${canReplay ? `<h4 class="sub">Stiche ansehen</h4><p class="hint">Runde wählen:</p><div class="nums rounds">${rounds}</div>` : ''}
    <div class="choice"><button type="button" id="aBack">Zurück</button><button type="button" id="aDel">Löschen</button></div>`, (sh) => {
    sh.querySelectorAll('[data-round]').forEach((b) => b.addEventListener('click', () => openArchiveRound(id, Number(b.dataset.round))));
    sh.querySelector('#aBack').addEventListener('click', openArchive);
    sh.querySelector('#aDel').addEventListener('click', () => {
      openSheet('<h3>Partie löschen?</h3><p>Sie verschwindet nur aus dem Archiv auf diesem Gerät.</p><div class="choice"><button type="button" id="aNo">Behalten</button><button type="button" id="aYes">Löschen</button></div>', (s2) => {
        s2.querySelector('#aNo').addEventListener('click', () => openArchiveEntry(id));
        s2.querySelector('#aYes').addEventListener('click', () => { archiveWrite(archiveList().filter((x) => x.id !== id)); openArchive(); });
      });
    });
  });
}

function openArchiveRound(id, round) {
  const e = archiveList().find((x) => x.id === id);
  if (!e) { openArchive(); return; }
  let rounds = null;
  try { rounds = tricksOf(e); } catch { rounds = null; }
  const r = rounds && rounds.find((x) => x.round === round);
  const h = e.history[round - 1];
  const name = (i) => (i === e.mySeat ? 'du' : e.roster[i].name);
  const body = !rounds
    ? '<p>Diese Partie lief mit einer anderen Version. Die einzelnen Stiche lassen sich nicht mehr anzeigen, der Punkteblock schon.</p>'
    : (r ? r.tricks.map((t, k) => `<div class="atrick"><span class="no">${k + 1}</span><div class="acards">${t.plays.map((p) => `<div class="ac ${!t.bomb && p.seat === t.winner ? 'w' : ''}">${cardEl(p.card)}<span>${esc(name(p.seat))}</span></div>`).join('')}</div></div>`).join('') : '<p>Keine Stiche gefunden.</p>');
  const summary = !h ? '' : h.points
    ? `<p class="hint">Stiche und Strafpunkte: ${e.roster.map((p, i) => esc(name(i)) + ' ' + h.won[i] + ' (+' + h.points[i] + ')').join(', ')}${h.magician !== null && h.magician !== undefined ? '. Magier: ' + esc(name(h.magician)) : ''}</p>`
    : `<p class="hint">Ansagen: ${e.roster.map((p, i) => esc(name(i)) + ' ' + h.bids[i] + '/' + h.tricks[i]).join(', ')}</p>`;
  openSheet(`<h3>Runde ${round}</h3>${summary}<div class="alist">${body}</div><div class="choice"><button type="button" id="rPrev" ${round <= 1 ? 'disabled' : ''}>Vorige Runde</button><button type="button" id="rNext" ${round >= e.history.length ? 'disabled' : ''}>Nächste Runde</button><button type="button" class="wide" id="rBack">Zurück zur Partie</button></div>`, (sh) => {
    sh.querySelector('#rPrev').addEventListener('click', () => openArchiveRound(id, round - 1));
    sh.querySelector('#rNext').addEventListener('click', () => openArchiveRound(id, round + 1));
    sh.querySelector('#rBack').addEventListener('click', () => openArchiveEntry(id));
  });
}

let versionShown = null;
// ---------- Reaktionen (Emojis und Text) ----------
let sayLog = [];
const sayOn = () => (!SOLO || !!page) && store.get('say', true) !== false;
function updateSayBtn() {
  const g = room && room.game;
  $('#sayBtn').hidden = !sayOn() || !g || g.mySeat === null || g.state.phase === 'over';
}
function onSay(x) {
  if (!sayOn()) return;
  sayLog.push(x);
  if (sayLog.length > 30) sayLog.shift();
  if (active('table')) table.showSay(x);
  // Blatt offen: nur den Verlauf auffrischen (ein angefangener Text bleibt stehen).
  const box = document.getElementById('sayLog');
  if (box && !$('#overlay').hidden) box.innerHTML = sayLogHTML(sayLog, sayName);
}
function sayName(x) {
  if (x.mine) return 'Du';
  const g = room && room.game;
  return g && g.roster[x.seat] ? g.roster[x.seat].name : '?';
}
function sendSay(txt) {
  if (!room) return false;
  const r = room.say(txt);
  if (r === 'wait') toast('Kurz warten …', 1400);
  else if (r) closeSheet();
  return r === true;
}
// Angefangener Text bleibt erhalten, auch wenn sich das Blatt schließt (z. B. weil man dran ist).
let sayDraft = '';
function openSay() {
  if (!room || !sayOn()) return;
  openSheet(sayFormHTML(sayLog, sayName), (sh) => {
    sh.querySelectorAll('[data-emo]').forEach((b) => b.addEventListener('click', () => sendSay(b.dataset.emo)));
    const inp = sh.querySelector('#sayInput');
    inp.value = sayDraft;
    inp.addEventListener('input', () => { sayDraft = inp.value; });
    sh.querySelector('#sayForm').addEventListener('submit', (e) => { e.preventDefault(); if (sendSay(inp.value)) sayDraft = ''; });
    sh.querySelector('[data-sayoff]').addEventListener('click', () => {
      store.set('say', false);
      table.clearSays();
      updateSayBtn();
      closeSheet();
      toast('Reaktionen aus. Im Menü kannst du sie wieder einschalten.');
    });
  }, { keepScroll: true });
}
$('#sayBtn').addEventListener('click', openSay);

const paged = () => !!room && room.pool instanceof PagePool;
function onUpdate() {
  if (!room) return;
  updateSayBtn();
  if (room.error === 'version') {
    const key = room.startMsg && room.startMsg.gameId;
    if (versionShown !== key) { versionShown = key; versionSheet(); }
    if (room.versionOlder) { if (!active('lobby')) show('lobby'); renderLobby(); }
    return;
  }
  const m = room.match;
  if (m && m.game !== 'wizard' && m.mySeat !== null) { openPlugin(m); return; }
  closePlugin();
  if (room.gameId !== 'wizard') ensurePlugin(room.gameId);
  const g = room.game;
  applyLook(false);
  if (g && g.mySeat !== null) {
    if (!active('table')) { closeSheet(); show('table'); }
    table.update();
    if (g.state.phase === 'over') archiveGame();
  } else {
    if (!active('lobby')) { closeSheet(); table.reset(); show('lobby'); }
    renderLobby();
  }
}

// ---------- Andere Spiele (eigene Module) ----------
const plugins = {}; // id → Modul, sobald geladen
let running = null; // { gameId, mod } des gerade offenen Spiels
function ensurePlugin(id) {
  if (plugins[id] || !gameOf(id).module || !gameOf(id).ready) return Promise.resolve(plugins[id] || null);
  return loadGame(id).then((mod) => {
    if (plugins[id]) return mod;
    plugins[id] = mod;
    if (room && mod.settings) room.rules[id] = mod.settings;
    onUpdate();
    return mod;
  }).catch((e) => { console.error(e); toast(gameOf(id).name + ' konnte nicht geladen werden. Bitte neu laden.'); return null; });
}

function openPlugin(m) {
  if (running && running.gameId === m.gameId) return;
  closePlugin();
  const mod = plugins[m.game];
  if (!mod) { ensurePlugin(m.game); return; }
  closeSheet();
  running = { gameId: m.gameId, mod };
  show('play');
  const box = $('#play');
  box.innerHTML = '';
  box.className = 'screen active g-' + m.game;
  const r = room;
  const ctx = {
    room: r, me: deviceId, host: m.host, isHost: m.host === deviceId, gameId: m.gameId, cfg: m.cfg,
    solo: SOLO && m.roster.filter((p) => !p.bot).length === 1,
    roster: m.roster.map((p) => ({ id: p.id, name: p.name, bot: p.bot, ...(p.bot ? { lvl: p.lvl } : {}) })),
    toLobby: () => r.stopGame(), leave: () => confirmLeave(), toast,
    save: (x) => r.saveMatch(x), load: () => r.loadMatch(),
  };
  try { mod.mount(box, ctx); } catch (e) { console.error(e); toast('Das Spiel konnte nicht gestartet werden.'); }
}

function closePlugin() {
  if (!running) return;
  try { running.mod.unmount(); } catch (e) { console.error(e); }
  running = null;
  $('#play').innerHTML = '';
  $('#play').className = 'screen';
}

function leaveRoom() {
  closeSheet();
  closePlugin();
  if (room) { room.leave(); room = null; }
  if (door) door.close();
  door = null; duo = null;
  lan.stop();
  lanRoom = false;
  table.attach(null);
  store.set('room', null);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* egal */ }
  applyLook();
  goHome();
}

function confirmLeave() {
  if (lanRoom && lan.app) {
    openSheet(`<h3>Raum schließen?</h3><p>Der Raum läuft auf deinem Handy. Schließt du ihn, ist das Spiel für alle zu Ende.</p>
      <div class="choice"><button type="button" data-close>Offen lassen</button><button type="button" id="reallyLeave">Schließen</button><button type="button" class="wide" id="codesBtn">Codes zum Mitspielen zeigen</button></div>`, (sh) => {
      sh.querySelector('#reallyLeave').addEventListener('click', leaveRoom);
      sh.querySelector('#codesBtn').addEventListener('click', invite);
    });
    return;
  }
  const m = room && room.match;
  const inGame = !!m && m.mySeat !== null && !(room.game && room.game.state && room.game.state.phase === 'over');
  openSheet(`<h3>${inGame ? 'Spiel verlassen?' : 'Raum verlassen?'}</h3>${duo && duo.lan ? '<p>Wer über dein WLAN mitspielt, wird dabei getrennt.</p>' : ''}<p>${inGame ? `Mit dem Code ${room.code} kommst du jederzeit zurück. ${room.isHost && gameOf(m.game).pauses ? 'Du leitest das Spiel: Solange du weg bist, pausiert es für alle.' : 'Solange du weg bist, geht es ohne dich weiter.'}` : 'Du kannst mit dem Code jederzeit wieder beitreten.'}</p>
    <div class="choice"><button type="button" data-close>Bleiben</button><button type="button" id="reallyLeave">Verlassen</button></div>`, (sh) => {
    sh.querySelector('#reallyLeave').addEventListener('click', leaveRoom);
  });
}

// ---------- Warteraum ----------
// Mit Code beigetreten, verbunden, und nach ein paar Sekunden ist immer noch niemand da.
const nobody = () => room.joining && !room.match && !!room.upAt && Date.now() - room.upAt > 6000 && room.lobby.length <= 1;
const noNet = () => !SOLO && !lanRoom && !!room.pool && !room.upAt && Date.now() - room.connectedAt > 8000;
// Beides hängt nur an der Zeit: Der Warteraum würde es sonst erst beim nächsten Ereignis zeigen.
let noteWas = '';
setInterval(() => {
  const now = room && active('lobby') ? `${nobody()} ${noNet()}` : '';
  if (now !== noteWas) { noteWas = now; if (now) renderLobby(); }
}, 1000);
function rnd() { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }

function renderLobby() {
  if (!room) return;
  $('#roomCode').textContent = room.code;
  const conn = room.pool ? room.pool.connectedCount() : 0;
  const game = gameOf(room.gameId);
  $('#inviteBtn').hidden = SOLO || lanRoom;
  $('#lanBox').hidden = !lanRoom || !lan.app;
  if (lanRoom && lan.app) drawBox($('#lanBox'), lan, room.code);
  const missing = doorState === 'fehlt' && !room.pool;
  $('#lobbyConn').innerHTML = missing ? '<span class="dot off"></span>Diesen Raum gibt es hier nicht' : lanRoom ? lanConn(conn || (doorState ? 1 : 0)) : duo && duo.lan && duo.lan.connectedCount() ? `<span class="dot"></span>${duoConn()}` : paged() ? '<span class="dot"></span>Testfassung: Geräte mit dieser Seite können beitreten' : SOLO ? '<span class="dot"></span>Ohne Netz: Mitspieler sind ' + (game.bots ? 'Computer' : 'simuliert')
    : conn ? `<span class="dot"></span>Verbunden (${conn} von ${room.urls.length} Servern)` : '<span class="dot off"></span>Verbinde …';
  const lob = room.lobby;
  const admin = room.isAdmin;
  const wizard = game.id === 'wizard';
  $('#lobbyGame').innerHTML = `Spiel: <b>${esc(game.name)}</b>${admin ? ' <button type="button" class="linkbtn" id="switchBtn">Wechseln</button>' : ''}`;
  if ($('#switchBtn')) $('#switchBtn').addEventListener('click', openSwitch);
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
      <div class="sub${e.bot ? ' bot' : ''}">${e.bot ? (admin ? 'Computer ' + levelChipHTML(e.lvl, e.id) : publicLevelName(e.lvl) === 'Computer' ? 'Computer' : 'Computer · ' + levelChipHTML(e.lvl, null)) : e.online ? '<span class="dot"></span>da' : '<span class="dot off"></span>offline'}${leader && e.id === leader.id ? ' · leitet den Raum' : ''}${!e.bot && e.v && e.v !== ENGINE_VERSION ? ' · andere Version' : ''}</div></div>
      ${tools}</li>`;
  }).join('');
  $('#lobbyPlayers').querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => room.removeBot(b.dataset.rm)));
  $('#lobbyPlayers').querySelectorAll('[data-lvl]').forEach((b) => b.addEventListener('click', () => openLevel(b.dataset.lvl)));
  $('#lobbyPlayers').querySelectorAll('[data-mv]').forEach((b) => b.addEventListener('click', () => room.setSeatOrder(moved(ids, b.dataset.id, Number(b.dataset.mv)))));
  $('#seatTools').hidden = lob.filter((e) => e.online).length < 2;
  $('#shuffleBtn').hidden = !admin;
  $('#seatBtn').textContent = admin ? 'Plätze ändern' : 'Wer sitzt wo?';
  if (seatView) seatView();
  // Bei Spielen ohne Computer zählen nur Menschen.
  const count = lob.filter((e) => e.online && (game.bots || !e.bot)).length;
  const stale = versionMismatch(lob, ENGINE_VERSION);
  $('#versionWarn').hidden = !stale.length;
  $('#versionNames').textContent = stale.join(', ');
  let note;
  const min = room.minPlayers(game);
  const need = `Es braucht mindestens ${min} Spieler. `;
  if (missing) note = `Der Code ${room.code} passt zu keinem Raum auf dem Handy des Spielleiters. Schau dort noch einmal nach.`;
  else if (nobody() && SOLO) note = `Unter dem Code ${room.code} ist niemand. Stimmt der Code? Das andere Gerät muss diese Seite auch gerade offen haben.`;
  else if (nobody()) note = `Unter dem Code ${room.code} ist niemand. Stimmt der Code? Dann hat das andere Handy eine andere Fassung oder ist nicht im Internet. Seid ihr im selben WLAN, tippt der Spielleiter in der App auf „Einladen“, und du scannst den QR-Code.`;
  else if (noNet()) note = lan.app && room.isAdmin ? 'Keine Verbindung zum Internet. Wer im selben WLAN ist, kommt über „Einladen“ dazu.' : 'Keine Verbindung zum Internet. Seid ihr im selben WLAN, tippt der Spielleiter in der App auf „Einladen“, und du scannst den QR-Code.';
  else if (room.error === 'lost') note = 'Die laufende Partie lässt sich auf diesem Gerät nicht fortsetzen. Starte eine neue.';
  else if (room.match && room.match.mySeat === null) note = 'In diesem Raum läuft schon ein Spiel ohne dich.';
  else if (room.match) note = 'Die Partie wird geladen. Dafür muss der Spielleiter da sein.';
  else if (!game.ready) note = game.name + ' kommt bald.';
  else if (admin) note = room.alone && !game.bots ? 'Allein spielen simulierte Mitspieler mit.' : count < min ? (SOLO && !page ? 'Nimm noch Computer dazu.' : need + (game.bots ? 'Lade Freunde ein oder nimm Computer dazu.' : 'Lade Freunde ein.')) : count > game.max ? `Höchstens ${game.max} Spieler: Die ersten ${game.max} spielen mit.` : game.seats && count > game.seats ? `Es spielen immer ${game.seats}: ${seatNames(lob, game)} fangen an, die anderen schauen zu. Ändern kannst du das unter „Plätze ändern“.` : 'Alle da? Dann los.';
  else note = leader ? 'Warte, bis ' + leader.name + ' das Spiel startet.' : 'Verbinde …';
  $('#lobbyNote').textContent = note;
  const canBot = admin && game.bots && lob.length < game.max;
  $('#addBotBtn').hidden = !canBot;
  $('#startBtn').hidden = !admin;
  $('#startBtn').disabled = count < min || stale.length > 0 || !game.ready;
  const set = plugins[game.id] && plugins[game.id].settings;
  const chips = wizard ? cfgChips(room.cfg) : set && set.chips ? set.chips(room.gameCfg(game.id, count)) : [];
  $('#ruleChips').innerHTML = chips.map((t) => `<span>${esc(t)}</span>`).join('');
  $('#tipBox').hidden = !wizard;
  if (wizard) renderTip();
  $('#cfgBtn').hidden = !admin || !(wizard || (set && set.form));
  $('.lobby-actions').style.gridTemplateColumns = canBot ? '1fr 1fr' : '1fr';
}
$('#shuffleBtn').addEventListener('click', () => {
  if (!room) return;
  const lob = room.lobby;
  const on = lob.filter((e) => e.online).map((e) => e.id);
  room.setSeatOrder(shuffled(on, rnd).concat(lob.filter((e) => !e.online).map((e) => e.id)));
});
const seatNames = (lob, g) => { const n = lob.filter((e) => e.online && (g.bots || !e.bot)).slice(0, g.seats).map((e) => e.name); return n.slice(0, -1).join(', ') + ' und ' + n[n.length - 1]; };

// Sitzplätze: Tisch von oben. Der Spielleiter tippt zwei an, dann tauschen sie. Alle anderen sehen nur zu.
let seatView = null;
$('#seatBtn').addEventListener('click', () => {
  if (!room) return;
  openSheet(`<h3>Wer sitzt wo?</h3><p id="seatHint"></p><div id="seatTable" class="seat-table"></div><div class="choice" id="seatActs"><button type="button" id="seatMix">Plätze auslosen</button><button type="button" data-close>Fertig</button></div>`, (sh) => {
    let picked = null;
    const list = () => room.lobby.filter((e) => e.online);
    const tisch = new Tisch(sh.querySelector('#seatTable'), {
      onSeat: (i) => {
        const l = list();
        if (!room.isAdmin || !l[i]) return;
        const id = l[i].id;
        if (picked === null || !l.some((e) => e.id === picked)) picked = id;
        else {
          const a = picked; picked = null;
          if (a !== id) room.setSeatOrder(swapped(room.lobby.map((e) => e.id), a, id));
        }
        draw();
      },
    });
    const draw = () => {
      if (!sh.querySelector('#seatTable')) { tisch.stop(); seatView = null; return; }
      const l = list(); const g = gameOf(room.gameId); const admin = room.isAdmin;
      const me = l.findIndex((e) => e.id === deviceId);
      const from = l.find((e) => e.id === picked);
      sh.querySelector('#seatHint').textContent = admin ? 'Tippe zwei an, dann tauschen sie die Plätze. Gespielt wird im Uhrzeigersinn.' : 'Gespielt wird im Uhrzeigersinn. Umsetzen kann nur der Spielleiter.';
      sh.querySelector('#seatMix').hidden = !admin;
      tisch.update({
        me: me < 0 ? null : me, showMe: true,
        seats: l.map((e, i) => ({ name: e.name + (e.id === deviceId ? ' (du)' : ''), on: e.id === picked, dim: !!g.seats && i >= g.seats, lines: g.seats && i >= g.seats ? ['schaut zu'] : ['Platz ' + (i + 1)] })),
        center: `<p>${from ? esc(from.name) + ' tauscht mit …' : 'Im Uhrzeigersinn'}</p>`,
      });
    };
    seatView = draw;
    sh.querySelector('#seatMix').addEventListener('click', () => $('#shuffleBtn').click());
    draw();
  });
});
$('#reloadLobbyBtn').addEventListener('click', () => location.reload());
$('#addBotBtn').addEventListener('click', () => openLevel(null));

// Stufe wählen: für einen neuen Computer (id null) oder einen vorhandenen.
function openLevel(id) {
  if (!room || !room.isAdmin) return;
  const e = id ? room.lobby.find((x) => x.id === id) : null;
  if (id && !e) return;
  const cur = e ? e.lvl : store.get('botLvl', 'mittel');
  openSheet(levelSheetHTML(e ? 'Stufe für ' + e.name : 'Neuer Computer', cur, gameOf(room.gameId).levels, gameOf(room.gameId).id), (sh) => {
    sh.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const lvl = b.dataset.pick;
      if (e) room.setBotLevel(e.id, lvl);
      else { store.set('botLvl', lvl); room.addBot(lvl); }
      closeSheet();
    }));
  });
}
$('#startBtn').addEventListener('click', () => { unlockAudio(); if (room && !room.startGame()) toast(room.startProblem || 'Es sind noch nicht genug Spieler da.'); });
$('#cfgBtn').addEventListener('click', openCfg);

// Einstellungen eines anderen Spiels: Das Formular baut das Spiel selbst.
function openGameCfg(id) {
  const set = plugins[id] && plugins[id].settings;
  if (!set || !set.form) return;
  const n = room.lobby.filter((e) => e.online).length;
  let draft = room.gameCfg(id, n);
  openSheet(`<h3>${esc(gameOf(id).name)}</h3><div id="gForm" class="g-${id}"></div><div class="choice"><button type="button" data-close>Abbrechen</button><button type="button" id="gSave">Übernehmen</button></div>`, (sh) => {
    const el = sh.querySelector('#gForm');
    set.form(el, draft, (next) => { draft = next; });
    sh.querySelector('#gSave').addEventListener('click', () => { if (room) room.setGameCfg(id, draft); closeSheet(); toast('Regeln übernommen'); });
  });
}

// Spiel wechseln, der Raum bleibt.
function openSwitch() {
  if (!room || !room.isAdmin) return;
  openSheet(`<h3>Spiel wählen</h3><div class="cfg"><div class="opts">${HOME_ORDER.map((id) => GAMES[id]).sort((a, b) => b.ready - a.ready).map((g) => `<button type="button" class="${g.id === room.gameId ? 'on' : ''}" data-game="${g.id}" ${g.ready ? '' : 'disabled'}><b>${esc(g.name)}</b><small>${g.ready ? `${playersText(g)}${g.bots ? ', auch Computer' : ''}` : 'kommt bald'}</small></button>`).join('')}</div></div><div class="choice"><button type="button" class="wide" data-close>Abbrechen</button></div>`, (sh) => {
    sh.querySelectorAll('[data-game]').forEach((b) => b.addEventListener('click', () => { if (room) room.setGame(b.dataset.game); closeSheet(); }));
  });
}

function openCfg() {
  if (!room || !room.isAdmin) return;
  if (room.gameId !== 'wizard') { openGameCfg(room.gameId); return; }
  let draft = normalizeCfg(room.cfg);
  let first = true;
  const humans = () => room.lobby.filter((e) => !e.bot).map((e) => ({ id: e.id, name: e.name }));
  const render = () => openSheet(cfgFormHTML(draft, { humans: humans() }), (sh) => {
    sh.querySelectorAll('button[data-k]').forEach((b) => b.addEventListener('click', () => { draft = applyCfgInput(draft, b.dataset.k, b.dataset.v); render(); }));
    sh.querySelectorAll('select[data-k]').forEach((el) => el.addEventListener('change', () => { draft = applyCfgInput(draft, el.dataset.k, el.value); render(); }));
    sh.querySelector('#cfgSave').addEventListener('click', () => {
      store.set('cfg', draft);
      if (room) room.setCfg(draft);
      closeSheet();
      toast('Regeln übernommen');
    });
  }, { keepScroll: !first });
  render();
  first = false;
}
$('#leaveLobbyBtn').addEventListener('click', confirmLeave);
$('#lookLobbyBtn').addEventListener('click', () => openLook());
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

let inviteTab = null;
function invite() {
  if (!room) return;
  if (lanRoom) { openSheet('<h3>Mitspielen</h3><div class="lan-box" id="lanSheet"></div><button type="button" class="btn" data-close>Schließen</button>', (sh) => drawBox(sh.querySelector('#lanSheet'), lan, room.code)); return; }
  if (lan.app) lan.refresh();
  if (!inviteTab) inviteTab = lan.app && (lan.state.test || !duo || !duo.net.connectedCount()) ? 'wlan' : 'netz';
  openSheet('<h3>Einladen</h3><div class="lan-box" id="inviteBox"></div><button type="button" class="linkbtn" data-close>Schließen</button>');
  drawInvite();
}
function drawInvite() {
  const el = $('#inviteBox');
  if (!el || !room) return;
  // Das WLAN geht erst auf, wenn jemand den Code dafür sehen will.
  if (lan.app && inviteTab === 'wlan') { if (lan.state.up) addLan(); else if (!lan.busy && !lan.state.error) lan.start('wlan', version(), true); }
  const link = location.origin + location.pathname + '#' + room.code;
  el.innerHTML = inviteHTML({ code: room.code, link, tab: inviteTab, lan });
  el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { inviteTab = b.dataset.tab; drawInvite(); }));
  const on = (s, fn) => { const b = el.querySelector(s); if (b) b.addEventListener('click', fn); };
  on('[data-ip]', () => { lan.pick++; drawInvite(); });
  on('[data-again]', () => { if (lan.state.error === 'fassung') { location.reload(); return; } lan.state = { ...lan.state, error: null }; drawInvite(); });
  on('[data-share]', () => share(link));
  const qr = el.querySelector('[data-qr]');
  if (qr) qrSVG(qr.dataset.qr).then((svg) => { qr.innerHTML = svg; }).catch((e) => console.error(e));
}
async function share(url) {
  const text = 'Spiel ' + gameOf(room.gameId).name + ' mit mir! Raum-Code: ' + room.code;
  if (window.ZstAndroid && window.ZstAndroid.share) { window.ZstAndroid.share(text + '\n' + url); return; }
  if (navigator.share) {
    try { await navigator.share({ title: gameOf(room.gameId).name, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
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
    <button type="button" data-m="tips">Tipps</button>
    <button type="button" data-m="look">Aussehen</button>
    ${lanRoom && !lan.app ? '' : `<button type="button" data-m="invite">${lanRoom ? 'Codes zum Mitspielen' : `Einladen (Code ${esc(room.code)})`}</button>`}
    <button type="button" data-m="sound">Ton: ${soundOn() ? 'an' : 'aus'}</button>
    ${SOLO && !page ? '' : `<button type="button" data-m="say">Reaktionen: ${sayOn() ? 'an' : 'aus'}</button>`}
    ${room.isHost || (room.isAdmin && room.hostGone) ? '<button type="button" data-m="stop">Partie beenden, zurück in den Warteraum</button>' : ''}
    <button type="button" data-m="leave">Spiel verlassen</button></div>
    <button type="button" class="btn" data-close>Zurück zum Tisch</button>`, (sh) => {
    sh.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.m;
      if (m === 'pad') openPad();
      if (m === 'last') openLastTrick();
      if (m === 'rules') openRules();
      if (m === 'tips') openTips();
      if (m === 'look') openLook();
      if (m === 'invite') { closeSheet(); invite(); }
      if (m === 'sound') { setSound(!soundOn()); store.set('sound', soundOn()); b.textContent = 'Ton: ' + (soundOn() ? 'an' : 'aus'); if (soundOn()) sfx.chip(); }
      if (m === 'say') { store.set('say', !sayOn()); if (!sayOn()) table.clearSays(); updateSayBtn(); b.textContent = 'Reaktionen: ' + (sayOn() ? 'an' : 'aus'); }
      if (m === 'stop') confirmStop();
      if (m === 'leave') confirmLeave();
    }));
  });
}

function confirmStop() {
  openSheet('<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die laufende Partie ist dann weg, der Raum und sein Code bleiben.</p><div class="choice"><button type="button" data-close>Weiterspielen</button><button type="button" id="stopYes">Beenden</button></div>', (sh) => {
    sh.querySelector('#stopYes').addEventListener('click', () => { closeSheet(); if (room) room.stopGame(); });
  });
}

function padTable(st) {
  return padHTML(st.players.map((p) => p.name), st.history, st.numRounds, st.phase !== 'over' ? (st.kind === 'extreme' ? { round: st.round, won: st.won } : { round: st.round, bids: st.bids, tricks: st.tricks }) : null);
}

// Punkteblock als Tabelle: je Runde Summe, darunter Ansage/Stiche und Rundenpunkte.
function padHTML(names, history, numRounds, cur) {
  const head = names.map((n) => `<th>${esc(n)}</th>`).join('');
  let rows = '';
  for (let r = 1; r <= numRounds; r++) {
    const h = history[r - 1];
    const now = !h && cur && r === cur.round;
    rows += `<tr class="${now ? 'now' : ''}"><td>${r}</td>${names.map((_, i) => {
      if (h && h.points) return `<td class="pad">${h.totals[i]}<small>${h.won[i]} St. · <span class="${h.points[i] ? 'minus' : 'plus'}">+${h.points[i]}</span>${h.magician === i ? ' · Magier' : ''}</small></td>`;
      if (h) return `<td class="pad">${h.totals[i]}<small>${h.bids[i]}/${h.tricks[i]} · <span class="${h.delta[i] > 0 ? 'plus' : 'minus'}">${h.delta[i] > 0 ? '+' : ''}${h.delta[i]}</span>${h.oath && h.oath[i] ? ' · Schwur ×2' : ''}${h.pen && h.pen[i] && h.penPts ? ` · Zeit −${h.pen[i] * h.penPts}` : ''}</small></td>`;
      if (now && cur.won) return `<td><small>${cur.won[i]} St.</small></td>`;
      if (now) return `<td><small>${cur.bids[i] === null ? '–' : cur.bids[i]}/${cur.tricks[i]}</small></td>`;
      return '<td></td>';
    }).join('')}</tr>`;
  }
  const x = history.some((h) => h && h.points) || (cur && cur.won);
  return `<div class="scroll"><table class="pad"><thead><tr><th>R</th>${head}</tr></thead><tbody>${rows}</tbody></table></div><p class="hint">${x ? 'Unter jeder Summe: gewonnene Stiche und die Strafpunkte der Runde. Weniger ist besser.' : 'Unter jeder Summe: Ansage/Stiche und die Punkte der Runde.'}</p>`;
}

function openPad() {
  const st = table.shown;
  if (!st) return;
  openSheet(`<h3>Punkteblock</h3>${padTable(st)}<button type="button" class="btn" data-close>Schließen</button>`);
}

function roundSummary(st) {
  const h = st.history[st.history.length - 1];
  if (!h) return;
  if (h.points) {
    const pen = h.penPts && h.pen && h.pen.some((x) => x > 0);
    const rows = st.players.map((p, i) => `<tr><td>${esc(p.name)}</td><td>${h.won[i]}</td><td class="xleft">${h.magician === i ? chipsHTML(h.chips[i], { magician: true }) + '<small>' + h.base + ' − schwarze der anderen</small>' : (Object.values(h.chips[i]).some((x) => x) ? chipsHTML(h.chips[i]) : '–')}</td>${pen ? `<td>${h.pen[i] ? '+' + h.pen[i] * h.penPts : ''}</td>` : ''}<td class="${h.points[i] ? 'minus' : 'plus'}">+${h.points[i]}</td><td><b>${h.totals[i]}</b></td></tr>`).join('');
    openSheet(`<h3>Runde ${h.round} vorbei</h3><p class="hint">Strafpunkte: übrige Farbchips 2, Schwarz 3, Weiß 4. Weniger ist besser.</p><table class="xsum"><thead><tr><th>Spieler</th><th>Stiche</th><th>Übrig</th>${pen ? '<th>Zeit</th>' : ''}<th>Runde</th><th>Gesamt</th></tr></thead><tbody>${rows}</tbody></table>
      <button type="button" class="btn" data-close>Weiter</button>`, null, { keep: true });
    return;
  }
  const pen = h.penPts && h.pen && h.pen.some((x) => x > 0);
  const rows = st.players.map((p, i) => `<tr><td>${esc(p.name)}</td><td>${h.bidsBefore[i] !== h.bids[i] ? h.bidsBefore[i] + '→' : ''}${h.bids[i]}</td><td>${h.tricks[i]}</td>${pen ? `<td class="${h.pen[i] ? 'minus' : ''}">${h.pen[i] ? '−' + h.pen[i] * h.penPts : ''}</td>` : ''}<td class="${h.delta[i] > 0 ? 'plus' : 'minus'}">${h.delta[i] > 0 ? '+' : ''}${h.delta[i]}${h.oath && h.oath[i] ? '<small class="ox">Schwur ×2</small>' : ''}</td><td><b>${h.totals[i]}</b></td></tr>`).join('');
  openSheet(`<h3>Runde ${h.round} vorbei</h3><table><thead><tr><th>Spieler</th><th>Ansage</th><th>Stiche</th>${pen ? '<th>Zeit</th>' : ''}<th>Punkte</th><th>Gesamt</th></tr></thead><tbody>${rows}</tbody></table>
    <button type="button" class="btn" data-close>Weiter</button>`, null, { keep: true });
}

function gameOver(st) {
  const xg = st.kind === 'extreme';
  const order = st.players.map((p, i) => ({ p, i, s: st.scores[i] })).sort((a, b) => (xg ? a.s - b.s : b.s - a.s));
  const rank = rankingHTML(ranking({ kind: xg ? 'extreme' : 'wizard', names: st.players.map((p) => p.name), history: st.history, totals: st.scores }), table.me);
  const admin = room && room.isAdmin;
  openSheet(`<h3>Spiel vorbei</h3><p>${esc(order.filter((x) => x.s === order[0].s).map((x) => x.p.name).join(' und '))} ${order[1] && order[1].s === order[0].s ? 'gewinnen' : 'gewinnt'} mit ${order[0].s} ${xg ? 'Strafpunkten' : 'Punkten'}.</p>${rank}
    <div class="choice">${admin ? '<button type="button" id="againBtn">Nochmal spielen</button>' : ''}<button type="button" id="padBtn">Punkteblock</button>${admin ? '<button type="button" id="lobbyBtn">Warteraum</button>' : ''}<button type="button" ${admin ? '' : 'class="wide" '}id="homeBtn">Verlassen</button></div>
    <p class="hint">${admin ? '' : 'Eine neue Partie startet, wer den Raum leitet. '}Die Partie liegt jetzt im Spielarchiv auf diesem Gerät.</p>`, (sh) => {
    const again = sh.querySelector('#againBtn');
    if (again) again.addEventListener('click', () => { closeSheet(); room.startGame(); });
    const lb = sh.querySelector('#lobbyBtn');
    if (lb) lb.addEventListener('click', () => { closeSheet(); room.stopGame(); });
    sh.querySelector('#padBtn').addEventListener('click', openPad);
    sh.querySelector('#homeBtn').addEventListener('click', leaveRoom);
  }, { keep: true });
}

function openLastTrick() {
  const lt = table.lastTrickShown;
  if (!lt) { toast('Es wurde noch kein Stich gespielt.'); return; }
  const rows = lt.plays.map((p) => {
    const lbl = effLabel(p);
    const win = p.seat === lt.winner;
    return `<div class="lt ${win ? 'w' : ''}">${cardEl(p.card)}<div class="who"><b>${esc(lt.names[p.seat])}</b>${lbl ? `<span>${esc(lbl)}</span>` : ''}${win ? '<em>gewinnt</em>' : ''}</div></div>`;
  }).join('');
  let head = lt.bomb ? 'Bombe: Den Stich hat niemand bekommen.' : (lt.winner === table.me ? 'Du hast ihn gewonnen.' : esc(lt.names[lt.winner]) + ' hat ihn gewonnen.');
  if (!lt.bomb && lt.taker !== undefined && lt.taker !== lt.winner) head += ' ' + (lt.taker === table.me ? 'Du hast' : esc(lt.names[lt.taker]) + ' hat') + ' ihn mit der Elster genommen.';
  openSheet(`<h3>Letzter Stich</h3><p>${head} Reihenfolge wie gespielt:</p><div class="ltlist">${rows}</div><button type="button" class="btn" data-close>Schließen</button>`);
}

// ---------- Tipps ----------
let tipIdx = Math.floor(Math.random() * 997);
const tipList = () => tipsFor(normalizeCfg(currentCfg()));
function renderTip() {
  const l = tipList();
  $('#tipText').textContent = l[tipIdx % l.length];
}
$('#tipNextLobby').addEventListener('click', () => { tipIdx++; renderTip(); });
function openTips() {
  const l = tipList();
  const show = () => openSheet(tipsSheetHTML(l[tipIdx % l.length], tipIdx % l.length, l.length), (sh) => {
    sh.querySelector('#tipNext').addEventListener('click', () => { tipIdx++; show(); });
  });
  show();
}

function showCardInfo(card) {
  openSheet(`<div class="cardinfo">${cardEl(card)}<div><h3>${esc(cardName(card))}</h3><p>${esc(ruleFor(card))}</p></div></div><button type="button" class="btn" data-close>Alles klar</button>`);
}

function openRules() {
  openSheet(rulesHTML(currentCfg(), cardEl) + '<button type="button" class="btn" data-close>Schließen</button>');
}

function versionSheet() {
  if (room && room.versionOlder) {
    openSheet('<h3>Ältere Partie</h3><p>Diese Partie lief mit einer älteren Version der App und kann nicht fortgesetzt werden. Der Spielleiter kann im Warteraum eine neue Partie starten.</p><button type="button" class="btn" data-close>Zum Warteraum</button>', null, { keep: true });
    return;
  }
  openSheet('<h3>Neue Version</h3><p>Dieses Spiel wurde mit einer neueren Version gestartet. Lade die App neu, dann geht es weiter.</p><button type="button" class="btn" id="reloadBtn">Neu laden</button>', (sh) => {
    sh.querySelector('#reloadBtn').addEventListener('click', () => location.reload());
  }, { keep: true });
}

// Android-Zurück-Taste (aus der APK aufgerufen)
window.zstBack = () => {
  if (!$('#overlay').hidden) { closeSheet(); return true; }
  if (active('table')) {
    if (table.ask) { table.ask = null; table.sel = null; table.render(table.shown, {}); return true; }
    openMenu();
    return true;
  }
  if (active('play')) { confirmLeave(); return true; }
  if (active('lobby')) { confirmLeave(); return true; }
  if (active('start')) { goHome(); return true; }
  return false;
};

// ---------- Startbildschirm ----------
let pickedGame = 'wizard';
function goHome() { closeSheet(); if (lan.guest) { openInvite(''); return; } show('home'); home.draw(); }
function openStart(id) {
  const g = gameOf(id);
  pickedGame = g.id;
  const wizard = g.id === 'wizard';
  $('#start').style.background = wizard ? '' : tileColor(g.id)[0];
  $('#start').style.color = wizard ? '' : tileColor(g.id)[1];
  $('#start').className = 'screen active' + (wizard ? '' : ' plain') + (tileColor(g.id)[1] === '#fff' ? '' : ' light');
  $('#startTitle').textContent = g.name;
  $('#startTag').textContent = wizard && SOLO ? 'Sag voraus, wie viele Stiche du machst. Diese Fassung läuft ohne Server: Du spielst gegen Computer.' : wizard ? 'Sag voraus, wie viele Stiche du machst. Online mit Freunden, jeder am eigenen Handy.' : g.hint + '. Online mit Freunden, jeder am eigenen Handy.';
  $('#heroFan').hidden = !wizard;
  for (const id2 of ['rulesBtn', 'archiveBtn', 'statsBtn', 'lookBtn']) $('#' + id2).hidden = !wizard;
  $('#createBtn').hidden = !g.ready;
  $('#offBtn').hidden = !g.ready || SOLO || lan.guest;
  startMsg(g.ready ? '' : g.name + ' wird gerade gebaut.');
  show('start');
}
const home = mountHome($('#home'), { solo: SOLO, onPick: openStart });
$('#homeBackBtn').addEventListener('click', goHome);

// ---------- Start: wieder einsteigen oder Einladung ----------
const saved = store.get('room');
const hashCode = (location.hash.match(/^#([A-HJ-NP-Z2-9]{5})$/) || [])[1];
function openInvite(code) {
  openStart('wizard');
  $('#startTitle').textContent = lan.guest ? 'Mitspielen' : 'Einladung';
  $('#startTag').textContent = lan.guest ? 'Du spielst ohne Internet im WLAN des Spielleiters mit.' : 'Jemand hat dich in einen Raum eingeladen.';
  $('#createBtn').hidden = true;
  $('#offBtn').hidden = true;
  $('#homeBackBtn').hidden = lan.guest;
  $('#heroFan').hidden = true;
  if (code) codeInput.value = code;
  startMsg(store.get('name') ? '' : 'Gib deinen Namen ein und tippe auf „Beitreten“.');
}
if (hashCode && (!saved || saved.code !== hashCode)) {
  openInvite(hashCode);
  if (store.get('name')) $('#joinBtn').focus(); else nameInput.focus();
} else if (saved && saved.code && store.get('name')) {
  if (saved.wlan && lan.app) {
    // Der Raum war zugleich im WLAN offen: gleich wieder öffnen, die anderen suchen ihn schon.
    enterRoom(saved.code, null, false, true);
    if (!lan.state.up) lan.start('wlan', version(), true);
  } else if (!saved.lan || lan.guest) enterRoom(saved.code);
  else if (lan.state.up) enterRoom(saved.code, null, true);
  else openLan();
} else if (lan.guest) goHome();
