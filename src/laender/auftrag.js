// Die geheimen Aufträge, alle selbst ausgedacht. missing sagt, wie viele Gebiete noch zu erobern sind.
import { AREAS, ZONES, LANES, BY_LAND, idOf } from './plan.js';

const ids = (...names) => names.map((n) => idOf[n]);
export const RIVERS = ids('Mississippi', 'Amazonas', 'Donau', 'Nil', 'Euphrat', 'Kongo', 'Wolga', 'Ganges', 'Jangtse', 'Mekong');
export const PEAKS = ids('Rocky Mountains', 'Appalachen', 'Anden', 'Atlas', 'Kilimandscharo', 'Fuji');
export const EQUATOR = ids('Karibik', 'Anden', 'Amazonas', 'Kongo', 'Kilimandscharo', 'Sunda');
export const NORTH = ids('Yukon', 'Hudsonbucht', 'Nordmeer', 'Ostsee', 'Wolga', 'Taiga', 'Baikal', 'Beringmeer');
export const SOUTH = ids('Amazonas', 'Anden', 'Pampa', 'Kongo', 'Kalahari', 'Sunda', 'Outback', 'Südsee');
// Landweg: vom Atlantik (Europa, Afrika) zum Pazifik (Asien)
export const WEST = ids('Biskaya', 'Nordsee', 'Atlas', 'Sahel', 'Kongo', 'Kalahari');
export const EAST = ids('Beringmeer', 'Gobi', 'Fuji', 'Jangtse', 'Mekong');

// need: so viele braucht man, je Spielerzahl (2 bis 6)
const set = (areas, need, mark) => ({ areas, need, mark, count: (own, seat) => { let n = 0; for (const a of areas) if (own[a] === seat) n++; return n; } });
export const TASKS = {
  stroeme: set(RIVERS, [7, 7, 6, 6, 6], 'welle'),
  gipfel: set(PEAKS, [5, 5, 5, 5, 5], 'berg'),
  aequator: set(EQUATOR, [5, 5, 5, 5, 5], 'sonne'),
  norden: set(NORTH, [6, 6, 6, 6, 6], 'stern'),
  sueden: set(SOUTH, [6, 6, 6, 6, 6], 'stern'),
  reise: { areas: null, need: [9, 9, 9, 9, 9], mark: 'zone', count: (own, seat) => { let n = 0; for (const z of ZONES) if (z.areas.some((a) => own[a] === seat)) n++; return n; } },
  kapitaen: { areas: null, need: [6, 6, 5, 5, 5], mark: 'schiff', count: (own, seat) => { let n = 0; for (const [a, b] of LANES) if (own[a] === seat && own[b] === seat) n++; return n; } },
  landweg: { areas: null, need: [0, 0, 0, 0, 0], mark: 'weg' },
};
export const TASK_IDS = Object.keys(TASKS);
export const needOf = (id, players) => TASKS[id].need[Math.max(0, Math.min(4, players - 2))];

// ---------- Schifflinien: kleinste Zahl fehlender Enden für k Linien ----------
const ENDS = [...new Set(LANES.flat())];
const combos = new Map();
function laneSets(k) {
  if (combos.has(k)) return combos.get(k);
  const bit = LANES.map(([a, b]) => (1 << ENDS.indexOf(a)) | (1 << ENDS.indexOf(b)));
  const out = [];
  const go = (i, left, m) => { if (!left) { out.push(m); return; } for (let j = i; j <= bit.length - left; j++) go(j + 1, left - 1, m | bit[j]); };
  go(0, k, 0);
  const uniq = Int32Array.from(new Set(out));
  combos.set(k, uniq);
  return uniq;
}
const pop = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
const laneEnds = (own, seat) => { let m = 0; for (let i = 0; i < ENDS.length; i++) if (own[ENDS[i]] === seat) m |= 1 << i; return m; };

// ---------- Landweg: billigste Kette ----------
// Liefert { miss, path }: wie viele Gebiete der besten Kette noch fehlen, und die Kette selbst.
const isEast = AREAS.map((a) => EAST.includes(a.id));
export function chain(own, seat) {
  const cost = new Array(AREAS.length).fill(99); const len = new Array(AREAS.length).fill(99); const from = new Array(AREAS.length).fill(-1);
  const q = [[], [], [], [], [], [], [], [], [], [], [], []];
  const put = (a, c, l, f) => { if (c < cost[a] || (c === cost[a] && l < len[a])) { cost[a] = c; len[a] = l; from[a] = f; q[c].push(a); } };
  for (const a of WEST) put(a, own[a] === seat ? 0 : 1, 1, -1);
  let best = -1;
  for (let c = 0; c < q.length && (best < 0 || c <= cost[best]); c++) {
    for (let i = 0; i < q[c].length; i++) {
      const a = q[c][i];
      if (cost[a] !== c) continue;
      if (isEast[a]) { if (best < 0 || c < cost[best] || (c === cost[best] && len[a] < len[best])) best = a; continue; }
      for (const b of BY_LAND[a]) { const k = c + (own[b] === seat ? 0 : 1); if (k < q.length) put(b, k, len[a] + 1, a); }
    }
  }
  const path = [];
  for (let a = best; a >= 0; a = from[a]) path.unshift(a);
  return { miss: cost[best], path };
}

// ---------- Stand eines Auftrags ----------
export function missing(own, seat, id, players) {
  const t = TASKS[id]; const need = needOf(id, players);
  if (id === 'landweg') return chain(own, seat).miss;
  if (id === 'kapitaen') { const m = laneEnds(own, seat); let min = 99; for (const s of laneSets(need)) { const k = pop(s & ~m); if (k < min) { min = k; if (!k) break; } } return min; }
  return Math.max(0, need - t.count(own, seat));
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
  if (id === 'reise') return ZONES.filter((z) => !z.areas.some((a) => own[a] === seat)).flatMap((z) => z.areas);
  return TASKS[id].areas;
}
