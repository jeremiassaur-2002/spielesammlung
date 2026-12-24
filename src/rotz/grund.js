// Grundbegriffe, die Regeln, Computer und Anzeige gemeinsam brauchen.
import { cardOf, eventOf, TRAITS, KLAU } from './karten.js';

export const LOOKS = 8; // Gesichter in art.js
export const NAME_MAX = 14;
export const HAND = 4;

export const sum = (kid) => kid.v.reduce((a, b) => a + b, 0) + kid.urk.reduce((a, u) => a + u[2], 0);
export const traitOf = (kid, t) => kid.v[TRAITS.indexOf(t)];
// Verlauf eines Kindes: [Karte, Punkte, von welchem Platz, Alter, 1 = gepetzt und zählt nicht mehr]
export function lastTrick(kid) {
  for (let i = kid.hist.length - 1; i >= 0; i--) { const x = kid.hist[i]; if (!x[4] && x[1] > 0 && cardOf(x[0]).kind === 'streich') return x; }
  return null;
}
// Punkte einer Karte im laufenden Alter.
export function worth(card, event) {
  if (card.kind === 'streich') return card.v + (event.twist === 'plus' && event.t === card.t ? 1 : 0);
  if (card.kind === 'brav') return card.v - (event.twist === 'streng' ? 1 : 0) + (event.twist === 'lieb' ? 1 : 0);
  return card.v || 0;
}
export const isDefence = (id) => { const c = cardOf(id); return !!c && (c.kind === 'noe' || c.kind === 'selber'); };
// Trifft die Karte ein anderes Kind, darf dessen Platz sich wehren.
export const hurts = (kind) => kind === 'brav' || kind === 'petze' || kind === 'klau';

// Warum darf Platz seat die Karte nicht auf Kind to spielen? null: geht.
export function whyNot(kids, seat, id, to) {
  const c = cardOf(id);
  if (!c) return 'Diese Karte gibt es nicht';
  if (isDefence(id)) return 'Diese Karte spielst du, wenn jemand dein Kind trifft';
  if (c.kind === 'frei') return null;
  if (!Number.isInteger(to) || to < 0 || to >= kids.length) return 'Such ein Kind aus';
  if (c.kind === 'streich') return null;
  if (to === seat) return 'Diese Karte ist für die anderen Kinder';
  if ((c.kind === 'petze' || c.kind === 'mit') && !lastTrick(kids[to])) return 'Dieses Kind hat noch nichts angestellt';
  return null;
}
// Alle Züge mit den Karten auf der Hand: [{ c, to }]
export function options(kids, seat, hand) {
  const out = [];
  for (const c of hand) {
    if (cardOf(c).kind === 'frei') out.push({ c, to: seat });
    else kids.forEach((_, to) => { if (!whyNot(kids, seat, c, to)) out.push({ c, to }); });
  }
  return out;
}

// Namen sind fremder Text: keine Steuerzeichen, keine Schriftrichtungstricks, kurz. '' heißt unbrauchbar.
export function cleanName(x) {
  if (typeof x !== 'string') return '';
  return [...x.slice(0, 200).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
}
export const VORNAMEN = ['Knut', 'Wilma', 'Ole', 'Tilda', 'Rüdiger', 'Gerlinde', 'Horst', 'Uschi', 'Detlef', 'Heidrun', 'Siegbert', 'Edeltraud', 'Bruno', 'Frieda', 'Gustav', 'Hedwig', 'Kunibert', 'Lotte', 'Eberhard', 'Roswitha', 'Alfons', 'Berta', 'Ignaz', 'Waltraud'];

// Das nervigste Kind gewinnt. Gleichstand: mehr Urkunden, sonst gewinnen beide.
export function winners(kids) {
  const key = (k) => sum(k) * 100 + k.urk.filter((u) => u[1] !== '-').length;
  const best = Math.max(...kids.map(key));
  return kids.map((k, i) => (key(k) === best ? i : -1)).filter((i) => i >= 0);
}
export const eventNow = (s) => eventOf(s.events[s.age]);
export { KLAU };
