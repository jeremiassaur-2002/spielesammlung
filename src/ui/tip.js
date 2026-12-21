// Trainer-Tipp: der Vorschlag des Experten für den eigenen Zug, nur als Hinweis (kein Zug wird gemacht).
// Der Experte liest nur, was dieser Platz sehen darf (eigene Hand, offene Karten, öffentliches Protokoll).
import { cardName, SUIT_NAMES, X_SUITS } from '../cards.js';
import { isExtreme } from '../game.js';
import { experteAction } from '../ai/experte.js';
import { xExperteAction } from '../ai/xexperte.js';
import { CHIP_NAMES } from './xview.js';

export function tipAllowed(cfg, id) {
  if (!cfg || !cfg.trainer || !id) return false;
  if (cfg.trainer.mode === 'all') return true;
  return cfg.trainer.mode === 'some' && cfg.trainer.ids.includes(id);
}

export function tipFor(st, seat) {
  return isExtreme(st) ? xExperteAction(st, seat) : experteAction(st, seat);
}

const how = (a) => (a.suit ? ' als ' + SUIT_NAMES[a.suit] : a.mode ? (a.mode === 'wiz' ? ' als Zauberer' : ' als Narr') : '');

export function tipText(a, st, me, nm) {
  switch (a.t) {
    case 'bid': return `Tipp: ${a.n} ansagen.`;
    // Hellsehen: die eigene Karte ist verdeckt, der Tipp nennt sie nicht.
    case 'play': return st.blind ? 'Tipp: Spiel deine Karte.' : `Tipp: ${cardName(a.card)}${how(a)} spielen.`;
    case 'trump': case 'vtrump': return a.suit ? `Tipp: Trumpf ${SUIT_NAMES[a.suit]}.` : 'Tipp: kein Trumpf.';
    case 'vcopy': return `Tipp:${how(a)} zählen lassen.`;
    case 'pass': return `Tipp: ${cardName(a.card)} weitergeben.`;
    case 'hexe': return `Tipp: ${cardName(a.give)} hineinlegen und ${cardName(a.take)} nehmen.`;
    case 'wolke': return `Tipp: Ansage auf ${st.bids[me] + a.d} ändern.`;
    case 'elster': return a.take ? 'Tipp: Stich nehmen.' : 'Tipp: Liegen lassen.';
    case 'dirigent': return a.lead === me ? 'Tipp: Selbst ausspielen.' : `Tipp: ${nm(a.lead)} spielt aus.`;
    case 'predict': {
      if (a.magician) return 'Tipp: Den Schwarzen Magier nehmen.';
      const list = X_SUITS.map((c) => [c, ((a.take && a.take[c]) || 0) + (a.steal || []).filter((x) => x[0] === c).length]).filter(([, k]) => k).map(([c, k]) => `${k} × ${CHIP_NAMES[c]}`);
      return list.length ? `Tipp: ${list.join(', ')} nehmen.` : 'Tipp: Keine Chips nehmen.';
    }
    case 'return': return `Tipp: ${CHIP_NAMES[a.chip]} zurückgeben.`;
    default: return 'Tipp: –';
  }
}

// Was am Tisch hervorgehoben wird: eine Handkarte und/oder ein Knopf im Panel (CSS-Selektor).
export function tipTarget(a) {
  switch (a.t) {
    case 'bid': return { sel: `[data-bid="${a.n}"]` };
    case 'play': return a.suit ? { card: a.card, sel: `[data-psuit="${a.suit}"]` } : a.mode ? { card: a.card, sel: `[data-pmode="${a.mode}"]` } : { card: a.card };
    case 'trump': return { sel: `[data-trump="${a.suit || 'none'}"]` };
    case 'vtrump': return { sel: `[data-vtrump="${a.suit}"]` };
    case 'vcopy': return { sel: a.suit ? `[data-vcopy="${a.suit}"]` : `[data-vmode="${a.mode}"]` };
    case 'pass': return { card: a.card };
    case 'hexe': return { card: a.give, sel: `[data-take="${a.take}"]` };
    case 'wolke': return { sel: `[data-wolke="${a.d}"]` };
    case 'elster': return { sel: `[data-elster="${a.take ? 1 : 0}"]` };
    case 'dirigent': return { sel: `[data-lead="${a.lead}"]` };
    case 'return': return { sel: `[data-xret="${a.chip}"]` };
    default: return {};
  }
}
