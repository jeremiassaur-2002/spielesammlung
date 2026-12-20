import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, setupRound } from '../src/engine.js';
import { mittelAction } from '../src/bot.js';
import { DECK, BASE_DECK } from '../src/cards.js';
import { makeRng, shuffle } from '../src/rng.js';
import { knowledge } from '../src/ai/know.js';
import { schwerAction, winChance } from '../src/ai/schwer.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true }));

function round(n, hands, trumpCard, { dealer, edition = 'j30', bids } = {}) {
  const s0 = createGame({ seed: 2, players: P(n), options: { edition, bid: 'free' } });
  s0.dealer = dealer; s0.round = hands[0].length;
  const pool = edition === 'klassik' ? BASE_DECK : DECK;
  const used = new Set([...hands.flat(), trumpCard]);
  let s = setupRound(s0, hands, [trumpCard, ...pool.filter((c) => !used.has(c))]);
  for (let k = 0; k < n; k++) { const seat = (dealer + 1 + k) % n; s = applyAction(s, { t: 'bid', seat, n: bids[seat] }); }
  return s;
}

test('Schwer will keinen Stich: an zweiter Stelle mit Blau 5 und Blau 12 auf Blau 3 spielt er Blau 5', () => {
  let s = round(4, [['b3', 'g1'], ['b5', 'b12'], ['y2', 'y3'], ['g7', 'g8']], 'r1', { dealer: 3, bids: [1, 0, 0, 1] });
  s = applyAction(s, { t: 'play', seat: 0, card: 'b3' });
  assert.equal(mittelAction(s, 1).card, 'b12', 'Mittel wirft die hohe Karte');
  assert.equal(schwerAction(s, 1).card, 'b5');
});

test('Schwer braucht einen Stich: mit Zauberer und höchstem verbliebenem Trumpf spielt er den Trumpf', () => {
  const s = round(3, [['Z1', 'r13'], ['b2', 'b3'], ['g2', 'g3']], 'r1', { dealer: 2, edition: 'klassik', bids: [1, 0, 0] });
  s.taken[1].push('Z2', 'Z3', 'Z4', 'b4', 'b5', 'b6');
  assert.equal(mittelAction(s, 0).card, 'Z1', 'Mittel nimmt den Zauberer');
  assert.equal(schwerAction(s, 0).card, 'r13');
});

test('Gewinnchance: wer die Farbe nachweislich nicht hat und kein Trumpf/Zauberer mehr offen ist, kann nicht überstechen', () => {
  const s = round(3, [['b10', 'g1', 'y1'], ['b12', 'b4', 'y2'], ['g5', 'g6', 'y3']], 'r1', { dealer: 2, edition: 'klassik', bids: [1, 1, 0] });
  // Vorher gespielter Stich: Platz 2 hat auf Blau nicht bedient. Alle Zauberer und alle Roten sind weg.
  const gone = ['b2', 'b3', 'g13', 'Z1', 'Z2', 'Z3', 'Z4', ...Array.from({ length: 12 }, (_, i) => 'r' + (i + 2))];
  s.taken[0].push(...gone);
  s.rlog.push({ t: 'trick', plays: [[0, 'b2', 'num', 'b'], [1, 'b3', 'num', 'b'], [2, 'g13', 'num', 'g']] });
  const t = applyAction(s, { t: 'play', seat: 0, card: 'b10' });
  const eff = { k: 'num', suit: 'b', val: 48 };
  assert.equal(winChance(t, 1, knowledge(t, 1), eff), 1);
  t.rlog = [];
  const without = winChance(t, 1, knowledge(t, 1), eff);
  assert.ok(without > 0 && without < 1, 'ohne Fehlfarben-Wissen unsicher: ' + without);
  assert.equal(winChance(t, 1, knowledge(t, 1), { k: 'num', suit: 'b', val: 16 }), 0, 'Blau 4 ist schon geschlagen');
});

// Unbekannte Karten neu verteilen (gleiche Größen) – öffentlich bleibt alles gleich.
function scramble(s, me, seed) {
  const t = JSON.parse(JSON.stringify(s));
  const others = t.hands.map((h, p) => (p === me ? null : h.length));
  const pool = shuffle([...t.hands.filter((_, p) => p !== me).flat(), ...t.deck], makeRng(seed));
  let k = 0;
  t.hands = t.hands.map((h, p) => (p === me ? h : pool.slice(k, (k += others[p]))));
  t.deck = pool.slice(k);
  if (t.opts.bid === 'secret') t.bids = t.bids.map((b, p) => (p === me || b === null ? b : b + 1));
  return t;
}

test('Schwer liest keine fremden Karten und keine geheimen Ansagen', () => {
  let checked = 0;
  for (let g = 0; g < 16; g++) {
    let s = createGame({ seed: 5300 + g, players: P(3 + (g % 4)), options: g % 2 ? { bid: 'secret' } : {} });
    while (s.phase !== 'over') {
      const L = legal(s);
      if (L.phase === 'play' && L.plays.length > 1) {
        assert.deepEqual(schwerAction(scramble(s, L.seat, g * 1000 + checked), L.seat), schwerAction(s, L.seat));
        checked++;
      }
      s = applyAction(s, schwerAction(s, L.multi ? L.multi[0] : L.seat));
    }
  }
  assert.ok(checked > 200, 'geprüft: ' + checked);
});

test('Schwer sagt mit einer kurzen Simulation an: oft anders als Mittel, ohne fremde Karten zu lesen', () => {
  let bids = 0; let diff = 0;
  for (let g = 0; bids < 120; g++) {
    let s = createGame({ seed: 5600 + g, players: P(4) });
    while (s.phase !== 'over' && s.round <= 8) {
      const L = legal(s);
      if (L.phase === 'bid') {
        const a = schwerAction(s, L.seat);
        assert.deepEqual(schwerAction(scramble(s, L.seat, bids + 1), L.seat), a);
        bids++;
        if (a.n !== mittelAction(s, L.seat).n) diff++;
      }
      s = applyAction(s, mittelAction(s, L.seat));
    }
  }
  assert.ok(diff / bids >= 0.1 && diff / bids <= 0.6, 'anders: ' + (diff / bids).toFixed(2));
});
