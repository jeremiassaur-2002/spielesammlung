# Kugelschieber

Spiel für zwei: Pinguine gegen Walrosse auf einer Eisscholle. Wer zuerst sechs vom anderen ins Wasser schubst, gewinnt die
Runde. Raum, Sitzplätze, Name und Spielleitung kommen von der Sammlung ([Schnittstelle](../../docs/spiele-schnittstelle.md)).

## Regeln und Festlegungen

- 61 Felder. Ein Zug bewegt eine bis drei eigene Kugeln, die in einer Reihe direkt nebeneinander liegen, um ein Feld.
- Längs schieben zwei eine und drei bis zu zwei gegnerische vor sich her. Seitwärts geht es nur auf freie Felder. Eigene
  Kugeln schiebt man nie ins Wasser.
- Es spielen immer genau zwei: die ersten beiden Sitzplätze. Platz 1 hat die Pinguine, Platz 2 die Walrosse, alle anderen
  schauen zu. Jeder sieht die eigene Seite unten.
- Einstellbar: sechs oder vier im Wasser, drei eigene Aufstellungen (Kolonie, Flügel, Gemischt) oder auslosen, Randbruch.
- Randbruch (anfangs an): Nach 40 Zügen ohne Platscher bricht der äußere Ring ab, in den letzten zehn Zügen davor sieht man
  Risse. Wer darauf steht, zählt für den anderen. Erreichen beide zugleich das Ziel, gewinnt, wer mehr hat. Das geht bis zu
  sieben Feldern so weiter, danach entscheidet der Stand.
- Wer nicht ziehen kann, setzt aus. Tipps gibt es nicht.
- Wer die erste Runde anfängt, wird ausgelost, danach wechselt es.
- Bunt oder Schwarz-Weiß stellt jeder im Menü für sein eigenes Handy ein.

## Kein Schummeln

Der Stand liegt beim Spielleiter. Er prüft bei jedem Zug, wer dran ist, wem die Kugeln gehören und ob der Schub erlaubt ist,
und zählt selbst mit. Andere Handys schicken nur Wünsche. Verdecktes gibt es nicht.

## Computer

| Stufe | So spielt sie |
|---|---|
| Leicht | sieht nur den eigenen Zug, schätzt unscharf und übersieht auch mal einen Platscher |
| Mittel | sieht auch die Antwort des anderen, schätzt etwas unscharf |
| Schwer | rechnet 0,7 Sekunden so tief wie möglich |

In je 30 Partien gewann die stärkere Stufe jedes Mal. Eine Runde zwischen Computern dauert je nach Paarung im Schnitt 60 bis
110 Züge. Schwer gegen Schwer gewinnt in 50 bis 60 % der Partien, wer anfängt. Nachmessen: `node tests/kugel-messen.mjs`
(Angaben stehen oben in der Datei).

## Dateien

| Datei | Inhalt |
|---|---|
| `scholle.js` | Felder, Aufstellungen, Schübe, Randbruch, ohne Oberfläche und Netz |
| `rules.js` | Anbindung an `src/partie.js`, Einstellungen, Prüfung fremder Inhalte |
| `bots.js` | Computer |
| `wahl.js` | vom Antippen, Wischen und Ziehen zum Schub |
| `ui.js`, `art.js`, `text.js`, `settings.js`, `kugel.css` | Bildschirm, Zeichnungen, Sätze, Warteraum |
| `schrift/` | Baloo 2, SIL Open Font License |
