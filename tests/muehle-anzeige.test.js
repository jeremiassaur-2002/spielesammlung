// Mühle: Texte, Zeichnung und Einstellungen, ohne Browser geprüft.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, LONG, MILLS, legal } from '../src/muehle/brett.js';
import { rules } from '../src/muehle/rules.js';
import { headline, subline, stock, refusal, cellLabel, tipLabel, notices, rulesHTML } from '../src/muehle/text.js';
import { W, H, TOP, R, at, band, boardSVG, bun, icon, basket, trail, crumbs } from '../src/muehle/art.js';
import { settings, formHTML } from '../src/muehle/settings.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { GAMES } from '../src/games.js';

const rnd = makeDice(makeRng(1));
const players = [{ name: 'Jeremias' }, { name: 'Anna' }, { name: 'Ben' }];
const start = (cfg = {}) => ({ ...rules.create({ players, cfg, rnd }), first: 0, turn: 0 });
const pos = (own, foe, more = {}, cfg = {}) => { const s = start(cfg); own.forEach((c) => { s.cells[c] = 0; }); foe.forEach((c) => { s.cells[c] = 1; }); return Object.assign(s, { hand: [0, 0] }, more); };
const act = (s, a) => { rules.act(s, s.turn, a, rnd); return s; };
const see = (s, me) => ({ ...rules.view(s, me), me: me < 2 ? me : null, players, away: [null, null, null] });
const says = (s, me, sel) => { const h = headline(see(s, me), sel); return `${h.big} | ${h.small}`; };

test('Texte: wer dran ist, aus Sicht beider Spieler und der Zuschauer', () => {
  const s = act(start(), { t: 'setz', to: 0 });
  assert.match(says(s, 1), /^Du bist dran \| Leg ein Brötchen/);
  assert.match(says(s, 0), /^Anna ist dran/);
  assert.match(says(s, 2), /^Anna ist dran \| Du schaust zu/);
  assert.match(says(pos([0, 3, 5, 12], [9, 20, 22, 18]), 0), /Schieb/);
  assert.match(says(pos([0, 3, 5], [9, 20, 22, 18]), 0), /springen/);
  assert.doesNotMatch(says(pos([0, 3, 5], [9, 20, 22, 18], {}, { springen: 'nein' }), 0), /spring/i);
  assert.match(says(pos([0, 3, 5, 12], [9, 20, 22, 18]), 0, { sel: 0 }), /gelben Punkt/);
  assert.match(says(pos([0, 1, 7, 12], [9, 20, 22, 18]), 0, { sel: 0 }), /eingesperrt/);
});

test('Texte: Mühle, Wegnehmen und was danach passiert ist', () => {
  const s = pos([0, 1, 3, 12], [9, 20, 22, 18, 6]);
  act(s, { t: 'zug', from: 3, to: 2 });
  assert.match(says(s, 0), /^Mühle! \| Nimm Anna ein Brötchen weg/);
  assert.match(says(s, 1), /^Mühle! \| Jeremias nimmt dir ein Brötchen weg/);
  assert.match(says(s, 2), /Jeremias nimmt Anna ein Brötchen weg/);
  act(s, { t: 'nimm', at: 9 });
  assert.match(says(s, 1), /^Du bist dran \| Jeremias hat dir ein Brötchen weggenommen/);
  assert.match(says(s, 0), /^Anna ist dran \| Du hast ein Brötchen weggenommen/);
  const d = pos([0, 1, 3, 4], [8, 13, 15, 20, 22], { hand: [1, 0] }, { doppel: 'zwei' });
  act(d, { t: 'setz', to: 2 });
  assert.match(says(d, 0), /^Zwei Mühlen auf einmal! \| Nimm Anna zwei Brötchen weg/);
  assert.match(says(d, 1), /nimmt dir zwei Brötchen weg/);
  act(d, { t: 'nimm', at: 8 });
  assert.match(says(d, 0), /^Noch eins! \| Nimm Anna ein Brötchen weg/);
  const all = pos([0, 1, 3, 12], [16, 17, 18]);
  act(all, { t: 'zug', from: 3, to: 2 });
  assert.match(says(all, 0), /alle in Mühlen, nimm irgendeins/);
});

test('Texte: jedes Ende, aus Sicht aller', () => {
  const end = (winner, why) => pos([0, 1], [2, 3], { phase: 'end', turn: null, winner, why });
  assert.match(says(end(0, 'steine'), 0), /^Du gewinnst! \| Anna hat nur noch zwei/);
  assert.match(says(end(0, 'steine'), 1), /^Jeremias gewinnt \| Du hast nur noch zwei/);
  assert.match(says(end(1, 'fest'), 0), /^Anna gewinnt \| Du kannst kein/);
  assert.match(says(end(1, 'auf'), 2), /^Anna gewinnt \| Jeremias hat aufgegeben/);
  assert.match(says(end(null, 'dreimal'), 0), /^Unentschieden \| Dreimal/);
  assert.match(says(end(null, 'lang'), 0), /^Unentschieden \| 50 Züge/);
});

