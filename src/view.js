// Sicht eines Platzes: der Spielstand ohne alles, was dieser Platz nicht wissen darf. Nur das Gerät des Spielleiters
// kennt den ganzen Stand; alle anderen (und seine eigene Anzeige) bekommen diese Sicht.
export const HIDDEN = '?';

const mask = (list) => list.map(() => HIDDEN);

// keepSeed: für Computer auf dem Gerät des Spielleiters (ihr Zufall hängt am Startwert, sie lesen ihn nicht aus).
export function viewFor(s, seat, { keepSeed = false } = {}) {
  const v = { ...s };
  delete v.key;
  if (!keepSeed) v.seed = 0;
  // Hellsehen: alle sehen die Karten der anderen, die eigene erst nach den Ansagen (dann ist nichts mehr zu entscheiden).
  const early = s.phase === 'bid' || s.phase === 'trump' || s.phase === 'deal';
  v.hands = s.hands.map((h, p) => ((s.blind ? p !== seat || !early : p === seat) ? h : mask(h)));
  if (s.kind === 'extreme') return v;
  v.deck = mask(s.deck);
  const secret = s.opts.bid === 'secret';
  const hideBids = (secret && s.phase !== 'over') || (s.opts.bid === 'hidden' && s.phase === 'bid');
  if (hideBids) {
    const own = (list) => list && list.map((b, p) => (p === seat || b === null ? b : HIDDEN));
    v.bids = own(s.bids);
    v.bidsAt = own(s.bidsAt);
  }
  if (secret || hideBids) {
    v.events = s.events.map((e) => {
      if (e.e === 'bid' && e.seat !== seat) return { ...e, n: HIDDEN };
      if (e.e === 'wolke' && e.seat !== seat) return { ...e, bid: HIDDEN };
      if (e.e === 'bidsOpen' && secret) return { ...e, bids: e.bids.map((b, p) => (p === seat ? b : HIDDEN)) };
      return e;
    });
  }
  if (s.pending && s.pending.passes) {
    const mine = s.pending.passes[seat];
    v.pending = { ...s.pending, passes: mine === undefined ? {} : { [seat]: mine } };
  }
  return v;
}

const GROW = ['history', 'rlog', 'played', 'voidPile'];
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

// Unterschied zweier Sichten (spart Datenvolumen): geänderte Felder und Anhänge an wachsende Listen.
export function diffView(a, b) {
  const d = { set: {}, add: {} };
  for (const k of Object.keys(b)) {
    if (same(a[k], b[k])) continue;
    if (GROW.includes(k) && Array.isArray(a[k]) && b[k].length > a[k].length && same(b[k].slice(0, a[k].length), a[k])) d.add[k] = b[k].slice(a[k].length);
    else d.set[k] = b[k];
  }
  return d;
}

export function patchView(a, d) {
  const v = { ...a, ...d.set };
  for (const [k, more] of Object.entries(d.add || {})) v[k] = (a[k] || []).concat(more);
  return v;
}
