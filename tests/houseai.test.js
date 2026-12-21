// Computer-Spieler mit Hauskarten: Mittel, Simulation (Schwer/Experte), Wissen, alle Stufen im Langlauf.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, setupRound, countCards, trickWinner, effOf } from '../src/engine.js';
import { botAction as gameBotAction } from '../src/game.js';
import { botAction } from '../src/bot.js';
import { DECK, HOUSE, SUITS, cardInfo, deckFor } from '../src/cards.js';
import { makeRng } from '../src/rng.js';
import { knowledge } from '../src/ai/know.js';
import { simulate, winnerOf, sampleHands } from '../src/ai/sim.js';
import { experteAction } from '../src/ai/experte.js';

const H = HOUSE;
const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true }));

function fixed(hands, trump, opts = {}) {
  const s = createGame({ seed: 1, players: P(hands.length), options: { house: H, bid: 'free', ...opts } });
  s.dealer = 0;
  s.round = hands[0].length;
  const used = new Set([...hands.flat(), trump]);
  return setupRound(s, hands, [trump, ...deckFor('j30', H).filter((c) => !used.has(c))]);
}
function bidAll(s, bids) {
  while (legal(s).phase === 'bid') { const seat = legal(s).seat; s = applyAction(s, { t: 'bid', seat, n: bids[seat] }); }
  return s;
}
const play = (s, seat, card, x = {}) => applyAction(s, { t: 'play', seat, card, ...x });

test('winnerOf entscheidet Stiche mit Hauskarten wie die Engine', () => {
  const rng = makeRng(4242);
  const playable = [...DECK, ...H].filter((c) => c !== 'WER' && c !== 'VAM');
  const houseOnly = [...H, 'Z1', 'N1', 'b3', 'r7', 'g12', 'y1', 'BOM', 'DRA', 'FEE'];
  for (let t = 0; t < 20000; t++) {
    const n = 3 + (rng() % 4);
    const pool = t % 2 ? playable : houseOnly;
    const plays = [];
    for (let i = 0; i < n; i++) {
      const c = pool[rng() % pool.length];
      plays.push({ seat: i, eff: effOf(c, { suit: SUITS[rng() % 4], mode: rng() % 2 ? 'wiz' : 'narr' }) });
    }
    const trump = [null, ...SUITS][rng() % 5];
    assert.equal(winnerOf(plays, trump), trickWinner(plays, trump), JSON.stringify({ plays, trump }));
  }
});

function* states(games) {
  for (let g = 0; g < games; g++) {
    const n = 3 + (g % 4);
    let s = createGame({ seed: 8800 + g, players: P(n), options: { house: H, edition: ['j30', 'klassik', 'j20', 'j25'][g % 4] } });
    let k = 0;
    while (s.phase !== 'over' && k++ < 900) {
      if (s.phase === 'play' && !s.blind) yield s;
      const L = legal(s);
      s = applyAction(s, botAction(s, L.multi ? L.multi[0] : L.seat));
    }
  }
}

// Spur der Simulation (Karten, Elster- und Dirigent-Entscheidungen) in der Engine nachspielen.
function replay(s) {
  const n = s.players.length;
  const trace = [];
  const res = simulate({
    n, trump: s.trumpSuit, trumpCard: s.trumpCard, hands: s.hands, bids: s.bids, tricks: s.tricks, wolke: s.wolkeCount, oath: s.oath,
    leader: s.trick.leader, plays: s.trick.plays, trace,
  });
  let e = s;
  for (const t of trace) {
    while (e.phase === 'wolke') e = applyAction(e, { t: 'wolke', seat: legal(e).seat, d: legal(e).wolke[0] });
    if (['pass', 'hexe', 'vtrump', 'vcopy'].includes(e.phase)) return { res, e, complete: false };
    const kind = t.elster !== undefined ? 'elster' : t.dirigent !== undefined ? 'dirigent' : 'play';
    assert.equal(e.phase, kind, 'gleiche Phase in Engine und Simulation');
    assert.equal(legal(e).seat, t.seat);
    if (kind === 'elster') { e = applyAction(e, { t: 'elster', seat: t.seat, take: t.elster }); continue; }
    if (kind === 'dirigent') { e = applyAction(e, { t: 'dirigent', seat: t.seat, lead: t.dirigent }); continue; }
    const L = legal(e);
    assert.ok(L.plays.includes(t.card), `Karte ${t.card} ist erlaubt`);
    const type = cardInfo(t.card).type;
    if (type === 'jon' || type === 'hex' || (type === 'vam' && e.trumpCard === 'WER')) return { res, e, complete: false };
    const need = L.needs[t.card];
    e = applyAction(e, { t: 'play', seat: t.seat, card: t.card, ...(need === 'suit' ? { suit: t.eff.suit } : need === 'mode' ? { mode: t.eff.k } : {}) });
  }
  return { res, e, complete: true };
}

