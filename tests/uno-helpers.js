// Zufällige, aber erlaubte Züge für Uno-Tests. r(n) liefert eine Zahl von 0 bis n − 1.
import assert from 'node:assert/strict';
import { legalFor, waiting, inPlay, face, claimsNow, needsTarget, colorsNow } from '../src/uno/engine.js';
import { isWild } from '../src/uno/cards.js';

const pick = (r, a) => a[r(a.length)];

export function randomAction(s, r) {
  if (s.cfg.uno && r(3) === 0) {
    for (let i = 0; i < s.n; i++) {
      const L = legalFor(s, i);
      if (L.uno && r(2)) return { t: 'uno', seat: i };
      if (L.catch !== null && L.catch !== undefined) return { t: 'catch', seat: i };
    }
  }
  if (r(4) === 0) for (let i = 0; i < s.n; i++) { const L = legalFor(s, i); if (L.jump.length) return withExtras(s, { t: 'play', seat: i, card: L.jump[0] }, r); }
  if (s.phase === 'claim' && r(2)) { const o = s.players.map((_, i) => i).filter((i) => i !== s.claim.seat && inPlay(s, i)); return { t: 'doubt', seat: pick(r, o) }; }
  const seat = pick(r, waiting(s));
  const L = legalFor(s, seat);
  const opts = [];
  for (const id of L.plays) opts.push(withExtras(s, { t: 'play', seat, card: id }, r));
  for (const id of L.bluff || []) opts.push(withExtras(s, { t: 'play', seat, card: id, claim: pick(r, claimsNow(s)) }, r));
  if (L.draw && (!opts.length || r(6) === 0)) opts.push({ t: 'draw', seat });
  if (L.pass) opts.push({ t: 'pass', seat });
  if (L.take) opts.push({ t: 'take', seat });
  if (L.doubt) opts.push({ t: 'doubt', seat });
  if (L.believe) opts.push({ t: 'believe', seat });
  if (L.press) opts.push({ t: 'press', seat });
  if (L.color) opts.push({ t: 'color', seat, color: pick(r, colorsNow(s)) });
  if (L.place) opts.push({ t: 'place', seat, card: pick(r, s.hands[seat]) });
  if (L.judge) { opts.push({ t: 'done', seat }); for (const t of L.judge) opts.push({ t: 'accuse', seat, target: t }); }
  if (L.give) opts.push({ t: 'give', seat, cards: s.hands[seat].slice(0, L.give.n) });
  assert.ok(opts.length, `kein Zug möglich: ${s.cfg.variant} ${s.phase}`);
  return pick(r, opts);
}
function withExtras(s, a, r) {
  const f = a.claim || face(s, a.card);
  if (isWild(f)) a.color = pick(r, colorsNow(s));
  if (needsTarget(s, f, s.hands[a.seat].length - 1)) a.target = pick(r, s.players.map((_, i) => i).filter((i) => i !== a.seat && inPlay(s, i)));
  return a;
}
