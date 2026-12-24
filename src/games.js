// Die Spiele der Sammlung. Jedes Spiel außer Wizard liegt in seinem eigenen Ordner und wird erst beim Öffnen geladen.
// pauses: Ohne das Gerät des Spielleiters steht die Partie still.
// module exportiert default { mount(container, ctx), unmount(), settings? } (siehe docs/spiele-schnittstelle.md).
import { BOT_LEVELS } from './levels.js';

const WIZARD = { id: 'wizard', name: 'Wizard', hint: 'Stiche ansagen und genau treffen', min: 3, max: 6, bots: true, pauses: true, levels: BOT_LEVELS, ready: true };
const KURVE = { id: 'kurve', name: 'Achtung, die Kurve!', hint: 'Lenken, Lücken finden, übrig bleiben', min: 2, max: 6, bots: false, levels: [], ready: false, module: './kurve/main.js', css: './kurve/kurve.css' };
const MEME = { id: 'meme', name: 'Meme-Runde', hint: 'Der beste Spruch zum Bild gewinnt', min: 3, max: 15, bots: false, levels: [], ready: false, module: './meme/main.js', css: './meme/meme.css' };
const UNO = { id: 'uno', name: 'Uno', hint: 'Klassisch, Flip, Extreme und No Mercy', min: 2, max: 16, bots: true, pauses: true, levels: ['leicht', 'mittel', 'schwer', 'allwissend'], ready: false, module: './uno/main.js', css: './uno/uno.css' };
const MURMELN = { id: 'murmeln', name: 'Vier Murmeln', hint: 'Zu zweit: Wer hat zuerst vier in einer Reihe?', min: 2, max: 2, bots: true, pauses: true, levels: ['leicht', 'mittel', 'schwer'], ready: true, module: './murmeln/main.js', css: './murmeln/murmeln.css' };

export const GAMES = { wizard: WIZARD, kurve: KURVE, meme: MEME, uno: UNO, murmeln: MURMELN };
// Reihenfolge auf dem Startbildschirm: links oben, rechts oben, links unten, rechts unten.
export const HOME_ORDER = ['wizard', 'kurve', 'meme', 'uno'];

export const gameOf = (id) => (Object.prototype.hasOwnProperty.call(GAMES, id) ? GAMES[id] : WIZARD);

const loaded = new Map();
// Lädt das Modul eines Spiels (und sein CSS) einmal.
export function loadGame(id) {
  const g = gameOf(id);
  if (!g.module) return Promise.resolve(null);
  if (!loaded.has(id)) {
    const p = Promise.all([import(new URL(g.module, import.meta.url).href), loadCss(g)]).then(([m]) => m.default);
    p.catch(() => loaded.delete(id));
    loaded.set(id, p);
  }
  return loaded.get(id);
}

function loadCss(g) {
  if (!g.css || typeof document === 'undefined') return Promise.resolve();
  const url = new URL(g.css, import.meta.url);
  url.search = new URL(import.meta.url).search;
  return new Promise((resolve) => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = url.href;
    l.onload = resolve;
    l.onerror = resolve;
    document.head.appendChild(l);
  });
}
