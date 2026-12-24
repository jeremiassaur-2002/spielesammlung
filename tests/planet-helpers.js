// Hilfen für die Tests von Planetensiedler.
import { createGame, applyAction } from '../src/planet/engine.js';
import { graph } from '../src/planet/planet.js';
import { startSpots, roadSpots, domeSpots, stationSpots, stormSpots, victims, ownCells, sum, rate, freeSpot } from '../src/planet/rules.js';

export const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
export const game = (n = 3, cfg = {}, seed = 1) => createGame({ seed: [seed, 2, 3, 4], players: people(n), cfg });
export const act = (s, t, o = {}, seat = s.turn) => applyAction(s, { t, seat, ...o });

// Spielt den Aufbau zu Ende
export function ready(n = 3, cfg = {}, seed = 1) {
  let s = game(n, cfg, seed);
  while (s.phase === 'setup') { const node = startSpots(s)[0]; s = act(s, 'start', { node, edge: graph(s.b).nodeEdges[node].find((e) => s.road[e] < 0) }); }
  return s;
}
// Partie direkt in der Bauphase, mit vollen Lagern
export function main(n = 3, cfg = {}, seed = 1, full = 9) {
  const s = ready(n, cfg, seed);
  s.phase = 'main'; s.dice = [3, 3];
  s.res = s.res.map(() => [full, full, full, full, full]);
  return s;
}
// Alle Züge, die ein Platz gerade machen könnte (Angebote und Mengen nur beispielhaft)
export function options(s, r) {
  const seat = s.phase === 'drop' ? Number(Object.keys(s.drop)[0]) : s.turn;
  const out = []; const hand = s.res[seat]; const add = (t, o = {}) => out.push({ t, seat, ...o });
  const has = (c) => c.every((x, i) => hand[i] >= x);
  if (s.phase === 'setup') { const k = r(startSpots(s)); add('start', { node: k, edge: r(graph(s.b).nodeEdges[k].filter((e) => s.road[e] < 0)) }); }
  if (s.phase === 'roll') add('roll');
  if (s.phase === 'drop') { const h = hand.slice(); const res = [0, 0, 0, 0, 0]; for (let k = 0; k < s.drop[seat]; k++) { const i = r([0, 1, 2, 3, 4].filter((x) => h[x])); h[i]--; res[i]++; } add('drop', { res }); }
  if (s.phase === 'storm') { const cell = r(stormSpots(s)); const v = victims(s, cell, seat); add('storm', { cell, ...(v.length ? { from: r(v) } : {}) }); }
  if ((s.phase === 'main' || s.phase === 'roll') && !s.played) for (const c of new Set(s.cards[seat])) {
    if (c === 'wind') add('card', { card: c, cell: r(stormSpots(s)) });
    if (c === 'nacht' && ownCells(s, seat).length) add('card', { card: c, cell: r(ownCells(s, seat)) });
    if (c === 'bohrer' && roadSpots(s, seat).length) add('card', { card: c, edge: r(roadSpots(s, seat)) });
    if (c === 'kiste' && hand.includes(0)) { const res = [0, 0, 0, 0, 0]; hand.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0).slice(0, 2).forEach((i) => { res[i] = 1; }); add('card', { card: c, res }); }
    if (s.phase === 'main' && c === 'funk') add('card', { card: c });
    if (s.phase === 'main' && c === 'kapsel' && has([1, 1, 1, 0, 1])) { const f = s.b.nodes.map((_, k) => k).filter((k) => freeSpot(s, k)); if (f.length) add('card', { card: c, node: r(f) }); }
  }
  if (s.phase !== 'main') return out;
  add('end');
  if (has([0, 0, 1, 1, 0]) && roadSpots(s, seat).length) add('road', { edge: r(roadSpots(s, seat)) });
  if (has([1, 1, 1, 0, 1]) && domeSpots(s, seat).length) { add('dome', { node: r(domeSpots(s, seat)) }); add('dome', { node: r(domeSpots(s, seat)) }); }
  if (has([1, 1, 0, 2, 1]) && stationSpots(s, seat).length) { add('station', { node: r(stationSpots(s, seat)) }); add('station', { node: r(stationSpots(s, seat)) }); }
  const three = hand.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  if (three.length >= 3 && s.deck.length + s.used.length) { const res = [0, 0, 0, 0, 0]; three.slice(0, 3).forEach((i) => { res[i] = 1; }); add('dig', { res }); }
  const g = hand.findIndex((x) => x >= rate(s, seat)); if (g >= 0) add('bank', { give: g, want: (g + 1) % 5 });
  if (sum(hand) && s.offers < 12 && !s.offer) { const i = r(three); const give = [0, 0, 0, 0, 0]; const want = [0, 0, 0, 0, 0]; give[i] = 1; want[(i + 2) % 5] = 1; add('offer', { give, want }); }
  if (s.offer) {
    add('cancel', { id: s.offer.id });
    for (let i = 0; i < s.n; i++) if (i !== s.turn && s.offer.answers[i] === undefined) out.push({ t: 'answer', seat: i, id: s.offer.id, yes: s.offer.want.every((x, k) => s.res[i][k] >= x) });
    for (const [k, a] of Object.entries(s.offer.answers)) if (a === 1) add('deal', { id: s.offer.id, who: Number(k) });
  }
  return out;
}
