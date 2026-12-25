// Texte, Zeichnungen und Einstellungen des Wörterratens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize, FEHLER } from '../src/galgen/config.js';
import { headline, lastText, turnText, verdict, rulesHTML, genitiv, points, esc } from '../src/galgen/text.js';
import { formHTML, applyInput, settings } from '../src/galgen/settings.js';
import { slotsHTML, wortText, Board } from '../src/galgen/ui.js';
import { teile, maennchen, schneemann, zeichne, bildText } from '../src/galgen/art.js';
import { GAMES } from '../src/games.js';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const V = (o = {}) => ({ me: 0, cfg: normalize(), p: ['Anna', 'Ben', 'Chris'].map((name) => ({ name, pkt: 0, siege: 0 })), phase: 'raten', nr: 2, total: 3, turn: 1, von: 2, tipp: 'ein Tier', last: null, res: null, wort: ['H', '', 'S', ''], ri: ['H', 'S'], fa: [], fehler: 0, ...o });

test('Kopfzeile: wessen Wort, und der Hinweis dazu', () => {
  assert.equal(headline(V()), 'Chris’ Wort, ein Tier');
  assert.equal(headline(V({ von: 1, tipp: '' })), 'Bens Wort');
  assert.equal(headline(V({ von: 0 })), 'Dein Wort, ein Tier');
  assert.equal(headline(V({ von: null })), 'Gesucht: ein Tier');
  assert.equal(headline(V({ phase: 'wort', tipp: '' })), 'Wort 2 von 3');
  assert.equal(headline(V({ phase: 'ende' })), 'Die Partie ist vorbei');
  assert.equal(genitiv('Max'), 'Max’'); assert.equal(points(1), '1 Punkt'); assert.equal(points(0), '0 Punkte');
});

test('Was zuletzt war, steht als ganzer Satz da', () => {
  const l = (last, o) => lastText(V({ last, ...o }));
  assert.equal(l(null), '');
  assert.equal(l({ seat: 0, b: 'S', n: 1 }), 'Du: S stimmt');
  assert.equal(l({ seat: 1, b: 'E', n: 2 }), 'Ben: E kommt zweimal vor');
  assert.equal(l({ seat: 1, b: 'E', n: 6 }), 'Ben: E kommt 6-mal vor');
  assert.equal(l({ seat: 1, b: 'X', n: 0 }), 'Ben: X kommt nicht vor');
  assert.equal(l({ seat: 1, w: 'HOSE', n: 0 }), 'Ben: HOSE ist falsch');
  assert.equal(l({ seat: 0, b: 'S', n: 1 }, { me: null }), 'Anna: S stimmt', 'Zuschauer sind niemand am Tisch');
});

test('Wer dran ist und wie es ausging', () => {
  assert.equal(turnText(V()), 'Ben rät …'); assert.equal(turnText(V({ von: 0 })), 'Ben rät dein Wort …');
  assert.equal(turnText(V({ phase: 'wort' })), 'Ben denkt sich ein Wort aus …');
  assert.deepEqual(verdict(V({ res: { by: 0 } })), ['Du hast es gelöst!', '']);
  assert.deepEqual(verdict(V({ res: { by: 1 } })), ['Ben hat es gelöst!', '']);
  assert.deepEqual(verdict(V({ res: { by: null } })), ['Keiner hat es erraten', 'Das Männchen hängt. Chris bekommt 3 Punkte.']);
  assert.deepEqual(verdict(V({ res: { by: null }, von: 0, cfg: normalize({ bild: 'schneemann' }) })), ['Keiner hat dein Wort erraten!', 'Der Schneemann ist geschmolzen. Du bekommst 3 Punkte.']);
  assert.deepEqual(verdict(V({ res: { by: null }, von: null })), ['Keiner hat es erraten', 'Das Männchen hängt.']);
});

test('Regeln nennen, was gerade eingestellt ist', () => {
  const a = rulesHTML(normalize()); const b = rulesHTML(normalize({ quelle: 'computer', bild: 'schneemann', weiter: 'nochmal', fehler: 10, zeit: 40 }));
  assert.match(a, /denkt sich einer ein Wort aus/); assert.match(a, /Nach 7 Fehlern/); assert.match(a, /Danach kommt der Nächste/); assert.match(a, /wer es sich ausgedacht hat/); assert.ok(!/Sekunden/.test(a));
  assert.match(b, /aus seiner Liste/); assert.match(b, /Nach 10 Fehlern/); assert.match(b, /schmilzt/); assert.match(b, /gleich weiter/); assert.match(b, /40 Sekunden/); assert.ok(!/ausgedacht/.test(b));
});

