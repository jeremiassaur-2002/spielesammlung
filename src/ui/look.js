// Aussehen pro Gerät: Tisch und Kartendesign. Gespeichert als look = { table, cards }.
import { SKIN_NAMES } from './cardart.js';

export const LOOK_DEFAULT = Object.freeze({ table: 'holz', cards: 'auto' });

export const TABLE_CHOICES = [
  { id: 'holz', name: 'Holztisch', hint: 'grüner Filz, warmes Holz' },
  { id: 'kerze', name: 'Magisch bei Kerzenlicht', hint: 'Samt, Kerzenschein, Funken' },
];

export const CARD_CHOICES = ['auto', 'klassik', 'porzellan', 'silber', 'perlmutt', 'obsidian', 'figuren', 'edel'];

export const CARD_HINT = {
  auto: 'wechselt mit der Ausgabe',
  klassik: 'zur Klassik-Ausgabe',
  porzellan: 'zu 20 Jahre',
  silber: 'zu 25 Jahre',
  perlmutt: 'zu 30 Jahre',
  obsidian: 'zu Wizard Extreme',
  figuren: 'Wappentiere, Scherenschnitt',
  edel: 'Goldprägung auf Bütten',
};

export function normalizeLook(raw) {
  const l = raw && typeof raw === 'object' ? raw : {};
  return {
    table: TABLE_CHOICES.some((t) => t.id === l.table) ? l.table : LOOK_DEFAULT.table,
    cards: CARD_CHOICES.includes(l.cards) && SKIN_NAMES[l.cards] ? l.cards : LOOK_DEFAULT.cards,
  };
}
