# Doppelkopf

Stichspiel für vier mit geheimen Partnern, bis zu 16 im Raum (die vier Plätze nach dem Geber spielen, die anderen setzen reihum
aus). Grundlage sind die [Turnier-Spielregeln des Deutschen Doppelkopf-Verbands](https://doko-verband.de/shared-files/11534/),
dazu [pagat.com](https://www.pagat.com/schafkopf/doko.html) und die
[Kurzregeln von online-doppelkopf.com](https://www.online-doppelkopf.com/kurzregeln.pdf). Der Name kommt aus `src/namen.js`.

| Datei | Inhalt |
| --- | --- |
| `config.js` | Einstellungen und ihre Grenzen |
| `cards.js` | Karten, Trümpfe je Spielart, Bedienen, Stiche |
| `score.js` | Fristen der Ansagen und Abrechnung |
| `who.js` | wer nach allem, was offen am Tisch liegt, zu welcher Partei gehört |
| `rules.js` | Ablauf und was ein Platz sehen darf, Anschluss an die Spielleitung `src/partie.js` |
| `bots.js`, `fast.js` | Leicht, Mittel (Faustregeln), Schwer (spielt 90 mögliche Kartenverteilungen durch) |
| `ui.js`, `art.js`, `text.js`, `settings.js`, `doppelkopf.css` | Tisch, Zeichnungen, Texte, Warteraum, Aussehen |

`node tools/doppelkopf-levels.mjs schwer mittel 24` misst die Computerstufen gegeneinander.

## Einstellungen

Anfangs an: Neunen, Soli, Fuchs, Karlchen, Stich mit 40 Augen, Augen am Tisch anzeigen. Anfangs aus: zweite Herz-10 schlägt die
erste, Schweinchen, Armut, Bockrunden.

## Festlegungen

- Karten heißen hier `kDa` und `kDb`, weil es jede zweimal gibt.
- Vor dem Spiel wählen alle vier gleichzeitig und verdeckt. Solo geht vor Armut, Armut vor Hochzeit, bei gleichem Rang zählt, wer
  zuerst herauskommt. Herauskommen darf immer der Platz nach dem Geber, auch im Solo.
- Hochzeit: Partner wird, wer in den ersten drei Stichen den ersten fremden Stich holt, sonst wird es ein Solo.
- Re und Kontra gehen bis 11 Karten auf der Hand, keine 90 bis 10, keine 60 bis 9, keine 30 bis 8, schwarz bis 7. Ohne Neunen gilt
  jeweils eine Frist mit zwei Karten weniger. Erwidern geht mit einer Karte weniger. Bei einer Hochzeit verschieben sich die
  Fristen um die Stiche bis zur Klärung.
- Wer gewinnt, bekommt alle Posten: gewonnen 1, unter 90, 60, 30 und ohne Stich je 1, Re und Kontra je 2, jede Absage 1.
  Scheitern beide Seiten an ihrer eigenen Absage, gewinnt keiner, und es zählt nur, was jede Seite geschafft hat.
- „Gegen die Kreuz-Damen“ und Sonderpunkte gibt es nicht im Solo, das erste auch nicht bei Armut. Allein zählt alles dreifach.
- Armut: höchstens drei Trümpfe, das Karo-Ass zählt mit. Wie viele Trümpfe zurückgehen, erfahren alle. Nimmt sie keiner, gibt
  derselbe Geber neu.
- Schweinchen: Beide Karo-Asse in einer Hand sind die höchsten Trümpfe, solange Karo Trumpf ist.
- Bockrunden: Nach 120 zu 120, verlorenem Solo oder verlorenem Re oder Kontra zählen die nächsten vier Spiele doppelt.

## Was geheim bleibt

Alle Karten und die Parteien kennt nur das Handy des Spielleiters. Jedes andere Handy bekommt die eigenen Karten, und eine Partei
erst, wenn sie sich aus gelegten Kreuz-Damen, Ansagen und den eigenen Karten sicher ergibt. Ein stilles Solo steht nur bei dem, der
es spielt. Der gemeldete Fuchs sagt nicht, ob er beim Gegner gelandet ist. Eine überstimmte Meldung vor dem Spiel erfährt niemand.
Die Bedenkzeit der Computer hängt nicht von ihren Karten ab, und sie rechnen nur mit der Sicht ihres Platzes.

Schrift der Überschrift: Sansita Swashed (Omnibus-Type), SIL Open Font License 1.1.
