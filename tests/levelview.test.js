import test from 'node:test';
import assert from 'node:assert/strict';
import { levelChipHTML, levelSheetHTML } from '../src/ui/levelview.js';
import { BOT_LEVELS, LEVELS } from '../src/levels.js';

test('Stufen-Anzeige: Knopf nur für den Spielleiter, sonst Text', () => {
  const btn = levelChipHTML('experte', 'bot-1');
  assert.ok(/<button[^>]*data-lvl="bot-1"/.test(btn));
  assert.ok(btn.includes('Experte'));
  const txt = levelChipHTML('leicht', null);
  assert.ok(!txt.includes('<button'));
  assert.ok(txt.includes('Leicht'));
});

test('Stufen-Auswahl: sechs Stufen für Computer, fünf für den eigenen Ersatz mit Erklärung, aktuelle markiert, ohne Extreme-Einschränkung', () => {
  const h = levelSheetHTML('Stufe für Kasimir', 'schwer', BOT_LEVELS);
  assert.ok(h.includes('<h3>Stufe für Kasimir</h3>'));
  for (const name of ['Leicht', 'Mittel', 'Schwer', 'Experte', 'Ultra', 'Allwissend']) assert.ok(h.includes(`<b>${name}</b>`), name);
  assert.equal((h.match(/data-pick="/g) || []).length, 6);
  assert.ok(!levelSheetHTML('x', 'schwer', LEVELS).includes('Allwissend'));
  assert.ok(/data-pick="schwer"[^>]*aria-pressed="true"/.test(h));
  assert.ok(!h.includes('vorerst'));
});
