// Ländereroberung: Computergegner in allen Stufen und Einstellungen, dazu die Prüfung jeder Sicht unterwegs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { create, act, turn, view } from '../src/laender/engine.js';
import { TASK_IDS } from '../src/laender/auftrag.js';
import { normalize } from '../src/laender/config.js';
import { botAction, least } from '../src/laender/bots.js';
import { looksRight } from '../src/laender/pruefen.js';
import { eventText, lossText, winText, whyText, taskText, taskState, rulesHTML } from '../src/laender/text.js';

const people = (lvls) => lvls.map((lvl, i) => ({ id: 'geheim-' + i, name: 'P' + i, bot: lvl !== 'mensch', lvl }));
// Spielt eine Partie zu Ende. each(s) sieht jeden Zwischenstand.
function play(lvls, cfg, seed, each = () => {}, max = 4000) {
  const rnd = makeDice(makeRng(seed)); const s = create({ players: people(lvls), cfg: normalize(cfg), rnd });
  each(s);
  for (let k = 0; s.phase !== 'ende'; k++) {
    assert.ok(k < max, 'hängt'); const i = turn(s).at(-1); const v = view(s, i); const kept = JSON.stringify(v);
    const a = lvls[i] === 'mensch' ? least(v, rnd) : botAction(v, lvls[i], rnd);
    assert.equal(JSON.stringify(v), kept, 'die Sicht bleibt, wie sie ist'); act(s, i, a, rnd); each(s);
  }
  return s;
}
const CFGS = [{}, { ziel: 'alles', runden: 16 }, { karten: false }, { start: 'zufall', sieg: 'kurz' }, { abwehr: 'selbst' }, { runden: 8, ziel: 'alles', karten: false }];
const TABLES = [['schwer', 'leicht'], ['mittel', 'leicht', 'schwer'], ['leicht', 'leicht', 'mittel', 'mittel'], ['schwer', 'mittel', 'leicht', 'mittel', 'leicht'], ['mittel', 'leicht', 'schwer', 'leicht', 'mittel', 'schwer']];

test('Alle Stufen spielen in allen Einstellungen nur erlaubte Züge, und jede Sicht besteht die Prüfung', () => {
  const phases = new Set(); const events = new Set();
  CFGS.forEach((cfg, c) => TABLES.forEach((lvls, t) => {
    // Bei „Jeder würfelt selbst“ sitzt ein Mensch dabei, sonst käme die Phase nie vor.
    const table = cfg.abwehr ? ['mensch', ...lvls.slice(1)] : lvls; let k = 0; let ev = -1;
    const s = play(table, cfg, 100 * c + t, (x) => {
      phases.add(x.phase); const news = x.ev.filter((e) => e.i > ev); if (news.length) ev = news.at(-1).i;
      for (const e of news) { events.add(e.e); if (e.e === 'karte') events.add(e.card); }
      if (!news.some((e) => e.e !== 'wurf') && k++ % 7) return;
      for (const seat of [k % x.n, null]) {
        const v = JSON.parse(JSON.stringify(view(x, seat))); assert.ok(looksRight(v), `${JSON.stringify(cfg)} ${x.phase} ${JSON.stringify(v.ev.at(-1))}`);
        for (const e of news.map((n) => v.ev.find((q) => q.i === n.i))) for (const line of [eventText(e, v), e.e === 'wurf' ? lossText(e, v) : '']) assert.ok(typeof line === 'string' && !/undefined|null|NaN|\?/.test(line), `${e.e}: ${line}`);
        if (seat !== null && v.cfg.ziel === 'auftrag') assert.ok(taskText(v.task[seat], v.n) && /^\d+ von \d+$/.test(taskState(v, seat)));
      }
    });
    assert.ok(s.winners.length > 0); const v = view(s, 0); assert.ok(winText(v) && whyText(v)); assert.ok(rulesHTML(v).length > 200);
  }));
  assert.deepEqual([...phases].sort(), ['abwehr', 'angriff', 'ende', 'setz', 'start', 'umzug', 'zieh']);
  for (const e of ['neu', 'los', 'zug', 'setzt', 'greift', 'wurf', 'erobert', 'zieht nach', 'umzug', 'raus', 'zieht', 'karte', 'haelt', 'verpasst', 'ende', 'hilfe', 'ueber', 'ballon', 'nebel', 'wind', 'wagen']) assert.ok(events.has(e), 'nie vorgekommen: ' + e);
});

test('Der Notzug geht in jeder Lage', () => {
  for (let seed = 1; seed <= 6; seed++) play(['mittel', 'mensch', 'mensch', 'leicht'], { runden: 12 }, seed);
});

test('Der Computer kennt nur seine Sicht: Fremde Aufträge und Karten ändern seinen Zug nicht', () => {
  const s = create({ players: people(['schwer', 'schwer', 'schwer']), cfg: normalize({ start: 'zufall' }), rnd: makeDice(makeRng(3)) });
  const i = s.turn; const o = (i + 1) % 3; s.hand[o] = ['nebel']; const a = JSON.stringify(botAction(view(s, i), 'schwer', makeDice(makeRng(8))));
  const other = TASK_IDS.find((t) => !s.task.includes(t)); s.task[o] = other; s.hand[o] = ['wind']; s.deck.reverse();
  assert.equal(JSON.stringify(botAction(view(s, i), 'schwer', makeDice(makeRng(8)))), a);
});

test('Höhere Stufen gewinnen öfter', () => {
  const duel = (a, b, games) => { let won = 0; for (let g = 0; g < games; g++) { const first = g % 2; const s = play(first ? [b, a] : [a, b], {}, 500 + g); if (s.winners.includes(first)) won++; } return won / games; };
  assert.ok(duel('mittel', 'leicht', 30) > 0.65); assert.ok(duel('schwer', 'leicht', 24) > 0.65);
});

test('Kennungen der Geräte stehen in keiner Sicht', () => {
  const s = create({ players: people(['mittel', 'mensch']), cfg: normalize({}), rnd: makeDice(makeRng(3)) });
  for (const seat of [0, 1, null]) assert.ok(!JSON.stringify(view(s, seat)).includes('geheim'));
});
