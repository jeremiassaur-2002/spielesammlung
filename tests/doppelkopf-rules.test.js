// Karten, Vorbehalte, Hochzeit, Armut, Ansagen, Stiche und was ein Platz sehen darf.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rules, levels, specials } from '../src/doppelkopf/rules.js';
import { normalize } from '../src/doppelkopf/config.js';
import { makeDeck, isCard, isTrump, classOf, beats, bestOf, legal, sortCards, augenOf, base } from '../src/doppelkopf/cards.js';
import { holders } from '../src/doppelkopf/who.js';
import { RuleError, makeDice, Host, Client } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const people = (n, bot = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot, lvl: 'mittel' }));
const fresh = (cfg = {}, seed = 1, n = 4, bot = false) => rules.create({ players: people(n, bot), cfg, rnd: makeDice(makeRng(seed)) });
const rnd = makeDice(makeRng(9));
const act = (s, seat, a) => rules.act(s, seat, a, rnd);
const no = (f, re) => assert.throws(f, (e) => e instanceof RuleError && (!re || re.test(e.message)));
const all = (s, w = {}) => { for (const i of s.play.slice()) act(s, i, { t: 'melde', w: 'gesund', ...w[i] }); };
const next = (s) => act(s, -1, { t: 'weiter' });
// Stand mit festen Händen (ohne a/b geschrieben), Platz 0 kommt heraus, es wird noch gemeldet.
function table(hands, cfg = {}) {
  const used = {}; const id = (c) => { used[c] = (used[c] || 0) + 1; return c + (used[c] === 1 ? 'a' : 'b'); };
  const s = fresh(cfg); s.play = [0, 1, 2, 3]; s.dealer = 3;
  s.hands = hands.map((h) => h.split(' ').filter(Boolean).map(id)); s.size = s.hands[0].length;
  assert.ok(s.hands.flat().every(isCard)); assert.ok(Object.values(used).every((k) => k < 3));
  return s;
}
const leg = (s, seat, c) => act(s, seat, { t: 'leg', c: s.hands[seat].find((x) => base(x) === c) || c + 'a' });
const trick = (s, text) => { for (const c of text.split(' ')) leg(s, s.turn, c); const w = s.log[s.log.length - 1].win; next(s); return w; };
const A = (l, s) => ({ t: 'ansage', l, r: s.round });

// ---------- Karten ----------
test('Blatt: 48 oder 40 Karten, 240 Augen, 26 Trümpfe im Normalspiel', () => {
  for (const nines of [true, false]) {
    const d = makeDeck(nines);
    assert.equal(new Set(d).size, nines ? 48 : 40);
    assert.equal(augenOf(d), 240);
    assert.equal(d.filter((c) => isTrump(c, 'n')).length, nines ? 26 : 24);
    assert.ok(d.every(isCard));
  }
  const n = (m) => makeDeck(true).filter((c) => isTrump(c, m)).length;
  assert.deepEqual(['k', 'p', 'h', 'r', 'D', 'B', 'o'].map(n), [26, 26, 24, 26, 8, 8, 0]);
  for (const x of ['h10', 'h10c', 'x9a', 'h8a', '', null, 5, ['h10a']]) assert.ok(!isCard(x));
});

test('Reihenfolge der Trümpfe und Fehlfarben in jeder Spielart', () => {
  const order = (mode, k) => sortCards(makeDeck(true).filter((c) => c.endsWith('a') && classOf(c, mode) === k), mode).map(base).join(' ');
  assert.equal(order('n', 't'), 'h10 kD pD hD rD kB pB hB rB rA r10 rK r9');
  assert.equal(order('n', 'h'), 'hA hK h9');
  assert.equal(order('n', 'k'), 'kA k10 kK k9');
  assert.equal(order('h', 't'), 'h10 kD pD hD rD kB pB hB rB hA hK h9');
  assert.equal(order('h', 'r'), 'rA r10 rK r9');
  assert.equal(order('k', 't'), 'h10 kD pD hD rD kB pB hB rB kA k10 kK k9');
  assert.equal(order('D', 't'), 'kD pD hD rD');
  assert.equal(order('D', 'h'), 'hA h10 hK hB h9');
  assert.equal(order('B', 't'), 'kB pB hB rB');
  assert.equal(order('B', 'r'), 'rA r10 rK rD r9');
  assert.equal(order('o', 'p'), 'pA p10 pK pD pB p9');
});

