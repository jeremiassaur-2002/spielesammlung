// Was ein Platz sehen darf. Nur das hier verlässt das Handy des Spielleiters: die eigene Hand, sonst nur
// Kartenzahlen, die offene Ablage, Ereignisse ohne fremde Karten und bei Flip die gerade unbenutzte Seite der anderen.
import { face, otherFace, topOf, legalFor, waiting, partner } from './engine.js';
import { levelKind } from './bots.js';

// Dass ein Computer die Karten kennt, erfährt am Tisch niemand.
const publicLevel = (l) => (levelKind(l) === 'alle' ? null : l);

const HAND_EVENTS = new Set(['draw', 'give']);

export function eventsFor(s, seat, since = 0) {
  return s.ev.filter((e) => e.i > since).map((e) => {
    if (!HAND_EVENTS.has(e.e)) return e;
    const { ids, ...rest } = e;
    const mine = e.e === 'draw' ? e.seat === seat : e.seat === seat || e.to === seat;
    return mine && seat !== null && ids ? { ...rest, fs: ids.map((id) => face(s, id)) } : rest;
  });
}

const cardFor = (s, id) => {
  const c = { id, f: face(s, id) };
  if (s.dark) c.o = otherFace(s, id);
  if (s.mark && s.mark[id]) c.m = 1;
  return c;
};

// Flip: Wer gegenübersitzt, sieht die unbenutzte Seite. Sortiert, damit niemand erkennt, welche Karte welche ist.
const backsOf = (s, i) => s.hands[i].map((id) => otherFace(s, id)).sort();

export function viewFor(s, seat) {
  const has = Number.isInteger(seat) && seat >= 0 && seat < s.n;
  const disc = s.disc[s.disc.length - 1];
  const v = {
    seq: s.seq, cfg: s.cfg, me: has ? seat : null, n: s.n, round: s.round, dealer: s.dealer,
    players: s.players.map((p, i) => ({ name: p.name, bot: p.bot, ...(p.bot ? { lvl: publicLevel(p.lvl) } : {}), count: s.hands[i].length, out: s.out[i], score: s.scores[i], wins: s.wins[i], ...(s.dark && i !== seat ? { backs: backsOf(s, i) } : {}) })),
    side: s.side, dir: s.dir, turn: s.turn, phase: s.phase, color: s.color, top: topOf(s), hidden: !!disc.as && s.phase !== 'claim', pile: s.pile.length,
    waiting: waiting(s),
    pending: s.pending ? { kind: s.pending.kind, n: s.pending.n, from: s.pending.from, color: s.pending.color } : null,
    press: s.press ? { by: s.press.by, to: s.press.to, left: s.press.left } : null,
    claim: s.claim ? { seat: s.claim.seat, f: s.claim.f, color: s.claim.color, target: s.claim.target } : null,
    lc: s.lc ? { by: s.lc.by, color: s.lc.color, placed: Object.keys(s.lc.cards).map(Number) } : null,
    team: s.team ? { from: s.team.from } : null,
    open: s.open,
    hand: has ? s.hands[seat].map((id) => cardFor(s, id)) : [],
    legal: has ? legalFor(s, seat) : null,
    winners: s.winners, final: s.final, history: s.history,
    ev: eventsFor(s, has ? seat : null, Math.max(0, s.evn - 24)),
  };
  if (s.cfg.variant === 'teams' && has) v.partner = partner(s, seat);
  if (has && v.legal && v.legal.plays.includes(s.drawn)) v.drawn = s.drawn;
  else if (has && s.phase === 'drawn' && s.turn === seat) v.drawn = s.drawn;
  return v;
}
