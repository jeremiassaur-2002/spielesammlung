// Budenbesitzer: Computergegner. Sie sehen nur ihre eigene Sicht (view.js) und würfeln nur mit rnd.
// leicht kauft und baut nach Laune, mittel hält Reserve und rechnet beim Handeln mit, schwer schätzt, was eine Bude bis
// zum Ende noch einbringt, welche Kosten vor ihr liegen, und schlägt selbst Tauschgeschäfte vor.
import { FIELDS, SIZE, GROUPS, OWNABLE, members, HALTS, FARE, LOHN, tariff, chainCost, half, redeemCost } from './plan.js';
import { RAISE, stallsOf, countOf, hasSet, alive, rent, liquid, buildBlock, buildCost, pawnBlock, offerBlock } from './engine.js';

const HIT = 0.0365; // so oft kommt ein Mitspieler je Runde auf ein bestimmtes Feld
const ROLLS = Array.from({ length: 11 }, (_, i) => [i + 2, (6 - Math.abs(i - 5)) / 36]);
const mod = (x) => ((x % SIZE) + SIZE) % SIZE;

// ---------- Schätzen ----------
// Runden, die voraussichtlich noch gespielt werden
export function horizon(v) {
  if (v.last) return 0.5;
  if (v.left === null) return 22;
  const used = v.cfg.minutes * 60000 - v.left;
  const per = v.round > 3 ? Math.max(20000, used / (v.round - 0.5)) : 22000 * alive(v).length;
  return Math.max(0.5, Math.min(40, v.left / per));
}
// Was ein Platz besitzt, plus das, was es bis zum Ende wohl noch einbringt
function asset(v, p, H) {
  const foes = alive(v).length - (v.out[p] ? 0 : 1); const k = HIT * foes * H;
  let sum = v.cash[p];
  const halts = countOf(v, p, 'halt');
  sum += halts * (FIELDS[HALTS[0]].price + k * FARE[halts]);
  for (const g of Object.keys(GROUPS)) {
    const mine = members[g].filter((f) => v.own[f] === p);
    if (!mine.length) continue;
    const full = mine.length === 3;
    let now = 0; let could = 0; let need = 0;
    for (const f of members[g]) {
      const t = tariff(f); const l = v.lvl[f]; const m = Math.max(l, 3);
      if (v.own[f] === p) { if (!v.pawn[f]) now += t[l] * (l === 0 && full ? 2 : 1); sum += FIELDS[f].price - (v.pawn[f] ? redeemCost(f) : 0) + l * chainCost(f); }
      could += t[m]; need += (m - l) * chainCost(f) + (v.pawn[f] ? redeemCost(f) : 0);
    }
    // Alle drei sind der eigentliche Schatz; zwei oder eine sind eine Aussicht darauf.
    const able = need ? Math.max(0.25, Math.min(0.8, v.cash[p] / (need + 150))) : 1;
    sum += k * (now + [0, 0.05, 0.16, 1][mine.length] * able * Math.max(0, could - now) * (H > 4 ? 1 : 0.4));
  }
  return sum;
}
// Was es dem Platz bringt, wenn sich Besitz und Geld ändern
function swap(v, o) {
  const w = { ...v, own: v.own.slice(), cash: v.cash.slice() };
  for (const f of o.give) w.own[f] = o.to;
  for (const f of o.get) w.own[f] = o.from;
  w.cash[o.from] += o.rm - o.gm; w.cash[o.to] += o.gm - o.rm;
  return w;
}
export function gains(v, o) { const H = horizon(v); const w = swap(v, o); return [asset(w, o.from, H) - asset(v, o.from, H), asset(w, o.to, H) - asset(v, o.to, H)]; }
const extra = (v, p, f) => { const H = horizon(v); const w = { ...v, own: v.own.slice() }; w.own[f] = p; return asset(w, p, H) - asset(v, p, H); };
// Kosten, die der nächste Wurf bringen kann: Erwartung und der schlimmste halbwegs wahrscheinliche Fall
function danger(v, p, from = v.pos[p]) {
  let mean = 0; let worst = 0;
  for (const [d, q] of ROLLS) { const f = mod(from + (v.back[p] ? -d : d)); if (v.own[f] >= 0 && v.own[f] !== p) { const r = rent(v, f); mean += r * q; if (q > 0.05) worst = Math.max(worst, r); } }
  return { mean, worst };
}
function reserve(v, p, lvl) {
  if (lvl === 'leicht') return 30;
  if (lvl === 'mittel') return 220;
  const { mean, worst } = danger(v, p);
  // Lichterketten bringen im Notfall die Hälfte zurück, deshalb muss nicht das ganze Risiko als Geld bereitliegen.
  return Math.max(45, Math.min(worst * 0.55, 500), mean * 1.2);
}

