// Schach: Regeln am Tisch. Matt, Patt und jedes Remis, Aufgeben, Angebote, Zurücknehmen, Uhr, fremde Inhalte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { makeRules, rules, normalize, looksRight, amZug } from '../src/schach/rules.js';
import { Verlauf } from '../src/schach/verlauf.js';
import { Spielzeit, zeitText } from '../src/schach/uhr.js';
import { settings } from '../src/schach/settings.js';

const copy = (x) => JSON.parse(JSON.stringify(x));
const rnd = makeDice(makeRng(1));
const neu = (cfg = {}, bots = [false, false], r = rules) => { const s = r.create({ players: bots.map((bot, i) => ({ id: 'p' + i, name: 'P' + i, bot })), cfg, rnd }); s.weiss = 0; return s; };
const spiel = (s, text, r = rules) => { for (const zug of text.trim().split(/\s+/)) r.act(s, amZug(s), { t: 'zug', zug }); return s; };
const ende = (text) => { const s = spiel(neu(), text); return s.ende && `${s.ende.art} ${s.ende.sieger}`; };

test('Matt: Narrenmatt für Schwarz, Schäfermatt für Weiß', () => {
  assert.equal(ende('f2f3 e7e5 g2g4 d8h4'), 'matt 1');
  assert.equal(ende('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'), 'matt 0');
});
test('Patt nach zehn Zügen (Sam Loyd)', () => {
  const s = spiel(neu(), 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6');
  assert.deepEqual(s.ende, { art: 'patt', sieger: null });
  assert.deepEqual(s.punkte, [1, 1]);
});
test('Dreimal dieselbe Stellung ist remis, zweimal noch nicht', () => {
  const hin = 'g1f3 g8f6 f3g1 f6g8';
  assert.equal(ende(hin), null);
  assert.equal(ende(`${hin} g1f3 g8f6 f3g1`), null);
  assert.equal(ende(`${hin} ${hin}`), 'dreimal null');
});
test('Dieselben Figuren, aber andere Rechte: zählt nicht als dieselbe Stellung', () => {
  // Nach Ke2 und zurück darf Weiß nicht mehr rochieren. Die Grundstellung vor e1e2 zählt deshalb nicht mit.
  const vor = 'e2e4 e7e5'; const runde = 'e1e2 e8e7 e2e1 e7e8';
  assert.equal(ende(`${vor} ${runde} ${runde}`), null);
  assert.equal(ende(`${vor} ${runde} ${runde} e1e2`), null);
  assert.equal(ende(`${vor} ${runde} ${runde} e1e2 e8e7`), 'dreimal null'); // seit beide Könige gezogen haben, zum dritten Mal
  // En passant war beim ersten Mal möglich, danach nicht mehr
  const ep = 'e2e4 a7a6 e4e5 d7d5'; const tanz = 'g1f3 g8f6 f3g1 f6g8';
  assert.equal(ende(`${ep} ${tanz} ${tanz}`), null);
  assert.equal(ende(`${ep} ${tanz} ${tanz} g1f3`), 'dreimal null');
});
test('50 Züge ohne Schlagen und Bauernzug sind remis, ein Bauernzug setzt zurück', () => {
  // Beide wandern mit Springer und Turm so, dass keine Stellung dreimal vorkommt.
  const lauf = (halb, r) => {
    const v = new Verlauf(); v.folge(['e2e4', 'e7e5']); const wuerfel = makeDice(makeRng(r));
    while (v.p.halb < halb) {
      const wahl = v.p.legal().filter((m) => { const n = v.p.name(m); return ((m >> 23) & 7) > 1 && !((m >> 20) & 7) && n; }).map((m) => v.p.name(m));
      const ok = [];
      for (const n of wahl) { const w = [...v.zuege, n]; v.folge(w); if (v.wieOft < 2 && !v.p.schach() && v.p.legal().length) ok.push(n); v.folge(w.slice(0, -1)); }
      if (!ok.length) return null;
      v.weiter(wuerfel.pick(ok));
      if (v.ende()) return v;
    }
    return v;
  };
  const v = [1, 2, 3, 4, 5].map((r) => lauf(100, r)).find((x) => x && x.p.halb === 100);
  assert.ok(v, 'kein Beispiel gefunden');
  const vorher = spiel(neu(), v.zuege.slice(0, -1).join(' '));
  assert.equal(vorher.ende, null);
  assert.equal(ende(v.zuege.join(' ')), 'fuenfzig null');
  // Statt des letzten Zuges ein Bauernzug: Es geht weiter.
  const b = new Verlauf(); b.folge(vorher.zuege); const bauer = b.p.legal().find((m) => ((m >> 23) & 7) === 1);
  rules.act(vorher, amZug(vorher), { t: 'zug', zug: b.p.name(bauer) });
  assert.equal(vorher.ende, null);
});
test('Matt im hundertsten Halbzug gewinnt, nicht das Remis', () => {
  const v = new Verlauf(); v.folge('f2f3 e7e5 g2g4 d8h4'.split(' ')); v.p.halb = 100;
  assert.equal(v.ende().art, 'matt');
});
test('Reicht das Material nicht mehr, ist es sofort remis', () => {
  // Weiß und Schwarz schlagen sich leer, am Ende stehen nur noch die Könige.
  const v = new Verlauf(); const w = makeDice(makeRng(3));
  let e = null;
  for (let r = 0; r < 400 && !(e && e.art === 'material'); r++) {
    v.folge([]); e = null;
    while (!e && v.zuege.length < 400) { const l = v.p.legal(); const s = l.filter((m) => (m >> 20) & 7); v.weiter(v.p.name(w.pick(s.length ? s : l))); e = v.ende(); }
  }
  assert.equal(e.art, 'material');
  assert.equal(ende(v.zuege.join(' ')), 'material null');
});

test('Nur wer dran ist, zieht, und nur erlaubte Züge', () => {
  const s = neu(); const a = JSON.stringify(s);
  const nein = (seat, x, text) => assert.throws(() => rules.act(s, seat, x), text);
  nein(1, { t: 'zug', zug: 'e7e5' }, /nicht dran/); nein(1, { t: 'zug', zug: 'e2e4' }, /nicht dran/);
  nein(0, { t: 'zug', zug: 'e2e5' }, /geht nicht/); nein(0, { t: 'zug', zug: 'e7e5' }, /geht nicht/);
  for (const zug of [null, 7, '', 'e2', 'e2e4e6', ['e2e4'], { a: 1 }, 'E2E4', 'e2e9', 'e2e4k', 'x'.repeat(3000)]) nein(0, { t: 'zug', zug }, /Ungültiger Zug/);
  nein(0, { t: 'zeit' }, /Ungültig/); nein(-1, { t: 'zug', zug: 'e2e4' }, /Ungültig/); nein(0, { t: 'constructor' }, /Ungültig/); nein(0, { t: 'weiter' }, /läuft noch/);
  nein(2, { t: 'zug', zug: 'e2e4' }, /schaust zu/); nein(null, { t: 'aufgeben', runde: 1 }, /schaust zu/);
  assert.equal(JSON.stringify(s), a);
});
test('Umwandlung in jede Figur, ohne Angabe geht es nicht', () => {
  const vor = 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6';
  for (const [k, name] of [['d', 'bxa8D'], ['t', 'bxa8T'], ['l', 'bxa8L'], ['s', 'bxa8S']]) {
    const s = spiel(neu(), `${vor} b7a8${k}`); const v = new Verlauf(); v.folge(s.zuege);
    assert.equal(v.sans.at(-1), name);
  }
  const s = spiel(neu(), vor);
  assert.throws(() => rules.act(s, 0, { t: 'zug', zug: 'b7a8' }), /geht nicht/);
});

test('Aufgeben geht auch, wenn der andere dran ist, aber nicht in der nächsten Partie', () => {
  const s = spiel(neu(), 'e2e4');
  rules.act(s, 0, { t: 'aufgeben', runde: 1 });
  assert.deepEqual(s.ende, { art: 'aufgabe', sieger: 1 }); assert.deepEqual(s.punkte, [0, 2]);
  assert.throws(() => rules.act(s, 1, { t: 'aufgeben', runde: 1 }), /vorbei/);
  rules.act(s, 1, { t: 'weiter' });
  assert.equal(s.runde, 2); assert.equal(s.weiss, 1); assert.equal(amZug(s), 1); assert.deepEqual(s.zuege, []);
  assert.throws(() => rules.act(s, 1, { t: 'aufgeben', runde: 1 }), /vorbei/); // zu spät angekommen
  assert.equal(s.phase, 'play');
});
test('Remis anbieten: annehmen, ablehnen, weiterspielen, nicht nerven', () => {
  const s = neu();
  assert.throws(() => rules.act(s, 0, { t: 'remis', runde: 1 }), /zu früh/);
  spiel(s, 'e2e4 e7e5 g1f3');
  rules.act(s, 0, { t: 'remis', runde: 1 });
  assert.deepEqual(s.angebot, { seat: 0, n: 3 });
  assert.throws(() => rules.act(s, 0, { t: 'remis', runde: 1 }), /schon/);
  assert.throws(() => rules.act(s, 0, { t: 'antwort', auf: 'remis', ja: true, n: 3 }), /erledigt/); // sich selbst nicht
  assert.throws(() => rules.act(s, 1, { t: 'antwort', auf: 'remis', ja: true, n: 2 }), /erledigt/); // anderes Angebot
  assert.throws(() => rules.act(s, 1, { t: 'antwort', auf: '__proto__', ja: true, n: 3 }), /erledigt/);
  const ja = copy(s); rules.act(ja, 1, { t: 'antwort', auf: 'remis', ja: true, n: 3 });
  assert.deepEqual(ja.ende, { art: 'einigung', sieger: null });
  const nein = copy(s); rules.act(nein, 1, { t: 'antwort', auf: 'remis', ja: 'false', n: 3 }); // nur ein echtes true ist ein Ja
  assert.equal(nein.phase, 'play'); assert.equal(nein.angebot, null);
  assert.throws(() => rules.act(nein, 0, { t: 'remis', runde: 1 }), /gerade erst/);
  spiel(nein, 'b8c6 f1c4 f8c5 d2d3 d7d6 b1c3 g8f6 c1g5 h7h6 g5h4');
  rules.act(nein, 0, { t: 'remis', runde: 1 });
  // Das Angebot bleibt, wenn der Anbieter selbst zieht, und verfällt, wenn der andere weiterspielt.
  spiel(s, 'b8c6'); assert.equal(s.angebot, null);
  // Beide bieten an: Das ist eine Einigung.
  const zwei = spiel(neu(), 'e2e4 e7e5'); rules.act(zwei, 0, { t: 'remis', runde: 1 }); rules.act(zwei, 1, { t: 'remis', runde: 1 });
  assert.equal(zwei.ende.art, 'einigung');
  const selbst = spiel(neu(), 'e2e4 e7e5'); rules.act(selbst, 0, { t: 'remis', runde: 1 }); spiel(selbst, 'g1f3'); assert.ok(selbst.angebot);
});
test('Zurücknehmen: nur wenn eingeschaltet, der andere muss zustimmen, danach ist man wieder dran', () => {
  assert.throws(() => rules.act(spiel(neu(), 'e2e4'), 0, { t: 'zurueck', runde: 1 }), /ausgeschaltet/);
  const s = neu({ zurueck: 'an' });
  assert.throws(() => rules.act(s, 0, { t: 'zurueck', runde: 1 }), /noch nichts/);
  spiel(s, 'e2e4');
  assert.throws(() => rules.act(s, 1, { t: 'zurueck', runde: 1 }), /noch nichts/);
  rules.act(s, 0, { t: 'zurueck', runde: 1 });
  assert.deepEqual(s.zuege, ['e2e4']); // erst fragen
  assert.throws(() => rules.act(s, 0, { t: 'antwort', auf: 'zurueck', ja: true, n: 1 }), /erledigt/);
  const nein = copy(s); rules.act(nein, 1, { t: 'antwort', auf: 'zurueck', ja: false, n: 1 });
  assert.deepEqual(nein.zuege, ['e2e4']);
  assert.throws(() => rules.act(nein, 0, { t: 'zurueck', runde: 1 }), /abgelehnt/);
  rules.act(s, 1, { t: 'antwort', auf: 'zurueck', ja: true, n: 1 });
  assert.deepEqual(s.zuege, []); assert.equal(amZug(s), 0);
  // Ist man selbst wieder dran, gehen zwei Züge zurück.
  spiel(s, 'd2d4 d7d5'); rules.act(s, 0, { t: 'zurueck', runde: 1 }); rules.act(s, 1, { t: 'antwort', auf: 'zurueck', ja: true, n: 2 });
  assert.deepEqual(s.zuege, []);
  // Der Computer stimmt immer zu.
  const c = spiel(neu({ zurueck: 'an' }, [false, true]), 'e2e4 e7e5 d2d4'); rules.act(c, 0, { t: 'zurueck', runde: 1 });
  assert.deepEqual(c.zuege, ['e2e4', 'e7e5']);
  // Weiterspielen heißt Nein.
  const w = spiel(neu({ zurueck: 'an' }), 'e2e4'); rules.act(w, 0, { t: 'zurueck', runde: 1 }); spiel(w, 'e7e5'); assert.equal(w.bitte, null);
});

test('Uhr: läuft ab dem ersten Zug von Weiß, immer nur für den, der dran ist', () => {
  let t = 1000; const r = makeRules({ jetzt: () => t }); const s = neu({ uhr: '5' }, [false, false], r);
  const rest = () => r.view(s, 0).uhr;
  t += 60000; assert.deepEqual(rest(), { rest: [300000, 300000], laeuft: null }); assert.equal(r.auto(s), null);
  spiel(s, 'e2e4', r); t += 10000; assert.deepEqual(rest(), { rest: [300000, 290000], laeuft: 1 });
  spiel(s, 'e7e5', r); t += 5000; assert.deepEqual(rest(), { rest: [295000, 290000], laeuft: 0 });
  assert.equal(r.auto(s).ms, 295025);
  assert.equal(r.view(s, 0).uhr.seit, undefined);
  // Der Wecker kommt zu früh: Nichts passiert.
  r.act(s, -1, { t: 'zeit' }); assert.equal(s.phase, 'play');
  t += 295000; r.act(s, -1, { t: 'zeit' });
  assert.deepEqual(s.ende, { art: 'zeit', sieger: 1 }); assert.deepEqual(rest().rest, [0, 290000]); assert.equal(rest().laeuft, null);
});
test('Uhr: Ein Zug nach Ablauf zählt nicht mehr, und gegen einen nackten König ist es remis', () => {
  let t = 0; const r = makeRules({ jetzt: () => t }); const s = spiel(neu({ uhr: '10' }, [false, false], r), 'e2e4', r);
  t += 600001; r.act(s, 1, { t: 'zug', zug: 'e7e5' });
  assert.deepEqual(s.ende, { art: 'zeit', sieger: 0 }); assert.equal(s.zuege.length, 1);
  // Eine Partie, in der Weiß nur noch den König hat
  const v = new Verlauf(); const w = makeDice(makeRng(5)); let gefunden = false;
  for (let i = 0; i < 3000 && !gefunden; i++) {
    v.folge([]);
    while (!v.ende() && v.zuege.length < 300) {
      const l = v.p.legal(); const schlag = l.filter((m) => (m >> 20) & 7);
      v.weiter(v.p.name(w.pick(v.dran && schlag.length ? schlag : l)));
      if (!v.p.kannMatt(0) && v.p.kannMatt(8) && v.dran === 8 && !v.ende()) { gefunden = true; break; }
    }
  }
  assert.ok(gefunden);
  const z = neu({ uhr: '5' }, [false, false], r); spiel(z, v.zuege.join(' '), r);
  t += 300001; r.act(z, -1, { t: 'zeit' });
  assert.deepEqual(z.ende, { art: 'zeitremis', sieger: null });
});
test('Uhr: Zurücknehmen schenkt keine Zeit', () => {
  let t = 0; const r = makeRules({ jetzt: () => t }); const s = spiel(neu({ uhr: '5', zurueck: 'an' }, [false, false], r), 'e2e4 e7e5', r);
  t += 20000; r.act(s, 0, { t: 'zurueck', runde: 1 }); r.act(s, 1, { t: 'antwort', auf: 'zurueck', ja: true, n: 2 });
  assert.deepEqual(r.view(s, 0).uhr, { rest: [280000, 300000], laeuft: null });
});
test('Spielzeit: Schlafen und Neuladen kosten nichts', () => {
  let e = 5000; const lager = { x: null };
  const u = new Spielzeit({ echt: () => e, laden: () => lager.x, sichern: (t) => { lager.x = t; } });
  for (let i = 0; i < 10; i++) { e += 500; u.jetzt(); }
  assert.equal(u.jetzt(), 5000);
  e += 60000; assert.equal(u.jetzt(), 5000); // Bildschirm war gesperrt
  e += 1000; assert.equal(u.jetzt(), 6000);
  e -= 7200000; assert.equal(u.jetzt(), 6000); e += 400; assert.equal(u.jetzt(), 6400); // Uhr des Handys verstellt
  for (let i = 0; i < 5; i++) { e += 1000; u.jetzt(); }
  e += 9000; const neu2 = new Spielzeit({ echt: () => e, laden: () => lager.x });
  assert.ok(Math.abs(neu2.jetzt() - 11400) <= 2000);
});
test('Zeit als Text', () => {
  assert.deepEqual([600000, 552000, 59999, 30000, 8400, 50, 0].map(zeitText), ['10:00', '9:12', '1:00', '0:30', '0:08,4', '0:00,1', '0:00,0']);
});

test('Einstellungen: Anfangswerte, fremder Inhalt, Kurzform', () => {
  const start = { uhr: 'aus', felder: 'an', tipps: 'aus', zurueck: 'aus' };
  for (const x of [undefined, null, 5, 'x', [], { uhr: 'ewig', felder: { a: 1 }, tipps: 'toString' }]) assert.deepEqual(normalize(x), start);
  assert.equal(normalize({ uhr: 10 }).uhr, '10');
  assert.ok(settings.chips(start).length >= 1);
  assert.deepEqual(settings.problems(start), []);
});
test('Was vom Spielleiter kommt, wird geprüft', () => {
  const s = spiel(neu({ uhr: '5' }), 'e2e4 e7e5'); const v = rules.view(s, 1);
  assert.ok(looksRight(v));
  const kaputt = [{ zuege: ['e2e5'] }, { zuege: 'e2e4' }, { zuege: [1] }, { weiss: 2 }, { phase: 'x' }, { punkte: [1] }, { punkte: ['<b>', 0] }, { dran: null }, { ende: { art: '<img>', sieger: 0 } }, { uhr: { rest: [1, 'x'], laeuft: 0 } }, { angebot: { seat: 5, n: 1 } }, { cfg: { ...v.cfg, uhr: '99' } }, { cfg: null }];
  for (const x of kaputt) assert.ok(!looksRight({ ...v, ...x }), JSON.stringify(x));
  assert.ok(looksRight(v)); // danach geht es mit dem echten Stand weiter
  rules.act(s, amZug(s), { t: 'aufgeben', runde: 1 }); assert.ok(looksRight(rules.view(s, 0)));
});
