# Schnittstelle für die Spiele der Sammlung

Raum, Warteraum, Verbindung, Startbildschirm, Namen und Sitzplätze sind für alle Spiele gleich. Jedes Spiel außer dem
ersten liegt in `src/<Kennung>/` (`main.js`, `<Kennung>.css`) und hat eine Zeile in `src/games.js`. Bilder und Farben der
Kachel stehen in `src/ui/homeart.js`.

## Ein neues Spiel in Kürze

1. Die Zeile in `src/games.js` gibt es schon. Spielerzahl, Hinweis und Stufen dort prüfen, am Ende `ready: true`. Kann das Spiel Computer, gehört je Stufe ein Satz in `HINTS` in `src/levels.js`: was sie in diesem Spiel wirklich kann.
2. Regeln als reine Datei `src/<Kennung>/rules.js` schreiben (Abschnitt „Partie“) und testen.
3. In `main.js` mit `openPartie` verbinden, zeichnen, fertig. Nicht selbst senden, prüfen, speichern oder vertreten.
4. `node tools/stamp.mjs`, `npm test`. Ansehen mit `S=<Ordner> GAME=<Kennung> node tools/browser.mjs`.

## Namen

Alle Namen stehen in `src/namen.js`, Jeremias ändert sie dort selbst. Im Code nie fest hineinschreiben:
`import { nameOf } from '../names.js'`, dann `nameOf('durak')`. Ein Test sucht nach festen Namen. Der Name kann
beliebiger Text sein, also beim Einsetzen in HTML maskieren. Die Kennung ändert sich nie.

## Spielerzahl und Sitzplätze

`min` und `max` zählen die Leute im Raum. Spielen nur wenige gleichzeitig (zu zweit, Skat), steht das in `seats`:
`min: 2, max: 16, seats: 2`. Dann sind **alle** in `ctx.roster`, die ersten `seats` Plätze fangen an, die übrigen schauen
zu. Das Spiel entscheidet, wer danach drankommt. So läuft auch der Spielleiter mit, wenn er gerade zuschaut.

`ctx.roster` steht in Sitzordnung im Uhrzeigersinn. Der Spielleiter ändert sie im Warteraum für jedes Spiel, das Spiel
muss dafür nichts tun. Der nächste Platz sitzt links von einem selbst, man selbst sitzt unten.

## Partie: gemeinsame Spielleitung (`src/partie.js`)

Der volle Stand liegt nur beim Spielleiter, jedes Handy bekommt nur seine Sicht. Prüfen von Absender und veralteten Zügen,
erneutes Senden, Neuladen, Zuschauer, Computer, Vertretung für Abwesende und Zugzeit sind fertig.

```js
import { openPartie, RuleError } from '../partie.js';
const rules = {
  create({ players, cfg, rnd }) { return s; }, // Stand: nur JSON. players: { id, name, bot, lvl }
  act(s, seat, a, rnd) {},   // ändert s oder wirft new RuleError('Text für den Spieler'). a ist fremder Inhalt: alles prüfen!
  view(s, seat) { return v; }, // was dieser Platz sehen darf (seat null: Zuschauer). Nie Karten der anderen!
  turn(s) { return [seat]; },  // Plätze, die jetzt etwas tun müssen
  over(s) { return false; },
  bot(v, lvl, rnd) { return a; }, // Computer, sieht nur v. Darf async sein. lvl: leicht, mittel, schwer
  // freiwillig:
  safe(v) { return a; },      // Zug, der immer geht, falls bot einmal danebenliegt
  auto(s) { return { ms: 2500, a: { t: 'weiter' } }; }, // passiert von selbst, act bekommt dann seat −1
  free(a) { return a.t === 'glaubIchNicht'; }, // Zug, der auch außer der Reihe und zu veraltetem Stand gilt
  situation(s) { return [s.runde, s.turn]; },  // nur wenn sich das ändert, verfallen wartende Züge (Standard: immer)
  react(s, seat, lvl, rnd) { return { ms: 1200, a }; }, // Computer außer der Reihe, sonst null
  think(s, seat, rnd) { return 900; }, // Bedenkzeit des Computers in ms
  clock(s) { return 0; },     // Zugzeit in Sekunden, danach zieht ein Computer
};
const p = openPartie(ctx, rules, {
  onView(v, m) {},  // zeichnen. m.me eigener Platz, m.away[platz] 'offline' | 'computer' | null, m.left Rest der Zugzeit in ms
  onStatus(x) {},   // x.err: Zug abgelehnt (Text zeigen), x.lost: Spielleiter nicht erreichbar
});
p.act({ t: 'leg', card: 'h10' }); // Zug wünschen; p.busy, solange die Antwort fehlt
p.stop();                         // in unmount()
```

