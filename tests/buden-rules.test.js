import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, GROUPS, OWNABLE, members, HALTS, LOS, SPIEGEL, WIESE, LOHN, LOTS, FARE, tariff, chainCost, half, redeemCost, cellOf, SIZE } from '../src/buden/plan.js';
import { CARDS, CARD_IDS } from '../src/buden/cards.js';
import { rent, waiting, worth, liquid, stallsOf, ranking, evening, MAX_OFFERS, MAX_COUNTER } from '../src/buden/engine.js';
import { normalize, problems, chips, DEFAULTS } from '../src/buden/config.js';
import { game, act, goTo, rig, last, deals, dice } from './buden-helpers.js';

const card = (s, id, rnd) => { s.phase = 'card'; s.card = id; return act(s, 'ok', {}, s.turn, rnd); };

test('Plan: quadratisch, 32 Felder, jede Sorte drei Buden, jeder Name einmal', () => {
  assert.equal(SIZE, 32);
  for (const g of Object.keys(GROUPS)) assert.equal(members[g].length, 3, g);
  assert.equal(HALTS.length, 3);
  assert.equal(new Set(OWNABLE.map((f) => FIELDS[f].name)).size, OWNABLE.length);
  const cells = FIELDS.map((_, i) => cellOf(i));
  assert.equal(new Set(cells.map(String)).size, 32);
  for (const [c, r] of cells) assert.ok(c === 0 || c === 8 || r === 0 || r === 8, 'nur am Rand');
  for (let i = 0; i < 32; i++) { const [a, b] = [cells[i], cells[(i + 1) % 32]]; assert.equal(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]), 1, 'Nachbarn liegen nebeneinander'); }
  assert.deepEqual([0, LOS, SPIEGEL, WIESE].map((i) => cells[i]), [[0, 0], [8, 0], [8, 8], [0, 8]]);
  for (const f of OWNABLE) if (FIELDS[f].k === 'bude') { const t = tariff(f); for (let l = 1; l < 5; l++) assert.ok(t[l] > t[l - 1]); }
});

test('Würfeln: vorwärts, am Kassenhäuschen gibt es Geld, danach kaufen', () => {
  const s = game(2); s.pos[0] = 30;
  act(s, 'roll', {}, 0, rig([1, 2]));
  assert.equal(s.pos[0], 1); assert.equal(s.cash[0], 1100 + LOHN); assert.equal(s.phase, 'buy');
  act(s, 'buy');
  assert.equal(s.own[1], 0); assert.equal(s.cash[0], 1100 + LOHN - 80); assert.equal(s.phase, 'main');
  act(s, 'end'); assert.equal(s.turn, 1); assert.equal(s.phase, 'roll'); assert.equal(s.round, 1);
  act(s, 'roll', {}, 1, rig([1, 2])); // Durchsage
  assert.equal(s.phase, 'card');
});

test('Pasch: noch einmal würfeln, höchstens zweimal', () => {
  const s = game(2);
  const r = rig([1, 1], [1, 1], [1, 1]);
  act(s, 'roll', {}, 0, r); act(s, 'buy'); assert.equal(s.phase, 'roll'); assert.equal(s.turn, 0);
  act(s, 'roll', {}, 0, r); act(s, 'buy'); assert.equal(s.phase, 'roll');
  act(s, 'roll', {}, 0, r); act(s, 'buy'); assert.equal(s.phase, 'ride', 'Feld 6 ist eine Haltestelle'); act(s, 'ride'); assert.equal(s.phase, 'main');
  assert.throws(() => act(s, 'roll'), /geht gerade nicht/);
});

test('Eintritt: einfach, mit allen dreien doppelt, mit Ketten nach Tabelle, verpfändet nichts', () => {
  const s = game(3); deals(s, 1, 23, 25);
  assert.equal(rent(s, 23), 27);
  goTo(s, 23); assert.equal(s.cash[0], 1100 - 27); assert.equal(s.cash[1], 1127); assert.equal(s.phase, 'main');
  s.own[26] = 1; assert.equal(rent(s, 23), 54);
  s.lvl[23] = 2; assert.equal(rent(s, 23), tariff(23)[2]); assert.equal(rent(s, 25), 54);
  s.pawn[25] = true; assert.equal(rent(s, 25), 0);
  assert.equal(rent(s, 26), 60);
  act(s, 'end'); goTo(s, 25); assert.equal(s.cash[1], 1127, 'eigene Bude kostet nichts'); assert.equal(s.phase, 'main');
});

