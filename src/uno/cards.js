// Uno: Kartensätze der Versionen und Namen. Reine Daten, ohne Oberfläche.
// Ein Kartenbild ist "farbe:zeichen", z. B. "r:7", "b:skip" oder "w:wd4" (w = Joker ohne Farbe).

export const LIGHT = ['r', 'y', 'g', 'b'];
export const DARK = ['p', 't', 'o', 'v'];
export const COLOR_NAMES = { r: 'Rot', y: 'Gelb', g: 'Grün', b: 'Blau', p: 'Pink', t: 'Türkis', o: 'Orange', v: 'Lila' };

export const colorOf = (f) => (f[0] === 'w' ? null : f[0]);
export const symOf = (f) => f.slice(2);
export const isWild = (f) => f[0] === 'w';
export const isNum = (f) => /^\d$/.test(symOf(f));

// draw: Karten für den Nächsten · pts: Wertung am Rundenende · text: Kurzregel für das Kartenblatt
export const SYMS = {
  skip: { name: 'Aussetzen', pts: 20, text: 'Der nächste Spieler setzt aus.' },
  rev: { name: 'Richtungswechsel', pts: 20, text: 'Die Spielrichtung dreht sich um. Zu zweit bist du gleich noch einmal dran.' },
  d1: { name: '+1', pts: 10, draw: 1, text: 'Der Nächste zieht 1 Karte und setzt aus.' },
  d2: { name: '+2', pts: 20, draw: 2, text: 'Der Nächste zieht 2 Karten und setzt aus.' },
  d4: { name: '+4', pts: 20, draw: 4, text: 'Der Nächste zieht 4 Karten und setzt aus. Diese +4 hat eine Farbe und muss passen.' },
  d5: { name: '+5', pts: 20, draw: 5, text: 'Der Nächste zieht 5 Karten und setzt aus.' },
  all: { name: 'Alle ablegen', pts: 20, text: 'Du legst alle deine Karten dieser Farbe auf einmal ab.' },
  every: { name: 'Alle aussetzen', pts: 30, text: 'Alle anderen setzen aus, du bist gleich noch einmal dran.' },
  flip: { name: 'Flip', pts: 20, text: 'Alles wird umgedreht: Ablage, Stapel und alle Handkarten. Weiter geht es auf der anderen Seite.' },
  h2: { name: 'Drück 2 Mal', pts: 20, press: 2, text: 'Der Nächste drückt zweimal auf den Kartenwerfer und setzt aus.' },

  w: { name: 'Farbenwahl', pts: 50, text: 'Passt immer. Du bestimmst die Farbe.' },
  wd2: { name: 'Farbenwahl +2', pts: 50, draw: 2, text: 'Du bestimmst die Farbe, der Nächste zieht 2 Karten und setzt aus. Eigentlich nur erlaubt, wenn du keine Karte der liegenden Farbe hast.' },
  wd4: { name: 'Farbenwahl +4', pts: 50, draw: 4, text: 'Du bestimmst die Farbe, der Nächste zieht 4 Karten und setzt aus. Eigentlich nur erlaubt, wenn du keine Karte der liegenden Farbe hast.' },
  wdc: { name: 'Farbe ziehen', pts: 60, until: true, text: 'Du bestimmst die Farbe. Der Nächste zieht, bis diese Farbe kommt, und setzt aus. Eigentlich nur erlaubt, wenn du keine Karte der liegenden Farbe hast.' },
  wr4: { name: 'Richtungswechsel +4', pts: 50, draw: 4, text: 'Du bestimmst die Farbe, die Richtung dreht sich um, und der dann Nächste zieht 4 Karten. Zu zweit trifft es dich selbst, außer du legst damit eine Strafe zurück.' },
  wd6: { name: 'Farbenwahl +6', pts: 50, draw: 6, text: 'Du bestimmst die Farbe, der Nächste zieht 6 Karten und setzt aus.' },
  wd10: { name: 'Farbenwahl +10', pts: 50, draw: 10, text: 'Du bestimmst die Farbe, der Nächste zieht 10 Karten und setzt aus.' },
  wroul: { name: 'Farbroulette', pts: 50, text: 'Der Nächste nennt eine Farbe und deckt Karten auf, bis sie kommt. Alle aufgedeckten Karten nimmt er auf und setzt aus.' },
  whit: { name: 'Kartenwerferwahl', pts: 50, target: true, text: 'Du bestimmst die Farbe und einen Mitspieler. Für ihn drückst du zweimal auf den Kartenwerfer.' },
  wlc: { name: 'Lügner-Probe', pts: 50, text: 'Du nennst eine Farbe. Alle anderen legen verdeckt eine Karte und behaupten, sie habe diese Farbe. Du deckst auf, wem du nicht glaubst.' },

  wteam: { name: 'Team-Joker', pts: 50, text: 'Du bestimmst die Farbe, und dein Partner ist sofort dran. Kann er nicht legen, ziehst du 2 Karten.' },
  wt4: { name: 'Team-Joker +4', pts: 50, text: 'Du bestimmst die Farbe. Der Nächste und sein Partner ziehen je 2 Karten, der Nächste setzt aus.' },

  aw: { name: 'Joker', pts: 20, text: 'Hat keine Wirkung und passt immer, wie alle Karten in dieser Version.' },
  arev: { name: 'Richtungswechsel', pts: 50, text: 'Die Spielrichtung dreht sich um. Zu zweit bist du gleich noch einmal dran.' },
  askip: { name: 'Aussetzen', pts: 50, text: 'Der nächste Spieler setzt aus.' },
  askip2: { name: 'Zwei aussetzen', pts: 50, text: 'Die nächsten zwei Spieler setzen aus.' },
  ad2: { name: '+2', pts: 50, draw: 2, text: 'Der Nächste zieht 2 Karten und setzt aus.' },
  ad4: { name: '+4', pts: 50, draw: 4, text: 'Der Nächste zieht 4 Karten und setzt aus.' },
  at2: { name: 'Ziel +2', pts: 50, target: true, text: 'Du bestimmst einen Mitspieler, der 2 Karten zieht. Er setzt nicht aus.' },
  aswap: { name: 'Zwangstausch', pts: 50, target: true, text: 'Du musst deine ganze Hand mit einem Mitspieler tauschen. Ist es deine letzte Karte, gewinnt der andere.' },
};

