// Verteilung nach Spielart: Wizard (engine.js) oder Wizard Extreme (extreme.js), gleiche Schnittstelle.
import * as wiz from './engine.js';
import * as ext from './extreme.js';
import { botAction as wizBot } from './bot.js';
import { xBotAction } from './xbot.js';
import { levelOf } from './levels.js';
import { leichtAction } from './ai/leicht.js';
import { schwerAction } from './ai/schwer.js';
import { experteAction } from './ai/experte.js';
import { xLeichtAction } from './ai/xleicht.js';
import { xSchwerAction } from './ai/xschwer.js';
import { xExperteAction } from './ai/xexperte.js';
import { ultraAction } from './ai/ultra.js';
import { xUltraAction } from './ai/xultra.js';
import { normalizeCfg } from './config.js';

export const ENGINE_VERSION = wiz.ENGINE_VERSION;
// Archiv-Partien dieser Versionen lassen sich mit der aktuellen Engine nachspielen (Wizard-Regeln unverändert).
export const REPLAYABLE = ['zst-2.0.0', 'zst-2.1.0', 'zst-2.2.0', 'zst-2.3.0', 'zst-2.4.0', 'zst-2.5.0'];

export const isExtreme = (s) => !!s && s.kind === 'extreme';
const E = (s) => (isExtreme(s) ? ext : wiz);

export function createGame(o) {
  return (normalizeCfg(o && o.options).game === 'extreme' ? ext : wiz).createGame(o);
}
export const legal = (s) => E(s).legal(s);
export const slotFor = (s, seat) => E(s).slotFor(s, seat);
export const applyAction = (s, a) => E(s).applyAction(s, a);
// Computer-Zug nach der Stufe des Platzes (Computer: eigene Stufe, Vertretung: Stufe aus den Regeln).
const WIZARD_LEVELS = { leicht: leichtAction, mittel: wizBot, schwer: schwerAction, experte: experteAction, ultra: (s, seat) => ultraAction(s, seat) };
const EXTREME_LEVELS = { leicht: xLeichtAction, mittel: xBotAction, schwer: xSchwerAction, experte: xExperteAction, ultra: (s, seat) => xUltraAction(s, seat) };
export const botAction = (s, seat) => (isExtreme(s) ? EXTREME_LEVELS : WIZARD_LEVELS)[levelOf(s, seat)](s, seat);
// Zug einer bestimmten Stufe (z. B. Experte als Rückfall, wenn ein Ultra-Ergebnis nicht passt).
export const levelAction = (s, seat, lvl) => (isExtreme(s) ? EXTREME_LEVELS : WIZARD_LEVELS)[lvl](s, seat);
// Sofortiger Zug (Zugzeit abgelaufen): Ultra rechnet dafür zu lange, dann spielt Experte.
export const quickAction = (s, seat) => { const l = levelOf(s, seat); return levelAction(s, seat, l === 'ultra' ? 'experte' : l); };
