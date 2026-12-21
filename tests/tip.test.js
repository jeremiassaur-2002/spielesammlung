import test from 'node:test';
import assert from 'node:assert/strict';
import { tipAllowed, tipText, tipFor, tipTarget } from '../src/ui/tip.js';
import { createGame, applyAction, legal, botAction } from '../src/game.js';
import { normalizeCfg } from '../src/config.js';
import { cfgFormHTML, applyCfgInput } from '../src/ui/settings.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'd' + i, name: ['Ada', 'Ben', 'Cleo', 'Dora'][i], bot: false }));
const nm = (s) => (s === 0 ? 'Du' : ['Ada', 'Ben', 'Cleo', 'Dora'][s]);

test('Trainer-Tipp erlaubt: aus, für alle, für einzelne Geräte', () => {
  assert.equal(tipAllowed(normalizeCfg(), 'd0'), false);
  assert.equal(tipAllowed(normalizeCfg({ trainer: { mode: 'all' } }), 'd0'), true);
  const some = normalizeCfg({ trainer: { mode: 'some', ids: ['d1'] } });
  assert.equal(tipAllowed(some, 'd1'), true);
  assert.equal(tipAllowed(some, 'd0'), false);
  assert.equal(tipAllowed(some, undefined), false);
});

test('Tipp-Texte für jede Entscheidung', () => {
  const st = { bids: [2, 0, 1], players: P(3) };
  const t = (a) => tipText(a, st, 0, nm);
  assert.equal(t({ t: 'bid', n: 2 }), 'Tipp: 2 ansagen.');
  assert.equal(t({ t: 'play', card: 'KOB', suit: 'r' }), 'Tipp: Kobold als Rot spielen.');
  assert.equal(t({ t: 'play', card: 'GES', mode: 'wiz' }), 'Tipp: Gestaltenwandler als Zauberer spielen.');
  assert.equal(t({ t: 'play', card: 'b7' }), 'Tipp: Blau 7 spielen.');
  assert.equal(t({ t: 'trump', suit: 'g' }), 'Tipp: Trumpf Grün.');
  assert.equal(t({ t: 'trump', suit: null }), 'Tipp: kein Trumpf.');
  assert.equal(t({ t: 'vtrump', suit: 'r' }), 'Tipp: Trumpf Rot.');
  assert.equal(t({ t: 'vcopy', suit: 'b' }), 'Tipp: als Blau zählen lassen.');
  assert.equal(t({ t: 'vcopy', mode: 'narr' }), 'Tipp: als Narr zählen lassen.');
  assert.equal(t({ t: 'pass', card: 'r3' }), 'Tipp: Rot 3 weitergeben.');
  assert.equal(t({ t: 'hexe', give: 'N1', take: 'Z2' }), 'Tipp: Narr hineinlegen und Zauberer nehmen.');
  assert.equal(t({ t: 'wolke', d: -1 }), 'Tipp: Ansage auf 1 ändern.');
  assert.equal(t({ t: 'elster', take: true }), 'Tipp: Stich nehmen.');
  assert.equal(t({ t: 'elster', take: false }), 'Tipp: Liegen lassen.');
  assert.equal(t({ t: 'dirigent', lead: 0 }), 'Tipp: Selbst ausspielen.');
  assert.equal(t({ t: 'dirigent', lead: 2 }), 'Tipp: Cleo spielt aus.');
  assert.equal(t({ t: 'predict', magician: true }), 'Tipp: Den Schwarzen Magier nehmen.');
  assert.equal(t({ t: 'predict', take: { r: 1, b: 2 }, steal: [['g', 1]] }), 'Tipp: 2 × Blau, 1 × Grün, 1 × Rot nehmen.');
  assert.equal(t({ t: 'predict', take: {}, steal: [] }), 'Tipp: Keine Chips nehmen.');
  assert.equal(t({ t: 'return', chip: 'w' }), 'Tipp: Weiß zurückgeben.');
});

