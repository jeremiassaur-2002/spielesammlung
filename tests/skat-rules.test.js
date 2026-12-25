// Ablauf: Geben, Reizen, Drücken, Ansagen, Stiche, Kontra, Ramsch, Bock, und was jeder Platz sehen darf.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RuleError } from '../src/partie.js';
import { DECK, summe } from '../src/skat/spiel.js';
import { spieler } from '../src/skat/rules.js';
import { normalize } from '../src/skat/config.js';
import { act, cards, deal, dice, legen, moves, rest, rules, stack, table, weiter } from './skat-helpers.js';

const no = (s, a, seat = s.turn, re = /./) => { const t = JSON.stringify(s); assert.throws(() => rules.act(JSON.parse(t), seat, a, dice()), (e) => e instanceof RuleError && re.test(e.message), JSON.stringify(a)); };
const spielt = (s, art, o = {}) => act(s, { t: 'spiel', art, ...o });
// Vorhand hat ein starkes Kreuzspiel, der Skat ist harmlos.
const V = 'kB pB hB kA k10 kK kD pA hA r7'; const M = 'rB k9 k8 p10 pK h10 hK rA r10 r9'; const H = 'k7 pD p9 p8 p7 hD h9 h8 h7 rK'; const S = 'rD r8';

test('Geben: Vorhand sitzt links vom Geber, ab vier Leuten setzt der Geber aus', () => {
  assert.deepEqual(spieler(3, 2), [0, 1, 2]); assert.deepEqual(spieler(4, 3), [0, 1, 2]); assert.deepEqual(spieler(5, 0), [1, 2, 3]);
  for (const n of [3, 4, 5, 16]) {
    const s = table(n); assert.deepEqual(s.act, [0, 1, 2]); assert.equal(s.total, 3 * n);
    assert.deepEqual([...s.hands.flat().filter(Boolean), ...s.skat].sort(), [...DECK].sort());
    assert.deepEqual(s.hands.map((h) => (h ? h.length : 0)), Array.from({ length: n }, (_, i) => (i < 3 ? 10 : 0)));
  }
  // Reihum: Jeder gibt gleich oft
  const s = table(4, { runden: 1 }); const seen = [];
  while (!rules.over(s)) { seen.push(s.dealer); while (s.phase === 'reizen') moves(s, 'passe'); weiter(s, dice(s.game)); }
  assert.deepEqual(seen, [3, 0, 1, 2]); assert.equal(s.phase, 'aus');
});

test('Reizen: Mittelhand reizt Vorhand, Hinterhand den Sieger', () => {
  const s = table(3); assert.equal(s.turn, 1);
  no(s, { t: 'sag', w: 18 }, 0, /nicht dran/); no(s, { t: 'ja' }); no(s, { t: 'sag', w: 19 }); no(s, { t: 'sag', w: 17 }); no(s, { t: 'sag', w: '18' }); no(s, { t: 'sag' });
  moves(s, '18'); assert.equal(s.turn, 0); no(s, { t: 'sag', w: 20 }); moves(s, 'ja'); assert.equal(s.turn, 1);
  no(s, { t: 'sag', w: 18 }); moves(s, '22 passe'); // Vorhand steigt aus
  assert.deepEqual([s.turn, s.reiz.hear], [2, 1]); moves(s, '23 ja passe');
  assert.deepEqual([s.phase, s.solo, s.turn, s.reiz.w], ['skat', 1, 1, 23]);
});

test('Reizen: Sonderfälle', () => {
  const end = (t, n = 3) => { const s = moves(table(n), t); return [s.phase, s.solo, s.reiz.w]; };
  assert.deepEqual(end('passe passe 18'), ['skat', 0, 18], 'Vorhand darf allein für 18');
  assert.deepEqual(end('passe passe 24'), ['skat', 0, 24]);
  assert.deepEqual(end('passe passe passe'), ['ende', null, 0], 'eingepasst');
  assert.deepEqual(end('18 passe passe'), ['skat', 1, 18]); assert.deepEqual(end('18 ja passe passe'), ['skat', 0, 18]);
  assert.deepEqual(end('passe 18 passe'), ['skat', 2, 18]); assert.deepEqual(end('18 passe 20 passe'), ['skat', 2, 20]);
  assert.deepEqual(end('264 ja passe passe'), ['skat', 0, 264]);
  const s = moves(table(3), '264 ja'); no(s, { t: 'sag', w: 288 });
});

test('Eingepasst: niemand bekommt Punkte, der Nächste gibt', () => {
  const s = moves(table(3), 'passe passe passe'); assert.deepEqual(s.res.punkte, [0, 0, 0]); no(s, { t: 'weiter' }, 0);
  weiter(s); assert.deepEqual([s.game, s.dealer, s.phase], [2, 0, 'reizen']);
});

