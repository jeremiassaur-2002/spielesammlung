// Die geheimen Aufträge, alle selbst ausgedacht. missing sagt, wie viele Gebiete noch zu erobern sind.
import { AREAS, ZONES, LANES, BY_LAND, idOf } from './plan.js';

const ids = (...names) => names.map((n) => idOf[n]);
export const RIVERS = ids('Mississippi', 'Amazonas', 'Donau', 'Nil', 'Euphrat', 'Kongo', 'Wolga', 'Ganges', 'Jangtse', 'Mekong');
export const PEAKS = ids('Rocky Mountains', 'Appalachen', 'Anden', 'Atlas', 'Kilimandscharo', 'Fuji');
export const EQUATOR = ids('Karibik', 'Anden', 'Amazonas', 'Kongo', 'Kilimandscharo', 'Sunda');
export const NORTH = ids('Yukon', 'Hudsonbucht', 'Nordmeer', 'Nordsee', 'Ostsee', 'Wolga', 'Taiga', 'Baikal', 'Beringmeer');
export const SOUTH = ids('Amazonas', 'Anden', 'Pampa', 'Kongo', 'Kalahari', 'Sunda', 'Outback', 'Südsee');
// Landweg: vom Süden Afrikas bis an die Ostküste Asiens
export const CAPE = idOf.Kalahari;
export const EAST = ids('Beringmeer', 'Fuji');

// need: so viele braucht man, je Spielerzahl (2 bis 6)
const have = (own, seat, areas) => { let n = 0; for (const a of areas) if (own[a] === seat) n++; return n; };
const set = (areas, need) => ({ areas, need, count: (own, seat) => have(own, seat, areas) });
export const PAIR = 2; // Weltreise: Gebiete je Zone
export const TASKS = {
  stroeme: set(RIVERS, [8, 8, 7, 6, 5]),
  gipfel: set(PEAKS, [6, 6, 5, 5, 4]),
  aequator: set(EQUATOR, [6, 6, 5, 5, 4]),
  norden: set(NORTH, [9, 9, 8, 8, 7]),
  sueden: set(SOUTH, [8, 8, 7, 7, 7]),
  reise: { need: [8, 6, 5, 4, 4], count: (own, seat) => ZONES.reduce((n, z) => n + (have(own, seat, z.areas) >= PAIR ? 1 : 0), 0) },
  kapitaen: { need: [7, 6, 5, 4, 4], count: (own, seat) => { let n = 0; for (const [a, b] of LANES) if (own[a] === seat && own[b] === seat) n++; return n; } },
  landweg: { need: null },
};
export const TASK_IDS = Object.keys(TASKS);
// Zu fünft und zu sechst ist der Landweg kaum zu schaffen, dann gibt es ihn nicht.
export const tasksFor = (players) => TASK_IDS.filter((t) => t !== 'landweg' || players < 5);
export const needOf = (id, players) => TASKS[id].need[Math.max(0, Math.min(4, players - 2))];

// ---------- Schifflinien: kleinste Zahl fehlender Enden für k Linien ----------
const ENDS = [...new Set(LANES.flat())];
const combos = new Map();
function laneSets(k) {
  if (combos.has(k)) return combos.get(k);
  const bit = LANES.map(([a, b]) => (1 << ENDS.indexOf(a)) | (1 << ENDS.indexOf(b)));
  const out = new Set();
  const go = (i, left, m) => { if (!left) { out.add(m); return; } for (let j = i; j <= bit.length - left; j++) go(j + 1, left - 1, m | bit[j]); };
  go(0, k, 0);
  const uniq = Int32Array.from(out);
  combos.set(k, uniq);
  return uniq;
}
const pop = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
const laneEnds = (own, seat) => { let m = 0; for (let i = 0; i < ENDS.length; i++) if (own[ENDS[i]] === seat) m |= 1 << i; return m; };

