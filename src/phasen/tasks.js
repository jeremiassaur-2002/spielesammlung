// Die zehn Aufgaben und alles, was Karten zu Gruppen macht: prüfen, vorschlagen, anlegen, Abstand zum Ziel.
// Eine Gruppe: { k: 'set', num, cards } gleiche Zahlen, { k: 'run', from, cards } Reihe, cards[i] steht für from + i,
// { k: 'color', color, cards } eine Farbe. In jeder Gruppe liegt mindestens eine echte Karte.
import { isJoker, isNumber, numOf, colorOf, pointsOf, TOP } from './cards.js';

const S = (n) => ({ k: 'set', n }); const R = (n) => ({ k: 'run', n }); const F = (n) => ({ k: 'color', n });
export const TASKS = [[S(3), S(3)], [S(3), R(4)], [S(4), R(4)], [R(7)], [R(8)], [R(9)], [S(4), S(4)], [F(7)], [S(5), S(2)], [S(5), S(3)]];
export const TASK_NAMES = ['Zwei Drillinge', 'Drilling und Reihe aus 4', 'Vierling und Reihe aus 4', 'Reihe aus 7', 'Reihe aus 8', 'Reihe aus 9', 'Zwei Vierlinge', '7 in einer Farbe', 'Fünfling und Paar', 'Fünfling und Drilling'];
export const sizeOf = (t) => TASKS[t].reduce((a, p) => a + p.n, 0);

// Baut eine Gruppe aus echten Karten und Jokern, sonst null. Überzählige Joker verlängern eine Reihe erst nach oben.
function build(k, nats, jok) {
  if (!nats.length) return null;
  const cards = [...nats, ...jok];
  if (k === 'set') return nats.every((c) => numOf(c) === numOf(nats[0])) ? { k, num: numOf(nats[0]), cards } : null;
  if (k === 'color') return nats.every((c) => colorOf(c) === colorOf(nats[0])) ? { k, color: colorOf(nats[0]), cards } : null;
  const by = new Map(nats.map((c) => [numOf(c), c]));
  const lo = Math.min(...by.keys()); const hi = Math.max(...by.keys());
  if (by.size !== nats.length || cards.length < hi - lo + 1 || cards.length > TOP) return null;
  const from = Math.min(lo, TOP - cards.length + 1);
  const rest = jok.slice();
  return { k, from, cards: cards.map((_, i) => by.get(from + i) ?? rest.shift()) };
}

// Passen genau diese Karten zur Aufgabe? Liefert die fertigen Gruppen oder null. Mehr Karten als nötig sind erlaubt.
export function fit(cards, task) {
  const parts = TASKS[task];
  const jok = cards.filter(isJoker); const nats = cards.filter(isNumber);
  if (!parts || jok.length + nats.length !== cards.length || new Set(cards).size !== cards.length) return null;
  const try2 = (A, B) => {
    for (let j = 0; j <= jok.length; j++) {
      const a = build(parts[0].k, A, jok.slice(0, j)); const b = build(parts[1].k, B, jok.slice(j));
      if (a && b && a.cards.length >= parts[0].n && b.cards.length >= parts[1].n) return [a, b];
    }
    return null;
  };
  if (parts.length === 1) { const m = build(parts[0].k, nats, jok); return m && m.cards.length >= parts[0].n ? [m] : null; }
  for (const x of new Set(nats.map(numOf))) {
    const same = nats.filter((c) => numOf(c) === x); const other = nats.filter((c) => numOf(c) !== x);
    // Gleiche Zahl in beiden Gruppen: bei zwei gleichen Zahlen jede Teilung, bei einer Reihe höchstens eine Karte.
    for (let give = 0; give < same.length && (give < 2 || !other.length); give++) {
      const r = try2(same.slice(give), [...same.slice(0, give), ...other]);
      if (r) return r;
    }
  }
  return null;
}

