// Funklöcher und gesperrte Handys: echte RoomClients an einem Broker im Speicher, Zeit zehnfach gerafft.
// Anders als in meme-netz.test.js sieht hier ein abgeschnittenes Handy die anderen als abwesend und sich selbst als Spielleiter.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { RoomClient } from '../src/room.js';
import { Runde, ZEITEN, spielleiter } from '../src/meme/client.js';
import { normalize } from '../src/meme/config.js';

const F = 1 / 10;
const Z = Object.fromEntries(Object.entries(ZEITEN).map(([k, v]) => [k, v * F]));
const warte = (ms) => new Promise((r) => setTimeout(r, ms * F)); // Angabe in echter Zeit
async function bis(f, was, ms = 60000) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms * F) throw new Error('Zeit um: ' + was); await new Promise((r) => setTimeout(r, 5)); }
}
const passt = (muster, t) => { const a = muster.split('/'); const b = t.split('/'); return a.length === b.length && a.every((x, i) => x === '+' || x === b[i]); };

class Broker {
  constructor() { this.verbunden = new Set(); this.bleibt = new Map(); this.aus = new Set(); }
  lib(geraet) {
    return { connect: (_url, o) => {
      const hoerer = {};
      const c = {
        geraet, abos: new Set(), connected: false, ended: false, schlange: [],
        on(e, f) { (hoerer[e] ||= []).push(f); },
        melde(e, ...a) { for (const f of hoerer[e] || []) f(...a); },
        subscribe: (t) => { c.abos.add(t); for (const [k, v] of this.bleibt) if (passt(t, k)) setTimeout(() => c.connected && c.melde('message', k, v), 2); },
        publish: (t, p, opt = {}) => { if (c.ended) return; if (c.connected) this.verteile(t, p, opt.retain); else c.schlange.push([t, p, opt.retain]); },
        an: () => { if (c.ended || c.connected) return; c.connected = true; c.melde('connect'); for (const x of c.schlange.splice(0)) this.verteile(...x); },
        ab: () => { c.connected = false; if (o.will) this.verteile(o.will.topic, o.will.payload, false); c.melde('close'); },
        end: () => { if (c.connected && o.will) this.verteile(o.will.topic, o.will.payload, false); c.ended = true; c.connected = false; this.verbunden.delete(c); },
      };
      this.verbunden.add(c);
      setTimeout(() => { if (!this.aus.has(geraet)) c.an(); }, 3);
      return c;
    } };
  }
  verteile(t, p, bleibt) {
    if (bleibt) { if (p) this.bleibt.set(t, p); else this.bleibt.delete(t); }
    for (const c of this.verbunden) if (c.connected && [...c.abos].some((a) => passt(a, t))) setTimeout(() => c.connected && c.melde('message', t, p), 2 + Math.random() * 3);
  }
  weg(...ids) { for (const id of ids) { this.aus.add(id); for (const c of this.verbunden) if (c.geraet === id && c.connected) c.ab(); } }
  da(...ids) { for (const id of ids) { this.aus.delete(id); for (const c of this.verbunden) if (c.geraet === id) c.an(); } }
}

class Handy {
  constructor(broker, id, joinTs) {
    const m = new Map();
    Object.assign(this, { broker, id, joinTs, nein: [], speicher: { get: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), set: (k, v) => m.set(k, JSON.stringify(v)) } });
  }
  async an() {
    this.room = new RoomClient({ code: 'TEST7', deviceId: this.id, name: this.id, brokers: ['ws://x'], mqttLib: this.broker.lib(this.id), store: this.speicher, joinTs: this.joinTs, hbMs: 4000 * F, offlineMs: 12000 * F, syncDelayMs: 1500 * F, settleMs: 10000 * F, game: this.joinTs === 1000 ? 'meme' : null });
    this.room.rules.meme = { normalize };
    this.room.on('update', () => this.schau());
    await this.room.connect();
  }
  schau() {
    const p = this.room.match;
    if (!p || p.game !== 'meme' || p.mySeat === null) { this.runde?.close(); this.runde = null; return; }
    if (this.runde) return;
    const { room } = this;
    this.host = () => spielleiter(room, p.roster, p.host);
    this.runde = new Runde({ room, me: this.id, gameId: p.gameId, roster: p.roster, cfg: normalize(p.cfg), getHost: this.host, speicher: { lesen: () => room.loadMatch(), schreiben: (x) => room.saveMatch(x) }, zeiten: Z });
    this.runde.on('nein', (g) => this.nein.push(g));
  }
  aus() { this.runde?.close(); this.runde = null; this.room.close(); }
  async neuLaden() { this.aus(); await this.an(); }
  get s() { return this.runde?.stand; }
  get karten() { return [...this.runde.hand.karten].sort(); }
}

