// Tic Tac Toe: Computer in drei Stufen und Tipps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rules, legalCells } from '../src/tictactoe/rules.js';
import { bestClassic, bigSearch } from '../src/tictactoe/bots.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const start = (cfg, rnd) => rules.create({ players, cfg, rnd });
async function match(cfg, lvls, seed) {
  const rnd = makeDice(makeRng(seed));
  const s = start(cfg, rnd);
  while (s.phase === 'play') rules.act(s, s.turn, await rules.bot(rules.view(s, s.turn), lvls[s.turn], rnd), rnd);
  return s.winner;
}
// Punkte der ersten Stufe: Sieg 1, unentschieden 0,5
async function share(cfg, a, b, n) {
  let p = 0;
  for (let k = 0; k < n; k++) { const w = await match(cfg, k % 2 ? [b, a] : [a, b], 100 + k); p += w === null ? 0.5 : w === k % 2 ? 1 : 0; }
  return p / n;
}

test('Klassisch: Schwer verliert nie, egal was der andere macht und wer anfängt', () => {
  const seen = new Set();
  const walk = (cells, turn) => {
    const key = cells.map((c) => c ?? '-').join('') + turn;
    if (seen.has(key)) return;
    seen.add(key);
    const s = { ...start({}, makeDice(makeRng(1))), cells, turn };
    for (const i of turn === 1 ? bestClassic(cells, 1) : legalCells(s)) {
      const n = JSON.parse(JSON.stringify(s));
      rules.act(n, turn, { t: 'setz', i }, null);
      assert.notEqual(n.winner, 0, key);
      if (n.phase === 'play') walk(n.cells, 1 - turn);
    }
  };
  walk(Array(9).fill(null), 0);
  walk(Array(9).fill(null), 1);
  assert.ok(seen.size > 100);
});

test('Klassisch: Mittel gewinnt und sperrt immer, wenn es geht, ist aber zu schlagen; Leicht übersieht manches', async () => {
  const rnd = makeDice(makeRng(4));
  const ask = async (cells, lvl) => { const s = { ...start({}, rnd), turn: 0 }; Object.entries(cells).forEach(([i, x]) => { s.cells[i] = x; }); return (await rules.bot(rules.view(s, 0), lvl, rnd)).i; };
  let missed = 0;
  for (let k = 0; k < 60; k++) {
    assert.equal(await ask({ 0: 0, 1: 0, 3: 1, 4: 1 }, 'mittel'), 2);
    assert.equal(await ask({ 0: 0, 3: 1, 4: 1 }, 'mittel'), 5);
    if (await ask({ 0: 0, 3: 1, 4: 1 }, 'leicht') !== 5) missed++;
  }
  assert.ok(missed > 10, String(missed));
  let lost = 0;
  for (let k = 0; k < 120; k++) if (await match({}, ['schwer', 'mittel'], k) === 0) lost++;
  assert.ok(lost > 5, `Mittel verliert ${lost} von 120`);
});

test('Klassisch: jede Stufe ist stärker als die davor', async () => {
  assert.ok(await share({}, 'mittel', 'leicht', 200) > 0.65);
  assert.ok(await share({}, 'schwer', 'leicht', 200) > 0.75);
  assert.ok(await share({}, 'schwer', 'mittel', 200) > 0.52);
});

test('Groß: jede Stufe ist stärker als die davor', { timeout: 110000 }, async () => {
  const a = await share({ fassung: 'gross' }, 'mittel', 'leicht', 40);
  const b = await share({ fassung: 'gross' }, 'schwer', 'mittel', 16);
  assert.ok(a > 0.75, `mittel gegen leicht ${a}`);
  assert.ok(b > 0.7, `schwer gegen mittel ${b}`);
});

test('Groß: Schwer und Mittel nehmen den Sieg und verhindern den des anderen', async () => {
  const rnd = makeDice(makeRng(6));
  const s = start({ fassung: 'gross' }, rnd);
  s.turn = 0;
  s.fields[0] = 0; s.fields[4] = 0; s.cells[72] = 0; s.cells[73] = 0; s.target = 8;
  for (const lvl of ['mittel', 'schwer']) assert.equal((await rules.bot(rules.view(s, 0), lvl, rnd)).i, 74);
  // Der andere gewinnt, sobald er in Feld 8 darf: also nie in ein Kästchen setzen, das dorthin oder frei schickt.
  const t = start({ fassung: 'gross' }, rnd);
  t.turn = 0;
  t.fields[0] = 1; t.fields[4] = 1; t.cells[72] = 1; t.cells[73] = 1; t.target = 1;
  for (const lvl of ['mittel', 'schwer']) for (let k = 0; k < 8; k++) {
    const { i } = await rules.bot(rules.view(t, 0), lvl, rnd);
    assert.ok(![0, 4, 8].includes(i % 9), `${lvl} setzt ${i}`);
  }
});

test('Jede Stufe macht in beiden Fassungen nur erlaubte Züge, auch der Notzug geht immer', async () => {
  for (const cfg of [{}, { fassung: 'gross', voll: 'mehr' }]) for (const lvl of ['leicht', 'mittel', 'irgendwas']) for (let k = 0; k < 6; k++) {
    const rnd = makeDice(makeRng(k));
    const s = start(cfg, rnd);
    while (s.phase === 'play') {
      const v = rules.view(s, s.turn);
      assert.ok(legalCells(s).includes(rules.safe(v).i));
      const a = await rules.bot(v, lvl, rnd);
      assert.ok(legalCells(s).includes(a.i), `${lvl} ${a.i}`);
      rules.act(s, s.turn, a, rnd);
    }
  }
});

test('Groß: Die Rechnung hört auf, sobald sie nicht mehr gebraucht wird', async () => {
  const rnd = makeDice(makeRng(2));
  const s = start({ fassung: 'gross' }, rnd);
  const t = Date.now();
  let asked = 0;
  await bigSearch(s, s.turn, rnd, { sims: 1e7, ms: 1e7, stop: () => ++asked > 2 });
  assert.ok(Date.now() - t < 1500);
});