test('Stich: Gleiche Karten gewinnt die erste, auf Wunsch schlägt die zweite Herz-10', () => {
  const w = (t, mode = 'n', o) => bestOf(t.split(' '), mode, o);
  assert.equal(w('kAa kAb k10a k9a'), 0);
  assert.equal(w('kAa kKa r9a k10a'), 2);
  assert.equal(w('kAa pAa hAa k9a'), 0);
  assert.equal(w('rDa h10a kDa h10b'), 1);
  assert.equal(w('rDa h10a kDa h10b', 'n', { second: true }), 3);
  assert.equal(w('kDa kDb rBa rBb', 'n', { second: true }), 0);
  assert.equal(w('hAa h10a h10b hKa', 'D', { second: true }), 0, 'im Damensolo ist Herz-10 kein Trumpf');
  assert.equal(w('hKa h10a h10b hBa', 'D', { second: true }), 1);
  assert.equal(w('h10a rAa kDa rAb', 'n', { pigs: true }), 1, 'Schweinchen schlagen Herz-10');
  assert.equal(w('h10a rAa kDa rAb'), 0);
  assert.ok(!beats('rAa', 'h10a', 'n', { pigs: true }));
});

test('Bedienen: Trumpf ist eine eigene Farbe', () => {
  const h = ['kDa', 'rKa', 'k9a', 'hKa'];
  assert.deepEqual(legal(h, ['kAa'], 'n'), ['k9a']);
  assert.deepEqual(legal(h, ['kBa'], 'n'), ['kDa', 'rKa']);
  assert.deepEqual(legal(h, ['h10a'], 'n'), ['kDa', 'rKa']);
  assert.deepEqual(legal(h, ['pAa'], 'n'), h);
  assert.deepEqual(legal(h, ['kAa'], 'D'), ['k9a']);
  assert.deepEqual(legal(h, ['kAa'], 'o'), ['kDa', 'k9a']);
});

// ---------- Geben und Melden ----------
test('Geben: zwölf oder zehn Karten, bei mehr als vier setzt der Rest reihum aus', () => {
  for (const nines of [true, false]) { const s = fresh({ nines }); assert.deepEqual(s.hands.map((h) => h.length), Array(4).fill(nines ? 12 : 10)); assert.equal(new Set(s.hands.flat()).size, nines ? 48 : 40); }
  const s = fresh({ rounds: 0 }, 3, 6);
  assert.deepEqual(s.play, [0, 1, 2, 3]);
  no(() => act(s, 4, { t: 'melde', w: 'gesund' }));
  const seen = Array(6).fill(0);
  for (let g = 0; g < 6; g++) {
    assert.deepEqual(rules.turn(s), s.play);
    for (const i of s.play) seen[i]++;
    Object.assign(s, { phase: 'ende' }); next(s);
  }
  assert.deepEqual(seen, Array(6).fill(4), 'nach sechs Spielen hat jeder viermal gespielt');
});

