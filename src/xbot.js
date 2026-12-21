// Computer-Spieler für Wizard Extreme (Stufe „Normal“): schätzt Stiche je Farbe, spielt auf seine Chips.
import { legal, returnOptions, xTrickWinner, CHIP_COLORS } from './extreme.js';
import { xDeck } from './cards.js';

const suitOf = (c) => c[0];
const valOf = (c) => Number(c.slice(1));
// Gewinnchance einer roten Karte nach Zahl der höheren roten Karten, die andere haben könnten.
const RED = [0.97, 0.82, 0.62, 0.45, 0.3, 0.2, 0.14, 0.1, 0.07, 0.05, 0.04];
export const MAGICIAN_COST = 3.4;

// Karten, die noch bei anderen sein können (nicht auf dieser Hand, noch nicht gespielt), je Farbe.
function unseen(s, seat, hand = s.hands[seat]) {
  const gone = new Set([...hand, ...(s.played || [])]);
  const out = { y: [], b: [], p: [], g: [], r: [] };
  for (const c of xDeck(s.players.length)) if (!gone.has(c)) out[suitOf(c)].push(valOf(c));
  return out;
}

function winChance(card, hand, out) {
  const su = suitOf(card); const v = valOf(card);
  const higher = out[su].filter((x) => x > v).length;
  const len = hand.filter((c) => suitOf(c) === su).length;
  if (su === 'r') return RED[Math.min(higher, RED.length - 1)];
  if (higher === 0) return len >= 5 ? 0.6 : 0.82;
  if (higher === 1) return len >= 2 && len <= 4 ? 0.35 : 0.18;
  if (higher === 2) return len >= 3 && len <= 4 ? 0.12 : 0.04;
  return 0;
}

// Gewünschte Chips je Farbe und geschätzte Strafpunkte ohne Magier – für eine (auch gedachte) Hand.
export function wantsFor(s, seat, hand = s.hands[seat]) {
  const out = unseen(s, seat, hand);
  const want = { y: 0, b: 0, p: 0, g: 0, r: 0 };
  let cost = 0;
  for (const card of hand) {
    const p = winChance(card, hand, out);
    // Chip lohnt sich ab 40 %: offen gebliebener Chip kostet 2, ungewollter Stich 3.
    if (p > 0.4) { want[suitOf(card)]++; cost += (1 - p) * 2; } else cost += p * 3;
  }
  return { want, cost };
}

export function predict(s, seat, L) {
  const { want, cost } = wantsFor(s, seat);
  if (L.magicianFree && cost > MAGICIAN_COST) return { t: 'predict', seat, magician: true };
  const take = {}; const steal = [];
  let whites = L.supply.w;
  const held = s.chips.map((c) => ({ ...c }));
  for (const c of CHIP_COLORS) {
    take[c] = Math.min(want[c], L.supply[c]);
    for (let i = take[c]; i < want[c] && whites > 0; i++) {
      const victims = (L.steal[c] || []).filter((v) => held[v][c] > 0).sort((a, b) => held[b][c] - held[a][c] || a - b);
      if (!victims.length) break;
      steal.push([c, victims[0]]); held[victims[0]][c]--; whites--;
    }
  }
  return { t: 'predict', seat, take, steal };
}

function lowest(cards) { return cards.slice().sort((a, b) => valOf(a) - valOf(b) || (a < b ? -1 : 1))[0]; }
function highest(cards) { return cards.slice().sort((a, b) => valOf(b) - valOf(a) || (a < b ? -1 : 1))[0]; }

// voids (Schwer): wer eine Farbe nachweislich nicht hat, kann sie mit Rot stechen – dann ist die höchste Karte nicht sicher.
export function choosePlay(s, seat, L, voids = null) {
  const plays = L.plays;
  const trick = s.trick.plays;
  const my = s.chips[seat];
  const out = unseen(s, seat);
  const n = s.players.length;
  const rest = [];
  for (let k = trick.length + 1; k < n; k++) rest.push((seat + k - trick.length) % n);
  const canTrump = (su) => voids && su !== 'r' && out.r.length > 0 && rest.some((q) => voids[q].has(su));
  const isTop = (card) => !out[suitOf(card)].some((x) => x > valOf(card)) && !canTrump(trick.length ? suitOf(trick[0].card) : suitOf(card));
  const mag = s.magician === seat;
  if (!trick.length) {
    if (!mag) {
      // Sichere Stiche in gewünschten Farben einsammeln.
      const cash = plays.filter((c) => isTop(c) && returnOptions(my, suitOf(c), c).length && (suitOf(c) !== 'r' || my.r > 0 || my.w > 0));
      if (cash.length) return highest(cash);
    }
    const free = plays.filter((c) => suitOf(c) !== 'r' && (mag || !my[suitOf(c)]));
    if (free.length) return lowest(free);
    const nonRed = plays.filter((c) => suitOf(c) !== 'r');
    return lowest(nonRed.length ? nonRed : plays);
  }
  const led = suitOf(trick[0].card);
  const beats = (card) => xTrickWinner([...trick, { seat, card }]) === seat;
  const last = trick.length === s.players.length - 1;
  const winners = plays.filter(beats);
  const losers = plays.filter((c) => !beats(c));
  let wanted;
  if (mag) {
    // Der Magier gewinnt nur, um anderen einen vorhergesagten Stich wegzunehmen.
    const cur = xTrickWinner(trick);
    const curCard = trick.find((p) => p.seat === cur).card;
    wanted = returnOptions(s.chips[cur], led, curCard).length ? winners : [];
  } else wanted = winners.filter((c) => returnOptions(my, led, c).length);
  if (wanted.length) {
    if (last) return lowest(wanted);
    const safe = wanted.filter(isTop);
    return safe.length ? lowest(safe) : lowest(wanted);
  }
  if (losers.length) {
    const nonRed = losers.filter((c) => suitOf(c) !== 'r');
    return highest(nonRed.length ? nonRed : losers);
  }
  return lowest(plays);
}

export function xBotAction(s, seat) {
  const L = legal(s);
  if (L.seat !== seat) throw new Error('Bot ist nicht am Zug');
  if (L.phase === 'predict') return predict(s, seat, L);
  if (L.phase === 'play') return { t: 'play', seat, card: choosePlay(s, seat, L) };
  if (L.phase === 'return') return { t: 'return', seat, chip: L.options[0] };
  throw new Error('Keine Bot-Aktion in Phase ' + L.phase);
}

// Stufe „Mittel“ für Wizard Extreme.
export const xMittelAction = xBotAction;
