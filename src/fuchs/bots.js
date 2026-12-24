// Computergegner und Tipps. Beide sehen nur die Sicht ihres Platzes, nie die Würfel der anderen.
//   leicht: schätzt über den Daumen und schwankt dabei stark
//   mittel: rechnet mit den richtigen Wahrscheinlichkeiten
//   schwer: achtet zusätzlich darauf, wer was geboten hat, und wie der Nächste wohl reagiert
import { FOX, matches, minCount } from './rules.js';

const FACES = [1, 2, 3, 4, 5, 6];
const own = (v, f) => v.my.filter((d) => matches(d, f)).length;
const seen = (v, f) => v.p.reduce((a, p) => a + p.shown.filter((d) => matches(d, f)).length, 0);
const top = (v) => v.bids[v.bids.length - 1] || null;
const hidden = (v, i) => v.p[i].n - v.p[i].shown.length;

// ---------- Wahrscheinlichkeiten ----------
// Verteilung der Treffer: qs enthält je unbekanntem Würfel die Chance, dass er zählt.
function spread(qs) {
  let d = [1];
  for (const q of qs) {
    const e = new Array(d.length + 1).fill(0);
    d.forEach((p, k) => { e[k] += p * (1 - q); e[k + 1] += p * q; });
    d = e;
  }
  return d;
}
// Was die Gebote über die Würfel eines Mitspielers verraten: Wer Vierer bietet, hat eher welche. lean 1: nichts.
function weights(v, i, lean) {
  let w = [0, 1, 1, 1, 1, 1, 1];
  if (lean !== 1) for (const b of v.bids) if (b.seat === i) {
    if (b.z) { w = [0, 1, 1, 1, 1, 1, 1]; continue; } // danach neu gewürfelt
    w[b.v] *= lean; if (b.v !== FOX) w[FOX] *= Math.sqrt(lean);
  }
  return w;
}
function unknown(v, f, lean, skip) {
  const qs = [];
  v.p.forEach((p, i) => {
    if (i === skip || !p.n) return;
    const w = weights(v, i, lean); const all = w.reduce((a, b) => a + b, 0);
    const q = (w[f] + (f === FOX ? 0 : w[FOX])) / all;
    for (let k = hidden(v, i); k > 0; k--) qs.push(q);
  });
  return qs;
}
const atLeast = (d, k) => { let p = 0; for (let i = Math.max(0, k); i < d.length; i++) p += d[i]; return Math.min(1, p); };
// Chance, dass mindestens n Würfel mit f da sind, aus Sicht dieses Platzes.
export const chance = (v, n, f) => atLeast(spread(unknown(v, f, 1, v.me)), n - own(v, f) - seen(v, f));

// ---------- Was ein Zweifel kostet ----------
// Erwartete Verluste [Bieter, Zweifler, jeder andere], wenn das Gebot n angezweifelt wird.
function stakes(v, d, known, n, bidder, doubter) {
  const out = [0, 0, 0];
  const cap = (k, i) => Math.min(v.cfg.loss === 'daneben' ? k : 1, i === null ? 9 : v.p[i].n);
  d.forEach((p, k) => {
    const diff = known + k - n;
    if (diff < 0) out[0] += p * cap(-diff, bidder);
    else if (diff > 0) out[1] += p * cap(diff, doubter);
    else { out[1] += p; out[2] += p; }
  });
  return out;
}

// ---------- Züge bewerten ----------
const STYLE = {
  mittel: { lean: 1, push: 0.12, noise: 0.2, read: 0 },
  schwer: { lean: 2.1, push: 0.3, noise: 0.05, read: 1 },
};
const squash = (x) => 1 / (1 + Math.exp(-x));
function options(v, style) {
  const me = v.me; const cur = top(v);
  const rivals = v.p.filter((p, i) => p.n && i !== me).length;
  const g = 1 / rivals; // Ein Würfel, den ein anderer verliert, hilft umso weniger, je mehr mitspielen.
  const list = [];
  if (cur) {
    const [b, d, o] = stakes(v, spread(unknown(v, cur.v, style.lean, me)), own(v, cur.v) + seen(v, cur.v), cur.n, cur.seat, me);
    list.push({ a: { t: 'zweifel', k: v.bids.length }, u: g * b - d + g * o * Math.max(0, rivals - 1) });
  }
  let nx = me; do { nx = (nx + 1) % v.p.length; } while (!v.p[nx].n);
  for (const f of FACES) {
    const known = own(v, f) + seen(v, f);
    const qs = unknown(v, f, style.lean, me);
    const d = spread(qs);
    // So sieht es für den Nächsten aus: Er kennt meine Würfel nicht, rechnet aber damit, dass ich nicht grundlos biete.
    const pub = spread([...unknown(v, f, style.lean, me), ...v.my.map(() => (f === FOX ? 1 / 6 : 1 / 3) * (style.read ? 1.25 : 1))]);
    const from = minCount(cur, f);
    const to = Math.min(v.total, Math.max(from + 1, cur ? from + 2 : Math.ceil(known + qs.length / (f === FOX ? 6 : 3)) + 1));
    for (let n = from; n <= to; n++) {
      const trust = atLeast(pub, n - seen(v, f));
      const called = squash((0.42 - trust) * 7);
      const worth = (dd, k, c) => { const [b, z, o] = stakes(v, dd, k, n, me, nx); return c * (g * z + g * o * Math.max(0, rivals - 1) - b) + (1 - c) * style.push * g * (1 - trust); };
      list.push({ a: { t: 'biete', n, v: f }, u: worth(d, known, called) });
      if (!v.cfg.show) continue;
      const z = v.my.map((x, i) => (matches(x, f) ? i : -1)).filter((i) => i >= 0);
      const again = v.my.length - z.length;
      if (!z.length || !again) continue;
      const q = f === FOX ? 1 / 6 : 1 / 3;
      const open = atLeast(spread([...unknown(v, f, style.lean, me), ...Array(again).fill(q)]), n - seen(v, f) - z.length);
      list.push({ a: { t: 'biete', n, v: f, z }, u: worth(spread([...qs, ...Array(again).fill(q)]), known, squash((0.42 - open) * 7)) - 0.02 });
    }
  }
  return list;
}
const best = (list, wobble) => list.map((x) => ({ ...x, u: x.u + wobble() })).reduce((a, b) => (b.u > a.u ? b : a));
const frac = (rnd) => rnd.int(100000) / 100000;

