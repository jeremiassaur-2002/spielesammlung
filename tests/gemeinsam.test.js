// Namensdatei, Spieleliste, Startbildschirm, Tisch, Karten und Würfeln.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { NAMEN } from '../src/namen.js';
import { nameOf, pickName } from '../src/names.js';
import { GAMES, HOME_ORDER, GROUPS } from '../src/games.js';
import { rowsFor, fitFont, homeHTML } from '../src/ui/home.js';
import { ART } from '../src/ui/homeart.js';
import { seatPoints, seatBox } from '../src/ui/tisch.js';
import { fanLayout, cardSVG } from '../src/ui/karten.js';
import { makeDeck, isCard, sortHand, deckFor, valueOf } from '../src/deck.js';
import { ShakeMeter, normalizeRoll, askRoll } from '../src/ui/dice.js';
import { swapped } from '../src/seating.js';

test('Namensdatei: jedes Spiel hat einen Namen, eine Gruppe und ein Bild; kaputte Einträge fallen auf die Kennung zurück', () => {
  for (const id of HOME_ORDER) {
    assert.equal(GAMES[id].name, NAMEN[id], id);
    assert.ok(GROUPS.some((g) => g.id === GAMES[id].group), id);
    assert.equal(ART[id].length, 4, id);
  }
  assert.deepEqual(Object.keys(NAMEN).filter((k) => k !== 'app').sort(), [...HOME_ORDER].sort());
  assert.equal(pickName({}, 'durak'), 'Durak');
  assert.equal(pickName({ durak: '  ' }, 'durak'), 'Durak');
  assert.equal(pickName({ durak: 7 }, 'durak'), 'Durak');
  assert.equal(pickName({ durak: "Kan't" }, 'durak'), "Kan't");
});

// Ausgenommen sind Namen, die im Spiel auch als gewöhnliches Wort vorkommen.
test('Namen stehen nur in der Namensdatei', () => {
  const files = readdirSync('src', { recursive: true }).map(String).filter((f) => f.endsWith('.js') && f !== 'namen.js');
  for (const f of files) {
    const code = readFileSync('src/' + f, 'utf8').split('\n').filter((l) => !l.includes('Eigil Nikolajsen')) /* Quellenangabe */.map((l) => l.replace(/^\s*\/\/.*$|\s\/\/ .*$/, '')).join('\n');
    for (const [id, n] of Object.entries(NAMEN)) if (n.length > 4 && !['Mühle', 'Poker', 'Schach', 'Werwolf'].includes(n)) assert.ok(!new RegExp(`(^|[^\\wäöüß/-])${n}($|[^\\wäöüß/])`).test(code), `${f} enthält „${n}“ fest, bitte nameOf('${id}') nehmen`);
  }
});

test('Startbildschirm: alle Kacheln auf einen Blick, auf jedem Schirm groß genug', () => {
  for (const [W, H] of [[320, 534], [360, 606], [390, 778], [430, 898], [844, 356], [1280, 686]]) {
    const rows = rowsFor(HOME_ORDER.length, W, H);
    assert.equal(rows.reduce((a, b) => a + b), HOME_ORDER.length);
    const k = Math.max(...rows);
    assert.ok(W / k >= 78, `${W}: ${W / k} breit`);
    assert.ok(H / rows.length >= 58, `${H}: ${H / rows.length} hoch`);
  }
  assert.ok(fitFont('Ländereroberer', 97) <= 12);
  const h = homeHTML();
  for (const id of HOME_ORDER) assert.equal(h.split(`data-game="${id}"`).length, 3);
});

test('Spieltisch: von 2 bis 16 Plätzen überdeckt sich nichts und alles bleibt im Bild', () => {
  for (const [W, H] of [[340, 380], [390, 500], [430, 560], [800, 330], [1100, 560]]) for (let o = 1; o <= 15; o++) for (const showMe of [false, true]) {
    const b = seatBox(o, W, H); const p = seatPoints(o, W, H, showMe);
    if (showMe) p.push({ x: W / 2, y: H - b.h / 2 - 1 });
    for (const a of p) assert.ok(a.x - b.w / 2 >= 0 && a.x + b.w / 2 <= W && a.y - b.h / 2 >= 0 && a.y + b.h / 2 <= H, `${W}x${H} ${o}`);
    for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(p[i].x - p[j].x) >= b.w - 3 || Math.abs(p[i].y - p[j].y) >= b.h - 3, `${W}x${H}, ${o} Mitspieler${showMe ? ' + ich' : ''}: ${i} und ${j}`);
    if (o > 1) assert.ok(p[0].x < W / 2 && p[o - 1].x > W / 2, 'im Uhrzeigersinn ab links');
  }
});