const gleich = (H) => H.every((h) => h.s && h.runde.handFrisch && ['ep', 'h', 'n'].every((k) => h.runde[k] === H[0].runde[k])) && H.filter((h) => h.runde.istLeiter).length === 1;
async function neueGruppe(offen, n, { start = true, cfg = {} } = {}) {
  const broker = new Broker();
  const H = Array.from({ length: n }, (_, i) => new Handy(broker, 'g' + i, 1000 + i));
  const g = { broker, H, M: Object.fromEntries(H.map((h) => [h.id, h])), zu: () => H.forEach((h) => h.aus()) };
  offen.push(g);
  for (const h of H) await h.an();
  await bis(() => H.every((h) => h.room.lobby.length === n && h.room.lobby.every((e) => e.online) && h.room.adminId === 'g0'), 'Warteraum');
  if (start) await beginne(H, H[0], cfg);
  return g;
}
async function beginne(H, wer, cfg = {}) {
  wer.room.setGame('meme');
  wer.room.setGameCfg('meme', normalize(cfg));
  assert.equal(wer.room.startGame(), true, wer.room.startProblem);
  await bis(() => gleich(H), 'Start');
}
let nr = 0;
async function legephase(H) {
  await bis(() => gleich(H) && H[0].s.phase === 'bild', 'Bildphase');
  const w = H[0].s.waehler;
  await H.find((h) => h.id === w).runde.tu({ t: 'bild', bild: { src: 'frei', id: 'b' + nr++ } });
  await bis(() => gleich(H) && H[0].s.phase === 'legen', 'Legephase');
  return H.filter((h) => h.id !== H[0].s.richter);
}
async function runde(H) {
  for (const h of await legephase(H)) await h.runde.tu({ t: 'lege', card: h.runde.hand.karten[0] });
  await bis(() => gleich(H) && H[0].s.phase === 'lesen', 'Vorlesen');
  const r = H.find((h) => h.id === H[0].s.richter);
  while (r.s.phase === 'lesen') { const k = r.s.gezeigt.length; await r.runde.tu({ t: 'zeig' }); await bis(() => r.s.gezeigt.length > k, 'aufgedeckt'); }
  await r.runde.tu({ t: 'wahl', key: r.s.gezeigt[0].key });
  await bis(() => gleich(H) && H[0].s.phase === 'ergebnis', 'Ergebnis');
}
const zweite = async (g) => { await runde(g.H); assert.deepEqual(await g.H[0].runde.tu({ t: 'weiter' }), { ok: true }); await bis(() => gleich(g.H) && g.H[0].s.phase === 'bild' && g.H[0].s.runde === 2, 'Runde 2'); };
const merke = (H) => ({ punkte: H[0].s.punkte, karten: Object.fromEntries(H.map((h) => [h.id, h.karten])) });
function unveraendert(H, vorher, ids = H.map((h) => h.id)) {
  for (const h of H) assert.deepEqual(h.s.punkte, vorher.punkte, h.id);
  for (const h of H) if (ids.includes(h.id)) assert.deepEqual(h.karten, vorher.karten[h.id], 'Karten von ' + h.id);
}
const fall = (name, f) => test(name, { timeout: 40000 }, async () => {
  const offen = [];
  try { await f((n, o) => neueGruppe(offen, n, o)); } finally { for (const g of offen) g.zu(); }
});

