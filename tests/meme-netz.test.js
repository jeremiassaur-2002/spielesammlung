import test from 'node:test';
import assert from 'node:assert/strict';
import { Runde } from '../src/meme/client.js';
import { normalize } from '../src/meme/config.js';

const offen = []; // schlägt ein Test fehl, laufen sonst seine Uhren weiter
test.afterEach(() => { for (const r of offen.splice(0)) r.close(); });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function bis(f, was, ms = 6000) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms) throw new Error('Zeit um: ' + was); await warte(5); }
}
const ZEITEN = { puls: 25, wieder: 20, aufgeben: 3000, stille: 200, melde: 80, meldeLang: 400, takt: 10, weg: 60, frag: 10 };

// Attrappe des Raums: verliert und verzögert Nachrichten, sendTo erreicht nur ein Gerät.
class Netz {
  constructor(n, verlust = 0) {
    this.verlust = verlust;
    this.ids = Array.from({ length: n }, (_, i) => 'g' + i);
    this.online = new Set(this.ids);
    this.admin = 'g0';
    this.geraete = new Map();
    this.protokoll = [];
    this.sieht = {}; // abweichende Ansicht einzelner Geräte, wer Spielleiter ist
  }
  raum(id) {
    const hoerer = new Set();
    this.geraete.set(id, hoerer);
    const zu = (ziel, data, priv) => {
      if (!this.online.has(id) || !this.online.has(ziel) || Math.random() < this.verlust) return;
      const text = JSON.stringify(data);
      const h = this.geraete.get(ziel);
      setTimeout(() => { if (this.online.has(ziel)) for (const f of h || []) f({ from: id, data: JSON.parse(text), priv }); }, Math.random() * 6);
    };
    return {
      deviceId: id,
      isOnline: (x) => x === id || this.online.has(x),
      sendGame: (data) => { this.protokoll.push({ von: id, an: null, data: JSON.parse(JSON.stringify(data)) }); for (const z of this.ids) if (z !== id) zu(z, data, false); },
      sendTo: (z, data) => { this.protokoll.push({ von: id, an: z, data: JSON.parse(JSON.stringify(data)) }); zu(z, data, true); },
      on: (ev, f) => { if (ev === 'game') hoerer.add(f); return () => hoerer.delete(f); },
    };
  }
}
function speicher() { let x = null; return { lesen: () => x && JSON.parse(x), schreiben: (o) => { x = JSON.stringify(o); }, get roh() { return x; } }; }

function tisch(n, { verlust = 0, cfg = {}, zeiten = {} } = {}) {
  const netz = new Netz(n, verlust);
  const roster = netz.ids.map((id) => ({ id, name: 'N' + id }));
  const ablagen = Object.fromEntries(netz.ids.map((id) => [id, speicher()]));
  const start = (id) => { const x = new Runde({ room: netz.raum(id), me: id, gameId: 'spiel1', roster, cfg: normalize(cfg), getHost: () => netz.sieht[id] || netz.admin, speicher: ablagen[id], zeiten: { ...ZEITEN, ...zeiten } }); offen.push(x); return x; };
  const r = Object.fromEntries(netz.ids.map((id) => [id, start(id)]));
  return { netz, r, start, ablagen, alle: () => Object.values(r), zu: () => { for (const x of Object.values(r)) x.close(); } };
}
let nr = 0;
const bild = () => ({ src: 'frei', id: 'b' + nr++ });
const gleichauf = (t, ids = t.netz.ids) => { const a = ids.map((id) => t.r[id]); return a.every((x) => x.stand && x.n === a[0].n && x.ep === a[0].ep && x.handFrisch); };

