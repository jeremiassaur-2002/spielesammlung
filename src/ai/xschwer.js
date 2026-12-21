// Stufe „Schwer“ für Wizard Extreme: Vorhersage per kurzer Simulation (höchstens 8 Verteilungen); beim Spielen wie
// Mittel (zählt gespielte Karten), dazu Fehlfarben: Eine höchste Karte gilt nicht als sicher, wenn ein späterer
// Spieler die Farbe nachweislich nicht hat und noch Rot im Spiel ist.
import { legal } from '../extreme.js';
import { xBotAction, choosePlay } from '../xbot.js';
import { xKnowledge } from './xknow.js';
import { choosePredict } from './xexperte.js';

const PREDICT_WORLDS = 8;

export function xSchwerAction(s, seat) {
  const L = legal(s);
  if (L.seat !== seat) throw new Error('Bot ist nicht am Zug');
  if (L.phase === 'predict') return choosePredict(s, seat, L, PREDICT_WORLDS);
  if (L.phase === 'play') return { t: 'play', seat, card: choosePlay(s, seat, L, xKnowledge(s, seat).voids) };
  return xBotAction(s, seat);
}
