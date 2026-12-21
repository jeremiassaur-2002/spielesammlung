import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CFG, normalizeCfg, cfgProblems, cfgChips, numRoundsFor } from '../src/config.js';
import { deckFor, xDeck, xMaxValue, cardInfo, cardName, X_SUITS } from '../src/cards.js';
import { cfgFormHTML, applyCfgInput } from '../src/ui/settings.js';

test('normalizeCfg: Standard ist 30 Jahre, ±1 ab Runde 1, Wolke sofort, ohne Zugzeit', () => {
  assert.deepEqual(normalizeCfg(), DEFAULT_CFG);
  assert.deepEqual(DEFAULT_CFG, { game: 'wizard', edition: 'j30', bid: 'pm1', pm1From: 1, variant: 'normal', wolke: 'trick', xLong: false, xBase: 4, standIn: 'mittel', house: [], trainer: { mode: 'off', ids: [] }, timer: { sec: 0, mode: 'auto', pen: 10 } });
});

test('normalizeCfg: Wolke-Standard je Ausgabe, ohne Wolke immer Rundenende', () => {
  assert.equal(normalizeCfg({ edition: 'j20' }).wolke, 'end');
  assert.equal(normalizeCfg({ edition: 'j25' }).wolke, 'end');
  assert.equal(normalizeCfg({ edition: 'j30' }).wolke, 'trick');
  assert.equal(normalizeCfg({ edition: 'j20', wolke: 'trick' }).wolke, 'trick');
  assert.equal(normalizeCfg({ edition: 'klassik', wolke: 'trick' }).wolke, 'end');
});

test('normalizeCfg: Varianten nur mit Klassik', () => {
  assert.equal(normalizeCfg({ edition: 'j30', variant: 'maximus' }).variant, 'normal');
  assert.equal(normalizeCfg({ edition: 'klassik', variant: 'maximus' }).variant, 'maximus');
  assert.equal(normalizeCfg({ edition: 'klassik', variant: 'quatsch' }).variant, 'normal');
});

test('normalizeCfg: Ansage-Regeln, altes pm1:false, ab-Runde begrenzt', () => {
  assert.equal(normalizeCfg({ pm1: false }).bid, 'free');
  assert.equal(normalizeCfg({ bid: 'hidden' }).bid, 'hidden');
  assert.equal(normalizeCfg({ bid: 'xyz' }).bid, 'pm1');
  assert.equal(normalizeCfg({ pm1From: 0 }).pm1From, 1);
  assert.equal(normalizeCfg({ pm1From: 18 }, 4).pm1From, 15);
  assert.equal(normalizeCfg({ pm1From: 7.6 }).pm1From, 7);
});

test('normalizeCfg: Zugzeit nur in erlaubten Stufen, Abzug 5…50 in Fünfern', () => {
  assert.deepEqual(normalizeCfg({ timer: { sec: 30, mode: 'penalty', pen: 17 } }).timer, { sec: 30, mode: 'penalty', pen: 15 });
  assert.deepEqual(normalizeCfg({ timer: { sec: 31, mode: 'x', pen: 500 } }).timer, { sec: 0, mode: 'auto', pen: 50 });
  assert.deepEqual(normalizeCfg({ timer: { sec: 120, pen: 1 } }).timer, { sec: 120, mode: 'auto', pen: 5 });
});

test('numRoundsFor: 60/n, Maximus 5, Einfarbig 12', () => {
  assert.deepEqual([3, 4, 5, 6].map((n) => numRoundsFor(normalizeCfg(), n)), [20, 15, 12, 10]);
  assert.equal(numRoundsFor(normalizeCfg({ edition: 'klassik', variant: 'maximus' }), 4), 5);
  assert.equal(numRoundsFor(normalizeCfg({ edition: 'klassik', variant: 'einfarbig' }), 3), 12);
});

test('cfgProblems: Einfarbig nur mit 3 oder 4 Personen', () => {
  const ef = normalizeCfg({ edition: 'klassik', variant: 'einfarbig' });
  assert.deepEqual(cfgProblems(ef, 4), []);
  assert.equal(cfgProblems(ef, 5).length, 1);
  assert.match(cfgProblems(ef, 5)[0], /Einfarbig/);
  assert.equal(cfgProblems(normalizeCfg(), 2).length, 1);
});

