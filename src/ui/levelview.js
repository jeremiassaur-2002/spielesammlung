// Computer-Stufen in der Oberfläche: Anzeige im Warteraum und Auswahlblatt.
import { BOT_LEVELS, publicLevelName, LEVEL_NAMES, levelHint, normalizeLevel } from '../levels.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Stufe eines Computers: für den Spielleiter ein Knopf (öffnet die Auswahl), sonst Text.
export function levelChipHTML(lvl, id) {
  const name = id ? LEVEL_NAMES[normalizeLevel(lvl)] : publicLevelName(lvl);
  return id
    ? `<button type="button" class="lvl" data-lvl="${esc(id)}" aria-label="Stufe ${name}, ändern">${name}</button>`
    : `<span class="lvl">${name}</span>`;
}

export function levelSheetHTML(title, cur, levels = BOT_LEVELS, gameId = 'wizard') {
  const c = levels.includes(cur) ? cur : levels[0];
  const opts = levels.map((l) => `<button type="button" class="${l === c ? 'on' : ''}" data-pick="${l}" aria-pressed="${l === c}"><b>${LEVEL_NAMES[l]}</b><small>${levelHint(gameId, l)}</small></button>`).join('');
  return `<h3>${esc(title)}</h3><div class="cfg"><div class="opts">${opts}</div></div>`
    + '<div class="choice"><button type="button" class="wide" data-close>Abbrechen</button></div>';
}