// ---------- Entscheiden ----------
export function botAction(v, lvl, rnd) {
  const p = v.me;
  if (v.offer) return botAnswer(v, lvl, rnd);
  switch (v.phase) {
    case 'roll': return { t: 'roll' };
    case 'card': return { t: 'ok' };
    case 'lots': return { t: 'lot', i: rnd.int(3) };
    case 'auction': return bid(v, lvl, rnd);
    case 'debt': return raise(v, lvl);
    case 'buy': return buy(v, lvl, rnd);
    case 'ticket': { const r = rent(v, v.pos[p]); return { t: 'ticket', use: lvl === 'leicht' || r > v.cash[p] || r >= (lvl === 'schwer' ? 85 : 40) }; }
    case 'ride': return { t: 'ride', go: ride(v, lvl, rnd) };
    default: return improve(v, lvl, rnd) || trade(v, lvl, rnd) || { t: 'end' };
  }
}
function buy(v, lvl, rnd) {
  const p = v.me; const f = v.pos[p]; const { price } = FIELDS[f];
  const rest = v.cash[p] - price;
  if (rest < 0) return { t: 'pass' };
  if (lvl === 'leicht') return { t: rest >= 60 && rnd.chance(0.75) ? 'buy' : 'pass' };
  if (lvl === 'mittel') return { t: rest >= 120 || (rest >= 0 && countOf(v, p, FIELDS[f].g) > 0) ? 'buy' : 'pass' };
  return { t: rest >= Math.min(60, reserve(v, p, lvl) * 0.4) || extra(v, p, f) > price * 1.6 ? 'buy' : 'pass' };
}
function bid(v, lvl, rnd) {
  const p = v.me; const { f, open } = v.auction; const { price } = FIELDS[f]; const cash = v.cash[p];
  const u = rnd.int(1000) / 1000;
  let n;
  if (lvl === 'leicht') n = Math.min(cash * 0.8, price * (0.2 + u * 0.7));
  else if (lvl === 'mittel') n = Math.min(cash - 100, price * (0.55 + u * 0.35 + 0.3 * countOf(v, p, FIELDS[f].g)));
  else {
    // Wem die Bude noch fehlt, der bekommt sie nicht billig. Mehr als der Reichste hat, muss niemand bieten.
    const rich = Math.max(0, ...alive(v).filter((i) => i !== p).map((i) => v.cash[i]));
    const block = alive(v).some((i) => i !== p && countOf(v, i, FIELDS[f].g) === 2) ? price * 0.6 : 0;
    n = Math.min(cash - Math.min(60, reserve(v, p, lvl) * 0.4), rich + 1 + rnd.int(9), Math.max(extra(v, p, f) * (0.72 + u * 0.16), block + price * 0.8));
  }
  n = Math.max(0, Math.floor(n));
  if (!open) return { t: 'bid', f, n: n < 10 ? 0 : n };
  // Reihum: in Schritten nach oben, solange es sich lohnt
  const high = v.auction.by < 0 ? 0 : v.auction.bids[v.auction.by];
  if (n < high + RAISE) return { t: 'bid', f, n: 0 };
  return { t: 'bid', f, n: Math.min(n, high + Math.max(RAISE, Math.round((n - high) * 0.045) * 10)) };
}
function improve(v, lvl, rnd) {
  const p = v.me; const keep = reserve(v, p, lvl);
  if (lvl === 'leicht' && !rnd.chance(0.55)) return null;
  let best = null;
  for (const f of stallsOf(v, p)) {
    if (buildBlock(v, p, f)) continue;
    const cost = buildCost(v, p, f);
    if (v.cash[p] - cost < keep && cost) continue;
    const t = tariff(f); const l = v.lvl[f];
    const plus = t[l + 1] - t[l] * (l === 0 ? 2 : 1);
    const q = lvl === 'leicht' ? rnd.int(100) : plus / chainCost(f);
    if (!best || q > best.q) best = { f, q };
  }
  if (best) return { t: 'build', f: best.f };
  // Ausgelöst wird, was zu einer vollständigen Sorte gehört, zuerst; der Rest nur mit genug Geld.
  const l = stallsOf(v, p).filter((f) => v.pawn[f] && v.cash[p] - redeemCost(f) >= keep * (hasSet(v, p, FIELDS[f].g) ? 0.8 : 1.4));
  l.sort((a, b) => hasSet(v, p, FIELDS[b].g) - hasSet(v, p, FIELDS[a].g) || FIELDS[b].price - FIELDS[a].price);
  return l.length ? { t: 'redeem', f: l[0] } : null;
}
// Geld auftreiben: zuerst das, was am wenigsten fehlt
function raise(v, lvl) {
  const p = v.me;
  if (liquid(v, p) < v.debt.n) return { t: 'broke' };
  const H = Math.max(3, horizon(v)); const miss = v.debt.n - v.cash[p]; let best = null;
  for (const f of stallsOf(v, p)) {
    const l = v.lvl[f];
    if (!l && pawnBlock(v, p, f)) continue;
    const w = { ...v, pawn: v.pawn.slice(), lvl: v.lvl.slice() };
    if (l) w.lvl[f]--; else w.pawn[f] = true;
    const get = l ? half(chainCost(f)) : half(FIELDS[f].price);
    const q = lvl === 'leicht' ? f : (asset(v, p, H) - asset(w, p, H)) / Math.min(get, miss);
    if (!best || q < best.q) best = { f, q, t: l ? 'sell' : 'pawn' };
  }
  return best ? { t: best.t, f: best.f } : { t: 'broke' };
}
function ride(v, lvl, rnd) {
  const p = v.me; const f = v.pos[p]; const to = HALTS[(HALTS.indexOf(f) + 1) % HALTS.length];
  if (lvl === 'leicht') return rnd.chance(0.5);
  const lap = to < f ? LOHN : 0;
  const free = v.own[to] < 0 && v.cash[p] >= FIELDS[to].price + 60 ? 45 : 0;
  if (lvl === 'mittel') return lap + free > 0;
  const look = (from) => ROLLS.reduce((a, [d, q]) => { const x = mod(from + d); return a + q * ((x < from ? LOHN * 0.6 : 0) + (v.own[x] < 0 && FIELDS[x].price ? Math.min(60, v.cash[p] / 12) : 0)); }, 0) - danger(v, p, from).mean * 1.3;
  return lap + free + look(to) - look(f) > 12;
}

