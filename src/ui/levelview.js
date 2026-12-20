// Computer-Stufen in der Oberfläche: Anzeige im Warteraum und Auswahlblatt.
import { LEVELS, LEVEL_NAMES, LEVEL_HINTS, normalizeLevel } from '../levels.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const EXTREME_NOTE = 'Bei Wizard Extreme spielen vorerst alle Stufen wie Mittel.';

// Stufe eines Computers: für den Spielleiter ein Knopf (öffnet die Auswahl), sonst Text.
export function levelChipHTML(lvl, id) {
  const name = LEVEL_NAMES[normalizeLevel(lvl)];
  return id
    ? `<button type="button" class="lvl" data-lvl="${esc(id)}" aria-label="Stufe ${name}, ändern">${name}</button>`
    : `<span class="lvl">${name}</span>`;
}

export function levelSheetHTML(title, cur, extreme) {
  const c = normalizeLevel(cur);
  const opts = LEVELS.map((l) => `<button type="button" class="${l === c ? 'on' : ''}" data-pick="${l}" aria-pressed="${l === c}"><b>${LEVEL_NAMES[l]}</b><small>${LEVEL_HINTS[l]}</small></button>`).join('');
  return `<h3>${esc(title)}</h3><div class="cfg"><div class="opts">${opts}</div>${extreme ? `<p class="hint">${EXTREME_NOTE}</p>` : ''}</div>`
    + '<div class="choice"><button type="button" class="wide" data-close>Abbrechen</button></div>';
}