// ---------- Landweg: die Kette, der am wenigsten fehlt ----------
// Liefert { miss, path }: wie viele Gebiete noch fremd sind, und alle Gebiete der Kette.
export function chain(own, seat) {
  const N = AREAS.length; const price = (a) => (own[a] === seat ? 0 : 1);
  const cost = new Array(N).fill(99); const len = new Array(N).fill(99); const from = new Array(N).fill(-1); const shut = new Array(N).fill(false);
  cost[CAPE] = price(CAPE); len[CAPE] = 1;
  for (;;) {
    let a = -1;
    for (let i = 0; i < N; i++) if (!shut[i] && cost[i] < 99 && (a < 0 || cost[i] < cost[a] || (cost[i] === cost[a] && len[i] < len[a]))) a = i;
    if (EAST.includes(a)) { const path = []; for (let x = a; x >= 0; x = from[x]) path.unshift(x); return { miss: cost[a], path }; }
    shut[a] = true;
    for (const b of BY_LAND[a]) { const c = cost[a] + price(b); if (!shut[b] && (c < cost[b] || (c === cost[b] && len[a] + 1 < len[b]))) { cost[b] = c; len[b] = len[a] + 1; from[b] = a; } }
  }
}

// ---------- Stand eines Auftrags ----------
// Wie viele Gebiete noch zu erobern sind. 0 heißt geschafft.
// Computer fragen das tausendfach, deshalb merkt sich known die beiden aufwendigen.
const known = new Map();
const recall = (key, f) => { let x = known.get(key); if (x === undefined) { if (known.size > 30000) known.clear(); known.set(key, (x = f())); } return x; };
export function missing(own, seat, id, players) {
  if (id === 'landweg') { let k = 0; for (let a = 0; a < AREAS.length; a++) k = k * 2 + (own[a] === seat ? 1 : 0); return recall(k, () => chain(own, seat).miss); }
  const need = needOf(id, players);
  if (id === 'kapitaen') { const m = laneEnds(own, seat); return recall(-1 - (m * 16 + need), () => { let min = 99; for (const s of laneSets(need)) { const k = pop(s & ~m); if (k < min) { min = k; if (!k) break; } } return min; }); }
  if (id === 'reise') {
    // Die Zonen, denen am wenigsten fehlt
    const gap = ZONES.map((z) => Math.max(0, PAIR - have(own, seat, z.areas))).sort((a, b) => a - b);
    let n = 0; for (let i = 0; i < need; i++) n += gap[i];
    return n;
  }
  return Math.max(0, need - TASKS[id].count(own, seat));
}
// Für die Anzeige: n von of
export function progress(own, seat, id, players) {
  if (id === 'landweg') { const c = chain(own, seat); return { n: c.path.length - c.miss, of: c.path.length }; }
  const of = needOf(id, players);
  return { n: Math.min(of, TASKS[id].count(own, seat)), of };
}
export const done = (own, seat, id, players) => missing(own, seat, id, players) === 0;
// Gebiete, die für den Auftrag zählen (für die Markierung auf der Karte)
export function areasOf(id, own, seat) {
  if (id === 'landweg') return chain(own, seat).path;
  if (id === 'kapitaen') return ENDS.slice();
  // Weltreise: Zonen, in denen nur noch ein Gebiet fehlt, sonst alle offenen.
  if (id === 'reise') { const open = ZONES.filter((z) => !zoneDone(own, seat, z)); const next = open.filter((z) => have(own, seat, z.areas) === PAIR - 1); return (next.length ? next : open).flatMap((z) => z.areas); }
  return TASKS[id].areas;
}
export const zoneDone = (own, seat, z) => have(own, seat, z.areas) >= PAIR;
// Jemand hat seinen Auftrag geschafft: Welche seiner Gebiete muss man ihm nehmen? one: Jedes davon genügt allein.
export function weakOf(id, own, seat, players) {
  const mine = own.flatMap((o, a) => (o === seat ? [a] : []));
  const less = (list) => own.map((o, a) => (list.includes(a) ? -2 : o));
  const hit = mine.filter((a) => !done(less([a]), seat, id, players));
  if (hit.length) return { one: true, areas: hit };
  const counts = id === 'reise' ? ZONES.filter((z) => zoneDone(own, seat, z)).flatMap((z) => z.areas) : id === 'kapitaen' ? LANES.filter(([a, b]) => own[a] === seat && own[b] === seat).flat() : areasOf(id, own, seat);
  return { one: false, areas: [...new Set(counts)].filter((a) => own[a] === seat) };
}
