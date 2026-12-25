# Uno

Uno in sieben Versionen für 2 bis 16 Spieler, online am eigenen Handy oder gegen Computer. Startbildschirm, Raum und
Verschlüsselung kommen von der Sammlung ([Schnittstelle](../../docs/spiele-schnittstelle.md)); alles, was nur Uno
betrifft, liegt in diesem Ordner.

## Versionen

| Version | Besonderheit | Karten |
|---|---|---|
| Klassisch | das Original mit +2 und +4 | 108 |
| Flip | jede Karte hat zwei Seiten, die dunkle ist härter | 112 |
| Extreme | statt zu ziehen, drückt man auf den Kartenwerfer | 112 |
| No Mercy | bis +10, wer 25 Karten hat, ist raus | 168 |
| Teams | der Partner sitzt gegenüber; gerade Spielerzahl ab 4 | 112 |
| Liar | Karten verdeckt legen und etwas behaupten | 112 |
| All Wild | jede Karte ist ein Joker | 112 |

Reicht ein Kartensatz nicht für alle Hände, kommt ein zweiter dazu: ab 11 Spielern, bei No Mercy und Liar ab 9.

## Einstellungen

Welche Hausregeln es gibt, hängt von der Version ab. Jede lässt sich einzeln schalten:

| Regel | Gibt es bei | Am Anfang |
|---|---|---|
| Stapeln | allen außer Liar | an |
| Ziehen, bis etwas passt | Klassisch, Flip, No Mercy, Teams | nur bei No Mercy an |
| Dazwischenwerfen | Klassisch, Flip, Extreme, No Mercy, Teams | aus |
| 7 tauscht, 0 gibt weiter | Klassisch, No Mercy, Liar | bei No Mercy und Liar an |
| Joker anzweifeln | Klassisch, Flip | an |
| UNO selbst rufen | allen | aus, die App ruft |

Dazu kommen Länge (einzelne Runde oder bis 200, 500 oder 1000 Punkte), Zugzeit und die Stufe der Vertretung.

## Eigene Festlegungen

Wo die Anleitungen nichts sagen oder die App abweicht:

- **Stapeln** ist von Anfang an erlaubt, auch wo die Anleitung es verbietet. Drauflegen darf man nur eine Ziehkarte,
  die mindestens so stark ist wie die letzte.
- **Kartenwerfer:** Mattel nennt keine Wahrscheinlichkeiten. Hier kommt in 56 % der Fälle nichts, sonst 1 bis 6 Karten.
- **No Mercy:** Die Anleitung nennt nur die Gesamtzahl von 168 Karten. Die Aufteilung stammt von zwei Regelseiten, die
  dieselben Zahlen angeben.
- **Flip:** Von den anderen sieht man die Seite, die gerade nicht gespielt wird, wie am echten Tisch. Wer sie sich merkt,
  kennt nach einem Flip ihre Karten. Die Karten sind sortiert, und vom Stapel sieht man die andere Seite nicht.

## Computer-Spieler

| Stufe | So spielt sie |
|---|---|
| Leicht | nimmt meistens irgendeine erlaubte Karte |
| Mittel | spielt nach festen Regeln und übersieht manchmal etwas |
| Schwer | merkt sich, wer welche Farbe nicht hatte, und spielt mögliche Verteilungen durch |
| Allwissend | kennt alle Hände, aber nicht die Reihenfolge im Stapel |

Leicht, Mittel und Schwer kennen nur, was ein Mensch an ihrem Platz auch weiß. Schwer merkt sich bei Flip auch die
sichtbaren Seiten der anderen. Tests tauschen dafür die verdeckten
Karten aus und prüfen, dass sich nichts ändert. Dass ein Computer die Karten kennt, sieht nur der Spielleiter.

Uno ist zu einem großen Teil Glück, deshalb liegen die Stufen enger beisammen als bei Wizard. Gemessen mit
`node tools/uno-levels.mjs`: ein Computer der höheren Stufe gegen drei der niedrigeren. Gleich stark wären 25 %, bei
Teams 50 %.

