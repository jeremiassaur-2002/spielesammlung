// Texte, Einstellungen und Sicherheit der Anzeige: ohne Browser prüfbar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { nameOf } from '../src/names.js';
import { allCards, cardOf, eventOf, KINDS } from '../src/rotz/karten.js';
import { normalize } from '../src/rotz/config.js';
import { settings, applyInput, formHTML } from '../src/rotz/settings.js';
import { GAME, esc, eventRules, face, hint, jobsOf, listText, num, plus, points, rulesHTML, shy } from '../src/rotz/text.js';

const dir = new URL('../src/rotz/', import.meta.url);
const SHY = '\u00ad';

test('Der Name kommt aus der Namensdatei und steht in keiner Datei des Spiels', () => {
  assert.equal(GAME, nameOf('rotz'));
  assert.ok(rulesHTML(normalize({})).includes(esc(nameOf('rotz'))));
  for (const f of readdirSync(dir).filter((x) => /\.(js|css)$/.test(x))) assert.ok(!readFileSync(new URL(f, dir), 'utf8').includes(nameOf('rotz')), f);
});

test('Fremder Text wird immer unschädlich gemacht', () => {
  assert.equal(esc('<img src=x onerror="a()">\'&'), '&lt;img src=x onerror=&quot;a()&quot;&gt;&#39;&amp;');
  // Namen aus dem Netz stehen in der Anzeige nur maskiert.
  const ui = readFileSync(new URL('ui.js', dir), 'utf8');
  for (const m of ui.matchAll(/\$\{(k\.name|p\.name|e\.title|e\.text|this\.child\([^}]*\)|this\.parent\([^}]*\)|listText\([^}]*\))\}/g)) {
    // Erlaubt sind nur Zeilen, die als reiner Text gesetzt werden (textContent) oder im Bild selbst maskiert werden.
    const line = ui.slice(ui.lastIndexOf('\n', m.index) + 1, ui.indexOf('\n', m.index));
    assert.ok(/const what =|return \[|kidSVG\(k\.look, v\.age, this\.mood\(f\)/.test(line), line.trim().slice(0, 160));
  }
  const art = readFileSync(new URL('art.js', dir), 'utf8');
  assert.match(art, /aria-label="\$\{esc\(|replace\(\/\[&<>"/);
});

test('Humor: Mindestens ein Stapel ist immer an', () => {
  const both = normalize({});
  assert.deepEqual([both.h, both.d], [true, true]);
  const d = applyInput(both, 'humor', 'h');
  assert.deepEqual([d.h, d.d], [false, true]);
  const h = applyInput(d, 'humor', 'd');
  assert.deepEqual([h.h, h.d], [true, false]);
  assert.equal(applyInput(both, 'rounds', '4').rounds, 4);
  assert.equal(applyInput(both, 'rounds', '99').rounds, 3);
  assert.equal(applyInput(both, 'pick', '<b>').pick, 'selbst');
  assert.equal(applyInput(both, 'timer', '40').timer, 40);
  assert.ok(!formHTML(normalize({ rounds: '<script>', pick: '"><img>' })).includes('<script'));
});

test('Kurzfassung im Warteraum nennt die Karten ab 18', () => {
  assert.ok(settings.chips({}).some((x) => x.includes('18')));
  assert.ok(settings.chips({ h: false, d: true }).some((x) => x.includes('18')));
  assert.ok(!settings.chips({ h: true, d: false }).some((x) => x.includes('18')));
  assert.deepEqual(settings.problems({}), []);
});

test('Trennstellen ändern keinen Text und lassen kein überlanges Wortstück übrig', () => {
  for (const c of allCards()) {
    const s = shy(cardOf(c).title);
    assert.equal(s.replaceAll(SHY, ''), cardOf(c).title);
    for (const w of s.split(/[\s\u00ad-]+/)) assert.ok(w.length <= 12, `${c}: ${w}`);
  }
});

test('Jede Karte und jedes Ereignis hat eine Erklärung', () => {
  for (const id of allCards()) {
    const f = face(id, null); const x = hint(id);
    assert.ok(f.head && f.foot, id);
    assert.equal(x.length, 2); assert.ok(x[0].length > 3 && x[0].length <= 26 && x[1].length > 5, id);
  }
  for (const h of 'hd') for (const a of '0123') for (const t of 'kcft') {
    const [goal, twist] = eventRules(h + a + t);
    assert.ok(goal.includes('Urkunde') && twist.length > 10, h + a + t);
    assert.ok(eventOf(h + a + t).title.length <= 32);
  }
  for (const k of Object.values(KINDS)) assert.ok(rulesHTML(normalize({})).includes(k.name));
});

test('Zahlen und Aufzählungen', () => {
  assert.deepEqual([plus(3), plus(-3), plus(0), num(-2), num(2)], ['+3', '−3', '0', '−2', '2']);
  assert.deepEqual([points(1), points(-1), points(0), points(12)], ['1 Punkt', '−1 Punkt', '0 Punkte', '12 Punkte']);
  assert.deepEqual([listText([]), listText(['A']), listText(['A', 'B', 'C'])], ['', 'A', 'A, B und C']);
});

test('Am Ende hat jedes Kind einen eigenen Beruf, passend zum Humor', () => {
  const kid = (look, v) => ({ look, v, urk: [], hist: [] });
  for (const cfg of [{ h: true, d: true }, { h: true, d: false }, { h: false, d: true }]) {
    const mixed = [kid(0, [9, 1, 1, 1]), kid(1, [1, 9, 1, 1]), kid(2, [1, 1, 9, 1]), kid(3, [1, 1, 1, 9]), kid(4, [-3, -2, 0, 1]), kid(5, [8, 8, 1, 1])];
    const jobs = jobsOf(mixed, normalize(cfg));
    assert.equal(jobs.length, 6); assert.equal(new Set(jobs).size, 6); assert.ok(jobs.every((j) => j.length > 5));
    if (cfg.h && cfg.d) assert.equal(new Set(jobsOf([0, 1, 2, 3, 4, 5].map((i) => kid(i, [9, 0, 0, 0])), normalize(cfg))).size, 6);
  }
});
