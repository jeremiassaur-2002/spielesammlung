// Was ein Platz über die Runde wissen darf: eigene Hand, alles Offene, das öffentliche Rundenprotokoll.
// Fremde Hände, der verdeckte Stapel und geheime Ansagen werden nie gelesen.
import { SUITS, BASE_DECK, cardInfo, deckFor } from '../cards.js';

const PILE = (i) => [...Array.from({ length: 13 }, (_, k) => SUITS[i] + (k + 1)), 'Z' + (i + 1), 'N' + (i + 1)];

// Alle Karten, die in dieser Runde im Spiel sein können (Reihenfolge fest, damit alles deterministisch bleibt).
function roundPool(s) {
  if (s.opts.variant === 'einfarbig') return [0, 1, 2, 3].flatMap(PILE);
  if (s.opts.variant === 'maximus') return BASE_DECK.slice();
  return deckFor(s.opts.edition, s.opts.house);
}

export function visibleCards(s) {
  return new Set([
    ...s.taken.flat(), ...s.voidPile, ...s.aside, ...(s.trumpCard ? [s.trumpCard] : []),
    ...(s.trick ? s.trick.plays.map((p) => p.card) : []), ...(s.done ? s.done.cards : []),
  ]);
}

// Angespielte Farbe vor Position i eines Protokoll-Stichs ([seat, card, effK, effSuit]).
function leadBefore(plays, i) {
  for (let j = 0; j < i; j++) {
    const k = plays[j][2];
    if (k === 'wiz' || k === 'dra') return null;
    if (k === 'num') return plays[j][3];
  }
  return null;
}

export function knowledge(s, me) {
  const n = s.players.length;
  const one = s.opts.variant === 'einfarbig';
  const own = s.blind ? [] : s.hands[me].slice();
  const voids = Array.from({ length: n }, () => new Set());
  const known = new Map();
  const note = (entries) => {
    for (const e of entries) {
      if (e.t === 'pass') { known.clear(); for (const v of voids) v.clear(); continue; }
      if (e.t === 'wer') { if (e.card) known.set(e.card, e.seat); continue; }
      if (e.t === 'hexe') { known.set(e.take, e.seat); known.delete(e.give); voids[e.seat].clear(); continue; }
      if (e.t !== 'trick') continue;
      e.plays.forEach(([seat, card], i) => {
        known.delete(card);
        if (one) return;
        const lead = leadBefore(e.plays, i);
        const info = cardInfo(card);
        if (lead && info.type === 'num' && info.suit !== lead) voids[seat].add(lead);
      });
    }
  };
  note(s.rlog || []);
  // Laufender Stich zählt mit (dieselbe Regel wie im Protokoll).
  if (s.trick && s.trick.plays.length) {
    note([{ t: 'trick', plays: s.trick.plays.map((p) => [p.seat, p.card, p.eff ? p.eff.k : null, p.eff ? p.eff.suit || null : null]) }]);
  }
  if (s.blind) for (let p = 0; p < n; p++) if (p !== me) for (const c of s.hands[p]) known.set(c, p);
  for (const [c, seat] of known) if (seat === me) known.delete(c);

  const vis = visibleCards(s);
  const mine = new Set(own);
  const unseen = roundPool(s).filter((c) => !vis.has(c) && !mine.has(c) && !known.has(c));
  // Der Werwolf liegt beim Spielen nie in einer Hand (beim Geben wird er gegen die Trumpfkarte getauscht).
  const handPool = unseen.filter((c) => c !== 'WER');
  const pools = Array.from({ length: n }, (_, p) => {
    if (p === me) return [];
    if (!one) return handPool;
    const pile = new Set(PILE(p));
    return handPool.filter((c) => pile.has(c));
  });
  return {
    me, n, own, pools, voids, known, unseen, shared: !one,
    sizes: s.hands.map((h) => h.length),
    deckSize: s.deck.length,
  };
}
