// Uno-Regeln je Version an gestellten Lagen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, applyMut, claimsNow, next, legalFor, face, topOf, waiting, partner } from '../src/uno/engine.js';
import { colorOf, isWild } from '../src/uno/cards.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));

// Stellt eine Lage: Hände und oberste Karte nach Kartenbild, der Rest liegt im Stapel. Platz 0 ist dran.
// '*' vor dem Kartenbild verlangt eine markierte Karte (Lügenkarte, Tausch-Zeichen).
function rig(variant, hands, top, cfg = {}, pile = []) {
  const s = createGame({ seed: 11, players: people(hands.length), cfg: { variant, ...cfg } });
  const free = new Set(s.faces.map((_, i) => i));
  const get = (want) => {
    const m = want[0] === '*' ? 1 : 0; const f = m ? want.slice(1) : want;
    for (const id of free) if (s.faces[id] === f && (!s.mark || s.mark[id] === m)) { free.delete(id); return id; }
    throw new Error('keine Karte ' + want);
  };
  s.hands = hands.map((h) => h.map(get));
  s.disc = [{ id: get(top) }];
  const next = pile.map(get);
  s.pile = [...free, ...next.reverse()];
  Object.assign(s, { color: colorOf(top), turn: 0, dir: 1, phase: 'turn', pending: null, press: null, give: null, dealer: hands.length - 1, open: null, aside: [] });
  s.out = s.out.map(() => false);
  s.ev = [];
  return s;
}
const id = (s, seat, f) => s.hands[seat].find((x) => face(s, x) === f);
const play = (s, seat, f, o = {}) => applyAction(s, { t: 'play', seat, card: id(s, seat, f), ...o });
const len = (s) => s.hands.map((h) => h.length);
const F = ['r:1', 'r:2', 'r:3'];

test('Klassisch: +2 trifft den Nächsten, gestapelt wird die Summe weitergegeben', () => {
  let s = rig('klassik', [['r:d2', ...F], ['b:d2', 'g:1', 'g:2'], ['y:1', 'y:2', 'y:3']], 'r:9');
  s = play(s, 0, 'r:d2');
  assert.equal(s.turn, 1); assert.equal(s.pending.n, 2);
  s = play(s, 1, 'b:d2');
  // Platz 2 hat keine Ziehkarte: Die Strafe löst sich sofort auf, dann ist Platz 0 dran.
  assert.equal(s.pending, null); assert.deepEqual(len(s), [3, 2, 7]); assert.equal(s.turn, 0);
});

test('Klassisch ohne Stapeln: +2 wirkt sofort', () => {
  let s = rig('klassik', [['r:d2', ...F], ['b:d2', 'g:1'], ['y:1', 'y:2']], 'r:9', { stack: false });
  s = play(s, 0, 'r:d2');
  assert.deepEqual(len(s), [3, 4, 2]); assert.equal(s.turn, 2);
});

test('Klassisch: auf +4 hilft keine +2, auf +2 aber eine +4', () => {
  let s = rig('klassik', [['w:wd4', 'g:1', 'g:2'], ['r:d2', 'w:wd4', 'b:1'], ['y:1', 'y:2']], 'r:9');
  s = play(s, 0, 'w:wd4', { color: 'b' });
  assert.deepEqual(legalFor(s, 1).plays.map((x) => face(s, x)), ['w:wd4']);
});

test('+4 anzweifeln: geblufft zieht der Spieler selbst, sonst der Zweifler 2 mehr', () => {
  let s = rig('klassik', [['w:wd4', 'r:1', 'g:2'], ['b:1', 'b:2'], ['y:1', 'y:2']], 'r:9');
  s = applyAction(play(s, 0, 'w:wd4', { color: 'b' }), { t: 'doubt', seat: 1 });
  assert.deepEqual(len(s), [6, 2, 2]); assert.equal(s.turn, 1); assert.equal(s.color, 'b');
  s = rig('klassik', [['w:wd4', 'g:1', 'g:2'], ['b:1', 'b:2'], ['y:1', 'y:2']], 'r:9');
  s = applyAction(play(s, 0, 'w:wd4', { color: 'b' }), { t: 'doubt', seat: 1 });
  assert.deepEqual(len(s), [2, 8, 2]); assert.equal(s.turn, 2);
});

