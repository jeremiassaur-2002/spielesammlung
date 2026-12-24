# Vier Murmeln

Spiel für zwei: Wer hat zuerst vier Murmeln der eigenen Farbe in einer Reihe? Online am eigenen Handy oder gegen einen
Computer. Raum, Sitzplätze, Name und Spielleitung kommen von der Sammlung ([Schnittstelle](../../docs/spiele-schnittstelle.md)).

## Regeln und Festlegungen

- Sieben Röhren mit je sechs Plätzen. Waagerecht, senkrecht oder schräg zählt.
- Es spielen immer genau zwei: die ersten beiden Sitzplätze. Platz 1 hat Rot, Platz 2 Blau, alle anderen schauen zu.
  Wer spielt und wer welche Farbe hat, ändert der Spielleiter über die Sitzplätze.
- Wer die erste Runde anfängt, wird ausgelost, danach wechselt es. Der Punktestand läuft weiter, bis der Spielleiter die
  Partie beendet.
- Rot hat ein weißes Band, Blau einen Stern. So lassen sie sich auch ohne Farbe unterscheiden.
- Tipps sind anfangs aus. Der Spielleiter stellt 3 pro Runde oder beliebig viele ein, immer gleich für beide. Der andere
  sieht, dass ein Tipp genommen wurde, aber nicht welcher.

## Kein Schummeln

Der Stand liegt beim Spielleiter. Er prüft bei jedem Zug, wer dran ist und ob in die Röhre noch etwas passt, und er zählt
die Tipps. Andere Handys schicken nur Wünsche. Verdecktes gibt es nicht, deshalb rechnet das eigene Handy den Tipp aus.

## Computer

| Stufe | So spielt sie | Gemessen |
|---|---|---|
| Leicht | nimmt meistens eine offene Vier und sperrt oft, sonst Zufall | |
| Mittel | sieht zwei Züge voraus und schätzt ungenau | gewinnt 98 % gegen Leicht |
| Schwer | rechnet eine halbe Sekunde so tief wie möglich, Endspiele bis zum Schluss | gewinnt 94 % gegen Mittel |

Nachmessen: `node tools/murmeln-levels.mjs [Partien] [Stellungen je Zug] [Paarung, z. B. schwer-mittel]`

## Dateien

| Datei | Inhalt |
|---|---|
| `engine.js` | Regeln, ohne Oberfläche und Netz |
| `rules.js` | Anbindung an `src/partie.js` |
| `bots.js` | Computer und Tipps |
| `config.js`, `settings.js` | Einstellungen im Warteraum |
| `ui.js`, `art.js`, `text.js`, `murmeln.css` | Brett, Zeichnungen, Sätze |
| `schrift/` | Fredoka, SIL Open Font License |