test('cfgChips beschreibt die Einstellungen in Worten', () => {
  const chips = cfgChips(normalizeCfg({ edition: 'j20', bid: 'pm1', pm1From: 3, timer: { sec: 30, mode: 'penalty', pen: 20 } }));
  assert.ok(chips.includes('20 Jahre: 6 Sonderkarten'));
  assert.ok(chips.includes('±1-Regel ab Runde 3'));
  assert.ok(chips.includes('Wolke am Rundenende'));
  assert.ok(chips.some((c) => /30 s/.test(c) && /20/.test(c)));
  assert.ok(cfgChips(normalizeCfg({ edition: 'klassik', variant: 'einfarbig' })).includes('Einfarbig'));
});

test('deckFor: Kartenzahl und Sonderkarten je Ausgabe', () => {
  assert.equal(deckFor('klassik').length, 60);
  assert.equal(deckFor('j20').length, 66);
  assert.equal(deckFor('j25').length, 67);
  assert.equal(deckFor('j30').length, 69);
  assert.ok(!deckFor('j20').includes('GES') && deckFor('j25').includes('GES'));
  assert.ok(!deckFor('j25').includes('VAM') && deckFor('j30').includes('HEX'));
  assert.equal(new Set(deckFor('j30')).size, 69);
});

test('Extreme: Kartensätze 45/60/75 in fünf Farben, Werte bis K', () => {
  assert.deepEqual(X_SUITS, ['y', 'b', 'p', 'g', 'r']);
  for (const [n, k] of [[3, 9], [4, 12], [5, 15]]) {
    const d = xDeck(n);
    assert.equal(xMaxValue(n), k);
    assert.equal(d.length, 5 * k);
    assert.equal(new Set(d).size, d.length);
    assert.ok(d.includes('p' + k) && d.includes('y1') && !d.includes('r' + (k + 1)));
  }
  assert.deepEqual(cardInfo('p12'), { id: 'p12', type: 'num', suit: 'p', value: 12 });
  assert.equal(cardName('p7'), 'Lila 7');
});

test('normalizeCfg: Extreme mit Standardwerten, Strafpunkte 1…10 (Standard 2), lange Partie erst ab 4 Personen', () => {
  const c = normalizeCfg({ game: 'extreme' });
  assert.equal(c.game, 'extreme');
  assert.equal(c.xLong, false);
  assert.equal(c.xBase, 4);
  assert.equal(c.timer.pen, 2);
  assert.equal(normalizeCfg({ game: 'extreme', timer: { sec: 30, mode: 'penalty', pen: 50 } }).timer.pen, 10);
  assert.equal(normalizeCfg({ game: 'extreme', timer: { pen: 0 } }).timer.pen, 1);
  assert.equal(normalizeCfg({ game: 'extreme', xBase: 5 }).xBase, 5);
  assert.equal(normalizeCfg({ game: 'extreme', xBase: 7 }).xBase, 4);
  assert.equal(normalizeCfg({ game: 'extreme', xLong: true }, 3).xLong, false);
  assert.equal(normalizeCfg({ game: 'extreme', xLong: true }, 4).xLong, true);
  assert.equal(normalizeCfg({ game: 'quatsch' }).game, 'wizard');
  assert.equal(normalizeCfg({ timer: { pen: 3 } }).timer.pen, 5);
});

test('numRoundsFor: Extreme 6/4/5 Runden, lange Partie 8/10', () => {
  const x = normalizeCfg({ game: 'extreme' });
  assert.deepEqual([3, 4, 5].map((n) => numRoundsFor(x, n)), [6, 4, 5]);
  const l = normalizeCfg({ game: 'extreme', xLong: true });
  assert.deepEqual([4, 5].map((n) => numRoundsFor(l, n)), [8, 10]);
  assert.equal(numRoundsFor(l, 3), 6);
});

test('cfgProblems: Extreme nur mit 3 bis 5 Personen', () => {
  const x = normalizeCfg({ game: 'extreme' });
  assert.deepEqual(cfgProblems(x, 4), []);
  assert.ok(cfgProblems(x, 6).some((p) => /3 bis 5/.test(p)));
});