| Version | Mittel gegen Leicht | Schwer gegen Mittel |
|---|---|---|
| Klassisch | 40,5 % | 30,4 % |
| Flip | 40,1 % | 28,6 % |
| Extreme | 39,5 % | 29,9 % |
| No Mercy | 34,1 % | 29,0 % |
| Teams | 68,2 % | 55,2 % |
| Liar | 38,1 % | 27,1 % |
| All Wild | 34,5 % | 26,3 % |

Schwer ist hier ohne das Durchspielen von Verteilungen gemessen, also nur mit seinen Regeln. Ob das Durchspielen zu
viert etwas bringt, ließ sich nicht sicher messen. Allwissend gewinnt gegen drei Mittlere in Klassisch 48,8 ± 4,7 %,
in All Wild 50,8 ± 6,9 %.

## Wer welche Karten kennt

Der volle Stand liegt nur auf dem Handy des Spielleiters (`Host` in `session.js`). Alle anderen bekommen allein ihre
eigene Sicht aus `view.js`: die eigene Hand, die Ablage und die Kartenzahlen der anderen. Fremde Karten, der Stapel
und verdeckte Lügenkarten kommen darin nicht vor, sie lassen sich also auch mit Entwicklerwerkzeugen nicht finden.
Nur bei Flip gehört die unbenutzte Seite der anderen dazu, weil sie am Tisch jeder sieht.
Der Spielleiter selbst könnte sie auf seinem Handy finden.

- Züge sind nur Wünsche. Der Spielleiter prüft Absender, Reihenfolge und Regel und lehnt alles andere ab.
- Vor jedem Zug kommt neuer Zufall aus dem Gerät dazu. Aus gesehenen Karten lässt sich der Stapel nicht berechnen.
- Zeichnen lässt sich nur eine Sicht, deren Karten, Farben und Plätze es gibt. Namen werden als Text ausgegeben.
- Darf man dazwischenwerfen, warten Computer immer gleich lang. Sonst verriete die Pause, wer die gleiche Karte hat.

Ist jemand offline, spielt nach kurzer Zeit ein Computer für ihn, bis er zurück ist. Fehlt der Spielleiter, wartet
die Partie. Ein Neuladen übersteht sie bei allen.

## Dateien

| Datei | Inhalt |
|---|---|
| `cards.js`, `config.js` | Kartensätze, Versionen, Hausregeln |
| `engine.js` | Regeln, ohne Oberfläche und Netz |
| `view.js` | was ein Platz sehen darf |
| `bots.js` | Computer-Spieler |
| `session.js` | Spielleiter und Mitspieler im Raum |
| `ui.js`, `uno.css`, `art.js`, `text.js`, `settings.js` | Tisch, Kartenbilder, Sätze, Einstellungen |
| `main.js` | Einstieg für die Sammlung |
| `schrift/` | Dela Gothic One, Lizenz SIL OFL 1.1 |

Tests: `node --test tests/uno-*.test.js`

## Regelquellen

- Anleitungen von Mattel zu [Flip](https://service.mattel.com/instruction_sheets/GDR44_German.pdf),
  [Extreme](https://service.mattel.com//instruction_sheets/V9364%20German.pdf),
  [No Mercy](https://service.mattel.com/instruction_sheets/HVW18-Eng.pdf) und
  [Teams](https://service.mattel.com/instruction_sheets/JLG93-Eng.pdf)
- Beschreibungen zu [Liar](https://www.geekyhobbies.com/liars-uno-rules/) und
  [All Wild](https://www.geekyhobbies.com/uno-all-wild-card-game-rules/)

Alle Kartenbilder sind eigene Zeichnungen. UNO ist eine Marke von Mattel; dieses private Fan-Projekt steht in keiner
Verbindung zu Mattel.