test('Melden: Alle wählen verdeckt, Solo geht vor Armut vor Hochzeit, sonst zählt die Reihenfolge', () => {
  const mk = () => table(['kD kD kA', 'h10 pD hA', 'kA k9 h9', 'pA p9 hA'], { armut: true });
  let s = mk();
  no(() => act(s, 1, { t: 'melde', w: 'hochzeit' }), /beide Kreuz-Damen/);
  no(() => act(s, 1, { t: 'melde', w: 'solo', m: 'x' }));
  no(() => act(s, 1, { t: 'melde', w: 'quatsch' }));
  act(s, 0, { t: 'melde', w: 'hochzeit' });
  no(() => act(s, 0, { t: 'melde', w: 'gesund' }), /schon gewählt/);
  const v = rules.view(s, 1);
  assert.deepEqual([v.picked, v.choice, v.kind], [[0], null, 'normal']);
  assert.ok(!JSON.stringify(v).includes('hochzeit'));
  act(s, 1, { t: 'melde', w: 'solo', m: 'o' }); act(s, 2, { t: 'melde', w: 'armut' }); act(s, 3, { t: 'melde', w: 'solo', m: 'D' });
  assert.deepEqual([s.kind, s.solo, s.mode, s.turn, s.phase], ['solo', 1, 'o', 0, 'spiel']);
  assert.ok(!JSON.stringify(rules.view(s, 2)).includes('hochzeit'), 'die übergangene Hochzeit bleibt geheim');
  s = mk(); all(s, { 0: { w: 'hochzeit' }, 3: { w: 'armut' } });
  assert.deepEqual([s.kind, s.armut.from, s.phase, s.turn], ['armut', 3, 'armut', 0]);
  s = mk(); all(s, { 0: { w: 'hochzeit' } });
  assert.deepEqual([s.kind, s.bride], ['hochzeit', 0]);
  s = table(['kD h10 rB kB', 'h10 pD hA hK', 'kA k9 h9 hK', 'pA p9 kD hA'], { armut: false, solos: false });
  no(() => act(s, 2, { t: 'melde', w: 'armut' }), /zu viele/);
  no(() => act(s, 2, { t: 'melde', w: 'solo', m: 'o' }), /gibt es nicht/);
});

// ---------- Hochzeit ----------
test('Hochzeit: Wer den ersten fremden Stich macht, ist Partner, vorher sagt keiner etwas an', () => {
  const s = table(['kD kD kA h9', 'kA k10 p9 pB', 'k9 hA pA h10', 'k9 pK hK rB']);
  all(s, { 0: { w: 'hochzeit' } });
  assert.deepEqual(rules.view(s, 2).party, ['re', null, null, null]);
  assert.deepEqual(levels(s, 0), []);
  no(() => act(s, 0, A(0, s)), /Erst muss sich zeigen/);
  assert.equal(trick(s, 'kA k10 k9 k9'), 0);
  assert.deepEqual(rules.view(s, 1).party, ['re', null, null, null]);
  assert.equal(trick(s, 'h9 p9 hA hK'), 2);
  assert.deepEqual([s.re, s.clear, s.solo], [[0, 2], 2, null]);
  for (const i of [0, 1, 2, 3, null]) assert.deepEqual(rules.view(s, i).party, ['re', 'ko', 're', 'ko']);
});

test('Hochzeit: Fristen verschieben sich mit dem Klärungsstich, allein nach drei Stichen wird es ein Solo', () => {
  const s = fresh(); Object.assign(s, { kind: 'hochzeit', phase: 'spiel', bride: s.play[0], re: [s.play[0], s.play[1]] });
  const at = (clear, cards) => { s.clear = clear; s.hands[s.play[0]] = Array(cards).fill('x'); return levels(s, s.play[0]).includes(0); };
  assert.deepEqual([[1, 11], [1, 10], [2, 10], [2, 9], [3, 9], [3, 8]].map((x) => at(...x)), [true, false, true, false, true, false]);

  const t = table(['kD kD h10 h10', 'rB rK r9 kA', 'hB rA r9 k9', 'pB r10 rK k9']);
  all(t, { 0: { w: 'hochzeit' } });
  trick(t, 'h10 r9 r9 rK'); trick(t, 'h10 rK rA r10');
  assert.equal(t.solo, null);
  trick(t, 'kD rB hB pB');
  assert.deepEqual([t.solo, t.re, t.clear], [0, [0], 3]);
  assert.deepEqual(rules.view(t, 1).party, ['re', 'ko', 'ko', 'ko']);
  trick(t, 'kD kA k9 k9');
  assert.equal(t.phase, 'ende');
  assert.deepEqual(specials(t), []);
  assert.equal(t.points[0], -3 * t.points[1]);
});