export function faceName(f) {
  const c = colorOf(f);
  const s = symOf(f);
  const n = SYMS[s] ? SYMS[s].name : s;
  return c ? COLOR_NAMES[c] + ' ' + n : n;
}

const times = (n, x) => Array.from({ length: n }, () => x);
const per = (colors, list) => colors.flatMap((c) => list.flatMap(([s, n]) => times(n, c + ':' + s)));
const wilds = (list) => list.flatMap(([s, n]) => times(n, 'w:' + s));
const nums = (from, zero = 2) => Array.from({ length: 10 - from }, (_, i) => [String(i + from), i + from === 0 ? zero : 2]);

// 108 Karten wie in der klassischen Schachtel.
const KLASSIK = [...per(LIGHT, [...nums(0, 1), ['skip', 2], ['rev', 2], ['d2', 2]]), ...wilds([['w', 4], ['wd4', 4]])];
// 112 Karten, jede mit heller und dunkler Seite.
const FLIP_L = [...per(LIGHT, [...nums(1), ['d1', 2], ['rev', 2], ['skip', 2], ['flip', 2]]), ...wilds([['w', 4], ['wd2', 4]])];
const FLIP_D = [...per(DARK, [...nums(1), ['d5', 2], ['rev', 2], ['every', 2], ['flip', 2]]), ...wilds([['w', 4], ['wdc', 4]])];
// 112 Karten zum Kartenwerfer.
const EXTREME = [...per(LIGHT, [...nums(1), ['h2', 2], ['rev', 2], ['skip', 2], ['all', 2]]), ...wilds([['w', 4], ['whit', 4]])];
// 168 Karten. Mattel nennt nur die Gesamtzahl; diese Aufteilung geben zwei Regelseiten übereinstimmend an.
const NOMERCY = [...per(LIGHT, [...nums(0), ['skip', 3], ['every', 2], ['rev', 3], ['d2', 3], ['d4', 2], ['all', 3]]), ...wilds([['wr4', 8], ['wd6', 4], ['wd10', 4], ['wroul', 8]])];
// 112 Karten. Die 1 bis 5 tragen je Farbe einmal das Tausch-Zeichen (Marke 1).
const TEAMS_SWAP = per(LIGHT, ['1', '2', '3', '4', '5'].map((x) => [x, 1]));
const TEAMS = [...per(LIGHT, [...['1', '2', '3', '4', '5'].map((x) => [x, 1]), ...['6', '7', '8', '9'].map((x) => [x, 2]), ['skip', 2], ['rev', 2], ['d2', 2]]), ...wilds([['w', 4], ['wteam', 8], ['wt4', 4]])];
const LIAR_OPEN = [...per(LIGHT, Array.from({ length: 10 }, (_, i) => [String(i), 1])), ...wilds([['wlc', 6]])];
const LIAR_HIDDEN = [...per(LIGHT, [...Array.from({ length: 10 }, (_, i) => [String(i), 1]), ['d2', 2], ['rev', 2], ['skip', 2]]), ...wilds([['wd4', 2]])];
const WILD = wilds([['aw', 54], ['arev', 14], ['askip', 14], ['askip2', 6], ['ad2', 10], ['ad4', 6], ['at2', 4], ['aswap', 4]]);

