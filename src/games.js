// Die Spiele der Sammlung. Die Namen stehen in namen.js. Jedes Spiel außer Wizard liegt in src/<Kennung>/ und wird
// erst beim Öffnen geladen: main.js exportiert default { mount(container, ctx), unmount(), settings? }, dazu
// <Kennung>.css (siehe docs/spiele-schnittstelle.md).
// min, max: Spieler im Raum. seats: So viele spielen gleichzeitig (die ersten Plätze), die übrigen schauen zu.
// pauses: Ohne das Gerät des Spielleiters steht die Partie still.
import { BOT_LEVELS } from './levels.js';
import { nameOf } from './names.js';

const L3 = ['leicht', 'mittel', 'schwer'];
const game = (id, group, hint, min, max, o = {}) => ({ id, name: nameOf(id), group, hint, min, max, bots: true, pauses: true, levels: L3, ready: false, module: `./${id}/main.js`, css: `./${id}/${id}.css`, ...o });

// Eine Zeile je Spiel; fertig ist es mit ready: true.
const LIST = [
  game('wizard', 'karten', 'Stiche ansagen und genau treffen', 3, 6, { levels: BOT_LEVELS, ready: true, module: null, css: null }),
  game('uno', 'karten', 'Klassisch, Flip, Extreme und No Mercy', 2, 16, { levels: [...L3, 'allwissend'], ready: false }),
  game('phasen', 'karten', 'Zehn Aufgaben, mit jeder ein Stockwerk höher', 2, 6, { ready: true }),
  game('planet', 'plan', 'Tunnel und Kuppeln bauen, Rohstoffe tauschen', 2, 6, { ready: false }),
  game('buden', 'plan', 'Buden kaufen, Lichterketten aufhängen, Eintritt kassieren', 2, 6, { ready: false }),
  game('laender', 'plan', 'Gebiete besetzen und die Nachbarn angreifen', 2, 6, { ready: false }),
  game('poker', 'karten', 'Setzen, bluffen, aussteigen', 2, 8, { ready: false }),
  game('skat', 'karten', 'Reizen, drücken, stechen', 3, 16, { seats: 3, ready: false }),
  game('durak', 'karten', 'Angreifen, schlagen, nicht der Dumme sein', 2, 6, { ready: false }),
  game('schummler', 'karten', 'Verdeckt ablegen und dabei lügen', 3, 8, { ready: false }),
  game('doppelkopf', 'karten', 'Finde heraus, wer dein Partner ist', 4, 16, { seats: 4, ready: false }),
  game('arschloch', 'karten', 'Karten loswerden und König werden', 3, 8, { ready: false }),
  game('werwolf', 'alle', 'Wer im Dorf ist ein Wolf?', 5, 16, { ready: false }),
  game('meme', 'alle', 'Der beste Spruch zum Bild gewinnt', 3, 15, { bots: false, pauses: false, levels: [], ready: false }),
  game('rotz', 'alle', 'Zieh das nervigste Kind groß', 3, 6, { ready: false }),
  game('schach', 'zwei', 'Setz den König matt', 2, 16, { seats: 2, ready: false }),
  game('muehle', 'zwei', 'Drei in einer Reihe, dann fliegt ein Stein', 2, 16, { seats: 2, ready: false }),
  game('schiffe', 'zwei', 'Finde die Flotte des anderen', 2, 16, { seats: 2, ready: false }),
  game('wurf', 'wuerfel', 'Weiterklettern oder lieber sichern', 2, 6, { ready: false }),
  game('wurm', 'wuerfel', 'Würfel sammeln und Würmer angeln', 2, 7, { ready: false }),
  game('maexchen', 'wuerfel', 'Würfeln, verdeckt ansagen, anzweifeln', 2, 8, { ready: false }),
  game('fuchs', 'wuerfel', 'Höher bieten oder anzweifeln', 2, 8, { ready: false }),
  game('tictactoe', 'zwei', 'Drei in einer Reihe', 2, 16, { seats: 2, ready: false }),
  game('murmeln', 'zwei', 'Vier in einer Reihe', 2, 16, { seats: 2, ready: false }),
  game('kugel', 'zwei', 'Kugeln vom Brett schieben', 2, 16, { seats: 2, ready: false }),
  game('galgen', 'alle', 'Wörter raten, bevor das Männchen hängt', 2, 16, { ready: false }),
  game('kurve', 'alle', 'Lenken, Lücken finden, übrig bleiben', 2, 6, { bots: false, pauses: false, levels: [], ready: false }),
];

export const GAMES = Object.fromEntries(LIST.map((g) => [g.id, g]));
// Reihenfolge auf dem Startbildschirm.
export const HOME_ORDER = LIST.map((g) => g.id);
export const GROUPS = [
  { id: 'plan', name: 'Große Spielpläne' },
  { id: 'karten', name: 'Karten' },
  { id: 'wuerfel', name: 'Würfel' },
  { id: 'zwei', name: 'Zu zweit' },
  { id: 'alle', name: 'Für die große Runde' },
];

export const gameOf = (id) => (Object.prototype.hasOwnProperty.call(GAMES, id) ? GAMES[id] : GAMES.wizard);
// '2 bis 6 Spieler', '2 Spieler'
export const playersText = (g) => (g.seats ? `${g.seats} Spieler` : g.min === g.max ? `${g.min} Spieler` : `${g.min} bis ${g.max} Spieler`);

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