// ---------- Armut ----------
test('Armut: reihum fragen, Trümpfe übergeben, gleich viele zurück, beide spielen Re', () => {
  const s = table(['kD h10 pD hD', 'rB rA kA k9', 'kD k10 kK hA', 'pB r10 rK pA'], { armut: true });
  all(s, { 1: { w: 'armut' } });
  assert.deepEqual([s.phase, s.turn, s.armut.k, s.hands[1].length], ['armut', 2, 2, 2]);
  for (const i of [0, 2, 3, null]) { const t = JSON.stringify(rules.view(s, i)); assert.ok(!/rBa|rAa/.test(t), 'Platz ' + i); assert.deepEqual(rules.view(s, i).party, [null, null, null, null]); }
  no(() => act(s, 3, { t: 'nimm', ja: true }));
  act(s, 2, { t: 'nimm', ja: false }); act(s, 3, { t: 'nimm', ja: 'ja' });
  assert.equal(s.turn, 0, 'nur ein echtes Ja zählt');
  act(s, 0, { t: 'nimm', ja: true });
  assert.deepEqual([s.phase, s.turn, s.hands[0].length], ['geben', 0, 6]);
  assert.ok(!/rBa|rAa/.test(JSON.stringify(rules.view(s, 2))));
  const back = (cards) => act(s, 0, { t: 'gib', cards });
  no(() => back(['rBa'])); no(() => back(['rBa', 'rBa'])); no(() => back(['rBa', 'kAa'])); no(() => back('rBarAa')); no(() => back(null));
  no(() => act(s, 1, { t: 'gib', cards: ['rBa', 'rAa'] }));
  back(['rBa', 'hDa']);
  assert.deepEqual([s.phase, s.armut.back, s.hands.map((h) => h.length), s.re.slice().sort(), s.turn], ['spiel', 2, [4, 4, 4, 4], [0, 1], 0]);
  const v = rules.view(s, 2);
  assert.deepEqual([v.armut, v.party], [{ from: 1, k: 2, taker: 0, back: 2 }, ['re', 're', 'ko', 'ko']]);
  assert.ok(!/"(rBa|hDa|rAa)"/.test(JSON.stringify(v)));
});

test('Armut: Nimmt sie keiner, wird neu gegeben und derselbe kommt heraus; Kreuz-Damen zählen dann nicht', () => {
  const s = table(['kD h10 pD hD', 'rB rA kA k9', 'kD k10 kK hA', 'pB r10 rK pA'], { armut: true });
  all(s, { 1: { w: 'armut' } });
  const { deal, dealer, round } = s;
  for (const i of [2, 3, 0]) act(s, i, { t: 'nimm', ja: false });
  assert.deepEqual([s.deal, s.dealer, s.round, s.phase], [deal + 1, dealer, round, 'melden']);
  assert.equal(s.hands.flat().length, 48);
});

// ---------- Ansagen ----------
test('Ansagen gehen außer der Reihe, zeigen die Partei und halten die Fristen ein', () => {
  const s = table(['kD h10 kA k9', 'kD pD k10 pA', 'pB hA kK pK', 'hB rA kA p9']); all(s); s.size = 4;
  assert.deepEqual(rules.view(s, 0).party, ['re', null, null, null]);
  assert.deepEqual(rules.view(s, 2).party, [null, null, 'ko', null]);
  act(s, 3, A(0, s));
  assert.deepEqual([s.ann, rules.view(s, 0).party, rules.view(s, 2).party], [{ re: -1, ko: 0 }, ['re', null, null, 'ko'], [null, null, 'ko', 'ko']], 'ein stilles Solo wäre noch möglich');
  no(() => act(s, 2, A(0, s)), /zu spät/); // Kontra steht schon
  no(() => act(s, 0, { t: 'ansage', l: 0, r: 99 }), /zu spät/);
  no(() => act(s, 0, A(5, s))); no(() => act(s, 0, A('0', s))); no(() => act(s, 0, A(-1, s)));
  act(s, 1, A(2, s));
  assert.deepEqual([s.ann, s.calls[1]], [{ re: 2, ko: 0 }, { seat: 1, p: 're', l: 2, from: -1 }]);
  assert.deepEqual(rules.view(s, null).party, [null, 're', null, 'ko']);
  act(s, 0, A(3, s)); // der Partner erhöht und zeigt sich damit
  assert.deepEqual(rules.view(s, null).party, ['re', 're', 'ko', 'ko']);
});