test('Simulation mit Hauskarten: jede Entscheidung regelkonform, Stiche und Schwur wie in der Engine', () => {
  let full = 0; let total = 0; let decisions = 0;
  for (const s of states(28)) {
    total++;
    const { res, e, complete } = replay(s);
    if (!complete) continue;
    let f = e;
    while (f.phase === 'wolke' && f.round === s.round) f = applyAction(f, { t: 'wolke', seat: legal(f).seat, d: legal(f).wolke[0] });
    assert.ok(f.round !== s.round || f.phase === 'over', 'Runde zu Ende, Phase ' + f.phase);
    const h = f.history[f.history.length - 1];
    assert.deepEqual(res.tricks, h.tricks, 'Stiche wie in der Engine');
    assert.deepEqual(res.oath, h.oath, 'Schwur wie in der Engine');
    full++;
  }
  for (const s of states(6)) { const t = []; simulate({ n: s.players.length, trump: s.trumpSuit, trumpCard: s.trumpCard, hands: s.hands, bids: s.bids, tricks: s.tricks, wolke: s.wolkeCount, oath: s.oath, leader: s.trick.leader, plays: s.trick.plays, trace: t }); decisions += t.filter((x) => x.elster !== undefined || x.dirigent !== undefined).length; }
  assert.ok(total > 300 && full > 120, `geprüft ${total}, vollständig ${full}`);
  assert.ok(decisions > 10, 'Elster/Dirigent in der Simulation: ' + decisions);
});

test('Simulation: wer den Schwur auf der Hand hat, schwört', () => {
  const s = bidAll(fixed([['SWR', 'g1'], ['b5', 'g2'], ['b7', 'g3']], 'r9'), [0, 0, 0]);
  const r = simulate({ n: 3, trump: s.trumpSuit, trumpCard: s.trumpCard, hands: s.hands, bids: s.bids, tricks: s.tricks, wolke: s.wolkeCount, oath: s.oath, leader: 1, plays: [] });
  assert.deepEqual(r.oath, [true, false, false]);
});

test('Wissen mit Hauskarten: Pools enthalten genau die unbekannten Karten', () => {
  let checked = 0;
  for (const s of states(16)) {
    const me = legal(s).seat;
    const K = knowledge(s, me);
    const union = new Set([...K.pools.flat(), ...K.known.keys()]);
    const truth = new Set([...s.hands.filter((_, p) => p !== me).flat(), ...s.deck.filter((c) => c !== 'WER')]);
    assert.deepEqual([...union].sort(), [...truth].sort());
    const hands = sampleHands(K, makeRng(checked + 3));
    assert.ok(hands);
    checked++;
  }
  assert.ok(checked > 150, 'geprüft: ' + checked);
});

test('Mittel: Elster nimmt, wenn es der Ansage näher kommt; Dirigent wählt sich selbst, wenn Stiche fehlen', () => {
  const elster = (bid0, chest) => {
    let s = bidAll(fixed([['ELS', 'g1', 'g4'], ['b5', 'g2', 'g5'], [chest ? 'SCH' : 'b7', 'g3', 'g6']], 'r9'), [bid0, 0, 0]);
    s = play(play(play(s, 1, 'b5'), 2, chest ? 'SCH' : 'b7', chest ? { suit: 'b' } : {}), 0, 'ELS');
    assert.equal(legal(s).phase, 'elster');
    return botAction(s, 0).take;
  };
  assert.equal(elster(1, false), true);
  assert.equal(elster(0, false), false);
  assert.equal(elster(1, true), false, 'zwei Stiche wären einer zu viel');
  assert.equal(elster(2, true), true);
  const dir = (bid0) => {
    let s = bidAll(fixed([['DIR', 'g1', 'g4'], ['b5', 'g2', 'g5'], ['b7', 'g3', 'g6']], 'r9'), [bid0, 0, 0]);
    s = play(play(play(s, 1, 'b5'), 2, 'b7'), 0, 'DIR');
    return botAction(s, 0).lead;
  };
  assert.equal(dir(1), 0);
  assert.equal(dir(0), 2);
});

test('Mittel spielt 120 Partien mit allen Hauskarten ohne ungültigen Zug', () => {
  let hit = 0; let total = 0;
  for (let g = 0; g < 120; g++) {
    const n = 3 + (g % 4);
    const options = { house: H, edition: ['j30', 'klassik', 'j20', 'j25'][g % 4], variant: g % 10 === 5 ? 'hellsehen' : 'normal', bid: g % 3 ? 'pm1' : 'free' };
    let s = createGame({ seed: 31000 + g, players: P(n), options });
    const all = deckFor(s.opts.edition, H).length;
    let guard = 0;
    while (s.phase !== 'over') {
      const L = legal(s);
      s = applyAction(s, botAction(s, L.multi ? L.multi[0] : L.seat));
      assert.ok(++guard < 30000);
    }
    assert.equal(countCards(s), all);
    for (const h of s.history) for (let i = 0; i < n; i++) { total++; if (h.bids[i] === h.tricks[i]) hit++; }
  }
  assert.ok(hit / total > 0.3, 'Trefferquote ' + (hit / total).toFixed(3));
});