Ein Zug ist immer ein Objekt mit Text `t`. `act(-1, …)` kommt nur aus `auto`; kommt derselbe Zug von einem Platz ab 0, ablehnen.
Zufall nur über `rnd` in `create` und `act`: `rnd.dice(n)`, `rnd.die()`, `rnd.int(n)`, `rnd.shuffle(a)`, `rnd.pick(a)`,
`rnd.chance(p)`. In Tests `makeDice(makeRng(1))`. Beispiel mit nachgebautem Netz: `tests/partie.test.js`.

## Würfeln (`src/ui/dice.js`)

Das Handy löst nur aus, gewürfelt wird in `act` mit `rnd`.

```js
import { normalizeRoll, rollForm, askRoll, throwDice, dieSVG } from '../ui/dice.js';
normalize(roh) { return { roll: normalizeRoll(roh && roh.roll) }; }      // Einstellung, Standard 'beides'
form(el, cfg, onChange) { rollForm(el, cfg.roll, (roll) => { cfg = { ...cfg, roll }; onChange(cfg); }); }
const ask = askRoll(el, { mode: cfg.roll, label: 'Würfeln', hint: 'Schüttle dein Handy', onRoll: () => p.act({ t: 'wurf' }) });
ask.stop();                          // wenn man nicht mehr dran ist
await throwDice(el, [3, 5]);         // rollt und bleibt auf dem Ergebnis liegen; --die: Größe
```

`askRoll` hört erst zu, fragt nur bei Bedarf nach der Erlaubnis (iPhone) und zeigt den Knopf immer dort, wo es keinen Sensor gibt. Farben über
`--roll-bg`, `--roll-ink`. `askRoll` nur einmal je Wurf aufrufen, nicht bei jedem Zeichnen neu.

## Spieltisch und Karten (`src/ui/tisch.js`, `src/ui/karten.js`, `src/deck.js`)

```js
const tisch = new Tisch(el, { theme: { rim, felt, line, plate, ink, onPlate, onInk }, back: backParts({ bg: '#c8241c' }) });
tisch.update({ me, seats: [{ name, lines: ['7 Karten'], cards: 7, on: true, dim: false, head: headSVG(name, i, { hat }) }], center: '<…>' });
tisch.spot(platz);                   // { x, y } für fliegende Karten
const hand = new Hand(el, { onTap: (c) => {} });
hand.update({ cards: ['h10', 'pA'], picked: ['pA'], playable: null });
```

`el` braucht eine feste Höhe, der Rest passt sich an (2 bis 16 Plätze). Karten sind kurze Texte: `k` Kreuz, `p` Pik, `h`
Herz, `r` Karo, dazu 2 bis 10, B, D, K, A; Joker `j1`, `j2`. `makeDeck(24 | 32 | 36 | 52, { jokers })`, `isCard` zum Prüfen fremder
Züge, `sortHand`, `cardName`, `rankName`, `cardSVG`, `backSVG`. `deckFor(n)` ist die Voreinstellung: bis 4 Spieler klein,
ab 5 groß. `Tisch` und `Hand` in `unmount()` mit `stop()` beenden. Schriften in der App: Alegreya Sans, Cinzel,
Caveat, Lilita One; weitere als woff2 in den Ordner des Spiels legen, nicht aus dem Netz laden.

## Modul

```js
export default {
  mount(container, ctx) {},   // Spiel anzeigen
  unmount() {},               // Timer, Listener und Verbindungen beenden
  settings: {                 // freiwillig
    normalize(roh, spieler) { return cfg; }, // muss mit jedem fremden Inhalt klarkommen
    problems(cfg, spieler) { return []; },   // Texte, warum so nicht gestartet werden kann
    chips(cfg) { return ['Flip']; },         // Kurzform im Warteraum
    form(el, cfg, onChange) {},              // Formular ohne Überschrift und ohne „Übernehmen“
  },
};
```