test('Ansagen: Erwiderung sperrt weitere Absagen, nach der Frist geht nichts mehr', () => {
  const s = fresh(); all(s, {}); if (s.kind !== 'normal') return;
  Object.assign(s, { phase: 'spiel', re: [s.play[0], s.play[1]] });
  const cut = (i, k) => { s.hands[s.play[i]] = s.hands[s.play[i]].slice(0, k); };
  cut(0, 11); act(s, s.play[0], A(0, s));
  cut(2, 10); assert.deepEqual(levels(s, s.play[2]), [0]);
  act(s, s.play[2], A(0, s));
  assert.equal(s.late.ko, true);
  cut(3, 10); assert.deepEqual(levels(s, s.play[3]), []);
  cut(1, 10); assert.deepEqual(levels(s, s.play[1]), [1, 2, 3, 4]);
  cut(1, 9); assert.deepEqual(levels(s, s.play[1]), []);
  assert.ok(!JSON.stringify(rules.view(s, s.play[0])).includes('late'));
});

// ---------- Stiche, Sonderpunkte, Ende ----------
test('Ein ganzes kleines Spiel: Bedienpflicht, Fuchs, Doppelkopf, Karlchen, Abrechnung', () => {
  const s = table(['kD hA kB', 'kD r10 h10', 'pB pA rA', 'hB r10 h10'], { rounds: 4 }); all(s);
  no(() => leg(s, 1, 'kD'), /nicht dran/);
  no(() => leg(s, 0, 'pA'), /hast du nicht/);
  no(() => act(s, 0, { t: 'leg', c: '<b>' }), /hast du nicht/);
  leg(s, 0, 'kD');
  leg(s, 1, 'r10');
  no(() => leg(s, 2, 'pA'), /Trumpf bedienen/);
  leg(s, 2, 'rA'); leg(s, 3, 'r10');
  assert.deepEqual([s.phase, rules.turn(s), rules.view(s, 1).win], ['stich', [], 0]);
  no(() => leg(s, 0, 'hA'), /Warte kurz/);
  assert.ok(s.evs.some((e) => e.t === 'fuchs' && e.seat === 2 && e.to === 0));
  next(s);
  assert.deepEqual(rules.view(s, 2).augen, [34, 0, 0, 0]);
  trick(s, 'hA kD pA hB'); // Platz 1 sticht mit der zweiten Kreuz-Dame
  assert.deepEqual(rules.view(s, 3).party, ['re', 're', 'ko', 'ko']);
  trick(s, 'h10 pB h10 kB');
  assert.equal(s.phase, 'ende');
  assert.deepEqual(specials(s).map((x) => [x.p, x.k]), [['re', 'fuchs']]);
  assert.equal(s.points.reduce((a, b) => a + b), 0);
  const k = fresh(); Object.assign(k, { size: 1, re: [0, 1], play: [0, 1, 2, 3], log: [{ cards: [['rAa', 0], ['kBa', 1], ['h10a', 2], ['pAa', 3]].map(([c, seat]) => ({ c, seat })), win: 1 }] });
  assert.deepEqual(specials(k).map((x) => x.k), ['karlchen']);
  k.log[0].cards = [['h10a', 0], ['r10a', 1], ['pAa', 2], ['rAa', 3]].map(([c, seat]) => ({ c, seat })); k.log[0].win = 0;
  assert.deepEqual(specials(k).map((x) => x.k), ['fuchs', 'doko']);
  k.cfg = normalize({ fuchs: false, doko: false, karlchen: false }); assert.deepEqual(specials(k), []);
});

test('Schweinchen: höchste Trümpfe, erst beim Legen sichtbar, kein Fuchs mehr zu fangen', () => {
  const s = table(['rA rA kA', 'h10 h10 k9', 'kD pD k9', 'kD hD k10'], { pigs: true }); all(s);
  assert.deepEqual([0, 1, 2, null].map((i) => rules.view(s, i).pigs), [true, false, false, false]);
  assert.ok(!JSON.stringify(rules.view(s, 1)).includes('"pig":0'));
  assert.equal(rules.view(s, 0).hand[0].slice(0, 2), 'rA');
  assert.equal(trick(s, 'rA h10 kD kD'), 0);
  assert.deepEqual([rules.view(s, 1).pigs, rules.view(s, 1).pig], [true, 0]);
  assert.ok(!s.evs.some((e) => e.t === 'fuchs'));
  const off = table(['rA rA kA', 'h10 h10 k9', 'kD pD k9', 'kD hD k10']); all(off);
  assert.equal(trick(off, 'rA h10 kD kD'), 1);
  const solo = table(['rA rA kA', 'h10 h10 k9', 'kD pD k9', 'kD hD k10'], { pigs: true }); all(solo, { 2: { w: 'solo', m: 'k' } });
  assert.equal(solo.pig, null, 'nur wenn Karo Trumpf ist');
});

