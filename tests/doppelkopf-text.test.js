// Texte, Einstellungen im Warteraum und die Lage auf dem Tisch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nameOf } from '../src/names.js';
import { rules } from '../src/doppelkopf/rules.js';
import { normalize, FLAGS } from '../src/doppelkopf/config.js';
import { settings, formHTML, applyInput } from '../src/doppelkopf/settings.js';
import { layout, tableSVG, face } from '../src/doppelkopf/art.js';
import { whose, card, cardsText, pointsText, callText, sideText, newsText, lastNews, itemText, resultText, sumText, finalText, rulesHTML } from '../src/doppelkopf/text.js';
import { judge } from '../src/doppelkopf/score.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const name = (i) => ['Anna', 'Ben', 'Clara', 'Dora'][i];
const base = { me: 0, mine: true, play: [0, 1, 2, 3], kind: 'normal', mode: 'n', solo: null, bride: null, open: false, party: ['re', null, null, null], evs: [] };

test('Kleine Wörter: Namen im Genitiv, Karten, Punkte, Ansagen', () => {
  assert.deepEqual([whose('Ben'), whose('Klaus'), whose('Max')], ['Bens', 'Klaus’', 'Max’']);
  assert.deepEqual([card('kDa'), card('h10b')], ['Kreuz-Dame', 'Herz-10']);
  assert.deepEqual([cardsText(1), cardsText(3), pointsText(-1), pointsText(4)], ['eine Karte', 'drei Karten', '−1 Punkt', '4 Punkte']);
  assert.deepEqual([callText(0, 'ko'), callText(2, 're')], ['Kontra', 'Re, keine 60']);
});

test('Mit wem man spielt, steht nur da, wenn es feststeht', () => {
  const at = (o) => sideText({ ...base, ...o }, name);
  assert.equal(at({}), 'Du hast eine Kreuz-Dame. Wer die andere hat, spielt mit dir.');
  assert.equal(at({ party: ['re', 'ko', null, null] }), 'Du hast eine Kreuz-Dame. Ben gehört zu den anderen.');
  assert.equal(at({ party: ['re', 'ko', 're', 'ko'] }), 'Du spielst mit Clara.');
  assert.equal(at({ party: ['ko', null, null, null] }), 'Du hast keine Kreuz-Dame. Dein Partner auch nicht.');
  assert.equal(at({ party: ['ko', 're', null, null] }), 'Ben hat eine Kreuz-Dame und spielt gegen dich.');
  assert.match(at({ solo: 0 }), /heimlich|weiß noch keiner/);
  assert.match(at({ kind: 'hochzeit', bride: 2, open: true, party: [null, null, 're', null] }), /^Clara hat beide Kreuz-Damen/);
  assert.match(at({ kind: 'solo', solo: 1, mode: 'D', party: ['ko', 're', 'ko', 'ko'] }), /^Ben spielt allein gegen euch drei\. Nur die acht Damen/);
  assert.equal(at({ me: null, mine: false, party: [null, null, null, null] }), 'Noch weiß keiner, wer mit wem spielt.');
});

test('Meldungen: Ein Fuchs wird genannt, aber nicht, ob er beim Gegner landet', () => {
  const v = { ...base }; const t = (e) => newsText(e, v, name);
  assert.equal(t({ t: 'fuchs', seat: 1, to: 2 }), 'Bens Fuchs!');
  assert.equal(t({ t: 'fuchs', seat: 0, to: 2 }), 'Dein Fuchs!');
  assert.equal(t({ t: 'ansage', seat: 2, p: 'ko', l: 0 }), 'Clara: Kontra!');
  assert.equal(t({ t: 'ansage', seat: 0, p: 're', l: 4 }), 'Du: schwarz!');
  assert.equal(t({ t: 'partner', seat: 3, to: 0 }), 'Dora spielt mit dir');
  assert.equal(t({ t: 'leg', seat: 1, c: 'kDa' }), '');
  const leg = (i) => ({ i, t: 'leg', seat: 1, c: 'k9a' }); const call = { i: 1, t: 'ansage', seat: 2, p: 'ko', l: 0 };
  assert.equal(lastNews({ ...v, evs: [call, leg(2)] }, name), 'Clara: Kontra!');
  assert.equal(lastNews({ ...v, evs: [call, leg(2), leg(3)] }, name), '');
});