function easy(v, rnd) {
  const cur = top(v); const others = v.total - v.my.length;
  const guess = (f) => own(v, f) + seen(v, f) + others / (f === FOX ? 6 : 3);
  if (cur && cur.n > guess(cur.v) + frac(rnd) * 3 - 0.6) return { t: 'zweifel', k: v.bids.length };
  const opts = FACES.map((f) => ({ f, n: minCount(cur, f) })).filter((x) => x.n <= v.total);
  if (!opts.length) return { t: 'zweifel', k: v.bids.length };
  const x = opts.reduce((a, b) => { b.u = guess(b.f) - b.n * (b.f === FOX ? 1 : 0.7) + frac(rnd) * 2.4; return !a || b.u > a.u ? b : a; }, null);
  const n = cur ? x.n + (rnd.chance(0.15) ? 1 : 0) : 1 + rnd.int(Math.max(1, Math.round(v.total / 3)));
  return { t: 'biete', n: Math.min(v.total, n), v: x.f };
}

// ---------- Für partie.js ----------
export function bot(v, lvl, rnd) {
  if (v.phase === 'wurf' || v.phase === 'nachwurf') return { t: 'wurf' };
  if (lvl === 'leicht') return easy(v, rnd);
  const style = STYLE[lvl] || STYLE.mittel;
  return best(options(v, style), () => (frac(rnd) - 0.5) * style.noise).a;
}
// „Jeder darf zweifeln“: Computer rufen dazwischen, wenn ihnen ein Gebot sehr unwahrscheinlich vorkommt.
export function react(v, lvl, rnd) {
  const b = top(v);
  if (v.phase !== 'bieten' || v.cfg.doubt !== 'jeder' || !b || v.me === null || b.seat === v.me || v.turn === v.me || !v.p[v.me].n) return null;
  const lean = lvl === 'schwer' ? STYLE.schwer.lean : 1;
  let p = atLeast(spread(unknown(v, b.v, lean, v.me)), b.n - own(v, b.v) - seen(v, b.v));
  if (lvl === 'leicht') p += (frac(rnd) - 0.5) * 0.3;
  const rivals = v.p.filter((x) => x.n).length - 1;
  const limit = (lvl === 'schwer' ? 0.9 : 0.8) / (rivals + 1);
  if (p >= limit || !rnd.chance(0.8)) return null;
  return { ms: 1200 + rnd.int(1600), a: { t: 'zweifel', k: v.bids.length } };
}
export function think(s, i, rnd) {
  if (s.phase === 'wurf') return 200 + rnd.int(350);
  if (s.phase === 'nachwurf') return 700;
  return (s.cfg.doubt === 'jeder' && s.bids.length ? 2800 : 1100) + rnd.int(1300);
}
// Geht immer, falls bot einmal danebenliegt.
export function safe(v) {
  if (v.phase !== 'bieten') return { t: 'wurf' };
  return v.bids.length ? { t: 'zweifel', k: v.bids.length } : { t: 'biete', n: 1, v: 2 };
}
export const withBots = (rules) => ({ ...rules, bot, safe, think, react: (s, i, lvl, rnd) => react(rules.view(s, i), lvl, rnd) });

// Tipp für den eigenen Zug. p: Chance, dass das genannte Gebot stimmt (beim Zweifeln das Gebot des anderen).
export function tip(v) {
  if (v.phase !== 'bieten' || v.me === null || v.turn !== v.me) return null;
  const { a } = best(options({ ...v, cfg: { ...v.cfg, show: false } }, STYLE.schwer), () => 0);
  const b = a.t === 'zweifel' ? top(v) : a;
  return { a, p: chance(v, b.n, b.v) };
}