test('Texte: Tipps nennen den Grund, der andere sieht nur, dass es einen gab', () => {
  const s = pos([0, 1], [20, 21], { hand: [7, 7] }, { tipps: 'drei' });
  act(s, { t: 'tipp' });
  assert.match(says(s, 0), /^Hier geht eine Mühle zu!/);
  assert.match(says(s, 1), /Jeremias hat sich einen Tipp geholt/);
  assert.equal(tipLabel(see(s, 0)), 'Tipp, noch 2');
  assert.equal(tipLabel({ tips: [0, 3], me: 0 }), 'Kein Tipp mehr');
  assert.equal(tipLabel({ tips: null, me: 0 }), 'Tipp');
});

test('Zeile unter dem Namen warnt vor dem Unentschieden, die Schilder zählen mit', () => {
  const s = pos([0, 3, 5, 12], [9, 20, 22]);
  assert.equal(subline(see(s, 0)).hot, false);
  assert.deepEqual(subline({ ...see(s, 0), quiet: LONG - 20 }), { text: 'Noch 10 Züge bis unentschieden', hot: true });
  assert.match(subline({ ...see(s, 0), quiet: LONG - 1 }).text, /Nächster Zug/);
  assert.equal(stock(s, 0), 'Weizen, noch 4');
  assert.equal(stock(start(), 1), 'Noch 9 im Korb');
});

test('Verbotener Tipp aufs Brett: der Grund steht da, erlaubte haben keinen', () => {
  const s = start();
  for (let k = 0; k < 60 && s.phase === 'play'; k++) {
    const v = see(s, s.turn); const all = legal(s);
    if (s.take || s.hand[s.turn]) for (let c = 0; c < N; c++) assert.equal(refusal(v, c) === null, all.some((a) => (a.to ?? a.at) === c), `${k}/${c}`);
    else for (const from of new Set(all.map((a) => a.from))) for (let c = 0; c < N; c++) if (s.cells[c] !== s.turn) assert.equal(refusal(v, c, from) === null, all.some((a) => a.from === from && a.to === c));
    act(s, rnd.pick(all));
  }
  assert.match(refusal(see(pos([0, 3, 5, 12], [9]), 0), 7), /zuerst/);
  assert.match(refusal(see(pos([0, 3, 5, 12], [9]), 0), 9), /gehört Anna/);
});

test('Hinweise und Vorlesen', () => {
  const v = see(start(), 0);
  assert.deepEqual(notices(v), []);
  assert.match(notices({ ...v, away: [null, 'offline'] })[0].text, /Anna/);
  assert.equal(notices({ ...v, away: ['computer', null] })[0].act, 'back');
  assert.match(notices(v, true)[0].text, /Spielleiter/);
  const p = see(pos([0, 1, 2], [9]), 0);
  assert.equal(new Set(Array.from({ length: N }, (_, c) => cellLabel(p, c))).size, N);
  assert.equal(cellLabel(p, 0), 'Außen oben links, Weizenbrötchen in einer Mühle');
  assert.equal(cellLabel(p, 9), 'Mitte oben, Roggenbrötchen');
});

test('Regeln nennen, was eingestellt ist', () => {
  assert.match(rulesHTML({ springen: 'ja', doppel: 'eins', tipps: 'aus' }), /springen\..*trotzdem nur eins/s);
  assert.match(rulesHTML({ springen: 'nein', doppel: 'zwei', tipps: 'drei' }), /Springen gibt es in dieser Partie nicht.*nimmst du zwei weg.*3 Tipps/s);
});

test('Zeichnung: alles passt aufs Bild, nichts ist kaputt', () => {
  for (let c = 0; c < N; c++) { const p = at(c); assert.ok(Math.abs(p.x) + R <= W / 2 && p.y - R >= -TOP && p.y + R <= H - TOP); }
  const all = [boardSVG(), bun(0), bun(1), icon(0), basket(1, 9), crumbs(3, 1), ...MILLS.map((_, k) => band(k)), trail({ from: null, to: 3 }), trail({ from: 0, to: 1 }), trail({ from: 0, to: 20 })].join('');
  assert.doesNotMatch(all, /NaN|undefined|null| on\w+=/);
});

test('Einstellungen: Formular und Kurzform zeigen die Wahl', () => {
  assert.deepEqual(settings.chips({}), ['Mit dreien springen', 'Doppelmühle nimmt eins', 'Ohne Tipps']);
  assert.deepEqual(settings.chips({ springen: 'nein', doppel: 'zwei', tipps: 'drei' }), ['Ohne Springen', 'Doppelmühle nimmt zwei', '3 Tipps pro Runde']);
  assert.equal((formHTML(settings.normalize({})).match(/aria-pressed="true"/g) || []).length, 3);
  assert.deepEqual(settings.problems({}, []), []);
  assert.equal(GAMES.muehle.ready, true);
  assert.equal(GAMES.muehle.seats, 2);
});