test('Abrechnung in Worten: jeder Posten hat einen Satz ohne Lücken', () => {
  const seen = new Set();
  for (const re of [240, 214, 185, 150, 121, 120, 100, 60, 20, 0]) for (const a of [-1, 0, 2, 4]) for (const b of [-1, 0, 1, 3]) {
    const tricks = re === 240 ? { re: 12, ko: 0 } : re === 0 ? { re: 0, ko: 12 } : { re: 6, ko: 6 }; const augen = { re, ko: 240 - re };
    const r = judge({ augen, tricks, ann: { re: a, ko: b }, special: [{ p: 're', k: 'fuchs', seat: 1, to: 0 }, { p: 'ko', k: 'doko', to: 2 }, { p: 'ko', k: 'karlchen', to: 1 }] });
    for (const x of r.items) { const t = itemText(x, { augen, tricks }, name); seen.add(x.k.split('-')[0]); assert.ok(t.length > 6 && !/undefined|NaN|\?/.test(t) && t !== x.k, `${x.k}: ${t}`); }
  }
  assert.ok(seen.size >= 11, [...seen].join());
  assert.equal(itemText({ p: 're', k: 'fuchs', n: 1, seat: 1, to: 0 }, { augen: { re: 130, ko: 110 }, tricks: { re: 6, ko: 6 } }, name), 'Anna fängt den Fuchs von Ben');
  assert.equal(itemText({ p: 'ko', k: 'gegen-1', n: 1 }, { augen: { re: 110, ko: 130 }, tricks: { re: 6, ko: 6 } }, name), 'Kontra holt 120 Augen gegen „keine 90“');
  const r = { win: 'ko', items: [], value: -3, augen: { re: 100, ko: 140 }, re: [0, 2], solo: null, factor: 2 };
  assert.deepEqual(resultText({ ...base, result: r }, name), { head: 'Verloren!', text: ['Kontra: Ben und Dora, 140 Augen', 'Re: Clara und du, 100 Augen'] });
  assert.equal(resultText({ ...base, me: 1, result: r }, name).head, 'Gewonnen!');
  assert.equal(resultText({ ...base, me: null, mine: false, result: r }, name).head, 'Kontra gewinnt!');
  assert.equal(sumText(r, name), '6 Punkte für jeden bei Kontra (Bockrunde, doppelt)');
  assert.equal(sumText({ ...r, factor: 1, value: 1, solo: 1 }, name), '1 Punkt für jeden bei Re, für Ben zählt es dreifach');
  assert.equal(sumText({ ...r, value: 0 }, name), 'Niemand bekommt Punkte');
});

test('Endstand: Wer gewinnt?', () => {
  assert.equal(finalText([3, 1, -2, -2], 0, name), 'Du gewinnst!');
  assert.equal(finalText([3, 1, -2, -2], 1, name), 'Anna gewinnt!');
  assert.equal(finalText([3, 3, -3, -3], 1, name), 'Anna und du gewinnt!');
  assert.equal(finalText([3, 3, -3, -3], null, name), 'Anna und Ben gewinnen!');
  assert.equal(finalText([0, 0, 0, 0], 0, name), 'Unentschieden!');
});

test('Regeltext folgt der Auswahl, der Name kommt aus der Namensdatei', () => {
  const a = rulesHTML(normalize({}));
  assert.ok(a.includes(`<h3>${nameOf('doppelkopf')}</h3>`));
  assert.match(a, /noch 11 Karten hast/); assert.match(a, /keine 90 \(10 Karten\)/); assert.match(a, /Karo-9/);
  for (const w of ['Schweinchen', 'Armut', 'Bockrunden', 'Mehr als vier']) assert.ok(!a.includes(w), w);
  const b = rulesHTML(normalize({ nines: false, pigs: true, armut: true, bock: true, second: true, solos: false, fuchs: false }), 6);
  assert.match(b, /noch 9 Karten hast/); assert.ok(!b.includes('Karo-9')); assert.ok(!b.includes('Fuchs')); assert.ok(!b.includes('<b>Solo:'));
  for (const w of ['Schweinchen', 'Armut', 'Bockrunden', 'Mehr als vier', 'zweite Herz-10']) assert.ok(b.includes(w), w);
});

