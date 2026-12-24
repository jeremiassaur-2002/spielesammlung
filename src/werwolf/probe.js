// Testspieler für die Testfassung, wenn man allein im Raum ist. In echten Partien gibt es keine Computer als Mitspieler.
// Sie sehen wie alle nur die Sicht ihres Platzes.
import { nightMove, secretOf, targetsOf } from './rules.js';

export const PROBE_NAMEN = ['Ada', 'Bela', 'Cleo', 'Dino', 'Elif', 'Finn', 'Gesa', 'Hugo'];

export function probe(v, lvl, rnd) {
  const x = secretOf(v); const list = targetsOf(v, x);
  const any = (l = list) => (l.length ? rnd.pick(l) : -1);
  if (v.phase === 'rolle') return { t: 'rolle' };
  if (v.phase === 'schuss') return { t: 'schuss', z: any() };
  if (v.phase === 'nacht') {
    if (x.r === 'wolf') {
      const seen = (x.o || []).map((o) => o[1]).filter((z) => z >= 0);
      return nightMove(seen.length ? seen[0] : any(), -1, false, true);
    }
    if (x.r === 'amor' && v.n === 1) { const [a, b] = rnd.shuffle(list); return nightMove(a, b, false, true); }
    if (x.r === 'seherin') { const known = (x.seen || []).map((s) => s[0]); const fresh = list.filter((z) => !known.includes(z)); return nightMove(any(fresh.length ? fresh : list), -1, false, true); }
    return nightMove(any(), -1, false, true);
  }
  if (v.phase === 'hexe') {
    if (x.r !== 'hexe') return nightMove(any(), -1, false, true);
    const heal = x.trank.heil && x.opfer >= 0 && rnd.chance(0.5);
    const kill = !heal && x.trank.gift && rnd.chance(0.25) ? any(list.filter((z) => z !== x.opfer)) : -1;
    return nightMove(any(), kill, heal, true);
  }
  // Abstimmung: Die Seherin nutzt ihr Wissen, Wölfe verschonen Wölfe, die anderen hängen sich gern an eine Stimme an.
  const bad = (x.seen || []).filter((s) => s[1] === 1 || s[1] === 'wolf').map((s) => s[0]).filter((z) => list.includes(z));
  if (bad.length) return { t: 'wahl', z: bad[0] };
  const free = list.filter((z) => !(x.m || []).includes(z) && z !== x.lieb);
  const others = (v.votes || []).filter((z) => z !== null && free.includes(z));
  if (others.length && rnd.chance(0.55)) return { t: 'wahl', z: rnd.pick(others) };
  return { t: 'wahl', z: rnd.chance(0.12) ? -1 : any(free) };
}
