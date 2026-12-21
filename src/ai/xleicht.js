// Stufe „Leicht“ für Wizard Extreme: wie Mittel, mit absichtlichen Fehlern
// (ein Chip zu viel oder zu wenig, ab und zu eine beliebige Karte, Rückgabe zufällig).
import { legal, CHIP_COLORS } from '../extreme.js';
import { hash32, makeRng, randInt } from '../rng.js';
import { xBotAction } from '../xbot.js';

const PREDICT_SLIP = 45;
const PLAY_SLIP = 35;

export function xLeichtAction(s, seat) {
  const rng = makeRng(hash32(s.seed, s.round, s.actionCount, seat, 0x1ee8));
  const L = legal(s);
  const base = xBotAction(s, seat);
  if (L.phase === 'predict') {
    if (base.magician || randInt(rng, 100) >= PREDICT_SLIP) return base;
    const c = CHIP_COLORS[randInt(rng, CHIP_COLORS.length)];
    const take = { ...base.take };
    const steal = base.steal.slice();
    if (randInt(rng, 2)) {
      if (L.supply[c] - (take[c] || 0) <= 0) return base;
      take[c] = (take[c] || 0) + 1;
    } else if ((take[c] || 0) > 0) take[c]--;
    else {
      const i = steal.findIndex((x) => x[0] === c);
      if (i < 0) return base;
      steal.splice(i, 1);
    }
    return { t: 'predict', seat, take, steal };
  }
  if (L.phase === 'play' && L.plays.length > 1 && randInt(rng, 100) < PLAY_SLIP) {
    return { t: 'play', seat, card: L.plays[randInt(rng, L.plays.length)] };
  }
  if (L.phase === 'return') return { t: 'return', seat, chip: L.options[randInt(rng, L.options.length)] };
  return base;
}
