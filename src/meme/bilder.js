// Bilder der Meme-Runde: freie Bilder (liegen bei), Imgflip-Vorlagen (lädt jedes Handy selbst) und eigene.
// Eigene Bilder liegen nur auf dem Handy des Besitzers. Sie werden vor dem Speichern neu gezeichnet, dabei fallen
// Aufnahmeort und andere Metadaten weg. Verschickt werden sie in Stücken über den verschlüsselten Raum.
// Die Kennung eines eigenen Bildes ist die Prüfsumme seines Inhalts, Untergeschobenes fällt damit auf.
import { bildOk, bildKey } from './engine.js';

const STUECK = 12000;      // Zeichen je Nachricht
const STUECKE_MAX = 32;    // zusammen höchstens rund 280 KB
const SEITE_MAX = 2000;    // größere Bilder nimmt kein Handy an
export const ZIEL_SEITE = 1000;
export const ZIEL_BYTES = 100000;
const BYTES_MAX = 200000;
export const GALERIE_MAX = 60;
const BEITRAG_MAX = 12;

export const ZEITEN = { nachfassen: 2500, abstand: 25, aufgeben: 25000 };

// ---------- Reine Bausteine ----------
export function zerlege(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  const b64 = btoa(s);
  const teile = [];
  for (let i = 0; i < b64.length; i += STUECK) teile.push(b64.slice(i, i + STUECK));
  return teile;
}

export class Sammler {
  constructor() { this.n = 0; this.teile = []; this.neu = 0; }
  nimm(i, n, t) {
    if (!Number.isInteger(n) || n < 1 || n > STUECKE_MAX || !Number.isInteger(i) || i < 0 || i >= n) return;
    if (typeof t !== 'string' || !t.length || t.length > STUECK || (this.n && this.n !== n)) return;
    this.n = n;
    if (this.teile[i] === undefined) { this.teile[i] = t; this.neu++; }
  }
  // Fehlende Nummern; null, solange noch gar nichts da ist.
  fehlt() {
    if (!this.n) return null;
    const out = [];
    for (let i = 0; i < this.n; i++) if (this.teile[i] === undefined) out.push(i);
    return out;
  }
  daten() {
    try {
      const s = atob(this.teile.join(''));
      const u8 = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
      return u8;
    } catch { return null; }
  }
}

// Breite und Höhe aus dem Kopf eines JPEG; null bei allem anderen (auch SVG, PNG, GIF).
export function jpegMasse(u) {
  if (!u || u.length < 12 || u[0] !== 0xff || u[1] !== 0xd8 || u[2] !== 0xff) return null;
  let i = 2;
  while (i + 9 < u.length) {
    if (u[i] !== 0xff) return null;
    const m = u[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const h = (u[i + 5] << 8) | u[i + 6];
      const b = (u[i + 7] << 8) | u[i + 8];
      return b && h ? { b, h } : null;
    }
    if (m === 0xda || m === 0xd9) return null;
    i += 2 + ((u[i + 2] << 8) | u[i + 3]);
  }
  return null;
}
function jpegOk(u) {
  const m = u && u.length <= BYTES_MAX * 1.5 ? jpegMasse(u) : null;
  return !!m && m.b <= SEITE_MAX && m.h <= SEITE_MAX;
}

