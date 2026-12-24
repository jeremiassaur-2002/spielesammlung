# Planetensiedler

Ein eigenes Spiel übers Siedeln, Sammeln und Tauschen im Weltraum, für 2 bis 6 Spieler, auch gegen Computer. Der Name steht in `src/namen.js`.

## So wird gespielt

Wer in seinem Zug zuerst 10 Punkte hat (oder 8 oder 6), gewinnt. Der Planet ist rund und jede Partie neu geformt: 24 Felder, ab fünf Spielern 36. In der Mitte ist der Sturmpol, sonst liefert jedes Feld bei seiner Zahl Eis, Algen, Sand, Erz oder Kristall.

| | Kosten | Wirkung |
| --- | --- | --- |
| Tunnel | 1 Sand, 1 Erz | führt zu neuen Bauplätzen |
| Kuppel | 1 Eis, 1 Algen, 1 Sand, 1 Kristall | 1 Punkt, 1 Rohstoff je Treffer |
| Station | 1 Eis, 1 Algen, 2 Erz, 1 Kristall | ersetzt eine Kuppel, 2 Punkte, 2 Rohstoffe je Treffer |
| Grabung | drei verschiedene | eine geheime Fundkarte |

- **Tauschen:** frei mit den anderen, auch mit Gegenangeboten, oder 4 gegen 1 mit dem Vorrat.
- **Frachter:** Er kreist um den Planeten und fliegt nach jedem Wurf so viele Randfelder weiter, wie der kleinere Würfel zeigt. Wer dort gebaut hat, wo er hält, tauscht 2 gegen 1.
- **Sturm:** Bei einer 7 gibt jeder ab, was nicht ins Lager passt (4, dazu 1 je Kuppel und 2 je Station). Danach zieht der Sturm auf ein beliebiges Feld, legt es lahm und klaut jemandem dort einen Rohstoff. In der ersten Runde kommt keine 7.
- **Meilensteine:** drei Ziele je Partie, jedes 2 Punkte. Wer eines zuerst schafft, behält sie.
- **Fundkarten:** höchstens eine je Zug, auch vor dem Würfeln. Fossilien zählen einen Punkt und bleiben bis zum Ende geheim.

Einstellen lässt sich im Warteraum: Zielpunkte, Größe und Form des Planeten, zufällige oder feste Meilensteine, Zugzeit und ob man zum Würfeln schüttelt, den Knopf drückt oder beides geht.

## Schutz vor Schummeln

Der volle Stand liegt nur beim Spielleiter. Sein Handy würfelt, mischt und prüft jeden Zug. Die anderen bekommen einzeln und verschlüsselt nur ihre eigene Sicht: fremde Rohstoffe und Fundkarten nur als Anzahl, geklaute und ausgegrabene Karten nur für die Beteiligten, Stapel und Zufall nie. Auch die Computer entscheiden nur nach der Sicht ihres Platzes.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `planet.js` | erzeugt den Planeten: Felder, Kreuzungen, Kanten, Zahlen |
| `rules.js` | Kosten, Bauplätze, Tauschkurs, Meilensteine; rechnet mit Stand und Sicht gleich |
| `engine.js` | alle Züge, ohne Oberfläche und mit festem Zufall im Stand |
| `view.js` | was ein Platz wissen darf |
| `bots.js` | Computer in drei Stufen |
| `game.js` | Anschluss an `src/partie.js`, Prüfung fremder Züge und Sichten |
| `config.js`, `settings.js` | Einstellungen und Formular |
| `ui.js`, `art.js`, `text.js`, `planet.css` | Tisch, Zeichnungen, Texte |

Schrift: Unbounded, liegt in `schrift/` mit Lizenz.

## Stärke der Computer messen

`node tools/planet-levels.mjs 150 schwer,mittel,mittel,mittel`

Gemessen am 24.12.2026: Schwer gewinnt gegen drei Mittel 51 % (ein Mittel 16 %), Mittel gegen drei Leicht 80 %, Schwer gegen Mittel zu zweit 73 %. Eine Partie dauert zu viert etwa 10 Runden, zu zweit 18, zu sechst 7.
