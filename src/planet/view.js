// Planetensiedler: Was ein Platz wissen darf. Nur das hier verlässt das Gerät des Spielleiters.
// seat = null: Zuschauer. Verdeckt sind fremde Rohstoffe (nur die Anzahl ist zu sehen), fremde Fundkarten, der Stapel und der Zufall.
import { sum } from './rules.js';

const PUBLIC = ['v', 'cfg', 'n', 'seq', 'b', 'own', 'lvl', 'road', 'storm', 'ship', 'goals', 'stat', 'first', 'turn', 'round', 'placed', 'phase', 'dice', 'drop', 'offer', 'offers', 'played', 'funk', 'shipped', 'rolls', 'winner'];

export function viewFor(s, seat) {
  const over = s.phase === 'over';
  const mine = (i) => i === seat || over;
  const v = {};
  for (const k of PUBLIC) v[k] = s[k];
  v.me = seat;
  v.players = s.players.map((p) => ({ name: p.name, bot: p.bot }));
  v.count = s.res.map(sum);
  v.res = s.res.map((r, i) => (mine(i) ? r.slice() : null));
  v.hands = s.cards.map((c) => c.length);
  v.cards = s.cards.map((c, i) => (mine(i) ? c.slice() : null));
  v.pile = s.deck.length + s.used.length;
  v.ev = s.ev.map((e) => eventFor(e, seat));
  return v;
}

// Beim Klauen und Graben sehen nur die Beteiligten, was es war.
function eventFor(e, seat) {
  if (e.e === 'steal' && e.seat !== seat && e.from !== seat) { const { r, ...x } = e; return x; }
  if (e.e === 'dig' && e.seat !== seat) { const { card, ...x } = e; return x; }
  return e;
}
