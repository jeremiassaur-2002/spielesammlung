import test from 'node:test';
import assert from 'node:assert/strict';
import { makePlanet, graph, SIZES, pips } from '../src/planet/planet.js';
import { makeRand } from '../src/planet/bots.js';

for (const [size, fields, min] of [['normal', 24, 160], ['gross', 36, 120]]) {
  test(`Planet ${size}: ${fields} Felder, sauber verbunden und mit dem Finger zu treffen`, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const b = makePlanet(size, makeRand(seed)); const g = graph(b);
      assert.equal(b.cells.length, fields);
      assert.equal(b.nodes.length, 2 * fields - 2); assert.equal(b.edges.length, 3 * fields - 3);
      assert.ok(g.nodeEdges.every((e) => e.length === 3), 'jede Kreuzung hat drei Wege');
      assert.ok(g.edgeCells.every((c) => c.length === 1 || c.length === 2));
      assert.equal(g.edgeRim.filter(Boolean).length, b.rim.length, 'jedes Randfeld hat genau ein Stück Rand');
      // Der Rand ist ein geschlossener Kreis: aufeinanderfolgende Randfelder sind Nachbarn
      b.rim.forEach((c, i) => assert.ok(g.cellCells[c].includes(b.rim[(i + 1) % b.rim.length])));
      for (let i = 0; i < b.nodes.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(b.nodes[i][0] - b.nodes[j][0], b.nodes[i][1] - b.nodes[j][1]) >= min, 'Kreuzungen zu nah');
      assert.deepEqual([b.cells[b.pole].res, b.cells[b.pole].num], [-1, 0]);
      assert.ok(!b.rim.includes(b.pole));
      const land = b.cells.filter((c, i) => i !== b.pole);
      assert.deepEqual([0, 1, 2, 3, 4].map((r) => land.filter((c) => c.res === r).length), SIZES[size].res);
      assert.deepEqual(land.map((c) => c.num).sort((x, y) => x - y), SIZES[size].nums);
      const hot = g.cellCells.flatMap((l, i) => l.filter((j) => pips(b.cells[i].num) === 5 && pips(b.cells[j].num) === 5));
      assert.equal(hot.length, 0, '6 und 8 liegen nie nebeneinander');
      const same = g.cellCells.flatMap((l, i) => l.filter((j) => j < i && b.cells[i].res >= 0 && b.cells[i].res === b.cells[j].res)).length;
      assert.ok(same <= 2, 'gleiche Landschaften liegen verteilt');
    }
  });
}

test('Gleicher Startwert, gleicher Planet; anderer Startwert, anderer Planet', () => {
  assert.deepEqual(makePlanet('normal', makeRand(5)), makePlanet('normal', makeRand(5)));
  assert.notDeepEqual(makePlanet('normal', makeRand(5)).nodes, makePlanet('normal', makeRand(6)).nodes);
});
