import test from 'node:test';
import assert from 'node:assert/strict';
import { CH, place, plaetze, slots } from '../src/skat/layout.js';
import { applyInput, formHTML, settings } from '../src/skat/settings.js';
import { normalize } from '../src/skat/config.js';
import { BLATT } from '../src/skat/blatt.js';
import { DECK } from '../src/skat/spiel.js';
import { ergebnis, faktorText, hinweis, nenne, rechnung, rulesHTML, schild, stand, untertitel } from '../src/skat/text.js';
import { patient } from '../src/skat/rules.js';
import { act, deal, dice, legen, moves, playGame, rest, rules, table, weiter } from './skat-helpers.js';

const ROSTER = ['Ich', 'Anna', 'Ben', 'Clara', 'Emil'].map((name) => ({ name }));
const F = BLATT.franz; const D = BLATT.deutsch;
const sicht = (s, me) => JSON.parse(JSON.stringify(rules.view(s, me)));
const mit = (f) => (s, me = 0, b = F) => { const v = sicht(s, me); return f(v, nenne(v, ROSTER), b); };
const tipp = mit(hinweis); const kopf = mit(untertitel); const aus = mit(ergebnis); const augen = mit(stand);
const plate = (s, i, me = 0) => { const v = sicht(s, me); return schild(v, i, nenne(v, ROSTER)); };
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// Größe des Tischfelds auf kleinen Handys, normalen Handys, quer und am Rechner.
const SIZES = [[320, 196], [320, 250], [360, 250], [360, 330], [375, 360], [390, 400], [390, 464], [412, 560], [412, 300], [768, 600], [1280, 380]];

test('Tisch: Stich, Skat und Schild verdecken keinen Platz und bleiben im Bild', () => {
  for (const [W, H] of SIZES) for (let others = 2; others <= 16; others++) for (const spielt of [true, false]) {
    if ((others === 2 && !spielt) || (others === 16 && spielt)) continue;
    const L = place(W, H, others, spielt); const where = `${W}×${H}, ${others} am Rand${spielt ? '' : ', schaut zu'}`;
    assert.ok(L.cw >= (others > 9 ? 20 : 34), `${where}: Karten nur ${L.cw} breit`);
    assert.equal(plaetze(others, W, H).length, others);
    const cards = L.at.map((c) => ({ x0: c.x - L.cw / 2, x1: c.x + L.cw / 2, y0: c.y - (L.cw * CH) / 2, y1: c.y + (L.cw * CH) / 2 }));
    for (const c of cards) {
      assert.ok(c.x0 >= 0 && c.x1 <= W && c.y0 >= 0 && c.y1 <= H, `${where}: Karte ragt hinaus`);
      for (const s of L.seats) assert.ok(!hit(c, s), `${where}: Karte verdeckt einen Platz`);
      if (L.stock) assert.ok(c.y0 >= L.stock.y + 40, `${where}: Karte liegt auf dem Skat`);
    }
    if (L.stock) for (const s of L.seats) assert.ok(!hit(s, { x0: L.cx - 32, x1: L.cx + 32, y0: L.stock.y - 28, y1: L.stock.y + 28 }), `${where}: Skat liegt unter einem Platz`);
    // Am engsten Tisch darf das Schild an die untersten Plätze stoßen, sonst nicht.
    if (others < 10) for (const s of L.seats) assert.ok(!hit(s, { x0: L.cx - 60, x1: L.cx + 60, y0: L.tagY - 13, y1: L.tagY + 13 }), `${where}: Augen im Stich verdecken einen Platz`);
  }
  assert.equal(slots(true).length, 3); assert.equal(slots(false).length, 3);
});

