# Mühle

Spiel für zwei: Weizenbrötchen gegen Roggenbrötchen auf einem Mühlstein. Drei nebeneinander auf einer Linie sind eine Mühle,
dann nimmt man dem anderen eins weg. Raum, Sitzplätze, Name und Spielleitung kommen von der Sammlung
([Schnittstelle](../../docs/spiele-schnittstelle.md)).

## Regeln und Festlegungen

- 24 Punkte, jeder hat neun Brötchen. Erst legen beide abwechselnd ihre neun, danach zieht man auf einer Linie zum nächsten
  freien Punkt.
- Wer nur noch zwei hat oder nicht mehr ziehen kann, verliert die Runde.
- Brötchen in einer Mühle sind geschützt. Liegen alle in Mühlen, darf man irgendeins nehmen.
- Unentschieden: dreimal dieselbe Lage mit demselben am Zug, oder 50 Züge von jedem ohne neue Mühle
  ([Quelle](https://www.brettspielnetz.de/spielregeln/muehle.php?pdf=1)).
- Es spielen immer genau zwei: die ersten beiden Sitzplätze. Platz 1 hat Weizen, Platz 2 Roggen, alle anderen schauen zu.
- Einstellbar: mit nur noch drei springen (anfangs an), ein oder zwei wegnehmen bei zwei Mühlen mit einem Zug (anfangs eins),
  Tipps aus, drei pro Runde oder immer (anfangs aus). Den Tipp sieht nur, wer ihn holt. Der andere sieht, dass einer geholt
  wurde.
- Wer die erste Runde anfängt, wird ausgelost, danach wechselt es.

## Kein Schummeln

Der Stand liegt beim Spielleiter. Er prüft bei jedem Zug, wer dran ist, wem das Brötchen gehört, ob der Weg frei ist und ob
das Weggenommene geschützt war. Mühlen, Punkte, Tipps und das Ende zählt er selbst. Andere Handys schicken nur Wünsche.
Verdecktes gibt es nicht, nur der Tipp geht allein an den, der ihn geholt hat.

## Computer

| Stufe | So spielt sie |
|---|---|
| Leicht | sieht nur den eigenen Zug, schätzt unscharf und übersieht auch mal eine Mühle |
| Mittel | sieht auch die Antwort des anderen, schätzt etwas unscharf |
| Schwer | rechnet 0,7 Sekunden so tief wie möglich |

Je 30 Partien, Schwer dabei mit nur 40 000 Stellungen je Zug (etwa 0,04 Sekunden auf dem Messrechner):

| Paarung | Siege | unentschieden |
|---|---|---|
| Leicht gegen Zufallszüge | 30 zu 0 | 0 |
| Mittel gegen Leicht | 29 zu 1 | 0 |
| Schwer gegen Mittel | 26 zu 3 | 1 |
| Schwer gegen Leicht | 30 zu 0 | 0 |

Zwischen zwei gleich starken Computern gewinnen beide Plätze etwa gleich oft. Schwer gegen Schwer gewinnt aber meist, wer als
Zweiter legt: 19 von 20 entschiedenen Partien mit 8000 Stellungen je Zug, 10 weitere endeten unentschieden. Deshalb wechselt
der Anfang jede Runde. Nachmessen: `node tests/muehle-messen.mjs` (Angaben stehen oben in der Datei).

## Dateien

| Datei | Inhalt |
|---|---|
| `brett.js` | Punkte, Linien, Mühlen und erlaubte Züge, ohne Oberfläche und Netz |
| `rules.js` | Anbindung an `src/partie.js`, Einstellungen, Prüfung fremder Inhalte |
| `bots.js` | Computer und Tipps |
| `ui.js`, `art.js`, `text.js`, `settings.js`, `muehle.css` | Bildschirm, Zeichnungen, Sätze, Warteraum |
| `schrift/` | Caprasimo, SIL Open Font License |
