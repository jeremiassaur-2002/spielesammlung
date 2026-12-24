// Noch ein Wurf: Einstellungen und ihre Prüfung (rein, ohne Oberfläche).
export const PEAKS = [2, 3, 4];
export const TIMERS = [0, 20, 40, 60];
export const STAND_INS = ['leicht', 'mittel', 'schwer'];
export const DICE_WAYS = ['schuetteln', 'knopf', 'beides'];
export const MIN = 2;
export const MAX = 6;
export const RULES = {
  jump: { name: 'Besetzte Stufen überspringen', on: 'Steht auf der nächsten Stufe schon ein Lager, steigst du gleich daran vorbei. Aus: Mehrere dürfen auf derselben Stufe lagern.' },
  chance: { name: 'Chance in Prozent', on: 'Zeigt allen, wie wahrscheinlich der nächste Wurf gut geht.' },
};
export const WORDS = { 2: 'Zwei', 3: 'Drei', 4: 'Vier' };

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const one = (list, x, d) => (list.includes(x) ? x : d);
  return {
    peaks: one(PEAKS, r.peaks, 3),
    jump: r.jump === true,
    chance: r.chance === true,
    dice: one(DICE_WAYS, r.dice, 'beides'),
    timer: one(TIMERS, r.timer, 0),
    standIn: one(STAND_INS, r.standIn, 'mittel'),
  };
}

export function problems(cfg, n) {
  if (n < MIN) return ['Es braucht mindestens 2 Spieler. Lade Freunde ein oder nimm Computer dazu.'];
  if (n > MAX) return ['Mehr als 6 Spieler passen nicht auf den Berg.'];
  return [];
}

export function chips(cfg) {
  const c = normalize(cfg);
  const out = [WORDS[c.peaks] + ' Gipfel gewinnen', { schuetteln: 'Würfeln durch Schütteln', knopf: 'Würfeln per Knopf', beides: 'Schütteln oder Knopf' }[c.dice]];
  if (c.jump) out.push(RULES.jump.name);
  if (c.chance) out.push('Chance sichtbar');
  if (c.timer) out.push(c.timer + ' s Zugzeit');
  return out;
}
