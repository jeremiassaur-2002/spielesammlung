// Tic Tac Toe: Texte, Zeichnung und Einstellungen, ohne Browser geprüft.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rules, PENS, legalCells } from '../src/tictactoe/rules.js';
import { headline, refusal, cellLabel, notices, rulesHTML, tipLabel, plateHTML, pensHTML } from '../src/tictactoe/text.js';
import { SIZE, spotOf, markSVG, boardSVG, tallySVG, fieldBox } from '../src/tictactoe/art.js';
import { settings, formHTML } from '../src/tictactoe/settings.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { GAMES } from '../src/games.js';

const rnd = makeDice(makeRng(1));
const players = [{ name: 'Jeremias' }, { name: 'Anna' }, { name: 'Ben' }];
const state = (cfg = {}, cells = []) => { const s = { ...rules.create({ players, cfg, rnd }), first: 0, turn: 0 }; for (const i of cells) rules.act(s, s.turn, { t: 'setz', i }, rnd); return s; };
const see = (s, me) => ({ ...rules.view(s, me), me: me < 2 ? me : null, players });
const says = (s, me) => { const h = headline(see(s, me)); return `${h.big} | ${h.small}`; };

test('Texte: wer dran ist, aus Sicht beider Spieler und der Zuschauer', () => {
  const s = state({}, [4]);
  assert.match(says(s, 1), /^Du bist dran/);
  assert.match(says(s, 0), /^Anna ist dran/);
  assert.match(says(s, 2), /^Anna ist dran \| Du schaust zu/);
});

test('Texte: Sieg, Niederlage und unentschieden', () => {
  const s = state({}, [0, 3, 1, 4, 2]);
  assert.match(says(s, 0), /^Du gewinnst!/);
  assert.match(says(s, 1), /^Jeremias gewinnt/);
  assert.match(says(s, 2), /^Jeremias gewinnt/);
  assert.match(says(state({}, [0, 1, 2, 4, 3, 5, 7, 6, 8]), 0), /^Unentschieden/);
  const g = state({ fassung: 'gross', voll: 'mehr' });
  Object.assign(g, { phase: 'end', turn: null, winner: 1, line: [], fields: [0, 1, 0, 0, 1, 1, 1, 1, 'voll'] });
  assert.match(says(g, 0), /^Anna gewinnt \| .*5 .*3/);
});

test('Texte: Groß sagt, wohin man geschickt wurde', () => {
  assert.match(says(state({ fassung: 'gross' }), 0), /Fang an|überall|jedes/);
  assert.match(says(state({ fassung: 'gross' }, [40]), 1), /Jeremias hat dich ins gelbe Feld geschickt/);
  const s = state({ fassung: 'gross' }, [40]);
  s.target = null;
  assert.match(says(s, 1), /freie Wahl|jedes offene/i);
});

test('Texte: Ein Tipp nennt den Grund, der andere sieht nur, dass es einen gab', () => {
  const s = state({ tipps: 'immer' }, [0, 3, 1, 4]);
  rules.act(s, 0, { t: 'tipp' }, rnd);
  assert.match(says(s, 0), /^Hier gewinnst du!/);
  assert.match(says(s, 1), /Jeremias hat sich einen Tipp geholt/);
  for (const why of ['feld', 'sperren', 'gut']) { s.hint.why = why; assert.ok(headline(see(s, 0)).big.length > 5); }
  assert.equal(tipLabel({ tips: [2, 3], me: 0 }), 'Tipp, noch 2');
  assert.equal(tipLabel({ tips: [0, 3], me: 0 }), 'Kein Tipp mehr');
  assert.equal(tipLabel({ tips: null, me: 0 }), 'Tipp');
});

test('Verbotenes Kästchen: der Grund steht da, erlaubte haben keinen', () => {
  const s = state({ fassung: 'gross' }, [40]);
  const v = see(s, 1);
  for (let i = 0; i < 81; i++) assert.equal(refusal(v, i) === null, legalCells(s).includes(i), String(i));
  assert.match(refusal(v, 40), /besetzt/);
  assert.match(refusal(v, 0), /gelbe Feld/);
});

test('Hinweise: wer fehlt, wer vertreten wird, Spielleiter weg', () => {
  const v = see(state(), 0);
  assert.deepEqual(notices(v, { away: [null, null, null] }), []);
  assert.match(notices(v, { away: [null, 'offline', null] })[0].text, /Anna/);
  assert.deepEqual(notices(v, { away: [null, null, 'offline'] }), []);
  assert.equal(notices(v, { away: ['computer', null] })[0].act, 'back');
  assert.match(notices(v, { away: [null, null], lost: true })[0].text, /Spielleiter/);
});

