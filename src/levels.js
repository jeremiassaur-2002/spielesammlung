// Computer-Stufen. Computer-Plätze tragen ihre Stufe (players[i].lvl), Menschen-Plätze nutzen die
// Vertretungs-Stufe des Spielleiters (opts.standIn), wenn der Computer für sie spielt.
export const LEVELS = ['leicht', 'mittel', 'schwer', 'experte', 'ultra'];
// Allwissend gibt es nur für Computer-Plätze, nicht als Vertretung (sonst lohnte es sich, wegzugehen).
export const BOT_LEVELS = [...LEVELS, 'allwissend'];
export const LEVEL_NAMES = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer', experte: 'Experte', ultra: 'Ultra', allwissend: 'Allwissend' };
// Was alle sehen: Dass ein Computer die Karten kennt, sieht nur der Spielleiter bei der Auswahl.
export const publicLevelName = (l) => (normalizeLevel(l) === 'allwissend' ? 'Computer' : LEVEL_NAMES[normalizeLevel(l)]);
export const LEVEL_HINTS = {
  leicht: 'Macht absichtlich Fehler. Gut für Einsteiger.',
  mittel: 'Schätzt seine Hand ab und spielt nach festen Regeln.',
  schwer: 'Merkt sich jede gespielte Karte und wer welche Farbe nicht mehr hat.',
  experte: 'Spielt vor jedem Zug viele mögliche Kartenverteilungen durch.',
  ultra: 'Denkt bis zu 3 Sekunden nach und rechnet viel mehr mögliche Kartenverteilungen durch als Experte.',
  allwissend: 'Kennt die Karten aller Spieler. Die anderen sehen davon nichts, bei ihnen steht nur „Computer“.',
};

export const normalizeLevel = (x) => (BOT_LEVELS.includes(x) ? x : 'mittel');

export function levelOf(s, seat) {
  const p = s.players[seat];
  return p && p.bot ? normalizeLevel(p.lvl) : normalizeLevel(s.opts && s.opts.standIn);
}

export const normalizeStandIn = (x) => (LEVELS.includes(x) ? x : 'mittel');
// Diese Stufen rechnen länger und laufen im Hintergrund.
export const isThinker = (l) => l === 'ultra' || l === 'allwissend';

// Spieler-Eintrag für den Spielzustand: Computer mit Stufe, Menschen ohne.
export const playerEntry = (p) => ({ id: p.id, name: p.name, bot: !!p.bot, ...(p.bot ? { lvl: normalizeLevel(p.lvl) } : {}) });
