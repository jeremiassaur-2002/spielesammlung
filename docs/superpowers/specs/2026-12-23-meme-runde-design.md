# Meme-Runde: Entwurf

Stand 2026-12-23. Partyspiel nach dem Vorbild von „What Do You Meme?“ als eines von vier Spielen in der App.

## Wunsch
Freunde spielen am eigenen Handy. Ein Bild liegt aus, jeder legt den lustigsten Spruch dazu, ein Richter liest vor
und wählt. Vor allem Memes, und die Spieler wollen eigene hochladen können.

**Von Jeremias entschieden**
- Bilder: eigene und freie, vor allem Memes, Hochladen muss gehen.
- Einer ist Richter, alle geben ihm ihre Karten, er liest sie vor. Wer die Runde gewinnt, wird neuer Richter.
- Kartenschutz ohne Server: Nur das Handy des Spielleiters kennt alle Karten.

**Noch offen (Karte im Thread), Vorschlag**
- Humor: ein harmloser und ein derber Stapel (ab 18), einzeln zuschaltbar.
- Joker zum Selbertippen, dazu 3 bis 10 Spieler.

**Meine Vorgaben (änderbar)**
- 7 Handkarten, nach jeder Runde nachziehen. Sprüche bleiben bis zur Entscheidung ohne Namen.
- Sieg bei 5 gewonnenen Bildern (einstellbar 3, 5, 7, 10). Der erste Richter wird ausgelost.
- Nur der Spielleiter drückt „Weiter“ nach dem Rundenergebnis. Keine Computergegner.
- Eigener Name „Meme-Runde“, eigenes buntes Aussehen statt Holztisch.

## Nicht-Ziele
- Keine Original-Texte, Original-Fotos oder Logos von „What Do You Meme?“.
- Keine bekannten Meme-Vorlagen im Repository.
- Kein Server, kein Konto, keine dauerhafte Ablage fremder Bilder auf anderen Handys.

## Eine Runde
1. **Bild wählen.** Der Richter sieht vier Vorschläge aus den eingeschalteten Quellen, kann neu mischen oder ein
   eigenes Bild nehmen. Die anderen sehen, wer Richter ist, und ihre Hand.
2. **Spruch legen.** Alle außer dem Richter legen eine Karte oder tippen mit einem Joker selbst. Bis alle gelegt
   haben, lässt sich die Karte tauschen. Der Richter sieht nur, wer schon gelegt hat.
3. **Vorlesen.** Der Richter deckt die gemischten Sprüche einzeln auf. Jeder Spruch erscheint bei allen
   gleichzeitig groß am Bild.
4. **Entscheiden.** Der Richter tippt den besten an und bestätigt.
5. **Ergebnis.** Name und Spruch des Siegers, dann alle anderen mit Namen. Der Sieger bekommt das Bild als Punkt.
   Der Spielleiter drückt „Weiter“, der Sieger ist der neue Richter.

Am Ende steht eine Siegertafel mit den gewonnenen Bildern samt Sprüchen.

## Einstellungen im Warteraum
Stapel (harmlos, ab 18), Bildquellen (Imgflip, freie Bilder, eigene), Joker je Spieler (0 bis 5, Vorgabe 2), Siegpunkte,
Legezeit (aus, 60, 90 Sekunden), Hand tauschen gegen ein gewonnenes Bild (an, aus). Mindestens ein Stapel und eine Bildquelle
müssen an sein.

## Bilder
| Quelle | Woher | Wer lädt |
|---|---|---|
| Imgflip | `api.imgflip.com/get_memes`, 100 beliebte Vorlagen | jedes Handy direkt, nur Adressen auf `i.imgflip.com` erlaubt |
| Freie Bilder | gemeinfrei oder CC0, verkleinert in `src/meme/bilder/`, Herkunft in `quellen.md` | mit der App |
| Eigene | Galerie oder Kamera, bleiben auf dem Handy des Besitzers (IndexedDB) | der Besitzer schickt sie verschlüsselt, erst wenn sie gebraucht werden |

- Imgflip verlangt bei eingebundenen Bildern einen Link zu imgflip.com: steht am Bild und in den Einstellungen.
- Eigene Bilder werden auf dem Handy neu gezeichnet: höchstens 1000 px, Ziel 100 KB. Dabei fallen Aufnahmeort und
  andere Metadaten weg.
- Übertragung in Stücken über `room.sendGame`, fehlende Stücke fordert das Empfängerhandy nach. Kommt ein Bild nach
  15 Sekunden nicht an, kann der Richter ein anderes nehmen.
- Fällt Imgflip aus, bleiben die anderen Quellen.

## Ansätze für den Spielstand
1. **Wie Wizard:** Jedes Handy rechnet alles aus Startwert und Zügen. Einfach, aber jedes Handy kennt alle Hände.
   Widerspricht dem Kartenschutz.
2. **Spielleiter führt (gewählt):** Sein Handy hält Stapel und Hände, schickt jedem nur die eigene Hand
   (`room.sendTo`) und allen den öffentlichen Stand (`room.sendGame`). Die anderen schicken nur Wünsche, der
   Spielleiter prüft sie.
3. **Kartenmischen mit Kryptografie:** Auch der Spielleiter sieht nichts. Viel Aufwand, langsam auf Handys, nicht
   verlangt.

## Verbindungsabbrüche
- Jeder öffentliche Stand trägt eine laufende Nummer. Wer eine Lücke merkt oder neu lädt, fragt den Spielleiter.
- Der Spielleiter sichert den Stand auf seinem Handy und macht nach einem Neuladen weiter.
- Fällt der Spielleiter ganz aus, übernimmt der nächste: Er fragt die Hände ab und mischt aus den übrigen Karten
  einen neuen Stapel. Bereits gelegte, noch nicht aufgedeckte Sprüche schicken die Handys erneut.
- Fehlt ein Spieler, geht die Runde ohne ihn weiter. Fehlt der Richter, lost der Spielleiter einen neuen aus.

## Aufbau
```
src/meme/
  main.js      mount/unmount/settings für die App
  engine.js    Regeln, reine Funktionen: Stand + Aktion -> neuer Stand, Sicht je Spieler
  host.js      führt den Stand, prüft Wünsche, sichert, übernimmt
  client.js    empfängt Stand und Hand, schickt Wünsche
  bilder.js    Quellen, Verkleinern, Stückeln, Nachfordern, IndexedDB
  sprueche.js  eigene Sprüche: harmlos und ab 18
  view.js      Oberfläche
  meme.css     alles unter .g-meme
  bilder/      freie Bilder und quellen.md
```
Gemeinsame Dateien ändert der Wizard-Thread. Hier kommt nur der Eintrag „meme“ in `src/games.js` dazu.

## Prüfen
- Engine: Rundenablauf, Richterwechsel zum Sieger, Nachziehen, Joker, Tausch, Spielende, ungültige Wünsche.
- Schutz: Die Sicht eines Spielers und jede Nachricht an alle enthalten keine fremde Hand und vor dem Ergebnis nicht,
  von wem ein Spruch ist.
- Bilder: Stückeln, verlorene und doppelte Stücke, fremde Adressen werden abgelehnt.
- Ganze Partie mit mehreren Handy-Fenstern über einen lokalen Broker, dazu Neuladen und Ausfall des Spielleiters.
