import test from 'node:test';
import assert from 'node:assert/strict';
import { orderEntries, shuffled, moved, versionMismatch } from '../src/seating.js';

const E = (id, joinTs) => ({ id, joinTs, name: id.toUpperCase() });

test('orderEntries: zuerst die Sitzordnung, Neue danach nach Beitrittszeit', () => {
  const list = [E('a', 1), E('b', 2), E('c', 3), E('d', 4)];
  assert.deepEqual(orderEntries(list, ['c', 'a']).map((e) => e.id), ['c', 'a', 'b', 'd']);
});

test('orderEntries: Gegangene in der Sitzordnung werden ignoriert, niemand doppelt', () => {
  const list = [E('a', 1), E('b', 2)];
  assert.deepEqual(orderEntries(list, ['x', 'b', 'b', 'a']).map((e) => e.id), ['b', 'a']);
});

test('orderEntries: ohne Sitzordnung nach Beitrittszeit, bei Gleichstand nach ID', () => {
  const list = [E('b', 2), E('c', 1), E('a', 2)];
  assert.deepEqual(orderEntries(list, null).map((e) => e.id), ['c', 'a', 'b']);
});

test('moved: verschiebt um einen Platz, an den Rändern unverändert', () => {
  assert.deepEqual(moved(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
  assert.deepEqual(moved(['a', 'b', 'c'], 'b', 1), ['a', 'c', 'b']);
  assert.deepEqual(moved(['a', 'b', 'c'], 'a', -1), ['a', 'b', 'c']);
  assert.deepEqual(moved(['a', 'b', 'c'], 'c', 1), ['a', 'b', 'c']);
});

test('shuffled: liefert eine Permutation', () => {
  let x = 0.1;
  const rnd = () => { x = (x * 9301 + 0.49297) % 1; return x; };
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const out = shuffled(ids, rnd);
  assert.equal(out.length, ids.length);
  assert.deepEqual([...out].sort(), ids);
  assert.deepEqual(ids, ['a', 'b', 'c', 'd', 'e'], 'Eingabe bleibt unverändert');
});

test('versionMismatch: nur anwesende Menschen mit anderer Version', () => {
  const lobby = [
    { name: 'Anna', bot: false, online: true, v: 'zst-1.0.0' },
    { name: 'Ben', bot: false, online: true, v: 'zst-0.9.0' },
    { name: 'Rosalind', bot: true, online: true },
    { name: 'Cem', bot: false, online: false, v: 'zst-0.9.0' },
    { name: 'Dora', bot: false, online: true },
  ];
  assert.deepEqual(versionMismatch(lobby, 'zst-1.0.0'), ['Ben']);
});
