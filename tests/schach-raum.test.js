// Schach über die gemeinsame Spielleitung: Handys, Computer, Zuschauer, Aussetzer, Schummelversuche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, Client, makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { Verlauf } from '../src/schach/verlauf.js';
import { makeRules, looksRight } from '../src/schach/rules.js';

const sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const until = async (f, ms = 8000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen'); await sleep(4); } };

// Kleines Netz mit Verlusten: Jedes Gerät hat einen Raum, Nachrichten gehen als Text hinüber.
function tisch({ roster, host = 'h0', cfg = {}, verlust = 0, seed = 1, jetzt }) {
  const rooms = new Map(); const gone = new Set(); const r = makeRng(9);
  const room = (id) => {
    const subs = { game: new Set(), update: new Set() };
    const pass = (to, data, priv) => {
      const text = JSON.stringify(data);
      if (gone.has(id) || gone.has(to) || r() / 4294967296 < verlust) return;
      setTimeout(() => { const x = rooms.get(to); if (x) for (const f of [...x.subs.game]) f({ from: id, data: JSON.parse(text), priv }); }, 1);
    };
    const x = { subs, on(e, f) { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: (k) => !gone.has(k), isAway: () => false, sendGame: (o) => { for (const k of rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
    rooms.set(id, x);
    return x;
  };
  const views = {}; const metas = {}; const at = {}; const saved = {};
  // Wie in main.js: Der Spielleiter sagt den Regeln, wo er einen Computer spielen lässt.
  const rules = makeRules({ ...(jetzt ? { jetzt } : {}), gewollt: (seat) => !!at[host] && !!at[host].proxy && at[host].proxy.has(seat) });
  const ctx = (id) => ({ room: room(id), me: id, host, isHost: id === host, roster, gameId: 'g1', cfg, save: (x) => { saved.x = JSON.stringify(x); }, load: () => (saved.x ? JSON.parse(saved.x) : null) });
  const h = (id) => ({ onView: (v, m) => { views[id] = v; metas[id] = m; }, onStatus: () => {} });
  const openHost = () => { at[host] = new Host(ctx(host), rules, h(host), { delay: 0.003, pulse: 60, refill: 1, rnd: makeDice(makeRng(seed)) }); };
  openHost();
  for (const id of new Set([host, ...roster.filter((p) => !p.bot).map((p) => p.id)])) if (id !== host) at[id] = new Client(ctx(id), rules, h(id), { resend: 40, ask: 20 });
  const T = { at, views, metas, rooms, gone, openHost, stop: () => Object.values(at).forEach((x) => x.stop()) };
  T.zug = async (zug) => { // spielt, wer dran ist, und wartet, bis es alle wissen
    const n = views[host].zuege.length; const id = roster[views[host].dran].id;
    await until(() => views[id] && views[id].zuege.length === n && !at[id].busy);
    at[id].act({ t: 'zug', zug });
    await until(() => Object.values(views).every((v) => v.zuege.length > n));
  };
  T.spiel = async (text) => { for (const z of text.split(' ')) await T.zug(z); };
  return T;
}
const mensch = (id, name) => ({ id, name });
const A = mensch('h0', 'Anna'); const B = mensch('h1', 'Ben'); const C = mensch('h2', 'Cleo');
const bot = (id, lvl = 'leicht') => ({ id, name: id, bot: true, lvl });

const buch = new Verlauf();
const zufall = (v, r) => { buch.folge(v.zuege); const o = buch.p.legal(); return { t: 'zug', zug: buch.p.name(o[r() % o.length]) }; };
const alleDa = (T, ...ids) => until(() => ids.every((id) => T.views[id]));

for (const verlust of [0, 0.15]) test(`Zwei Handys spielen zwei Partien, ${verlust * 100} % der Nachrichten gehen verloren`, async () => {
  const T = tisch({ roster: [A, B], verlust, seed: 3 });
  const weiss = [];
  try {
    const r = makeRng(5);
    await until(() => {
      for (const id of ['h0', 'h1']) {
        const v = T.views[id]; const p = T.at[id];
        if (!v || p.busy) continue;
        weiss[v.runde] = v.weiss;
        if (v.phase === 'end') { if (v.runde === 1) p.act({ t: 'weiter' }); } else if (v.dran === T.metas[id].me) p.act(v.zuege.length >= 60 ? { t: 'aufgeben', runde: v.runde } : zufall(v, r));
      }
      return ['h0', 'h1'].every((id) => T.views[id] && T.views[id].runde === 2 && T.views[id].phase === 'end');
    }, 40000);
    assert.deepEqual(T.views.h0, T.views.h1);
    assert.equal(T.views.h0.punkte[0] + T.views.h0.punkte[1], 4);
    assert.notEqual(weiss[1], weiss[2]); // die Farben wechseln
  } finally { T.stop(); }
});

test('Rochade, en passant und Umwandlung kommen bei allen gleich an', async () => {
  const T = tisch({ roster: [A, B, C], verlust: 0.1 });
  try {
    await alleDa(T, 'h0', 'h1', 'h2');
    await T.spiel('e2e4 g8f6 e4e5 d7d5 e5d6 g7g6 d6c7 f8g7 c7b8d e8g8');
    for (const id of ['h0', 'h1', 'h2']) { buch.folge(T.views[id].zuege); assert.equal(buch.p.fen(), 'rQbq1rk1/pp2ppbp/5np1/8/8/8/PPPP1PPP/RNBQKBNR w KQ - 1 6'); }
  } finally { T.stop(); }
});

test('Wer schummelt, ändert nichts: fremder Platz, unmögliche Züge, erfundener Stand, verdrehte Uhr', async () => {
  const T = tisch({ roster: [A, B, C], cfg: { uhr: '5', zurueck: 'an' }, jetzt: () => 1000 });
  try {
    await alleDa(T, 'h0', 'h1', 'h2');
    await T.spiel('e2e4 e7e5');
    if (T.views.h0.dran === 1) await T.zug('g1f3');
    // Jetzt ist Anna (Spielleiterin) dran, Ben und die Zuschauerin versuchen alles Mögliche.
    const s0 = JSON.stringify(T.at.h0.s); const { s } = T.at.h0; const { q } = T.metas.h1; const { runde } = s;
    const gut = zufall(T.views.h0, makeRng(1));
    let nr = 0; const send = (id, o) => T.rooms.get(id).sendTo('h0', { u: 'p', g: 'g1', id: `x${nr++}`, k: 'a', q, ...o });
    const boese = [gut, { ...gut, seat: 0, me: 0 }, { t: 'zug', zug: 'e8e1' }, { t: 'zug', zug: 'd7d5' }, { t: 'weiter' }, { t: 'zeit' }, { t: 'zeit', seat: -1 },
      { t: 'antwort', auf: 'zurueck', ja: true, n: 2 }, { t: 'antwort', auf: 'remis', ja: true, n: 2 }, { t: 'aufgeben' }, { t: 'aufgeben', runde: runde + 1 }, { t: 'schluss', ende: { art: 'matt', sieger: 1 } }, { t: 'constructor' }, { t: '__proto__' }];
    for (const a of boese) send('h1', { a });
    send('h1', { a: gut, q: 9999 });
    for (const a of [gut, { t: 'aufgeben', runde }, { t: 'remis', runde }, { t: 'zurueck', runde }, { t: 'weiter' }, { t: 'zeit' }]) send('h2', { a });
    const falsch = { ...T.views.h0, punkte: [0, 20], uhr: { rest: [1, 9e5], laeuft: 0 } };
    send('h1', { k: 'v', v: falsch, m: { q: 99999, me: 1, away: [null, null, null] } });
    T.rooms.get('h1').sendTo('h2', { u: 'p', g: 'g1', k: 'v', v: falsch, m: { q: 99999, me: null, away: [null, null, null] } });
    await sleep(250);
    assert.equal(JSON.stringify(T.at.h0.s), s0);
    assert.deepEqual(T.views.h2.punkte, [0, 0]);
    assert.deepEqual(T.views.h2.uhr, T.views.h0.uhr);
    assert.ok(T.at.h0.errs.get('h1') && T.at.h0.errs.get('h2')); // angekommen und abgelehnt
    // Danach geht es ganz normal weiter.
    T.at.h0.act(gut);
    await until(() => T.views.h1.dran === 1 && T.views.h2.dran === 1);
  } finally { T.stop(); }
});

test('Wer im Schach steht, kommt mit keinem unmöglichen Zug davon', async () => {
  const T = tisch({ roster: [A, B] });
  try {
    await alleDa(T, 'h0', 'h1');
    // Ben steht im Schach, einmal mit Weiß, einmal mit Schwarz
    const weiss = T.views.h0.weiss === 1;
    await T.spiel(weiss ? 'f2f4 e7e5 a2a3 d8h4' : 'e2e4 f7f5 d1h5');
    assert.equal(T.views.h0.dran, 1);
    const s0 = JSON.stringify(T.at.h0.s); let nr = 0;
    const schlecht = weiss ? ['a3a4', 'e1f2', 'h4e4', 'e1e2', 'g2g5', 'e1g1'] : ['a7a6', 'e8f7', 'h5h7', 'e8e7', 'g7g4', 'e8g8'];
    for (const zug of [...schlecht, 'g2g3d', 'b8b8', '', null, 7, ['g2g3'], { a: 1 }, 'G2G3', 'g7g6 ']) {
      T.rooms.get('h1').sendTo('h0', { u: 'p', g: 'g1', k: 'a', id: `y${nr++}`, q: T.metas.h1.q, a: { t: 'zug', zug } });
      await sleep(8);
      assert.ok(T.at.h0.errs.get('h1'), String(zug));
      assert.equal(JSON.stringify(T.at.h0.s), s0, String(zug));
    }
    await T.zug(weiss ? 'g2g3' : 'g7g6');
  } finally { T.stop(); }
});

test('Der Spielleiter kann zwei andere spielen lassen und schaut dann zu', async () => {
  const T = tisch({ roster: [B, C, A] });
  try {
    await alleDa(T, 'h0', 'h1', 'h2');
    assert.equal(T.metas.h0.me, 2);
    T.at.h0.act({ t: 'zug', zug: 'e2e4' });
    assert.equal(T.at.h0.s.zuege.length, 0);
    await T.spiel('e2e4 c7c5');
    assert.deepEqual(T.views.h0.zuege, ['e2e4', 'c7c5']);
  } finally { T.stop(); }
});

test('Zurücknehmen und Remis gehen nur, wenn der andere Ja sagt', async () => {
  const T = tisch({ roster: [A, B], cfg: { zurueck: 'an' } });
  try {
    await alleDa(T, 'h0', 'h1');
    await T.spiel('e2e4 e7e5 g1f3');
    const seat = 1 - T.views.h0.dran; const id = `h${seat}`; const anderer = `h${1 - seat}`;
    T.at[id].act({ t: 'zurueck', runde: 1 });
    await until(() => T.views[anderer].bitte);
    T.at[id].act({ t: 'antwort', auf: 'zurueck', ja: true, n: 3 }); // sich selbst zustimmen zählt nicht
    await sleep(60);
    assert.equal(T.views.h0.zuege.length, 3);
    T.at[anderer].act({ t: 'antwort', auf: 'zurueck', ja: true, n: 3 });
    await until(() => T.views.h0.zuege.length === 2 && T.views.h1.zuege.length === 2);
    T.at[id].act({ t: 'remis', runde: 1 });
    await until(() => T.views[anderer].angebot);
    T.at[id].act({ t: 'remis', runde: 1 });
    await sleep(60);
    assert.equal(T.views.h0.phase, 'play');
    T.at[anderer].act({ t: 'antwort', auf: 'remis', ja: true, n: 2 });
    await until(() => T.views.h0.phase === 'end' && T.views.h1.phase === 'end');
    assert.deepEqual(T.views.h1.ende, { art: 'einigung', sieger: null });
  } finally { T.stop(); }
});

test('Der Computer zieht von selbst, und nach einem Neuladen beim Spielleiter geht es dort weiter', async () => {
  const T = tisch({ roster: [A, bot('Kai', 'mittel')], cfg: { uhr: '10' }, seed: 2 });
  try {
    await until(() => T.views.h0.dran === 0);
    T.at.h0.act(zufall(T.views.h0, makeRng(1)));
    await until(() => T.views.h0.dran === 0);
    const { zuege } = T.views.h0; assert.ok(zuege.length === 2 || zuege.length === 3);
    T.at.h0.stop(); T.views.h0 = null; T.openHost();
    assert.deepEqual(T.views.h0.zuege, zuege);
    assert.ok(looksRight(T.views.h0));
  } finally { T.stop(); }
});

test('Ist jemand weg, spielt ein Computer so lange weiter, beantwortet aber nie eine Frage', async () => {
  const T = tisch({ roster: [A, B] });
  try {
    await alleDa(T, 'h0', 'h1');
    await T.spiel('e2e4 e7e5');
    if (T.views.h0.dran === 1) await T.zug('g1f3');
    T.at.h0.act({ t: 'remis', runde: 1 });
    T.at.h0.setProxy(1, true);
    assert.equal(T.metas.h0.away[1], 'computer');
    await sleep(80);
    assert.equal(T.views.h0.phase, 'play'); assert.ok(T.views.h0.angebot); // das Angebot wartet auf Ben
    const n = T.views.h0.zuege.length;
    T.at.h0.act(zufall(T.views.h0, makeRng(1)));
    await until(() => T.views.h0.dran === 0 && T.views.h0.zuege.length === n + 2);
    T.at.h1.back();
    await until(() => T.metas.h0.away[1] === null);
  } finally { T.stop(); }
});

test('Läuft die Zeit ab, beendet der Spielleiter die Partie, auch wenn niemand etwas tut', async () => {
  let t = 0;
  const T = tisch({ roster: [A, B], cfg: { uhr: '5' }, jetzt: () => t });
  try {
    await alleDa(T, 'h0', 'h1');
    await T.spiel('e2e4 e7e5');
    const seat = T.views.h0.dran;
    t += 299000; await sleep(30);
    assert.equal(T.views.h0.phase, 'play');
    t += 1500;
    T.at.h0.changed(); // stellt den Wecker neu, sonst dauert der Test fünf Minuten
    await until(() => T.views.h1.phase === 'end');
    assert.deepEqual(T.views.h1.ende, { art: 'zeit', sieger: 1 - seat });
    assert.equal(T.views.h1.uhr.rest[seat], 0);
  } finally { T.stop(); }
});

test('Zwei Computer spielen eine Partie ohne Fehler zu Ende und fangen von selbst die nächste an', async () => {
  const err = console.error; const seen = []; console.error = (...x) => seen.push(x.join(' '));
  try {
    const T = tisch({ roster: [bot('K', 'mittel'), bot('L', 'leicht'), A], seed: 4 });
    try { await until(() => { assert.ok(looksRight(T.views.h0)); return T.views.h0.runde === 2; }, 30000); } finally { T.stop(); }
    assert.deepEqual(seen, []);
  } finally { console.error = err; }
});