test('Skat aufnehmen, drücken, ansagen', () => {
  const s = moves(deal(3, {}, V, M, H, S), 'passe passe 18'); no(s, { t: 'karte', c: 'kB' }); no(s, { t: 'nimm' }, 1);
  moves(s, 'nimm'); assert.equal(s.hands[0].length, 12); no(s, { t: 'nimm' });
  no(s, { t: 'spiel', art: 'k' }); no(s, { t: 'spiel', art: 'k', weg: ['r7', 'r7'] }); no(s, { t: 'spiel', art: 'k', weg: ['r7', 'rA'] }); no(s, { t: 'spiel', art: 'k', weg: ['r7'] });
  no(s, { t: 'spiel', art: 'k', weg: ['r7', { a: 1 }] }); no(s, { t: 'spiel', art: 'ramsch', weg: ['r7', 'r8'] }); no(s, { t: 'spiel', art: '__proto__', weg: ['r7', 'r8'] });
  for (const x of ['schneider', 'schwarz', 'ouvert']) no(s, { t: 'spiel', art: 'k', weg: ['r7', 'r8'], [x]: true }, 0, /liegen/);
  spielt(s, 'k', { weg: ['r7', 'r8'] }); assert.deepEqual([s.phase, s.turn, s.hands[0].length, s.skat], ['stiche', 0, 10, ['r7', 'r8']]);
  rest(s); assert.equal(s.phase, 'ende'); assert.equal(s.res.solo, 0); assert.equal(s.res.stufen[0].join(), 'mit,3');
});

test('Handspiel: Ansagen schließen einander ein, Null unter dem Gebot geht nicht', () => {
  const hand = (a, bid = '18') => { const s = moves(deal(3, {}, V, M, H, S), 'passe passe ' + bid); act(s, { t: 'spiel', ...a }); return s; };
  assert.deepEqual(hand({ art: 'k', ouvert: true }).sp, { art: 'k', hand: true, ouvert: true, schneider: true, schwarz: true });
  assert.deepEqual(hand({ art: 'grand', schwarz: true }).sp, { art: 'grand', hand: true, ouvert: false, schneider: true, schwarz: true });
  assert.deepEqual(hand({ art: 'null', schwarz: true, ouvert: 'ja' }).sp, { art: 'null', hand: true, ouvert: false, schneider: false, schwarz: false });
  assert.throws(() => hand({ art: 'null' }, '36'), /zählt nur 35/); assert.equal(hand({ art: 'null', ouvert: true }, '36').sp.ouvert, true);
});

test('Stiche: Bedienen wird erzwungen, der Stich geht an den Richtigen', () => {
  const s = moves(deal(3, {}, V, M, H, S), 'passe passe 18 nimm'); spielt(s, 'k', { weg: ['r7', 'r8'] });
  act(s, { t: 'karte', c: 'kB' }); assert.equal(s.turn, 1); no(s, { t: 'karte', c: 'rA' }, 1, /bedienen/); no(s, { t: 'karte', c: 'kB' }, 1); no(s, { t: 'karte', c: ['rB'] }, 1); no(s, { t: 'karte' }, 1);
  act(s, { t: 'karte', c: 'rB' }); act(s, { t: 'karte', c: 'k7' });
  assert.deepEqual([s.phase, s.won, s.pts, s.last.w], ['stich', [1, 0, 0], [4, 0, 0], 0]); assert.equal(s.turn, -1);
  weiter(s); assert.equal(s.turn, 0); legen(s, 'hA hK hD'); assert.deepEqual(s.pts, [22, 0, 0]);
  legen(s, 'rD'); no(s, { t: 'karte', c: 'k8' }); legen(s, 'rA rK'); assert.deepEqual([s.pts, s.turn], [[22, 18, 0], 1]);
});

test('Abrechnung im Spiel: Skat zählt für den Alleinspieler, Punkte kommen dazu', () => {
  const s = moves(deal(3, {}, V, M, H, S), 'passe passe 18'); spielt(s, 'k', { hand: true });
  rest(s); const { res } = s; const g = s.pts[1] + s.pts[2];
  assert.equal(res.augen + g, 120); assert.equal(res.augen, s.pts[0] + 3); assert.equal(s.score[0], res.punkte[0]);
  assert.equal(res.wert, 12 * res.stufen.reduce((a, x) => a + x[1], 0)); assert.deepEqual(res.stufen.slice(0, 3), [['mit', 3], ['spiel', 1], ['hand', 1]]);
});

