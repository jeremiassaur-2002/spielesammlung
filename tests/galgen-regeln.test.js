// Regeln, Wörter und Sicht je Platz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice, RuleError } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { normalize, wordsTotal, chips, problems } from '../src/galgen/config.js';
import { rulesFor, valid, guessProblem, cleanHint, tells } from '../src/galgen/rules.js';
import { WORDS, toWord, wordProblem, same, spellings, letterCount, isLetter } from '../src/galgen/wort.js';
import { withBots } from '../src/galgen/bots.js';

const rules = withBots(rulesFor('h'));
const start = (n = 3, cfg = {}, seed = 1) => {
  const rnd = makeDice(makeRng(seed));
  const s = rules.create({ players: Array.from({ length: n }, (_, i) => ({ id: i ? 'p' + i : 'h', name: 'P' + i, bot: false })), cfg, rnd });
  const act = (seat, a) => rules.act(s, seat, a, rnd);
  const no = (seat, a, re) => assert.throws(() => act(seat, a), (e) => e instanceof RuleError && (!re || re.test(e.message)), JSON.stringify(a));
  return { s, act, no, rnd };
};
// Partie mit festem Wort: Platz `von` hat es sich ausgedacht.
const withWord = (w, n = 3, cfg = {}) => { const T = start(n, cfg); T.von = T.s.turn; T.act(T.von, { t: 'wort', w, h: 'ein Tier' }); return T; };

test('Eingaben werden zu Großbuchstaben, ß und Umlaute bleiben eigene Buchstaben', () => {
  assert.equal(toWord(' Straße '), 'STRAßE'); assert.equal(toWord('GROẞ'), 'GROß'); assert.equal(toWord('Café'), 'CAFE');
  assert.equal(toWord('U\u0308bung'), 'ÜBUNG'); assert.equal(toWord('Tic  Tac - Toe'), 'TIC TAC-TOE'); assert.equal(toWord('Garçon'), 'GARCON');
  for (const x of ['a1', 'a_b', '<b>', 'кот', 'a.b', "geht's", '😀😀😀', null, 7, {}, 'x'.repeat(200)]) assert.equal(toWord(x), null, String(x));
  assert.equal(wordProblem('HAUS'), null); assert.equal(wordProblem('E-MAIL'), null);
  for (const w of [null, '', 'AB', 'AAA', '-AB-C', 'A--BC', 'ABCDEFGHIJKLMNOPQRSTUVW', 'A B C D E F G H I J K L M N']) assert.ok(wordProblem(w), String(w));
  assert.ok(same('STRASSE', 'STRAßE') && same('TICTACTOE', 'TIC TAC-TOE') && same('AEPFEL', 'ÄPFEL') && !same('HAUS', 'MAUS'));
  assert.ok(spellings('STRASSE').includes('STRAßE') && spellings('ÄPFEL').includes('AEPFEL'));
});

test('Wörterliste: jedes Wort ist gültig, keins doppelt, drei gleich große Stufen', () => {
  assert.ok(WORDS.length > 450, String(WORDS.length));
  for (const x of WORDS) { assert.ok(x.w && !wordProblem(x.w), JSON.stringify(x)); assert.ok(!tells(x.art, x.w), `${x.w}: ${x.art}`); }
  const seen = new Map(); for (const x of WORDS) { assert.ok(!seen.has(x.w), x.w + ' steht doppelt'); seen.set(x.w, 1); }
  const n = (l) => WORDS.filter((x) => x.lvl === l).length;
  assert.ok(Math.abs(n('leicht') - n('schwer')) < 5);
  const avg = (l) => WORDS.filter((x) => x.lvl === l).reduce((a, x) => a + x.m, 0) / n(l);
  assert.ok(avg('leicht') < avg('mittel') && avg('mittel') < avg('schwer'));
});

test('Einstellungen kommen mit jedem fremden Inhalt klar', () => {
  const std = normalize();
  assert.deepEqual([std.bild, std.quelle, std.fehler, std.weiter, std.zeit], ['maennchen', 'reihum', 7, 'naechster', 0]);
  for (const x of [null, 7, 'x', [], { fehler: 99, bild: '<b>', runden: '2', zeit: -1, weiter: {} }]) assert.deepEqual(normalize(x), std);
  assert.equal(wordsTotal(normalize({ runden: 2 }), 5), 10); assert.equal(wordsTotal(normalize({ quelle: 'computer', anzahl: 3 }), 5), 3);
  assert.ok(chips(normalize({ bild: 'schneemann', weiter: 'nochmal', zeit: 20, runden: 3, fehler: 10 })).every((x) => typeof x === 'string'));
  assert.equal(problems(std, 2).length, 0); assert.equal(problems(std, 1).length, 1);
});