test('Vorlesen: Jedes Kästchen sagt, wo es ist und was darin steht', () => {
  const labels = (s) => s.cells.map((_, i) => cellLabel(see(s, 0), i));
  assert.equal(new Set(labels(state({}, [4]))).size, 9);
  assert.match(labels(state({}, [4]))[4], /Mitte.*Kreuz/);
  assert.equal(new Set(labels(state({ fassung: 'gross' }, [40]))).size, 81);
});

test('Fremde Namen werden nie zu HTML', () => {
  const v = { ...see(state(), 2), players: [{ name: '<img src=x>' }, { name: '"><b class="x">' }] };
  for (const html of [plateHTML(v, 0), plateHTML(v, 1), pensHTML({ ...v, me: 0 })]) assert.ok(!html.includes('<img') && !html.includes('<b class="x"'), html);
});

test('Regeln: passend zu den Einstellungen', () => {
  assert.match(rulesHTML({ fassung: 'klassisch', tipps: 'drei', voll: 'remis' }), /3 Tipps/);
  assert.ok(!/Tipps/.test(rulesHTML({ fassung: 'klassisch', tipps: 'aus', voll: 'remis' })));
  assert.match(rulesHTML({ fassung: 'gross', tipps: 'aus', voll: 'mehr' }), /mehr Felder/);
  assert.match(rulesHTML({ fassung: 'gross', tipps: 'aus', voll: 'remis' }), /unentschieden/);
});

test('Stifte: der eigene ist oben, den eines Menschen kann man nicht nehmen, den eines Computers schon', () => {
  const v = see(state(), 0);
  const pen = (html, c) => html.match(new RegExp(`<button[^>]*data-pen="${c}"[^>]*>`))[0];
  assert.match(pen(pensHTML(v), 0), /aria-pressed="true"/);
  assert.match(pen(pensHTML(v), 1), /disabled/);
  assert.match(pensHTML(v), /Anna/);
  assert.ok(!/disabled/.test(pen(pensHTML({ ...v, bots: [false, true] }), 1)));
  assert.ok(!/disabled/.test(pen(pensHTML(v), 5)));
});

test('Zeichnung: Zeichen liegen in ihrem Kästchen, nichts ragt aus dem Bild', () => {
  for (const n of [9, 81]) {
    const at = Array.from({ length: n }, (_, i) => spotOf(n, i));
    for (const p of at) assert.ok(p.x - p.r >= 0 && p.x + p.r <= SIZE && p.y - p.r >= 0 && p.y + p.r <= SIZE);
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(at[i].x - at[j].x) >= at[i].r * 1.9 || Math.abs(at[i].y - at[j].y) >= at[i].r * 1.9);
  }
  const b = fieldBox(4); const c = spotOf(81, 40);
  assert.ok(c.x > b.x && c.x < b.x + b.w && c.y > b.y && c.y < b.y + b.w);
  assert.match(markSVG(0, 1), /path/);
  assert.notEqual(markSVG(0, 1), markSVG(1, 1));
  for (const n of [9, 81]) assert.match(boardSVG(n), /^<svg[\s\S]*<\/svg>$/);
});

test('Strichliste: Fünferbündel, ab 16 eine Zahl', () => {
  const lines = (n) => (tallySVG(n).match(/<path/g) || []).length;
  assert.deepEqual([0, 1, 5, 12, 15].map(lines), [0, 1, 5, 12, 15]);
  assert.match(tallySVG(16), />16</);
});

test('Stifte: acht Farben, jede auf Papier gut zu erkennen', () => {
  const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  assert.equal(new Set(PENS.map((p) => p[1])).size, 8);
  for (const [c, name] of PENS) assert.ok((lum('#f8fafd') + 0.05) / (lum(c) + 0.05) >= 3, name);
});

test('Einstellungen: Kurzform, Formular und Startprüfung', () => {
  assert.deepEqual(settings.chips(settings.normalize(null)), ['Klassisch', 'Ohne Tipps']);
  assert.deepEqual(settings.chips({ fassung: 'gross', tipps: 'drei', voll: 'mehr' }), ['Große Fassung', 'Mehr Felder gewinnt', '3 Tipps pro Runde']);
  assert.deepEqual(settings.problems(settings.normalize({}), 2), []);
  assert.ok(!formHTML(settings.normalize({})).includes('data-k="voll"'));
  assert.ok(formHTML(settings.normalize({ fassung: 'gross' })).includes('data-k="voll"'));
});

test('Eintrag in der Spieleliste: zu zweit, drei Stufen, fertig', () => {
  const g = GAMES.tictactoe;
  assert.deepEqual([g.min, g.max, g.seats, g.bots, g.ready, g.levels.length], [2, 16, 2, true, true, 3]);
});
