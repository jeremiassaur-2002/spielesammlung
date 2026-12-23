// Kartenschutz: Die Sicht eines Platzes darf nicht davon abhängen, welche Karten er nicht kennen kann.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction } from '../src/uno/engine.js';
import { viewFor } from '../src/uno/view.js';
import { VARIANTS } from '../src/uno/config.js';
import { randomAction } from './uno-helpers.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'geheim-' + i, name: 'P' + i, bot: i > 1, lvl: 'schwer' }));
function lcg(seed) { let x = seed >>> 0; return (n) => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return Math.floor((x / 4294967296) * n); }; }

test('Sicht bleibt gleich, wenn man alle verdeckten Karten vertauscht', () => {
  for (const variant of VARIANTS) {
    for (let g = 0; g < 6; g++) {
      const r = lcg(g * 101 + 3);
      let s = createGame({ seed: g + 1, players: people(4), cfg: { variant, uno: g % 2 === 0, jump: true } });
      for (let i = 0; i < 90 && s.phase !== 'end'; i++) {
        s = applyAction(s, randomAction(s, r));
        for (let seat = 0; seat < 4; seat++) {
          const hidden = [...s.hands.flatMap((h, k) => (k === seat ? [] : h)), ...s.pile, ...s.aside];
          // Verdeckte Lügenkarte auf dem Tisch: kennt nur, wer sie gelegt hat.
          if (s.claim && s.claim.seat !== seat) hidden.push(s.claim.id);
          if (s.lc) for (const [k, id] of Object.entries(s.lc.cards)) if (Number(k) !== seat) hidden.push(id);
          const t = { ...s, faces: s.faces.slice(), dark: s.dark && s.dark.slice(), mark: s.mark && s.mark.slice() };
          const mixAll = (ids, arrays) => { for (let k = ids.length - 1; k > 0; k--) { const j = r(k + 1); for (const a of arrays) if (a) [a[ids[k]], a[ids[j]]] = [a[ids[j]], a[ids[k]]]; } };
          if (s.dark) {
            // Flip: Die Seite, die gerade nicht gespielt wird, sieht man bei den anderen, im Stapel aber nicht.
            mixAll(hidden, [s.side ? t.dark : t.faces]);
            mixAll([...s.pile, ...s.aside], [s.side ? t.faces : t.dark]);
          } else mixAll(hidden, [t.faces, t.mark]);
          // Bereits gezogene Ereignisse zeigen dem Platz nur seine eigenen Karten; die können inzwischen weitergewandert sein.
          const strip = (v) => JSON.stringify({ ...v, ev: v.ev.map(({ fs, ...e }) => ({ ...e, own: !!fs })) });
          assert.equal(strip(viewFor(t, seat)), strip(viewFor(s, seat)), `${variant}, Zug ${i}, Platz ${seat}`);
        }
      }
    }
  }
});

test('Sicht verrät weder Startwert noch Stapel noch Geräte-Kennungen, und fremde Ereignisse keine Karten', () => {
  let s = createGame({ seed: 123456789, players: people(4), cfg: { variant: 'klassik' } });
  for (let i = 0; i < 30 && s.phase !== 'end'; i++) s = applyAction(s, randomAction(s, lcg(i)));
  for (let seat = -1; seat < 4; seat++) {
    const v = viewFor(s, seat);
    const keys = JSON.stringify(v);
    for (const bad of ['"rng"', '"faces"', '"ids"', 'geheim-', '"hands"', '"lack"', '"bluff":true', '"bluff":false']) assert.ok(!keys.includes(bad), bad);
    assert.equal(typeof v.pile, 'number');
    for (const e of v.ev) if (e.fs) assert.ok(e.seat === seat || e.to === seat);
    assert.equal(v.hand.length, seat < 0 ? 0 : s.hands[seat].length);
  }
});

test('Flip: Von den anderen sieht man genau die Seite, die gerade nicht gespielt wird', () => {
  const r = lcg(5);
  let flips = 0;
  for (let g = 0; g < 12; g++) {
    let s = createGame({ seed: g + 40, players: people(4), cfg: { variant: 'flip' } });
    for (let i = 0; i < 120 && s.phase !== 'end'; i++) {
      const side = s.side;
      s = applyAction(s, randomAction(s, r));
      if (s.side !== side) flips++;
      const idle = s.side ? s.faces : s.dark;
      for (const seat of [0, 1, 2, 3, null]) {
        const v = viewFor(s, seat);
        v.players.forEach((p, k) => {
          if (k === seat) { assert.equal(p.backs, undefined); return; }
          assert.deepEqual(p.backs, s.hands[k].map((id) => idle[id]).sort());
          // Die Reihenfolge verrät nicht, welche Karte zuletzt dazukam, und Nummern stehen keine dabei.
          assert.ok(p.backs.every((f) => typeof f === 'string'));
        });
      }
    }
  }
  assert.ok(flips > 10, 'zu selten gedreht: ' + flips);
  for (const variant of VARIANTS) if (variant !== 'flip') assert.ok(viewFor(createGame({ seed: 1, players: people(4), cfg: { variant } }), 0).players.every((p) => !('backs' in p)));
});
