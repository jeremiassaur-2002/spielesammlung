import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { zerlege, Sammler, jpegMasse, bildId, Bilder, vorschlaege, imgflipListe, teilSchalter } from '../src/meme/bilder.js';
import { FREI } from '../src/meme/frei.js';

const warte = (ms) => new Promise((r) => setTimeout(r, ms));
// Kleinstes glaubwürdiges JPEG: Kopf mit Maßen, dann Füllbytes.
function jpeg(b = 800, h = 600, groesse = 30000, fuell = 7) {
  const kopf = [0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, b >> 8, b & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xda, 0, 2];
  const u = new Uint8Array(groesse).fill(fuell);
  u.set(kopf);
  u.set([0xff, 0xd9], groesse - 2);
  return u;
}

test('zerlegen und sammeln: beliebige Reihenfolge, doppelt, Müll', () => {
  const daten = jpeg(800, 600, 50000);
  const teile = zerlege(daten);
  assert.ok(teile.length > 3 && teile.every((t) => t.length <= 12000));
  const s = new Sammler();
  assert.deepEqual(s.fehlt(), null, 'noch nichts bekannt');
  const folge = teile.map((_, i) => i).reverse();
  for (const i of folge) { s.nimm(i, teile.length, teile[i]); s.nimm(i, teile.length, teile[i]); }
  s.nimm(-1, teile.length, 'x'); s.nimm(99, teile.length, 'x'); s.nimm(0, teile.length + 1, 'x'); s.nimm(1.5, teile.length, 'x');
  assert.deepEqual(s.fehlt(), []);
  assert.deepEqual(s.daten(), daten);
});

test('Sammler: Obergrenze für Stückzahl und Stückgröße, kaputte Zeichen ergeben null', () => {
  const s = new Sammler();
  s.nimm(0, 1000, 'AAAA');
  assert.equal(s.fehlt(), null);
  s.nimm(0, 2, 'A'.repeat(20000));
  assert.equal(s.fehlt(), null);
  s.nimm(0, 1, '$$$');
  assert.equal(s.daten(), null);
});

test('jpegMasse: liest Breite und Höhe, lehnt anderes ab', () => {
  assert.deepEqual(jpegMasse(jpeg(1000, 420)), { b: 1000, h: 420 });
  assert.equal(jpegMasse(new TextEncoder().encode('<svg onload=alert(1)>')), null);
  assert.equal(jpegMasse(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), null);
  assert.equal(jpegMasse(new Uint8Array(0)), null);
  assert.equal(jpegMasse(jpeg(0, 10)), null);
});

const Z = { nachfassen: 25, abstand: 0, aufgeben: 1500 };
function netz(ids, verlust = 0, verfaelscht = null) {
  const h = new Map(ids.map((id) => [id, new Set()]));
  const gesendet = [];
  const zu = (von, an, data, priv) => {
    if (Math.random() < verlust) return;
    const d = JSON.parse(JSON.stringify(verfaelscht ? verfaelscht(von, data) : data));
    setTimeout(() => { for (const f of h.get(an) || []) f({ from: von, data: d, priv }); }, Math.random() * 4);
  };
  return { gesendet, raum: (id) => ({
    deviceId: id, isOnline: () => true,
    sendGame: (d) => { gesendet.push([id, null, d]); for (const z of ids) if (z !== id) zu(id, z, d, false); },
    sendTo: (z, d) => { gesendet.push([id, z, d]); zu(id, z, d, true); },
    on: (ev, f) => { h.get(id).add(f); return () => h.get(id).delete(f); },
  }) };
}
const speicher = (liste = []) => { const m = new Map(liste.map((x) => [x.id, x])); return { alle: async () => [...m.values()], hole: async (id) => m.get(id), setze: async (x) => { m.set(x.id, x); }, loesche: async (id) => { m.delete(id); } }; };
// Offene Geräte halten sonst den Testlauf fest, wenn ein Test scheitert.
const offen = [];
test.afterEach(() => { for (const g of offen.splice(0)) g.close(); });
const geraet = (n, id, db = speicher(), extra = {}) => { const g = new Bilder({ room: n.raum(id), me: id, gameId: 's', roster: ['a', 'b', 'c'].map((x) => ({ id: x })), db, zeiten: Z, erzeugeUrl: (blob) => blob, ...extra }); offen.push(g); return g; };
const inhalt = async (blob) => new Uint8Array(await blob.arrayBuffer());

