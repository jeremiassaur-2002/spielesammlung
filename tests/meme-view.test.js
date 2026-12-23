import test from 'node:test';
import assert from 'node:assert/strict';
import { ansicht, esc } from '../src/meme/view.js';
import { neu, tu, sicht, hand } from '../src/meme/engine.js';
import { normalize } from '../src/meme/config.js';
import { karten } from '../src/meme/sprueche.js';

const rnd = (() => { let x = 7; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; })();
const BOESE = '<img src=x onerror=alert(1)>';
const players = [{ id: 'p0', name: 'Anna' }, { id: 'p1', name: BOESE }, { id: 'p2', name: 'Cem' }, { id: 'p3', name: 'Dana' }];
const o = { rnd, host: 'p0' };
const start = (cfg = {}) => { const c = normalize(cfg); let S = neu({ players, cfg: c, karten: karten(c), rnd }); while (S.waehler !== 'p1') S = tu(S, 'p0', { t: 'ohne' }, o); return S; };
const sieh = (S, me, extra = {}) => ansicht({ stand: sicht(S), hand: hand(S, me), me, roster: players, cfg: S.cfg, leitet: me === 'p0', bereit: true, ui: { vorschlaege: [], galerie: [], ...extra } });
const alles = (v) => Object.values(v).join('\n');
const nurText = (h) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('esc macht Auszeichnungen unschädlich', () => {
  assert.equal(esc(BOESE + '"\'&'), '&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;');
  assert.equal(esc(null), '');
});

test('jede Phase: richtiger Hinweis und Knopf für jede Rolle, nichts Eingeschleustes', () => {
  let S = start();
  const sauber = () => { for (const me of ['p0', 'p1', 'p2', 'p3']) assert.ok(!alles(sieh(S, me, { blatt: 'stand' })).includes('<img src=x'), S.phase); };
  sauber();
  const wahl = { vorschlaege: [{ src: 'frei', id: 'a' }, { src: 'frei', id: 'b' }] };
  assert.match(nurText(alles(sieh(S, 'p1', wahl))), /Such ein Bild aus/);
  assert.equal((sieh(S, 'p1', wahl).wand.match(/data-tu="nimmbild"/g) || []).length, 2);
  assert.match(nurText(alles(sieh(S, 'p2'))), /sucht ein Bild aus/);
  assert.match(alles(sieh(S, 'p0')), /data-tu="ohne"/);
  assert.doesNotMatch(alles(sieh(S, 'p2')), /data-tu="ohne"/);

  S = tu(S, 'p1', { t: 'bild', bild: { src: 'frei', id: 'a' } }, o);
  sauber();
  assert.match(nurText(alles(sieh(S, 'p1'))), /Du bist Richter/);
  assert.equal((sieh(S, 'p2').boden.match(/data-tu="karte"/g) || []).length, 7);
  assert.match(sieh(S, 'p2').fuss, /data-tu="legen"[^>]*disabled/);
  assert.doesNotMatch(sieh(S, 'p2', { karte: S.haende.p2[0] }).fuss, /data-tu="legen"[^>]*disabled/);
  assert.match(nurText(sieh(S, 'p2').boden), /Selbst tippen/);

  S = tu(S, 'p2', { t: 'lege', text: BOESE }, o);
  assert.match(nurText(alles(sieh(S, 'p0'))), /Es fehlen.*Anna|Du fehlst/);
  assert.match(nurText(alles(sieh(S, 'p2'))), /umentscheiden/);
  S = tu(S, 'p0', { t: 'lege', card: S.haende.p0[0] }, o);
  S = tu(S, 'p3', { t: 'lege', card: S.haende.p3[0] }, o);
  sauber();
  assert.match(sieh(S, 'p1').fuss, /data-tu="zeig"/);
  assert.doesNotMatch(sieh(S, 'p2').fuss, /data-tu="zeig"/);
  while (S.phase === 'lesen') { S = tu(S, 'p1', { t: 'zeig' }, o); sauber(); }
  assert.equal((sieh(S, 'p1').boden.match(/data-tu="spruch"/g) || []).length, 3);
  assert.equal((sieh(S, 'p2').boden.match(/data-tu="spruch"/g) || []).length, 0);
  assert.match(sieh(S, 'p1').fuss, /data-tu="entscheiden"[^>]*disabled/);
  S = tu(S, 'p1', { t: 'wahl', key: S.spiele.find((x) => x.id === 'p2').key }, o);
  sauber();
  assert.match(nurText(alles(sieh(S, 'p3'))), /Cem bekommt das Bild/);
  assert.match(sieh(S, 'p0').fuss, /data-tu="weiter"/);
  assert.doesNotMatch(sieh(S, 'p3').fuss, /data-tu="weiter"/);
});