async function spieleRunde(t) {
  const { r } = t;
  const x = Object.values(r).find((y) => !y.zuGemacht);
  await bis(() => gleichauf(t) && x.stand.phase === 'bild', 'Bildphase');
  const w = x.stand.waehler;
  await r[w].tu({ t: 'bild', bild: bild() });
  await bis(() => t.alle().every((y) => y.stand.phase === 'legen' && y.handFrisch), 'legen');
  await Promise.all(t.netz.ids.filter((id) => id !== x.stand.richter).map((id) => r[id].tu({ t: 'lege', card: r[id].hand.karten[0] })));
  const ric = x.stand.richter;
  await bis(() => r[ric].stand.phase === 'lesen', 'lesen');
  while (r[ric].stand.phase === 'lesen') { const g = r[ric].stand.gezeigt.length; await r[ric].tu({ t: 'zeig' }); await bis(() => r[ric].stand.gezeigt.length > g, 'aufgedeckt'); }
  await r[ric].tu({ t: 'wahl', key: r[ric].stand.gezeigt[0].key });
  await bis(() => t.alle().every((y) => y.stand.phase === 'ergebnis'), 'ergebnis');
}

test('Start: alle haben denselben Stand, jeder seine eigene Hand', async () => {
  const t = tisch(5);
  await bis(() => gleichauf(t), 'Start');
  const karten = t.alle().flatMap((x) => x.hand.karten);
  assert.equal(karten.length, 35);
  assert.equal(new Set(karten).size, 35);
  assert.equal(t.r.g0.istLeiter, true);
  assert.equal(t.r.g1.istLeiter, false);
  assert.equal(t.r.g1.fuehrer, 'g0');
  t.zu();
});

test('ganze Partie bei 25 % Verlust', async () => {
  const t = tisch(5, { verlust: 0.25, cfg: { ziel: 3 } });
  for (let i = 0; i < 12; i++) {
    await spieleRunde(t);
    await t.r.g0.tu({ t: 'weiter' });
    await bis(() => gleichauf(t), 'weiter');
    if (t.r.g3.stand.phase === 'ende') break;
  }
  assert.equal(t.r.g3.stand.phase, 'ende');
  assert.equal(t.r.g3.stand.tafel[t.r.g3.stand.sieger[0]].length, 3);
  t.zu();
});

test('Hände gehen nur einzeln hinaus, nie an alle', async () => {
  const t = tisch(4);
  await bis(() => gleichauf(t), 'Start');
  const hand = Object.fromEntries(t.netz.ids.map((id) => [id, t.r[id].hand.karten]));
  await spieleRunde(t);
  for (const { von, an, data } of t.netz.protokoll) {
    const text = JSON.stringify(data);
    for (const id of t.netz.ids) {
      if (an === id || von === id) continue;
      for (const k of hand[id]) assert.ok(!text.includes('"' + k + '"') || (an === 'g0'), `Karte von ${id} in Nachricht von ${von} an ${an}`);
    }
  }
  t.zu();
});

test('ein doppelt ankommender Wunsch wirkt einmal, ein verbotener wird begründet abgelehnt', async () => {
  const t = tisch(4, { zeiten: { wieder: 1 } });
  await bis(() => gleichauf(t), 'Start');
  await spieleRunde(t);
  const summe = Object.values(t.r.g0.stand.punkte).reduce((a, b) => a + b, 0);
  assert.equal(summe, 1);
  const gruende = [];
  t.r.g2.on('nein', (g) => gruende.push(g));
  const x = await t.r.g2.tu({ t: 'weiter' });
  assert.equal(x.ok, false);
  assert.match(x.grund, /Spielleiter/);
  assert.deepEqual(gruende, [x.grund]);
  t.zu();
});

test('ein Spieler lädt neu und hat dieselbe Hand', async () => {
  const t = tisch(4);
  await bis(() => gleichauf(t), 'Start');
  const vorher = [...t.r.g2.hand.karten];
  t.r.g2.close();
  t.r.g2 = t.start('g2');
  await bis(() => gleichauf(t), 'wieder da');
  assert.deepEqual(t.r.g2.hand.karten, vorher);
  t.zu();
});