test('ein eigenes Bild kommt trotz Verlust bei allen unverändert an', async () => {
  const daten = jpeg(800, 600, 60000);
  const id = await bildId(daten);
  const n = netz(['a', 'b', 'c'], 0.3);
  const [a, b, c] = [geraet(n, 'a', speicher([{ id, daten, ts: 1 }])), geraet(n, 'b'), geraet(n, 'c')];
  const bild = { src: 'eigen', id, von: 'a' };
  const warten = Promise.all([b.url(bild), c.url(bild)]);
  await a.teilen(bild);
  const [x, y] = await warten;
  assert.deepEqual(await inhalt(x), daten);
  assert.deepEqual(await inhalt(y), daten);
  assert.equal(x.type, 'image/jpeg');
  assert.deepEqual(await inhalt(await a.url(bild)), daten, 'der Besitzer nimmt sein eigenes');
  for (const g of [a, b, c]) g.close();
});

test('fällt der Besitzer aus, liefert ein anderer, der das Bild schon hat', async () => {
  const daten = jpeg(640, 480, 40000);
  const id = await bildId(daten);
  const n = netz(['b', 'c']);
  const b = geraet(n, 'b', speicher([{ id, daten, ts: 1 }]));
  b.freigeben(id);
  const c = geraet(n, 'c');
  assert.deepEqual(await inhalt(await c.url({ src: 'eigen', id, von: 'a' })), daten);
  b.close(); c.close();
});

test('untergeschobener Inhalt fällt an der Prüfsumme auf', async () => {
  const daten = jpeg(640, 480, 30000);
  const id = await bildId(daten);
  let boese = true;
  const n = netz(['a', 'b'], 0, (von, d) => (boese && von === 'a' && d.m === 'teil' && d.i === 1 ? { ...d, t: 'QUJD' + d.t.slice(4) } : d));
  const a = geraet(n, 'a', speicher([{ id, daten, ts: 1 }]));
  a.freigeben(id);
  const b = geraet(n, 'b');
  const p = b.url({ src: 'eigen', id, von: 'a' });
  let da = false;
  p.then(() => { da = true; });
  await warte(150);
  assert.equal(da, false);
  boese = false;
  assert.deepEqual(await inhalt(await p), daten);
  a.close(); b.close();
});

test('riesige Maße werden auch mit richtiger Prüfsumme abgelehnt, und es gibt ein Ende', async () => {
  const daten = jpeg(30000, 30000, 30000);
  const id = await bildId(daten);
  const n = netz(['a', 'b']);
  const a = geraet(n, 'a', speicher([{ id, daten, ts: 1 }]));
  a.freigeben(id);
  const b = geraet(n, 'b');
  await assert.rejects(b.url({ src: 'eigen', id, von: 'a' }), /Bild/);
  a.close(); b.close();
});

test('beitragen: wer das Bild wählt, erfährt von den anderen nur Kennungen, höchstens 12 je Handy', async () => {
  const viele = [];
  for (let i = 0; i < 20; i++) { const daten = jpeg(100, 100, 300, i); viele.push({ id: await bildId(daten), daten, ts: i }); }
  const n = netz(['a', 'b', 'c']);
  const [a, b, c] = [geraet(n, 'a', speicher(viele)), geraet(n, 'b', speicher(viele.slice(0, 2))), geraet(n, 'c')];
  const pool = await c.fremde(60);
  assert.equal(pool.filter((x) => x.von === 'a').length, 12);
  assert.equal(pool.filter((x) => x.von === 'b').length, 2);
  assert.ok(pool.every((x) => x.src === 'eigen' && /^[0-9a-f]{32}$/.test(x.id)));
  assert.ok(n.gesendet.filter(([von]) => von !== 'c').every(([, an, d]) => an === 'c' && d.m === 'habe'));
  for (const g of [a, b, c]) g.close();
});

