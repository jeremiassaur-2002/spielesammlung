import test from 'node:test';
import assert from 'node:assert/strict';
import { slotModel, dealSequence, placeSeats, placeSlots, overlaps } from '../src/ui/seatview.js';

test('slotModel: noch keine Ansage', () => {
  assert.deepEqual(slotModel(null, 0), { kind: 'none', filled: 0, empty: 0, over: 0, label: '–' });
});

test('slotModel: verdeckt angesagt und geheim', () => {
  assert.equal(slotModel(3, 1, { hidden: true }).kind, 'hidden');
  assert.equal(slotModel(3, 1, { hidden: true }).label, 'angesagt');
  assert.deepEqual(slotModel(3, 2, { secret: true }), { kind: 'secret', filled: 2, empty: 0, over: 0, label: '2' });
});

test('slotModel: Ansage 0, mit und ohne Stich', () => {
  assert.deepEqual(slotModel(0, 0), { kind: 'zero', filled: 0, empty: 0, over: 0, label: '0/0' });
  assert.deepEqual(slotModel(0, 2), { kind: 'zero', filled: 0, empty: 0, over: 2, label: '2/0' });
});

test('slotModel: Felder, gefüllt und Überstiche', () => {
  assert.deepEqual(slotModel(4, 2), { kind: 'slots', filled: 2, empty: 2, over: 0, label: '2/4' });
  assert.deepEqual(slotModel(2, 3), { kind: 'slots', filled: 2, empty: 0, over: 1, label: '3/2' });
  assert.deepEqual(slotModel(14, 14), { kind: 'slots', filled: 14, empty: 0, over: 0, label: '14/14' });
});

test('slotModel: ab 15 eine Leiste', () => {
  assert.deepEqual(slotModel(15, 7), { kind: 'bar', filled: 7, empty: 8, over: 0, label: '7/15' });
});

test('dealSequence: reihum ab links vom Geber', () => {
  assert.deepEqual(dealSequence(2, 4, 2), [3, 0, 1, 2, 3, 0, 1, 2]);
  assert.deepEqual(dealSequence(0, 3, 1), [1, 2, 0]);
});

// Felder (px): keine Überlappung untereinander und mit Stichkarten, innerhalb der freien Fläche.
// Stichkarten dürfen sich wie ein echter Stapel leicht überdecken (höchstens 35 % einer Karte).
const SIZES = [
  { name: 'hoch 344x724', portrait: true, W: 344, H: 724, bw: 84, bh: 124, cw: 45, ch: 63, top: 46, bottom: 724 - 12 - 93 - 50 },
  { name: 'hoch 375x600', portrait: true, W: 375, H: 600, bw: 84, bh: 124, cw: 47, ch: 66, top: 46, bottom: 600 - 12 - 100 - 50 },
  { name: 'hoch 412x860', portrait: true, W: 396, H: 844, bw: 84, bh: 124, cw: 50, ch: 70, top: 46, bottom: 844 - 12 - 102 - 50 },
  { name: 'quer 828x374', portrait: false, W: 828, H: 374, bw: 132, bh: 66, cw: 40, ch: 56, top: 40, bottom: 374 - 12 - 76 - 46 },
];
const area = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

for (const S of SIZES) {
  for (let n = 3; n <= 6; n++) {
    test(`Layout ${S.name}, ${n} Personen: Felder frei, Stichkarten lesbar`, () => {
      const seats = placeSeats(n, S.portrait, S.W, S.H, S.bw, S.bh);
      const slots = placeSlots(n, S.portrait, S.W, S.H, S.cw, S.ch, S.bw, S.bh);
      assert.equal(seats.length, n - 1);
      assert.equal(slots.length, n);
      const sb = seats.map((p) => ({ x: p.x - S.bw / 2, y: p.y - S.bh / 2, w: S.bw, h: S.bh }));
      const cb = slots.map((p) => ({ x: p.x - S.cw / 2, y: p.y - S.ch / 2, w: S.cw, h: S.ch }));
      for (const b of sb) {
        assert.ok(b.x >= 0 && b.x + b.w <= S.W, 'Feld innerhalb der Breite');
        assert.ok(b.y >= S.top && b.y + b.h <= S.bottom, `Feld zwischen Kopfzeile und Hand (${Math.round(b.y)}..${Math.round(b.y + b.h)})`);
      }
      for (let i = 0; i < sb.length; i++) {
        for (let j = i + 1; j < sb.length; j++) assert.equal(overlaps(sb[i], sb[j]), false, `Felder ${i}/${j} überlappen`);
        for (let j = 0; j < cb.length; j++) assert.equal(overlaps(sb[i], cb[j]), false, `Feld ${i} überdeckt Stichkarte ${j}`);
      }
      for (let i = 0; i < cb.length; i++) for (let j = i + 1; j < cb.length; j++) {
        assert.ok(area(cb[i], cb[j]) <= 0.35 * S.cw * S.ch, `Stichkarten ${i}/${j} überdecken sich zu stark`);
      }
      for (const b of cb) assert.ok(b.y >= S.top && b.y + b.h <= S.bottom + 8, 'Stichkarte zwischen Kopfzeile und eigener Leiste');
    });
  }
}
