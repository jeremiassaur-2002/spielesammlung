// Schiffe: Computer. Er sieht nur, was auch ein Mensch auf seinem Platz sieht: eigene Schüsse und versenkte Boote.
import { N, FLEETS, HIT, OPEN, SIDES, SUNK, WATER, cellsOf, chart, randomFleet, spots } from './wanne.js';

const know = (v, seat) => chart(FLEETS[v.cfg.flotte], v.shots[seat], v.boats[1 - seat], v.cfg.abstand === 'ja');

// Wie viele Lagen der übrigen Boote gehen über jedes Feld? Lagen über offenen Treffern zählen viel mehr.
export function heat({ m, rest }, gap) {
  const h = new Float64Array(N);
  const hunting = m.includes(HIT);
  for (const n of new Set(rest)) {
    const many = rest.filter((x) => x === n).length;
    for (const { cells } of spots(n)) {
      if (cells.some((c) => m[c] === WATER || m[c] === SUNK)) continue;
      const hits = cells.filter((c) => m[c] === HIT).length;
      if (hits === n || (hunting && !hits)) continue; // ganz getroffen, aber nicht versenkt: Da liegt etwas Längeres
      if (gap && cells.some((c) => SIDES[c].some((k) => m[k] === HIT && !cells.includes(k)))) continue;
      const w = many * (hits ? 12 ** (hits - 1) : 1);
      for (const c of cells) if (m[c] === OPEN) h[c] += w;
    }
  }
  return h;
}

const best = (h, rnd) => { const top = Math.max(...h); return rnd.pick([...h.keys()].filter((c) => h[c] >= top * 0.999)); };
const open = (m) => [...m.keys()].filter((c) => m[c] === OPEN);
const never = (v, seat) => { const done = new Set(v.shots[seat].map((x) => x[0])); return Array.from({ length: N }, (_, c) => c).filter((c) => !done.has(c)); };

// Das beste Feld, auch für den Tipp-Knopf.
export function bestShot(v, seat, rnd) {
  const k = know(v, seat); const h = heat(k, v.cfg.abstand === 'ja');
  if (h.some((x) => x > 0)) return best(h, rnd);
  return rnd.pick(open(k.m).length ? open(k.m) : never(v, seat));
}

const LEVELS = {
  // Bleibt nach einem Treffer oft dran, schießt sonst wild herum, auch neben versenkte Boote.
  leicht(v, seat, rnd) {
    const { m } = know(v, seat); const free = never(v, seat); const good = open(m);
    const next = [...m.keys()].filter((c) => m[c] === HIT).flatMap((c) => SIDES[c]).filter((c) => free.includes(c));
    if (next.length && rnd.chance(0.6)) return rnd.pick(next);
    return rnd.pick(good.length && rnd.chance(0.5) ? good : free);
  },
  // Verfolgt Treffer in einer Linie, sucht nur manchmal im Schachbrettmuster und vergisst schon mal, wo nichts mehr liegen kann.
  mittel(v, seat, rnd) {
    const k = know(v, seat); const good = open(k.m);
    if (k.m.includes(HIT)) {
      const h = heat(k, v.cfg.abstand === 'ja'); const top = Math.max(...h);
      const next = [...h.keys()].filter((c) => h[c] > top / 4 && SIDES[c].some((x) => k.m[x] === HIT));
      if (next.length) return rnd.pick(next);
    }
    const even = good.filter((c) => (c + Math.floor(c / 10)) % 2 === 0);
    return rnd.pick(even.length && rnd.chance(0.5) ? even : good.length && rnd.chance(0.75) ? good : never(v, seat));
  },
  // Rechnet aus, wo noch die meisten Boote hinpassen.
  schwer: bestShot,
};
export const botShot = (v, seat, lvl, rnd) => (LEVELS[lvl] || LEVELS.mittel)(v, seat, rnd);

// Schwer legt seine Boote dorthin, wo sie seltener vermutet werden: die beste von acht zufälligen Aufstellungen.
export function botPlace(v, lvl, rnd) {
  const fleet = FLEETS[v.cfg.flotte]; const gap = v.cfg.abstand === 'ja';
  if (lvl !== 'schwer') return randomFleet(fleet, gap, rnd);
  const h = heat({ m: new Uint8Array(N), rest: fleet }, gap);
  const warm = (f) => f.reduce((a, b, i) => a + cellsOf(fleet[i], b).reduce((x, c) => x + h[c], 0), 0);
  return Array.from({ length: 8 }, () => randomFleet(fleet, gap, rnd)).map((f) => [warm(f), f]).sort((a, b) => a[0] - b[0])[0][1];
}
