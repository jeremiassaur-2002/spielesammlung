# Schummler

Kartenspiel für 3 bis 8 Spieler: verdeckt ablegen, einen Wert ansagen, dabei lügen dürfen. Grundlage sind
[Verish' ne Verish'](https://pagat.com/beating/verish.html) und [Cheat](https://pagat.com/beating/cheat.html) bei pagat.com
sowie die Anleitung [Lügen](https://c.tabletopia.com/games/luegen/rules/lgen-de/de). Der Name kommt aus `src/namen.js`.

| Datei | Inhalt |
| --- | --- |
| `config.js` | Einstellungen und ihre Grenzen |
| `rules.js` | Spielregeln und was ein Platz sehen darf, Anschluss an die Spielleitung `src/partie.js` |
| `bots.js` | Leicht, Mittel, Schwer (merkt sich Karten und schätzt, wie wahrscheinlich eine Ansage stimmt) |
| `ui.js`, `art.js`, `text.js`, `settings.js`, `schummler.css` | Tisch, Zeichnungen, Texte, Warteraum, Aussehen |

## Festlegungen

- Wer beginnt, wählt den Wert für alle. Jeder legt eine bis vier Karten, aussetzen geht nicht.
- Zweifeln darf nur der Nächste (normal) oder jeder. Bei „jeder“ ist nach jedem Legen 3 Sekunden Zeit, bei den letzten Karten
  4,5 Sekunden, erst dann darf der Nächste legen.
- Aufgedeckt werden nur die zuletzt gelegten Karten. Gelogen: Der Lügner nimmt den Stapel, der Zweifler beginnt. Ehrlich: Der
  Zweifler nimmt den Stapel und setzt aus.
- Deck: bis vier Spieler 32 Karten, ab fünf 52, fest einstellbar. Vier Gleiche legt die App offen weg (abschaltbar).
- Eine Runde läuft, bis nur noch einer Karten hat (normal, er bekommt einen Strich), oder endet beim Ersten ohne Karten (ein
  Sieg).
- In der nächsten Runde beginnt, wer übrig geblieben ist oder am meisten Karten übrig hatte.

## Was geheim bleibt

Fremde und verdeckt gelegte Karten kennt nur das Handy des Spielleiters. Die anderen Handys bekommen nur Anzahlen, und Karten
im Stapel erst, wenn sie aufgedeckt sind. Beim Nehmen sieht nur der Nehmer, was im Stapel lag. Die Denkzeit der Computer und die
Wartezeit hängen nie davon ab, ob jemand lügt. Computer rechnen nur mit der Sicht ihres Platzes.

Schrift der Überschrift: Chango (Fontstage), SIL Open Font License 1.1.
