// Uno-Engine: Zufallspartien über alle Versionen und Regel-Kombinationen, dazu Invarianten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legalFor, waiting, inPlay, RuleError } from '../src/uno/engine.js';
import { VARIANTS, normalize, RULES } from '../src/uno/config.js';
import { symOf } from '../src/uno/cards.js';
import { randomAction } from './uno-helpers.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
function lcg(seed) { let x = seed >>> 0; return (n) => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return Math.floor((x / 4294967296) * n); }; }
function check(s) {
  const all = [...s.hands.flat(), ...s.pile, ...s.disc.map((d) => d.id), ...s.aside, ...(s.lc ? Object.values(s.lc.cards) : [])];
  assert.equal(all.length, s.faces.length, `Karten verschwunden in ${s.cfg.variant} ${s.phase}`);
  assert.equal(new Set(all).size, all.length, 'Karte doppelt');
  if (s.phase !== 'end') {
    const w = waiting(s);
    assert.ok(w.length, 'niemand am Zug');
    for (const i of w) assert.ok(inPlay(s, i) && legalFor(s, i).act, `Platz ${i} wartet ohne Zug: ${s.cfg.variant} ${s.phase}`);
  }
}

test('Zufallspartien laufen in jeder Version ohne Fehler bis zum Ende', () => {
  for (const variant of VARIANTS) {
    let ended = 0;
    for (let g = 0; g < 60; g++) {
      const r = lcg(g * 7919 + variant.length);
      let n = 2 + r(15);
      if (variant === 'teams') n = 4 + 2 * r(7);
      const cfg = { variant, uno: g % 2 === 1, length: g % 3 ? 'runde' : 'punkte', target: 200 };
      for (const k of Object.keys(RULES[variant])) cfg[k] = r(2) === 1;
      let s = createGame({ seed: g * 31 + 5, players: people(n), cfg });
      check(s);
      for (let i = 0; i < 6000; i++) {
        if (s.phase === 'end') { ended++; if (s.final || i > 4000) break; s = applyAction(s, { t: 'next' }); check(s); continue; }
        s = applyAction(s, randomAction(s, r));
        check(s);
      }
    }
    assert.ok(ended >= 50, `${variant}: nur ${ended} Runden beendet`);
  }
});

test('Ungültige Züge werden abgelehnt und ändern nichts', () => {
  const s = createGame({ seed: 4, players: people(4), cfg: { variant: 'klassik' } });
  const before = JSON.stringify(s);
  const other = (s.turn + 1) % 4;
  const bad = [null, {}, { t: 'play' }, { t: 'xx', seat: s.turn }, { t: 'draw', seat: other }, { t: 'play', seat: s.turn, card: s.hands[other][0] }, { t: 'play', seat: s.turn, card: 9999 },
    { t: 'draw', seat: -1 }, { t: 'draw', seat: '0' }, { t: 'next' }, { t: 'catch', seat: 0 }, { t: 'uno', seat: 0 }, { t: 'press', seat: s.turn }, { t: 'constructor', seat: s.turn }, { t: '__proto__', seat: s.turn }];
  for (const a of bad) assert.throws(() => applyAction(s, a), RuleError, JSON.stringify(a));
  assert.equal(JSON.stringify(s), before);
});

test('Gleicher Startwert, gleiche Partie', () => {
  const mk = () => { const r = lcg(3); let s = createGame({ seed: 77, players: people(5), cfg: { variant: 'nomercy' } }); for (let i = 0; i < 80 && s.phase !== 'end'; i++) s = applyAction(s, randomAction(s, r)); return JSON.stringify(s); };
  assert.equal(mk(), mk());
});

test('Normalisierung: unbekannte Werte fallen auf den Standard zurück', () => {
  const c = normalize({ variant: 'evil', stack: 'ja', target: 7, timer: -1, standIn: '<b>' });
  assert.deepEqual(c, { variant: 'klassik', stack: true, until: false, jump: false, seven0: false, doubt: true, uno: false, length: 'runde', target: 500, timer: 0, standIn: 'mittel' });
  assert.equal(normalize({ variant: 'nomercy' }).until, true);
  assert.equal(symOf('r:7'), '7');
});