test('Haltestellen: Fahrpreis nach Anzahl, danach bis zur nächsten mitfahren', () => {
  const s = game(2); deals(s, 1, 27);
  goTo(s, 27); assert.equal(s.cash[0], 1100 - FARE[1]); assert.equal(s.phase, 'ride');
  act(s, 'ride', { go: true });
  assert.equal(s.pos[0], 6); assert.equal(s.cash[0], 1100 - FARE[1] + LOHN, 'an der Kasse vorbei'); assert.equal(s.phase, 'buy');
  act(s, 'buy'); assert.equal(s.own[6], 0); assert.equal(s.phase, 'main', 'nur eine Station');
  deals(s, 1, 6, 17); assert.equal(rent(s, 17), FARE[3]);
});

test('Spiegellabyrinth: rückwärts oder aussetzen', () => {
  const s = game(2); goTo(s, SPIEGEL);
  assert.equal(s.back[0], true); assert.equal(s.phase, 'main'); act(s, 'end');
  goTo(s, 24); act(s, 'end');
  act(s, 'roll', {}, 0, rig([2, 3])); assert.equal(s.pos[0], 11); assert.equal(s.back[0], false);
  const t = game(2); t.back[0] = true; t.pos[0] = 2; act(t, 'roll', {}, 0, rig([2, 3]));
  assert.equal(t.pos[0], 29); assert.equal(t.cash[0], 1100, 'rückwärts gibt es an der Kasse nichts');
  const u = game(2, { mirror: 'aussetzen' }); goTo(u, SPIEGEL, rig([1, 4])); act(u, 'end'); assert.equal(u.skip[0], true);
  goTo(u, 24); act(u, 'end'); assert.equal(u.turn, 1, 'Platz 0 setzt aus'); assert.equal(u.skip[0], false); assert.equal(u.round, 2);
  goTo(u, 24); act(u, 'end'); assert.equal(u.turn, 0);
});

test('Spendenhut: Strafen sammeln sich, die Festwiese leert ihn; ohne Hut ist sie nur Pause', () => {
  const s = game(2, { hat: true }); card(s, 'muell');
  assert.equal(s.hat, 45); assert.equal(s.cash[0], 1055); act(s, 'end');
  goTo(s, WIESE); assert.equal(s.hat, 0); assert.equal(s.cash[1], 1145);
  const t = game(2); card(t, 'muell'); assert.equal(t.hat, 0); act(t, 'end'); goTo(t, WIESE); assert.equal(t.cash[1], 1100);
});

test('Losbude: drei Lose, jedes gibt es genau einmal', () => {
  const seen = new Set();
  for (let k = 0; k < 40; k++) { const s = game(2); goTo(s, LOS); assert.equal(s.phase, 'lots'); act(s, 'lot', { i: k % 3 }, 0, dice(k + 1)); const e = last(s, 'lot'); assert.deepEqual(e.lots.slice().sort((a, b) => a - b), LOTS); assert.equal(e.pick, k % 3); assert.equal(s.cash[0] - 1100, e.lots[k % 3]); seen.add(e.lots[k % 3]); }
  assert.equal(seen.size, 3);
  const s = game(2); goTo(s, LOS); assert.throws(() => act(s, 'lot', { i: 3 }), /gibt es nicht/);
});

test('Durchsagen: jede läuft durch und lässt niemanden mit Schulden ohne Ausweg stehen', () => {
  for (const id of CARD_IDS) for (const poor of [false, true]) {
    const s = game(4, { hat: true }, 3); deals(s, 0, 1, 2, 4); s.lvl[1] = 4; s.lvl[2] = 1; s.pos[0] = 12; if (poor) s.cash = [10, 0, 5, 3];
    const sum = s.cash.reduce((a, b) => a + b, 0) + s.hat;
    card(s, id, dice(5));
    assert.equal(s.card, null); assert.ok(s.cash.every((c) => Number.isInteger(c) && c >= 0), id);
    const got = s.ev.filter((e) => e.e === 'get' && ['ansage', 'kasse', 'los', 'hut'].includes(e.why)).reduce((a, e) => a + (e.why === 'hut' ? 0 : e.n), 0);
    if (!s.debt) assert.equal(s.cash.reduce((a, b) => a + b, 0) + s.hat, sum + got, `${id}: Geld entsteht nicht aus dem Nichts`);
  }
  assert.ok(CARD_IDS.length >= 16);
});

