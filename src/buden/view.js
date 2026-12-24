// Budenbesitzer: Was ein Platz wissen darf. Nur das hier verlässt das Gerät des Spielleiters.
// Verdeckt sind der Stapel der Durchsagen und fremde Gebote. Die Lose mischt erst der Zug, der eines zieht.
const PUBLIC = ['v', 'cfg', 'n', 'phase', 'turn', 'first', 'round', 'moves', 'cash', 'pos', 'out', 'back', 'skip', 'tickets', 'vouchers', 'own', 'lvl', 'pawn', 'dice', 'again', 'card', 'effect', 'hat', 'debt', 'due', 'offer', 'offers', 'last', 'winner', 'stat', 'ev'];

export function viewFor(s, seat, now = s.at) {
  const v = {};
  for (const k of PUBLIC) v[k] = s[k];
  v.me = seat;
  v.players = s.players.map((p) => ({ name: p.name, bot: p.bot }));
  const a = s.auction;
  v.auction = !a ? null : a.open ? a : { f: a.f, open: false, done: a.bids.map((b) => b !== null), mine: seat === null ? null : a.bids[seat] };
  v.left = s.left === null ? null : Math.max(0, s.left - Math.max(0, Math.min(45000, now - s.at)));
  return v;
}