test('der Spielleiter lädt neu und macht mit seinem gesicherten Stand weiter', async () => {
  const t = tisch(4);
  await spieleRunde(t);
  const punkte = JSON.stringify(t.r.g1.stand.punkte);
  const h = [...t.r.g3.hand.karten];
  t.r.g0.close();
  t.r.g0 = t.start('g0');
  await bis(() => t.r.g0.istLeiter && t.r.g1.ep === 2 && gleichauf(t), 'Leiter zurück');
  assert.equal(JSON.stringify(t.r.g1.stand.punkte), punkte);
  assert.deepEqual(t.r.g3.hand.karten, h);
  assert.equal(t.r.g0.stand.phase, 'ergebnis');
  t.zu();
});

test('der Spielleiter fällt aus: der nächste übernimmt, der alte kommt als Mitspieler zurück', async () => {
  const t = tisch(5);
  await spieleRunde(t);
  await t.r.g0.tu({ t: 'weiter' });
  await bis(() => gleichauf(t) && t.r.g1.stand.phase === 'bild', 'Runde 2');
  const h = Object.fromEntries(['g1', 'g2', 'g3', 'g4'].map((id) => [id, [...t.r[id].hand.karten].sort()]));
  const punkte = { ...t.r.g1.stand.punkte };
  t.netz.online.delete('g0');
  t.netz.admin = 'g1';
  await bis(() => t.r.g1.istLeiter && gleichauf(t, ['g1', 'g2', 'g3', 'g4']), 'Übernahme');
  assert.deepEqual(t.r.g3.stand.punkte, punkte);
  for (const id of Object.keys(h)) assert.deepEqual([...t.r[id].hand.karten].sort(), h[id], id);
  assert.equal(t.r.g1.fuehrer, 'g1');
  t.netz.online.add('g0');
  t.netz.admin = 'g0'; // der Raum sieht den alten Spielleiter wieder als solchen
  await bis(() => !t.r.g0.istLeiter && gleichauf(t), 'g0 zurück');
  assert.equal(t.r.g0.fuehrer, 'g1');
  await bis(() => t.r.g1.stand.weg.length === 0, 'g0 wieder dabei');
  t.r.g3.close();
  t.r.g3 = t.start('g3'); // folgt g1, obwohl der Raum g0 als Spielleiter sieht
  await bis(() => gleichauf(t) && t.r.g3.fuehrer === 'g1', 'g3 neu geladen');
  await spieleRunde(t);
  assert.deepEqual(await t.r.g0.tu({ t: 'weiter' }), { ok: true }, 'der Spielleiter des Raums darf Weiter drücken');
  t.zu();
});

test('Übernahme wartet auf ein Handy, das den Wechsel des Spielleiters noch nicht bemerkt hat', async () => {
  const t = tisch(4);
  await bis(() => gleichauf(t), 'Start');
  const h = [...t.r.g3.hand.karten].sort();
  t.netz.sieht.g3 = 'g0';
  t.netz.online.delete('g0');
  t.netz.admin = 'g1';
  await bis(() => t.r.g1.anwaerter, 'Anwartschaft');
  await warte(150);
  assert.equal(t.r.g1.istLeiter, false, 'wartet noch auf g3');
  delete t.netz.sieht.g3;
  await bis(() => t.r.g1.istLeiter && gleichauf(t, ['g1', 'g2', 'g3']), 'Übernahme');
  assert.deepEqual([...t.r.g3.hand.karten].sort(), h);
  t.zu();
});

test('Hände bekommt nur der Spielleiter des Raums gemeldet', async () => {
  const t = tisch(4);
  await bis(() => gleichauf(t), 'Start');
  t.netz.protokoll.length = 0;
  t.netz.raum; // Spieler g3 versucht, die Hände der anderen abzufragen
  t.r.g3.room.sendTo('g1', { g: 'spiel1', m: 'melde' });
  t.r.g3.room.sendGame({ g: 'spiel1', m: 'melde' });
  await warte(60);
  assert.equal(t.netz.protokoll.filter((x) => x.data.m === 'meldung').length, 0);
  t.zu();
});