const tally = (hand) => {
  const num = Array(TOP + 1).fill(0); const col = [0, 0, 0, 0]; let jok = 0;
  for (const c of hand) if (isJoker(c)) jok++; else if (isNumber(c)) { num[numOf(c)]++; col[colorOf(c)]++; }
  return { num, col, jok };
};
// Geht alle Wege zu einer Aufgabe durch: used = passende echte Karten, empty = Gruppen ohne echte Karte.
function plans({ num, col }, task, cb) {
  const [a, b] = TASKS[task];
  if (a.k === 'color') { col.forEach((n, x) => cb(Math.min(n, a.n), n ? 0 : 1, x, 0)); return; }
  const run = (f, len) => { let u = 0; for (let i = f; i < f + len; i++) if (num[i]) u++; return u; };
  if (a.k === 'run') { for (let f = 1; f + a.n - 1 <= TOP; f++) { const u = run(f, a.n); cb(u, u ? 0 : 1, f, 0); } return; }
  for (let x = 1; x <= TOP; x++) {
    const n = num[x];
    if (b.k === 'set') {
      for (let y = a.n === b.n ? x : 1; y <= TOP; y++) {
        if (x === y) cb(Math.min(n, a.n + b.n), Math.max(0, 2 - n), x, y);
        else cb(Math.min(n, a.n) + Math.min(num[y], b.n), (n ? 0 : 1) + (num[y] ? 0 : 1), x, y);
      }
    } else {
      for (let f = 1; f + b.n - 1 <= TOP; f++) {
        const inside = x >= f && x < f + b.n;
        const u = run(f, b.n) - (inside && n ? 1 : 0); // ohne die eigene Zahl
        const own = Math.min(n, a.n + (inside ? 1 : 0));
        cb(u + own, (n ? 0 : 1) + (u || (inside && n > 1) ? 0 : 1), x, f);
      }
    }
  }
}
// So viele Karten fehlen noch bis zur Aufgabe (0: man kann auslegen).
export function missing(hand, task) {
  const t = tally(hand); const total = sizeOf(task); let best = 99;
  plans(t, task, (used, empty) => { const m = Math.max(total - used - t.jok, empty); if (m < best) best = m; });
  return best;
}

// Wo passt eine Karte an eine Gruppe? [] nirgends, sonst 'lo' (vorne) und 'hi' (hinten).
export function ends(m, c) {
  const j = isJoker(c);
  if (!j && !isNumber(c)) return [];
  if (m.k === 'set') return j || numOf(c) === m.num ? ['hi'] : [];
  if (m.k === 'color') return j || colorOf(c) === m.color ? ['hi'] : [];
  const out = [];
  if (m.from > 1 && (j || numOf(c) === m.from - 1)) out.push('lo');
  const next = m.from + m.cards.length;
  if (next <= TOP && (j || numOf(c) === next)) out.push('hi');
  return out;
}
export function put(m, c, end) {
  if (m.k === 'run' && end === 'lo') { m.from--; m.cards.unshift(c); } else m.cards.push(c);
}
// Stelle eines Jokers, für den genau diese echte Karte passt, sonst −1.
export function jokerFor(m, c) {
  if (!isNumber(c)) return -1;
  if (m.k === 'run') { const i = numOf(c) - m.from; return i >= 0 && i < m.cards.length && isJoker(m.cards[i]) ? i : -1; }
  return (m.k === 'set' ? numOf(c) === m.num : colorOf(c) === m.color) ? m.cards.findIndex(isJoker) : -1;
}

// Was von rest nach dem Auslegen nicht mehr an die eigenen Gruppen passt, in Punkten.
function leftover(rest, melds) {
  const ms = melds.map((m) => ({ ...m, cards: m.cards.slice() }));
  let hand = rest.slice(); let go = true;
  while (go) { go = false; for (const c of hand) { const m = isJoker(c) ? null : ms.find((x) => ends(x, c).length); if (m) { put(m, c, ends(m, c)[0]); hand = hand.filter((x) => x !== c); go = true; break; } } }
  return hand.reduce((a, c) => a + (isJoker(c) ? 0 : pointsOf(c)), 0);
}
// Der beste Weg, die Aufgabe jetzt auszulegen: wenige Joker, dann möglichst wenig Übriges. null, wenn es nicht geht.
export function suggest(hand, task) {
  const t = tally(hand); const total = sizeOf(task); const [a, b] = TASKS[task];
  let list = []; let least = t.jok;
  plans(t, task, (used, empty, x, y) => {
    const j = total - used;
    if (empty || j > least) return;
    if (j < least) { least = j; list = []; }
    list.push([x, y]);
  });
  const jok = hand.filter(isJoker).slice(0, least);
  let best = null;
  for (const [x, y] of list) {
    const pool = hand.filter(isNumber);
    const take = (ok, n) => { const out = []; for (let i = 0; i < pool.length && out.length < n; i++) if (ok(pool[i])) out.push(...pool.splice(i--, 1)); return out; };
    const line = (f, n) => Array.from({ length: n }, (_, i) => take((c) => numOf(c) === f + i, 1)).flat();
    let nats;
    if (a.k === 'color') nats = take((c) => colorOf(c) === x, a.n);
    else if (a.k === 'run') nats = line(x, a.n);
    else { const one = take((c) => numOf(c) === x, a.n); nats = [...one, ...(b.k === 'run' ? line(y, b.n) : take((c) => numOf(c) === y, b.n))]; }
    const cards = [...nats, ...jok]; const melds = fit(cards, task);
    if (!melds) continue;
    const left = leftover(hand.filter((c) => !cards.includes(c)), melds);
    if (!best || left < best.left) best = { cards, melds, left };
  }
  return best && { cards: best.cards, melds: best.melds };
}
