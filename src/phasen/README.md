# Zehn Aufgaben, zehn Stockwerke (Kennung `phasen`)

Kartenspiel für 2 bis 6 Spieler. Die Regeln folgen den Anleitungen von Mattel zu „Phase 10“
([HHR41](https://service.mattel.com//instruction_sheets/HHR41-Eng.pdf),
[GKD74](https://service.mattel.com//instruction_sheets/GKD74-Eng.pdf)). Name, Karten, Zeichnungen und Texte sind eigene. Der Name
kommt aus `src/namen.js`.

| Datei | Inhalt |
| --- | --- |
| `cards.js`, `tasks.js`, `config.js` | Karten als Zahl 0 bis 107, die Aufgaben (prüfen, vorschlagen, anlegen), Einstellungen |
| `engine.js` | Spielregeln, rein und ohne Netz |
| `view.js` | was ein Platz sehen darf, Prüfung einer Sicht |
| `bots.js` | Computergegner Leicht, Mittel, Schwer |
| `rules.js` | Anschluss an die gemeinsame Spielleitung `src/partie.js`, prüft jeden Zug von außen |
| `platz.js`, `table.js` | Aufteilung des Tischs als reine Rechnung, Zeichnen von Mitspielern, Stapeln und Auslagen |
| `ui.js`, `art.js`, `text.js`, `settings.js`, `phasen.css` | Ablauf am Tisch, Zeichnungen, Texte, Warteraum, Aussehen |

## Einstellungen im Warteraum

- Wer gewinnt: zuerst oben (normal) oder wenigste Strafpunkte, dann steigen alle nach jeder Runde auf.
- Dauer: 10 (normal), 7 oder 5 Aufgaben.
- Aufgaben der Reihe nach (normal) oder frei: Jeder legt aus, welche seiner offenen Aufgaben gerade passt.
- „Aussetzen“: Man sucht aus, wen es trifft (normal), oder es trifft immer den Nächsten.
- Hilfe beim Auslegen (normal an): Der Knopf leuchtet auf und schlägt Karten vor. Joker tauschen (normal aus). Zugzeit.

## Festlegungen

Wo die Anleitung etwas offen lässt, gilt hier:

- Beide Gruppen einer Aufgabe dürfen dieselbe Zahl haben. In jeder Gruppe liegt mindestens eine echte Karte.
- Man darf gleich mehr Karten auslegen, als die Aufgabe verlangt. Überzählige Joker verlängern eine Reihe erst nach oben.
- „Aussetzen“ darf man nie von der Ablage nehmen. Wer schon aussetzen muss, wird nicht noch einmal getroffen. Als letzte Karte
  trifft es niemanden mehr. Liegt es zu Beginn offen, setzt der Erste aus.
- Ist der Stapel leer, wird die Ablage ohne ihre oberste Karte neu gemischt.
- Joker tauschen (wenn eingeschaltet) darf nur, wer selbst ausgelegt hat, auch bei anderen. In Farbgruppen reicht die Farbe.
- Punktgleich vorn: Es gewinnt, wer die Runde beendet hat, sonst gewinnen die Gleichen zusammen.

## Was geheim bleibt

Fremde Karten und die Reihenfolge im Stapel kennt nur das Handy des Spielleiters. In den Sichten der anderen stehen Kartenzahlen, die
oberste Karte der Ablage, die Auslagen und was offen über den Tisch ging. Verdeckt gezogene Karten stehen nur in der eigenen
Sicht. Computer rechnen mit der Sicht ihres Platzes und dem, was ein aufmerksamer Mensch sich merken würde.

Stärke messen: `node tools/phasen-levels.mjs [Partien] ['{"length":5}']`. Schrift der Überschrift und der Zahlen: Bungee (David
Jonathan Ross), SIL Open Font License 1.1.