test('wer lange fehlt, hält die Runde nicht auf', async () => {
  const t = tisch(4);
  await bis(() => gleichauf(t), 'Start');
  const w = t.r.g0.stand.waehler;
  await t.r[w].tu({ t: 'bild', bild: bild() });
  await bis(() => gleichauf(t) && t.r.g0.stand.phase === 'legen', 'legen');
  const leger = t.netz.ids.filter((id) => id !== t.r.g0.stand.richter);
  const fehlt = leger.find((id) => id !== 'g0');
  t.netz.online.delete(fehlt);
  for (const id of leger) if (id !== fehlt) await t.r[id].tu({ t: 'lege', card: t.r[id].hand.karten[0] });
  await bis(() => t.r.g0.stand.phase === 'lesen', 'ohne den Fehlenden');
  assert.deepEqual(t.r.g0.stand.weg, [fehlt]);
  t.netz.online.add(fehlt);
  await bis(() => t.r.g0.stand.weg.length === 0, 'zurück');
  t.zu();
});

test('Legezeit: nach Ablauf geht es ohne die Säumigen weiter', async () => {
  const t = tisch(4, { cfg: { zeit: 60 }, zeiten: { sekunde: 2, gnade: 5 } });
  await bis(() => gleichauf(t), 'Start');
  const w = t.r.g0.stand.waehler;
  await t.r[w].tu({ t: 'bild', bild: bild() });
  await bis(() => gleichauf(t) && t.r.g0.stand.phase === 'legen', 'legen');
  const a = t.netz.ids.find((id) => id !== w);
  assert.ok(t.r[a].endet > Date.now() && t.r[a].endet < Date.now() + 200);
  await t.r[a].tu({ t: 'lege', card: t.r[a].hand.karten[0] });
  await bis(() => t.r[a].stand.phase === 'lesen', 'Zeit um', 1000);
  assert.equal(t.r[a].stand.anzahl, 1);
  t.zu();
});

test('ohne Verbindung zum Spielleiter meldet sich der Wunsch irgendwann ab', async () => {
  const t = tisch(3, { zeiten: { aufgeben: 80, stille: 5000 } });
  await bis(() => gleichauf(t), 'Start');
  t.netz.online.delete('g0');
  const x = await t.r.g1.tu({ t: 'zeig' });
  assert.equal(x.ok, false);
  assert.match(x.grund, /Verbindung/);
  t.zu();
});

test('fremde Partie, Müll und fremde Absender werden ignoriert', async () => {
  const t = tisch(3);
  await bis(() => gleichauf(t), 'Start');
  const n = t.r.g1.n;
  for (const d of [null, 5, {}, { g: 'andere', m: 'stand', ep: 9, h: 'g2', n: 9, s: {} }, { g: 'spiel1', m: 'stand' }, { g: 'spiel1', m: 'stand', ep: 9, h: 'g0', n: 9, s: {} }, { g: 'spiel1', m: 'hand', hand: { karten: ['x'] } }]) t.r.g2.room.sendGame(d);
  await warte(60);
  assert.equal(t.r.g1.n, n);
  assert.equal(t.r.g1.fuehrer, 'g0');
  assert.ok(!t.r.g1.hand.karten.includes('x'));
  t.zu();
});

// Ein Mitspieler (g2) gibt sich dauernd als Führender aus, mit hoher Amtszeit und erfundenen Punkten.
function faelscher(t) {
  const luege = () => {
    const s = { ...JSON.parse(JSON.stringify(t.r.g2.stand)), runde: 77, punkte: { g0: 0, g1: 0, g2: 4, g3: 0 } };
    const ep = Math.max(...t.alle().map((x) => x.ep)) + 40;
    for (const m of ['stand', 'puls']) t.r.g2.room.sendGame({ g: 'spiel1', m, ep, h: 'g2', n: 9999, s, hv: {}, rest: null });
    for (const id of ['g0', 'g1', 'g3']) t.r.g2.room.sendTo(id, { g: 'spiel1', m: 'meldung', ep, h: 'g2', n: 9999, s, hand: null });
    for (const id of ['g0', 'g1', 'g3']) t.r.g2.room.sendTo(id, { g: 'spiel1', m: 'folge', ep, h: 'g2' });
  };
  const uhr = setInterval(luege, 25);
  offen.push({ close: () => clearInterval(uhr) });
  return () => clearInterval(uhr);
}