test('Null endet mit dem ersten Stich des Alleinspielers', () => {
  const s = moves(deal(3, {}, 'h7 h8 h9 p7 p8 p9 k7 k8 r7 rA', 'r8 rK', 'r9'), 'passe passe 18'); spielt(s, 'null');
  legen(s, 'rA r8 r9'); assert.deepEqual([s.phase, s.res.won, s.res.punkte, s.res.stiche], ['ende', false, [-70, 0, 0], 1]);
  const t = moves(deal(3, {}, 'h7 h8 h9 p7 p8 p9 k7 k8 r7 r8', 'rK'), 'passe passe 18'); spielt(t, 'null', { ouvert: true });
  assert.deepEqual(rules.view(t, 1).offen, t.hands[0]); rest(t, (x) => { const l = rules.view(x, x.turn).legal; return l[l.length - 1]; }); assert.equal(t.res.wert, 59);
});

test('Schwarz angesagt endet mit dem ersten verlorenen Stich', () => {
  const s = moves(deal(3, {}, V, M, H, S), 'passe passe 18'); spielt(s, 'k', { schwarz: true });
  legen(s, 'r7 r9 rK'); assert.deepEqual([s.phase, s.res.won, s.res.warum], ['ende', false, 'schwarz']);
  assert.equal(s.res.punkte[0], -2 * 12 * (3 + 1 + 1 + 1 + 1 + 1 + 1));
});

test('Kontra und Re: nur zugeschaltet, nur rechtzeitig, nur die Richtigen', () => {
  const start = (cfg) => { const s = moves(deal(3, cfg, V, M, H, S), 'passe passe 18'); return spielt(s, 'k'); };
  const k = (s, seat, t = 'kontra') => act(s, { t, g: s.game }, seat);
  no(start({}), { t: 'kontra', g: 1 }, 1);
  const s = start({ kontra: true }); no(s, { t: 'kontra', g: 1 }, 0); no(s, { t: 're', g: 1 }, 0); no(s, { t: 'kontra', g: 2 }, 1); no(s, { t: 'kontra' }, 1);
  assert.equal(rules.view(s, 1).kann, 'kontra'); legen(s, 'kB'); act(s, { t: 'karte', c: 'rB' }); no(s, { t: 'kontra', g: 1 }, 1, /zu spät/);
  k(s, 2); assert.equal(s.kontra, 1); no(s, { t: 'kontra', g: 1 }, 2); no(s, { t: 're', g: 1 }, 1); assert.equal(rules.view(s, 0).kann, 're');
  act(s, { t: 'karte', c: 'k7' }); weiter(s); k(s, 0, 're'); assert.equal(s.kontra, 2); no(s, { t: 're', g: 1 }, 0);
  rest(s); assert.equal(s.res.mal, 4); assert.equal(Math.abs(s.res.punkte[0]), s.res.wert * (s.res.won ? 4 : 8));
  const t = start({ kontra: true }); k(t, 1); legen(t, 'kB'); no(t, { t: 're', g: 1 }, 0, /nicht/);
});

test('Bock: nach 60 zu 60 zählt eine ganze Runde doppelt', () => {
  const s = table(3, { bock: true, runden: 12 }); s.bock = 0; s.neuBock = 0;
  // 60 zu 60 herbeiführen: Stand kurz vor dem letzten Stich
  Object.assign(s, { solo: 0, phase: 'stiche', sp: { art: 'k', hand: false, ouvert: false, schneider: false, schwarz: false }, reiz: { ...s.reiz, w: 18 }, start: [cards(V), [], []], skat: ['r7', 'r8'], hands: [['p7'], ['p8'], ['p9']], pts: [60, 60, 0], won: [5, 4, 0], lead: 0, turn: 0, hist: [] });
  legen(s, 'p7 p8 p9'); assert.equal(s.res.bock, 'sechzig'); assert.equal(s.res.mal, 1); assert.equal(s.bock, 3);
  for (let i = 0; i < 3; i++) { weiter(s, dice(i)); assert.equal(s.doppelt, true); moves(s, 'passe passe passe'); if (i < 1) assert.equal(s.bock, 3, 'Eingepasstes verbraucht keinen Bock'); }
  weiter(s, stack(V, M, H, S)); while (s.phase === 'reizen') moves(s, s.reiz.am === 'say' && s.turn === s.act[0] ? '18' : 'passe');
  spielt(s, 'k'); rest(s); assert.equal(s.res.doppelt, true); assert.equal(Math.abs(s.res.punkte[s.res.solo]) % (2 * s.res.wert), 0); assert.equal(s.bock, 2);
});

