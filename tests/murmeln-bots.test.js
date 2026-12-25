// Vier Murmeln: Computer und Tipps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, act, openTubes, lines, COLS, ROWS } from '../src/murmeln/engine.js';
import { botMove, botThink, hintFor, LEVELS, makeRand } from '../src/murmeln/bots.js';

const two = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const move = (s, seat, a) => { const c = structuredClone(s); act(c, seat, a); return c; };
const at = (text, first = 0) => Array.from(text, (x) => Number(x) - 1).reduce((s, col) => move(s, s.turn, { t: 'drop', col }), create({ players: two, first }));
const count = (s) => s.tubes.flat().length;
const FAST = { nodes: 20000 };
const mirror = (text) => Array.from(text, (x) => 8 - Number(x)).join('');

test('Eine offene Vier wird von Mittel und Schwer immer genommen', () => {
  for (const [moves, col] of [['112233', 3], ['121212', 0], ['414141', 3], ['1223343446', 3]]) {
    for (const [m, c] of [[moves, col], [mirror(moves), 6 - col]]) for (const lvl of ['mittel', 'schwer']) for (let k = 0; k < 5; k++) {
      const s = at(m);
      const next = move(s, s.turn, { t: 'drop', col: botMove(s, s.turn, lvl, { ...FAST, rand: makeRand(k) }) });
      assert.equal(next.winner, s.turn, `${lvl} ${m}, erwartet Röhre ${c + 1}`);
    }
  }
});

test('Eine drohende Vier des Gegners wird von Mittel und Schwer gesperrt', () => {
  for (const [moves, col] of [['41414', 3], ['12121', 0], ['11223', 3], ['77665', 3]]) {
    for (const lvl of ['mittel', 'schwer']) for (let k = 0; k < 5; k++) {
      const s = at(moves);
      const me = s.turn;
      const danger = openTubes(s).filter((c) => { const t = structuredClone(s.tubes); t[c].push(1 - me); return lines(t, c, t[c].length - 1).length; });
      assert.deepEqual(danger, [col], moves);
      assert.equal(botMove(s, me, lvl, { ...FAST, rand: makeRand(k) }), col, `${lvl} ${moves}`);
    }
  }
});

// Unabhängiger, einfacher Löser: 1 = wer dran ist gewinnt, 0 = unentschieden, -1 = verliert.
function solve(tubes, seat, left, memo) {
  if (!left) return 0;
  const key = seat + tubes.map((t) => t.join('')).join('|');
  if (memo.has(key)) return memo.get(key);
  let best = -1;
  for (const c of [3, 2, 4, 1, 5, 0, 6]) {
    if (tubes[c].length >= ROWS) continue;
    tubes[c].push(seat);
    const r = lines(tubes, c, tubes[c].length - 1).length ? 1 : -solve(tubes, 1 - seat, left - 1, memo);
    tubes[c].pop();
    if (r > best) best = r;
    if (best === 1) break;
  }
  memo.set(key, best);
  return best;
}
// Zufällige Stellung mit so vielen Murmeln, noch nicht entschieden.
function randomPosition(stones, rand) {
  for (;;) {
    let s = create({ players: two });
    while (s.phase === 'play' && count(s) < stones) { const o = openTubes(s); s = move(s, s.turn, { t: 'drop', col: o[Math.floor(rand() * o.length)] }); }
    if (s.phase === 'play') return s;
  }
}

test('Schwer spielt Endspiele fehlerfrei: gleiches Ergebnis wie vollständiges Durchrechnen', () => {
  const rand = makeRand(11);
  let decisive = 0;
  for (let k = 0; k < 40; k++) {
    const s = randomPosition(26, rand);
    const left = COLS * ROWS - count(s);
    const memo = new Map();
    const value = solve(structuredClone(s.tubes), s.turn, left, memo);
    const col = botMove(s, s.turn, 'schwer', { nodes: 2000000, rand });
    const n = move(s, s.turn, { t: 'drop', col });
    const got = n.phase === 'end' ? (n.winner === null ? 0 : 1) : -solve(structuredClone(n.tubes), n.turn, left - 1, memo);
    assert.equal(got, value, 'Stellung ' + JSON.stringify(s.tubes) + ' Röhre ' + col);
    if (value) decisive++;
  }
  assert.ok(decisive > 10, 'zu wenige entschiedene Stellungen: ' + decisive);
});

