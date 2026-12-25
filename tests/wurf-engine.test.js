// Noch ein Wurf: die Spielregeln.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANES, LEN, createGame, applyAction, optionsFor, shown, chanceOf } from '../src/wurf/engine.js';
import { RuleError } from '../src/partie.js';
import { normalize } from '../src/wurf/config.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: false }));
const game = (n = 2, cfg = {}) => createGame({ players: players(n), cfg: normalize(cfg), first: 0 });
// Würfelt mit festen Augen, damit die Tests genau wissen, was auf dem Tisch liegt.
const act = (s, a, dice) => applyAction(s, { seat: s.turn, step: s.step, ...a }, () => dice);
const roll = (s, dice, sel) => act(s, { t: 'roll', sel }, dice);
const pick = (s, lanes) => { const i = s.options.findIndex((o) => o.lanes.join() === lanes.join()); assert.ok(i >= 0, 'Keine Wahl ' + lanes + ' in ' + JSON.stringify(s.options)); return i; };
const camp = (s, sel) => act(s, { t: 'camp', sel });

test('Elf Wege von 2 bis 12, der mittlere ist am längsten', () => {
  assert.deepEqual(LANES, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(LANES.map((l) => LEN[l]), [3, 4, 6, 8, 10, 12, 10, 8, 6, 4, 3]);
});

test('Vier Würfel ergeben bis zu drei verschiedene Paarungen', () => {
  const s = roll(game(), [2, 3, 4, 5]);
  assert.equal(s.phase, 'pick');
  assert.deepEqual(s.options.map((o) => o.lanes), [[5, 9], [6, 8], [7, 7]]);
  assert.deepEqual(roll(game(), [3, 3, 3, 3]).options.map((o) => o.lanes), [[6, 6]]);
});

test('Ein Pasch auf denselben Weg steigt zwei Stufen, aber nie über den Gipfel hinaus', () => {
  let s = roll(game(), [2, 5, 3, 4]);
  s = camp(s, pick(s, [7, 7]));
  assert.equal(s.camps[0][7], 2);
  s = game();
  s.camps[0][2] = 2;
  s = roll(s, [1, 1, 1, 1]);
  assert.deepEqual(s.options.map((o) => o.lanes), [[2]]);
  s = camp(s, 0);
  assert.equal(s.camps[0][2], 3);
  assert.equal(s.peaks[2], 0);
});

test('Die Kletterer starten beim eigenen Lager und zeigen die gewählte Paarung sofort', () => {
  let s = game();
  s.camps[0][6] = 4;
  s = roll(s, [2, 4, 3, 5]);
  assert.deepEqual(shown(s), {}, 'ohne Wahl steigt noch niemand');
  s = act(s, { t: 'sel', sel: pick(s, [6, 8]) });
  assert.deepEqual(shown(s), { 6: 5, 8: 1 });
  s = act(s, { t: 'sel', sel: pick(s, [7, 7]) });
  assert.deepEqual(shown(s), { 7: 2 }, 'die Wahl darf man ändern, bis es weitergeht');
  assert.equal(s.camps[0][6], 4);
});

test('Mit drei Kletterern zählen nur noch ihre Wege', () => {
  let s = roll(game(), [1, 1, 2, 2]); // 2 und 4, oder zweimal 3
  s = roll(s, [6, 6, 6, 6], pick(s, [2, 4])); // zweimal 12
  assert.deepEqual(s.options.map((o) => o.lanes), [[12, 12]]);
  s = roll(s, [1, 1, 3, 5], 0); // 2 und 8, 4 und 6, 6 und 4
  assert.deepEqual(Object.keys(s.climbers), ['2', '4', '12']);
  assert.deepEqual(s.options.map((o) => o.lanes), [[2], [4]]);
});

test('Reicht nur noch ein Kletterer für zwei neue Wege, wählt man einen davon', () => {
  let s = roll(game(), [1, 1, 6, 6]); // 2 und 12, oder zweimal 7
  s = roll(s, [2, 3, 4, 5], pick(s, [2, 12]));
  assert.deepEqual(s.options.map((o) => o.lanes), [[5], [9], [6], [8], [7, 7]]);
  assert.equal(s.options[0].pair, 0);
  assert.equal(s.options[1].pair, 0);
});

test('Geht beides, muss man beides nehmen', () => {
  const s = roll(game(), [1, 2, 4, 6]); // 3 und 10, 5 und 8, 7 und 6
  for (const o of s.options) assert.equal(o.lanes.length, 2);
});

test('Lager aufschlagen sichert den Stand, danach ist der Nächste dran', () => {
  let s = roll(game(3), [2, 4, 3, 5]);
  s = camp(s, pick(s, [6, 8]));
  assert.equal(s.camps[0][6], 1);
  assert.equal(s.camps[0][8], 1);
  assert.equal(s.turn, 1);
  assert.equal(s.phase, 'start');
  assert.deepEqual(s.climbers, {});
});

test('Geht kein Paar mehr, rutscht man auf das letzte Lager zurück', () => {
  let s = game();
  s.camps[0][2] = 1;
  s = roll(s, [1, 1, 1, 2]); // 2 und 3
  s = roll(s, [6, 6, 6, 6], 0); // 12
  s = roll(s, [4, 4, 4, 4], 0); // 8 ist zu: drei Kletterer auf 2, 3 und 12
  assert.equal(s.phase, 'bust');
  assert.deepEqual(s.options, []);
  assert.deepEqual(Object.keys(s.climbers), ['2', '3', '12'], 'bis es weitergeht, sieht man noch, wer abrutscht');
  s = applyAction(s, { t: 'next' });
  assert.equal(s.camps[0][2], 1);
  assert.equal(s.camps[0][3], 0);
  assert.equal(s.turn, 1);
  assert.equal(s.phase, 'start');
  assert.equal(s.stats[0].busts, 1);
});

test('Ein Weg, auf dem der Kletterer schon ganz oben steht, geht in diesem Zug nicht mehr', () => {
  let s = game();
  s.camps[0][12] = 2;
  s = roll(s, [6, 6, 1, 2]); // 12 und 3, 7 und 8
  s = roll(s, [6, 6, 6, 6], pick(s, [12, 3]));
  assert.equal(s.phase, 'bust');
});

test('Ein eroberter Gipfel sperrt den Weg und räumt die Lager der anderen dort ab', () => {
  let s = game();
  s.camps[0][12] = 2; s.camps[1][12] = 1;
  s = roll(s, [6, 6, 1, 1]);
  s = camp(s, pick(s, [12, 2]));
  assert.equal(s.peaks[12], 0);
  assert.equal(s.camps[1][12], 0);
  assert.equal(s.camps[0][12], 3);
  assert.equal(s.phase, 'start');
  s = roll(s, [6, 6, 6, 6]);
  assert.equal(s.phase, 'bust', 'auch der erste Wurf kann danebengehen');
});

test('Wer genug Gipfel hat, gewinnt sofort', () => {
  for (const peaks of [2, 3, 4]) {
    let s = game(2, { peaks });
    s.camps[0][12] = 2;
    for (let i = 0; i < peaks - 1; i++) s.peaks[3 + i] = 0;
    s = roll(s, [6, 6, 1, 1]);
    s = camp(s, pick(s, [12, 2]));
    assert.equal(s.phase, 'end');
    assert.deepEqual(s.winners, [0]);
  }
});

test('Sind alle Wege zu, gewinnen die meisten Gipfel, bei Gleichstand gemeinsam', () => {
  let s = game(6);
  LANES.forEach((l, i) => { if (l !== 12) s.peaks[l] = i % 5; });
  s.turn = 5; s.camps[5][12] = 2; s.peaks[2] = 5;
  s = roll(s, [6, 6, 6, 6]);
  s = camp(s, 0);
  assert.equal(s.phase, 'end');
  assert.deepEqual(s.winners, [1, 2, 3, 4, 5]);
});

test('Besetzte Stufen: normal steht man nebeneinander, mit Schalter überspringt man sie', () => {
  for (const [jump, want] of [[false, 1], [true, 3]]) {
    let s = game(3, { jump });
    s.camps[1][6] = 1; s.camps[2][6] = 2;
    s = roll(s, [2, 4, 3, 5]);
    s = camp(s, pick(s, [6, 8]));
    assert.equal(s.camps[0][6], want);
    assert.equal(s.camps[0][8], 1);
  }
});

test('Überspringen führt höchstens bis auf den Gipfel', () => {
  let s = game(3, { jump: true });
  s.camps[1][2] = 1; s.camps[2][2] = 2;
  s = roll(s, [1, 1, 1, 1]);
  s = camp(s, 0);
  assert.equal(s.peaks[2], 0);
});

test('Unerlaubtes wird abgelehnt und ändert nichts', () => {
  const s0 = game();
  const s1 = roll(s0, [2, 4, 3, 5]);
  const no = (s, a) => { const before = JSON.stringify(s); assert.throws(() => applyAction(s, a, () => [1, 1, 1, 1]), RuleError); assert.equal(JSON.stringify(s), before); };
  no(s0, { t: 'roll', seat: 1, step: s0.step });
  no(s0, { t: 'roll', seat: 0, step: s0.step - 1 });
  no(s0, { t: 'camp', seat: 0, step: s0.step });
  no(s0, { t: 'sel', seat: 0, step: s0.step, sel: 0 });
  no(s0, { t: 'next' });
  no(s1, { t: 'roll', seat: 0, step: s0.step });
  no(s1, { t: 'roll', seat: 0, step: s1.step });
  no(s1, { t: 'camp', seat: 0, step: s1.step });
  for (const sel of [3, -1, 0.5, '0', null, {}, 'length']) { no(s1, { t: 'sel', seat: 0, step: s1.step, sel }); no(s1, { t: 'camp', seat: 0, step: s1.step, sel }); }
  no(s1, { t: 'camp', seat: 1, step: s1.step, sel: 0 });
  no(s1, { t: 'peak', seat: 0, step: s1.step });
});

test('Die Chance zählt alle 1296 Würfe', () => {
  const s = game();
  assert.equal(chanceOf(s, {}), 1);
  // Mit 6, 7 und 8 geht es in 1192 von 1296 Würfen weiter, mit 2, 3 und 12 nur in 568
  // (nachgerechnet: 512 Würfe ohne Eins und mit höchstens einer Sechs, 216 mit einer Eins ohne Zwei, 1296 - 728 = 568).
  assert.equal(Math.round(chanceOf(s, { 6: 1, 7: 1, 8: 1 }) * 1296), 1192);
  assert.equal(Math.round(chanceOf(s, { 2: 1, 3: 1, 12: 1 }) * 1296), 568);
  // Steht einer schon oben, hilft sein Weg nicht mehr.
  assert.ok(chanceOf(s, { 2: 3, 7: 1, 12: 1 }) < chanceOf(s, { 2: 1, 7: 1, 12: 1 }));
  // Zwei Kletterer: Alles Freie zählt noch.
  assert.equal(chanceOf(s, { 6: 1, 7: 1 }), 1);
  s.peaks[2] = 1;
  assert.ok(chanceOf(s, { 6: 1, 7: 1 }) < 1);
});

test('Zufallspartien enden, und kein Zug kommt je in einen unmöglichen Zustand', () => {
  let x = 7;
  const rnd = (n) => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return (x >> 8) % n; };
  for (let g = 0; g < 60; g++) {
    const n = 2 + (g % 5);
    let s = game(n, { peaks: 2 + (g % 3), jump: g % 2 === 1 });
    let k = 0;
    while (s.phase !== 'end') {
      assert.ok(++k < 40000, 'hängt');
      if (s.phase === 'bust') { s = applyAction(s, { t: 'next' }); continue; }
      const dice = () => [1, 1, 1, 1].map(() => 1 + rnd(6));
      const a = { seat: s.turn, step: s.step, t: s.phase === 'start' || rnd(3) ? 'roll' : 'camp' };
      if (s.phase === 'pick') a.sel = rnd(s.options.length);
      s = applyAction(s, a, dice);
      assert.ok(Object.keys(s.climbers).length <= 3);
      for (const l of LANES) {
        for (let i = 0; i < n; i++) assert.ok(s.camps[i][l] >= 0 && s.camps[i][l] <= LEN[l] && (s.camps[i][l] < LEN[l] || s.peaks[l] === i));
        if (s.climbers[l]) assert.ok(s.peaks[l] === null && s.climbers[l] <= LEN[l] && s.climbers[l] > s.camps[s.turn][l]);
      }
      if (s.phase === 'pick') assert.ok(optionsFor(s, s.dice).length === s.options.length && s.options.length > 0);
    }
    assert.ok(s.winners.length >= 1);
  }
});
