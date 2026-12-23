import test from 'node:test';
import assert from 'node:assert/strict';
import { zug } from '../src/meme/probe.js';
import { neu, tu } from '../src/meme/engine.js';
import { normalize } from '../src/meme/config.js';
import { karten } from '../src/meme/sprueche.js';
import settings, { formHTML, eingabe } from '../src/meme/settings.js';

const zufall = (x) => () => { x = (x * 16807) % 2147483647; return x / 2147483647; };

test('Simulierte Mitspieler spielen jede Spielart bis zum Ende, ohne Regelverstoß', () => {
  for (const cfg of [{}, { sieger: 'reihum' }, { sieger: 'abstimmung' }, { tippen: 'nur' }, { sieger: 'abstimmung', tippen: 'nur' }]) {
    const rnd = zufall(42);
    const c = normalize({ ...cfg, ziel: 3 });
    const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
    let S = neu({ players, cfg: c, karten: karten(c), rnd });
    const o = { rnd, host: 'a' };
    let n = 0;
    while (S.phase !== 'ende') {
      if (S.phase === 'ergebnis') { S = tu(S, 'a', { t: 'weiter' }, o); continue; }
      const id = players.map((p) => p.id).find((x) => zug(S, x, rnd));
      if (id) S = tu(S, id, zug(S, id, rnd), o);
      else if (S.phase === 'lesen' && S.richter === null) S = tu(S, 'a', { t: 'zeig' }, o);
      else assert.fail(`niemand am Zug: ${S.phase}`);
      assert.ok(++n < 1000);
    }
    assert.ok(S.sieger.length);
  }
});

test('Einstellungen: jeder Knopf im Formular ändert genau eine Sache', () => {
  let c = normalize({ tippen: 'j2' });
  const knoepfe = [...formHTML(c).matchAll(/data-meme="([^"]+)" data-wert="([^"]+)"/g)].map((m) => [m[1], m[2]]);
  assert.ok(knoepfe.length > 20);
  for (const [k, v] of knoepfe) {
    const d = eingabe(c, k, v);
    const anders = Object.keys(c).filter((x) => JSON.stringify(c[x]) !== JSON.stringify(d[x]));
    assert.ok(anders.length <= 1, k);
    if (k.includes('.') || k === 'tausch') assert.equal(anders.length, 1, k);
    assert.match(formHTML(d), new RegExp(`data-meme="${k.replace('.', '\\.')}" data-wert="${v}" aria-pressed="(true|false)"`));
  }
  assert.deepEqual(eingabe(c, '__proto__.x', 'y'), c);
  assert.deepEqual(eingabe(c, 'ziel', '4'), c);
  assert.deepEqual(Object.keys(settings).sort(), ['chips', 'form', 'normalize', 'problems']);
});