test('Alle Stufen spielen mit Hauskarten ohne ungültigen Zug', () => {
  const L4 = ['leicht', 'mittel', 'schwer', 'experte'];
  for (let g = 0; g < 16; g++) {
    const n = 3 + (g % 4);
    const players = Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, lvl: L4[(g + i) % 4] }));
    let s = createGame({ seed: 32000 + g, players, options: { house: H, edition: ['j30', 'klassik'][g % 2] } });
    while (s.phase !== 'over' && s.round <= 5) {
      const L = legal(s);
      s = applyAction(s, gameBotAction(s, L.multi ? L.multi[0] : L.seat));
    }
  }
});

test('Experte: Elster per Simulation – im letzten Stich nimmt er genau dann, wenn die Ansage dann stimmt', () => {
  const at = (bid0) => {
    let s = bidAll(fixed([['ELS'], ['b5'], ['b7']], 'r9'), [bid0, 0, 0]);
    return play(play(play(s, 1, 'b5'), 2, 'b7'), 0, 'ELS');
  };
  assert.equal(experteAction(at(1), 0).take, true);
  assert.equal(experteAction(at(0), 0).take, false);
  let s = bidAll(fixed([['DIR', 'g1', 'g4'], ['b5', 'g2', 'g5'], ['b7', 'g3', 'g6']], 'r9'), [1, 0, 0]);
  s = play(play(play(s, 1, 'b5'), 2, 'b7'), 0, 'DIR');
  const a = experteAction(s, 0);
  assert.equal(a.t, 'dirigent');
  assert.ok([0, 1, 2].includes(a.lead));
  assert.deepEqual(experteAction(s, 0), a);
});

test('Experte: Elster lässt liegen, wenn er den Stich mit dem Zauberer ohnehin holt (Mittel nähme ihn)', () => {
  let s = bidAll(fixed([['ELS', 'Z1'], ['b5', 'g2'], ['b7', 'g3']], 'r9'), [1, 0, 0]);
  s = play(play(play(s, 1, 'b5'), 2, 'b7'), 0, 'ELS');
  assert.equal(botAction(s, 0).take, true);
  assert.equal(experteAction(s, 0).take, false);
});

test('Experte rechnet den Schwur doppelt', async () => {
  const { scoreOf } = await import('../src/ai/experte.js');
  assert.equal(scoreOf(2, { tricks: [2, 0], wolke: [0, 0], oath: [true, false] }, 0), 80);
  assert.equal(scoreOf(2, { tricks: [0, 3], wolke: [0, 0], oath: [true, false] }, 0), -40);
  assert.equal(scoreOf(0, { tricks: [0, 3], wolke: [0, 0], oath: [true, false] }, 1), -30);
});

test('Schwer: spätere Eisblock oder Elster gelten als Gefahr; eigene Elster holt fehlende Stiche', async () => {
  const { winChance } = await import('../src/ai/schwer.js');
  const { schwerAction } = await import('../src/ai/schwer.js');
  let s = bidAll(fixed([['g1', 'g4'], ['b9', 'g2'], ['r2', 'g3']], 'r9'), [0, 0, 1]);
  s = play(s, 1, 'b9');
  const K = knowledge(s, 2);
  const only = (card) => ({ ...K, known: new Map(), pools: K.pools.map((p, q) => (q === 0 ? [card] : p)), sizes: K.sizes.map((x, q) => (q === 0 ? 1 : x)), voids: K.voids.map(() => new Set()) });
  const eff = effOf('r2', {});
  assert.equal(winChance(s, 2, only('N1'), eff), 1);
  assert.equal(winChance(s, 2, only('EIS'), eff), 0, 'Eisblock nimmt dem Trumpf den Stich');
  assert.equal(winChance(s, 2, only('ELS'), eff), 0, 'Elster nimmt den Stich');
  let t = bidAll(fixed([['ELS', 'b2'], ['b9', 'g2'], ['b12', 'g3']], 'r9'), [1, 0, 0]);
  t = play(play(t, 1, 'b9'), 2, 'b12');
  assert.equal(schwerAction(t, 0).card, 'ELS');
  let u = bidAll(fixed([['ELS', 'b2'], ['b9', 'g2'], ['b12', 'g3']], 'r9'), [0, 0, 0]);
  u = play(play(u, 1, 'b9'), 2, 'b12');
  assert.equal(schwerAction(u, 0).card, 'b2', 'ohne Bedarf bleibt die Elster auf der Hand');
});
