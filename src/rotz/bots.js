// Computergegner. Sie sehen nur, was ein Mensch an ihrem Platz auch sieht.
// leicht: spielt drauflos. mittel: rechnet Punkte und ärgert den Ersten. schwer: schätzt die Gewinnaussicht,
// denkt an die Urkunde, an mögliche Abwehr und an Zusatzzüge.
import { cardOf, eventOf, TRAITS, AGES, KLAU, URKUNDE } from './karten.js';
import { sum, lastTrick, worth, options, isDefence, hurts } from './grund.js';

// Punkte aller Kinder nach einer Karte. st: { tot, tr } mit Gesamtpunkten und Punkten in der Eigenschaft der Urkunde.
function apply(v, e, st, { c, to }, from) {
  const tot = st.tot.slice(); const tr = st.tr.slice();
  const add = (i, t, x) => { tot[i] += x; if (t === e.t) tr[i] += x; };
  const card = cardOf(c);
  if (card.kind === 'streich' || card.kind === 'brav') add(to, card.t, worth(card, e));
  else if (card.kind === 'klau') { add(to, card.t, -KLAU); add(from, card.t, KLAU); } else if (card.kind === 'petze' || card.kind === 'mit') {
    const x = lastTrick(v.kids[to]);
    if (x) add(card.kind === 'mit' ? from : to, cardOf(x[0]).t, card.kind === 'mit' ? x[1] : -x[1]);
  }
  return { tot, tr };
}
const start = (v, e) => ({ tot: v.kids.map(sum), tr: v.kids.map((k) => k.v[TRAITS.indexOf(e.t)]) });
const share = (a, T) => { const m = Math.max(...a); const w = a.map((x) => Math.exp((x - m) / T)); const z = w.reduce((p, q) => p + q, 0); return w.map((x) => x / z); };

// Schätzung, wie wahrscheinlich Platz me gewinnt.
export function chance(v, e, st, me) {
  const inAge = v.phase === 'zug' || v.phase === 'abwehr' ? v.cfg.rounds - v.round : 0;
  const left = inAge + (AGES.length - 1 - v.age) * v.cfg.rounds;
  const urk = share(st.tr, 0.7 + 1.3 * inAge);
  return share(st.tot.map((x, i) => x + URKUNDE * urk[i]), 1.2 + 1.5 * Math.sqrt(left))[me];
}

function rate(v, e, st, o, me) {
  const good = chance(v, e, apply(v, e, st, o, me), me);
  if (!hurts(cardOf(o.c).kind) || e.twist === 'stumm') return good;
  // Etwa jede fünfte Karte wird abgewehrt, manche kommt zurück.
  return good * 0.8 + chance(v, e, st, me) * 0.13 + chance(v, e, apply(v, e, st, { c: o.c, to: me }, o.to), me) * 0.07;
}
function best(list, f) { let b = null; let m = -Infinity; for (const o of list) { const x = f(o); if (x > m) { m = x; b = o; } } return b; }

function smart(v, e, me) {
  const st = start(v, e);
  const list = options(v.kids, me, v.hand);
  const plain = list.filter((o) => cardOf(o.c).kind !== 'frei');
  const free = list.find((o) => cardOf(o.c).kind === 'frei');
  const top = best(plain, (o) => rate(v, e, st, o, me));
  // Der Zusatzzug lohnt sich, wenn danach noch zwei brauchbare Karten da sind.
  if (free && top) {
    const next = apply(v, e, st, top, me);
    const second = best(plain.filter((o) => o.c !== top.c), (o) => rate(v, e, next, o, me));
    if (second && rate(v, e, next, second, me) > chance(v, e, next, me)) return free;
  }
  return top || free || null;
}
function plain(v, e, me) {
  const st = start(v, e);
  return best(options(v.kids, me, v.hand), (o) => {
    if (cardOf(o.c).kind === 'frei') return st.tot[me] + 1.5 - 0.6 * Math.max(...st.tot.filter((_, i) => i !== me));
    const { tot } = apply(v, e, st, o, me);
    return tot[me] - 0.6 * Math.max(...tot.filter((_, i) => i !== me));
  });
}
function silly(v, me, rnd) {
  const list = options(v.kids, me, v.hand);
  const own = list.filter((o) => o.to === me);
  const pool = own.length && rnd.chance(0.55) ? own : list.filter((o) => o.to === me || cardOf(o.c).kind !== 'streich');
  return pool.length ? rnd.pick(pool) : null;
}

function defend(v, e, lvl, rnd, me) {
  const mine = v.hand.filter(isDefence);
  if (!mine.length) return { t: 'gut' };
  const of = (kind) => mine.find((c) => cardOf(c).kind === kind);
  const p = v.play; const st = start(v, e);
  const hit = apply(v, e, st, { c: p.c, to: me }, p.from);
  const loss = st.tot[me] - hit.tot[me];
  if (lvl === 'leicht') return rnd.chance(0.5) ? { t: 'nein', c: rnd.pick(mine) } : { t: 'gut' };
  if (lvl === 'mittel') return loss >= 3 ? { t: 'nein', c: of('noe') || mine[0] } : { t: 'gut' };
  // Am Ende des Alters verfallen die Karten, dann lohnt sich die Abwehr immer.
  if (loss <= 0 || (loss < 3 && v.round < v.cfg.rounds && mine.length < 2)) return { t: 'gut' };
  const back = of('selber'); const block = of('noe');
  if (!back || !block) return { t: 'nein', c: back || block };
  return { t: 'nein', c: chance(v, e, apply(v, e, st, { c: p.c, to: p.from }, me), me) > chance(v, e, st, me) + 0.01 ? back : block };
}

export function bot(v, lvl, rnd) {
  const me = v.me;
  if (v.phase !== 'zug' && v.phase !== 'abwehr') return { t: 'los' };
  const e = eventOf(v.event);
  if (v.phase === 'abwehr') return defend(v, e, lvl, rnd, me);
  const o = lvl === 'leicht' ? silly(v, me, rnd) : lvl === 'schwer' ? smart(v, e, me) : plain(v, e, me);
  return o ? { t: 'spiel', c: o.c, to: o.to } : { t: 'neu' };
}
