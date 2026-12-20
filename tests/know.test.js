import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, setupRound } from '../src/engine.js';
import { botAction } from '../src/bot.js';
import { DECK, cardInfo } from '../src/cards.js';
import { knowledge } from '../src/ai/know.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true }));

function visible(s) {
  return new Set([...s.taken.flat(), ...s.voidPile, ...s.aside, ...(s.trumpCard ? [s.trumpCard] : []),
    ...s.trick.plays.map((p) => p.card), ...(s.done ? s.done.cards : [])]);
}

test('Wissen in 50 Partien: fremde Karten liegen nur in ihren möglichen Karten, Fehlfarben stimmen', () => {
  const setups = [
    { edition: 'j30' }, { edition: 'j20', wolke: 'end' }, { edition: 'j25' }, { edition: 'klassik' },
    { edition: 'klassik', variant: 'maximus' }, { edition: 'klassik', variant: 'einfarbig' }, { edition: 'klassik', variant: 'hellsehen' },
  ];
  let checked = 0;
  for (let g = 0; g < 50; g++) {
    const options = setups[g % setups.length];
    const n = options.variant === 'einfarbig' ? 3 + (g % 2) : 3 + (g % 4);
    let s = createGame({ seed: 700 + g, players: P(n), options });
    let k = 0;
    while (s.phase !== 'over' && k < 400) {
      const L = legal(s);
      const me = L.seat;
      if (L.phase === 'play' && !s.blind) {
        const K = knowledge(s, me);
        const vis = visible(s);
        assert.deepEqual(K.own, s.hands[me]);
        for (let p = 0; p < n; p++) {
          assert.equal(K.sizes[p], s.hands[p].length);
          if (p === me) continue;
          for (const c of s.hands[p]) {
            assert.ok(K.pools[p].includes(c) || K.known.get(c) === p, `Karte ${c} von Platz ${p} fehlt`);
            const i = cardInfo(c);
            if (i.type === 'num') assert.ok(!K.voids[p].has(i.suit), `${c}: Platz ${p} gilt fälschlich als blank in ${i.suit}`);
          }
          for (const c of K.pools[p]) assert.ok(!vis.has(c) && !s.hands[me].includes(c), `sichtbare/eigene Karte ${c} im Pool`);
        }
        if (options.variant !== 'einfarbig') {
          const union = new Set([...K.pools.flat(), ...K.known.keys()]);
          const truth = new Set([...s.hands.filter((_, p) => p !== me).flat(), ...s.deck.filter((c) => c !== 'WER')]);
          assert.deepEqual([...union].sort(), [...truth].sort());
        }
        assert.equal(K.deckSize, s.deck.length);
        checked++;
      }
      s = applyAction(s, botAction(s, me));
      k++;
    }
  }
  assert.ok(checked > 1000, 'geprüft: ' + checked);
});

test('Wissen: wer nicht bedient, hat die Farbe nicht; Sonderkarten verraten nichts', () => {
  const s0 = createGame({ seed: 1, players: P(4) });
  s0.dealer = 3; s0.round = 3;
  const rest = (...u) => DECK.filter((c) => !u.flat().includes(c));
  const hands = [['b5', 'b9', 'r2'], ['g4', 'JON', 'g1'], ['y7', 'y8', 'y9'], ['b2', 'r9', 'Z1']];
  let s = setupRound(s0, hands, ['g13', ...rest(hands, 'g13')]);
  for (const [seat, n] of [[0, 1], [1, 0], [2, 0], [3, 1]]) s = applyAction(s, { t: 'bid', seat, n });
  s = applyAction(s, { t: 'play', seat: 0, card: 'b5' });
  s = applyAction(s, { t: 'play', seat: 1, card: 'JON', suit: 'r' });
  s = applyAction(s, { t: 'play', seat: 2, card: 'y7' });
  const K = knowledge(s, 3);
  assert.deepEqual([...K.voids[2]], ['b']);
  assert.deepEqual([...K.voids[1]], []);
  assert.ok(!K.pools[1].includes('b5') && !K.pools[1].includes('Z1'));
});

test('Wissen: Einfarbig – jeder Platz kann nur Karten seines eigenen Stapels haben', () => {
  const s = createGame({ seed: 3, players: P(3), options: { edition: 'klassik', variant: 'einfarbig' } });
  const K = knowledge(s, 0);
  assert.ok(K.pools[1].every((c) => c === 'Z2' || c === 'N2' || c[0] === 'r'));
  assert.ok(K.pools[2].every((c) => c === 'Z3' || c === 'N3' || c[0] === 'g'));
});

test('Wissen: Werwolf-Halter hat die Trumpfkarte, bis er sie spielt', () => {
  const s0 = createGame({ seed: 1, players: P(3) });
  s0.dealer = 0; s0.round = 1;
  const s = setupRound(s0, [['b1'], ['WER'], ['b3']], ['Z2', ...DECK.filter((c) => !['b1', 'WER', 'b3', 'Z2'].includes(c))]);
  const K = knowledge(s, 0);
  assert.equal(K.known.get('Z2'), 1);
  assert.ok(!K.pools[2].includes('Z2'));
});

test('Wissen: Hellsehen Runde 1 – die eigene Karte ist unbekannt, die fremden sind bekannt', () => {
  const s = createGame({ seed: 9, players: P(3), options: { edition: 'klassik', variant: 'hellsehen' } });
  assert.ok(s.blind);
  const K = knowledge(s, 0);
  assert.deepEqual(K.own, []);
  assert.equal(K.known.get(s.hands[1][0]), 1);
  assert.ok(K.pools[1].includes(s.hands[0][0]), 'eigene Karte gilt als unbekannt');
});
