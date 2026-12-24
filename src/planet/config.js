// Planetensiedler: Einstellungen und ihre Prüfung (rein, ohne Oberfläche).
export const PLANETS = ['auto', 'normal', 'gross'];
export const TARGETS = [6, 8, 10];
export const TIMERS = [0, 60, 90, 150];
export const STAND_INS = ['leicht', 'mittel', 'schwer'];
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const GOAL_MODES = ['zufall', 'fest']; // Meilensteine: je Partie drei zufällige oder immer dieselben
export const WORLDS = ['neu', 'fest']; // Planet: je Partie neu geformt oder immer derselbe

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    planet: PLANETS.includes(r.planet) ? r.planet : 'auto',
    target: TARGETS.includes(r.target) ? r.target : 10,
    world: WORLDS.includes(r.world) ? r.world : 'neu',
    goals: GOAL_MODES.includes(r.goals) ? r.goals : 'zufall',
    timer: TIMERS.includes(r.timer) ? r.timer : 0,
    standIn: STAND_INS.includes(r.standIn) ? r.standIn : 'mittel',
  };
}

// Ab 5 Spielern ist der große Planet voreingestellt.
export const sizeFor = (cfg, n) => (cfg.planet === 'auto' ? (n >= 5 ? 'gross' : 'normal') : cfg.planet);

export function problems(cfg, n) {
  if (n < MIN_PLAYERS) return ['Zum Siedeln braucht ihr mindestens zwei. Lade Freunde ein oder nimm Computer dazu.'];
  if (n > MAX_PLAYERS) return ['Auf den Planeten passen höchstens 6 Spieler.'];
  return [];
}

export function chips(cfg, n) {
  const c = normalize(cfg);
  const out = [`Bis ${c.target} Punkte`];
  out.push(c.planet === 'gross' || (c.planet === 'auto' && n >= 5) ? 'Großer Planet' : c.planet === 'normal' ? 'Normaler Planet' : 'Planet nach Spielerzahl');
  if (c.world === 'fest') out.push('Immer derselbe Planet');
  if (c.goals === 'fest') out.push('Feste Meilensteine');
  if (c.timer) out.push(`${c.timer} s Zugzeit`);
  out.push('2–6 Spieler');
  return out;
}
