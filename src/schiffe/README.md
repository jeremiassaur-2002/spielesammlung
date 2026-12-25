# Schiffe

Spiel für zwei: Spielzeugboote in der Badewanne. Wer zuerst alle Boote des anderen versenkt, gewinnt die Runde. Raum,
Sitzplätze, Name und Spielleitung kommen von der Sammlung ([Schnittstelle](../../docs/spiele-schnittstelle.md)).

## Regeln und Festlegungen

- Zehn mal zehn Felder. Flotte einstellbar: zehn Boote (5, 4, 4, 3, 3, 3, 2, 2, 2, 2) oder fünf (5, 4, 3, 3, 2).
- Abstand einstellbar: Anfangs bleibt um jedes Boot ein Feld frei, auch über Eck. Sonst dürfen sich Boote berühren.
- Nach einem Treffer darf man nochmal, abschaltbar. Versenkte Boote werden gemeldet und gezeigt.
- Tipps zuschaltbar, anfangs aus. Der Tipp nutzt nur, was der Spieler selbst sieht.
- Beide stellen gleichzeitig auf, am Anfang liegt schon ein zufälliger Vorschlag da. Umstellen geht, bis beide fertig sind.
- Es spielen die ersten beiden Sitzplätze, alle anderen schauen zu. Zuschauer sehen nur Schüsse und versenkte Boote.
- Wer die erste Runde anfängt, wird ausgelost, danach wechselt es.

## Kein Schummeln

- Beide Flotten kennt nur das Handy des Spielleiters. An den Gegner und an Zuschauer gehen allein Schüsse und versenkte
  Boote, erst am Ende der Runde liegt alles offen. Ein Treffer verrät nicht, wie lang das Boot ist.
- Nach dem Start nimmt der Spielleiter keine Aufstellung mehr an. Er prüft Länge, Lage, Abstand, die Reihenfolge und
  ob auf ein Feld schon geschossen wurde.
- Der Computer bekommt dieselbe Sicht wie ein Mensch auf seinem Platz.

## Computer

| Stufe | So spielt sie | Schüsse bis zum Sieg |
|---|---|---|
| Leicht | bleibt nach einem Treffer oft dran, schießt sonst wild herum | 71 |
| Mittel | verfolgt Treffer in der Linie, sucht nur manchmal mit Muster | 51 |
| Schwer | rechnet aus, wo die meisten übrigen Boote hinpassen, und versteckt die eigenen gut | 47 |

Gemessen über je 300 Runden mit zehn Booten und Abstand: Schwer schlägt Mittel in 83 %, Mittel schlägt Leicht in 99 % der
Runden. Nachmessen: `node tests/schiffe-messen.mjs` (Angaben stehen oben in der Datei).

## Dateien

| Datei | Inhalt |
|---|---|
| `wanne.js` | Felder, Boote, Abstand, Wissen des Schützen, ohne Oberfläche und Netz |
| `rules.js` | Anbindung an `src/partie.js`, Einstellungen, Sicht je Platz, Prüfung fremder Inhalte |
| `bots.js` | Computer und Tipp |
| `ui.js`, `art.js`, `text.js`, `settings.js`, `schiffe.css` | Bildschirm, Zeichnungen, Sätze, Warteraum |
| `schrift/` | Chewy, Apache License 2.0 |
