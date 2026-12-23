import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyMut, applyAction, waiting, clone, legalFor, face } from '../src/uno/engine.js';
import { botAction, botReaction, botCallsUno, botThink, levelKind, makeRand, guess, hiddenIds } from '../src/uno/bots.js';
import { VARIANTS } from '../src/uno/config.js';

const LEVELS = ['leicht', 'mittel', 'schwer', 'allwissend'];
const table = (variant, n, seed, cfg = {}) => createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: true, lvl: LEVELS[i % 4] })), cfg: { variant, ...cfg } });

// Spielt eine Runde nur mit Computern zu Ende; jeder Zug muss erlaubt sein, sonst wirft applyMut.
function playOut(s, r, rounds = 2) {
  let k = 0;
  while (s.phase !== 'end' && k++ < 6000) {
    let done = false;
    for (let i = 0; i < s.n && !done; i++) {
      if (waiting(s).includes(i)) continue;
      const x = botReaction(s, i, s.players[i].lvl, r);
      if (x) { applyMut(s, x); done = true; }
    }
    if (done) continue;
    const w = waiting(s)[0];
    if (botCallsUno(s, w, s.players[w].lvl, r)) applyMut(s, { t: 'uno', seat: w });
    applyMut(s, botAction(s, w, s.players[w].lvl, { rounds, rand: r }));
  }
  return s.phase === 'end';
}

for (const variant of VARIANTS) {
  test(`Computer spielen ${variant} mit allen Hausregeln zu Ende`, () => {
    const sizes = variant === 'teams' ? [4, 6, 16] : [2, 3, 5, 16];
    for (const n of sizes) for (let seed = 1; seed <= 4; seed++) {
      const all = { stack: seed % 2 === 0, until: seed % 2 === 1, jump: seed > 2, seven0: seed > 1, doubt: true, uno: seed !== 3 };
      const s = table(variant, n, seed * 31, all);
      assert.ok(playOut(s, makeRand(seed)), `${variant} mit ${n} blieb hängen`);
    }
  });
}

test('faire Stufen entscheiden ohne fremde Karten: andere Verteilung, gleicher Zug', () => {
  let checked = 0;
  for (const variant of VARIANTS) for (let seed = 1; seed <= 6; seed++) {
    const s = table(variant, 4, seed * 7 + 1);
    const r = makeRand(seed);
    for (let i = 0; i < 12 + seed * 4 && s.phase !== 'end'; i++) applyMut(s, botAction(s, waiting(s)[0], 'mittel', { rand: r }));
    if (s.phase === 'end') continue;
    const seat = waiting(s)[0];
    const t = clone(s);
    // Alles tauschen, was der Platz nicht sieht: fremde Hände und Stapel.
    if (t.dark) {
      // Flip: Bei den anderen sieht jeder die unbenutzte Seite, und nach einem Flip kennt man sie noch.
      t.faces = t.faces.slice(); t.dark = t.dark.slice();
      const [front, back, bit] = t.side ? [t.dark, t.faces, 2] : [t.faces, t.dark, 1];
      const turn = (a, ids) => { const f = ids.map((id) => a[id]).reverse(); ids.forEach((id, k) => { a[id] = f[k]; }); };
      turn(front, [...t.hands.flatMap((h, i) => (i === seat ? [] : h.filter((id) => !(t.seen[id] & bit)))), ...t.pile]);
      turn(back, t.pile);
    } else {
      const slots = [];
      for (let i = 0; i < t.n; i++) if (i !== seat) t.hands[i].forEach((_, j) => slots.push([t.hands[i], j]));
      t.pile.forEach((_, j) => slots.push([t.pile, j]));
      const ids = slots.map(([a, j]) => a[j]).reverse();
      slots.forEach(([a, j], k) => { a[j] = ids[k]; });
    }
    // Verdeckt liegende Lügenkarte und verdeckter Bluff gehören auch dazu.
    if (t.pending && t.pending.doubt) t.pending.bluff = !t.pending.bluff;
    for (const lvl of ['leicht', 'mittel', 'schwer']) {
      const a = botAction(s, seat, lvl, { rounds: 6, rand: makeRand(99) });
      const b = botAction(t, seat, lvl, { rounds: 6, rand: makeRand(99) });
      assert.deepEqual(a, b, `${lvl} in ${variant}`);
      checked++;
    }
  }
  assert.ok(checked > 60, 'zu wenige Lagen geprüft: ' + checked);
});

test('die Stufe mit Kartenwissen zweifelt nur echte Lügen an', () => {
  let lies = 0; let truths = 0;
  for (let seed = 1; seed < 80; seed++) {
    const s = table('liar', 4, seed); const r = makeRand(seed);
    for (let i = 0; i < 60 && s.phase !== 'end'; i++) {
      const w = waiting(s)[0];
      if (s.phase === 'claim') {
        const lie = face(s, s.claim.id) !== s.claim.f;
        assert.equal(botAction(s, w, 'allwissend', { rand: r }).t, lie ? 'doubt' : 'believe');
        if (lie) lies++; else truths++;
      }
      applyMut(s, botAction(s, w, 'mittel', { rand: r }));
    }
  }
  assert.ok(lies > 20 && truths > 20);
});

test('Computer verändern den Spielstand beim Nachdenken nicht', async () => {
  for (const variant of VARIANTS) {
    const s = table(variant, 4, 5); const before = JSON.stringify(s);
    botAction(s, waiting(s)[0], 'schwer', { rounds: 5, rand: makeRand(1) });
    const a = await botThink(s, waiting(s)[0], 'allwissend', { budgetMs: 20, rand: makeRand(1) });
    assert.equal(JSON.stringify(s), before);
    assert.ok(applyAction(s, a));
  }
});

test('Stufennamen des Raums', () => {
  assert.equal(levelKind('leicht'), 'leicht');
  assert.equal(levelKind('ultra'), 'schwer');
  assert.equal(levelKind('allwissend'), 'alle');
  assert.equal(levelKind('unbekannt'), 'mittel');
  assert.equal(levelKind('constructor'), 'mittel');
});

test('Flip: Schwer denkt sich Hände aus, die zu den sichtbaren Rückseiten passen', () => {
  const r = makeRand(7); let kept = 0; let changed = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = table('flip', 4, seed * 5);
    for (let i = 0; i < 40 && s.phase !== 'end'; i++) applyMut(s, botAction(s, waiting(s)[0], 'mittel', { rand: r }));
    if (s.phase === 'end') continue;
    const seat = waiting(s)[0];
    const t = guess(s, seat, hiddenIds(s, seat), r);
    const [front, back, gf, gb, bit] = s.side ? [s.dark, s.faces, t.dark, t.faces, 2] : [s.faces, s.dark, t.faces, t.dark, 1];
    const all = (a) => a.slice().sort().join();
    assert.equal(all(gf), all(front)); assert.equal(all(gb), all(back));
    for (const id of s.hands[seat]) assert.ok(gf[id] === front[id] && gb[id] === back[id]);
    for (const d of s.disc) assert.ok(gf[d.id] === front[d.id] && gb[d.id] === back[d.id]);
    s.hands.forEach((h, i) => {
      if (i === seat) return;
      assert.deepEqual(t.hands[i].map((id) => gb[id]), h.map((id) => back[id]));
      for (const id of h) if (s.seen[id] & bit) { assert.equal(gf[id], front[id]); kept++; } else if (gf[id] !== front[id]) changed++;
    });
  }
  assert.ok(kept > 5 && changed > 40, `gemerkt ${kept}, geraten ${changed}`);
});
