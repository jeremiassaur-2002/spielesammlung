// Schach: der Computer. Er zieht nur Erlaubtes, findet Matts, verliert nichts durch Unachtsamkeit und hält den Browser nicht auf.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { Stellung, WEISS, SCHWARZ } from '../src/schach/brett.js';
import { Verlauf } from '../src/schach/verlauf.js';
import { Suche, sofort, botZug, botSofort, tipp, nimmtRemis } from '../src/schach/denker.js';
import { EROEFFNUNGEN, ausDemBuch } from '../src/schach/buch.js';

const W = (n = 1) => makeDice(makeRng(n));
const best = (fen, o) => { const p = new Stellung(fen); const s = sofort(p, o); assert.equal(p.fen(), new Stellung(fen).fen()); return { san: p.san(s.stand[0].m), v: s.stand[0].v }; };

test('Findet Matts in eins, zwei und drei Zügen', () => {
  assert.equal(best('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', { bis: 2 }).san, 'Td8#');
  assert.equal(best('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', { bis: 2 }).san, 'Dxf7#');
  assert.equal(best('5r1k/6pp/7N/3Q4/8/8/6PP/6K1 w - - 0 1', { bis: 4 }).san, 'Dg8+'); // ersticktes Matt
  const x = best('kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1', { bis: 5 }); // Paul Morphy: Ta6!
  assert.equal(x.san, 'Ta6'); assert.ok(x.v > 29500);
});
test('Gewinnt Material und lässt sich nicht hereinlegen', () => {
  assert.equal(best('4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1', { bis: 3 }).san, 'Sxd5'); // Dame steht frei
  assert.notEqual(best('4k3/2p5/3p4/8/8/8/3Q4/3RK3 w - - 0 1', { bis: 3 }).san, 'Dxd6'); // Bauer ist gedeckt
  assert.equal(best('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', { bis: 4 }).san, 'Sc7+'); // Gabel
});
test('Setzt mit Dame und mit Turm wirklich matt', () => {
  for (const fen of ['8/8/8/4k3/8/8/8/Q3K3 w - - 0 1', '8/8/8/4k3/8/8/8/R3K3 w - - 0 1']) {
    const p = new Stellung(fen); let n = 0;
    while (p.legal().length && p.halb < 100) { p.zieh(sofort(p, { knoten: 25000, bis: 12 }).stand[0].m); n++; }
    assert.ok(p.schach() && !p.legal().length, `${p.fen()} nach ${n}`);
  }
});
test('Rettet sich ins Dauerschach, wenn er sonst verliert', () => {
  // Schwarz hat zwei Türme und einen Springer für die Dame und droht matt. Nur De8+ und Dh5+ im Wechsel hält.
  assert.deepEqual(best('6k1/6p1/5p2/7Q/8/2n5/rr6/6K1 w - - 0 1', { bis: 6 }), { san: 'De8+', v: 0 });
});
test('Endstellungen und Patt: Er stolpert nicht in ein Patt, wenn er gewinnt', () => {
  const p = new Stellung('7k/8/5KQ1/8/8/8/8/8 w - - 0 1'); const s = sofort(p, { bis: 4 });
  assert.ok(s.stand[0].v > 29000); assert.match(p.san(s.stand[0].m), /#$/);
});

test('Alle Eröffnungen im Buch sind spielbar, und das Buch endet irgendwann', () => {
  for (const x of EROEFFNUNGEN) { const v = new Verlauf(); assert.ok(v.folge(x), x.join(' ')); assert.equal(v.ende(), null); }
  assert.ok(new Set(Array.from({ length: 60 }, (_, i) => ausDemBuch([], W(i)))).size >= 3);
  assert.equal(ausDemBuch(['a2a4'], W()), null);
});
test('Jede Stufe zieht in jeder Stellung etwas Erlaubtes, auch bei Umwandlung und mitten im Schach', () => {
  const w = W(4);
  for (let i = 0; i < 12; i++) {
    const v = new Verlauf(); const lvl = ['leicht', 'mittel', 'schwer'][i % 3];
    while (!v.ende() && v.zuege.length < 160) {
      // Der Gegner zieht zufällig, so entstehen wilde Stellungen.
      const zug = v.zuege.length % 2 ? v.p.name(w.pick(v.p.legal())) : botSofort(v.zuege, lvl, w, 1500);
      assert.ok(v.weiter(zug), `${lvl} ${zug} in ${v.p.fen()}`);
    }
    if (lvl !== 'leicht') assert.equal(v.ende() && v.ende().sieger, WEISS, `${lvl} gewinnt gegen Zufall nicht`);
  }
});
test('Die stärkere Stufe gewinnt', () => {
  const w = W(7); let a = 0; let b = 0;
  for (let i = 0; i < 10; i++) {
    const [stark, schwach] = i < 6 ? ['mittel', 'leicht'] : ['schwer', 'mittel']; const v = new Verlauf(); let e;
    while (!(e = v.ende())) v.weiter(botSofort(v.zuege, (v.zuege.length % 2 === 0) === (i % 2 === 0) ? stark : schwach, w, 6000));
    if (e.sieger === null) continue;
    if ((e.sieger === WEISS) === (i % 2 === 0)) a++; else b++;
  }
  assert.ok(a >= 8 && b <= 1, `${a} zu ${b}`);
});

test('Er rechnet in kurzen Häppchen: Dazwischen kommt der Browser dran', async () => {
  const zuege = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8'.split(' ');
  const v = new Verlauf(); v.folge(zuege);
  const s = new Suche(new Stellung(v.p.fen())); const lauf = s.vertiefe(); const dauer = []; const ende = performance.now() + 500;
  while (performance.now() < ende) { const a = performance.now(); s.frist = a + 9; if (lauf.next().done) break; dauer.push(performance.now() - a); }
  assert.ok(dauer.length > 10);
  dauer.sort((a, b) => a - b);
  // Die Mitte, nicht die Spitze: Laufen andere Tests daneben, hält auch das Betriebssystem einmal an.
  assert.ok(dauer[Math.floor(dauer.length / 2)] < 30, `Mitte bei ${dauer[Math.floor(dauer.length / 2)]} ms`);
  // Während er denkt, läuft ein anderer Zeitgeber weiter.
  let schlaege = 0; const uhr = setInterval(() => { schlaege++; }, 10);
  const zug = await botZug(zuege, 'schwer', W(), { ms: 300 });
  clearInterval(uhr);
  assert.ok(v.p.finde(zug)); assert.ok(schlaege >= 5, `${schlaege} Schläge`);
});
test('Eine abgebrochene Suche hinterlässt das Brett, wie es war', () => {
  const fen = 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10';
  const p = new Stellung(fen); const s = sofort(p, { knoten: 5000 });
  assert.ok(s.knoten > 5000); assert.equal(p.fen(), fen); assert.equal(p.n, 0);
});
test('Abbrechen: Er hört sofort auf und liefert nichts', async () => {
  let halt = false; const a = performance.now(); setTimeout(() => { halt = true; }, 40);
  assert.equal(await botZug(['a2a3', 'a7a6'], 'schwer', W(), { ms: 5000, stop: () => halt }), null);
  assert.ok(performance.now() - a < 1000);
});
test('Mit wenig Zeit auf der Uhr zieht er schnell', async () => {
  const a = performance.now();
  assert.ok(await botZug(['a2a3', 'a7a6'], 'schwer', W(), { rest: 900 }));
  assert.ok(performance.now() - a < 1000); // sonst wären es 1200
});
test('Der Tipp ist ein guter Zug', async () => {
  assert.equal(await tipp('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6'.split(' '), { ms: 150 }), 'h5f7');
});
test('Remis: Er nimmt an, wenn er schlechter steht, und lehnt ab, wenn er gewinnt', () => {
  const verloren = 'e2e4 e7e5 g1f3 d8h4 f3h4 b8c6'.split(' '); // Schwarz hat die Dame verloren
  assert.equal(nimmtRemis(verloren, SCHWARZ), true); assert.equal(nimmtRemis(verloren, WEISS), false);
  assert.equal(nimmtRemis(verloren.slice(0, -1), SCHWARZ), true); assert.equal(nimmtRemis(verloren.slice(0, -1), WEISS), false);
  assert.equal(nimmtRemis('e2e4 e7e5'.split(' '), SCHWARZ), false); // so früh nicht
});
