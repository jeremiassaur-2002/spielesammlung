// Aussehen und Namen der Karten: französisches Blatt (gemeinsame Karten der App) oder deutsches, hier selbst gezeichnet.
import { SUIT_NAMES, RANK_NAMES, rankOf, suitOf } from '../deck.js';
import { PIPS, backParts, cardParts } from '../ui/karten.js';

const FACE = 'font-family="Lilita One, Alegreya Sans, sans-serif"';
const HOLZ = '#6b4312'; const GRUEN = '#27702f'; const ROT = '#cf2140'; const GOLD = '#8f5a00';
const FARBE = { k: HOLZ, p: GRUEN, h: ROT, r: GOLD };
// Farbzeichen um 0/0, etwa 20 × 22 groß.
const ZEICHEN = {
  k: `<path d="M0-13v5" stroke="${HOLZ}" stroke-width="3" stroke-linecap="round"/><path d="M-7-2C-7 6-3 9 0 12 3 9 7 6 7-2Z" fill="#d99a2b"/><path d="M-10-1C-10-8-5-10 0-10S10-8 10-1Z" fill="${HOLZ}"/>`,
  p: `<path d="M0-12C9-7 12 3 4 7 2 8 1 7 0 6-1 7-2 8-4 7-12 3-9-7 0-12Z" fill="#3c9a45"/><path d="M0-7v18" stroke="${GRUEN}" stroke-width="2.4" stroke-linecap="round"/><path d="M0 3-5-1M0-1 4-4" stroke="${GRUEN}" stroke-width="1.6" stroke-linecap="round"/>`,
  h: `<g fill="${ROT}">${PIPS.h}</g>`,
  r: `<path d="M-3-11h6v4h-6Z" fill="${GOLD}"/><circle r="9" fill="#f0b429" stroke="${GOLD}" stroke-width="1.6"/><path d="M-9 0h18" stroke="${GOLD}" stroke-width="2.4"/><circle cy="4" r="1.8" fill="#5c3a00"/><path d="M0 5v4" stroke="#5c3a00" stroke-width="1.6"/>`,
};
const KLEID = { k: '#7a4f1a', p: '#2f8a3a', h: '#c5283f', r: '#d9971a' };
// Unter mit Federhut und Zeichen unten, Ober mit Helm und Zeichen oben, König mit Krone und Bart.
const FIGUR = {
  B: (s) => `<path d="M-17 34q0-23 17-23t17 23Z" fill="${KLEID[s]}"/><path d="M0 12v22" stroke="#fff" stroke-width="2" opacity=".7"/><circle cy="0" r="10.500" fill="#f6c79c"/><path d="M-11 3Q-13-8-8-9H8q5 1 3 12-3-7-11-7T-11 3Z" fill="#5b3412"/><path d="M-15-7Q-11-19 1-18 13-17 14-8Z" fill="#3f6b3f"/><path d="M8-15Q20-30 24-19 18-14 8-15Z" fill="#f0b429"/><circle cx="17" cy="23" r="13" fill="#fffaf0"/><g transform="translate(17 23) scale(.8)">${ZEICHEN[s]}</g>`,
  D: (s) => `<path d="M-17 34q0-23 17-23t17 23Z" fill="${KLEID[s]}"/><path d="M-9 16 0 25 9 16" stroke="#f0b429" stroke-width="3" fill="none"/><circle cy="0" r="10.500" fill="#f6c79c"/><path d="M-8 4Q-3 1 0 4 3 1 8 4 5 9 0 6-5 9-8 4Z" fill="#7a3a16"/><path d="M-13-4Q-13-18 0-19T13-4Z" fill="#8b95a3"/><path d="M-14-3h28" stroke="#4d5663" stroke-width="3.500" stroke-linecap="round"/><path d="M0-19q-2-8 6-9-1 6-6 9" fill="#c5283f"/><g transform="translate(20 -22) scale(.8)">${ZEICHEN[s]}</g>`,
  K: (s) => `<path d="M-19 34q0-24 19-24t19 24Z" fill="${KLEID[s]}"/><path d="M-19 34q2-16 12-22l4 5-6 17ZM19 34Q17 18 7 12l-4 5 6 17Z" fill="#fff" opacity=".85"/><circle cy="-1" r="10.500" fill="#f6c79c"/><path d="M-10.500 0q0 16 10.500 18T10.500 0Q6 7 0 6T-10.500 0Z" fill="#9a9aa3"/><path d="M-13-9-15-25-7-17 0-28 7-17 15-25 13-9Z" fill="#f0b429"/><circle cy="-14" r="2.500" fill="#c5283f"/><g transform="translate(20 -23) scale(.7)">${ZEICHEN[s]}</g>`,
};
const KURZ = { B: 'U', D: 'O' };
function deutsch(c) {
  const s = suitOf(c); const v = rankOf(c); const t = KURZ[v] || v;
  const bild = FIGUR[v] ? `<g transform="translate(2 16)">${FIGUR[v](s)}</g>` : v === 'A' ? `<g transform="translate(5 19)"><circle r="25" fill="none" stroke="${FARBE[s]}" stroke-width="2" stroke-dasharray="2 4"/><g transform="scale(1.900)">${ZEICHEN[s]}</g></g>` : `<g transform="translate(6 18) scale(2.100)">${ZEICHEN[s]}</g>`;
  return `<rect x="-37" y="-53" width="74" height="106.5" rx="9" fill="#fffaf0" stroke="#bda276" stroke-width="1.5"/><text x="-31" y="-28" ${FACE} font-size="25" fill="${FARBE[s]}"${v === '10' ? ' textLength="25" lengthAdjust="spacingAndGlyphs"' : ''}>${t}</text>${FIGUR[v] ? '' : `<g transform="translate(-22 -13) scale(.75)">${ZEICHEN[s]}</g>`}${FIGUR[v] ? `<g transform="translate(-23 -12) scale(.8)">${ZEICHEN[s]}</g>` : ''}${bild}`;
}
export const RUECKEN = backParts({ bg: '#b3261e', motif: '<path d="M-17-32h34v64h-34Z" fill="none" stroke="#ffd9a0" stroke-width="4"/><path d="M0-14 8 0 0 14-8 0Z" fill="#ffd9a0"/>' });

