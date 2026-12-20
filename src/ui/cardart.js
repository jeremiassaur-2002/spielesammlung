// Kartengrafik: wählbare Designs (Skins) als SVG, eigene Motive (keine Originalgrafiken).
import { cardInfo } from '../cards.js';
import { GLYPH, GLYPH_DETAIL, specialKey } from './skins/common.js';
import * as klassik from './skins/klassik.js';
import * as porzellan from './skins/porzellan.js';
import * as silber from './skins/silber.js';
import * as perlmutt from './skins/perlmutt.js';
import * as obsidian from './skins/obsidian.js';
import * as edel from './skins/edel.js';
import * as figuren from './skins/figuren.js';

const SKINS = { klassik, porzellan, silber, perlmutt, obsidian, figuren, edel };

export const SKIN_IDS = Object.keys(SKINS);
export const SKIN_NAMES = {
  auto: 'Passend zur Ausgabe', klassik: 'Klassik', porzellan: 'Porzellan', silber: 'Silber',
  perlmutt: 'Perlmutt', obsidian: 'Obsidian', figuren: 'Figuren', edel: 'Edeldruck',
};
const BY_EDITION = { klassik: 'klassik', j20: 'porzellan', j25: 'silber', j30: 'perlmutt' };

// Farben für Bedienelemente (Farbwahl-Knöpfe usw.) – unabhängig vom Kartendesign.
export const SUIT_COLOR = klassik.SUIT;

export function suitGlyph(suit, cx, cy, r, fill) {
  const t = `transform="translate(${cx} ${cy}) scale(${r / 10})"`;
  return `<path ${t} d="${GLYPH[suit]}" fill="${fill}"/>` + (suit === 'g' ? `<path ${t} d="${GLYPH_DETAIL.g}" stroke="#fff" stroke-opacity=".55" stroke-width="1.1" fill="none"/>` : '');
}

let current = 'klassik';
export function setSkin(id) { current = SKINS[id] ? id : 'klassik'; return current; }
export function getSkin() { return current; }

// „auto“ = passend zur Ausgabe (Klassik, 20 → Porzellan, 25 → Silber, 30 → Perlmutt, Extreme → Obsidian).
export function resolveSkin(choice, cfg) {
  if (choice && choice !== 'auto' && SKIN_NAMES[choice]) return choice;
  if (cfg && cfg.game === 'extreme') return 'obsidian';
  return BY_EDITION[(cfg && cfg.edition) || 'j30'] || 'perlmutt';
}

export function skinPrefix(id) { return (SKINS[id] || SKINS.klassik).prefix; }
export function skinDefsHTML(id) { return (SKINS[id] || SKINS.klassik).defs; }

// Verläufe und Muster eines Designs einmal ins Dokument hängen (Karten verweisen per url(#…) darauf).
function ensureDefs(skin) {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.getElementById('skin-defs-' + skin.id)) return;
  document.body.insertAdjacentHTML('beforeend', `<svg id="skin-defs-${skin.id}" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false"><defs>${skin.defs}</defs></svg>`);
}

const cache = new Map();
const wrap = (body) => `<svg viewBox="0 0 100 140" class="cardsvg" aria-hidden="true">${body}</svg>`;

export function cardSVG(id, skinId = current) {
  const skin = SKINS[skinId] || SKINS.klassik;
  ensureDefs(skin);
  const k = skin.id + ':' + id;
  let out = cache.get(k);
  if (!out) {
    const info = cardInfo(id);
    out = wrap(info.type === 'num' ? skin.numFace(info) : skin.special(specialKey(info, id)));
    cache.set(k, out);
  }
  return out;
}

export function backSVG(skinId = current) {
  const skin = SKINS[skinId] || SKINS.klassik;
  ensureDefs(skin);
  const k = skin.id + ':BACK';
  let out = cache.get(k);
  if (!out) { out = wrap(skin.back()); cache.set(k, out); }
  return out;
}