test('Reihum denkt sich jeder ein Wort aus, danach raten nur die anderen', () => {
  const T = start(3);
  const a = T.s.turn;
  assert.equal(T.s.phase, 'wort'); assert.equal(T.s.total, 3);
  T.no((a + 1) % 3, { t: 'wort', w: 'Hund' }, /nicht dran/);
  T.no(a, { t: 'wort', w: 'H1' }, /Buchstaben/); T.no(a, { t: 'wort', w: 'ab' }, /mindestens/); T.no(a, { t: 'wort' });
  T.no(a, { t: 'wort', w: 'Hund', h: 'der Hund' }, /verrät/); T.no(a, { t: 'wort', w: 'Hund', h: {} });
  T.act(a, { t: 'wort', w: 'Hund', h: '  ein\n Tier ' });
  assert.equal(T.s.tipp, 'ein Tier');
  assert.deepEqual(rules.turn(T.s), [(a + 1) % 3]);
  T.no(a, { t: 'b', b: 'E' }, /nicht dran/);
  T.act((a + 1) % 3, { t: 'b', b: 'X' }); assert.equal(T.s.turn, (a + 2) % 3);
  T.act((a + 2) % 3, { t: 'b', b: 'Y' }); assert.equal(T.s.turn, (a + 1) % 3, 'wer das Wort kennt, wird übersprungen');
});

test('Richtig geraten: ein Punkt je Buchstabe, dann der Nächste oder auf Wunsch derselbe', () => {
  const T = withWord('Banane'); const g = T.s.turn;
  T.act(g, { t: 'b', b: 'A' });
  assert.equal(T.s.p[g].pkt, 1); assert.notEqual(T.s.turn, g); assert.equal(T.s.fehler, 0);
  assert.deepEqual(rules.view(T.s, g).wort, ['', 'A', '', 'A', '', '']); assert.deepEqual(T.s.last, { seat: g, b: 'A', n: 2 });
  T.no(T.s.turn, { t: 'b', b: 'A' }, /schon dran/);
  for (const b of ['a', 'AB', '', null, 7, '1']) T.no(T.s.turn, { t: 'b', b });
  const U = withWord('Banane', 3, { weiter: 'nochmal' }); const h = U.s.turn;
  U.act(h, { t: 'b', b: 'A' }); assert.equal(U.s.turn, h);
  U.act(h, { t: 'b', b: 'X' }); assert.notEqual(U.s.turn, h); assert.equal(U.s.fehler, 1);
});

test('Wer das Wort löst, bekommt 3 Punkte, mit dem letzten Buchstaben oder dem ganzen Wort', () => {
  const T = withWord('Hase', 2); const g = T.s.turn;
  for (const b of 'HAS') T.act(g, { t: 'b', b });
  T.act(g, { t: 'b', b: 'E' });
  assert.equal(T.s.phase, 'offen'); assert.equal(T.s.p[g].pkt, 6); assert.equal(T.s.p[T.von].pkt, 0); assert.equal(T.s.res.by, g);
  const U = withWord('Straße', 2); const h = U.s.turn;
  U.act(h, { t: 'b', b: 'S' }); U.act(h, { t: 'w', w: 'strasse' });
  assert.equal(U.s.phase, 'offen'); assert.equal(U.s.p[h].pkt, 4);
});

test('Falsches Wort kostet einen Fehler, Tippfehler werden vorher abgefangen', () => {
  const T = withWord('Hase', 2); const g = T.s.turn;
  T.act(g, { t: 'b', b: 'A' }); T.act(g, { t: 'b', b: 'N' });
  T.no(g, { t: 'w', w: 'Hasen' }, /4 Buchstaben, deins hat 5/); T.no(g, { t: 'w', w: 'Kuh!' }); T.no(g, { t: 'w', w: 'Hose' }, /passt nicht/);
  T.no(g, { t: 'w', w: 'Kahn' }, /passt nicht/); T.no(g, { t: 'w', w: '' }); T.no(g, { t: 'w' });
  T.act(g, { t: 'w', w: 'Vase' });
  assert.equal(T.s.fehler, 2); assert.deepEqual(T.s.last, { seat: g, w: 'VASE', n: 0 });
  T.no(g, { t: 'w', w: 'vase' }, /schon falsch/);
  assert.equal(guessProblem(rules.view(T.s, g), 'NASE'), 'Das passt nicht zu den Buchstaben, die schon da sind');
});

test('Zu viele Fehler: Wer sich das Wort ausgedacht hat, bekommt 3 Punkte', () => {
  const T = withWord('Hase', 3, { fehler: 5 });
  for (const b of 'XYZQJ') T.act(T.s.turn, { t: 'b', b });
  assert.equal(T.s.phase, 'offen'); assert.equal(T.s.res.by, null); assert.equal(T.s.p[T.von].pkt, 3);
  assert.deepEqual(rules.view(T.s, T.s.need[0]).wort, [...'HASE']);
});