// ---------- Handeln ----------
const listed = (v, l) => l.reduce((a, f) => a + FIELDS[f].price * (v.pawn[f] ? 0.5 : 1), 0);
export function botAnswer(v, lvl) {
  const o = v.offer; const no = { t: 'answer', id: o.id };
  if (offerBlock(v, o.from, o.to, o)) return no;
  const yes = { ...no, yes: true };
  if (lvl === 'leicht') return listed(v, o.give) + o.gm >= (listed(v, o.get) + o.rm) * 0.95 ? yes : no;
  const [his, mine] = gains(v, o);
  const fair = lvl === 'schwer' ? 0.55 : 0.3;
  if (v.cash[v.me] + o.gm - o.rm < 60 && o.rm) return no;
  if (mine > 10 && mine >= his * fair) return yes;
  // Nur das Geld passt nicht: einmal nachfordern, wenn der andere es hat.
  if (o.depth === 0 && !o.rm && o.get.length) {
    for (const plus of [30, 60, 100, 160, 240, 340, 460]) {
      if (v.cash[o.from] < o.gm + plus + 80) break;
      const c = { from: o.to, to: o.from, give: o.get, gm: 0, get: o.give, rm: o.gm + plus };
      const [me, him] = gains(v, c);
      if (him <= 10) break;
      if (me > 10 && me >= him * (fair + 0.1)) return { t: 'counter', id: o.id, give: c.give, gm: 0, get: c.get, rm: c.rm };
    }
  }
  return no;
}
// Ein Geschäft, bei dem beide gewinnen: eine fehlende Bude gegen eine eigene und/oder Geld
function trade(v, lvl, rnd) {
  const p = v.me;
  if (lvl === 'leicht' || v.offers || horizon(v) < 2 || !rnd.chance(lvl === 'schwer' ? 0.5 : 0.3)) return null;
  const mine = stallsOf(v, p); let best = null;
  const wish = OWNABLE.filter((f) => v.own[f] >= 0 && v.own[f] !== p && FIELDS[f].k === 'bude' && countOf(v, p, FIELDS[f].g) > 0);
  const spare = mine.filter((f) => countOf(v, p, FIELDS[f].g) === 1 || FIELDS[f].k === 'halt');
  for (const f of wish) for (const g of [null, ...spare]) {
    if (g !== null && FIELDS[g].g === FIELDS[f].g) continue;
    const q = v.own[f];
    for (const m of [0, 40, 80, 130, 190, 260, 340, 430, 530, -40, -80, -130, -190, -260]) {
      if (m > 0 && v.cash[p] - m < reserve(v, p, lvl) * 0.6) continue;
      const o = { from: p, to: q, give: g === null ? [] : [g], gm: Math.max(0, m), get: [f], rm: Math.max(0, -m) };
      if (offerBlock(v, p, q, o)) continue;
      const [me, him] = gains(v, o);
      if (me < 25 || him < 25 || him < me * 0.6) continue;
      const s = me - 0.35 * him;
      if (s > 0 && (!best || s > best.s)) best = { s, o };
    }
  }
  if (!best) return null;
  const { to, give, gm, get, rm } = best.o;
  return { t: 'offer', to, give, gm, get, rm };
}

// ---------- Das Nötigste ----------
// Für Menschen, deren Zugzeit abgelaufen ist: nichts kaufen, bieten oder tauschen.
export function least(v) {
  const p = v.me;
  if (v.offer) return { t: 'answer', id: v.offer.id };
  switch (v.phase) {
    case 'roll': return { t: 'roll' };
    case 'card': return { t: 'ok' };
    case 'lots': return { t: 'lot', i: 0 };
    case 'auction': return { t: 'bid', f: v.auction.f, n: 0 };
    case 'debt': return raise(v, 'mittel');
    case 'buy': return { t: 'pass' };
    case 'ticket': return { t: 'ticket', use: rent(v, v.pos[p]) > v.cash[p] };
    case 'ride': return { t: 'ride' };
    default: return { t: 'end' };
  }
}