test('wer sich als Führender ausgibt, bringt die Partie nicht aus dem Tritt', async () => {
  const t = tisch(4);
  await spieleRunde(t);
  const punkte = JSON.stringify(t.r.g1.stand.punkte);
  const karten = [...t.r.g3.hand.karten];
  const halt = faelscher(t);
  for (let i = 0; i < 60; i++) { await warte(10); for (const id of ['g0', 'g1', 'g3']) assert.equal(t.r[id].stand.runde, 1, id); }
  halt();
  await bis(() => t.r.g0.istLeiter && gleichauf(t), 'wieder ruhig');
  assert.equal(t.r.g1.fuehrer, 'g0');
  assert.equal(JSON.stringify(t.r.g1.stand.punkte), punkte);
  assert.deepEqual(t.r.g3.hand.karten, karten);
  assert.deepEqual(await t.r.g0.tu({ t: 'weiter' }), { ok: true });
  await bis(() => gleichauf(t) && t.r.g3.stand.runde === 2, 'Runde 2');
  t.zu();
});

test('auch beim Wechsel und beim Neuladen des Spielleiters setzt sich der Fälscher nicht durch', async () => {
  const t = tisch(4);
  await spieleRunde(t);
  const punkte = JSON.stringify(t.r.g1.stand.punkte);
  let halt = faelscher(t);
  t.r.g0.close();
  t.r.g0 = t.start('g0');
  await bis(() => t.r.g0.istLeiter, 'g0 führt nach dem Neuladen weiter');
  assert.equal(JSON.stringify(t.r.g0.stand.punkte), punkte);
  await warte(200);
  halt();
  await bis(() => t.r.g0.istLeiter && gleichauf(t), 'ruhig nach Neuladen');
  assert.equal(JSON.stringify(t.r.g3.stand.punkte), punkte);
  halt = faelscher(t);
  t.netz.online.delete('g0');
  t.netz.admin = 'g1';
  await bis(() => t.r.g1.istLeiter && t.r.g3.fuehrer === 'g1', 'g1 übernimmt');
  halt();
  await bis(() => gleichauf(t, ['g1', 'g2', 'g3']), 'ruhig nach Übernahme');
  assert.equal(JSON.stringify(t.r.g3.stand.punkte), punkte);
  assert.equal(t.r.g3.stand.runde, 1);
  t.zu();
});

test('ein eben angetretener Spielleiter gibt nicht ab, nur weil ihn noch keiner kennt', async () => {
  const t = tisch(4);
  await spieleRunde(t);
  t.netz.online.delete('g0');
  t.netz.admin = 'g1';
  await bis(() => t.r.g1.istLeiter, 'g1 tritt an');
  const { g1 } = t.r; const ep = g1.ep + 40;
  // Der Fälscher stimmt für sich selbst, der andere folgt noch dem alten Spielleiter.
  g1.empfange({ from: 'g2', data: { g: 'spiel1', m: 'puls', ep, h: 'g2', n: 9999 }, priv: false });
  g1.empfange({ from: 'g2', data: { g: 'spiel1', m: 'folge', ep, h: 'g2' }, priv: true });
  g1.empfange({ from: 'g3', data: { g: 'spiel1', m: 'folge', ep: 1, h: 'g0' }, priv: true });
  if (g1.zweifel) g1.klaere();
  assert.equal(g1.fuehrer, 'g1');
  assert.ok(g1.istLeiter);
  await bis(() => gleichauf(t, ['g1', 'g2', 'g3']), 'alle bei g1');
  t.zu();
});

test('lädt ein Mitspieler neu, während der Fälscher sendet, folgt er am Ende dem echten Spielleiter', async () => {
  const t = tisch(5);
  await spieleRunde(t);
  const halt = faelscher(t);
  t.r.g3.close();
  t.r.g3 = t.start('g3');
  await warte(300);
  halt();
  await bis(() => t.r.g0.istLeiter && gleichauf(t), 'alle bei g0');
  assert.equal(t.r.g3.stand.runde, 1);
  t.zu();
});