const DEUTSCH = { suits: { k: 'Eichel', p: 'Laub', h: 'Herz', r: 'Schellen' }, ranks: { B: 'Unter', D: 'Ober', K: 'König', A: 'Ass' } };
const svg = (g, label) => `<svg class="kt" viewBox="-38 -54 76 108.5" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${g}</svg>`;
function machen(de) {
  const suits = de ? DEUTSCH.suits : SUIT_NAMES; const ranks = de ? DEUTSCH.ranks : RANK_NAMES; const parts = de ? deutsch : cardParts;
  const name = (c) => suits[suitOf(c)] + (ranks[rankOf(c)] ? '-' + ranks[rankOf(c)] : ' ' + rankOf(c));
  return {
    de, name, parts, face: (c) => svg(parts(c), name(c)), back: () => svg(RUECKEN),
    farbe: (s) => suits[s], bube: (n) => (de ? 'Unter' : n === 1 ? 'Bube' : 'Buben'),
    zeichen: (s) => `<svg class="sk-pip" viewBox="-13 -14 26 28" aria-hidden="true">${de ? ZEICHEN[s] : `<g fill="${s === 'h' || s === 'r' ? ROT : '#231a1d'}">${PIPS[s]}</g>`}</svg>`,
    // Name eines Spiels: „Kreuz“, „Grand“, „Null“
    art: (a) => suits[a] || { grand: 'Grand', null: 'Null', ramsch: 'Ramsch' }[a] || '',
  };
}
export const BLATT = { franz: machen(false), deutsch: machen(true) };