test('cfgChips: Extreme in Worten', () => {
  const ch = cfgChips(normalizeCfg({ game: 'extreme', xBase: 5, timer: { sec: 30, mode: 'penalty', pen: 3 } }));
  assert.ok(ch.includes('Wizard Extreme'));
  assert.ok(ch.some((t) => /Magier/.test(t) && /5/.test(t)));
  assert.ok(ch.some((t) => /\+3 Strafpunkte/.test(t)));
  assert.ok(ch.includes('3–5 Spieler'));
  assert.ok(!ch.some((t) => /Sonderkarten|±1/.test(t)));
});

test('Einstellungen: Spielwahl, bei Extreme Länge und Magier statt Ausgabe, Strafpunkte in Einerschritten', () => {
  const w = cfgFormHTML(normalizeCfg());
  assert.ok(/data-k="game" data-v="extreme"/.test(w) && /Ausgabe/.test(w));
  let x = applyCfgInput(normalizeCfg({ timer: { sec: 30, mode: 'penalty', pen: 20 } }), 'game', 'extreme');
  assert.equal(x.game, 'extreme');
  assert.equal(x.timer.pen, 2);
  const h = cfgFormHTML(x);
  assert.ok(!/<h4>Ausgabe/.test(h) && !/<h4>Ansagen/.test(h));
  assert.ok(/data-k="xLong"/.test(h) && /data-k="xBase" data-v="5"/.test(h) && /Strafpunkte/.test(h));
  x = applyCfgInput(x, 'timer.pen', '+1');
  assert.equal(x.timer.pen, 3);
  x = applyCfgInput(x, 'xLong', 'true');
  assert.equal(x.xLong, true);
  x = applyCfgInput(x, 'xBase', '5');
  assert.equal(x.xBase, 5);
  assert.equal(applyCfgInput(x, 'game', 'wizard').timer.pen, 10);
});

test('Vertretung: Stufe des Spielleiters, Standard Mittel, in den Regel-Chips beider Spielarten', () => {
  assert.equal(normalizeCfg({ standIn: 'experte' }).standIn, 'experte');
  assert.equal(normalizeCfg({ standIn: 'ultra' }).standIn, 'ultra');
  assert.equal(normalizeCfg({ standIn: 'stark' }).standIn, 'mittel');
  assert.equal(normalizeCfg({ game: 'extreme', standIn: 'leicht' }).standIn, 'leicht');
  const w = cfgChips(normalizeCfg({ standIn: 'experte' }));
  assert.equal(w[w.length - 2], 'Vertretung: Experte');
  const x = cfgChips(normalizeCfg({ game: 'extreme' }));
  assert.equal(x[x.length - 2], 'Vertretung: Mittel');
});

test('Regeln einstellen: Abschnitt „Vertretung“ bei beiden Spielarten, Klick übernimmt die Stufe', () => {
  for (const game of ['wizard', 'extreme']) {
    const h = cfgFormHTML(normalizeCfg({ game, standIn: 'schwer' }));
    assert.ok(h.includes('<h4>Vertretung</h4>'), game);
    for (const name of ['Leicht', 'Mittel', 'Schwer', 'Experte', 'Ultra']) assert.ok(h.includes(`<b>${name}</b>`), name);
    assert.ok(h.includes('class="seg five"'), 'fünf Knöpfe in einer Reihe');
    assert.ok(/data-k="standIn" data-v="schwer" aria-pressed="true"/.test(h));
  }
  assert.ok(!cfgFormHTML(normalizeCfg({ game: 'extreme' })).includes('vorerst'), 'Extreme hat alle Stufen');
  assert.equal(applyCfgInput(normalizeCfg(), 'standIn', 'experte').standIn, 'experte');
});