test('Durchsagen für alle gelten, bis der Auslöser wieder dran ist', () => {
  const s = game(2); deals(s, 1, 23, 25, 26); s.lvl[23] = 1; const t = tariff(23)[1];
  card(s, 'andrang'); assert.equal(rent(s, 23), 2 * t);
  s.effect = { k: 'regen', by: 0 }; assert.equal(rent(s, 23), Math.ceil(t / 2));
  s.effect = { k: 'ausfall', by: 0 }; assert.equal(rent(s, 23), 54);
  s.effect = { k: 'motto', g: 'geister', by: 0 }; assert.equal(rent(s, 23), 2 * t);
  s.effect = { k: 'motto', g: 'suess', by: 0 }; assert.equal(rent(s, 23), t);
  act(s, 'end'); assert.ok(s.effect); goTo(s, WIESE); act(s, 'end'); assert.equal(s.turn, 0); assert.equal(s.effect, null);
});

test('Freikarte: einsetzen oder aufheben', () => {
  const s = game(2); deals(s, 1, 23); s.tickets[0] = 1;
  goTo(s, 23); assert.equal(s.phase, 'ticket'); act(s, 'ticket', { use: true }); assert.equal(s.cash[0], 1100); assert.equal(s.tickets[0], 0);
  const t = game(2); deals(t, 1, 23); t.tickets[0] = 1; goTo(t, 23); act(t, 'ticket'); assert.equal(t.cash[0], 1073); assert.equal(t.tickets[0], 1);
});

test('Verpfändete fremde Bude: kein Eintritt, keine Frage nach der Freikarte', () => {
  const s = game(2); deals(s, 1, 10); s.pawn[10] = true; s.tickets[0] = 1;
  goTo(s, 10); assert.equal(s.phase, 'main'); assert.equal(s.tickets[0], 1); assert.equal(s.cash[0], 1100); assert.equal(last(s, 'closed').f, 10);
  act(s, 'end'); const t = game(2); deals(t, 1, 27); t.pawn[27] = true; goTo(t, 27); assert.equal(t.phase, 'ride', 'mitfahren darf man trotzdem');
});

test('Ausbauen: erst mit allen dreien, Stufe für Stufe, Gutschein, nichts bei Verpfändetem', () => {
  const s = game(2); deals(s, 0, 1, 2);
  assert.throws(() => act(s, 'build', { f: 1 }), /alle drei/);
  s.own[4] = 0;
  for (let l = 1; l < 5; l++) { act(s, 'build', { f: 1 }); assert.equal(s.lvl[1], l); }
  assert.equal(s.cash[0], 1100 - 4 * 40); assert.throws(() => act(s, 'build', { f: 1 }), /Festzelt/);
  s.vouchers[0] = 1; act(s, 'build', { f: 2 }); assert.equal(s.cash[0], 940); assert.equal(s.vouchers[0], 0);
  s.pawn[4] = true; assert.throws(() => act(s, 'build', { f: 2 }), /auslösen/); s.pawn[4] = false;
  assert.throws(() => act(s, 'build', { f: 5 }), /nicht deine/); assert.throws(() => act(s, 'build', { f: 99 }), /nicht deine/); assert.throws(() => act(s, 'build', {}), /nicht deine/);
  s.cash[0] = 39; assert.throws(() => act(s, 'build', { f: 2 }), /reicht/);
  act(s, 'sell', { f: 1 }); assert.equal(s.lvl[1], 3); assert.equal(s.cash[0], 59);
  assert.throws(() => act(s, 'build', { f: 1 }, 1), /nicht dran/);
});