test('Ziehen: passende Karte darf sofort gelegt werden, sonst ist der Nächste dran', () => {
  let s = rig('klassik', [['g:1'], ['b:1', 'b:2']], 'r:9', {}, ['r:5']);
  s = applyAction(s, { t: 'draw', seat: 0 });
  assert.equal(s.phase, 'drawn'); assert.equal(face(s, s.drawn), 'r:5');
  assert.throws(() => play(s, 0, 'g:1'));
  assert.equal(applyAction(s, { t: 'pass', seat: 0 }).turn, 1);
  s = applyAction(rig('klassik', [['g:1'], ['b:1', 'b:2']], 'r:9', {}, ['b:5']), { t: 'draw', seat: 0 });
  assert.equal(s.turn, 1); assert.equal(s.phase, 'turn');
});

test('Ziehen, bis etwas passt', () => {
  const s = applyAction(rig('klassik', [['g:1'], ['b:1', 'b:2']], 'r:9', { until: true }, ['b:5', 'g:3', 'y:9']), { t: 'draw', seat: 0 });
  assert.equal(s.hands[0].length, 4); assert.equal(face(s, s.drawn), 'y:9');
  assert.throws(() => applyAction(s, { t: 'pass', seat: 0 }));
});

test('Aussetzen und Richtungswechsel, zu zweit bleibt man dran', () => {
  let s = rig('klassik', [['r:skip', 'r:rev', ...F], ['b:1'], ['y:1']], 'r:9');
  assert.equal(play(s, 0, 'r:skip').turn, 2);
  assert.equal(play(s, 0, 'r:rev').turn, 2);
  s = rig('klassik', [['r:skip', 'r:rev', ...F], ['b:1']], 'r:9');
  assert.equal(play(s, 0, 'r:skip').turn, 0);
  assert.equal(play(s, 0, 'r:rev').turn, 0);
});

test('7 tauscht, 0 gibt in Spielrichtung weiter', () => {
  let s = rig('klassik', [['r:7', 'r:0', 'r:1'], ['b:1', 'b:2', 'b:3', 'b:4'], ['y:1']], 'r:9', { seven0: true });
  assert.throws(() => play(s, 0, 'r:7'), /Mitspieler/);
  assert.throws(() => play(s, 0, 'r:7', { target: 0 }), /Mitspieler/);
  assert.deepEqual(len(play(s, 0, 'r:7', { target: 1 })), [4, 2, 1]);
  assert.deepEqual(len(play(s, 0, 'r:0')), [1, 2, 4]);
});

test('Dazwischenwerfen nur mit genau gleicher Karte, danach geht es dort weiter', () => {
  const s = rig('klassik', [['g:1', 'g:2'], ['b:1', 'r:4'], ['r:9', 'y:1'], ['b:4', 'b:5']], 'r:9', { jump: true });
  assert.throws(() => play(s, 1, 'r:4'));
  const t = play(s, 2, 'r:9');
  assert.equal(t.turn, 3); assert.equal(t.hands[2].length, 1);
});

test('UNO-Knopf: vergessen und erwischt kostet 2 Karten, nach dem nächsten Zug nicht mehr', () => {
  const s = rig('klassik', [['r:1', 'r:2'], ['r:3', 'b:1', 'b:2'], ['y:1', 'y:2']], 'r:9', { uno: true });
  const t = play(s, 0, 'r:1');
  assert.equal(t.open, 0);
  assert.deepEqual(len(applyAction(t, { t: 'catch', seat: 2 })), [3, 3, 2]);
  assert.throws(() => applyAction(applyAction(t, { t: 'uno', seat: 0 }), { t: 'catch', seat: 2 }));
  assert.throws(() => applyAction(play(t, 1, 'r:3'), { t: 'catch', seat: 2 }));
  assert.equal(play(applyAction(s, { t: 'uno', seat: 0 }), 0, 'r:1').open, null);
  assert.throws(() => applyAction(t, { t: 'catch', seat: 0 }), undefined, 'sich selbst erwischen geht nicht');
});

test('Rundenende: letzte +2 trifft noch, Punkte zählen die Hände der anderen', () => {
  const s = play(rig('klassik', [['r:d2'], ['b:5'], ['w:w', 'g:3']], 'r:9', { length: 'punkte' }, ['g:1', 'g:2']), 0, 'r:d2');
  assert.equal(s.phase, 'end'); assert.deepEqual(s.winners, [0]);
  assert.equal(s.scores[0], 5 + 1 + 2 + 50 + 3); assert.equal(s.final, false);
  const t = applyAction(s, { t: 'next' });
  assert.equal(t.round, 2); assert.equal(t.scores[0], 61);
});