test('Jede Stufe macht in ganzen Partien nur erlaubte Züge und lässt den Stand in Ruhe', () => {
  assert.deepEqual(LEVELS, ['leicht', 'mittel', 'schwer']);
  for (const lvl of [...LEVELS, 'quatsch', undefined]) for (let k = 0; k < 6; k++) {
    const rand = makeRand(k + 1);
    let s = create({ players: two, first: k % 2 });
    while (s.phase === 'play') {
      const text = JSON.stringify(s);
      const col = botMove(s, s.turn, lvl, { nodes: 1500, rand });
      assert.ok(openTubes(s).includes(col), lvl);
      assert.equal(JSON.stringify(s), text);
      s = move(s, s.turn, { t: 'drop', col });
    }
  }
});

function duel(a, b, games, nodes) {
  let points = 0;
  for (let k = 0; k < games; k++) {
    const rand = makeRand(100 + k);
    let s = create({ players: two, first: k % 2 });
    while (s.phase === 'play') s = move(s, s.turn, { t: 'drop', col: botMove(s, s.turn, s.turn ? b : a, { nodes, rand }) });
    points += s.winner === 0 ? 1 : s.winner === null ? 0.5 : 0;
  }
  return points / games;
}
test('Die Stufen werden deutlich stärker: Mittel schlägt Leicht, Schwer schlägt Mittel', () => {
  const ml = duel('mittel', 'leicht', 40, 5000);
  assert.ok(ml > 0.8, 'Mittel gegen Leicht: ' + ml);
  const sm = duel('schwer', 'mittel', 30, 15000);
  assert.ok(sm > 0.8, 'Schwer gegen Mittel: ' + sm);
});

test('Leicht ist schlagbar: Es übersieht manchmal eine drohende Vier', () => {
  const s = at('41414');
  let missed = 0;
  for (let k = 0; k < 200; k++) if (botMove(s, s.turn, 'leicht', { rand: makeRand(k) }) !== 3) missed++;
  assert.ok(missed > 20 && missed < 160, 'verpasst: ' + missed);
});

test('Schwer spielt nicht jede Partie gleich', () => {
  const seen = new Set();
  for (let k = 0; k < 12; k++) {
    const rand = makeRand(k * 7 + 1);
    let s = create({ players: two }); let text = '';
    for (let i = 0; i < 6; i++) { const col = botMove(s, s.turn, 'schwer', { nodes: 3000, rand }); text += col; s = move(s, s.turn, { t: 'drop', col }); }
    seen.add(text);
  }
  assert.ok(seen.size > 1);
});

test('Schwer rechnet am Tisch in kleinen Stücken und lässt sich abbrechen', async () => {
  const s = at('4444');
  let ticks = 0; let longest = 0; let last = performance.now();
  const t = setInterval(() => { const n = performance.now(); longest = Math.max(longest, n - last); last = n; ticks++; }, 1);
  const col = await botThink(s, s.turn, 'schwer', { budgetMs: 250 });
  clearInterval(t);
  assert.ok(openTubes(s).includes(col));
  assert.ok(ticks >= 5, 'Die Oberfläche kam nur ' + ticks + ' Mal dran, längste Pause ' + longest);
  assert.equal(await botThink(s, s.turn, 'schwer', { budgetMs: 5000, stop: () => true }), null);
});

test('Tipp: nennt den Grund und findet Sieg vor Sperren', async () => {
  const win = at('112233');
  const h = await hintFor(win, win.turn, { budgetMs: 50 });
  assert.equal(h.why, 'sieg'); assert.equal(h.col, 3);
  const block = at('41414');
  assert.deepEqual(await hintFor(block, block.turn, { budgetMs: 50 }), { col: 3, why: 'sperren' });
  const quiet = at('44');
  const q = await hintFor(quiet, quiet.turn, { budgetMs: 50 });
  assert.equal(q.why, 'gut'); assert.ok(openTubes(quiet).includes(q.col));
  // Beides möglich: selbst gewinnen geht vor.
  const both = at('121212');
  assert.equal((await hintFor(both, both.turn, { budgetMs: 50 })).why, 'sieg');
});