test('Einstellungen im Warteraum', () => {
  const c = normalize({});
  assert.equal(c.nines, true);
  assert.equal(applyInput(c, 'nines', 'ohne').nines, false);
  for (const k of Object.keys(FLAGS)) if (k !== 'nines') assert.equal(applyInput(c, k, '1')[k], !c[k], k);
  assert.equal(applyInput(c, 'rounds', '8').rounds, 8);
  assert.deepEqual(applyInput(c, 'timer', '<b>'), c);
  assert.deepEqual(settings.chips({}), ['Mit Neunen', 'Offenes Ende']);
  assert.deepEqual(settings.chips({ nines: false, second: true, fuchs: false, armut: true, rounds: 4, timer: 40 }), ['Ohne Neunen', 'Zweite Herz-10 schlägt', 'Ohne Fuchs', 'Armut', '4 Spiele', '40 s Zugzeit']);
  assert.equal(formHTML(c).match(/aria-pressed="true"/g).length, 1 + 5 + 2);
  assert.deepEqual(settings.problems(c), []);
});

test('Tisch: Plätze und Karten bleiben auf jedem Schirm im Bild und verdecken sich nicht', () => {
  for (const [W, H] of [[320, 200], [320, 250], [360, 300], [390, 500], [430, 600], [380, 230], [460, 290], [1180, 560]]) for (const full of [false, true]) {
    const L = layout(W, H, full); const s = L.seats.filter(Boolean);
    assert.equal(s.length, full ? 4 : 3);
    for (const p of s) assert.ok(p.x - L.w / 2 >= 0 && p.x + L.w / 2 <= W && p.y - L.h / 2 >= 0 && p.y + L.h / 2 <= H + 1, `${W}x${H}`);
    for (let i = 0; i < s.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(s[i].x - s[j].x) >= L.w - 1 || Math.abs(s[i].y - s[j].y) >= L.h - 1, `${W}x${H}: ${i} und ${j}`);
    for (const p of L.at) assert.ok(p.x - L.cw / 2 >= 0 && p.x + L.cw / 2 <= W && p.y - L.cw * 0.72 >= 0 && p.y + L.cw * 0.72 <= H, `${W}x${H} Karte`);
    assert.ok(!/NaN|undefined/.test(tableSVG(W, H, L.g)));
  }
  assert.ok(face('<b>', 1, 're').includes('Re') && !face('<b>', 1, '?').includes('<b>'));
});

test('Jede echte Sicht lässt sich in Worte fassen', () => {
  const rnd = makeDice(makeRng(5));
  const s = rules.create({ players: Array.from({ length: 5 }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: true, lvl: 'leicht' })), cfg: { rounds: 8, armut: true, pigs: true, bock: true }, rnd });
  const nm = (i) => { assert.ok(Number.isInteger(i) && i >= 0 && i < 5, 'gültiger Platz'); return 'P' + i; };
  while (!rules.over(s)) {
    for (const seat of [0, 1, 2, 3, 4, null]) { const v = rules.view(s, seat); if (!['melden', 'armut'].includes(v.phase)) assert.ok(!/undefined|null/.test(sideText(v, nm))); lastNews(v, nm); if (v.result) { resultText(v, nm); for (const x of v.result.items) itemText(x, v.result, nm); } }
    const a = rules.auto(s); const w = rules.turn(s);
    if (a) rules.act(s, -1, a.a, rnd); else rules.act(s, w[0], rules.bot(rules.view(s, w[0]), 'leicht', rnd), rnd);
  }
});
