# Erziehungsspiel (Kennung `rotz`)

Partyspiel für 3 bis 6 Leute. Jeder zieht ein Kind groß, das nervigste gewinnt. Karten, Ereignisse, Sprüche, Figuren und Bilder sind für diese App neu geschrieben und gezeichnet. Der Name steht nur in `src/namen.js`.

## Ablauf

1. **Taufe:** Jeder sucht Name und Gesicht seines Kindes aus. Im Warteraum lässt sich das auf „zufällig“ stellen.
2. **Vier Alter** (3, 6, 9 und 13 Jahre) mit je drei Runden, einstellbar auf zwei oder vier. Jedes Alter beginnt mit einem Ereignis: Es ändert eine Regel und legt fest, für welche Eigenschaft es am Ende eine Urkunde gibt. Jede der vier Eigenschaften kommt einmal dran.
3. **Zug:** Eine von vier Karten spielen und nachziehen, oder alle Karten tauschen.
4. **Ende des Alters:** Urkunde (5 Punkte, bei Gleichstand jeder), manchmal 3 Trostpunkte für das bravste Kind. Die Handkarten verfallen.

| Karte | Wirkung |
| --- | --- |
| Streich, +2 bis +4 | zählt meistens beim eigenen Kind |
| Brav, −2 bis −4 | geht an ein anderes Kind |
| Nö! | wehrt eine Karte gegen das eigene Kind ab |
| Selber! | schickt die Karte zurück, der andere darf sich auch wehren |
| Petze | streicht den letzten Streich eines anderen Kindes |
| Mitläufer | macht den letzten Streich eines anderen Kindes nach |
| Klau | nimmt einem anderen Kind 3 Punkte weg |
| Sturmfrei | sofort zwei weitere Karten spielen |

## Humor

300 Karten und 32 Ereignisse, je zur Hälfte harmlos und derb (ab 18). Der Spielleiter schaltet beide Stapel einzeln, einer ist immer an. Derb heißt Flüche, Klo und fertige Eltern. Nichts Sexuelles und keine Gewalt gegen ein Kind.

## Dateien

- `karten.js` alle Texte, Karten und Ereignisse
- `config.js`, `settings.js` Einstellungen und ihr Formular
- `grund.js`, `rules.js` Regeln, laufen nur beim Spielleiter
- `bots.js` Computergegner in drei Stufen (`node tools/rotz-levels.mjs` misst sie gegeneinander)
- `ui.js`, `art.js`, `text.js`, `rotz.css` Anzeige
- `schrift/` Titan One, Lizenz liegt daneben

## Schutz gegen Schummeln

Handkarten der anderen, der Stapel und kommende Ereignisse verlassen das Handy des Spielleiters nicht. Es prüft jeden Zug selbst: richtiger Platz, Karte wirklich auf der Hand, erlaubtes Ziel. Wer getroffen wird, wird immer gefragt, auch ohne Abwehrkarte. Sonst könnte man an der Pause ablesen, was er auf der Hand hat.
