// Spielen ohne Internet: Verbindung zur Android-App (Hotspot und Server auf dem Handy des Spielleiters), Texte und QR-Codes.
import { LanPool, wsLink, appLink } from '../lanpool.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const OFF = { up: false, hotspot: false };
// Antwort der App: nur bekannte Felder in der erwarteten Form.
export function cleanState(x) {
  if (!x || typeof x !== 'object') return OFF;
  const text = (v) => (typeof v === 'string' && v ? v.slice(0, 100) : null);
  return {
    up: x.up === true, hotspot: x.hotspot === true, error: text(x.error), mode: text(x.mode), ssid: text(x.ssid), pass: text(x.pass),
    port: Number.isInteger(x.port) ? x.port : 0, ips: Array.isArray(x.ips) ? x.ips.filter((i) => /^\d{1,3}(\.\d{1,3}){3}$/.test(i)).slice(0, 8) : [],
  };
}

// Inhalt des WLAN-Codes, den die Kamera von iPhone und Android versteht.
export function wifiText(ssid, pass) {
  const q = (s) => s.replace(/([\\;,:"])/g, '\\$1');
  return pass ? `WIFI:T:WPA;S:${q(ssid)};P:${q(pass)};;` : `WIFI:T:nopass;S:${q(ssid)};;`;
}
export const lanUrl = (st, code, i = 0) => `http://${st.ips[i % st.ips.length]}:${st.port}/#${code}`;

// Online schützt die langsame Ableitung vor Fremden, die am öffentlichen Vermittler Codes durchprobieren. Hier hört nur mit,
// wer im WLAN ist und den Code ohnehin sieht; ohne crypto.subtle würde sie auf älteren Handys mehrere Sekunden dauern.
export const LAN_ROUNDS = 60000;

export class Lan {
  // store: { get(k), set(k, v) } auf diesem Gerät
  constructor(w, store, onState) {
    this.w = w;
    this.keep = { get: () => store.get('lan'), set: (x) => store.set('lan', x) };
    this.onState = onState;
    // Seite vom Handy des Spielleiters geladen: Dieses Gerät spielt immer ohne Internet mit.
    this.guest = !!w.document.querySelector('meta[name="zst-lan"]');
    this.app = w.ZstAndroid && w.ZstAndroid.lanStart ? w.ZstAndroid : null;
    this.oldApp = !!w.ZstAndroid && !this.app; // Android-App von vor dem Spielen ohne Internet
    this.busy = false; // Raum wird gerade geöffnet
    this.pick = 0; // welche der möglichen Adressen
    this.step = 1;
    this.bridge = { onText: () => {}, onDown: () => {}, up: () => this.state.up, lanJoin: () => this.app.lanJoin(), lanSend: (t) => this.app.lanSend(t) };
    this.state = OFF;
    if (!this.app) return;
    try { this.state = cleanState(JSON.parse(this.app.lanState())); } catch { /* bleibt aus */ }
    w.zstLanText = (list) => { for (const t of list) this.bridge.onText(t); };
    w.zstLanState = (x) => {
      const was = this.state;
      this.state = cleanState(x);
      this.pick = 0;
      this.busy = false;
      if (was.up) this.bridge.onDown(); // auch beim Neustart: Die alte Verbindung gibt es nicht mehr
      this.onState(this.state);
    };
  }

  makePool(o) {
    const { host } = this.w.location;
    return new LanPool({ ...o, ...(this.guest ? { link: wsLink(`ws://${host}/lan`) } : { link: appLink(this.bridge), keep: this.keep }) });
  }

  start(mode, version) {
    clearTimeout(this.closing);
    this.busy = true;
    this.step = mode === 'hotspot' ? 1 : 2;
    this.app.lanStart(mode, version);
  }

  // Kurz warten: Die Abmeldung des Spielleiters soll die anderen noch erreichen.
  stop(ms = 500) {
    if (!this.app) return;
    this.keep.set(null);
    if (!this.state.up) return;
    this.state = { ...this.state, up: false };
    this.closing = setTimeout(() => this.app.lanStop(), ms);
  }
}

export const LAN_ERRORS = {
  server: 'Der Raum ließ sich auf diesem Handy nicht öffnen. Schließe die App ganz und versuche es noch einmal.',
  wlan: 'Dieses Handy ist in keinem WLAN. Schalte in den Einstellungen deinen Hotspot ein oder verbinde dich mit eurem WLAN.',
  alt: 'Den Hotspot kann die App erst ab Android 8 selbst öffnen. Schalte ihn in den Einstellungen ein und tippe dann auf „Schon im selben WLAN“.',
  belegt: 'Dein Hotspot ist anscheinend schon an. Tippe auf „Schon im selben WLAN“, oder schalte ihn aus und versuche es noch einmal.',
  verboten: 'Auf diesem Handy ist der Hotspot gesperrt. Ein anderes Android-Handy kann den Raum öffnen.',
  hotspot: 'Der Hotspot ließ sich nicht öffnen. Schalte ihn in den Einstellungen selbst ein und tippe dann auf „Schon im selben WLAN“.',
  erlaubnis: 'Android braucht dafür die Erlaubnis „Geräte in der Nähe“. Bis Android 12 heißt sie „Standort“, und der Standort muss eingeschaltet sein.',
  weg: 'Der Hotspot ist ausgegangen. Öffne ihn wieder, dann kommen alle mit den neuen Codes zurück.',
  fassung: 'Die App hat gerade eine neue Fassung geladen. Lade sie neu, damit alle dieselbe haben.',
};

// code: Der Raum läuft schon und soll wieder aufgehen, sonst null.
export function openHTML(st, code = null) {
  const intro = st.error ? `<p class="lan-err" role="alert">${esc(LAN_ERRORS[st.error] || LAN_ERRORS.server)}</p>`
    : code ? `<p>Dein Raum ${esc(code)} ist zu. Öffne ihn wieder, dann geht es weiter, wo ihr wart.</p>`
      : '<p>Dein Handy öffnet einen Raum für alle, die bei dir sind. Die anderen brauchen nur ihre Kamera, auch auf dem iPhone. Sie müssen nichts installieren.</p>';
  return `<h3>Ohne Internet spielen</h3>${intro}
    <div class="lan-pick">${st.error === 'fassung' ? '<button type="button" class="btn" data-lan="reload">Neu laden</button>' : `
      ${st.hotspot ? '<button type="button" class="btn" data-lan="hotspot">Hotspot öffnen</button><p class="hint">Dein Handy macht ein eigenes WLAN auf. Es verbraucht kein Datenvolumen.</p>' : ''}
      <button type="button" class="btn ${st.hotspot ? 'ghost' : ''}" data-lan="wlan">Schon im selben WLAN</button><p class="hint">Alle sind im gleichen WLAN, oder du hast deinen Hotspot selbst eingeschaltet.</p>`}</div>
    ${code ? '<button type="button" class="linkbtn" data-lan="leave">Raum schließen</button>' : '<button type="button" class="linkbtn" data-close>Abbrechen</button>'}`;
}
export const waitHTML = (mode) => `<h3>Ohne Internet spielen</h3><p>${mode === 'hotspot' ? 'Der Hotspot wird geöffnet. Fragt Android nach einer Erlaubnis, stimme bitte zu.' : 'Der Raum wird geöffnet.'}</p>`;

export function helpHTML({ apk, old }) {
  return `<h3>Ohne Internet spielen</h3>${old ? '<p>Deine Android-App ist noch die alte Fassung. Lade sie einmal neu, dann kannst du einen Raum ohne Internet öffnen.</p>'
    : `<p>Das geht, wenn ihr beieinander seid und einer von euch die Android-App hat.</p>
    <ol class="lan-list"><li>Wer die App hat, öffnet darin ein Spiel und tippt auf „Ohne Internet spielen“.</li><li>Die anderen scannen mit der Kamera zwei Codes von diesem Handy: erst das WLAN, dann das Spiel. Das geht auch mit dem iPhone.</li></ol>
    <p class="hint">Ein iPhone kann mitspielen, aber den Raum nicht öffnen: Apple erlaubt das Webseiten nicht.</p>`}
    ${apk ? '<a class="btn" href="zauberstich.apk" download>Android-App laden</a>' : ''}<button type="button" class="${apk ? 'linkbtn' : 'btn'}" data-close>Schließen</button>`;
}

// QR-Code als Zeichnung, schwarz auf weiß mit dem Rand, den Kameras brauchen.
export async function qrSVG(text) {
  const { qrcode } = await import('../../vendor/qrcode.min.js');
  qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)];
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="QR-Code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

// Mitspieler ohne Verbindung: in jedem Spiel oben sagen, woran es liegt. up(): verbunden, oder gerade in keinem Raum.
export function watchLink(w, up, afterMs = 4000) {
  const el = w.document.createElement('div');
  el.className = 'lan-lost';
  el.setAttribute('role', 'status');
  el.hidden = true;
  el.textContent = 'Keine Verbindung zum Handy des Spielleiters. Bist du noch in seinem WLAN?';
  w.document.body.appendChild(el);
  let last = Date.now();
  return w.setInterval(() => { if (up()) last = Date.now(); el.hidden = Date.now() - last < afterMs; }, 500);
}

// Kasten im Warteraum des Spielleiters: ein Code nach dem anderen, damit die Kamera nicht den falschen nimmt.
export function boxHTML(lan, code) {
  const st = lan.state;
  const one = lan.step === 1;
  const tab = (n, t) => `<button type="button" data-step="${n}" aria-pressed="${lan.step === n}">${n}. ${t}</button>`;
  const url = st.ips.length ? lanUrl(st, code, lan.pick) : null;
  const wifi = st.mode === 'hotspot' && st.ssid;
  const body = one
    ? (wifi ? `<div class="lan-qr" data-qr="${esc(wifiText(st.ssid, st.pass))}"></div><p>Die anderen scannen den Code mit der Kamera und verbinden sich.</p><p class="lan-data">WLAN <b>${esc(st.ssid)}</b>${st.pass ? `<br>Passwort <b>${esc(st.pass)}</b>` : ''}</p>`
      : '<p>Die anderen verbinden sich mit deinem Hotspot oder mit dem WLAN, in dem du bist.</p>')
    : url ? `<div class="lan-qr" data-qr="${esc(url)}"></div><p>Wer im WLAN ist, scannt jetzt diesen Code. Das Spiel öffnet sich im Browser.</p><p class="lan-data">Adresse <b>${esc(url.replace(/^http:\/\/|\/#.*$/g, ''))}</b></p>`
      : '<p>Die Adresse dieses Handys ist noch nicht bekannt.</p>';
  const help = one
    ? '<li>Meldet das Handy, dass dieses WLAN kein Internet hat, trotzdem verbunden bleiben.</li><li>Android: Öffnet sich das Spiel danach nicht, die mobilen Daten kurz ausschalten.</li>'
    : `<li>Die Seite lädt nicht? Prüfen, ob das Handy noch in diesem WLAN ist.</li><li>Android: Mobile Daten kurz ausschalten.</li>${st.ips.length > 1 ? '<li><button type="button" class="linkbtn" data-ip>Andere Adresse probieren</button></li>' : ''}`;
  return `<div class="lan-tabs">${tab(1, 'WLAN')}${tab(2, 'Spiel')}</div>${body}<details><summary>Klappt nicht?</summary><ul>${help}</ul></details>`;
}

// Zeichnet den Kasten nur neu, wenn sich etwas geändert hat (der Warteraum wird sehr oft gezeichnet).
export function drawBox(el, lan, code) {
  const html = boxHTML(lan, code);
  if (el.lanHTML === html) return;
  el.lanHTML = html;
  el.innerHTML = html;
  for (const b of el.querySelectorAll('[data-step]')) b.addEventListener('click', () => { lan.step = Number(b.dataset.step); drawBox(el, lan, code); });
  const ip = el.querySelector('[data-ip]');
  if (ip) ip.addEventListener('click', () => { lan.pick++; drawBox(el, lan, code); });
  const qr = el.querySelector('[data-qr]');
  if (qr) qrSVG(qr.dataset.qr).then((svg) => { qr.innerHTML = svg; }).catch((e) => console.error(e));
}
