// Schach: das Brett. Zugzahlen (perft) bekannter Stellungen, Rochade, en passant, Umwandlung, Schreibweise, Material.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Stellung, START, SCHWARZ } from '../src/schach/brett.js';

const perft = (p, d) => {
  if (!d) return 1;
  let n = 0;
  for (const m of p.legal()) { if (d === 1) { n++; continue; } p.zieh(m); n += perft(p, d - 1); p.zurueck(); }
  return n;
};
const names = (p) => p.legal().map((m) => p.name(m)).sort();
const from = (p, sq) => names(p).filter((x) => x.startsWith(sq)).map((x) => x.slice(2)).sort();
const play = (p, text) => { for (const x of text.split(' ')) { const m = p.finde(x); assert.ok(m, `${x} geht nicht in ${p.fen()}`); p.zieh(m); } return p; };
const san = (p, x) => { const m = p.finde(x); assert.ok(m, x); return p.san(m); };

// Die Zahlen sind seit Jahrzehnten bekannt (chessprogramming.org, Perft Results). Sie decken Rochade durch Schach, en passant
// mit Fesselung, Umwandlung und Doppelschach ab.
const KNOWN = [
  ['Grundstellung', START, [20, 400, 8902]],
  ['Rochaden und Fesselungen', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['en passant mit Fesselung in der Reihe', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['Umwandlung mit Schach', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['Umwandlung durch Schlagen', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['Mittelspiel', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
  ['Viele Umwandlungen', 'n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - - 0 1', [24, 496, 9483, 182838]],
];
for (const [name, fen, counts] of KNOWN) test(`Zugzahlen: ${name}`, () => {
  const p = new Stellung(fen);
  counts.forEach((n, i) => assert.equal(perft(p, i + 1), n, `Tiefe ${i + 1}`));
  assert.equal(p.fen(), fen);
});

test('Hinziehen und zurücknehmen lässt nichts übrig: Stellung, Schlüssel, Bewertung', () => {
  for (const [, fen] of KNOWN) {
    const p = new Stellung(fen);
    const look = () => JSON.stringify([p.fen(), p.k1, p.k2, p.mg, p.eg, p.masse, [...p.koenig]]);
    const walk = (d) => {
      const a = look();
      for (const m of p.legal()) {
        p.zieh(m);
        // Mitgerechnet muss dasselbe herauskommen wie neu aufgebaut.
        const q = new Stellung(p.fen());
        assert.deepEqual([p.k1, p.k2, p.mg, p.eg, p.masse], [q.k1, q.k2, q.mg, q.eg, q.masse], p.fen());
        if (d > 1) walk(d - 1);
        p.zurueck();
        assert.equal(look(), a);
      }
    };
    walk(2);
  }
});

test('Rochade: beide Seiten, beide Farben, der Turm springt mit', () => {
  const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  assert.ok(from(new Stellung(fen), 'e1').includes('g1') && from(new Stellung(fen), 'e1').includes('c1'));
  assert.equal(play(new Stellung(fen), 'e1g1').fen(), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1');
  assert.equal(play(new Stellung(fen), 'e1c1').fen(), 'r3k2r/8/8/8/8/8/8/2KR3R b kq - 1 1');
  assert.equal(play(new Stellung(fen.replace(' w ', ' b ')), 'e8g8').fen(), 'r4rk1/8/8/8/8/8/8/R3K2R w KQ - 1 2');
  assert.equal(play(new Stellung(fen.replace(' w ', ' b ')), 'e8c8').fen(), '2kr3r/8/8/8/8/8/8/R3K2R w KQ - 1 2');
  assert.equal(san(new Stellung(fen), 'e1g1'), '0-0');
  assert.equal(san(new Stellung(fen), 'e1c1'), '0-0-0');
});
test('Rochade geht nicht: im Schach, über ein bedrohtes Feld, auf ein bedrohtes Feld, mit Figur dazwischen', () => {
  const king = (fen) => from(new Stellung(fen), 'e1').filter((x) => x === 'g1' || x === 'c1');
  assert.deepEqual(king('4k3/8/8/8/4r3/8/8/R3K2R w KQ - 0 1'), []); // im Schach
  assert.deepEqual(king('4k3/8/8/8/5r2/8/8/R3K2R w KQ - 0 1'), ['c1']); // f1 bedroht
  assert.deepEqual(king('4k3/8/8/8/6r1/8/8/R3K2R w KQ - 0 1'), ['c1']); // g1 bedroht
  assert.deepEqual(king('4k3/8/8/8/3r4/8/8/R3K2R w KQ - 0 1'), ['g1']); // d1 bedroht
  assert.deepEqual(king('4k3/8/8/8/1r6/8/8/R3K2R w KQ - 0 1'), ['c1', 'g1']); // b1 bedroht schadet nicht
  assert.deepEqual(king('4k3/8/8/8/7r/8/8/R3K2R w KQ - 0 1'), ['c1', 'g1']); // bedrohter Turm schadet nicht
  assert.deepEqual(king('4k3/8/8/8/8/8/8/RN2K1NR w KQ - 0 1'), []); // Springer im Weg
  assert.deepEqual(king('4k3/8/8/8/8/8/8/R3K2R w - - 0 1'), []); // Recht verbraucht
});
test('Das Recht zur Rochade ist weg, wenn König oder Turm gezogen hat oder der Turm geschlagen wurde', () => {
  const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  const rights = (moves) => play(new Stellung(fen), moves).fen().split(' ')[2];
  assert.equal(rights('e1e2 e8e7 e2e1 e7e8'), '-');
  assert.equal(rights('h1h2 a8b8 h2h1 b8a8'), 'Qk');
  assert.equal(rights('a1a8'), 'Kk'); // Turm schlägt Turm: Beide Seiten verlieren ein Recht
  assert.deepEqual(from(play(new Stellung(fen), 'h1h2 a8b8 h2h1 b8a8'), 'e1').filter((x) => 'c1g1'.includes(x)), ['c1']);
});

test('En passant: nur sofort, nur nach dem Doppelschritt, und nicht, wenn der eigene König dann im Schach steht', () => {
  const p = play(new Stellung(START), 'e2e4 a7a6 e4e5 d7d5');
  assert.ok(from(p, 'e5').includes('d6'));
  assert.equal(p.san(p.finde('e5d6')), 'exd6');
  assert.equal(play(p, 'e5d6').fen(), 'rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3');
  // Einen Zug später ist es zu spät
  assert.ok(!from(play(new Stellung(START), 'e2e4 a7a6 e4e5 d7d5 h2h3 h7h6'), 'e5').includes('d6'));
  // Zwei Einzelschritte zählen nicht
  assert.ok(!from(play(new Stellung(START), 'e2e4 d7d6 e4e5 a7a6 h2h3 d6d5'), 'e5').includes('d6'));
  // Beide Bauern verschwinden aus der Reihe, dann schlägt der Turm den König
  assert.ok(!from(new Stellung('8/8/8/K2Pp2r/8/8/8/7k w - e6 0 1'), 'd5').includes('e6'));
  // Schwarz ebenso
  assert.ok(from(play(new Stellung(START), 'a2a3 d7d5 a3a4 d5d4 e2e4'), 'd4').includes('e3'));
  // En passant als einzige Rettung vor dem Schach
  assert.deepEqual(names(new Stellung('8/8/8/2k5/3Pp3/8/8/4K3 b - d3 0 1')).filter((x) => x === 'e4d3'), ['e4d3']);
});

test('Umwandlung: vier Figuren, geradeaus und beim Schlagen, sonst bleibt der Bauer kein Bauer', () => {
  const p = new Stellung('1n5k/P7/8/8/8/8/8/K7 w - - 0 1');
  assert.deepEqual(from(p, 'a7'), ['a8d', 'a8l', 'a8s', 'a8t', 'b8d', 'b8l', 'b8s', 'b8t']);
  assert.equal(p.finde('a7a8'), 0);
  assert.equal(p.finde('a7a8k'), 0);
  assert.equal(p.finde('a7a8b'), 0);
  assert.equal(san(p, 'a7a8d'), 'a8D');
  assert.equal(san(p, 'a7b8t'), 'axb8T+');
  assert.equal(play(p, 'a7a8s').fen(), 'Nn5k/8/8/8/8/8/8/K7 b - - 0 1');
});

test('Matt, Patt und Schach', () => {
  const mate = play(new Stellung(START), 'f2f3 e7e5 g2g4 d8h4');
  assert.equal(mate.legal().length, 0); assert.ok(mate.schach());
  const stale = new Stellung('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(stale.legal().length, 0); assert.ok(!stale.schach());
  // Gefesselte Figur und Doppelschach: Nur der König darf ziehen
  assert.deepEqual(names(new Stellung('4k3/8/8/8/4r3/5n2/8/4KR2 w - - 0 1')).map((x) => x.slice(0, 2)).filter((x) => x !== 'e1'), []);
  assert.deepEqual(from(new Stellung('4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1'), 'e2'), []);
});

test('Schreibweise: Zeile, Reihe oder beides, wenn zwei dorthin können, dazu Schach und Matt', () => {
  assert.equal(san(new Stellung(START), 'g1f3'), 'Sf3');
  assert.equal(san(new Stellung('4k3/8/8/8/8/8/8/R3K2R w - - 0 1'), 'a1d1'), 'Td1');
  assert.equal(san(new Stellung('4k3/8/8/8/8/5K2/8/R6R w - - 0 1'), 'a1d1'), 'Tad1');
  assert.equal(san(new Stellung('R7/4k3/8/8/8/5K2/8/R7 w - - 0 1'), 'a1a4'), 'T1a4');
  assert.equal(san(new Stellung('8/8/1k6/8/4Q2Q/8/6K1/7Q w - - 0 1'), 'h4e1'), 'Dh4e1');
  // Der zweite Springer ist gefesselt und darf gar nicht dorthin: kein Zusatz
  assert.equal(san(new Stellung('4k3/4r3/8/8/8/8/N3N3/4K3 w - - 0 1'), 'a2c3'), 'Sc3');
  assert.equal(san(play(new Stellung(START), 'f2f3 e7e5 g2g4'), 'd8h4'), 'Dh4#');
  assert.equal(san(new Stellung('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'), 'e4d5'), 'exd5');
});

test('Zu wenig Material', () => {
  const dead = (fen) => new Stellung(fen).totesMaterial();
  for (const fen of ['4k3/8/8/8/8/8/8/4K3 w - - 0 1', '4k3/8/8/8/8/8/8/4KB2 w - - 0 1', '4k1n1/8/8/8/8/8/8/4K3 w - - 0 1', '2b1k3/8/8/8/8/8/8/4KB2 w - - 0 1']) assert.ok(dead(fen), fen);
  for (const fen of ['5bk1/8/8/8/8/8/8/4KB2 w - - 0 1', '4k1n1/8/8/8/8/8/8/4KB2 w - - 0 1', '4k1n1/8/8/8/8/8/8/4K1N1 w - - 0 1', '4k3/8/8/8/8/8/8/4KNN1 w - - 0 1', '4k3/8/8/8/8/8/P7/4K3 w - - 0 1', '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', '4k3/8/8/8/8/8/8/4KBN1 w - - 0 1']) assert.ok(!dead(fen), fen);
  // Kann eine Seite überhaupt noch mattsetzen? Zählt, wenn dem anderen die Zeit ausgeht.
  const can = (fen, f) => new Stellung(fen).kannMatt(f);
  assert.ok(!can('4k3/pppppppp/8/8/8/8/8/4K3 w - - 0 1', 0)); // Weiß hat nur den König
  assert.ok(can('4k3/pppppppp/8/8/8/8/8/4K3 w - - 0 1', SCHWARZ));
  assert.ok(can('4k3/p7/8/8/8/8/8/4K1N1 w - - 0 1', 0)); // mit Hilfe des schwarzen Bauern möglich
  assert.ok(!can('3qk3/8/8/8/8/8/8/4K1N1 w - - 0 1', 0));
  assert.ok(can('4k2r/8/8/8/8/8/8/4K1N1 w - - 0 1', 0));
  assert.ok(!can('4k2r/8/8/8/8/8/8/4KB2 w - - 0 1', 0));
  assert.ok(can('4k1n1/8/8/8/8/8/8/4KB2 w - - 0 1', 0));
});

test('Gleiche Stellung nur mit gleichen Rechten: Rochade und en passant zählen mit', () => {
  const key = (fen) => new Stellung(fen).schluessel();
  assert.notEqual(key('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), key('r3k2r/8/8/8/8/8/8/R3K2R w KQk - 0 1'));
  assert.equal(key('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), key('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 9 20'));
  // En passant wäre möglich: andere Stellung
  assert.notEqual(key('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'), key('4k3/8/8/3pP3/8/8/8/4K3 w - - 0 1'));
  // Der Bauer ist gefesselt, en passant also gar nicht möglich: dieselbe Stellung
  assert.equal(key('4r2k/8/8/3pP3/8/8/8/4K3 w - d6 0 1'), key('4r2k/8/8/3pP3/8/8/8/4K3 w - - 0 1'));
});