test('Ramsch: nur zugeschaltet, der letzte Stich nimmt den Skat', () => {
  const s = moves(table(4, { ramsch: true }), 'passe passe passe'); assert.deepEqual([s.phase, s.sp.art, s.turn], ['stiche', 'ramsch', 0]);
  rest(s); assert.equal(s.res.pts.reduce((a, b) => a + b), 120); assert.equal(s.res.letzter, s.lead); assert.equal(s.res.punkte[3], 0);
  assert.ok(s.res.verlierer.length ? Math.min(...s.res.punkte) < 0 : Math.max(...s.res.punkte) === 120);
});

test('Sicht: niemand sieht fremde Karten, den Skat oder den Verlauf', () => {
  const cardsIn = (x) => new Set(JSON.stringify(x).match(/"[kphr](?:10|[789BDKA])"/g)?.map((c) => c.slice(1, -1)) || []);
  for (let g = 1; g <= 30; g++) {
    const n = 3 + (g % 3); const s = table(n, { kontra: true, ramsch: g % 2 === 0 }, { seed: g }); const r = dice(g); const played = new Set();
    for (let k = 0; k < 200 && s.phase !== 'ende'; k++) {
      for (let i = -1; i < n; i++) {
        const v = rules.view(s, i < 0 ? null : i); const ok = new Set([...((i >= 0 && s.hands[i]) || []), ...s.trick.map((t) => t[1]), ...(s.last ? s.last.cards.map((t) => t[1]) : [])]);
        if (i >= 0 && i === s.solo && s.weg) for (const c of s.skat) ok.add(c);
        if (v.offen) for (const c of s.hands[s.solo]) ok.add(c);
        for (const c of cardsIn(v)) assert.ok(ok.has(c), `Platz ${i} sieht ${c} in ${s.phase}`);
        assert.equal(v.hist, undefined);
      }
      if (s.phase === 'stich') { weiter(s); continue; }
      if (s.phase === 'reizen') { moves(s, r.chance(0.6) ? 'passe' : s.reiz.am === 'hear' ? 'ja' : String([18, 20, 22, 23, 24, 27, 30, 33].find((x) => x > s.reiz.w) || 264)); continue; }
      if (s.phase === 'skat') { if (r.chance(0.5)) moves(s, 'nimm'); else spielt(s, 'grand', { ouvert: r.chance(0.3) }); continue; }
      if (s.phase === 'druecken') { spielt(s, 'k', { weg: s.hands[s.solo].slice(0, 2) }); continue; }
      const c = r.pick(rules.view(s, s.turn).legal); played.add(c); act(s, { t: 'karte', c });
    }
    assert.equal(s.phase, 'ende');
  }
});

test('Wer aussetzt oder zuschaut, kann nichts tun', () => {
  const s = table(4, { kontra: true }); for (const a of [{ t: 'sag', w: 18 }, { t: 'passe' }, { t: 'nimm' }, { t: 'karte', c: 'kB' }, { t: 'kontra', g: 1 }, { t: 'weiter' }, { t: 'bereit', g: 1 }, { t: 'gibtsnicht' }]) no(s, a, 3);
  assert.equal(rules.view(s, 3).mine, null); assert.equal(rules.view(s, null).mine, null);
});

test('Augen mitzählen aus: Die Zahlen verlassen das Handy des Spielleiters nicht', () => {
  const s = moves(deal(3, { augen: false }, V, M, H, S), 'passe passe 18'); spielt(s, 'k'); legen(s, 'kB rB k7'); assert.equal(rules.view(s, 1).pts, null);
  assert.equal(JSON.stringify(rules.view(s, 1)).includes('"pts":['), false);
});

test('Weiter geht es, sobald alle Menschen bereit sind', () => {
  const s = moves(table(3), 'passe passe passe'); const ms = () => rules.auto(s).ms; const a = ms();
  act(s, { t: 'bereit', g: 1 }, 0); assert.ok(ms() >= 2000 && ms() <= a + 1000); act(s, { t: 'bereit', g: 1 }, 1); act(s, { t: 'bereit', g: 1 }, 2); assert.ok(ms() < 500); no(s, { t: 'bereit', g: 2 }, 0);
});

test('Einstellungen: Unsinn fällt auf den Vorschlag zurück', () => {
  const d = normalize(); assert.deepEqual(d, { blatt: 'franz', runden: 3, zaehl: 'einfach', hilfe: true, augen: true, ramsch: false, kontra: false, bock: false, timer: 0 });
  assert.deepEqual(normalize({ blatt: '<b>', runden: 1e9, zaehl: 7, hilfe: 'x', augen: null, ramsch: 'ja', timer: -1, extra: 1 }), d); assert.deepEqual(normalize('x'), d); assert.deepEqual(normalize({ ...d, blatt: 'deutsch', hilfe: false }), { ...d, blatt: 'deutsch', hilfe: false });
});
