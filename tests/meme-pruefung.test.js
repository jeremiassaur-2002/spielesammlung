import test from 'node:test';
import assert from 'node:assert/strict';
import { pruefeStand, pruefeHand } from '../src/meme/pruefung.js';
import { ansicht } from '../src/meme/view.js';
import { zug } from '../src/meme/probe.js';
import { neu, tu, sicht, hand } from '../src/meme/engine.js';
import { normalize } from '../src/meme/config.js';
import { karten, STAPEL } from '../src/meme/sprueche.js';

const zufall = (x) => () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
const players = ['p0', 'p1', 'p2', 'p3'].map((id) => ({ id, name: id }));
const ids = new Set(players.map((p) => p.id));
const klon = (x) => JSON.parse(JSON.stringify(x));

// Alle Stände einer ganzen Partie, einer je Schritt.
function partie(cfg) {
  const rnd = zufall(9);
  const o = { rnd, host: 'p0' };
  let S = neu({ players, cfg, karten: karten(cfg), rnd });
  const out = [S];
  while (S.phase !== 'ende') {
    const id = players.map((p) => p.id).find((x) => zug(S, x, rnd));
    S = S.phase === 'ergebnis' ? tu(S, 'p0', { t: 'weiter' }, o) : id ? tu(S, id, zug(S, id, rnd), o) : tu(S, 'p0', { t: 'zeig' }, o);
    out.push(S);
  }
  return out;
}

test('echte Stände und Hände kommen unverändert durch', () => {
  for (const c of [{ ziel: 3 }, { ziel: 3, sieger: 'abstimmung' }, { ziel: 3, tippen: 'nur' }]) {
    const cfg = normalize(c);
    for (const S of partie(cfg)) {
      assert.deepEqual(pruefeStand(klon(sicht(S)), ids, cfg), klon(sicht(S)));
      for (const id of ids) assert.deepEqual(pruefeHand(klon(hand(S, id))), klon(hand(S, id)));
    }
  }
  for (const l of Object.values(STAPEL)) for (const t of l) assert.ok([...t].length <= 110, t);
});

test('gefälschte Stände: an jeder Stelle Unsinn, nie eingeschleustes HTML, nie ein Absturz', () => {
  const boese = ['<img src=x onerror=alert(1)>', null, -1, 1e99, {}, [], [null], ['<b>'], { length: 3 }, true, '__proto__'];
  const cfg = normalize({ ziel: 3 });
  const pfade = (x, weg = []) => (x && typeof x === 'object' ? Object.keys(x).flatMap((k) => [[...weg, k], ...pfade(x[k], [...weg, k])]) : []);
  const setz = (x, weg, v) => { const y = klon(x); let z = y; for (const k of weg.slice(0, -1)) z = z[k]; z[weg.at(-1)] = v; return y; };
  let n = 0;
  const jePhase = new Map(partie(cfg).map((S) => [S.phase, S]));
  for (const S of jePhase.values()) {
    const s = klon(sicht(S));
    const h = klon(hand(S, 'p1'));
    const zeig = (a, b) => {
      const v = Object.values(ansicht({ stand: a, hand: b, me: 'p1', roster: players, cfg, leitet: true, bereit: true, ui: { vorschlaege: [], galerie: [], blatt: 'stand' } })).join('\n');
      assert.ok(!v.includes('<img src=x') && !v.includes('<b><'), 'eingeschleust');
      n++;
    };
    for (const w of pfade(s).slice(0, 160)) for (const v of boese) { const a = pruefeStand(setz(s, w, v), ids, cfg); if (a) zeig(a, h); }
    for (const w of pfade(h)) for (const v of boese) { const b = pruefeHand(setz(h, w, v)); if (b) zeig(s, b); }
  }
  assert.ok(n > 500);
  for (const v of boese) { assert.equal(pruefeStand(v, ids, cfg), null); assert.equal(pruefeHand(v), null); }
});

test('Imgflip-Bild im Stand zählt nur, wenn Imgflip eingeschaltet ist', () => {
  const S = neu({ players, cfg: normalize({}), karten: karten(normalize({})), rnd: zufall(3) });
  const s = { ...klon(sicht(S)), phase: 'legen', bild: { src: 'imgflip', id: '1', url: 'https://i.imgflip.com/30b1gx.jpg', name: 'Drake' } };
  assert.equal(pruefeStand(s, ids, normalize({})).bild, null);
  assert.equal(pruefeStand(s, ids, normalize({ bilder: { imgflip: true } })).bild.src, 'imgflip');
  assert.equal(pruefeStand({ ...s, bild: { ...s.bild, url: 'https://boese.example/x.jpg' } }, ids, normalize({ bilder: { imgflip: true } })).bild, null);
});