test('Weiter, wenn alle Menschen getippt haben oder die Zeit um ist; am Ende Plätze und neue Partie', () => {
  const T = withWord('Hase', 2);
  const solve = () => { const g = T.s.turn; T.act(g, { t: 'w', w: T.s.wort }); };
  solve();
  T.act(0, { t: 'weiter' }); T.no(0, { t: 'weiter' }); T.act(1, { t: 'weiter' });
  assert.equal(T.s.phase, 'wort'); assert.equal(T.s.nr, 2); assert.notEqual(T.s.von, T.von);
  T.no(T.s.turn, { t: 'wort', w: 'hase' }, /schon/);
  T.act(T.s.turn, { t: 'wort', w: 'Igel' }); solve();
  assert.ok(rules.auto(T.s).ms > 0); T.act(-1, { t: 'weiter' });
  assert.ok(rules.over(T.s)); assert.deepEqual(rules.view(T.s, 0).places, [1, 1]);
  T.no(1, { t: 'nochmal' }, /Spielleiter/); T.act(0, { t: 'nochmal' });
  assert.equal(T.s.phase, 'wort'); assert.deepEqual(T.s.p.map((p) => p.pkt), [0, 0]); assert.deepEqual(T.s.p.map((p) => p.siege), [1, 1]);
  T.no(-1, { t: 'wort', w: 'Maus' }); T.no(0, { t: 'toString' }); T.no(0, { t: 'constructor' });
});

test('Wörter vom Computer: alle raten, keiner bekommt Punkte für ein ungelöstes', () => {
  const T = start(3, { quelle: 'computer', anzahl: 3, schwere: 'schwer', fehler: 5 });
  assert.equal(T.s.phase, 'raten'); assert.equal(T.s.von, null); assert.equal(WORDS.find((x) => x.w === T.s.wort).lvl, 'schwer');
  const seen = [];
  for (let i = 0; i < 3; i++) { seen.push(T.s.wort); for (const b of 'QXYÖVJWZPKÜÄ') if (T.s.phase === 'raten' && !T.s.wort.includes(b)) T.act(T.s.turn, { t: 'b', b }); assert.equal(T.s.phase, 'offen'); T.act(-1, { t: 'weiter' }); }
  assert.equal(new Set(seen).size, 3); assert.equal(T.s.phase, 'ende'); assert.deepEqual(T.s.p.map((p) => p.pkt), [0, 0, 0]);
});

test('Keine Sicht verrät das Wort, solange geraten wird', () => {
  for (const cfg of [{}, { quelle: 'computer' }]) for (let seed = 1; seed < 40; seed++) {
    const T = start(4, cfg, seed);
    const word = cfg.quelle ? T.s.wort : 'XYLOFONSPIELER';
    if (!cfg.quelle) {
      for (const seat of [0, 1, 2, 3, null]) assert.ok(valid(rules.view(T.s, seat)));
      T.act(T.s.turn, { t: 'wort', w: word });
    }
    let k = 0;
    while (T.s.phase === 'raten') {
      for (const seat of [0, 1, 2, 3, null]) {
        const v = rules.view(T.s, seat); const all = JSON.stringify(v);
        assert.ok(valid(v));
        if (seat === T.s.von && seat !== null) { assert.equal(v.geheim, word); continue; }
        assert.ok(!all.includes(word), all); assert.equal(v.geheim, null); assert.deepEqual(v.schon, []);
        v.wort.forEach((c, i) => { if (isLetter(word[i])) assert.equal(c, T.s.ri.includes(word[i]) ? word[i] : ''); });
      }
      T.act(T.s.turn, { t: 'b', b: 'ENISRATDHULCGMOBWFKZPVÜÄÖJßXQY'[k++] });
    }
    assert.ok(valid(rules.view(T.s, null)));
  }
});

test('Fremde Hinweise: eine Zeile, höchstens 30 Zeichen, das Wort steckt nicht drin', () => {
  assert.equal(cleanHint('a\u202eb\n\tc'), 'a b c'); assert.equal([...cleanHint('😀'.repeat(50))].length, 30); assert.equal(cleanHint(7), '');
  assert.ok(tells('Hund', 'HUND') && tells('Mein Schlagzeuglehrer', 'SCHLAGZEUG') && !tells('ein weißer Fleck', 'EIS') && !tells('ein Tier', 'TIGER'));
});

test('Eine kaputte Sicht wird nicht gezeichnet', () => {
  const T = withWord('Hase'); const v = rules.view(T.s, 0);
  assert.ok(valid(v));
  for (const bad of [null, {}, { ...v, wort: ['<b>'] }, { ...v, fa: ['<'] }, { ...v, turn: 9 }, { ...v, tipp: 'x'.repeat(100) }, { ...v, last: { seat: 0, n: 1, w: '<img>' } }, { ...v, plus: [] }, { ...v, fehler: 99 }, { ...v, phase: 'offen' }, { ...v, p: [] }]) assert.ok(!valid(bad));
  assert.equal(letterCount('A-B C'), 3);
});