test('Bockrunden: nach 120 zu 120, verlorenem Solo oder verlorener Ansage zählen vier Spiele doppelt', () => {
  const end = (re, { cfg = { bock: true }, ann = {}, solo = null, bock = 0 } = {}) => {
    const s = fresh(cfg); all(s); Object.assign(s, { kind: solo === null ? 'normal' : 'solo', solo, re: solo === null ? [0, 1] : [solo], play: [0, 1, 2, 3], ann: { re: -1, ko: -1, ...ann }, phase: 'stich', bock, points: [0, 0, 0, 0] });
    // Stiche aus lauter Assen und Zehnen, bis Re die gewünschten Augen hat; der Rest geht an Kontra.
    const mk = (win, cards) => ({ win, cards: cards.map((c, i) => ({ seat: i, c })) }); const log = [];
    const pile = makeDeck(true).sort((a, b) => augenOf([b]) - augenOf([a])); let need = re; const mine = [];
    for (const c of pile.slice()) if (augenOf([c]) && augenOf([c]) <= need && (need - augenOf([c]) !== 1)) { mine.push(c); need -= augenOf([c]); pile.splice(pile.indexOf(c), 1); }
    assert.equal(need, 0);
    while (mine.length % 4) mine.push(pile.pop());
    for (const [w, list] of [[solo === null ? 0 : solo, mine], [solo === 3 ? 2 : 3, pile]]) for (let i = 0; i < list.length; i += 4) log.push(mk(w, list.slice(i, i + 4)));
    s.log = log; next(s); return s;
  };
  const base1 = end(121, { cfg: { bock: true, fuchs: false, doko: false, karlchen: false } });
  assert.deepEqual([base1.bock, base1.result.factor, base1.points], [0, 1, [1, 1, -1, -1]]);
  assert.deepEqual([end(120).bock, end(120).result.bock], [4, 'gleich']);
  assert.deepEqual([end(100, { solo: 1 }).result.bock, end(130, { solo: 1 }).result.bock], ['solo', null]);
  assert.deepEqual([end(100, { ann: { re: 0 } }).result.bock, end(130, { ann: { re: 0 } }).result.bock, end(130, { ann: { ko: 0 } }).result.bock], ['ansage', null, 'ansage']);
  assert.equal(end(120, { cfg: {} }).bock, 0);
  const b = end(121, { bock: 3, cfg: { bock: true, fuchs: false, doko: false, karlchen: false } });
  assert.deepEqual([b.bock, b.result.factor, b.points], [2, 2, [2, 2, -2, -2]]);
});

test('Nach dem Spiel: Bereit zählt nur für die Mitspieler und das laufende Spiel, nach der letzten Runde ist Schluss', () => {
  const s = fresh({ rounds: 4 }, 2, 5); Object.assign(s, { phase: 'ende' });
  no(() => act(s, 4, { t: 'bereit', r: 1 })); no(() => act(s, 0, { t: 'bereit', r: 2 }));
  act(s, 0, { t: 'bereit', r: 1 }); no(() => act(s, 0, { t: 'bereit', r: 1 }));
  for (const i of [1, 2, 3]) act(s, i, { t: 'bereit', r: 1 });
  assert.deepEqual([s.round, s.play, s.phase], [2, [1, 2, 3, 4], 'melden']);
  no(() => act(s, 0, { t: 'weiter' }), /Unbekannt/); no(() => next(s), /Gerade nicht/);
});

