// Verteilung nach Spielart: Wizard (engine.js) oder Wizard Extreme (extreme.js), gleiche Schnittstelle.
import * as wiz from './engine.js';
import * as ext from './extreme.js';
import { botAction as wizBot } from './bot.js';
import { xBotAction } from './xbot.js';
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
export const botAction = (s, seat) => (isExtreme(s) ? xBotAction(s, seat) : wizBot(s, seat));