test('Verpfänden und auslösen', () => {
  const s = game(2); deals(s, 0, 1, 2, 4); s.lvl[1] = 1;
  assert.throws(() => act(s, 'pawn', { f: 1 }), /Lichterketten/);
  act(s, 'pawn', { f: 2 }); assert.equal(s.cash[0], 1140); assert.throws(() => act(s, 'pawn', { f: 2 }), /schon/);
  assert.throws(() => act(s, 'pawn', { f: 5 }), /nicht deine/); assert.throws(() => act(s, 'redeem', { f: 4 }), /nichts auszulösen/);
  const w = worth(s, 0); act(s, 'redeem', { f: 2 }); assert.equal(s.cash[0], 1140 - redeemCost(2)); assert.equal(worth(s, 0), w, 'die Abrechnung zählt das Auslösen schon mit');
  assert.ok(redeemCost(2) > half(80));
  for (const f of OWNABLE) assert.ok(redeemCost(f) > half(FIELDS[f].price), 'kein Geld aus dem Nichts');
});

test('Geld reicht nicht: verpfänden bis es passt, sonst pleite und raus', () => {
  const s = game(3); deals(s, 1, 28, 30, 31); s.lvl[31] = 2; deals(s, 0, 14, 15); s.cash[0] = 300;
  goTo(s, 31); assert.equal(s.phase, 'debt'); assert.equal(s.debt.n, 405);
  assert.throws(() => act(s, 'broke'), /verpfänden/); assert.throws(() => act(s, 'end'), /geht gerade nicht/);
  act(s, 'pawn', { f: 14 }); assert.equal(s.phase, 'debt'); act(s, 'pawn', { f: 15 });
  assert.equal(s.phase, 'main'); assert.equal(s.cash[0], 300 + 92 * 2 - 405); assert.equal(s.cash[1], 1505);
  act(s, 'end'); act(s, 'roll', {}, 1, rig([1, 2])); while (s.turn !== 0) { const p = s.phase; act(s, { buy: 'pass', auction: 'bid', card: 'ok', ride: 'ride', main: 'end', lots: 'lot', roll: 'roll' }[p], p === 'auction' ? { f: s.auction.f, n: 0 } : { i: 0 }, waiting(s)[0]); if (s.phase === 'over') break; }
  s.cash[0] = 20; s.own[1] = 0; s.effect = null; const c = s.cash[1];
  goTo(s, 31); act(s, 'broke');
  assert.equal(s.out[0], true); assert.equal(s.cash[0], 0); assert.equal(stallsOf(s, 0).length, 0); assert.equal(s.cash[1], c + 20 + 40, 'der Gläubiger bekommt, was da ist'); assert.equal(s.pawn[14], false); assert.equal(s.turn, 1);
  assert.throws(() => act(s, 'roll', {}, 0), /ausgeschieden/);
});

test('Versteigern, verdeckt: alle bieten einmal, höchstes Gebot zahlt, Gleichstand nach Sitzordnung', () => {
  const s = game(3); goTo(s, 23); act(s, 'pass'); assert.equal(s.phase, 'auction'); assert.deepEqual(waiting(s), [0, 1, 2]);
  act(s, 'bid', { f: 23, n: 150 }, 0); assert.throws(() => act(s, 'bid', { f: 23, n: 160 }, 0), /schon geboten/);
  assert.throws(() => act(s, 'bid', { f: 23, n: 1101 }, 1), /Geld/); assert.throws(() => act(s, 'bid', { f: 22, n: 10 }, 1), /vorbei/); assert.throws(() => act(s, 'bid', { f: 23 }, 1), /Geld/);
  act(s, 'bid', { f: 23, n: 200 }, 2); act(s, 'bid', { f: 23, n: 200 }, 1);
  assert.equal(s.own[23], 1); assert.equal(s.cash[1], 900); assert.equal(s.phase, 'main'); assert.deepEqual(last(s, 'sold').bids, [150, 200, 200]);
  const t = game(2); goTo(t, 23); act(t, 'pass'); act(t, 'bid', { f: 23, n: 0 }, 0); act(t, 'bid', { f: 23, n: 0 }, 1); assert.equal(t.own[23], -1);
  const u = game(2, { auction: 'aus' }); goTo(u, 23); act(u, 'pass'); assert.equal(u.phase, 'main'); assert.equal(u.own[23], -1);
});