test('Einstellungen: fremder Inhalt wird zurechtgerückt', () => {
  const d = normalize({});
  assert.deepEqual(d, { nines: true, second: false, solos: true, fuchs: true, karlchen: true, doko: true, pigs: false, armut: false, bock: false, augen: true, rounds: 0, timer: 0 });
  for (const x of [null, 5, 'a', [], { nines: 'nein', pigs: 1, rounds: '4', timer: -1, x: 1 }]) assert.deepEqual(normalize(x), d);
  assert.equal(normalize({ nines: false }).nines, false);
});

// ---------- Geheimnisse ----------
test('Parteien: Die App verrät nur, was am Tisch feststeht', () => {
  const play = [0, 1, 2, 3]; const n = (o) => holders({ play, queens: [], calls: [], ...o }).length;
  assert.deepEqual([n({}), n({ mine: { seat: 0, k: 1 } }), n({ mine: { seat: 0, k: 0 } }), n({ mine: { seat: 0, k: 2 } })], [10, 3, 6, 1]);
  // Stilles Solo: Nur der Spieler selbst weiß es, bis beide Kreuz-Damen liegen.
  const s = table(['kD kD kA h10', 'kA k10 p9 pB', 'k9 hA pA h10', 'k9 pK hK rB']); all(s);
  assert.equal(s.solo, 0);
  assert.deepEqual([rules.view(s, 0).solo, rules.view(s, 0).party], [0, ['re', 'ko', 'ko', 'ko']]);
  for (const i of [1, 2, 3, null]) { const v = rules.view(s, i); assert.equal(v.solo, null); assert.ok(v.party.every((p, k) => k === i || p === null)); assert.equal(v.kind, 'normal'); }
  trick(s, 'kD pB h10 rB');
  assert.deepEqual([rules.view(s, 1).solo, rules.view(s, 1).party], [null, ['re', 'ko', null, null]], 'eine Kreuz-Dame: Die andere kann noch jeder haben');
  trick(s, 'hA hK h10 p9'); trick(s, 'kD k10 k9 pK');
  assert.deepEqual([rules.view(s, 1).solo, rules.view(s, 1).party], [0, ['re', 'ko', 'ko', 'ko']]);
});

// Zwei Verteilungen, die sich nur in fremden Händen unterscheiden, sehen für alle anderen gleich aus.
test('Fremde Karten und Parteien ändern nichts an Sicht, Zeiten und Ablehnungen', () => {
  const mk = (a, b) => { const s = table(['h10 kD k9', a, b, 'hB pA p9']); all(s); return s; };
  const x = mk('kD hA kA', 'pB hA kA'); const y = mk('pB hA kA', 'kD hA kA');
  for (const s of [x, y]) leg(s, 0, 'k9');
  for (const i of [0, 3, null]) assert.deepEqual(rules.view(x, i), rules.view(y, i));
  assert.deepEqual([rules.think(x, 1, makeDice(makeRng(3))), rules.auto(x)], [rules.think(y, 1, makeDice(makeRng(3))), rules.auto(y)]);
});

test('Ganze Partien: In keiner Sicht und keinem Ereignis steht eine fremde Karte oder geheime Partei', () => {
  const deck = makeDeck(true);
  for (let seed = 1; seed <= 12; seed++) {
    const s = fresh({ rounds: 4, armut: seed % 2 > 0, pigs: seed % 3 > 0, nines: seed % 4 > 0 }, seed, seed % 3 ? 4 : 6, true); const dice = makeDice(makeRng(seed + 50));
    let guard = 0;
    while (!rules.over(s)) {
      assert.ok(guard++ < 2000);
      if (s.phase !== 'ende') for (const i of [...s.play, null, ...(s.n > 4 ? [(s.dealer + 5) % s.n] : [])]) {
        const v = rules.view(s, i); const { hand, legal: lg, armut, log, trick: tr, ...rest } = v;
        const text = JSON.stringify(rest); const open = new Set([...log.flatMap((t) => t.cards), ...tr].map((q) => q.c));
        for (const c of deck) if (!open.has(c)) assert.ok(!text.includes(`"${c}"`), `${c} bei ${i} in ${s.phase}`);
        const own = s.play.includes(i) ? s.hands[i] : []; assert.deepEqual(hand, own); assert.ok(!lg || lg.every((c) => own.includes(c)));
        if (armut) assert.equal('gives' in armut, i !== null && (i === armut.from || i === armut.taker));
        for (const q of s.play) if (v.party[q]) assert.equal(v.party[q], s.re.includes(q) ? 're' : 'ko');
        assert.ok(!('re' in v) && !('pick' in v) && v.result === null);
      }
      const a = rules.auto(s);
      if (a) rules.act(s, -1, a.a, dice); else { const t = rules.turn(s)[0]; rules.act(s, t, rules.bot(rules.view(s, t), 'leicht', dice), dice); }
      if (s.phase === 'ende') { assert.equal(s.points.reduce((p, q) => p + q), 0); assert.equal(s.result.augen.re + s.result.augen.ko, 240); }
    }
  }
});