test('Kartendeck: Größen, Sortierung, Bilder und Fächer', () => {
  for (const n of [24, 32, 36, 52]) { const d = makeDeck(n); assert.equal(new Set(d).size, n); assert.ok(d.every(isCard)); }
  assert.equal(makeDeck(52, { jokers: 2 }).length, 54);
  assert.equal(deckFor(4), 32); assert.equal(deckFor(5), 52);
  for (const c of makeDeck(52, { jokers: 2 })) assert.match(cardSVG(c), /^<svg.*<\/svg>$/);
  assert.ok(!isCard('h11') && !isCard('<b>') && !isCard(null));
  assert.deepEqual(sortHand(['hA', 'k7', 'h7', 'pK'], { trump: 'h' }), ['pK', 'k7', 'h7', 'hA']);
  assert.ok(valueOf('kA') > valueOf('kK'));
  for (const W of [320, 390, 800]) for (let n = 1; n <= 40; n++) { const L = fanLayout(n, W); assert.equal(L.at.length, n); for (const p of L.at) assert.ok(p.x >= 0 && p.x + L.cw <= W + 0.1, `${n} Karten bei ${W}`); }
});

test('Schütteln wird erkannt, Gehen und Hinlegen nicht', () => {
  const run = (f, ms = 1500) => { const m = new ShakeMeter(); for (let t = 0; t < ms; t += 16) if (m.feed({ x: f(t), y: 0, z: 9.8 }, t)) return true; return false; };
  assert.equal(run((t) => 22 * Math.sin(t / 45)), true);
  assert.equal(run((t) => 3 * Math.sin(t / 250), 6000), false);
  assert.equal(run((t) => (t > 300 && t < 340 ? 25 : 0)), false);
  assert.equal(run(() => NaN), false);
});

test('Ohne Bewegungssensor gibt es auch bei „nur schütteln“ den Knopf', () => {
  assert.equal(normalizeRoll('quatsch'), 'beides');
  let n = 0; const btn = { addEventListener: (_, f) => { btn.f = f; } };
  const el = { innerHTML: '', classList: { add() {}, remove() {} }, querySelector: (q) => (q === '[data-roll-now]' && el.innerHTML.includes('data-roll-now') ? btn : null) };
  askRoll(el, { mode: 'schuetteln', onRoll: () => { n++; } });
  btn.f(); btn.f();
  assert.equal(n, 1);
});

test('Plätze tauschen', () => { assert.deepEqual(swapped(['a', 'b', 'c'], 'c', 'a'), ['c', 'b', 'a']); assert.deepEqual(swapped(['a'], 'a', 'x'), ['a']); });

test('Schütteln: gefragt wird nur, wenn das Gerät ohne Erlaubnis schweigt', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const phone = async (n, answer) => {
    const heard = new Set();
    const ev = { requestPermission: async () => answer };
    globalThis.window = { DeviceMotionEvent: answer ? ev : {}, isSecureContext: true, navigator: { maxTouchPoints: 5 }, addEventListener: (_, f) => heard.add(f), removeEventListener: (_, f) => heard.delete(f) };
    return { dice: await import(`../src/ui/dice.js?handy=${n}`), move: (x) => { for (const f of heard) f({ accelerationIncludingGravity: { x, y: 0, z: 9.8 } }); } };
  };
  try {
    // Android mit der neuen Frage, Werte kommen trotzdem von selbst
    const a = await phone('android', 'prompt'); let shaken = 0; let none = 0;
    a.dice.onShake(() => { shaken++; }, () => { none++; });
    for (const x of [0, 30, -30, 30, -30]) a.move(x);
    t.mock.timers.tick(1500);
    assert.deepEqual([shaken > 0, none, a.dice.needsPermission()], [true, 0, false]);
    // iPhone: schweigt bis zur Erlaubnis
    const i = await phone('iphone', 'granted'); none = 0; shaken = 0;
    assert.equal(i.dice.needsPermission(), false);
    i.dice.onShake(() => {}, () => { none++; })();
    i.dice.onShake(() => {}, () => { none++; });
    t.mock.timers.tick(1500);
    assert.deepEqual([none, i.dice.needsPermission()], [1, true]);
    assert.equal(await i.dice.askPermission(), true);
    i.dice.onShake(() => { shaken++; });
    for (const x of [0, 30, -30, 30, -30]) i.move(x);
    assert.ok(shaken > 0);
    // Ohne Sensor und ohne Frage bleibt der Knopf
    const k = await phone('ohne', null); none = 0;
    k.dice.onShake(() => {}, () => { none++; });
    t.mock.timers.tick(1500);
    assert.deepEqual([none, k.dice.needsPermission(), await k.dice.askPermission()], [1, false, false]);
  } finally { delete globalThis.window; }
});
