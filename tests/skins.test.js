import test from 'node:test';
import assert from 'node:assert/strict';
import { cardSVG, backSVG, resolveSkin, SKIN_IDS, skinDefsHTML, skinPrefix } from '../src/ui/cardart.js';
import { deckFor, xDeck } from '../src/cards.js';

test('resolveSkin: „Passend zur Ausgabe“ wählt das Design der Ausgabe, sonst die Wahl', () => {
  assert.equal(resolveSkin('auto', { edition: 'klassik' }), 'klassik');
  assert.equal(resolveSkin('auto', { edition: 'j20' }), 'porzellan');
  assert.equal(resolveSkin('auto', { edition: 'j25' }), 'silber');
  assert.equal(resolveSkin('auto', { edition: 'j30' }), 'perlmutt');
  assert.equal(resolveSkin('auto', { game: 'extreme' }), 'obsidian');
  assert.equal(resolveSkin('auto', null), 'perlmutt');
  assert.equal(resolveSkin('figuren', { edition: 'j20' }), 'figuren');
  assert.equal(resolveSkin('quatsch', { edition: 'klassik' }), 'klassik');
});

test('Klassik ist registriert', () => {
  assert.ok(SKIN_IDS.includes('klassik'));
});

for (const skin of SKIN_IDS) {
  test(`Design ${skin}: alle Karten und die Rückseite sind gültig und nutzen nur eigene Verläufe`, () => {
    const defs = skinDefsHTML(skin);
    const pre = skinPrefix(skin);
    const defIds = new Set([...defs.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const id of defIds) assert.ok(id.startsWith(pre), `${id} ohne Kürzel ${pre}`);
    for (const id of [...new Set([...deckFor('j30'), ...xDeck(5)]), 'BACK']) {
      const svg = id === 'BACK' ? backSVG(skin) : cardSVG(id, skin);
      assert.ok(svg.startsWith('<svg') && svg.trimEnd().endsWith('</svg>'), id + ' ist kein SVG');
      assert.ok(!/undefined|NaN/.test(svg), id + ' enthält undefined/NaN');
      const own = new Set([...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
      for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(defIds.has(m[1]) || own.has(m[1]), `${id}: url(#${m[1]}) fehlt`);
      const tags = svg.match(/<\/?[a-zA-Z][^>]*>/g) || [];
      const stack = [];
      for (const t of tags) {
        if (t.endsWith('/>')) continue;
        const nm = t.match(/^<\/?([a-zA-Z]+)/)[1];
        if (t.startsWith('</')) assert.equal(stack.pop(), nm, id + ': Tag-Reihenfolge falsch bei ' + t);
        else stack.push(nm);
      }
      assert.equal(stack.length, 0, id + ': offene Tags ' + stack.join(','));
    }
  });
}
