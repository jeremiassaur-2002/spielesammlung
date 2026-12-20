import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal } from '../src/engine.js';
import { botAction } from '../src/bot.js';
import { cardInfo } from '../src/cards.js';
import { makeRng } from '../src/rng.js';
import { knowledge, visibleCards } from '../src/ai/know.js';
import { sampleHands, simulate, roundScore } from '../src/ai/sim.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true }));

// Zustände am Anfang jeder Spielphase (nach den Ansagen) und mitten im Stich.
function* states(games, options = {}) {
  for (let g = 0; g < games; g++) {
    const n = 3 + (g % 4);
    let s = createGame({ seed: 4100 + g, players: P(n), options });
    let k = 0;
    while (s.phase !== 'over' && k++ < 600) {
      if (s.phase === 'play' && !s.blind) yield s;
      s = applyAction(s, botAction(s, legal(s).seat));
    }
  }
}

test('Stichproben: richtige Größen, nichts Sichtbares, Fehlfarben eingehalten, reproduzierbar', () => {
  let checked = 0;
  for (const s of states(24)) {
    const me = legal(s).seat;
    const K = knowledge(s, me);
    const vis = visibleCards(s);
    const hands = sampleHands(K, makeRng(checked + 1));
    assert.ok(hands, 'Stichprobe gefunden');
    assert.deepEqual(hands, sampleHands(K, makeRng(checked + 1)));
    assert.deepEqual(hands[me], s.hands[me]);
    const all = hands.flat();
    assert.equal(new Set(all).size, all.length, 'keine Karte doppelt');
    for (let p = 0; p < K.n; p++) {
      assert.equal(hands[p].length, s.hands[p].length);
      if (p === me) continue;
      for (const c of hands[p]) {
        assert.ok(!vis.has(c), 'sichtbare Karte ' + c);
        const i = cardInfo(c);
        if (i.type === 'num') assert.ok(!K.voids[p].has(i.suit), `Platz ${p} blank in ${i.suit}, bekam ${c}`);
      }
    }
    checked++;
  }
  assert.ok(checked > 300, 'geprüft: ' + checked);
});

// Simuliert mit den echten Händen und spielt die Spur in der Engine nach (bis Jongleur/Hexe/Vampir-auf-Werwolf).
function replayCheck(s) {
  const n = s.players.length;
  const trace = [];
  const res = simulate({
    n, trump: s.trumpSuit, trumpCard: s.trumpCard, rule: s.opts.variant === 'einfarbig' ? 'einfarbig' : undefined,
    hands: s.hands, bids: s.bids, tricks: s.tricks, wolke: s.wolkeCount, leader: s.trick.leader, plays: s.trick.plays, trace,
  });
  let e = s;
  let complete = true;
  for (const t of trace) {
    while (e.phase === 'wolke') e = applyAction(e, { t: 'wolke', seat: legal(e).seat, d: legal(e).wolke[0] });
    // Weitergeben/Hexe/Vampir-Wahl aus dem schon laufenden Stich: ab hier weichen Engine und Simulation ab.
    if (e.phase !== 'play') { complete = false; break; }
    const L = legal(e);
    assert.equal(L.seat, t.seat, 'richtige Reihenfolge');
    assert.ok(L.plays.includes(t.card), `Karte ${t.card} ist erlaubt`);
    const type = cardInfo(t.card).type;
    if (type === 'jon' || type === 'hex' || (type === 'vam' && e.trumpCard === 'WER')) { complete = false; break; }
    const need = L.needs[t.card];
    const o = need === 'suit' ? { suit: t.eff.suit } : need === 'mode' ? { mode: t.eff.k } : {};
    e = applyAction(e, { t: 'play', seat: t.seat, card: t.card, ...o });
  }
  return { res, e, complete, trace };
}

test('Simulation: jede Karte regelkonform, Stiche stimmen mit der Engine überein, gleiche Eingabe gleiches Ergebnis', () => {
  let full = 0; let total = 0;
  for (const s of states(30)) {
    const { res, e, complete, trace } = replayCheck(s);
    total++;
    assert.deepEqual(simulate({ n: s.players.length, trump: s.trumpSuit, trumpCard: s.trumpCard, hands: s.hands, bids: s.bids, tricks: s.tricks, wolke: s.wolkeCount, leader: s.trick.leader, plays: s.trick.plays }), res);
    const bombs = [];
    for (let i = 0; i < trace.length; i++) if (trace[i].card === 'BOM') bombs.push(i);
    if (!complete) continue;
    while (e.phase === 'wolke' && e.hands.some((h) => h.length)) e = applyAction(e, { t: 'wolke', seat: legal(e).seat, d: legal(e).wolke[0] });
    const finished = e.round !== s.round || e.phase === 'over' || e.phase === 'wolke';
    if (!finished) continue;
    const after = e.round !== s.round || e.phase === 'over' ? e.history[e.history.length - 1].tricks : e.tricks;
    assert.deepEqual(res.tricks, after, 'Stiche wie in der Engine');
    full++;
  }
  assert.ok(total > 300 && full > 150, `geprüft ${total}, vollständig ${full}`);
});

test('Rundenwert mit Wolke: beste Anpassung um genau ±1 je Wolke, nie unter 0', () => {
  assert.equal(roundScore(2, 3, 1), 50);
  assert.equal(roundScore(0, 1, 0), -10);
  assert.equal(roundScore(0, 2, 1), -10);
  assert.equal(roundScore(0, 0, 1), -10);
  assert.equal(roundScore(0, 0, 2), 20);
  assert.equal(roundScore(3, 3, 0), 50);
  assert.equal(roundScore(1, 4, 0), -30);
});

test('Simulation auf gezogenen Welten: nie ein Werwolf in einer Hand, kein Fehler', () => {
  let n = 0;
  for (const s of states(40)) {
    const me = legal(s).seat;
    const K = knowledge(s, me);
    const hands = sampleHands(K, makeRng(n + 7));
    assert.ok(!hands.flat().includes('WER'));
    simulate({ n: s.players.length, trump: s.trumpSuit, trumpCard: s.trumpCard, hands, bids: s.bids, tricks: s.tricks, wolke: s.wolkeCount, leader: s.trick.leader, plays: s.trick.plays });
    n++;
  }
  assert.ok(n > 500, 'geprüft: ' + n);
});

test('winnerOf entscheidet jeden Stich wie die Engine (zufällige Stiche aus allen Karten)', async () => {
  const { trickWinner, effOf } = await import('../src/engine.js');
  const { winnerOf } = await import('../src/ai/sim.js');
  const { DECK, SUITS } = await import('../src/cards.js');
  const rng = makeRng(99);
  const playable = DECK.filter((c) => c !== 'WER' && c !== 'VAM');
  for (let t = 0; t < 20000; t++) {
    const n = 3 + (rng() % 4);
    const plays = [];
    for (let i = 0; i < n; i++) {
      const c = playable[rng() % playable.length];
      const o = { suit: SUITS[rng() % 4], mode: rng() % 2 ? 'wiz' : 'narr' };
      plays.push({ seat: i, eff: effOf(c, o) });
    }
    const trump = [null, ...SUITS][rng() % 5];
    for (const rule of [undefined, 'einfarbig']) {
      const p = rule ? plays.filter((x) => ['num', 'wiz', 'narr'].includes(x.eff.k)) : plays;
      if (!p.length) continue;
      assert.equal(winnerOf(p, trump, rule), trickWinner(p, trump, rule));
    }
  }
});
