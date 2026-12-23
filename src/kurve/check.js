// Eingangskontrolle: Alles, was andere Handys schicken, wird hier geprüft und neu aufgebaut.
// Nur Zahlen in erlaubten Grenzen und bekannte Powerups kommen durch, nie fremder Text (der landet sonst im Bildschirm).
import { FIELD, SIZE, SPEED, POWERS, ITEM_MAX } from './rules.js';

export const MAX_TICKS = 60 * 60 * 15; // eine Runde dauert höchstens 15 Minuten
const MAX_FX = 600;
const PHASES = ['ready', 'count', 'run', 'pause', 'end', 'over'];

const num = (v, lo, hi) => (typeof v === 'number' && v >= lo && v <= hi ? v : null); // NaN fällt durch beide Vergleiche
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const BIG = 1e9, VER = 2 ** 50; // Fassungen dürfen springen, siehe Session.outbid
const isPow = (p) => typeof p === 'string' && Object.hasOwn(POWERS, p);
const bad = () => { throw new Error('ungültig'); };
const need = (v) => (v === null || v === undefined ? bad() : v);
const list = (a, max, fn) => (Array.isArray(a) && a.length <= max ? a.map(fn) : bad());
const place = (p) => (Array.isArray(p) && p.length === 3 ? [need(num(p[0], 0, FIELD)), need(num(p[1], 0, FIELD)), need(num(p[2], -BIG, BIG))] : bad());

function effect(f, n) {
  if (!Array.isArray(f) || !isPow(f[1])) bad();
  const out = [need(int(f[0], 1, BIG)), f[1], need(int(f[2], 0, n - 1)), need(int(f[3], 0, MAX_TICKS))];
  if (f[1] === 'b_clear') { if (!Array.isArray(f[4]) || f[4].length !== n) bad(); out.push(f[4].map((c) => need(int(c, 0, MAX_TICKS)))); }
  if (f[1] === 'r_swap') { if (!Array.isArray(f[4])) bad(); out.push([need(int(f[4][0], 0, n - 1)), place(f[4][1]), place(f[4][2])]); }
  return out;
}

// Stand des Schiedsrichters für n Plätze, oder null.
export function cleanState(S, n) {
  try {
    if (!S || typeof S !== 'object' || !PHASES.includes(S.ph)) return null;
    const seats = (a, lo, hi) => (Array.isArray(a) && a.length === n ? a.map((v) => need(int(v, lo, hi))) : bad());
    const out = {
      v: need(int(S.v, 1, VER)), by: need(int(S.by, 0, n - 1)), r: need(int(S.r, 1, BIG)), no: need(int(S.no, 1, BIG)), ph: S.ph,
      st: Array.isArray(S.st) && S.st.length === n ? S.st.map(place) : bad(),
      sc: seats(S.sc, 0, BIG), al: seats(S.al, 0, 1), dt: seats(S.dt, 0, MAX_TICKS), why: seats(S.why, 0, 3), sd: need(int(S.sd, 0, 2 ** 31)),
      it: list(S.it, ITEM_MAX + 5, (i) => (Array.isArray(i) && isPow(i[1]) ? [need(int(i[0], 1, BIG)), i[1], need(num(i[2], 0, FIELD)), need(num(i[3], 0, FIELD))] : bad())),
      fx: list(S.fx, MAX_FX, (f) => effect(f, n)),
      more: list(S.more, 60, (t) => need(int(t, 0, MAX_TICKS + 60))),
      id: need(int(S.id, 1, BIG)), T: need(int(S.T, 0, MAX_TICKS)), cd: need(int(S.cd, 0, 600)),
      win: S.win === null ? null : need(int(S.win, 0, n - 1)),
    };
    if ((out.ph === 'over') !== (out.win !== null)) return null;
    return out;
  } catch { return null; }
}

// Ein Stück Linie: [Platz, ab Schritt f, letzter Schritt t, Richtung, Punkte (x, y, Dicke in Zehnteln)].
function line(q, n) {
  if (!Array.isArray(q) || q.length !== 5) return null;
  const i = int(q[0], 0, n - 1), f = int(q[1], 0, MAX_TICKS), t = int(q[2], 0, MAX_TICKS), h = num(q[3], -BIG, BIG), p = q[4];
  if (i === null || f === null || t === null || h === null) return null;
  if (!Array.isArray(p) || p.length > 900 || p.length % 3 || !p.every((v) => Number.isInteger(v) && v >= -400 && v <= FIELD * 10 + 400)) return null;
  return { i, f, t, h: h / 1000, p };
}

// Paket eines anderen Handys, oder null.
//   sv Fassung des Stands, r Runde, a wie weit der Absender jede Linie kennt, lines Linien, d ausgeschieden,
//   k berührte Powerups, here wer beim Spielleiter verbunden ist
export function cleanPacket(m, n, gameId) {
  if (!m || typeof m !== 'object' || m.g !== gameId) return null;
  const sv = int(m.sv, 0, VER), r = int(m.r, 0, BIG);
  if (sv === null || r === null) return null;
  return {
    sv, r, S: m.S ? cleanState(m.S, n) : null, d: m.d === 1, here: int(m.o, 0, 2 ** n - 1),
    a: Array.isArray(m.a) && m.a.length === n && m.a.every((v) => int(v, 0, MAX_TICKS) !== null) ? m.a : null,
    lines: Array.isArray(m.q) && m.q.length <= n ? m.q.map((q) => line(q, n)).filter(Boolean) : [],
    k: Array.isArray(m.k) ? m.k.slice(0, ITEM_MAX).filter((k) => int(k, 1, BIG) !== null) : [],
  };
}

const REACH = SPEED * 4 + 1;
// Liniendicke eines empfangenen Stücks: Striche, die weiter reichen, als man in einem Schritt fahren kann, werden zur Lücke.
export function cleanWidth(a, b, w) {
  if (w <= 0 || w > SIZE * 4 + 0.1) return 0;
  return Math.hypot(b[0] - a[0], b[1] - a[1]) <= REACH ? w : 0;
}