test('Versteigern, offen: reihum mindestens zehn mehr, wer passt, ist raus', () => {
  const s = game(3, { auction: 'offen' }); goTo(s, 23); act(s, 'pass');
  assert.deepEqual(waiting(s), [1]); assert.throws(() => act(s, 'bid', { f: 23, n: 50 }, 2), /nicht dran/);
  act(s, 'bid', { f: 23, n: 50 }, 1); assert.deepEqual(waiting(s), [2]); assert.throws(() => act(s, 'bid', { f: 23, n: 59 }, 2), /mindestens/);
  act(s, 'bid', { f: 23, n: 60 }, 2); act(s, 'bid', { f: 23, n: 0 }, 0); act(s, 'bid', { f: 23, n: 300 }, 1); assert.deepEqual(waiting(s), [2]);
  s.cash[2] = 305; act(s, 'bid', { f: 23, n: 0 }, 2); assert.equal(s.own[23], 1); assert.equal(s.cash[1], 800);
  const t = game(3, { auction: 'offen' }); t.cash = [5, 100, 1100]; goTo(t, 23); act(t, 'pass'); act(t, 'bid', { f: 23, n: 20 }, 1); act(t, 'bid', { f: 23, n: 95 }, 2);
  assert.equal(t.own[23], 2, 'wer nicht mithalten kann, wird übersprungen');
  const u = game(2, { auction: 'offen' }); goTo(u, 23); act(u, 'pass'); act(u, 'bid', { f: 23, n: 0 }, 1); act(u, 'bid', { f: 23, n: 0 }, 0); assert.equal(u.own[23], -1); assert.equal(u.phase, 'main');
});

test('Handeln: Angebot, Annahme, Ablehnung, Gegenangebot, Rückzug', () => {
  const s = game(3); deals(s, 0, 1, 2); deals(s, 1, 4, 5);
  act(s, 'offer', { to: 1, give: [], gm: 200, get: [4], rm: 0 });
  assert.deepEqual(waiting(s), [1]); assert.throws(() => act(s, 'roll'), /beantwortet/); assert.throws(() => act(s, 'answer', { id: s.offer.id, yes: true }, 2), /nicht für dich/); assert.throws(() => act(s, 'answer', { id: 99, yes: true }, 1), /nicht mehr/);
  act(s, 'counter', { id: s.offer.id, give: [4], gm: 0, get: [2], rm: 100 }, 1); assert.deepEqual(waiting(s), [0]);
  act(s, 'answer', { id: s.offer.id, yes: true }, 0);
  assert.equal(s.own[4], 0); assert.equal(s.own[2], 1); assert.equal(s.cash[0], 1000); assert.equal(s.cash[1], 1200); assert.equal(s.offer, null); assert.equal(s.phase, 'roll');
  act(s, 'offer', { to: 1, give: [1], gm: 0, get: [2], rm: 0 }); act(s, 'cancel', { id: s.offer.id }); assert.equal(s.offer, null);
  act(s, 'offer', { to: 1, give: [1], gm: 0, get: [2], rm: 0 }); act(s, 'answer', { id: s.offer.id }, 1); assert.equal(s.own[1], 0);
  assert.throws(() => act(s, 'offer', { to: 0, give: [2], gm: 0, get: [1], rm: 0 }, 1), /nicht dran/, 'nur im eigenen Zug');
});

test('Handeln: unsinnige und unfaire Angebote prallen ab', () => {
  const s = game(3); deals(s, 0, 1, 2, 4); deals(s, 1, 5, 7);
  const bad = (o, re) => assert.throws(() => act(s, 'offer', { to: 1, give: [1], gm: 0, get: [5], rm: 0, ...o }), re);
  bad({ to: 0 }, /diesem Platz/); bad({ to: 7 }, /diesem Platz/); bad({ to: undefined }, /diesem Platz/); bad({ give: [5] }, /Besitzer/); bad({ get: [9] }, /Besitzer/); bad({ give: [1, 1] }, /Ungültig/); bad({ give: [3] }, /Ungültig/); bad({ give: undefined }, /Ungültig/);
  bad({ gm: 5000 }, /So viel Geld/); bad({ rm: 5000 }, /So viel Geld/); bad({ gm: 5, rm: 5 }, /eine Richtung/); bad({ gm: -5 }, /Ungültig/); bad({ get: [], rm: 0 }, /bekommen/); bad({ give: [], gm: 0 }, /etwas geben/); bad({ give: [], get: [], gm: 10 }, /mindestens eine Bude/);
  s.lvl[2] = 1; bad({}, /Lichterketten/); s.lvl[2] = 0; s.out[2] = true; bad({ to: 2, get: [], rm: 10 }, /diesem Platz/); s.out[2] = false;
  s.offers = 0; for (let k = 0; k < MAX_OFFERS; k++) { act(s, 'offer', { to: 1, give: [1], gm: 0, get: [5], rm: 0 }); act(s, 'answer', { id: s.offer.id }, 1); } bad({}, /genug angeboten/);
  s.offers = 0; act(s, 'offer', { to: 1, give: [1], gm: 0, get: [5], rm: 0 });
  for (let k = 0; k < MAX_COUNTER; k++) { const me = s.offer.to; act(s, 'counter', { id: s.offer.id, give: [me ? 5 : 1], gm: k, get: [me ? 1 : 5], rm: 0 }, me); }
  assert.throws(() => act(s, 'counter', { id: s.offer.id, give: [1], gm: 0, get: [5], rm: 0 }, s.offer.to), /gefeilscht/);
});