describe('Funklöcher', { concurrency: 4 }, () => {
  fall('wer im Funkloch eine Karte legt, legt sie wirklich, sobald das Netz wieder da ist', async (gruppe) => {
    const g = await gruppe(4);
    const x = (await legephase(g.H)).find((h) => h.id !== 'g0');
    g.broker.weg(x.id);
    await warte(14000);
    const karte = x.runde.hand.karten[0];
    let antwort = null;
    x.runde.tu({ t: 'lege', card: karte }).then((r) => { antwort = r; });
    await warte(1500);
    assert.equal(antwort, null, 'noch keine Zusage ohne Netz');
    assert.equal(x.runde.istLeiter, false);
    g.broker.da(x.id);
    await bis(() => antwort && gleich(g.H), 'Antwort', 20000);
    assert.deepEqual(antwort, { ok: true });
    assert.ok(g.H.every((h) => h.s.gelegt.includes(x.id)));
    assert.ok(!x.runde.hand.karten.includes(karte));
  });

  for (const [n, mitLeiter] of [[3, true], [4, false], [6, true]]) {
    fall(`${n} Handys, 16 s kein Netz bei ${mitLeiter ? 'allen' : 'allen außer dem Spielleiter'}: dieselbe Partie geht weiter`, async (gruppe) => {
      const g = await gruppe(n);
      await zweite(g);
      const leger = await legephase(g.H);
      await leger[0].runde.tu({ t: 'lege', card: leger[0].runde.hand.karten[1] });
      await bis(() => gleich(g.H), 'gelegt');
      const vorher = merke(g.H);
      const weg = g.H.map((h) => h.id).filter((id) => mitLeiter || id !== 'g0');
      g.broker.weg(...weg);
      await warte(16000);
      g.broker.da(...weg);
      await warte(6000);
      await bis(() => gleich(g.H), 'alle beisammen', 15000);
      unveraendert(g.H, vorher);
      assert.equal(g.H[0].runde.istLeiter, true);
      assert.equal(g.H[1].s.phase, 'legen');
      assert.deepEqual(g.H[1].s.gelegt, [leger[0].id]);
    });
  }

  fall('drei Spieler, zwei weg, einer kommt zurück: Der Spielleiter behält Führung und Karten', async (gruppe) => {
    const g = await gruppe(3);
    await zweite(g);
    const vorher = merke(g.H);
    g.broker.weg('g1', 'g2');
    await warte(16000);
    g.broker.da('g1');
    await warte(5000);
    const H = g.H.slice(0, 2);
    await bis(() => gleich(H), 'g1 zurück', 15000);
    assert.equal(g.H[0].runde.istLeiter, true);
    unveraendert(H, vorher);
  });

  fall('wer allein neu lädt, teilt keine neue Partie aus', async (gruppe) => {
    const g = await gruppe(3);
    await zweite(g);
    const vorher = merke(g.H);
    g.broker.weg('g0', 'g2');
    await g.H[1].neuLaden();
    await warte(20000);
    assert.equal(g.H[1].runde.istLeiter, false);
    g.broker.da('g0');
    await warte(8000);
    g.broker.da('g2');
    await warte(5000);
    await bis(() => gleich(g.H), 'alle zurück', 20000);
    unveraendert(g.H, vorher);
    assert.equal(g.H[2].s.runde, 2);
  });

  fall('Spielleiter weg und die übrigen Handys laden alle neu: Punkte und Karten bleiben', async (gruppe) => {
    const g = await gruppe(4);
    await zweite(g);
    const vorher = merke(g.H);
    g.broker.weg('g0');
    const rest = g.H.slice(1);
    for (const h of [...rest].reverse()) await h.neuLaden(); // g1 zuletzt: Unter Last dauert das Verbinden hier sonst länger als die geraffte Frist
    await bis(() => gleich(rest), 'Übernahme', 40000);
    assert.equal(g.H[1].runde.istLeiter, true);
    unveraendert(rest, vorher);
    assert.equal(g.H[2].s.runde, 2);
    g.broker.da('g0');
    await warte(6000);
    await bis(() => gleich(g.H), 'g0 zurück', 20000);
    assert.equal(g.H[1].runde.istLeiter, true);
  });

  fall('Spielleiter und ein Mitspieler 25 s weg: danach führt wieder genau einer', async (gruppe) => {
    const g = await gruppe(5);
    await zweite(g);
    const vorher = merke(g.H);
    g.broker.weg('g0', 'g3');
    await bis(() => g.H[1].runde.istLeiter, 'g1 übernimmt', 40000);
    await warte(5000);
    g.broker.da('g0', 'g3');
    await warte(6000);
    await bis(() => gleich(g.H), 'alle bei einem', 20000);
    unveraendert(g.H, vorher, ['g1', 'g2', 'g4']);
    await runde(g.H);
  });

  fall('der Spielleiter lädt neu und kann sofort weitermachen, noch bevor sich alle gemeldet haben', async (gruppe) => {
    const g = await gruppe(4);
    await runde(g.H);
    await g.H[0].neuLaden();
    await bis(() => g.H[0].runde?.istLeiter, 'führt wieder', 6000);
    const t = Date.now();
    assert.deepEqual(await g.H[0].runde.tu({ t: 'weiter' }), { ok: true });
    assert.ok(Date.now() - t < 1000 * F, 'nach ' + (Date.now() - t) / F + ' ms');
    await bis(() => gleich(g.H) && g.H[3].s.runde === 2, 'Runde 2');
  });

  for (const folge of [['g2', 'g0', 'g3', 'g1'], ['g1', 'g2', 'g3', 'g0']]) {
    fall(`Pause, alle Handys 30 s gesperrt, zurück als ${folge.join(', ')}: dieselbe Partie`, async (gruppe) => {
      const g = await gruppe(4);
      await zweite(g);
      const vorher = merke(g.H);
      g.broker.weg(...folge);
      await warte(30000);
      for (const id of folge) { g.broker.da(id); await warte(2000); }
      await warte(6000);
      await bis(() => gleich(g.H), 'alle bei einem', 20000);
      unveraendert(g.H, vorher);
      assert.equal(g.H[0].runde.istLeiter, true);
    });
  }

  fall('ist der Spielleiter allein im Netz, wartet die Runde auf die anderen', async (gruppe) => {
    const g = await gruppe(4, { cfg: { zeit: 60 } });
    const leger = await legephase(g.H);
    const andere = ['g1', 'g2', 'g3'];
    const wer = leger.find((h) => h.id === 'g0') || leger[0];
    await wer.runde.tu({ t: 'lege', card: wer.runde.hand.karten[0] });
    await bis(() => gleich(g.H), 'gelegt');
    g.broker.weg(...andere);
    await warte(26000);
    let antwort = null;
    if (g.H[0].s.richter !== 'g0') g.H[0].runde.tu({ t: 'lege', card: g.H[0].runde.hand.karten[0] }).then((r) => { antwort = r; });
    await warte(1000);
    assert.equal(antwort, null, 'ohne die anderen wird nichts zugesagt');
    assert.equal(g.H[0].s.phase, 'legen');
    g.broker.da(...andere);
    await warte(6000);
    await bis(() => gleich(g.H), 'alle zurück', 20000);
    assert.equal(g.H[2].s.phase, 'legen');
    assert.deepEqual(g.H[2].s.weg, []);
    assert.ok(g.H[2].runde.endet > Date.now(), 'die Uhr stand so lange');
    for (const h of leger) if (!g.H[0].s.gelegt.includes(h.id)) assert.deepEqual(await h.runde.tu({ t: 'lege', card: h.runde.hand.karten[0] }), { ok: true }, h.id);
  });

  fall('leitet jemand den Raum, der nicht mitspielt, führt trotzdem ein Mitspieler die Partie', async (gruppe) => {
    const g = await gruppe(5, { start: false });
    const g0 = g.H[0];
    g0.aus();
    const R = g.H.slice(1);
    await bis(() => R.every((h) => h.room.adminId === 'g1'), 'g1 leitet');
    await beginne(R, R[0]);
    await runde(R);
    await g0.an();
    await bis(() => R.every((h) => h.room.adminId === 'g0'), 'g0 wieder im Raum');
    assert.deepEqual(R.map((h) => h.host()), ['g1', 'g1', 'g1', 'g1']);
    assert.deepEqual(await R[0].runde.tu({ t: 'weiter' }), { ok: true });
    await bis(() => gleich(R) && R[2].s.runde === 2, 'Runde 2');
    g.broker.weg('g1');
    await bis(() => R[1].runde.istLeiter && gleich(R.slice(1)), 'g2 übernimmt', 40000);
    assert.equal(R[2].s.runde, 2);
  });
});
