// Uno: Versionen, Hausregeln und ihre Prüfung (rein, ohne Oberfläche).
import { nameOf } from '../names.js';
export const VARIANTS = ['klassik', 'flip', 'extreme', 'nomercy', 'teams', 'liar', 'wild'];
export const VARIANT_INFO = {
  klassik: { name: 'Klassisch', short: 'Das Original mit +2 und +4.' },
  flip: { name: 'Flip', short: 'Karten mit zwei Seiten. Die dunkle ist gemein.' },
  extreme: { name: 'Extreme', short: 'Statt zu ziehen drückst du auf den Kartenwerfer.' },
  nomercy: { name: 'No Mercy', short: '+6, +10 und raus, wer 25 Karten hat.' },
  teams: { name: 'Teams', short: 'Zwei gegen zwei. Dein Partner sitzt gegenüber.' },
  liar: { name: 'Liar', short: 'Karten verdeckt legen, behaupten, erwischen.' },
  wild: { name: 'All Wild', short: 'Jede Karte ist ein Joker, alles passt immer.' },
};

// Welche Hausregeln es je Version gibt und wie sie am Anfang stehen.
// Stapeln ist von Anfang an an, der Rest folgt der offiziellen Regel der Version.
export const RULES = {
  klassik: { stack: true, until: false, jump: false, seven0: false, doubt: true },
  flip: { stack: true, until: false, jump: false, doubt: true },
  extreme: { stack: true, jump: false },
  nomercy: { stack: true, until: true, jump: false, seven0: true },
  teams: { stack: true, until: false, jump: false },
  liar: { seven0: true },
  wild: { stack: true },
};
export const RULE_INFO = {
  stack: { name: 'Stapeln', on: 'Eine Ziehkarte mit gleich vielen oder mehr Karten gibt die Strafe weiter.' },
  until: { name: 'Ziehen, bis etwas passt', on: 'Wer nicht legen kann, zieht so lange, bis eine Karte passt, und legt sie.' },
  jump: { name: 'Dazwischenwerfen', on: 'Wer genau die gleiche Karte hat, darf sie jederzeit legen. Danach geht es bei ihm weiter.' },
  seven0: { name: '7 tauscht, 0 gibt weiter', on: 'Bei 7 tauschst du die Hand mit jemandem, bei 0 geben alle ihre Hand in Spielrichtung weiter.' },
  doubt: { name: 'Joker anzweifeln', on: 'Hatte der andere doch die passende Farbe, zieht er selbst. Sonst ziehst du 2 Karten mehr.' },
  uno: { name: 'UNO selbst rufen', on: 'Mit einem Knopf. Wer ihn vergisst und erwischt wird, zieht 2 Karten. Aus: Die App ruft für dich.' },
};
export const TARGETS = [200, 500, 1000];
export const TIMERS = [0, 20, 40, 60, 90];
export const STAND_INS = ['leicht', 'mittel', 'schwer'];
export const MAX_PLAYERS = 16;

export const minPlayers = (variant) => (variant === 'teams' ? 4 : 2);

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const variant = VARIANTS.includes(r.variant) ? r.variant : 'klassik';
  const out = { variant };
  for (const [k, d] of Object.entries(RULES[variant])) out[k] = typeof r[k] === 'boolean' ? r[k] : d;
  out.uno = r.uno === true;
  out.length = r.length === 'punkte' ? 'punkte' : 'runde';
  out.target = TARGETS.includes(r.target) ? r.target : variant === 'nomercy' ? 1000 : 500;
  out.timer = TIMERS.includes(r.timer) ? r.timer : 0;
  out.standIn = STAND_INS.includes(r.standIn) ? r.standIn : 'mittel';
  return out;
}

// Andere Version gewählt: ihre eigenen Regeln gelten wieder, Länge und Zugzeit bleiben.
export function withVariant(cfg, variant) {
  const { length, timer, standIn, uno } = normalize(cfg);
  return normalize({ variant, length, timer, standIn, uno });
}

export function problems(cfg, n) {
  const c = normalize(cfg);
  if (n < 2) return [nameOf('uno') + ' geht ab 2 Spielern. Lade Freunde ein oder nimm Computer dazu.'];
  if (n > MAX_PLAYERS) return [nameOf('uno') + ' geht mit höchstens 16 Spielern.'];
  if (c.variant === 'teams' && (n < 4 || n % 2)) return [nameOf('uno') + ' Teams braucht eine gerade Zahl ab 4 Spielern, weil immer zwei zusammenspielen.'];
  return [];
}

export function chips(cfg) {
  const c = normalize(cfg);
  const out = [nameOf('uno') + ' ' + VARIANT_INFO[c.variant].name];
  for (const k of Object.keys(RULES[c.variant])) if (c[k]) out.push(RULE_INFO[k].name);
  if (c.uno) out.push('UNO selbst rufen');
  out.push(c.length === 'punkte' ? `Bis ${c.target} Punkte` : 'Einzelne Runde');
  if (c.timer) out.push(`${c.timer} s Zugzeit`);
  out.push(c.variant === 'teams' ? '4–16 Spieler, gerade Zahl' : '2–16 Spieler');
  return out;
}

// Zweiter Kartensatz, wenn einer für so viele Hände zu knapp wird.
export const deckCopies = (variant, n) => (n > (variant === 'nomercy' || variant === 'liar' ? 8 : 10) ? 2 : 1);