test('Flip dreht Ablage, Stapel und Hände; dunkle Regeln gelten', () => {
  let s = rig('flip', [['r:flip', 'r:1', 'g:4'], ['b:1', 'b:2'], ['y:1', 'y:2']], 'r:9');
  const under = s.disc[0].id;
  s = play(s, 0, 'r:flip');
  assert.equal(s.side, 1); assert.equal(topOf(s), s.dark[under]); assert.equal(s.color, colorOf(s.dark[under]));
  assert.equal(s.turn, 1);
  assert.ok(s.hands.flat().every((x) => 'ptovw'.includes(face(s, x)[0])));
});

test('Flip: Farbe ziehen läuft, bis die Farbe kommt', () => {
  let s = rig('flip', [['r:1', 'r:2'], ['b:1', 'b:2'], ['y:1', 'y:2']], 'r:9', { doubt: false });
  s.side = 1; s.color = colorOf(topOf(s));
  const wdc = s.pile.find((x) => s.dark[x] === 'w:wdc');
  s.pile = s.pile.filter((x) => x !== wdc); s.hands[0].push(wdc);
  s = applyAction(s, { t: 'play', seat: 0, card: wdc, color: 'p' });
  assert.equal(colorOf(face(s, s.hands[1].at(-1))), 'p');
  assert.equal(s.hands[1].slice(2, -1).filter((x) => colorOf(face(s, x)) === 'p').length, 0);
  assert.equal(s.turn, 2);
});

test('Extreme: Drück 2 Mal lässt zweimal drücken, Alle ablegen räumt die Farbe ab', () => {
  let s = rig('extreme', [['r:h2', 'r:all', 'r:3', 'r:4', 'b:2'], ['b:1', 'b:2'], ['y:1', 'y:2']], 'r:9');
  let t = play(s, 0, 'r:h2');
  assert.equal(t.phase, 'press'); assert.deepEqual(waiting(t), [1]);
  t = applyAction(applyAction(t, { t: 'press', seat: 1 }), { t: 'press', seat: 1 });
  assert.equal(t.turn, 2); assert.equal(t.phase, 'turn');
  t = play(s, 0, 'r:all');
  assert.deepEqual(len(t), [1, 2, 2]); assert.equal(topOf(t), 'r:all');
});

test('Extreme: Kartenwerferwahl drückt der Spieler für einen anderen', () => {
  let s = rig('extreme', [['w:whit', 'r:3', 'b:2'], ['b:1'], ['y:1', 'y:2']], 'r:9');
  s = play(s, 0, 'w:whit', { color: 'g', target: 2 });
  assert.deepEqual(waiting(s), [0]); assert.equal(s.press.to, 2);
  s = applyAction(applyAction(s, { t: 'press', seat: 0 }), { t: 'press', seat: 0 });
  assert.equal(s.turn, 1); assert.equal(s.hands[1].length, 1); assert.equal(s.color, 'g');
});

test('No Mercy: ab 25 Karten ist man raus, der Letzte gewinnt mit 250 Punkten je Ausgeschiedenem', () => {
  const many = ['b:1', 'b:2', 'b:3', 'b:4', 'b:5', 'b:6', 'b:7', 'b:8', 'g:1', 'g:2', 'g:3', 'g:4', 'g:5', 'g:6', 'g:7'];
  const s = play(rig('nomercy', [['w:wd10', 'r:1', 'r:2'], many], 'r:9', { length: 'punkte' }), 0, 'w:wd10', { color: 'b' });
  assert.equal(s.phase, 'end'); assert.deepEqual(s.winners, [0]); assert.deepEqual(s.out, [false, true]); assert.equal(s.scores[0], 250);
});

test('No Mercy: Stapeln nur mit gleich viel oder mehr, Farbe egal', () => {
  const s = play(rig('nomercy', [['r:d4', ...F], ['b:d2', 'g:d4', 'w:wd6', 'w:wd10', 'w:wr4'], ['y:1', 'y:2']], 'r:9'), 0, 'r:d4');
  assert.deepEqual(legalFor(s, 1).plays.map((x) => face(s, x)).sort(), ['g:d4', 'w:wd10', 'w:wd6', 'w:wr4']);
  const t = play(s, 1, 'w:wr4', { color: 'g' });
  assert.deepEqual(len(t), [11, 4, 2]); assert.equal(t.turn, 2);
});

test('No Mercy: Farbroulette wählt der Nächste und deckt auf, bis die Farbe kommt', () => {
  let s = play(rig('nomercy', [['w:wroul', 'r:1', 'r:2'], ['b:1'], ['y:1', 'y:2']], 'r:9', {}, ['b:5', 'w:wd6', 'g:4']), 0, 'w:wroul');
  assert.equal(s.phase, 'roul'); assert.deepEqual(waiting(s), [1]);
  s = applyAction(s, { t: 'color', seat: 1, color: 'g' });
  assert.equal(s.hands[1].length, 4); assert.equal(s.color, 'g'); assert.equal(s.turn, 2);
});

