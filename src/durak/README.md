# Durak

Kartenspiel für 2 bis 6 Spieler. Grundlage: [Podkidnoy Durak](https://www.pagat.com/beating/podkidnoy_durak.html) und
[Perevodnoy Durak](https://www.pagat.com/beating/perevodnoy_durak.html) bei pagat.com. Der Name kommt aus `src/namen.js`.

| Datei | Inhalt |
| --- | --- |
| `cards.js`, `config.js` | Karten als Zahl 0 bis 51, Einstellungen |
| `engine.js` | Spielregeln, rein und ohne Netz |
| `view.js` | was ein Platz sehen darf, Prüfung einer Sicht, Stand für den Computer aus seiner Sicht |
| `bots.js` | Leicht, Mittel (Faustregeln), Schwer (merkt sich Karten, probiert Züge aus, rechnet den Schluss zu zweit genau) |
| `rules.js` | Anschluss an die gemeinsame Spielleitung `src/partie.js`, prüft jeden Zug von außen |
| `platz.js` | gemeinsamer Spieltisch mit Mitspielern in der oberen Hälfte |
| `ui.js`, `art.js`, `text.js`, `settings.js`, `durak.css` | Tisch, Zeichnungen, Texte, Warteraum, Aussehen |

## Festlegungen

- Deck 24, 36 (normal) oder 52 Karten. Bei 24 Karten und fünf oder sechs Spielern bekommt jeder vier Karten.
- Zuschaltbar: Weiterschieben (anfangs aus), Nachlegen durch alle (anfangs an), niedrigsten Trumpf tauschen (anfangs aus).
- Nächste Runde: links vom Durak (normal), gegen den Durak oder niedrigster Trumpf. Dauer: offen, bis 3-mal oder 5-mal Durak.
- Höchstens sechs Angriffskarten und nie mehr, als der Verteidiger zu Beginn des Angriffs hatte.
- Werden die Letzten gleichzeitig fertig, ist es unentschieden.

## Was geheim bleibt

Fremde Karten kennt nur das Handy des Spielleiters. Wer mit dem Nachlegen fertig ist, steht in keiner Sicht, denn daran ließe
sich ablesen, wer noch passende Karten hat. Wer nichts nachlegen kann, wird nach einer zufälligen Pause übersprungen. Computer
rechnen nur mit der Sicht ihres Platzes und dem, was offen auf dem Tisch lag.

Stärke messen: `node tools/durak-levels.mjs [Partien] [Spieler]`. Schrift der Überschrift: Ruslan Display (Oleg Snarsky, Denis
Masharov, Vladimir Rabdu), SIL Open Font License 1.1.