test('Abstimmung: eigener Spruch ist nicht wählbar, Spielleiter deckt auf', () => {
  let S = start({ sieger: 'abstimmung' });
  S = tu(S, S.waehler, { t: 'bild', bild: { src: 'frei', id: 'a' } }, o);
  for (const p of players) S = tu(S, p.id, { t: 'lege', card: S.haende[p.id][0] }, o);
  assert.match(sieh(S, 'p0').fuss, /data-tu="zeig"/);
  assert.doesNotMatch(sieh(S, 'p1').fuss, /data-tu="zeig"/);
  while (S.phase === 'lesen') S = tu(S, 'p0', { t: 'zeig' }, o);
  assert.equal((sieh(S, 'p2').boden.match(/data-tu="spruch"/g) || []).length, 3);
  assert.match(nurText(sieh(S, 'p2').boden), /dein Spruch/i);
});

test('nur selbst tippen: keine Karten, Feld offen; ohne Joker kein Feld', () => {
  let S = start({ tippen: 'nur' });
  S = tu(S, 'p1', { t: 'bild', bild: { src: 'frei', id: 'a' } }, o);
  assert.match(sieh(S, 'p2').boden, /<textarea/);
  assert.doesNotMatch(sieh(S, 'p2').boden, /data-tu="karte"/);
  S = start({ tippen: 'aus' });
  S = tu(S, 'p1', { t: 'bild', bild: { src: 'frei', id: 'a' } }, o);
  assert.doesNotMatch(nurText(sieh(S, 'p2').boden), /Selbst tippen/);
});

test('Imgflip-Bild trägt den Link, Ende zeigt Sieger und Tafel', () => {
  let S = start({ ziel: 3, bilder: { eigene: true, frei: true, imgflip: true } });
  const flip = { src: 'imgflip', id: '1', url: 'https://i.imgflip.com/30b1gx.jpg', name: 'Drake' };
  let n = 0;
  while (S.phase !== 'ende') {
    S = tu(S, S.waehler, { t: 'bild', bild: flip }, o);
    assert.match(sieh(S, 'p0').wand, /href="https:\/\/imgflip\.com"/);
    for (const p of players) if (p.id !== S.richter) S = tu(S, p.id, { t: 'lege', card: S.haende[p.id][0] }, o);
    while (S.phase === 'lesen') S = tu(S, S.richter, { t: 'zeig' }, o);
    S = tu(S, S.richter, { t: 'wahl', key: S.folge[0] }, o);
    S = tu(S, 'p0', { t: 'weiter' }, o);
    assert.ok(++n < 15);
  }
  const text = nurText(alles(sieh(S, 'p2')));
  assert.match(text, /gewinn/);
  assert.match(sieh(S, 'p0').fuss, /data-tu="lobby"/);
  assert.doesNotMatch(sieh(S, 'p2').fuss, /data-tu="lobby"/);
});

test('ohne Stand steht da, worauf gewartet wird', () => {
  const v = ansicht({ stand: null, hand: null, me: 'p1', roster: players, cfg: normalize(null), leitet: false, bereit: false, ui: { vorschlaege: [], galerie: [] } });
  assert.match(nurText(alles(v)), /Karten werden/);
});