test('Beide Blätter: jede Karte hat einen eigenen Namen und ein eigenes Bild', () => {
  for (const b of [F, D]) { assert.equal(new Set(DECK.map(b.name)).size, 32); assert.equal(new Set(DECK.map(b.face)).size, 32); for (const c of DECK) assert.doesNotMatch(b.face(c), /undefined|NaN/); }
  assert.deepEqual(['kB', 'p10', 'rD', 'hK'].map(F.name), ['Kreuz-Bube', 'Pik 10', 'Karo-Dame', 'Herz-König']);
  assert.deepEqual(['kB', 'p10', 'rD', 'hA'].map(D.name), ['Eichel-Unter', 'Laub 10', 'Schellen-Ober', 'Herz-Ass']);
  assert.equal(F.back(), D.back());
});

test('Einstellungen: jeder Knopf wirkt, die Zeile im Warteraum nennt Abweichungen', () => {
  let c = normalize(undefined);
  assert.deepEqual(settings.chips(), ['3 Runden', 'Französisches Blatt', 'Reizhilfe']);
  for (const m of formHTML(c).matchAll(/data-k="(\w+)" data-v="(\w+)"/g)) {
    const [, k, v] = m; assert.ok(k in c); const x = applyInput(c, k, v);
    assert.deepEqual(normalize(x), x); assert.equal(typeof c[k] === 'boolean' ? x[k] === !c[k] : String(x[k]) === v, true, k);
  }
  for (const [k, v] of [['blatt', 'deutsch'], ['runden', '1'], ['zaehl', 'turnier'], ['hilfe', '1'], ['augen', '1'], ['ramsch', '1'], ['kontra', '1'], ['bock', '1'], ['timer', '40']]) c = applyInput(c, k, v);
  assert.deepEqual(settings.chips(c), ['1 Runde', 'Deutsches Blatt', 'Turnierzählung', 'Augen selbst zählen', 'Ramsch', 'Kontra und Re', 'Bockrunden', '40 s Zugzeit']);
});

test('Hinweise beim Reizen', () => {
  // Zu dritt gibt im ersten Spiel Platz 2: Platz 0 ist Vorhand, 1 Mittelhand, 2 Hinterhand.
  const s = table(3); assert.deepEqual(s.act, [0, 1, 2]);
  assert.equal(tipp(s), 'Anna überlegt.'); assert.equal(tipp(s, 1), 'Reizt du Ich?'); assert.equal(kopf(s), 'Spiel 1 von 9');
  moves(s, '20'); assert.equal(tipp(s), 'Anna sagt 20. Hältst du?'); assert.equal(plate(s, 1), 'sagt 20'); assert.equal(plate(s, 2), 'Hinterhand');
  moves(s, 'ja'); assert.equal(plate(s, 0, 1), 'hält 20'); assert.equal(tipp(s, 1), 'Bisher 20. Reizt du weiter?');
  moves(s, 'passe passe'); assert.equal(plate(s, 1), 'passt'); assert.equal(tipp(s), 'Du spielst allein, gereizt 20.'); assert.equal(tipp(s, 1), 'Ich spielt für 20.'); assert.equal(kopf(s, 1), 'Ich spielt allein');
  const t = moves(table(3), 'passe passe'); assert.equal(tipp(t), 'Die anderen haben gepasst. Spielst du?');
});

