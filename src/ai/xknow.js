// Was ein Platz in Wizard Extreme wissen darf. Alle Karten sind verteilt: ungesehen = fremde Hände zusammen.
// Fehlfarben: Die Stiche der Runde stehen in s.played (je n Karten); Sitze ergeben sich aus dem ersten
// Ausspieler links vom Geber und danach jeweils dem Stichgewinner.
import { xDeck } from '../cards.js';
import { xTrickWinner } from '../extreme.js';

export function xKnowledge(s, me) {
  const n = s.players.length;
  const own = s.hands[me].slice();
  const gone = new Set([...own, ...s.played]);
  const unseen = xDeck(n).filter((c) => !gone.has(c));
  const voids = Array.from({ length: n }, () => new Set());
  const note = (plays) => {
    const led = plays[0].card[0];
    for (const p of plays.slice(1)) if (p.card[0] !== led) voids[p.seat].add(led);
  };
  const done = s.played.length - s.trick.plays.length;
  let leader = (s.dealer + 1) % n;
  for (let i = 0; i + n <= done; i += n) {
    const plays = s.played.slice(i, i + n).map((card, j) => ({ seat: (leader + j) % n, card }));
    note(plays);
    leader = xTrickWinner(plays);
  }
  if (s.trick.plays.length) note(s.trick.plays);
  return { me, n, own, unseen, voids, sizes: s.hands.map((h) => h.length) };
}