test('No Mercy: Alle aussetzen, man ist noch einmal dran', () => {
  assert.equal(play(rig('nomercy', [['r:every', ...F], ['b:1'], ['y:1']], 'r:9'), 0, 'r:every').turn, 0);
});

const T = [['r:9', 'r:8'], ['b:9', 'b:8'], ['y:9', 'y:8'], ['g:9', 'g:8']];
test('Teams: Partner sitzt gegenüber, vor dem ersten Zug gibt jeder eine Karte', () => {
  let s = createGame({ seed: 5, players: people(6), cfg: { variant: 'teams' } });
  assert.equal(partner(s, 1), 4); assert.equal(s.phase, 'give'); assert.equal(waiting(s).length, 6);
  const c = s.hands[0][0];
  for (let i = 0; i < 6; i++) s = applyAction(s, { t: 'give', seat: i, cards: [s.hands[i][0]] });
  assert.equal(s.phase, 'turn'); assert.ok(s.hands[3].includes(c)); assert.deepEqual(len(s), Array(6).fill(7));
  assert.throws(() => createGame({ seed: 5, players: people(5), cfg: { variant: 'teams' } }), /gerade Zahl/);
});

test('Teams: Wer leer ist, bekommt die Hälfte vom Partner; Sieg erst, wenn beide leer sind', () => {
  let s = rig('teams', [['r:9'], T[1], ['y:9', 'y:8', 'y:7'], T[3]], 'r:6');
  s = play(s, 0, 'r:9');
  assert.equal(s.phase, 'give'); assert.deepEqual(legalFor(s, 2).give, { n: 1, to: 0 });
  s = applyAction(s, { t: 'give', seat: 2, cards: [s.hands[2][0]] });
  assert.deepEqual(len(s), [1, 2, 2, 2]); assert.equal(s.turn, 1);
  s = rig('teams', [['r:9'], T[1], ['y:9'], T[3]], 'r:6', { length: 'punkte' });
  s = play(s, 0, 'r:9');
  assert.equal(s.phase, 'turn', 'Partner hat nur eine Karte und spielt allein weiter');
  s = applyAction(s, { t: 'play', seat: 1, card: id(s, 1, 'b:9') });
  s = play(s, 2, 'y:9');
  assert.deepEqual(s.winners, [0, 2]); assert.equal(s.scores[0], s.scores[2]); assert.equal(s.scores[0], 8 + 17);
});

test('Teams: Team-Joker gibt an den Partner; kann er nicht, zieht der Spieler 2', () => {
  let s = play(rig('teams', [['w:wteam', 'r:1', 'r:2'], T[1], ['y:9', 'b:8'], T[3]], 'r:6'), 0, 'w:wteam', { color: 'b' });
  assert.equal(s.turn, 2); assert.deepEqual(legalFor(s, 2).plays.map((x) => face(s, x)), ['b:8']); assert.ok(!legalFor(s, 2).draw);
  s = play(rig('teams', [['w:wteam', 'r:1', 'r:2'], T[1], ['y:9', 'y:8'], T[3]], 'r:6'), 0, 'w:wteam', { color: 'b' });
  assert.equal(s.turn, 3); assert.deepEqual(len(s), [4, 2, 2, 2]);
});

test('Teams: Joker +4 trifft den Nächsten und dessen Partner, Tausch-Zeichen tauscht je eine Karte', () => {
  let s = play(rig('teams', [['w:wt4', 'r:1', 'r:2'], T[1], T[2], T[3]], 'r:6'), 0, 'w:wt4', { color: 'b' });
  assert.deepEqual(len(s), [2, 4, 2, 4]); assert.equal(s.turn, 2);
  s = play(rig('teams', [['*r:1', 'r:2', 'r:7'], T[1], T[2], T[3]], 'r:6'), 0, 'r:1');
  assert.equal(s.phase, 'give'); assert.deepEqual(waiting(s), [0, 2]);
});

test('Liar: Lüge erkannt – Karte zurück und 1 ziehen, die Wirkung verfällt', () => {
  let s = rig('liar', [['*b:1', 'r:2', 'r:3'], ['b:1', 'b:2'], ['y:1', 'y:2']], 'r:9');
  const card = id(s, 0, 'b:1');
  assert.deepEqual(legalFor(s, 0).bluff, [card]);
  assert.throws(() => applyAction(s, { t: 'play', seat: 0, card, claim: 'b:5' }), /behaupten/);
  s = applyAction(s, { t: 'play', seat: 0, card, claim: 'r:d2' });
  assert.equal(s.phase, 'claim');
  s = applyAction(s, { t: 'doubt', seat: 2 });
  assert.deepEqual(len(s), [4, 2, 2]); assert.equal(topOf(s), 'r:9'); assert.equal(s.color, 'r'); assert.equal(s.turn, 1);
});

