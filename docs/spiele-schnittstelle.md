# Schnittstelle für die Spiele der Sammlung

Raum, Warteraum, Verbindung und Startbildschirm sind für alle Spiele gleich. Jedes Spiel außer Wizard liegt in
`src/<id>/` und ist in `src/games.js` eingetragen (Name, Spielerzahl, Computer ja/nein, Modul, CSS, `ready`).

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

## Ausliefern

`node tools/stamp.mjs` nach jeder Änderung an `src/` oder `styles.css`. Testfassung ohne Netz: `node tools/solo.mjs <Ordner>`.