test('Formular: jede Wahl kommt an und bleibt gültig', () => {
  let c = normalize();
  for (const [k, x, want] of [['bild', 'schneemann', 'schneemann'], ['quelle', 'computer', 'computer'], ['anzahl', '10', 10], ['schwere', 'schwer', 'schwer'], ['fehler', '5', 5], ['weiter', 'nochmal', 'nochmal'], ['zeit', '40', 40], ['runden', '2', 2]]) {
    c = applyInput(c, k, x); assert.equal(c[k], want, k);
    assert.ok(k === 'runden' || formHTML(c).includes(`data-k="${k}" data-v="${x}" class="on" aria-pressed="true"`), k);
  }
  assert.deepEqual(normalize(c), c);
  assert.equal(applyInput(c, 'fehler', '99').fehler, 7);
  assert.ok(formHTML(normalize()).includes('data-k="runden"') && !formHTML(normalize()).includes('data-k="schwere"'));
  for (const f of ['normalize', 'problems', 'chips', 'form']) assert.equal(typeof settings[f], 'function');
});

test('Wort: Lücken bleiben Lücken, nur der eigene Zettel zeigt sie blass', () => {
  const h = slotsHTML(['H', '', 'S', ''], { ri: ['H', 'S'] });
  assert.equal((h.match(/gm-slot zu/g) || []).length, 2); assert.equal((h.match(/&nbsp;/g) || []).length, 2); assert.ok(h.includes('--n:4'));
  const mein = slotsHTML(['H', '', 'S', ''], { ri: ['H', 'S'], geheim: 'HASE' });
  assert.equal((mein.match(/gm-slot zu geheim/g) || []).length, 2); assert.ok(mein.includes('>A<') && mein.includes('>E<'));
  const zwei = slotsHTML(['E', '-', '', ' ', '', '']);
  assert.equal((zwei.match(/gm-teil/g) || []).length, 2); assert.ok(zwei.includes('gm-fest') && zwei.includes('--n:3'));
  assert.equal(wortText(V()), '4 Buchstaben, 2 fehlen: H Lücke S Lücke');
  assert.equal(wortText(V({ phase: 'offen', wort: [...'HASE'] })), 'HASE');
});

test('Zeichnungen: jeder Fehler ändert das Bild, der letzte macht es fertig', () => {
  for (const max of FEHLER) {
    for (let f = 1; f <= max; f++) assert.ok(teile(f, max) > teile(f - 1, max), `${f} von ${max}`);
    assert.equal(teile(max, max), 10);
    for (const bild of ['maennchen', 'schneemann']) {
      const alle = Array.from({ length: max + 1 }, (_, f) => zeichne(bild, f, max));
      assert.equal(new Set(alle).size, max + 1);
      for (const s of alle) assert.ok(!/NaN|undefined|Infinity/.test(s) && s.startsWith('<svg'), bild);
    }
  }
  assert.ok(!schneemann(0.5).includes('NaN')); assert.ok(maennchen(3, 7, { neu: true }).includes('gm-neu')); assert.ok(!maennchen(3, 7).includes('gm-neu'));
  assert.equal(bildText('maennchen', 7, 7), 'Das Männchen ist fertig gezeichnet'); assert.equal(bildText('schneemann', 2, 7), 'Schneemann, der schmilzt, 2 von 7 Fehlern');
});

// Namen und Hinweise tippen andere Leute ein. Das Blatt wird ohne Browser gebaut, nur die Funktionen, die Text einsetzen.
test('Fremder Text wird nie zu HTML', () => {
  const boese = '<img src=x onerror=alert(1)>"\'';
  assert.ok(!/[<>"']/.test(esc(boese)));
  const v = V({ phase: 'offen', p: [0, 1, 2].map(() => ({ name: boese, pkt: 3, siege: 2 })), plus: [0, 1, 3], places: [1, 1, 1], need: [0, 1], ready: [0], res: { by: 1 }, tipp: boese, host: 0, last: { seat: 1, b: 'E', n: 1 } });
  const an = (o) => Object.assign(Object.create(Board.prototype), { v: { ...v, ...o }, sent: false, lost: false });
  const html = [an().offenHTML(), an().endeHTML(), an().fuss(), an({ ready: [], phase: 'raten', turn: 1 }).fuss(), an({ phase: 'raten' }).zeile(), an({ res: { by: null } }).offenHTML()].join('');
  assert.ok(html.includes('&lt;img') && !html.includes('<img'));
});

test('Startbildschirm zeigt das Spiel als fertig, und im Code steht kein fester Name', () => {
  assert.equal(GAMES.galgen.ready, true);
  for (const f of ['ui', 'text', 'main', 'settings', 'rules', 'bots']) assert.ok(!/Galgenm/.test(read(`../src/galgen/${f}.js`)), f);
});

test('Klassen des Tisches treffen keine allgemeinen Regeln der App (styles.css gilt überall)', () => {
  const own = [...`${read('../src/galgen/ui.js')}${read('../src/galgen/art.js')}`.matchAll(/class="([^"$]+)/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean);
  assert.ok(own.includes('gm-tasten'));
  const css = read('../styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const hit = own.filter((c) => new RegExp(`(^|[,}\\s])\\.${c}(?![\\w-])`).test(css));
  assert.deepEqual([...new Set(hit)], []);
  for (const sel of read('../src/galgen/galgen.css').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|[}\n])\s*(\.[^{}]+)\{/g)) for (const s of sel[1].split(/,(?![^(]*\))/)) assert.ok(s.trim().startsWith('.g-galgen'), s);
});
