// Planetensiedler: Was darf man, was kostet es, wie steht es? Alles hier rechnet mit dem vollen Spielstand genauso wie
// mit der eigenen Sicht (view.js). So zeigen Tisch und Computerspieler genau das an, was der Spielleiter später prüft.
import { graph } from './planet.js';

// Reihenfolge überall: Eis, Algen, Sand, Erz, Kristall
export const COST = { road: [0, 0, 1, 1, 0], dome: [1, 1, 1, 0, 1], station: [1, 1, 0, 2, 1] };
export const DIG = 3; // eine Grabung kostet drei verschiedene Rohstoffe nach Wahl
export const BANK = 4;
export const SHIP = 2;
export const GOAL_POINTS = 2;

// Fundkarten: Anzahl auf dem normalen und dem großen Planeten
export const CARDS = { wind: [5, 7], nacht: [4, 6], kapsel: [3, 4], funk: [3, 4], hilfe: [3, 4], kiste: [3, 5], bohrer: [3, 5], fossil: [5, 7] };

// Meilensteine: Wer es zuerst schafft, behält die Punkte.
export const GOALS = {
  netz: { need: 8 }, // zusammenhängende Tunnel
  alle: { need: 5 }, // Landschaften, an denen man gebaut hat
  stadt: { need: 3 }, // Stationen
  orte: { need: 6 }, // Kuppeln und Stationen
  funde: { need: 4 }, // Grabungen
  fracht: { need: 3 }, // Züge mit Frachter-Tausch
  pech: { need: 4 }, // so oft vom Sturm beklaut
};
export const FIXED_GOALS = ['netz', 'alle', 'funde'];

export const sum = (a) => a[0] + a[1] + a[2] + a[3] + a[4];
export const covers = (have, cost) => cost.every((c, i) => have[i] >= c);
export const isPack = (a) => Array.isArray(a) && a.length === 5 && a.every((x) => Number.isInteger(x) && x >= 0 && x <= 99);
export const isDig = (a) => isPack(a) && sum(a) === DIG && a.every((x) => x <= 1);

export const total = (x, i) => (x.res[i] ? sum(x.res[i]) : x.count[i]);
export function buildings(x, i) {
  let domes = 0; let stations = 0;
  x.own.forEach((o, k) => { if (o === i) { if (x.lvl[k] === 2) stations++; else domes++; } });
  return { domes, stations };
}
// Offene Punkte. Fossilien kommen erst am Ende dazu, außer man fragt nach dem eigenen Platz.
export function points(x, i) {
  const { domes, stations } = buildings(x, i);
  return domes + 2 * stations + x.goals.filter((g) => g.by === i).length * GOAL_POINTS;
}
export const fossils = (x, i) => (x.cards[i] ? x.cards[i].filter((c) => c === 'fossil').length : 0);
export const allPoints = (x, i) => points(x, i) + fossils(x, i);
export function store(x, i) { const { domes, stations } = buildings(x, i); return 4 + domes + 2 * stations; }

// ---------- Bauplätze ----------
export const freeSpot = (x, node) => x.own[node] < 0 && graph(x.b).nodeNodes[node].every((k) => x.own[k] < 0);
const touches = (x, seat, node) => graph(x.b).nodeEdges[node].some((e) => x.road[e] === seat);
export const startSpots = (x) => x.b.nodes.map((_, k) => k).filter((k) => freeSpot(x, k));
export const domeSpots = (x, seat, anywhere = false) => x.b.nodes.map((_, k) => k).filter((k) => freeSpot(x, k) && (anywhere || touches(x, seat, k)));
export const stationSpots = (x, seat) => x.b.nodes.map((_, k) => k).filter((k) => x.own[k] === seat && x.lvl[k] === 1);
export const canRoad = (x, seat, e) => x.road[e] < 0 && x.b.edges[e].some((k) => x.own[k] === seat || touches(x, seat, k));
export const roadSpots = (x, seat) => x.b.edges.map((_, e) => e).filter((e) => canRoad(x, seat, e));

// ---------- Sturm ----------
// Der Sturm muss weiterziehen, wohin ist frei.
export const stormSpots = (x) => x.b.cells.map((_, c) => c).filter((c) => c !== x.storm);
// Wer an einem Feld gebaut hat, je Platz die Ausbeute
export function yieldAt(x, cell) {
  const out = Array(x.n).fill(0);
  for (const k of x.b.cells[cell].n) if (x.own[k] >= 0) out[x.own[k]] += x.lvl[k];
  return out;
}
export const victims = (x, cell, seat) => yieldAt(x, cell).map((y, i) => (y && i !== seat && total(x, i) ? i : -1)).filter((i) => i >= 0);
export const ownCells = (x, seat) => x.b.cells.map((_, c) => c).filter((c) => c !== x.b.pole && c !== x.storm && yieldAt(x, c)[seat]);

// ---------- Tauschen ----------
// Der Frachter bedient jeden, der an seinem Feld eine Kuppel, eine Station oder einen Tunnel hat.
export function atShip(x, seat) {
  const c = x.b.rim[x.ship];
  return x.b.cells[c].n.some((k) => x.own[k] === seat || touches(x, seat, k));
}
export const rate = (x, seat) => (x.funk && x.turn === seat ? SHIP : atShip(x, seat) ? SHIP : BANK);

// ---------- Meilensteine ----------
export function network(x, seat) {
  const g = graph(x.b); const seen = new Set(); let best = 0;
  x.road.forEach((o, e) => {
    if (o !== seat || seen.has(e)) return;
    let size = 0; const q = [e]; seen.add(e);
    while (q.length) {
      const f = q.pop(); size++;
      for (const k of x.b.edges[f]) for (const h of g.nodeEdges[k]) if (x.road[h] === seat && !seen.has(h)) { seen.add(h); q.push(h); }
    }
    best = Math.max(best, size);
  });
  return best;
}
export function kinds(x, seat) {
  const g = graph(x.b); const out = new Set();
  x.own.forEach((o, k) => { if (o === seat) for (const c of g.nodeCells[k]) if (x.b.cells[c].res >= 0) out.add(x.b.cells[c].res); });
  return out;
}
export function progress(x, seat, id) {
  if (id === 'netz') return network(x, seat);
  if (id === 'alle') return kinds(x, seat).size;
  if (id === 'funde') return x.stat[seat].dug;
  if (id === 'fracht') return x.stat[seat].ship;
  if (id === 'pech') return x.stat[seat].robbed;
  const { domes, stations } = buildings(x, seat);
  return id === 'stadt' ? stations : domes + stations;
}