// Liefert { faces, dark, mark }: Vorderseiten je Kartennummer, bei Flip die Rückseiten, mark = 1 für
// Lügenkarten (Liar) und Karten mit Tausch-Zeichen (Teams).
// Bei Flip mischt die Engine die Rückseiten zu, damit niemand von einer Seite auf die andere schließen kann.
export function buildDeck(variant, copies = 1) {
  const rep = (a) => Array.from({ length: copies }, () => a).flat();
  const marked = (plain, special) => ({ faces: rep([...plain, ...special]), dark: null, mark: rep([...plain.map(() => 0), ...special.map(() => 1)]) });
  if (variant === 'flip') return { faces: rep(FLIP_L), dark: rep(FLIP_D), mark: null };
  if (variant === 'liar') return marked(LIAR_OPEN, LIAR_HIDDEN);
  if (variant === 'teams') return marked(TEAMS, TEAMS_SWAP);
  const plain = { klassik: KLASSIK, extreme: EXTREME, nomercy: NOMERCY, wild: WILD }[variant];
  if (!plain) throw new Error('Unbekannte Uno-Version: ' + variant);
  return { faces: rep(plain), dark: null, mark: null };
}

// Gibt es diese Vorderseite überhaupt? Für Angaben, die über das Netz kommen.
const KNOWN = new Set([KLASSIK, FLIP_L, FLIP_D, EXTREME, NOMERCY, TEAMS, TEAMS_SWAP, LIAR_OPEN, LIAR_HIDDEN, WILD].flat());
export const isFace = (f) => typeof f === 'string' && KNOWN.has(f);

// Was man in „Liar“ von einer verdeckten Karte behaupten darf.
export const CLAIMS = [...new Set(LIAR_HIDDEN)];

export function pointsOf(f, variant) {
  const s = symOf(f);
  if (isNum(f)) return Number(s);
  if (variant === 'extreme' && s === 'all') return 30;
  if (variant === 'nomercy') return isWild(f) ? 50 : 20;
  if (variant === 'flip' && s === 'w') return 40;
  return SYMS[s].pts;
}