const HAND = ['kB hB kA k10 k9 pK rA r7 r8 p7', 'h10 hA h7 p9 p8 p10 pA rK rD r9', 'hK hD h9 h8 k8 k7 kK kD pD r10', 'pB rB'];
test('Hinweise beim Stechen, Augen und Schilder', () => {
  const s = deal(3, { kontra: true }, ...HAND); moves(s, '18 ja passe passe');
  act(s, { t: 'spiel', art: 'k' });
  assert.equal(kopf(s), 'Kreuz Hand, du spielst allein'); assert.equal(plate(s, 1), 'mit Ben'); assert.equal(plate(s, 0, 1), 'spielt allein'); assert.equal(plate(s, 2, 1), 'mit dir');
  assert.equal(tipp(s), 'Du kommst heraus.'); assert.equal(faktorText(sicht(s, 0)), '');
  act(s, { t: 'kontra', g: 1 }, 2); assert.equal(faktorText(sicht(s, 1)), 'Kontra: zählt doppelt');
  legen(s, 'r7'); assert.equal(tipp(s, 1), 'Du musst Karo bedienen.'); assert.equal(tipp(s, 1, D), 'Du musst Schellen bedienen.');
  legen(s, 'rD'); assert.equal(tipp(s, 2), 'Du musst Karo bedienen.');
  act(s, { t: 'karte', c: 'r10' }); assert.equal(tipp(s), 'Der Stich geht an Ben.'); assert.equal(tipp(s, 2), 'Der Stich geht an dich.');
  assert.deepEqual(augen(s, 1), { l: 'Eure Augen: 13', r: '60 zum Sieg', x: 13, ziel: 60 }); assert.equal(augen(s, 0).l, 'Deine Augen: 0');
  weiter(s); legen(s, 'hK'); assert.equal(tipp(s), 'Du hast kein Herz, also darfst du stechen.');
  legen(s, 'kA h7'); act(s, { t: 'karte', c: 'kB' }); assert.equal(tipp(s, 1), 'Du hast keinen Trumpf, leg irgendwas ab.');
  assert.equal(augen(s, null).l, 'Ich: 15 Augen');
});

test('Ausgang in Worten: gewonnen, verloren, überreizt, Null, Ramsch', () => {
  assert.equal(rechnung([['mit', 2], ['spiel', 1], ['schneider', 1]]), 'mit 2, Spiel 3, Schneider 4');
  const s = deal(3, {}, ...HAND); moves(s, '18 ja passe passe'); act(s, { t: 'spiel', art: 'k' }); rest(s);
  const r = aus(s); const o = aus(s, 1); assert.match(r.kopf, /^Du (gewinnst|verlierst)$/); assert.match(o.kopf, /^Ich (gewinnt|verliert)$/);
  assert.match(r.zeilen.join(' '), /mit 6, Spiel 7, Hand 8.*Kreuz Hand: \d+ × 12 = \d+/);
  // Überreizt: ohne 4 gereizt, im Skat liegt der Kreuz-Bube
  const u = deal(3, {}, 'rA r10 rK rD r9 r8 hA h10 pA p10', '', '', 'kB kA'); moves(u, '45 ja passe passe nimm'); act(u, { t: 'spiel', art: 'r', weg: ['kA', 'p10'] }); rest(u);
  assert.match(aus(u).zeilen.join(' '), /Überreizt: Das Spiel zählt nur \d+, gereizt waren 45.*Verloren zählt doppelt/); assert.equal(aus(u).kopf, 'Du verlierst');
  const n = deal(3, {}, 'k7 k8 k9 p7 p8 p9 h7 h8 h9 rA', 'r7 r8 r9 r10 rB rD rK kA kK kD'); moves(n, '18 ja passe passe'); act(n, { t: 'spiel', art: 'null' }); legen(n, 'rA r7'); act(n, { t: 'karte', c: n.hands[2][0] }); weiter(n);
  assert.deepEqual(aus(n), { kopf: 'Du verlierst', zeilen: ['Ein Stich ist einer zu viel', 'Null Hand zählt 35', 'Verloren zählt doppelt.'] });
  const e = moves(table(3), 'passe passe passe'); assert.equal(aus(e).kopf, 'Eingepasst'); assert.equal(kopf(e), 'Alle haben gepasst');
  const m = moves(table(3, { ramsch: true }), 'passe passe passe'); assert.equal(kopf(m), 'Ramsch, die Buben sind Trumpf'); assert.equal(kopf(m, 0, D), 'Ramsch, die Unter sind Trumpf'); rest(m);
  assert.match(aus(m).zeilen.join(' '), /Die meisten Augen: \d+|Durchmarsch/);
});

