// Stufe „Leicht“: spielt wie Mittel, macht aber absichtlich Fehler (Ansage ±1, ab und zu eine beliebige Karte).
import { SUITS } from '../cards.js';
import { legal } from '../engine.js';
import { hash32, makeRng, randInt } from '../rng.js';
import { mittelAction } from '../bot.js';

const BID_SLIP = 45; // Prozent der Ansagen ±1 daneben
const PLAY_SLIP = 35; // Prozent der Karten zufällig

export function leichtAction(s, seat) {
  const rng = makeRng(hash32(s.seed, s.round, s.actionCount, seat, 0x1ee7));
  const L = legal(s);
  const base = mittelAction(s, seat);
  if (L.phase === 'bid') {
    if (randInt(rng, 100) >= BID_SLIP) return base;
    const dir = randInt(rng, 2) ? 1 : -1;
    for (const d of [dir, -dir]) {
      const n = base.n + d;
      if (n >= 0 && n <= L.bid.max && n !== L.bid.forbidden) return { ...base, n };
    }
    return base;
  }
  if (L.phase === 'play' && L.plays.length > 1) {
    if (randInt(rng, 100) >= PLAY_SLIP) return base;
    const card = L.plays[randInt(rng, L.plays.length)];
    const need = L.needs[card];
    const o = need === 'suit' ? { suit: SUITS[randInt(rng, 4)] } : need === 'mode' ? { mode: randInt(rng, 2) ? 'wiz' : 'narr' } : {};
    return { t: 'play', seat, card, ...o };
  }
  return base;
}
