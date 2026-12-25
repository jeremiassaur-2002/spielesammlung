# Schach

Schach für zwei, dazu bis zu 14 Zuschauer. Raum, Sitzplätze, Name und Spielleitung kommen von der Sammlung
([Schnittstelle](../../docs/spiele-schnittstelle.md)).

## Regeln und Festlegungen

- Es gelten die normalen Schachregeln mit Rochade, en passant und Umwandlung in Dame, Turm, Läufer oder Springer.
- Es spielen immer genau zwei: die ersten beiden Sitzplätze. Alle anderen schauen zu. Jeder sieht die eigene Seite unten.
- Wer in der ersten Partie Weiß hat, wird ausgelost, danach wechselt es. Ein Sieg gibt einen Punkt, ein Remis jedem einen halben.
- Remis ist es von selbst bei Patt, bei der dritten gleichen Stellung, nach 50 Zügen ohne Schlagen und ohne Bauernzug und wenn
  niemand mehr mattsetzen kann. Dazu kommt Remis durch Einigung. Nach einem Angebot muss man zehn Halbzüge bis zum nächsten warten.
- Einstellbar: Schachuhr (anfangs aus, sonst 5, 10 oder 15 Minuten), Felder zeigen (anfangs an), Tipps (anfangs aus),
  Zug zurücknehmen (anfangs aus, sonst mit Zustimmung des anderen, der Computer sagt immer Ja).
- Die Uhr läuft ab dem ersten Zug von Weiß. Ist die Zeit um, verliert man, außer der andere könnte gar nicht mehr mattsetzen.
  Schläft das Handy des Spielleiters oder lädt er neu, steht die Uhr so lange still.
- Ist jemand weg, zieht nach 15 Sekunden ein Computer für ihn. Angebote beantwortet der Computer für Menschen nie.
- Petrol, Holz oder Schwarz-Weiß stellt jeder im Menü für sein eigenes Handy ein.

## Kein Schummeln

Der Stand liegt beim Spielleiter: die Liste aller Züge, aus der sich alles andere ergibt. Er prüft bei jedem Zug, wer dran ist
und ob der Zug erlaubt ist, erkennt selbst Matt und Remis und führt die Uhr. Andere Handys schicken nur Wünsche. Jedes Handy
spielt die Liste noch einmal nach und zeigt keinen Stand, in dem ein unmöglicher Zug steht. Verdecktes gibt es nicht.
Nicht zu verhindern ist, dass sich jemand die Züge von einem anderen Schachprogramm vorsagen lässt.

## Computer

| Stufe | So spielt sie |
|---|---|
| Leicht | sieht nur den eigenen Zug und direkte Schlagabtausche, schätzt unscharf und übersieht oft etwas |
| Mittel | sieht auch die Antwort des anderen, schätzt etwas unscharf |
| Schwer | rechnet 1,2 Sekunden so tief wie möglich, mit Uhr und wenig Restzeit kürzer |

Alle drei kennen ein paar Eröffnungen (`buch.js`). Mittel gewann 59 von 60 Partien gegen Leicht, Schwer alle 16 gegen Mittel.
Der Computer rechnet in Häppchen von etwa 9 ms, dazwischen kann der Browser zeichnen. Nachmessen:
`node tests/schach-messen.mjs` (Angaben stehen oben in der Datei).

## Dateien

| Datei | Inhalt |
|---|---|
| `brett.js` | Stellung, Zugerzeugung, Zugnamen, ohne Oberfläche und Netz |
| `verlauf.js` | aus der Zugliste die Stellung, Wiederholungen und das Ende |
| `rules.js` | Anbindung an `src/partie.js`, Einstellungen, Angebote, Uhr, Prüfung fremder Inhalte |
| `denker.js`, `werte.js`, `buch.js` | Computer: Suche, Bewertung, Eröffnungen |
| `uhr.js` | Zeit des Spielleiters, die beim Schlafen stehen bleibt |
| `ui.js`, `art.js`, `text.js`, `settings.js`, `schach.css` | Bildschirm, Figuren, Sätze, Warteraum |
| `schrift/` | Cormorant Unicase, SIL Open Font License |

Die Zugerzeugung ist gegen die bekannten Zählungen aller Zugfolgen geprüft (perft, `tests/schach-brett.test.js`).
