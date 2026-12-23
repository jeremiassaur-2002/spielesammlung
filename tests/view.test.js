import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legal, levelAction, slotFor, stateForBot } from '../src/game.js';
import { viewFor } from '../src/view.js';
import { chachaRng, randInt } from '../src/rng.js';
import { randomKey } from '../src/net.js';
import { makeEntry, tricksOf } from '../src/archive.js';
import { defang, cleanRoster, cleanName } from '../src/clean.js';

const P = (n, lvl = 'mittel') => Array.from({ length: n }, (_, i) => ({ id: 'spieler' + i, name: 'S' + i, bot: true, lvl }));
const SETUPS = [{}, { edition: 'j25', bid: 'hidden' }, { edition: 'j20', bid: 'secret' }, { house: ['KOB', 'SCH', 'ELS', 'DIR'] }, { edition: 'klassik', variant: 'hellsehen' }, { edition: 'klassik', variant: 'einfarbig' }, { game: 'extreme' }];

// Alle Karten, die ein Platz nicht kennen darf.
function secrets(s, seat) {
  const early = ['bid', 'trump', 'deal'].includes(s.phase);
  return [...s.hands.flatMap((h, p) => ((s.blind ? p === seat && early : p !== seat) ? h : [])), ...(s.deck || [])];
}

test('Sicht: keine geheime Karte und kein Startwert steht irgendwo in der Sicht', () => {
  for (const options of SETUPS) {
    for (const seed of [randomKey(), 1, 2, 3, 4, 5, 6]) {
    let s = createGame({ seed, players: P(4), options });
    for (let k = 0; k < 220 && s.phase !== 'over'; k++) {
      for (let seat = 0; seat < 4; seat++) {
        const v = viewFor(s, seat);
        assert.equal(legal(v).seat, legal(s).seat);
        assert.equal(slotFor(v, seat), slotFor(s, seat));
        if (legal(s).seat === seat) assert.deepEqual(legal(v), legal(s));
        const text = JSON.stringify({ ...v, opts: null });
        assert.ok(!('key' in v) && v.seed === 0);
        // Schon gespielte und offen gezeigte Karten dürfen dort stehen, wo alle sie sehen.
        const shown = JSON.stringify([s.rlog, s.lastTrick, s.trick, s.played, s.taken, s.voidPile, s.events.filter((e) => ['hexe', 'deal', 'werwolf', 'trick', 'play', 'vreveal', 'vcopy'].includes(e.e)), s.pending && s.pending.passes && s.pending.passes[seat]]);
        for (const c of secrets(s, seat)) if (!shown.includes(`"${c}"`)) assert.ok(!text.includes(`"${c}"`), `${c} bei ${s.phase}`);
        if (s.pending && s.pending.passes) assert.ok(Object.keys(v.pending.passes).every((p) => Number(p) === seat));
        if (options.bid && s.phase === 'bid') v.bids.forEach((b, p) => assert.ok(p === seat || b === null || b === '?'));
        if (options.bid === 'secret' && s.phase === 'play') v.bids.forEach((b, p) => assert.ok(p === seat || b === '?'));
      }
      const L = legal(s);
      s = applyAction(s, levelAction(s, L.multi ? L.multi[0] : L.seat, 'mittel'));
    }
  }
  }
});

test('Faire Computer spielen mit ihrer Sicht genauso wie mit dem ganzen Stand', () => {
  for (const options of SETUPS) {
    let s = createGame({ seed: 91, players: P(4), options });
    for (let k = 0; k < 40 && s.phase !== 'over'; k++) {
      const L = legal(s);
      const seat = L.multi ? L.multi[0] : L.seat;
      for (const lvl of ['leicht', 'mittel', 'schwer', 'experte']) assert.deepEqual(levelAction(stateForBot(s, seat), seat, lvl), levelAction(s, seat, lvl), lvl);
      s = applyAction(s, levelAction(s, seat, 'mittel'));
    }
  }
});

test('Nur Allwissend bekommt den ganzen Stand', () => {
  const s = createGame({ seed: 5, players: [...P(2, 'ultra'), ...P(1, 'allwissend').map((p) => ({ ...p, id: 'x' }))] });
  assert.ok(stateForBot(s, 0).hands[1].every((c) => c === '?'));
  assert.equal(stateForBot(s, 2), s);
});

test('Allwissend: nur gültige Züge in allen Spielarten', () => {
  for (const options of [...SETUPS, { edition: 'j30', wolke: 'end' }]) {
    let s = createGame({ seed: 17, players: P(4), options });
    for (let k = 0; k < 60 && s.phase !== 'over'; k++) {
      const L = legal(s);
      for (const seat of L.multi || [L.seat]) if (seat === (L.multi ? L.multi[0] : L.seat)) s = applyAction(s, levelAction(s, seat, 'allwissend'));
      if (s.phase === 'over') break;
    }
  }
});

test('ChaCha20 stimmt mit dem Prüfwert aus RFC 8439 (2.3.2) überein; Mischen nutzt alle Karten', () => {
  const key = [0x03020100, 0x07060504, 0x0b0a0908, 0x0f0e0d0c, 0x13121110, 0x17161514, 0x1b1a1918, 0x1f1e1d1c];
  const rng = chachaRng(key, 0x09000000, 0x4a000000, 0);
  for (let i = 0; i < 16; i++) rng(); // Block 0
  assert.deepEqual([rng(), rng(), rng(), rng()], [0xe4e7f110, 0x15593bd1, 0x1fdd0f50, 0xc47120a3]);
  const n = [0, 0, 0];
  for (let i = 0; i < 3000; i++) n[randInt(rng, 3)]++;
  assert.ok(n.every((x) => x > 850 && x < 1150));
});

test('Archiv: Partie mit geheimem Startwert lässt sich nach der Offenlegung nachspielen', () => {
  const seed = randomKey();
  let s = createGame({ seed, players: P(3) });
  const log = [];
  while (s.phase !== 'over') { const a = levelAction(s, legal(s).seat, 'mittel'); log.push(a); s = applyAction(s, a); }
  const e = JSON.parse(JSON.stringify(makeEntry({ gameId: 'g', seed, cfg: s.opts, roster: P(3), mySeat: 0, log, state: s })));
  assert.equal(tricksOf(e).length, 20);
});

test('Fremde Daten: HTML-Zeichen, falsche Kader und unsichtbare Zeichen werden entschärft', () => {
  assert.deepEqual(defang({ a: ['<img src=x onerror=1>', 3], 'b"': null }), { a: ['img src=x onerror=1', 3], b: null });
  assert.equal(cleanRoster([{ id: 'a b', name: 'x' }]), null);
  assert.equal(cleanRoster([{ id: 'a', name: 'x' }, { id: 'a', name: 'y' }]), null);
  assert.equal(cleanName('  An\u202ena\n '), 'Anna');
  assert.equal(cleanName({}), '?');
});