test('Regeltext nennt nur, was eingeschaltet ist, und spricht die Sprache des Blatts', () => {
  const kurz = rulesHTML(normalize({}), F); const lang = rulesHTML(normalize({ ramsch: true, kontra: true, bock: true, zaehl: 'turnier' }), D);
  assert.doesNotMatch(kurz, /<h4>(Ramsch|Bock|Kontra)|Turnier|Unter|Eichel/); assert.match(kurz, /Kreuz-Buben/);
  for (const t of ['<h4>Ramsch', '<h4>Kontra', '<h4>Bock', 'Turnierzählung', 'Eichel-Unter', 'Schellen 9', 'Ober']) assert.ok(lang.includes(t), t);
  assert.doesNotMatch(lang, /Bube|Dame|Karo|Pik/);
});

test('Läuft einem Menschen die Zeit ab, wird nur gepasst oder klein gelegt; wer weg ist, bekommt einen Computer', async () => {
  const weg = new Set(); const r = patient(rules, (i) => weg.has(i)); const s = deal(3, {}, 'kB pB hB rB kA k10 kK kD k9 k8');
  moves(s, '18'); assert.deepEqual(await r.bot(sicht(s, 0), 'mittel', dice()), { t: 'passe' });
  weg.add(0); assert.deepEqual(await r.bot(sicht(s, 0), 'mittel', dice()), { t: 'ja' });
});

test('Jede echte Sicht wird gezeichnet, eine verfälschte nicht', async () => {
  let k = 0;
  for (const [lvls, cfg] of [[['leicht', 'leicht', 'leicht'], { runden: 2, ramsch: true, kontra: true, bock: true }], [['leicht', 'leicht', 'leicht', 'leicht', 'leicht'], { runden: 1, blatt: 'deutsch', augen: false, zaehl: 'turnier' }]]) {
    await playGame(lvls, cfg, 5 + lvls.length, { check: (s) => { for (const me of [null, ...lvls.keys()]) { k++; const v = sicht(s, me); assert.equal(rules.valid(v), true, `${s.phase} ${me}`); for (const f of [untertitel, hinweis]) assert.doesNotMatch(String(f(v, (i) => ROSTER[i].name, F)), /undefined|NaN|null/); } } });
  }
  assert.ok(k > 500);
  const evil = '<img src=x onerror=alert(1)>'; const s = deal(3, {}, ...HAND); moves(s, '18 ja passe passe'); act(s, { t: 'spiel', art: 'k' }); legen(s, 'r7 r9 r10'); legen(s, 'hK');
  const ende = rest(JSON.parse(JSON.stringify(s)));
  for (const f of [(v) => { v.score[1] = evil; }, (v) => { v.trick[0][1] = evil; }, (v) => { v.trick[0][0] = 7; }, (v) => { v.mine = [evil]; }, (v) => { v.legal = [evil]; }, (v) => { v.legal = null; }, (v) => { v.pts[0] = evil; }, (v) => { v.reiz.w = evil; }, (v) => { v.reiz.last[1] = evil; }, (v) => { v.sp.art = evil; }, (v) => { v.sp.hand = evil; }, (v) => { v.phase = evil; }, (v) => { v.game = evil; }, (v) => { v.last.w = evil; }, (v) => { v.siege[0] = [evil, 0]; }, (v) => { v.cfg.blatt = evil; }, (v) => { v.act = [0, 0, 1]; }, (v) => { v.kann = evil; }, (v) => { delete v.won; }]) { const v = sicht(s, 0); assert.equal(rules.valid(v), true); f(v); assert.equal(rules.valid(v), false, String(f)); }
  for (const f of [(v) => { v.res.punkte[0] = evil; }, (v) => { v.res.wert = evil; }, (v) => { v.res.stufen[0] = [evil, 1]; }, (v) => { v.res.warum = evil; }, (v) => { v.res.skat = [evil]; }, (v) => { v.res = null; }, (v) => { v.res.art = evil; }]) { const v = sicht(ende, 0); assert.equal(rules.valid(v), true); f(v); assert.equal(rules.valid(v), false, String(f)); }
  for (const x of [null, 5, 'x', {}, []]) assert.equal(rules.valid(x), false);
});