// Vier Handys mit nachgebautem Netz: Jede Nachricht des Spielleiters wird beim Absenden gegen den vollen Stand geprüft.
test('Netz: Fremde Karten verlassen das Handy des Spielleiters nur an ihren Besitzer, fremde Züge werden abgelehnt', async () => {
  const rooms = new Map(); const views = {}; const errs = []; let host = null; let checked = 0; const leaks = [];
  const check = (to, text, priv) => {
    if (!host || !text.includes('"v"')) return;
    const me = Number(to[1]); const { s } = host;
    const secret = s.hands.flatMap((h, i) => (i === me ? [] : h));
    if (!priv || (s.phase !== 'geben' && secret.some((c) => text.includes(`"${c}"`)))) leaks.push(text);
    checked++;
  };
  const room = (id) => {
    const subs = { game: new Set(), update: new Set() }; rooms.set(id, subs);
    const pass = (to, d, priv) => { const text = JSON.stringify(d); if (id === 'h0') check(to, text, priv); setTimeout(() => { for (const f of [...rooms.get(to).game]) f({ from: id, data: JSON.parse(text), priv }); }, 0); };
    return { on: (e, f) => { subs[e].add(f); return () => subs[e].delete(f); }, isOnline: () => true, sendGame: (o) => { for (const k of rooms.keys()) if (k !== id) pass(k, o, false); }, sendTo: (to, o) => pass(to, o, true) };
  };
  const ids = ['h0', 'h1', 'h2', 'h3']; const roster = ids.map((id) => ({ id, name: id }));
  const ctx = (id) => ({ room: room(id), me: id, host: 'h0', isHost: id === 'h0', roster, gameId: 'g', cfg: {}, save() {}, load: () => null });
  const on = (id) => ({ onView: (v) => { views[id] = v; }, onStatus: (x) => { if (x.err) errs.push(x.err); } });
  host = new Host(ctx('h0'), rules, on('h0'), { delay: 0.002, pulse: 50, refill: 0.01, rnd: makeDice(makeRng(4)) });
  const parts = { h0: host }; for (const id of ids.slice(1)) parts[id] = new Client(ctx(id), rules, on(id), { resend: 60, ask: 20 });
  const dice = makeDice(makeRng(8));
  try {
    const t0 = Date.now(); let sneaky = 0;
    while (views.h0.round < 3) {
      assert.ok(Date.now() - t0 < 20000, 'hängt in ' + JSON.stringify([views.h0.phase, views.h0.turn, errs.slice(-3)]));
      for (const id of ids) {
        const v = views[id]; if (!v || parts[id].busy) continue;
        if (v.phase === 'ende') { if (!v.ready[v.me]) parts[id].act({ t: 'bereit', r: v.round }); }
        else if ((v.phase === 'melden' && !v.choice) || (v.phase !== 'melden' && v.turn === v.me && v.phase !== 'stich')) {
          if (sneaky < 5 && v.phase === 'spiel' && id !== 'h0') { sneaky++; const other = host.s.hands[(v.me + 1) % 4][0]; if (other) parts[id].act({ t: 'leg', c: other }); } else parts[id].act(rules.bot(v, 'mittel', dice));
        }
      }
      await new Promise((r) => { setTimeout(r, 1); });
    }
    assert.equal(sneaky, 5);
    assert.equal(errs.filter((e) => /hast du nicht/.test(e)).length, 5);
  } finally { for (const x of Object.values(parts)) x.stop(); }
  assert.deepEqual(leaks, []);
  assert.ok(checked > 100, 'geprüft: ' + checked);
});
