// Computergegner in drei Stufen. Geheimes gibt es hier nicht: Alle sehen dasselbe wie die Menschen am Tisch und kennen den
// nächsten Wurf nicht.
import { DICE, FACES, WORM, canRoll, countOf, freeFaces, wormsIn, wormsOf, isOpen, leftOf, offers, openPlates, sumOf, topOf, withFace, worth } from './rules.js';

// Die Raum-Stufen anderer Spiele (Experte, Ultra, Allwissend) spielen hier wie Schwer.
export const botKind = (lvl) => (lvl === 'leicht' ? 'leicht' : ['schwer', 'experte', 'ultra', 'allwissend'].includes(lvl) ? 'schwer' : 'mittel');
export const bot = (v, lvl, rnd) => ({ leicht, mittel, schwer }[botKind(lvl)](v, rnd));

const best = (list, score) => list.reduce((b, x) => { const v = score(x); return v > b.v ? { x, v } : b; }, { x: list[0], v: -Infinity }).x;
const live = (v) => { const all = freeFaces(v).map((face) => { const kept = withFace(v, face); return { face, kept, n: countOf(v.dice, face), off: offers(v, kept), go: canRoll(kept) }; }); const ok = all.filter((x) => x.go || x.off.length); return ok.length ? ok : all; };
const fat = (o) => wormsIn(o.plate) + (o.from === null ? 0 : 1) + o.plate / 1000;

// ---------- Leicht: greift oft irgendeine Sorte und nimmt gern gleich den erstbesten Teller ----------
function leicht(v, rnd) {
  const list = live(v);
  const x = rnd.chance(0.45) ? rnd.pick(list) : best(list, (c) => c.n * worth(c.face));
  if (x.off.length && (!x.go || rnd.chance(0.75))) return { t: 'nimm', face: x.face, plate: rnd.pick(x.off).plate };
  return x.go ? { t: 'wurf', face: x.face } : list.find((c) => c.go) ? { t: 'wurf', face: list.find((c) => c.go).face } : { t: 'nimm', face: x.face, plate: x.off[0].plate };
}

// ---------- Mittel: feste Regeln ----------
// Einen Wurm früh sichern, sonst viele Punkte je Würfel. Aufhören, sobald es einen Teller gibt und nur noch wenige Würfel übrig sind.
function mittel(v, rnd) {
  const open = !v.kept.some(([f]) => f === WORM);
  const x = best(live(v), (c) => {
    const o = c.off.length ? fat(best(c.off, fat)) : 0;
    return c.n * (worth(c.face) - 2.6) + (c.face === WORM && open ? 2.2 : 0) + o * 0.6 + (c.go ? 0 : c.off.length ? 0 : -50) + rnd.int(100) / 400;
  });
  if (x.off.length) {
    const o = best(x.off, fat); const left = leftOf(x.kept);
    if (!x.go || o.from !== null || left <= 3 || wormsIn(o.plate) >= 3 || (left <= 4 && x.kept.length >= 3)) return { t: 'nimm', face: x.face, plate: o.plate };
  }
  return { t: 'wurf', face: x.face };
}

// ---------- Schwer: rechnet jeden möglichen Wurf bis zum Ende des Zugs durch ----------
// Alle Würfe mit n Würfeln, gleiche zusammengefasst: Anzahl je Sorte und Wahrscheinlichkeit.
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const rolls = [];
function rollsOf(n) {
  if (!rolls[n]) {
    const out = []; const c = [0, 0, 0, 0, 0, 0];
    const fill = (i, rest) => { if (i === 5) { c[5] = rest; out.push({ c: c.slice(), w: FACT[n] / c.reduce((k, x) => k * FACT[x], 1) / 6 ** n }); return; } for (c[i] = 0; c[i] <= rest; c[i]++) fill(i + 1, rest - c[i]); c[i] = 0; };
    fill(0, n);
    rolls[n] = out;
  }
  return rolls[n];
}