test('Handeln in der Not: Das Geld aus dem Verkauf begleicht die Schuld', () => {
  const s = game(3); deals(s, 1, 28, 30, 31); s.lvl[31] = 1; deals(s, 0, 23); s.cash[0] = 20;
  goTo(s, 31); assert.equal(s.phase, 'debt'); act(s, 'offer', { to: 2, give: [23], gm: 0, get: [], rm: 400 }); act(s, 'answer', { id: s.offer.id, yes: true }, 2);
  assert.equal(s.phase, 'main'); assert.equal(s.cash[0], 420 - 165); assert.equal(s.own[23], 2);
});

test('Spielzeit: läuft ab, die Runde wird zu Ende gespielt, der Reichste gewinnt', () => {
  const s = game(2, { minutes: 30 }); s.left = 30000;
  assert.throws(() => act(s, 'tick', {}, 0), /Ungültiger Zug/);
  act(s, 'tick', {}, -1, dice(1), 20000); assert.equal(s.left, 10000); assert.equal(s.last, false);
  act(s, 'tick', {}, -1, dice(1), 20000 + 3600000); assert.equal(s.left, 0); assert.equal(s.last, true);
  goTo(s, WIESE); act(s, 'end'); assert.equal(s.phase, 'roll'); assert.equal(s.turn, 1); s.cash[1] = 5000; goTo(s, WIESE); act(s, 'end');
  assert.equal(s.phase, 'over'); assert.equal(s.winner, 1); assert.deepEqual(ranking(s), [1, 0]);
  const t = game(2); act(t, 'tick', {}, -1, dice(1), 3600000); assert.ok(t.left > 44 * 60000, 'war der Spielleiter weg, zählt die Lücke nicht');
  const u = game(2, { end: 'letzter' }); assert.equal(u.left, null); u.round = 30; assert.equal(evening(u), 25); deals(u, 1, 23, 25, 26); u.lvl[23] = 1; assert.equal(rent(u, 23), 150); u.round = 29; assert.equal(rent(u, 23), 120);
});

test('Einstellungen: alles Fremde wird zu etwas Gültigem', () => {
  for (const x of [null, 5, 'x', [], { end: {}, minutes: '45', cash: -1, hat: 'ja', auction: 1, mirror: null, timer: 7, roll: {} }]) { const { roll, ...c } = normalize(x); assert.deepEqual(c, DEFAULTS); assert.equal(roll, 'beides'); }
  assert.deepEqual(problems(normalize({}), 6), []); assert.equal(problems(normalize({}), 7).length, 1);
  assert.deepEqual(chips({}), ['45 Minuten']); assert.ok(chips({ end: 'letzter', hat: true, auction: 'offen', mirror: 'aussetzen', timer: 60, cash: 800 }).length === 6);
  assert.ok(Object.values(CARDS).every((c) => Object.keys(c).length === 1));
});

test('Flüssig und Vermögen passen zusammen', () => {
  const s = game(2); deals(s, 0, 1, 2, 4); s.lvl[1] = 3;
  assert.equal(worth(s, 0), 1100 + 250 + 120); assert.equal(liquid(s, 0), 1100 + 40 + 40 + 45 + 60);
  assert.equal(chainCost(1), 40);
});