test('Liar: Wahrheit angezweifelt – der Zweifler zieht 1, die Wirkung gilt; geglaubt gilt auch die Lüge', () => {
  let s = rig('liar', [['*r:d2', 'r:2', 'r:3'], ['b:1', 'b:2'], ['y:1', 'y:2']], 'r:9');
  s = applyAction(play(s, 0, 'r:d2'), { t: 'doubt', seat: 2 });
  assert.deepEqual(len(s), [2, 4, 3]); assert.equal(s.turn, 2);
  s = rig('liar', [['*b:1', 'r:2', 'r:3'], ['b:1', 'b:2'], ['y:1', 'y:2']], 'r:9');
  s = applyAction(s, { t: 'play', seat: 0, card: id(s, 0, 'b:1'), claim: 'r:skip' });
  assert.throws(() => applyAction(s, { t: 'believe', seat: 2 }));
  s = applyAction(s, { t: 'believe', seat: 1 });
  assert.equal(s.turn, 2); assert.equal(topOf(s), 'r:skip');
});

test('Liar: Lügner-Probe', () => {
  let s = rig('liar', [['w:wlc', 'r:2', 'r:3'], ['g:1', 'b:2'], ['g:3'], ['y:4', 'y:5']], 'r:9');
  s = play(s, 0, 'w:wlc', { color: 'g' });
  s = applyAction(s, { t: 'place', seat: 2, card: s.hands[2][0] });
  s = applyAction(s, { t: 'place', seat: 1, card: id(s, 1, 'g:1') });
  s = applyAction(s, { t: 'place', seat: 3, card: s.hands[3][0] });
  assert.equal(s.phase, 'judge');
  s = applyAction(s, { t: 'accuse', seat: 0, target: 3 });
  assert.equal(s.hands[3].length, 3); assert.equal(s.phase, 'judge');
  s = applyAction(s, { t: 'accuse', seat: 0, target: 1 });
  assert.equal(s.phase, 'end'); assert.deepEqual(s.winners, [2]);
});

test('All Wild: alles passt, Ziel +2 setzt nicht aus, Zwangstausch als letzte Karte lässt den anderen gewinnen', () => {
  let s = rig('wild', [['w:at2', 'w:askip2', 'w:aw'], ['w:aw', 'w:aw'], ['w:aw', 'w:aw'], ['w:aw', 'w:aw']], 'w:aw');
  assert.equal(legalFor(s, 0).plays.length, 3);
  const t = play(s, 0, 'w:at2', { target: 1 });
  assert.equal(t.turn, 1); assert.equal(t.hands[1].length, 4);
  assert.equal(play(s, 0, 'w:askip2').turn, 3);
  s = play(rig('wild', [['w:aswap'], ['w:aw', 'w:aw'], ['w:aw']], 'w:aw'), 0, 'w:aswap', { target: 2 });
  assert.deepEqual(s.winners, [2]);
});

test('Liar: Wird während einer Ansage neu gemischt, bleibt die Karte unter der Ansage liegen', () => {
  const s = createGame({ seed: 5, players: ['a', 'b', 'c'].map((x) => ({ id: x, name: x })), cfg: { variant: 'liar', uno: true } });
  const seat = s.turn;
  const under = s.disc[s.disc.length - 1].id;
  const lie = [...s.hands[seat], ...s.pile].find((id) => s.mark[id] && s.faces[id] !== 'w:wd4');
  if (!s.hands[seat].includes(lie)) { const x = s.hands[seat][0]; s.pile[s.pile.indexOf(lie)] = x; s.hands[seat][0] = lie; }
  s.hands[seat] = [lie, s.hands[seat].find((id) => id !== lie)];
  const claim = claimsNow(s).find((f) => f !== s.faces[lie] && !isWild(f));
  applyMut(s, { t: 'play', seat, card: lie, claim, target: next(s, seat) });
  assert.equal(s.open, seat);
  s.pile = [];
  applyMut(s, { t: 'catch', seat: next(s, seat, 2) });
  applyMut(s, { t: 'doubt', seat: next(s, seat) });
  assert.equal(s.disc[0].id, under);
  assert.equal(s.hands[seat].includes(lie), true);
});