## ctx

| Feld | Bedeutung |
| --- | --- |
| `me`, `host`, `isHost` | eigenes Gerät, Gerät des Spielleiters beim Start (fest für die Partie) |
| `gameId`, `cfg`, `roster` | Kennung der Partie, Einstellungen, Mitspieler `{ id, name, bot, lvl? }` |
| `solo` | Testfassung ohne Netz: Spiele ohne Computergegner bringen Testspieler selbst mit |
| `toLobby()` | Partie für alle beenden, zurück in den Warteraum (nur Spielleiter) |
| `leave()`, `toast(text)` | Raum verlassen (mit Rückfrage), kurzer Hinweis |
| `save(x)`, `load()` | Spielstand auf diesem Gerät, übersteht ein Neuladen |
| `room` | siehe unten |

## Raum

Spiele mit `openPartie` brauchen das nicht, nur Echtzeitspiele.

| Aufruf | Bedeutung |
| --- | --- |
| `room.sendGame(daten)` | an alle im Raum, unterschrieben |
| `room.sendTo(id, daten)` | nur an dieses Gerät, für alle anderen unlesbar |
| `room.on('game', ({ from, data, priv }) => …)` | Nachricht; `from` ist geprüft. Liefert eine Funktion zum Abmelden |
| `room.on('update', …)` | Anwesenheit oder Leitung hat sich geändert |
| `room.adminId`, `room.isAdmin` | wer den Raum gerade leitet (live) |
| `room.hostGone`, `room.isOnline(id)`, `room.isAway(id)` | Anwesenheit |

Nichts davon speichert der Vermittler. Nachrichten können verloren gehen oder doppelt gewollt sein: Das Spiel zählt selbst mit.

## Regeln für sichere Spiele

- Geheimes (Karten, Startwert) verschickt nur der Spielleiter und nur mit `sendTo` an das Gerät, dem es gehört.
- Der Spielleiter prüft jeden Zug: gültig, an der Reihe, und `from` gehört der Platz.
- Mitspieler nehmen Spielstände nur vom Spielleiter an.
- Alles, was von anderen kommt, ist fremder Text: `textContent` oder maskieren, Zahlen und Listen prüfen, Längen begrenzen.
- Bilder nur als geprüfte `data:image/jpeg|png|webp`-Adresse, nie SVG oder fremde Adressen.
- Keine eingebetteten Scripts und keine `on…`-Attribute: Die Sicherheitsregel der Seite (CSP in `index.html`) blockiert sie.
  Neue Adressen nach außen müssen dort stehen.

## Ohne Internet

Jedes Spiel läuft auch ohne Internet: Ein Android-Handy öffnet den Raum, die anderen laden die Seite von diesem Handy über
`http://192.168…` (siehe `docs/superpowers/specs/2026-12-24-offline-design.md`). Dafür muss ein Spiel nichts tun, aber es gibt dort
weniger. Prüfen mit `S=<Ordner> GAME=<Kennung> node tools/lan-browser.mjs`: Jede Anfrage ins Netz ist dort ein Fehler.

- Nichts von fremden Adressen laden, auch keine Schriften. Was nur mit Netz geht, muss still wegfallen.
- `crypto.subtle` fehlt. Prüfsummen mit `sha256Hex(bytes)` aus `src/net.js`. `crypto.getRandomValues` gibt es.
- Bewegungssensor, Wake Lock, Service Worker und Zwischenablage fehlen. Würfeln über `askRoll` kann das schon.

## Ausliefern

`node tools/stamp.mjs` nach jeder Änderung an `src/` oder `styles.css`. Es schreibt auch `files.txt`. Bei einem Merge-Konflikt
in `index.html` oder `files.txt` nichts von Hand auflösen und keine Seite ganz übernehmen, sondern neu stempeln: Das löst
Stempel-Konflikte auf und meldet echte. Testfassung ohne Netz: `node tools/solo.mjs <Ordner>`.
