// Vier Murmeln: Sätze, Zeichnungen und Einstellungen ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, act, openTubes, COLS } from '../src/murmeln/engine.js';
import { makeRand } from '../src/murmeln/bots.js';
import { headline, tubeLabel, tipLabel, warnings, rulesHTML, esc } from '../src/murmeln/text.js';
import { marble, boardSVG, X, Y } from '../src/murmeln/art.js';
import { settings } from '../src/murmeln/settings.js';
import { TIPS } from '../src/murmeln/config.js';

const broken = /undefined|NaN|null|\[object/;
const game = (cfg, players = [{ id: 'a', name: 'Ben' }, { id: 'b', name: 'Anna' }]) => create({ players, cfg });
const move = (s, seat, a) => { const c = structuredClone(s); act(c, seat, a); return c; };
// So bekommt das Brett den Stand: dazu der eigene Platz und wer gerade weg ist.
const seen = (s, me, o = {}) => ({ ...s, me, away: [null, null], tip: null, ...o });
const drops = (s, cols) => [...cols].reduce((x, c) => move(x, x.turn, { t: 'drop', col: c - 1 }), s);
const said = (s, seat, o) => { const h = headline(seen(s, seat, o)); return `${h.big} | ${h.small}`; };

test('Die Überschrift sagt jedem, wer dran ist und was zuletzt fiel', () => {
  const s = game();
  assert.equal(said(s, 0), 'Du bist dran | Tipp eine Röhre an, dann fällt die Murmel.');
  assert.equal(said(s, 1), 'Ben ist dran | ');
  assert.equal(said(drops(s, '3'), 1), 'Du bist dran | Ben hat Röhre 3 genommen.');
  assert.equal(said(drops(s, '3'), null), 'Anna ist dran | Du schaust zu.');
  assert.equal(said(game({}, [{ id: 'a', name: 'Ben' }, { id: 'x', name: 'Kai', bot: true, lvl: 'leicht' }]), 1), 'Ben ist dran | ');
  assert.equal(said(drops(game({}, [{ id: 'a', name: 'Ben' }, { id: 'x', name: 'Kai', bot: true, lvl: 'leicht' }]), '1'), 0), 'Kai ist dran | Der Computer überlegt.');
});

test('Das Ende der Runde nennt Gewinner, Richtung oder Unentschieden', () => {
  assert.equal(said(drops(game(), '1212121'), 0), 'Du gewinnst Runde 1! | Senkrecht vier in einer Reihe.');
  assert.equal(said(drops(game(), '1212121'), 1), 'Ben gewinnt Runde 1 | Senkrecht vier in einer Reihe.');
  assert.equal(said(drops(game(), '1122334'), 1), 'Ben gewinnt Runde 1 | Waagerecht vier in einer Reihe.');
  assert.equal(said(drops(game(), '12233434464'), 1), 'Ben gewinnt Runde 1 | Schräg vier in einer Reihe.');
  const draw = { ...game(), phase: 'end', turn: null, winner: null };
  assert.equal(said(draw, 0), 'Unentschieden | Alle Röhren sind voll.');
});

test('Ein Tipp nennt den Grund, die andere Person erfährt nur, dass einer genommen wurde', () => {
  const near = drops(game({ tips: 'drei' }), '112233');
  const took = (s) => move(s, s.turn, { t: 'tip' });
  assert.equal(said(took(near), 0), 'Einen Moment | Der Computer sucht eine gute Röhre.');
  assert.equal(said(took(near), 0, { tip: { col: 3, why: 'sieg' } }), 'Hier hast du vier! | Waagerecht. Tipp die Röhre an, dann fällt die Murmel.');
  assert.equal(said(took(near), 1), 'Ben ist dran | Ben hat sich einen Tipp geholt.');
  assert.equal(said(took(drops(game({ tips: 'drei' }), '11223')), 1, { tip: { col: 3, why: 'sperren' } }), 'Hier musst du sperren! | Sonst hat Ben dort gleich vier.');
  assert.equal(said(took(game({ tips: 'drei' })), 0, { tip: { col: 3, why: 'gut' } }), 'Nimm die markierte Röhre | Dort stehst du am besten.');
  assert.equal(tipLabel(seen(near, 0)), 'Tipp, noch 3');
  assert.equal(tipLabel(seen({ ...near, hints: [0, 3] }, 0)), 'Kein Tipp mehr');
  assert.equal(tipLabel(seen(game({ tips: 'immer' }), 0)), 'Tipp');
});

test('Jede Röhre hat eine Ansage für Vorleseprogramme', () => {
  const v = seen(drops(game(), '1112222223'), 0);
  assert.equal(tubeLabel(v, 0), 'Röhre 1, 3 Murmeln, oben Rot');
  assert.equal(tubeLabel(v, 1), 'Röhre 2, voll');
  assert.equal(tubeLabel(v, 2), 'Röhre 3, 1 Murmel, oben Blau');
  assert.equal(tubeLabel(v, 6), 'Röhre 7, leer');
});

test('Oben steht, wer gerade fehlt oder vertreten wird', () => {
  const at = (away, me = 0) => seen(game(), me, { away });
  assert.deepEqual(warnings(at([null, null]), {}), []);
  assert.deepEqual(warnings(at([null, 'offline']), {}), [{ text: 'Anna ist gerade nicht da. So lange spielt ein Computer.' }]);
  assert.deepEqual(warnings(at([null, 'computer']), {}), [{ text: 'Für Anna spielt gerade ein Computer.' }]);
  assert.deepEqual(warnings(at([null, 'computer'], 1), {}), [{ text: 'Für dich spielt gerade ein Computer.', ui: 'back', label: 'Selbst weiterspielen' }]);
  assert.deepEqual(warnings(at(['offline', null], 0), {}), []);
  assert.deepEqual(warnings(at([null, null]), { lost: true }), [{ text: 'Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.' }]);
});

test('Fremde Namen werden nie zu HTML', () => {
  assert.equal(esc('<img src=x onerror=1>&"\''), '&lt;img src=x onerror=1&gt;&amp;&quot;&#39;');
});

test('Zu jedem Stand gibt es vollständige Sätze und eine vollständige Zeichnung', () => {
  const r = makeRand(5);
  for (const tips of TIPS) for (let g = 0; g < 12; g++) {
    let s = game({ tips });
    while (s.phase === 'play') {
      const open = openTubes(s);
      s = move(s, s.turn, { t: 'drop', col: open[Math.floor(r() * open.length)] });
      for (const seat of [0, 1, null]) {
        const v = seen(s, seat);
        const h = headline(v);
        assert.ok(h.big);
        assert.doesNotMatch(h.big + h.small + tipLabel(v), broken);
        for (let c = 0; c < COLS; c++) assert.doesNotMatch(tubeLabel(v, c), broken);
      }
    }
  }
  assert.doesNotMatch(boardSVG() + marble(0) + marble(1), broken);
  assert.equal(X(0), 34);
  assert.equal(X(6), 346);
  assert.equal(Y(0), 366);
  assert.equal(Y(5), 136);
});

test('Das Regelblatt passt zu den gewählten Tipps', () => {
  assert.doesNotMatch(rulesHTML({ tips: 'aus' }), /<h4>Tipps/);
  assert.match(rulesHTML({ tips: 'drei' }), /3 Tipps/);
  assert.match(rulesHTML({ tips: 'immer' }), /so oft/);
});

test('Einstellungen: Tipps wählen, Kurzform für den Warteraum, fremder Inhalt stört nicht', () => {
  assert.deepEqual(settings.normalize({ tips: 'x' }), { tips: 'aus' });
  assert.deepEqual(settings.problems({ tips: 'aus' }, 2), []);
  assert.deepEqual(settings.chips({ tips: 'drei' }), ['3 Tipps pro Runde']);
  assert.deepEqual(settings.chips('kaputt'), ['Ohne Tipps']);
  let on; let html = '';
  const el = { set innerHTML(x) { html = x; }, get innerHTML() { return html; }, contains: () => true, querySelector: () => null, addEventListener: (_, f) => { on = f; } };
  const seen = [];
  settings.form(el, undefined, (c) => seen.push(c));
  assert.match(html, /data-v="aus" class="on" aria-pressed="true"/);
  on({ target: { closest: () => ({ dataset: { v: 'immer' } }) } });
  assert.deepEqual(seen, [{ tips: 'aus' }, { tips: 'immer' }]);
  assert.match(html, /data-v="immer" class="on" aria-pressed="true"/);
});