test('Tipp-Ziel: welcher Knopf oder welche Karte hervorgehoben wird', () => {
  assert.deepEqual(tipTarget({ t: 'bid', n: 2 }), { sel: '[data-bid="2"]' });
  assert.deepEqual(tipTarget({ t: 'play', card: 'KOB', suit: 'r' }), { card: 'KOB', sel: '[data-psuit="r"]' });
  assert.deepEqual(tipTarget({ t: 'play', card: 'b7' }), { card: 'b7' });
  assert.deepEqual(tipTarget({ t: 'trump', suit: null }), { sel: '[data-trump="none"]' });
  assert.deepEqual(tipTarget({ t: 'elster', take: false }), { sel: '[data-elster="0"]' });
  assert.deepEqual(tipTarget({ t: 'dirigent', lead: 2 }), { sel: '[data-lead="2"]' });
  assert.deepEqual(tipTarget({ t: 'hexe', give: 'N1', take: 'Z2' }), { card: 'N1', sel: '[data-take="Z2"]' });
  assert.deepEqual(tipTarget({ t: 'return', chip: 'w' }), { sel: '[data-xret="w"]' });
});

test('Tipp kommt vom Experten und hängt nicht von fremden Karten ab', () => {
  for (const game of ['wizard', 'extreme']) {
    let s = createGame({ seed: 41, players: P(4), options: { game, house: ['SCH', 'ELS'] } });
    let checked = 0;
    for (let k = 0; k < 400 && s.phase !== 'over' && checked < 12; k++) {
      const L = legal(s);
      const seat = L.multi ? L.multi[0] : L.seat;
      if (seat === 0 && ['bid', 'play', 'predict'].includes(L.phase)) {
        const a = tipFor(s, 0);
        assert.equal(a.seat, 0);
        assert.doesNotThrow(() => applyAction(s, a));
        // Fremde Hände untereinander tauschen: gleiches Wissen, gleicher Tipp.
        if (s.trick && s.trick.plays.length === 0 && s.hands[1].length === s.hands[2].length) {
          const t = JSON.parse(JSON.stringify(s));
          [t.hands[1], t.hands[2]] = [t.hands[2], t.hands[1]];
          if (!s.rlog || !s.rlog.length) assert.deepEqual(tipFor(t, 0), a, game + ' ' + L.phase);
        }
        checked++;
      }
      s = applyAction(s, botAction(s, seat));
    }
    assert.ok(checked >= 6, game + ': ' + checked);
  }
});

test('Regeln einstellen: Trainer-Tipp für alle oder einzelne Menschen im Raum', () => {
  const humans = [{ id: 'd0', name: 'Ada' }, { id: 'd1', name: 'Ben' }];
  let c = normalizeCfg();
  const h = cfgFormHTML(c, { humans });
  assert.ok(h.includes('<h4>Trainer-Tipp</h4>'));
  assert.ok(h.includes('data-k="trainer.mode" data-v="off"'));
  assert.ok(!h.includes('data-k="trainer.id"'));
  c = applyCfgInput(c, 'trainer.mode', 'some');
  const h2 = cfgFormHTML(c, { humans });
  assert.ok(h2.includes('data-k="trainer.id" data-v="d1"'));
  c = applyCfgInput(c, 'trainer.id', 'd1');
  assert.deepEqual(c.trainer, { mode: 'some', ids: ['d1'] });
  c = applyCfgInput(c, 'trainer.id', 'd1');
  assert.deepEqual(c.trainer.ids, []);
  assert.ok(cfgFormHTML(normalizeCfg({ game: 'extreme' }), { humans }).includes('<h4>Trainer-Tipp</h4>'));
  assert.ok(cfgFormHTML(normalizeCfg()).includes('<h4>Trainer-Tipp</h4>'), 'ohne Liste geht es auch');
});

test('Hellsehen: der Tipp verrät die eigene verdeckte Karte nicht', () => {
  const st = { bids: [0, 0, 0], players: P(3), blind: true };
  assert.equal(tipText({ t: 'play', card: 'r7' }, st, 0, nm), 'Tipp: Spiel deine Karte.');
  assert.equal(tipText({ t: 'bid', n: 1 }, st, 0, nm), 'Tipp: 1 ansagen.');
});