test('Schutz der eigenen Galerie: Fremde bekommen nur, was vorgeschlagen oder gezeigt wird', async () => {
  const daten = jpeg(640, 480, 30000);
  const id = await bildId(daten);
  const n = netz(['a', 'b', 'c']);
  let waehlt = 'b';
  let teilt = true;
  const a = geraet(n, 'a', speicher([{ id, daten, ts: 1 }]), { waehlt: (x) => x === waehlt, teilt: () => teilt });
  const c = geraet(n, 'c');
  assert.deepEqual(await c.fremde(40), [], 'c sucht gerade kein Bild aus');
  await assert.rejects(c.url({ src: 'eigen', id, von: 'a' }), /Bild/, 'nie angeboten: auch mit Kennung nicht zu holen');
  assert.ok(!n.gesendet.some(([von]) => von === 'a'));
  waehlt = 'c';
  teilt = false;
  assert.deepEqual(await c.fremde(40), [], 'Vorschlagen ausgeschaltet');
  teilt = true;
  assert.equal((await c.fremde(200)).length, 1);
  assert.deepEqual(await inhalt(await c.url({ src: 'eigen', id, von: 'a' })), daten);
  a.close(); c.close();
});

test('wer ein Bild ständig neu verlangt, bekommt es nicht ständig neu geschickt', async () => {
  const daten = jpeg(640, 480, 30000);
  const id = await bildId(daten);
  const n = netz(['a', 'b']);
  const a = geraet(n, 'a', speicher([{ id, daten, ts: 1 }]));
  a.freigeben(id);
  for (let i = 0; i < 30; i++) n.raum('b').sendTo('a', { g: 's', m: 'will', id, fehlt: null });
  await warte(30);
  assert.ok(n.gesendet.filter(([von, , d]) => von === 'a' && d.m === 'teil').length <= 3 * zerlege(daten).length);
  a.close();
});

test('Vorschläge: alle Quellen gemischt, eigene zuerst, Gespieltes erst wenn nichts anderes bleibt', () => {
  const rnd = (() => { let x = 5; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; })();
  const q = (src, n) => Array.from({ length: n }, (_, i) => ({ src, id: src + i }));
  const quellen = { eigen: q('eigen', 3), frei: q('frei', 5), imgflip: q('imgflip', 5) };
  const v = vorschlaege(quellen, [], 4, rnd);
  assert.equal(v.length, 4);
  assert.deepEqual(new Set(v.map((b) => b.src)), new Set(['eigen', 'frei', 'imgflip']));
  assert.equal(v.filter((b) => b.src === 'eigen').length, 2);
  assert.equal(new Set(v.map((b) => b.id)).size, 4);
  const gespielt = quellen.frei.slice(0, 4).map((b) => 'frei:' + b.id);
  const w = vorschlaege({ eigen: [], frei: quellen.frei, imgflip: [] }, gespielt, 4, rnd);
  assert.equal(w.length, 4);
  assert.equal(w[0].id, 'frei4');
  assert.deepEqual(vorschlaege({ eigen: [], frei: [], imgflip: [] }, [], 4, rnd), []);
});

test('Imgflip: Liste wird geprüft, Fehler ergibt eine leere Liste', async () => {
  const gut = { id: '1', name: 'Drake', url: 'https://i.imgflip.com/30b1gx.jpg', width: 1, height: 1 };
  const antwort = (x, ok = true) => async () => ({ ok, json: async () => x });
  assert.deepEqual(await imgflipListe(antwort({ data: { memes: [gut, { ...gut, url: 'https://boese.de/x.jpg' }, null] } })), [{ src: 'imgflip', id: '1', url: gut.url, name: 'Drake' }]);
  assert.deepEqual(await imgflipListe(antwort({}, false)), []);
  assert.deepEqual(await imgflipListe(antwort({ data: 5 })), []);
  assert.deepEqual(await imgflipListe(async () => { throw new Error('weg'); }), []);
});

