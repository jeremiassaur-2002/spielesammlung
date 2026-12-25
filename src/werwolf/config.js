// Einstellungen für Werwolf und die Verteilung der Rollen.

// Besondere Rollen in der Reihenfolge, in der sie wegfallen, falls doch einmal zu viele eingeschaltet sind (hinten zuerst).
export const EXTRAS = ['seherin', 'heiler', 'hexe', 'jaeger', 'amor'];
export const DEFAULTS = { woelfe: 0, seherin: true, heiler: true, hexe: true, jaeger: false, amor: false, leiter: 'spielt', tote: 'dorf', zeigen: true, blick: 'wolf', wahl: 'offen', tag: 180, nacht: 45 };
export const TAGE = [0, 120, 180, 300]; // Sekunden für Beratung und Abstimmung, 0: ohne Zeit
export const NAECHTE = [30, 45, 60, 90];

const oneOf = (x, list, def) => (list.includes(x) ? x : def);
export function normalize(raw) {
  const c = raw && typeof raw === 'object' ? raw : {}; const d = DEFAULTS;
  return {
    woelfe: oneOf(c.woelfe, [0, 1, 2, 3, 4], d.woelfe), // 0: passend zur Spielerzahl
    ...Object.fromEntries(EXTRAS.map((k) => [k, typeof c[k] === 'boolean' ? c[k] : d[k]])),
    leiter: oneOf(c.leiter, ['spielt', 'erzaehlt'], d.leiter),
    tote: oneOf(c.tote, ['dorf', 'alles'], d.tote),
    zeigen: typeof c.zeigen === 'boolean' ? c.zeigen : d.zeigen,
    blick: oneOf(c.blick, ['wolf', 'rolle'], d.blick),
    wahl: oneOf(c.wahl, ['offen', 'geheim'], d.wahl),
    tag: oneOf(c.tag, TAGE, d.tag),
    nacht: oneOf(c.nacht, NAECHTE, d.nacht),
  };
}

// So viele wohnen im Dorf: Wer nur erzählt, zählt nicht mit.
export const villagers = (cfg, n) => n - (cfg.leiter === 'erzaehlt' ? 1 : 0);
export const autoWolves = (n) => (n < 7 ? 1 : n < 12 ? 2 : n < 16 ? 3 : 4);
export const wolvesFor = (cfg, n) => cfg.woelfe || autoWolves(n);
export const extrasOf = (cfg) => EXTRAS.filter((k) => cfg[k]);

export function problems(cfg, inRoom) {
  const c = normalize(cfg); const n = villagers(c, inRoom);
  if (n < 5) return ['Mit einem Erzähler braucht es mindestens 6 Leute.'];
  const w = wolvesFor(c, n); const x = extrasOf(c).length;
  if (w * 2 >= n) return [`${w} Werwölfe sind zu viele für ${n} Spieler.`];
  if (w + x > n) return [`${w + x} Rollen sind zu viele für ${n} Spieler. Schalte in den Einstellungen eine aus.`];
  return [];
}

// Die Rollen für n Dorfbewohner, unsortiert gemischt wird später. Geht immer auf, auch mit unpassenden Einstellungen.
export function deal(cfg, n) {
  const w = Math.max(1, Math.min(wolvesFor(cfg, n), Math.ceil(n / 2) - 1));
  const x = extrasOf(cfg).slice(0, n - w);
  return [...Array(w).fill('wolf'), ...x, ...Array(n - w - x.length).fill('dorf')];
}