test('Hauskarten: gültige in fester Reihenfolge, nur bei Wizard Normal/Hellsehen', () => {
  assert.deepEqual(normalizeCfg({ house: ['SCH', 'EIS', 'XYZ', 'EIS', 'DIR'] }).house, ['EIS', 'SCH', 'DIR']);
  assert.deepEqual(normalizeCfg({ edition: 'klassik', house: ['KOB'] }).house, ['KOB']);
  assert.deepEqual(normalizeCfg({ edition: 'klassik', variant: 'hellsehen', house: ['ELS'] }).house, ['ELS']);
  assert.deepEqual(normalizeCfg({ edition: 'klassik', variant: 'einfarbig', house: ['ELS'] }).house, []);
  assert.deepEqual(normalizeCfg({ edition: 'klassik', variant: 'maximus', house: ['ELS'] }).house, []);
  assert.deepEqual(normalizeCfg({ game: 'extreme', house: ['ELS'] }).house, []);
  assert.deepEqual(normalizeCfg({ house: 'EIS' }).house, []);
  const deck = deckFor('j30', ['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR']);
  assert.equal(deck.length, 75);
  assert.equal(new Set(deck).size, 75);
  assert.equal(deckFor('klassik', ['SCH']).length, 61);
  assert.deepEqual(['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'].map((c) => cardInfo(c).type), ['eis', 'kob', 'sch', 'els', 'swr', 'dir']);
  assert.deepEqual(['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'].map(cardName), ['Eisblock', 'Kobold', 'Schatztruhe', 'Elster', 'Schwur', 'Dirigent']);
  assert.ok(cfgChips(normalizeCfg({ house: ['EIS', 'SCH'] })).includes('Hauskarten: Eisblock, Schatztruhe'));
  assert.ok(!cfgChips(normalizeCfg()).some((c) => c.startsWith('Hauskarten')));
});

test('Trainer-Tipp: Aus, für alle oder für einzelne Geräte', () => {
  assert.deepEqual(normalizeCfg({ trainer: { mode: 'some', ids: ['a', 'b', 'a', 5] } }).trainer, { mode: 'some', ids: ['a', 'b'] });
  assert.deepEqual(normalizeCfg({ trainer: { mode: 'x' } }).trainer, { mode: 'off', ids: [] });
  assert.equal(normalizeCfg({ trainer: { mode: 'some', ids: ['1', '2', '3', '4', '5', '6', '7'] } }).trainer.ids.length, 6);
  assert.ok(cfgChips(normalizeCfg({ trainer: { mode: 'all' } })).includes('Trainer-Tipp für alle'));
  assert.ok(cfgChips(normalizeCfg({ trainer: { mode: 'some', ids: ['a', 'b'] } })).includes('Trainer-Tipp für 2 Spieler'));
  assert.ok(cfgChips(normalizeCfg({ game: 'extreme', trainer: { mode: 'all' } })).includes('Trainer-Tipp für alle'));
});

test('Regeln einstellen: Abschnitt „Hauskarten“ mit Schaltern, ein Klick schaltet um', async () => {
  const { specialText, rulesHTML } = await import('../src/ui/settings.js');
  const c = normalizeCfg();
  const h = cfgFormHTML(c);
  assert.ok(h.includes('<h4>Hauskarten</h4>'));
  for (const id of ['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR']) assert.ok(h.includes(`data-k="house" data-v="${id}"`), id);
  const on = applyCfgInput(c, 'house', 'KOB');
  assert.deepEqual(on.house, ['KOB']);
  assert.match(cfgFormHTML(on), /class="on" data-k="house" data-v="KOB" aria-pressed="true"/);
  assert.deepEqual(applyCfgInput(applyCfgInput(on, 'house', 'EIS'), 'house', 'KOB').house, ['EIS']);
  assert.ok(!cfgFormHTML(normalizeCfg({ edition: 'klassik', variant: 'einfarbig' })).includes('Hauskarten'));
  assert.ok(!cfgFormHTML(normalizeCfg({ game: 'extreme' })).includes('Hauskarten'));
  assert.ok(cfgFormHTML(normalizeCfg({ edition: 'klassik', variant: 'hellsehen' })).includes('Hauskarten'));
  const T = Object.fromEntries(['EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'].map((id) => [id, specialText(id, c)]));
  assert.match(T.EIS, /kein Trumpf/);
  assert.match(T.KOB, /6½/); assert.match(T.KOB, /niedrigste/);
  assert.match(T.SCH, /11⅞/); assert.match(T.SCH, /doppelt/);
  assert.match(T.ELS, /nehmen/);
  assert.match(T.SWR, /doppelte Punkte/);
  assert.match(T.DIR, /ausspielt/);
  const r = rulesHTML(normalizeCfg({ house: ['KOB', 'SWR'] }), (id) => `[${id}]`);
  assert.ok(r.includes('<h4>Hauskarten</h4>') && r.includes('[KOB]') && r.includes('[SWR]') && !r.includes('[EIS]'));
  assert.match(r, /Kobold/);
  assert.ok(!rulesHTML(normalizeCfg(), (id) => `[${id}]`).includes('Hauskarten'));
});
