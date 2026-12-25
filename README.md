# Zauberstich, die Spielesammlung

Spiele für Freunde, jeder am eigenen Handy: ohne Konto, ohne Werbung und ohne eigenen Server. Fehlen Leute, spielt in den
meisten Spielen der Computer mit.

**Spielen:** <https://jeremiassaur-2002.github.io/spielesammlung/>

| Stand | |
|---|---|
| **Live** | Wizard und Wizard Extreme, beschrieben ab [So kommst du ins Spiel](#so-kommst-du-ins-spiel) |
| **Im Test** | alle [27 Spiele der Sammlung](#die-spielesammlung), dazu Spielen ohne Internet. Sie liegen im Zweig [`claude/testfassung`](../../tree/claude/testfassung) und kommen hierher, sobald sie ausprobiert sind. |

> **Die Adresse ist neu.** Bis zum 25. Dezember 2026 endete sie auf `/wizard/`. Alte Links, QR-Codes und Symbole auf dem
> Home-Bildschirm funktionieren nicht mehr. Wer die Android-App hat, installiert [zauberstich.apk](zauberstich.apk) einmal
> neu über die alte. Name, Archiv und Statistik bleiben dabei erhalten.

<p align="center">
  <img src="docs/bilder/start.jpg" width="220" alt="Startseite">
  <img src="docs/bilder/tisch.jpg" width="220" alt="Spieltisch">
  <img src="docs/bilder/warteraum.jpg" width="220" alt="Warteraum mit Tipp">
</p>

## Inhalt

- [Die Spielesammlung](#die-spielesammlung)
- [So kommst du ins Spiel](#so-kommst-du-ins-spiel)
- [Eine Partie starten](#eine-partie-starten)
- [Was die App kann](#was-die-app-kann)
- [Regeln und Einstellungen](#regeln-und-einstellungen)
- [Computer-Spieler](#computer-spieler)
- [Fair Play und Datenschutz](#fair-play-und-datenschutz)
- [Technik](#technik)
- [Entwickeln](#entwickeln)
- [Projektaufbau](#projektaufbau)
- [Hinweis zu Wizard](#hinweis-zu-wizard)

## Die Spielesammlung

<p align="center">
  <img src="docs/bilder/sammlung.jpg" width="150" alt="Startbildschirm mit 27 Spielen">
  <img src="docs/bilder/planet.jpg" width="150" alt="Planetensiedler">
  <img src="docs/bilder/buden.jpg" width="150" alt="Budenbesitzer">
  <img src="docs/bilder/wurf.jpg" width="150" alt="Noch ein Wurf">
  <img src="docs/bilder/kugel.jpg" width="150" alt="Kugelschieber">
  <img src="docs/bilder/poker.jpg" width="150" alt="Poker">
</p>

Diese 27 Spiele sind gebaut und werden gerade getestet. Live ist davon bisher nur Wizard.

| Spiel | Worum es geht | Spieler | Computer |
|---|---|---|---|
| **Karten** | | | |
| Wizard | Stiche ansagen und genau treffen | 3 bis 6 | sechs Stufen |
| Uno | Klassisch, Flip, Extreme, No Mercy und weitere Versionen | 2 bis 16 | vier Stufen |
| Zehnter Stock | zehn Aufgaben, mit jeder ein Stockwerk höher | 2 bis 6 | ja |
| Poker | setzen, bluffen, aussteigen | 2 bis 8 | ja |
| Skat | reizen, drücken, stechen | 3 | ja |
| Doppelkopf | herausfinden, wer dein Partner ist | 4 | ja |
| Durak | angreifen, schlagen, nicht der Dumme sein | 2 bis 6 | ja |
| Schummler | verdeckt ablegen und dabei lügen | 3 bis 8 | ja |
| Arschloch | Karten loswerden und König werden | 3 bis 8 | ja |
| **Große Spielpläne** | | | |
| Planetensiedler | Tunnel und Kuppeln bauen, Rohstoffe tauschen | 2 bis 6 | ja |
| Budenbesitzer | Buden kaufen, Lichterketten aufhängen, Eintritt kassieren | 2 bis 6 | ja |
| Ländereroberer | Gebiete auf der Weltkarte besetzen, geheime Aufträge erfüllen | 2 bis 6 | ja |
| **Würfel** | | | |
| Noch ein Wurf | weiterklettern oder lieber sichern | 2 bis 6 | ja |
| Wurmklau | Teller mit Würmern sichern oder klauen | 2 bis 7 | ja |
| Mäxchen | würfeln, verdeckt ansagen, anzweifeln | 2 bis 8 | ja |
| Flunkerfuchs | höher bieten oder anzweifeln | 2 bis 8 | ja |
| **Zu zweit** | | | |
| Schach | den König matt setzen, mit oder ohne Uhr | 2 | ja |
| Mühle | drei in einer Reihe, dann fliegt ein Stein | 2 | ja |
| Schiffe versenken | die Flotte des anderen finden | 2 | ja |
| Vier Murmeln | vier in einer Reihe | 2 | ja |
| Tic Tac Toe | klassisch oder in der großen Fassung | 2 | ja |
| Kugelschieber | Pinguine gegen Walrosse auf dem Eis | 2 | ja |
| **Für die große Runde** | | | |
| Werwolf | Wer im Dorf ist ein Wolf? | 5 bis 16 | nein |
| Meme-Runde | der beste Spruch zum Bild gewinnt | 3 bis 15 | nein |
| Rotzlöffel | das nervigste Kind großziehen | 3 bis 6 | ja |
| Galgenmännchen | Wörter raten, bevor das Männchen hängt | 2 bis 16 | ja |
| Achtung, die Kurve! | lenken, Lücken finden, übrig bleiben | 2 bis 6 | nein |

Wo nichts anderes steht, gibt es die Computer in drei Stufen: Leicht, Mittel und Schwer. In den Spielen für zwei und bei Skat
und Doppelkopf dürfen bis zu 16 in den Raum, die übrigen schauen zu.

Alle Namen stehen in einer einzigen Datei, `src/namen.js`. Wer dort einen Namen ändert, ändert ihn überall. Jedes Spiel hat einen
eigenen Zweig, `claude/spielesammlung` enthält die gemeinsame Technik und `claude/testfassung` alles zusammen.

## So kommst du ins Spiel

Ab hier geht es um die Fassung, die heute live ist: Wizard und Wizard Extreme.

| Gerät | So geht's |
|---|---|
| **Android** | [zauberstich.apk](zauberstich.apk) laden und öffnen. Beim ersten Mal fragt Android, ob Apps aus dieser Quelle installiert werden dürfen; das einmal erlauben. Die App lädt immer die neueste Fassung aus dem Netz, du musst sie also nie neu installieren. |
| **iPhone / iPad** | Den Link oben in Safari öffnen, auf **Teilen** tippen, dann **Zum Home-Bildschirm**. Danach startet Zauberstich wie eine App, ohne Adressleiste. |
| **Computer** | Einfach den Link im Browser öffnen. |

Es braucht keine Anmeldung und kein Konto. Gespeichert wird nur auf dem eigenen Gerät (Name, Aussehen,
Spielarchiv, Statistik).

## Eine Partie starten

1. Namen eingeben, **Raum erstellen**. Du bist jetzt Spielleiter.
2. Den fünfstelligen **Code** an die anderen schicken (oder über **Einladen** teilen). Sie geben ihn ein und
   tippen **Beitreten**.
3. Fehlen Leute, nimm **Computer** dazu und wähle ihre Stufe.
4. Unter **Regeln einstellen** wählst du Spielart, Ausgabe und Regeln. Die Sitzordnung lässt sich ändern.
5. **Start**. Gespielt wird zu dritt bis zu sechst (Wizard Extreme: drei bis fünf).

Verliert jemand die Verbindung, können die anderen mit einem Tipp den Computer für ihn spielen lassen (die
**Vertretung**); mit Zugzeit übernimmt der Computer nach Ablauf von selbst. Kommt er zurück, holt sein Handy den
Stand nach und er spielt weiter.

## Was die App kann

- **Echter Spieltisch:** Karten fächern sich auf, Stiche wandern zum Gewinner, Punkteblock wie auf Papier.
- **Alle Ausgaben:** Klassik, 20 Jahre, 25 Jahre, 30 Jahre, jeweils mit ihren Sonderkarten.
- **Wizard Extreme:** Vorhersage mit Chips, Rot ist Trumpf, Schwarzer Magier, Strafpunkte.
- **Hauskarten:** sechs eigene Zusatzkarten (Eisblock, Kobold, Schatztruhe, Elster, Schwur, Dirigent), einzeln
  zuschaltbar.
- **Computer in fünf Stufen:** Leicht, Mittel, Schwer, Experte, Ultra.
- **Trainer-Tipp:** Der Spielleiter erlaubt ihn für alle oder einzelne Spieler; dann zeigt ein Knopf, was der
  Experte spielen würde.
- **Tipps:** im Warteraum und im Menü, passend zu den Regeln der Partie.
- **Reaktionen:** Emojis und kurze Texte, die bei allen als Sprechblase erscheinen. Jeder kann sie für sich
  ausschalten.
- **Rangliste am Spielende:** Platzierung, Trefferquote, längste Serie, beste Runde und kleine Auszeichnungen.
- **Spielarchiv und Statistik:** Jede Partie lässt sich Stich für Stich nachsehen; die Statistik zählt Partien,
  Siege, Treffer und Durchschnitt je Mitspieler.
- **Zugzeit:** auf Wunsch mit Uhr; läuft sie ab, spielt der Computer für dich oder es gibt Strafpunkte.
- **Zurück zum Tisch:** Bist du dran, schließen sich offene Fenster wie Menü oder Punkteblock von selbst.
- **Aussehen:** Holztisch oder „Magisch bei Kerzenlicht“, dazu sieben Kartendesigns (Klassik, Porzellan,
  Silber, Perlmutt, Obsidian, Figuren, Edel). Alle Bilder sind eigene Zeichnungen.

## Regeln und Einstellungen

Die Grundregeln stehen in der App unter **Regeln ansehen**. Der Spielleiter kann einstellen:

| Einstellung | Möglichkeiten |
|---|---|
| Spielart | Wizard, Wizard Extreme |
| Ausgabe | Klassik, 20 Jahre, 25 Jahre, 30 Jahre |
| Ansage | **±1-Regel** (die Ansagen dürfen zusammen nicht die Kartenzahl ergeben; ab Runde 1 oder ab einer späteren Runde), frei, verdeckt (gleichzeitig), geheim (erst am Rundenende sichtbar) |
| Varianten (Klassik) | Hellsehen (Runde 1 mit Karte an der Stirn), Einfarbig, Maximus |
| Wolke | Ansage sofort oder erst am Rundenende ändern |
| Hauskarten | jede der sechs einzeln an oder aus |
| Trainer-Tipp | aus, für alle, für einzelne Spieler |
| Zugzeit | aus oder mit Uhr; nach Ablauf spielt der Computer oder es gibt Strafpunkte |
| Vertretung | Stufe des Computers, der für abwesende Spieler einspringt |

**Sonderkarten der Ausgaben:** Drache, Fee, Bombe, Wolke, Jongleur, Gestaltenwandler, Werwolf, Vampir und Hexe,
je nach Ausgabe. Halte im Spiel eine Karte gedrückt, dann erklärt die App ihre Regel.

**Wertung Wizard:** genau getroffen = 20 Punkte + 10 je Stich; daneben = −10 je Stich Abstand.
**Wertung Extreme:** übrige Farbchips 2, schwarze Chips 3, weiße Chips 4 Strafpunkte; wer am Ende die wenigsten
hat, gewinnt.

## Computer-Spieler

Alle Stufen spielen **fair**: Sie kennen nur, was ein Mensch an ihrem Platz auch weiß, also die eigene Hand,
die gespielten Karten, die Ansagen bzw. Chips und wer welche Farbe nicht bedienen konnte. Ein Test tauscht
die Karten der anderen aus und prüft, dass der Computer trotzdem genau gleich spielt.

| Stufe | So spielt sie |
|---|---|
| Leicht | macht absichtlich Fehler, gut für Einsteiger |
| Mittel | schätzt seine Hand ab und spielt nach festen Regeln |
| Schwer | merkt sich jede gespielte Karte und wer welche Farbe nicht mehr hat |
| Experte | spielt vor jedem Zug viele mögliche Kartenverteilungen bis zum Rundenende durch |
| Ultra | denkt bis zu 3 Sekunden nach: in Wizard mit gut sechsmal so viel Rechnung wie Experte, in Extreme mit einer gründlicheren Suche nach der besten Vorhersage |

Ultra rechnet in einem Web Worker, der Tisch bleibt also bedienbar. Seine Bedenkzeit läuft gleichzeitig mit der
üblichen kurzen Pause der Computer; in kleinen Runden merkt man sie kaum. Läuft bei einem Menschen die Zugzeit ab
und die Vertretung steht auf Ultra, spielt für diesen einen Zug Experte, weil der Zug sofort kommen muss.

**Wie stark ist Ultra?** Gemessen mit einem Doppel-Duell: Dieselben Kartenverteilungen werden einmal mit Ultra an
einem Platz und lauter Experten gespielt, einmal nur mit Experten. So zählt nur der Unterschied der Spielweise.

| Spiel | Ergebnis |
|---|---|
| Wizard Extreme | 2,7 ± 0,5 Strafpunkte weniger je Partie (40 Verteilungen × 4 Plätze). Ultra spielt die Karten wie Experte, sucht aber die Vorhersage gründlicher. |
| Wizard | kein messbarer Unterschied zu Experte: −1,4 ± 10,0 Punkte je Partie (40 Verteilungen × 4 Plätze), Trefferquote 63,0 % gegen 62,5 %. Einzelne Züge sind etwas besser (+0,6 ± 0,3 Punkte je Entscheidung im Entscheidungs-Duell), in ganzen Partien zeigt sich das aber nicht. |

Experte ist in Wizard also schon nah an dem, was dieses Rechenverfahren hergibt. Deutlich stärker würde der
Computer erst mit einer anderen Methode, etwa einer Bewertung, die aus vielen Partien gegen sich selbst gelernt
wird. Ausprobiert und wieder verworfen, weil es gegen Experte nicht messbar half: die gedachten Kartenverteilungen nach
den Ansagen oder Chips der anderen gewichten, „Sequential Halving“ (Rechenzeit auf die besten Kandidaten
verteilen), die eigene Simulation ohne Blick in fremde Karten und in Extreme mehr Verteilungen beim Ausspielen.

## Fair Play und Datenschutz

- **Kein eigener Server.** Die Handys schicken sich ihre Züge über öffentliche MQTT-Broker (WebSocket).
  Alle Nachrichten sind mit einem Schlüssel aus dem Raum-Code verschlüsselt (AES-GCM); wer den Code nicht
  kennt, kann nichts mitlesen.
- **Jedes Handy rechnet das Spiel selbst.** Aus Startwert, Regeln und der Liste der Züge ergibt sich der
  Spielstand auf allen Geräten gleich. Ein Zug, der nicht erlaubt ist, wird von jedem Gerät abgelehnt.
- **Ehrlicher Hinweis:** Weil es keinen Server gibt, liegt die Kartenverteilung technisch auf jedem Handy.
  Die App zeigt fremde Karten nie an, aber wer mit Entwicklerwerkzeugen im Browser sucht, könnte sie finden.
  Gegen Freunde, die schummeln wollen, schützt also nur Vertrauen.
- **Keine Werbung, keine Analyse, keine Konten.** Gespeichert wird nur lokal im Browser.

## Technik

- **Reines HTML, CSS und JavaScript** (ES-Module), ohne Build-Schritt und ohne Framework. Einzige fremde
  Bibliothek ist `vendor/mqtt.min.js`.
- **Deterministische Spiel-Engine:** `src/engine.js` (Wizard) und `src/extreme.js` (Extreme) berechnen den
  Zustand aus Startwert, Regeln und Zügen. Jeder Zug hat eine fortlaufende Nummer (Slot); kommen Nachrichten
  doppelt oder in falscher Reihenfolge an, sortiert `GameSync` sie.
- **Computer-Züge** rechnet nur ein Gerät (das erste anwesende Menschen-Handy) und schickt sie wie normale
  Züge. Ultra rechnet in einem Web Worker, damit der Tisch flüssig bleibt; geht das nicht, in kleinen Stücken.
- **Versionsstempel:** `tools/stamp.mjs` schreibt eine Import-Map mit `?v=` in `index.html`, damit nach einem
  Update alle Geräte frische Dateien laden. Haben Mitspieler eine ältere Fassung, zeigt der Warteraum einen
  Hinweis und der Start wartet, bis alle neu geladen haben.
- **Android-App:** `android/` ist ein kleines Gradle-Projekt mit einer WebView, die die Online-Fassung lädt
  (offline zeigt sie eine Hinweisseite). Der Signierschlüssel liegt nicht im Repository.

## Entwickeln

Voraussetzung: Node.js 18 oder neuer.

```bash
npm install          # nur für die Tests (lokaler MQTT-Broker, mqtt, ws)
npm test             # alle Tests (Engine, Regeln, Computer, Netz, Oberfläche-Bausteine)
python3 -m http.server 8123   # dann http://localhost:8123/ öffnen
```

Hilfreiche Adress-Zusätze beim Testen:

| Zusatz | Wirkung |
|---|---|
| `?p=anna` | eigenes Profil in diesem Tab (Name, Raum, Archiv getrennt), so kann man mit mehreren Tabs spielen |
| `?broker=ws://127.0.0.1:1884` | eigenen MQTT-Broker statt der öffentlichen nehmen |
| `?ts=0.3` | Zugzeit verkürzt (nur zum Testen) |

Werkzeuge in `tools/`:

| Datei | Zweck |
|---|---|
| `stamp.mjs` | Versionsstempel vor jeder Auslieferung: `node tools/stamp.mjs` |
| `levels.mjs` | Turnier der Computer-Stufen gegeneinander (`--extreme`, `--house`) |
| `duel.mjs` | Doppel-Duell: ein Kandidat gegen lauter Experten auf denselben Kartenverteilungen |
| `decide.mjs` | Entscheidungs-Duell: vergleicht einzelne Züge mit dem Experten (wenig Streuung) |
| `solo.mjs` | baut eine Fassung nur gegen Computer, ohne Netz (`node tools/solo.mjs <Zielordner>`) |

**Ausliefern:** Tests grün, `node tools/stamp.mjs`, dann auf `main` pushen. GitHub Pages veröffentlicht den
Stand von `main`; die Android-App lädt ihn beim nächsten Start.

## Projektaufbau

```
index.html            Seite mit Start, Warteraum und Tisch (plus Import-Map)
styles.css            Aussehen
manifest.webmanifest  App-Angaben für den Home-Bildschirm
zauberstich.apk       Android-App zum Laden
src/
  engine.js           Wizard-Regeln (Ansagen, Stiche, Sonderkarten, Hauskarten, Wertung)
  extreme.js          Wizard-Extreme-Regeln
  cards.js            Karten, Ausgaben, Sonderkarten
  config.js           Regel-Einstellungen und ihre Prüfung
  game.js             wählt je nach Spielart die passende Engine und Computer-Stufe
  room.js             Raum: Warteraum, Spielstart, Züge, Vertretung, Reaktionen
  net.js              MQTT-Verbindung zu mehreren Brokern, Verschlüsselung
  bot.js, xbot.js     Stufe Mittel (Wizard, Extreme)
  ai/                 Stufen Leicht, Schwer, Experte, Ultra; Simulation; Worker
  tips.js             Tipps zu Regeln und Karten
  ranking.js          Rangliste am Spielende
  stats.js            Statistik aus dem Archiv
  archive.js          Spielarchiv
  ui/                 Oberfläche: Tisch, Blätter, Einstellungen, Kartenbilder (skins/)
tests/                Tests mit node:test
tools/                Werkzeuge (siehe oben)
android/              Android-Projekt (WebView)
docs/superpowers/     Spezifikation und Umsetzungspläne aller Ausbaustufen
```

## Hinweis zu Wizard

Wizard ist ein Spiel von Ken Fisher, erschienen bei AMIGO. Zauberstich ist ein privates Fanprojekt ohne
Verbindung zu AMIGO und verwendet keine Original-Grafiken, Logos oder Texte der Spielschachtel. Die
Hauskarten sind eigene Erfindungen. Auch die übrigen Spiele verwenden eigene Zeichnungen und Texte (die Meme-Runde dazu freie Bilder) und haben keine
Verbindung zu den Verlagen ihrer Vorbilder.
