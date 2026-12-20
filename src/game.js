// Verteilung nach Spielart: Wizard (engine.js) oder Wizard Extreme (extreme.js), gleiche Schnittstelle.
import * as wiz from './engine.js';
import * as ext from './extreme.js';
import { botAction as wizBot } from './bot.js';
import { xBotAction } from './xbot.js';
import { levelOf } from './levels.js';
import { leichtAction } from './ai/leicht.js';
import { schwerAction } from './ai/schwer.js';
import { experteAction } from './ai/experte.js';
import { normalizeCfg } from './config.js';

export const ENGINE_VERSION = wiz.ENGINE_VERSION;
// Archiv-Partien dieser Versionen lassen sich mit der aktuellen Engine nachspielen (Wizard-Regeln unverändert).
export const REPLAYABLE = ['zst-2.0.0', 'zst-2.1.0', 'zst-2.2.0'];

export const isExtreme = (s) => !!s && s.kind === 'extreme';
const E = (s) => (isExtreme(s) ? ext : wiz);

export function createGame(o) {
  return (normalizeCfg(o && o.options).game === 'extreme' ? ext : wiz).createGame(o);
}
export const legal = (s) => E(s).legal(s);
export const slotFor = (s, seat) => E(s).slotFor(s, seat);
export const applyAction = (s, a) => E(s).applyAction(s, a);
// Computer-Zug nach der Stufe des Platzes (Wizard Extreme: in Paket 5a alle Stufen wie Mittel).
const WIZARD_LEVELS = { leicht: leichtAction, mittel: wizBot, schwer: schwerAction, experte: experteAction };
export const botAction = (s, seat) => (isExtreme(s) ? xBotAction(s, seat) : WIZARD_LEVELS[levelOf(s, seat)](s, seat));