export async function bildId(u8) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', u8));
  return Array.from(d.subarray(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Ob die eigene Galerie den anderen vorgeschlagen wird. Die Galerie bleibt auf dem Handy liegen, die Mitspieler wechseln:
// Deshalb ist es anfangs aus und gilt nur für den Raum, in dem man es eingeschaltet hat.
export function teilSchalter(raum, ablage) {
  let an = false;
  const name = 'meme-teilen';
  try { an = (ablage || localStorage).getItem(name) === raum; } catch { /* gesperrter Speicher */ }
  return {
    lesen: () => an,
    setzen: (x) => { an = !!x; try { (ablage || localStorage).setItem(name, an ? raum : ''); } catch { /* gilt dann bis zum Schließen */ } },
  };
}

// n Vorschläge reihum aus allen Quellen, eigene Memes zuerst. Schon gespielte nur, wenn sonst nichts bleibt.
export function vorschlaege(quellen, gespielt, n, rnd) {
  const war = new Set(gespielt);
  const mische = (l) => l.map((b) => [rnd(), b]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const out = [];
  for (const alt of [false, true]) {
    const stapel = ['eigen', 'imgflip', 'frei'].map((k) => mische((quellen[k] || []).filter((b) => war.has(bildKey(b)) === alt)));
    while (out.length < n && stapel.some((s) => s.length)) for (const s of stapel) if (s.length && out.length < n) out.push(s.pop());
  }
  return out;
}

export async function imgflipListe(hole = (...a) => fetch(...a)) {
  try {
    const r = await hole('https://api.imgflip.com/get_memes', { referrerPolicy: 'no-referrer', credentials: 'omit' });
    if (!r.ok) return [];
    const j = await r.json();
    return j.data.memes.map((m) => bildOk({ ...m, src: 'imgflip' })).filter(Boolean);
  } catch { return []; }
}

// ---------- Eigene Galerie auf diesem Gerät ----------
export function galerieDb(name) {
  const ersatz = new Map(); // privates Surfen oder gesperrter Speicher: nur bis zum Schließen
  let offen = null;
  const db = () => (offen ||= new Promise((gut, schlecht) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('bilder', { keyPath: 'id' });
    r.onsuccess = () => gut(r.result);
    r.onerror = () => schlecht(r.error);
  }));
  const tun = async (art, f, sonst) => {
    try {
      const d = await db();
      return await new Promise((gut, schlecht) => {
        const t = d.transaction('bilder', art);
        const r = f(t.objectStore('bilder'));
        t.oncomplete = () => gut(r.result);
        t.onerror = t.onabort = () => schlecht(t.error);
      });
    } catch { return sonst(); }
  };
  return {
    alle: () => tun('readonly', (s) => s.getAll(), () => [...ersatz.values()]),
    hole: (id) => tun('readonly', (s) => s.get(id), () => ersatz.get(id)),
    setze: (x) => tun('readwrite', (s) => s.put(x), () => { ersatz.set(x.id, x); }),
    loesche: (id) => tun('readwrite', (s) => s.delete(id), () => { ersatz.delete(id); }),
  };
}

// Foto oder Screenshot verkleinern und neu zeichnen: Ergebnis ist ein schlichtes JPEG ohne Metadaten.
export async function verkleinere(datei) {
  if (!datei || datei.size > 40e6) throw new Error('Diese Datei ist zu groß.');
  let quelle = null;
  let url = null;
  try {
    try {
      quelle = await createImageBitmap(datei, { imageOrientation: 'from-image' });
    } catch {
      url = URL.createObjectURL(datei);
      quelle = new Image();
      quelle.src = url;
      await quelle.decode();
    }
    const b0 = quelle.naturalWidth || quelle.width;
    const h0 = quelle.naturalHeight || quelle.height;
    if (!b0 || !h0) throw new Error('leer');
    let seite = ZIEL_SEITE;
    let beste = null;
    for (const [s, q] of [[1000, .82], [1000, .7], [900, .65], [800, .6], [700, .55], [560, .5]]) {
      seite = s;
      const f = Math.min(1, seite / Math.max(b0, h0));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(b0 * f));
      c.height = Math.max(1, Math.round(h0 * f));
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(quelle, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', q));
      if (!blob || blob.type !== 'image/jpeg') throw new Error('kein JPEG');
      beste = blob;
      if (blob.size <= ZIEL_BYTES) break;
    }
    if (beste.size > BYTES_MAX) throw new Error('zu groß');
    return new Uint8Array(await beste.arrayBuffer());
  } catch {
    throw new Error('Dieses Bild kann dein Browser nicht öffnen. Mach einen Screenshot davon und lade den hoch.');
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (quelle && quelle.close) quelle.close();
  }
}

// ---------- Bilder im Raum ----------
export class Bilder {
  // waehlt(id): Sucht dieser Mitspieler gerade ein Bild aus? teilt(): Dürfen eigene Memes vorgeschlagen werden?
  constructor({ room, me, gameId, roster, db, zeiten = {}, erzeugeUrl = (b) => URL.createObjectURL(b), waehlt = () => true, teilt = () => true }) {
    Object.assign(this, { room, me, gameId, roster, db, erzeugeUrl, waehlt, teilt });
    this.z = { ...ZEITEN, ...zeiten };
    this.ids = new Set(roster.map((p) => p.id));
    this.fertig = new Map();   // id -> { daten, url }
    this.holt = new Map();     // id -> { sammler, von, gut, schlecht, ... }
    this.sendet = new Set();   // Bilder, die schon an alle gingen
    this.offen = new Set();    // Kennungen, die andere holen dürfen: vorgeschlagen, gezeigt oder selbst empfangen
    this.gab = new Map();      // wer + id -> wann zuletzt geschickt
    this.beitraege = null;
    this.zuGemacht = false;
    this.ab = room.on('game', (x) => this.empfange(x));
    this.uhr = setInterval(() => this.takt(), Math.max(10, this.z.nachfassen / 5));
  }

  close() {
    this.zuGemacht = true;
    clearInterval(this.uhr);
    if (typeof this.ab === 'function') this.ab();
    for (const h of this.holt.values()) h.schlecht(new Error('Bild abgebrochen.'));
    this.holt.clear();
    for (const f of this.fertig.values()) if (typeof f.url === 'string' && f.url.startsWith('blob:')) URL.revokeObjectURL(f.url);
    this.fertig.clear();
  }

  schicke(id, o) { this.room.sendTo(id, { g: this.gameId, ...o }); }

  // Galerie auf diesem Handy, neueste zuerst.
  async eigene() { return (await this.db.alle()).sort((a, b) => b.ts - a.ts).map((x) => ({ src: 'eigen', id: x.id, von: this.me })); }

  async hochladen(datei) {
    if ((await this.db.alle()).length >= GALERIE_MAX) throw new Error(`Mehr als ${GALERIE_MAX} Memes passen nicht. Lösch erst welche.`);
    const daten = await verkleinere(datei);
    const id = await bildId(daten);
    await this.db.setze({ id, daten, ts: Date.now() });
    return { src: 'eigen', id, von: this.me };
  }

  // Mehrere Dateien nacheinander; eine unlesbare hält die anderen nicht auf. Ergebnis ist die Meldung für den Spieler.
  async ladeHoch(dateien) {
    let n = 0;
    const fehler = [];
    for (const d of dateien) {
      try { await this.hochladen(d); n++; } catch (e) { fehler.push(e.message); }
    }
    const gut = n ? (n === 1 ? 'Dein Meme ist da.' : `${n} Memes sind da.`) : '';
    if (!fehler.length || !n) return gut || fehler[0] || '';
    return `${gut} ${fehler.length === 1 ? '1 Datei ging' : fehler.length + ' Dateien gingen'} nicht: ${fehler[0]}`;
  }

  loesche(id) { this.offen.delete(id); return this.db.loesche(id); }

  freigeben(id) { this.offen.add(id); }

  async daten(id) {
    const f = this.fertig.get(id);
    if (f) return f.daten;
    const x = await this.db.hole(id);
    return x ? x.daten : null;
  }

  // Adresse zum Anzeigen. Eigene Bilder anderer kommen über den Raum; scheitert das, wird das Versprechen verworfen.
  async url(bild) {
    const b = bildOk(bild);
    if (!b) throw new Error('Unbekanntes Bild.');
    if (b.src === 'frei') return new URL(`./bilder/${b.id}.jpg`, import.meta.url).href;
    if (b.src === 'imgflip') return b.url;
    if (this.fertig.has(b.id)) return this.fertig.get(b.id).url;
    if (this.holt.has(b.id)) return this.holt.get(b.id).versprechen;
    const h = { sammler: new Sammler(), von: b.von, seit: Date.now(), zuletzt: Date.now(), versuche: 0 };
    h.versprechen = new Promise((gut, schlecht) => { h.gut = gut; h.schlecht = schlecht; });
    h.versprechen.catch(() => {});
    this.holt.set(b.id, h);
    const x = await this.db.hole(b.id);
    if (x) this.lege(b.id, x.daten);
    return h.versprechen;
  }

  lege(id, daten) {
    if (!this.fertig.has(id)) this.fertig.set(id, { daten, url: this.erzeugeUrl(new Blob([daten], { type: 'image/jpeg' })) });
    const h = this.holt.get(id);
    this.holt.delete(id);
    if (h) h.gut(this.fertig.get(id).url);
  }

  // Der Besitzer schickt sein gewähltes Bild einmal an alle; wem etwas fehlt, der fragt nach.
  async teilen(bild) {
    if (bild.src !== 'eigen' || this.sendet.has(bild.id)) return;
    this.sendet.add(bild.id);
    const daten = await this.daten(bild.id);
    if (!daten) { this.sendet.delete(bild.id); return; }
    this.freigeben(bild.id);
    await this.sende(bild.id, daten, null, null);
  }

  async sende(id, daten, nur, an) {
    const teile = zerlege(daten);
    for (let i = 0; i < teile.length && !this.zuGemacht; i++) {
      if (nur && !nur.includes(i)) continue;
      const o = { g: this.gameId, m: 'teil', id, i, n: teile.length, t: teile[i] };
      if (an) this.room.sendTo(an, o); else this.room.sendGame(o);
      if (this.z.abstand) await new Promise((r) => setTimeout(r, this.z.abstand));
    }
  }

  empfange({ from, data: d, priv }) {
    if (this.zuGemacht || !d || typeof d !== 'object' || d.g !== this.gameId || from === this.me || !this.ids.has(from)) return;
    if (d.m === 'teil') this.nimmTeil(d);
    else if (d.m === 'will' && priv && typeof d.id === 'string') this.gib(from, d);
    else if (d.m === 'zeigher' && priv) this.biete(from);
    else if (d.m === 'habe' && priv && this.beitraege && Array.isArray(d.ids)) this.beitraege.set(from, d.ids.slice(0, BEITRAG_MAX).map((id) => bildOk({ src: 'eigen', id, von: from })).filter(Boolean));
  }

  // Kennungen einiger eigener Memes, nur für den, der gerade aussucht.
  async biete(an) {
    if (!this.waehlt(an) || !this.teilt()) return;
    const ids = (await this.eigene()).map((b) => b.id).sort(() => Math.random() - .5).slice(0, BEITRAG_MAX);
    ids.forEach((id) => this.freigeben(id));
    this.schicke(an, { m: 'habe', ids });
  }

  async nimmTeil(d) {
    const h = this.holt.get(d.id);
    if (!h) return;
    const vorher = h.sammler.neu;
    h.sammler.nimm(d.i, d.n, d.t);
    if (h.sammler.neu > vorher) h.zuletzt = Date.now();
    const fehlt = h.sammler.fehlt();
    if (!fehlt || fehlt.length) return;
    const daten = h.sammler.daten();
    h.sammler = new Sammler(); // stimmt etwas nicht, wird alles neu geholt
    if (!daten || !jpegOk(daten) || (await bildId(daten)) !== d.id) return;
    this.freigeben(d.id);
    this.lege(d.id, daten);
  }

  async gib(an, d) {
    const wer = an + ' ' + d.id;
    if (!this.offen.has(d.id) || Date.now() - (this.gab.get(wer) || 0) < this.z.nachfassen * .6) return;
    this.gab.set(wer, Date.now());
    const daten = await this.daten(d.id);
    if (!daten) return;
    const nur = Array.isArray(d.fehlt) ? d.fehlt.filter(Number.isInteger).slice(0, STUECKE_MAX) : null;
    this.sende(d.id, daten, nur, an);
  }

  takt() {
    const jetzt = Date.now();
    for (const [id, h] of this.holt) {
      if (jetzt - h.seit > this.z.aufgeben) { this.holt.delete(id); h.schlecht(new Error('Das Bild kam nicht an.')); continue; }
      // Vorschau sofort erbitten, danach nur nachfassen, wenn eine Weile nichts Neues kam.
      if (jetzt - h.zuletzt < this.z.nachfassen * (h.versuche ? 1 : .2)) continue;
      h.zuletzt = jetzt;
      const andere = this.roster.map((p) => p.id).filter((x) => x !== this.me && x !== h.von && this.room.isOnline(x));
      const ziel = (h.versuche % 3 < 2 && this.ids.has(h.von) && h.von !== this.me) || !andere.length ? h.von : andere[Math.floor(Math.random() * andere.length)];
      h.versuche++;
      this.schicke(ziel, { m: 'will', id, fehlt: h.sammler.fehlt() });
    }
  }

  // Memes der anderen, die in dieser Runde vorgeschlagen werden können.
  async fremde(ms = 1200) {
    this.beitraege = new Map();
    const da = this.roster.filter((p) => p.id !== this.me && !p.bot && this.room.isOnline(p.id));
    for (const p of da) this.schicke(p.id, { m: 'zeigher' });
    const ende = Date.now() + ms;
    while (!this.zuGemacht && Date.now() < ende && this.beitraege.size < da.length) await new Promise((r) => setTimeout(r, 15));
    return [...this.beitraege.values()].flat();
  }
}