function schwer(v) {
  const me = v.turn; const others = v.p.length - 1;
  const lead = Math.max(...v.p.map((p, i) => (i === me ? 0 : wormsOf(p))));
  // Stand am Ende: Würmer, bei Gleichstand der höchste Teller. Sicher gewonnen schlägt alles, sicher verloren nichts.
  const key = (p, plate = 0) => (wormsOf(p) + (plate ? wormsIn(plate) : 0)) * 100 + Math.max(plate, 0, ...p.pile);
  const top2 = Math.max(...v.p.map((p, i) => (i === me ? 0 : key(p))));
  const final = (k) => (k > top2 ? 6 : k === top2 ? 2 : -6);
  const open = openPlates(v);
  const mine = topOf(v.p[me]);
  const late = open.length <= 3 ? 1 : open.length <= 6 ? 0.5 : 0; // Gegen Ende bringt nur noch etwas, was sofort zählt.
  // Wert eines Tellers: seine Würmer, beim Klauen auch der Schaden für den anderen. Der eigene oberste ist danach sicher.
  const gain = (o) => {
    let k = wormsIn(o.plate) + o.plate / 400 + (mine === null ? 0 : wormsIn(mine) * 0.12 * (1 - late));
    if (o.from !== null) k += wormsIn(o.plate) * (others === 1 ? 1 : wormsOf(v.p[o.from]) === lead ? 0.6 : 0.3);
    if (o.from === null && open.length === 1) k += final(key(v.p[me], o.plate));
    return k;
  };
  const top = open.length ? open[open.length - 1] : null;
  const loss = (() => {
    const back = mine === null ? 0 : -wormsIn(mine);
    const shuts = mine !== null || v.cfg.shut === 'immer';
    // Deckt der Patzer den letzten offenen Teller zu, ist die Partie vorbei: gut für den, der vorn liegt.
    if (shuts && open.length + (mine === null ? 0 : 1) <= 1) return final(key({ pile: v.p[me].pile.slice(0, -1) }));
    return back - (shuts && top !== null ? 0.05 * wormsIn(top) : 0) - 0.15;
  })();
  // Wert je Summe, wenn man mit einem Wurm aufhört.
  const stopAt = Array.from({ length: 5 * DICE + 1 }, (_, sum) => {
    let k = -Infinity;
    v.p.forEach((p, i) => { if (i !== me && topOf(p) === sum) k = Math.max(k, gain({ plate: sum, from: i })); });
    for (let b = Math.min(sum, 36); b >= 21; b--) if (isOpen(v, b)) { k = Math.max(k, gain({ plate: b, from: null })); break; }
    return k;
  });
  const memo = new Map();
  const bit = (f) => 1 << (f - 1);
  const stop = (mask, sum) => (mask & bit(WORM) ? stopAt[sum] : -Infinity);
  const go = (mask, left, sum) => {
    if (left === 0 || mask === 63) return loss;
    const key = (mask * 9 + left) * 64 + sum;
    if (memo.has(key)) return memo.get(key);
    let e = 0;
    for (const r of rollsOf(left)) {
      let k = -Infinity;
      for (const f of FACES) if (r.c[f - 1] && !(mask & bit(f))) k = Math.max(k, value(mask | bit(f), left - r.c[f - 1], sum + worth(f) * r.c[f - 1]));
      e += r.w * (k === -Infinity ? loss : k);
    }
    memo.set(key, e);
    return e;
  };
  const value = (mask, left, sum) => Math.max(stop(mask, sum), go(mask, left, sum));
  const list = live(v).map((x) => { const mask = x.kept.reduce((m, [f]) => m | bit(f), 0); const sum = sumOf(x.kept); return { ...x, st: stop(mask, sum), g: x.go ? go(mask, leftOf(x.kept), sum) : -Infinity }; });
  const x = best(list, (c) => Math.max(c.st, c.g));
  return x.off.length && x.st >= x.g ? { t: 'nimm', face: x.face, plate: best(x.off, gain).plate } : { t: 'wurf', face: x.face };
}