test('freie Bilder: Datei liegt vor, klein genug, JPEG, gemeinfrei oder CC0 mit Quelle, ohne Metadaten', () => {
  assert.ok(FREI.length >= 40, `nur ${FREI.length}`);
  assert.equal(new Set(FREI.map((f) => f.id)).size, FREI.length);
  const ordner = new URL('../src/meme/bilder/', import.meta.url);
  for (const f of FREI) {
    assert.match(f.id, /^[\w-]{1,40}$/);
    const url = new URL(f.id + '.jpg', ordner);
    assert.ok(existsSync(url), f.id);
    const u = new Uint8Array(readFileSync(url));
    assert.ok(u.length < 130000, `${f.id}: ${u.length}`);
    const m = jpegMasse(u);
    assert.ok(m && Math.max(m.b, m.h) <= 1000, f.id);
    assert.ok(!Buffer.from(u.subarray(0, 4000)).includes('Exif'), f.id + ' hat Metadaten');
    assert.match(f.lizenz, /^(gemeinfrei|CC0)/);
    assert.match(f.quelle, /^https:\/\/(commons\.wikimedia\.org\/wiki\/File:|www\.metmuseum\.org\/art\/collection\/search\/\d+|n2t\.net\/ark:)/);
    assert.ok(f.titel && f.urheber);
  }
  assert.equal(readdirSync(ordner).filter((d) => d.endsWith('.jpg')).length, FREI.length, 'keine überzähligen Dateien');
});

test('das gezeigte Bild geht nur einmal an alle, auch wenn die Anzeige oft neu zeichnet', async () => {
  const daten = jpeg(640, 480, 60000);
  const id = await bildId(daten);
  const n = netz(['a', 'b', 'c']);
  const a = geraet(n, 'a', speicher([{ id, daten, ts: 1 }]));
  const bild = { src: 'eigen', id, von: 'a' };
  for (let i = 0; i < 6; i++) { await a.teilen(bild); await warte(30); }
  assert.equal(n.gesendet.filter(([, an, d]) => an === null && d.m === 'teil').length, zerlege(daten).length);
  const b = geraet(n, 'b'); // kommt erst jetzt dazu und fragt nach
  assert.deepEqual(await inhalt(await b.url(bild)), daten);
});

test('scheitert das Senden einmal, darf es noch einmal versucht werden', async () => {
  const daten = jpeg(640, 480, 20000);
  const id = await bildId(daten);
  const n = netz(['a', 'b', 'c']);
  let da = false;
  const db = speicher([{ id, daten, ts: 1 }]);
  const a = geraet(n, 'a', { ...db, hole: async (x) => (da ? db.hole(x) : undefined) });
  await a.teilen({ src: 'eigen', id, von: 'a' });
  da = true;
  await a.teilen({ src: 'eigen', id, von: 'a' });
  assert.equal(n.gesendet.filter(([, , d]) => d.m === 'teil').length, zerlege(daten).length);
});

test('eigene Memes werden erst vorgeschlagen, wenn man es für diesen Raum einschaltet', () => {
  const m = new Map();
  const ablage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const freunde = teilSchalter('FREUNDE', ablage);
  assert.equal(freunde.lesen(), false);
  freunde.setzen(true);
  assert.equal(teilSchalter('FREUNDE', ablage).lesen(), true, 'gilt auch nach dem Neuladen');
  assert.equal(teilSchalter('ARBEIT', ablage).lesen(), false, 'andere Runde: wieder aus');
  freunde.setzen(false);
  assert.equal(freunde.lesen(), false);
  const gesperrt = teilSchalter('X', { getItem() { throw new Error('gesperrt'); }, setItem() { throw new Error('gesperrt'); } });
  gesperrt.setzen(true);
  assert.equal(gesperrt.lesen(), true, 'ohne Speicher gilt es bis zum Schließen');
});

test('mehrere Dateien: Eine unlesbare hält die anderen nicht auf', async () => {
  const n = netz(['a', 'b']);
  const a = geraet(n, 'a');
  const da = [];
  a.hochladen = async (d) => { if (d === 'kaputt') throw new Error('Dieses Bild geht nicht.'); da.push(d); };
  assert.equal(await a.ladeHoch(['kaputt', 'x', 'y']), '2 Memes sind da. 1 Datei ging nicht: Dieses Bild geht nicht.');
  assert.deepEqual(da, ['x', 'y']);
  assert.equal(await a.ladeHoch(['kaputt']), 'Dieses Bild geht nicht.');
  assert.equal(await a.ladeHoch(['z']), 'Dein Meme ist da.');
  assert.equal(await a.ladeHoch([]), '');
});
