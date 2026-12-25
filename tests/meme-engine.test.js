import test from 'node:test';
import assert from 'node:assert/strict';
import { neu, tu, weg, sicht, hand, retten, bildOk, saubererText } from '../src/meme/engine.js';
import { normalize } from '../src/meme/config.js';
import { karten } from '../src/meme/sprueche.js';

function zufall(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const leute = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Spieler ' + i }));
function partie(n = 4, cfg = {}, seed = 1) {
  const c = normalize(cfg);
  const rnd = zufall(seed);
  const S = neu({ players: leute(n), cfg: c, karten: karten(c), rnd });
  return { S, o: { rnd, host: 'p0' }, c };
}
let nr = 0;
const bild = () => ({ src: 'frei', id: 'b' + nr++ });
const ids = (S) => S.players.map((p) => p.id);
const leger = (S) => ids(S).filter((id) => id !== S.richter);
const legAlle = (S, o) => leger(S).filter((id) => !S.weg[id]).reduce((s, id) => (s.phase === 'legen' ? tu(s, id, { t: 'lege', card: s.haende[id][0] }, o) : s), S);
const zeigAlle = (S, o) => { while (S.phase === 'lesen') S = tu(S, S.richter || o.host, { t: 'zeig' }, o); return S; };
const bisWahl = (S, o) => zeigAlle(legAlle(tu(S, S.waehler, { t: 'bild', bild: bild() }, o), o), o);
const keyVon = (S, id) => S.spiele.find((x) => x.id === id).key;
function runde(S, o, sieger) {
  S = bisWahl(S, o);
  S = tu(S, S.richter, { t: 'wahl', key: sieger ? keyVon(S, sieger) : S.folge[0] }, o);
  return tu(S, o.host, { t: 'weiter' }, o);
}

test('Start: 7 Karten je Spieler, keine doppelt, einer ist Richter und wählt das Bild', () => {
  const { S } = partie(5);
  const alle = Object.values(S.haende).flat();
  assert.deepEqual(ids(S).map((id) => S.haende[id].length), [7, 7, 7, 7, 7]);
  assert.equal(new Set(alle).size, 35);
  assert.equal(S.phase, 'bild');
  assert.ok(ids(S).includes(S.richter));
  assert.equal(S.waehler, S.richter);
});

test('eine Runde: Bild, legen, vorlesen, entscheiden, Sieger wird Richter', () => {
  let { S, o } = partie(4);
  const r = S.richter;
  const [a, b, c] = leger(S);
  assert.throws(() => tu(S, a, { t: 'bild', bild: bild() }, o));
  const vorher = JSON.stringify(S);
  let T = tu(S, r, { t: 'bild', bild: bild() }, o);
  assert.equal(JSON.stringify(S), vorher, 'tu ändert den alten Stand nicht');
  assert.equal(T.phase, 'legen');
  assert.throws(() => tu(T, r, { t: 'lege', card: T.haende[r][0] }, o), /Richter/);
  const [k1, k2] = T.haende[a];
  T = tu(T, a, { t: 'lege', card: k1 }, o);
  assert.equal(T.haende[a].length, 6);
  T = tu(T, a, { t: 'lege', card: k2 }, o);
  assert.ok(T.haende[a].includes(k1) && !T.haende[a].includes(k2), 'umentschieden: erste Karte zurück');
  T = tu(T, b, { t: 'lege', card: T.haende[b][0] }, o);
  assert.equal(T.phase, 'legen');
  T = tu(T, c, { t: 'lege', card: T.haende[c][0] }, o);
  assert.equal(T.phase, 'lesen');
  assert.throws(() => tu(T, a, { t: 'zeig' }, o));
  assert.throws(() => tu(T, r, { t: 'wahl', key: T.folge[0] }, o));
  T = zeigAlle(T, o);
  assert.equal(T.phase, 'wahl');
  assert.throws(() => tu(T, a, { t: 'wahl', key: T.folge[0] }, o));
  assert.throws(() => tu(T, r, { t: 'wahl', key: 'gibtsnicht' }, o));
  T = tu(T, r, { t: 'wahl', key: keyVon(T, b) }, o);
  assert.equal(T.phase, 'ergebnis');
  assert.deepEqual(T.ergebnis.sieger, [b]);
  assert.equal(T.punkte[b].length, 1);
  assert.deepEqual(T.punkte[b][0].bild, T.bild);
  assert.throws(() => tu(T, b, { t: 'weiter' }, o), /Spielleiter/);
  T = tu(T, 'p0', { t: 'weiter' }, o);
  assert.equal(T.richter, b);
  assert.equal(T.waehler, b);
  assert.equal(T.runde, 2);
  assert.deepEqual(ids(T).map((id) => T.haende[id].length), [7, 7, 7, 7]);
});

test('Ende bei der eingestellten Bilderzahl', () => {
  let { S, o } = partie(3, { ziel: 3 });
  let n = 0;
  while (S.phase !== 'ende') { S = runde(S, o); assert.ok(++n < 10); }
  assert.equal(S.punkte[S.sieger[0]].length, 3);
  assert.ok(sicht(S).tafel[S.sieger[0]][0].bild);
  assert.throws(() => tu(S, 'p0', { t: 'weiter' }, o));
});

test('Richter reihum: der Sieger ändert die Reihenfolge nicht', () => {
  let { S, o } = partie(4, { sieger: 'reihum', ziel: 10 });
  const start = ids(S).indexOf(S.richter);
  for (let i = 1; i <= 6; i++) { S = runde(S, o); assert.equal(S.richter, 'p' + ((start + i) % 4)); }
});

test('Abstimmung: alle legen, nicht für sich selbst, Gleichstand gibt beiden das Bild', () => {
  let { S, o } = partie(4, { sieger: 'abstimmung' });
  assert.equal(S.richter, null);
  const w = S.waehler;
  S = tu(S, w, { t: 'bild', bild: bild() }, o);
  S = tu(S, w, { t: 'lege', card: S.haende[w][0] }, o);
  S = legAlle(S, o);
  assert.equal(S.spiele.length, 4);
  assert.throws(() => tu(S, 'p1', { t: 'zeig' }, o));
  S = zeigAlle(S, o);
  assert.equal(S.phase, 'wahl');
  assert.throws(() => tu(S, 'p1', { t: 'stimme', key: keyVon(S, 'p1') }, o), /eigenen/);
  S = tu(S, 'p0', { t: 'stimme', key: keyVon(S, 'p2') }, o);
  S = tu(S, 'p0', { t: 'stimme', key: keyVon(S, 'p1') }, o);
  S = tu(S, 'p1', { t: 'stimme', key: keyVon(S, 'p0') }, o);
  S = tu(S, 'p2', { t: 'stimme', key: keyVon(S, 'p1') }, o);
  assert.equal(S.phase, 'wahl');
  S = tu(S, 'p3', { t: 'stimme', key: keyVon(S, 'p0') }, o);
  assert.deepEqual([...S.ergebnis.sieger].sort(), ['p0', 'p1']);
  assert.equal(S.punkte.p0.length + S.punkte.p1.length, 2);
  S = tu(S, 'p0', { t: 'weiter' }, o);
  assert.equal(S.richter, null);
  assert.ok(['p0', 'p1'].includes(S.waehler));
});

test('selbst tippen: aus, zwei Joker, immer, nur', () => {
  const start = (tippen) => { const { S, o } = partie(4, { tippen }); return { S: tu(S, S.waehler, { t: 'bild', bild: bild() }, o), o }; };
  let { S, o } = start('aus');
  let a = leger(S)[0];
  assert.throws(() => tu(S, a, { t: 'lege', text: 'Hallo' }, o), /Joker/);

  ({ S, o } = start('j2'));
  a = leger(S)[0];
  let T = tu(S, a, { t: 'lege', text: '  Mein   eigener\nSpruch ' }, o);
  assert.equal(T.joker[a], 1);
  assert.equal(T.spiele[0].text, 'Mein eigener Spruch');
  assert.equal(T.haende[a].length, 7);
  T = tu(T, a, { t: 'lege', card: T.haende[a][0] }, o);
  assert.equal(T.joker[a], 2, 'umentschieden: Joker zurück');

  ({ S, o } = start('immer'));
  a = leger(S)[0];
  for (let i = 0; i < 12; i++) S = tu(S, a, { t: 'lege', text: 'Text ' + i }, o);
  assert.equal(S.spiele.length, 1);
  assert.ok(hand(S, a).joker > 5);

  ({ S, o } = start('nur'));
  a = leger(S)[0];
  assert.deepEqual(S.haende[a], []);
  S = tu(S, a, { t: 'lege', text: 'Ja' }, o);
  assert.equal(S.spiele[0].text, 'Ja');
});

test('Texte: leer und Müll abgelehnt, zu lang gekürzt, Emojis bleiben', () => {
  assert.equal(saubererText('   \n\t '), '');
  assert.equal(saubererText('\u200b\u202e'), '');
  assert.equal(saubererText(null), '');
  assert.equal(saubererText({}), '');
  assert.equal([...saubererText('😀'.repeat(300))].length, 110);
  assert.equal(saubererText('👨‍👩‍👧 ok'), '👨‍👩‍👧 ok');
  assert.equal(saubererText('<b>x</b>'), '<b>x</b>');
  let { S, o } = partie(4);
  S = tu(S, S.waehler, { t: 'bild', bild: bild() }, o);
  assert.throws(() => tu(S, leger(S)[0], { t: 'lege', text: '  ' }, o));
});

test('ungültige Wünsche werden abgelehnt', () => {
  let { S, o } = partie(4);
  assert.throws(() => tu(S, 'fremd', { t: 'bild', bild: bild() }, o));
  assert.throws(() => tu(S, S.waehler, null, o));
  assert.throws(() => tu(S, S.waehler, { t: 'constructor' }, o));
  assert.throws(() => tu(S, S.waehler, { t: 'bild', bild: { src: 'imgflip', id: '1', url: 'https://i.imgflip.com/a.jpg' } }, o), /Bild/, 'Quelle ist aus');
  S = tu(S, S.waehler, { t: 'bild', bild: bild() }, o);
  const [a, b] = leger(S);
  assert.throws(() => tu(S, a, { t: 'lege', card: S.haende[b][0] }, o));
  assert.throws(() => tu(S, a, { t: 'weiter' }, o));
});

test('bildOk: nur bekannte Formen und nur i.imgflip.com', () => {
  assert.deepEqual(bildOk({ src: 'frei', id: 'katze-1', x: 1 }), { src: 'frei', id: 'katze-1' });
  assert.equal(bildOk({ src: 'frei', id: '../x' }), null);
  const f = { src: 'imgflip', id: '123', url: 'https://i.imgflip.com/30b1gx.jpg', name: 'Drake' };
  assert.deepEqual(bildOk(f), f);
  for (const url of ['http://i.imgflip.com/a.jpg', 'https://i.imgflip.com.boese.de/a.jpg', 'https://boese.de/i.imgflip.com/a.jpg', 'javascript:alert(1)', 'https://i.imgflip.com/a.jpg"onload=x']) assert.equal(bildOk({ ...f, url }), null, url);
  assert.deepEqual(bildOk({ src: 'eigen', id: 'ab12cd34', von: 'p1' }), { src: 'eigen', id: 'ab12cd34', von: 'p1' });
  assert.equal(bildOk({ src: 'eigen', id: 'zz', von: 'p1' }), null);
  assert.equal(bildOk('x'), null);
});

test('Hand tauschen kostet ein Bild und geht nur, wenn erlaubt', () => {
  let { S, o } = partie(4, { ziel: 10 });
  const b = leger(S)[1];
  S = runde(S, o, b);
  S = runde(S, o); // b ist Richter
  S = tu(S, S.waehler, { t: 'bild', bild: bild() }, o);
  assert.notEqual(S.richter, b);
  const ohne = leger(S).find((id) => !S.punkte[id].length);
  assert.throws(() => tu(S, ohne, { t: 'tausch' }, o));
  const alt = S.haende[b];
  const T = tu(S, b, { t: 'tausch' }, o);
  assert.equal(T.punkte[b].length, 0);
  assert.equal(T.haende[b].length, 7);
  assert.ok(T.haende[b].every((k) => !alt.includes(k)));
  const gelegt = tu(S, b, { t: 'lege', card: alt[0] }, o);
  assert.throws(() => tu(gelegt, b, { t: 'tausch' }, o));
  const aus = structuredClone(S);
  aus.cfg.tausch = false;
  assert.throws(() => tu(aus, b, { t: 'tausch' }, o));
});

test('anderes Bild: gelegte Karten und Joker kommen zurück', () => {
  let { S, o } = partie(4);
  S = tu(S, S.waehler, { t: 'bild', bild: bild() }, o);
  const [a, b] = leger(S);
  S = tu(S, a, { t: 'lege', card: S.haende[a][0] }, o);
  S = tu(S, b, { t: 'lege', text: 'eigen' }, o);
  assert.throws(() => tu(S, a, { t: 'anderes' }, { ...o, host: 'niemand' }));
  S = tu(S, S.waehler, { t: 'anderes' }, o);
  assert.equal(S.phase, 'bild');
  assert.equal(S.haende[a].length, 7);
  assert.equal(S.joker[b], 2);
});

test('Schutz: der öffentliche Stand verrät weder Hände noch vorzeitig, von wem ein Spruch ist', () => {
  let { S, o } = partie(5);
  const pruefe = (T) => {
    const text = JSON.stringify(sicht(T));
    for (const k of [...Object.values(T.haende).flat(), ...T.stapel]) assert.ok(!text.includes('"' + k + '"'), T.phase + ' ' + k);
    if (['legen', 'lesen', 'wahl'].includes(T.phase)) {
      const s = sicht(T);
      assert.equal(s.ergebnis, null);
      const offen = T.folge.slice(0, T.gezeigt);
      for (const x of T.spiele) if (!offen.includes(x.key)) assert.ok(!text.includes(x.key) && !text.includes(JSON.stringify(x.text)), 'noch verdeckt');
      for (const g of s.gezeigt) assert.deepEqual(Object.keys(g).sort(), ['key', 'text']);
    }
  };
  pruefe(S);
  S = tu(S, S.waehler, { t: 'bild', bild: bild() }, o); pruefe(S);
  for (const id of leger(S)) { S = tu(S, id, { t: 'lege', card: S.haende[id][0] }, o); pruefe(S); }
  while (S.phase === 'lesen') { S = tu(S, S.richter, { t: 'zeig' }, o); pruefe(S); }
  S = tu(S, S.richter, { t: 'wahl', key: S.folge[0] }, o); pruefe(S);
  assert.equal(sicht(S).ergebnis.spiele.length, 4);
  assert.deepEqual(Object.keys(hand(S, 'p1')).sort(), ['joker', 'karten', 'mein', 'stimme']);
});

test('die Reihenfolge beim Vorlesen folgt nicht der Reihenfolge beim Legen', () => {
  let gleich = 0;
  for (let i = 0; i < 40; i++) {
    let { S, o } = partie(5, {}, i + 1);
    S = legAlle(tu(S, S.waehler, { t: 'bild', bild: bild() }, o), o);
    if (S.folge.join() === S.spiele.map((x) => x.key).join()) gleich++;
  }
  assert.ok(gleich < 10, String(gleich));
});

test('Ausfall: Fehlende halten das Legen nicht auf, Rückkehrer sind wieder dabei', () => {
  let { S, o } = partie(4);
  S = tu(S, S.waehler, { t: 'bild', bild: bild() }, o);
  const [a, b, c] = leger(S);
  S = tu(S, a, { t: 'lege', card: S.haende[a][0] }, o);
  S = tu(S, b, { t: 'lege', card: S.haende[b][0] }, o);
  assert.equal(S.phase, 'legen');
  S = weg(S, c, true, o);
  assert.equal(S.phase, 'lesen');
  assert.deepEqual(sicht(S).weg, [c]);
  S = weg(S, c, false, o);
  assert.deepEqual(sicht(S).weg, []);
  // Alle weg, niemand hat gelegt: Runde wartet
  let { S: X, o: q } = partie(3);
  X = tu(X, X.waehler, { t: 'bild', bild: bild() }, q);
  for (const id of leger(X)) X = weg(X, id, true, q);
  assert.equal(X.phase, 'legen');
});

test('Ausfall des Richters: beim Bild wählt ein anderer, später stimmen alle ab', () => {
  let { S, o } = partie(4);
  const r = S.richter;
  const T = weg(S, r, true, o);
  assert.notEqual(T.richter, r);
  assert.equal(T.waehler, T.richter);

  S = legAlle(tu(S, r, { t: 'bild', bild: bild() }, o), o);
  S = weg(S, r, true, o);
  assert.equal(S.richter, null);
  S = zeigAlle(S, o);
  const da = ids(S).filter((id) => id !== r);
  for (const id of da) if (S.phase === 'wahl') S = tu(S, id, { t: 'stimme', key: S.spiele.find((x) => x.id !== id).key }, o);
  assert.equal(S.phase, 'ergebnis');
  S = tu(S, 'p0', { t: 'weiter' }, o);
  assert.ok(S.richter && S.richter !== r, 'danach gibt es wieder einen Richter');
});

test('Spielleiter macht ohne die Fehlenden weiter', () => {
  let { S, o } = partie(4);
  const w = S.waehler;
  assert.notEqual(tu(S, 'p0', { t: 'ohne' }, o).waehler, w);
  S = tu(S, w, { t: 'bild', bild: bild() }, o);
  assert.throws(() => tu(S, 'p1', { t: 'ohne' }, o), /Spielleiter/);
  assert.equal(tu(S, 'p0', { t: 'ohne' }, o).phase, 'bild', 'niemand hat gelegt');
  const a = leger(S)[0];
  S = tu(S, a, { t: 'lege', card: S.haende[a][0] }, o);
  S = tu(S, 'p0', { t: 'ohne' }, o);
  assert.equal(S.phase, 'lesen');
  S = tu(S, 'p0', { t: 'ohne' }, o);
  assert.equal(S.richter, null);
  S = zeigAlle(S, o);
  S = tu(S, 'p0', { t: 'ohne' }, o);
  assert.equal(S.phase, 'ergebnis');
  assert.deepEqual(S.ergebnis.sieger, [], 'keine Stimme, kein Sieger');
  S = tu(S, 'p0', { t: 'weiter' }, o);
  assert.equal(S.phase, 'bild');
});

test('15 Spieler, ein Stapel, 40 Runden: Karten gehen nicht aus und sind nie doppelt', () => {
  for (const sieger of ['richter', 'abstimmung']) {
    let { S, o, c } = partie(15, { ziel: 10, sieger });
    const gesamt = karten(c).length;
    for (let i = 0; i < 40 && S.phase !== 'ende'; i++) {
      S = bisWahl(S, o);
      if (S.richter) S = tu(S, S.richter, { t: 'wahl', key: S.folge[i % 14] }, o);
      else for (const id of ids(S)) if (S.phase === 'wahl') S = tu(S, id, { t: 'stimme', key: S.folge.find((k) => k !== keyVon(S, id)) }, o);
      S = tu(S, 'p0', { t: 'weiter' }, o);
      if (S.phase === 'ende') break;
      const alle = [...Object.values(S.haende).flat(), ...S.stapel, ...S.ablage];
      assert.equal(alle.length, gesamt);
      assert.equal(new Set(alle).size, gesamt);
      assert.ok(ids(S).every((id) => S.haende[id].length === 7));
    }
  }
});

test('retten: neuer Spielleiter baut den Stand aus Meldungen, in jeder Phase', () => {
  const { c } = partie();
  const baue = (S) => retten(sicht(S), Object.fromEntries(ids(S).map((id) => [id, hand(S, id)])), { players: S.players, cfg: c, karten: karten(c), tafel: S.punkte, rnd: zufall(9) });
  let { S, o } = partie(4);
  const gleich = (A) => {
    const B = baue(A);
    assert.deepEqual(sicht(B), sicht(A), A.phase);
    for (const id of ids(A)) assert.deepEqual(hand(B, id), hand(A, id), A.phase);
    const alle = [...Object.values(B.haende).flat(), ...B.stapel, ...B.ablage, ...B.spiele.map((x) => x.card).filter(Boolean)];
    assert.equal(new Set(alle).size, alle.length);
    assert.equal(alle.length, karten(c).length);
    return B;
  };
  S = gleich(S);
  S = tu(S, S.waehler, { t: 'bild', bild: bild() }, o);
  S = tu(S, leger(S)[0], { t: 'lege', text: 'getippt' }, o);
  S = gleich(S);
  S = legAlle(S, o);
  S = tu(S, S.richter, { t: 'zeig' }, o);
  S = gleich(S);
  S = zeigAlle(S, o);
  S = gleich(S);
  S = tu(S, S.richter, { t: 'wahl', key: S.folge[1] }, o);
  S = gleich(S);
  S = tu(S, 'p0', { t: 'weiter' }, o);
  assert.equal(S.runde, 2);
});

test('retten: Unsinn in Meldungen und fehlende Spieler schaden nicht', () => {
  let { S, o, c } = partie(4);
  S = tu(S, S.waehler, { t: 'bild', bild: bild() }, o);
  const [a, b] = leger(S);
  S = tu(S, a, { t: 'lege', card: S.haende[a][0] }, o);
  const m = { [a]: hand(S, a), [b]: { karten: [...S.haende[a], 'dh99999', 5], joker: 1e9, mein: { key: 'x', text: '' } } };
  const B = retten(sicht(S), m, { players: S.players, cfg: c, karten: karten(c), tafel: {}, rnd: zufall(3) });
  assert.ok(ids(B).every((id) => B.haende[id].length === (id === a ? 6 : 7)));
  const alle = Object.values(B.haende).flat();
  assert.equal(new Set(alle).size, alle.length);
  assert.ok(B.joker[b] <= 2);
  assert.equal(B.spiele.length, 1);
});
