// Texte, Einstellungen und Auswahl beim Mäxchen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize } from '../src/maexchen/config.js';
import { nameOf } from '../src/names.js';
import { ORDER, higher } from '../src/maexchen/rules.js';
import { esc, headline, nextOf, prompt, rulesHTML, valueName, verdict } from '../src/maexchen/text.js';
import { formHTML, applyInput } from '../src/maexchen/settings.js';
import { startValue, valueRows } from '../src/maexchen/ui.js';

const TOP = nameOf('maexchen');
const V = (o = {}, names = ['Ich', 'Ben', 'Cleo']) => ({ me: 0, round: 2, turn: 0, phase: 'wurf', cfg: normalize(), claims: [], my: null, res: null, p: names.map((name) => ({ name, lives: 3, wins: 0 })), ...o });

test('Werte heißen wie am Tisch', () => {
  assert.deepEqual([31, 65, 11, 66, 21].map(valueName), ['31', '65', 'Einerpasch', 'Sechserpasch', TOP]);
});

test('Aufforderung passt zur Lage', () => {
  assert.equal(prompt(V())[0], 'Du beginnst die neue Runde'); assert.equal(prompt(V({ turn: 1 }))[0], 'Ben beginnt');
  const c = (v, seat = 2) => [{ seat, v }];
  assert.deepEqual(prompt(V({ phase: 'sagen', my: [3, 4], claims: c(54) })), ['Du hast 43, das reicht nicht.', 'Sag mindestens 61 an. Ben muss es dir glauben.']);
  assert.deepEqual(prompt(V({ phase: 'sagen', my: [3, 4], claims: c(65) }))[1], 'Sag mindestens einen Einerpasch an. Ben muss es dir glauben.');
  assert.match(prompt(V({ phase: 'sagen', my: [3, 4], claims: c(66) }))[1], new RegExp(`nur noch ${TOP}\\.`));
  assert.equal(prompt(V({ phase: 'sagen', my: [4, 4] }))[0], 'Du hast einen Viererpasch.');
  assert.equal(prompt(V({ phase: 'wahl', claims: c(54) }))[0], 'Glaubst du Cleo die 54?');
  assert.equal(prompt(V({ phase: 'wahl', claims: c(44) }))[0], 'Glaubst du Cleo den Viererpasch?');
  assert.match(prompt(V({ phase: 'wahl', claims: c(21) }))[1], /kostet zwei.*verliert Cleo zwei Leben/);
  assert.match(prompt(V({ phase: 'wahl', claims: c(21), cfg: normalize({ lie: 1 }) }))[1], /verliert Cleo ein Leben/);
  assert.equal(prompt(V({ phase: 'wahl', turn: 1, my: [6, 1], claims: c(65, 0) }))[1], 'Du hast in Wahrheit 61.');
  const x = V({ phase: 'sagen', turn: 1, me: 2 }); assert.ok(!/\d/.test(prompt(x).join()), 'andere erfahren nichts');
  assert.equal(headline(V({ turn: 2 })), 'Cleo ist dran');
  const out = V(); out.p[1].lives = 0; assert.equal(nextOf(out, 0), 2);
});

test('Urteil: wer verliert, wie viel, und was darunter lag', () => {
  const r = (o, me = 0, dead = false) => { const v = V({ me, phase: 'offen', res: { t: 'zweifel', who: 1, by: 2, v: 54, dice: [3, 4], ok: false, loser: 1, cost: 1, ...o } }); if (dead) v.p[v.res.loser].lives = 0; return verdict(v); };
  assert.deepEqual(r({}), ['Ben hat gelogen!', 'Es sind 43. Ben verliert ein Leben.']);
  assert.deepEqual(r({}, 1, true), ['Du hast gelogen!', 'Es sind 43. Du verlierst das letzte Leben und bist raus.']);
  assert.deepEqual(r({ ok: true, dice: [6, 6], loser: 2 }), ['Ben hat die Wahrheit gesagt.', 'Es ist sogar ein Sechserpasch. Cleo verliert ein Leben.']);
  assert.deepEqual(r({ ok: true, v: 21, dice: [2, 1], loser: 2, cost: 2 }, 0, true)[1], `Es ist ein echtes ${TOP}. Cleo verliert zwei Leben und ist raus.`);
  assert.deepEqual(r({ t: 'glaub', v: 21, dice: null, ok: null, loser: 2 }), ['Cleo glaubt es.', 'Cleo verliert ein Leben. Was unter dem Becher liegt, bleibt geheim.']);
});

test('Regeln nennen die Einstellungen; Namen werden maskiert', () => {
  assert.match(rulesHTML(normalize({ lives: 5, lie: 1 })), /verliert der Lügner ein Leben.*5 Leben/s);
  assert.ok(!/Ungesehen/.test(rulesHTML(normalize()))); assert.match(rulesHTML(normalize({ blind: true })), /Ungesehen/);
  assert.equal(esc('<img src=x onerror="a">\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&#39;');
});

test('Formular: jede Wahl kommt an, Unsinn fällt auf den Standard zurück', () => {
  let c = normalize();
  for (const [k, x, want] of [['lives', '5', 5], ['lie', '1', 1], ['blind', '1', true], ['time', '60', 60], ['blind', '', false]]) { c = applyInput(c, k, x); assert.equal(c[k], want, k); }
  assert.equal(applyInput(c, 'lives', '99').lives, 3);
  assert.match(formHTML(normalize({ lives: 4 })), /data-k="lives" data-v="4" class="on" aria-pressed="true"/);
});

test('Auswahl: beginnt bei der Wahrheit oder dem Kleinsten und zeigt nur Erlaubtes', () => {
  assert.equal(startValue(null, 43), 43); assert.equal(startValue(54, 43), 61); assert.equal(startValue(65, 33), 33); assert.equal(startValue(66, 33), 21); assert.equal(startValue(43, null), 51);
  for (const cur of [null, ...ORDER.slice(0, -1)]) {
    const all = [...valueRows(cur, false).flat(), ...valueRows(cur, true).flat(), 21];
    assert.deepEqual(all, higher(cur)); for (const p of [false, true]) for (const row of valueRows(cur, p)) assert.ok(row.length >= 1 && row.length <= 7);
  }
});

test('Alle Klassen gehören dem Spiel oder dem gemeinsamen Würfel (styles.css gilt überall)', () => {
  const code = ['ui', 'art', 'text'].map((f) => readFileSync(new URL(`../src/maexchen/${f}.js`, import.meta.url), 'utf8')).join('\n');
  const own = new Set([...code.matchAll(/class="([^"$]+)/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean));
  assert.deepEqual([...own].filter((c) => !/^mx(-|$)/.test(c)), ['die-box']);
});
