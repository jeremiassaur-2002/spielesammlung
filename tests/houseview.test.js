import test from 'node:test';
import assert from 'node:assert/strict';
import { suitAskTitle, elsterPanelHTML, dirigentPanelHTML, houseEventTexts, waitingText } from '../src/ui/houseview.js';
import { effLabel } from '../src/ui/table.js';

const st = (extra = {}) => ({
  players: [{ name: 'Ada' }, { name: 'Ben' }, { name: 'Cleo' }], trumpCard: 'KOB', bids: [1, 0, 2], tricks: [0, 1, 1], ...extra,
});
const nm = (s) => (s === 0 ? 'Du' : ['Ada', 'Ben', 'Cleo'][s]);

test('Farbwahl-Titel nennt den Wert der Karte', () => {
  assert.equal(suitAskTitle('KOB', st()), 'Kobold (6½)');
  assert.equal(suitAskTitle('SCH', st()), 'Schatztruhe (11⅞)');
  assert.equal(suitAskTitle('JON', st()), 'Jongleur (7½)');
  assert.equal(suitAskTitle('WOL', st()), 'Wolke (9¾)');
  assert.equal(suitAskTitle('VAM', st()), 'Vampir als Kobold (6½)');
});

test('Elster-Panel: nehmen oder liegen lassen, mit doppeltem Stich', () => {
  const h = elsterPanelHTML(st(), 0, { from: 2, count: 2 }, nm);
  assert.match(h, /<h3>Elster<\/h3>/);
  assert.match(h, /Cleo hat den Stich gewonnen/);
  assert.match(h, /doppelt/);
  assert.match(h, /data-elster="1"/);
  assert.match(h, /data-elster="0"/);
  assert.match(h, /Du hast 0 von 1 Stich\./);
  assert.match(elsterPanelHTML(st({ bids: [4, 0, 2] }), 0, { from: 2, count: 1 }, nm), /Du hast 0 von 4 Stichen\./);
});

test('Dirigent-Panel: ein Knopf je Platz, „Ich“ für den eigenen', () => {
  const h = dirigentPanelHTML(st(), 0, { lead: [0, 1, 2], winner: 1 }, nm);
  assert.match(h, /data-lead="0"[^>]*>Ich</);
  assert.match(h, /data-lead="1"[^>]*>Ben</);
  assert.match(h, /data-lead="2"[^>]*>Cleo</);
  assert.match(h, /Ben hat den Stich gewonnen/);
});

test('Hinweise zu Elster, Dirigent, Schwur und besonderen Stichen', () => {
  const t = (e) => houseEventTexts(e, 0, nm);
  assert.deepEqual(t({ e: 'elster', seat: 1, take: true, from: 2, count: 1 }), ['Elster: Ben nimmt den Stich von Cleo.']);
  assert.deepEqual(t({ e: 'elster', seat: 0, take: true, from: 2, count: 2 }), ['Elster: Du nimmst den Stich von Cleo (zählt doppelt).']);
  assert.deepEqual(t({ e: 'elster', seat: 1, take: false, from: 0, count: 1 }), ['Elster: Ben lässt dir den Stich.']);
  assert.deepEqual(t({ e: 'dirigent', seat: 1, lead: 0 }), ['Dirigent: Du spielst als Nächstes aus.']);
  assert.deepEqual(t({ e: 'dirigent', seat: 1, lead: 2 }), ['Dirigent: Cleo spielt als Nächstes aus.']);
  assert.deepEqual(t({ e: 'oath', seat: 2 }), ['Schwur: Cleo bekommt in dieser Runde doppelte Punkte.']);
  assert.deepEqual(t({ e: 'oath', seat: 0 }), ['Schwur: Du bekommst in dieser Runde doppelte Punkte.']);
  assert.deepEqual(t({ e: 'trick', winner: 1, bomb: false, count: 2, eis: true, kob: true, elster: 2 }),
    ['Eisblock: In diesem Stich zählte kein Trumpf. Kobold: Die niedrigste Karte gewinnt. Schatztruhe: Der Stich zählt doppelt. Cleo darf ihn mit der Elster nehmen.']);
  assert.deepEqual(t({ e: 'trick', winner: 1, bomb: false, count: 1 }), []);
  assert.deepEqual(t({ e: 'trick', winner: null, bomb: true, count: 0, eis: false }), []);
  assert.equal(waitingText('elster', 'Ben'), 'Ben entscheidet mit der Elster …');
  assert.equal(waitingText('dirigent', 'Ben'), 'Ben bestimmt, wer ausspielt …');
  assert.equal(waitingText('play', 'Ben'), null);
});

test('Wirkung im Stich: Kobold und Schatztruhe zeigen ihre Farbe, auch als Vampir-Kopie', () => {
  assert.equal(effLabel({ card: 'KOB', eff: { k: 'num', suit: 'r', val: 26, fx: 'kob' } }), 'als Rot');
  assert.equal(effLabel({ card: 'SCH', eff: { k: 'num', suit: 'g', val: 47.5, fx: 'sch' } }), 'als Grün');
  assert.equal(effLabel({ card: 'VAM', copy: 'SCH', eff: { k: 'num', suit: 'b', val: 47.5, fx: 'sch' } }), '= Schatztruhe (Blau)');
  assert.equal(effLabel({ card: 'VAM', copy: 'ELS', eff: { k: 'narr', fx: 'els' } }), '= Elster');
});

test('Letzter Stich der Partie: die Stichansicht bricht den Tisch nicht (Rangliste erscheint)', async () => {
  const { Table } = await import('../src/ui/table.js');
  const { createGame, applyAction, legal, botAction } = await import('../src/game.js');
  for (const game of ['wizard', 'extreme']) {
    let s = createGame({ seed: 5, players: [0, 1, 2].map((i) => ({ id: 'p' + i, name: 'P' + i, bot: true })), options: { game } });
    while (s.phase !== 'over') s = applyAction(s, botAction(s, legal(s).seat));
    const lt = s.events.find((e) => e.e === 'trick');
    const view = Table.prototype.trickView.call({}, s, lt, true);
    assert.doesNotThrow(() => legal(view), game);
    assert.equal(legal(view).seat, null);
  }
});
