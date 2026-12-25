# Zauberstich, die Spielesammlung

Spiele für Freunde, jeder am eigenen Handy: ohne Konto, ohne Werbung und ohne eigenen Server. Fehlen Leute, spielt in den
meisten Spielen der Computer mit.

**Spielen:** <https://jeremiassaur-2002.github.io/spielesammlung/>

Alle 27 Spiele laufen online, gegen Computer und auch [ohne Internet](#ohne-internet-spielen), wenn ihr beieinander seid.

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
- [Ohne Internet spielen](#ohne-internet-spielen)
- [Wizard: was es kann](#wizard-was-es-kann)
- [Wizard: Regeln und Einstellungen](#wizard-regeln-und-einstellungen)
- [Wizard: Computer-Spieler](#wizard-computer-spieler)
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

Auf dem Startbildschirm liegen alle Spiele auf einen Blick. Nach links gewischt sind sie nach Gruppen sortiert.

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

Alle Namen stehen in einer einzigen Datei, `src/namen.js`. Wer dort einen Namen ändert, ändert ihn überall. Viele Spiele haben eine
eigene Beschreibung mit Regeln und Quellen in `src/<Kennung>/README.md`.

## So kommst du ins Spiel

| Gerät | So geht's |
|---|---|
| **Android** | [zauberstich.apk](zauberstich.apk) laden und öffnen. Beim ersten Mal fragt Android, ob Apps aus dieser Quelle installiert werden dürfen; das einmal erlauben. Die App bringt alle Spiele mit und holt sich neue Fassungen von selbst, sobald Netz da ist. Wer sie vor dem Spielen ohne Internet installiert hat, muss sie dafür **einmal** neu laden. |
| **iPhone / iPad** | Den Link oben in Safari öffnen, auf **Teilen** tippen, dann **Zum Home-Bildschirm**. Danach startet Zauberstich wie eine App, ohne Adressleiste. |
| **Computer** | Einfach den Link im Browser öffnen. |

Es braucht keine Anmeldung und kein Konto. Gespeichert wird nur auf dem eigenen Gerät (Name, Aussehen,
Spielarchiv, Statistik).

## Eine Partie starten

1. Spiel antippen, Namen eingeben, **Raum erstellen**. Du bist jetzt Spielleiter.
2. Den fünfstelligen **Code** an die anderen schicken. Sie geben ihn ein und tippen **Beitreten**. Oder auf **Einladen**
   tippen: Wer bei dir ist, scannt den QR-Code, allen anderen schickst du den Link.
3. Fehlen Leute, nimm **Computer** dazu und wähle ihre Stufe.
4. Unter **Regeln einstellen** stellst du das Spiel ein, zum Beispiel Varianten und Zugzeit. Die Sitzordnung lässt sich ändern.
5. **Start**. Wie viele mitspielen können, steht in der Tabelle oben (Wizard Extreme: drei bis fünf).

Verliert jemand die Verbindung, können die anderen mit einem Tipp den Computer für ihn spielen lassen (die
**Vertretung**); mit Zugzeit übernimmt der Computer nach Ablauf von selbst. Kommt er zurück, holt sein Handy den
Stand nach und er spielt weiter. Ist der Spielleiter weg, wartet die Partie auf ihn.

## Ohne Internet spielen

Das geht, wenn ihr beieinander seid und **einer die Android-App hat**. Die anderen brauchen nur ihre Kamera und den Browser,
auch auf dem iPhone.

1. In der Android-App ein Spiel öffnen und auf **Ohne Internet spielen** tippen, dann **Hotspot öffnen**. Android fragt
   einmal nach der Erlaubnis „Geräte in der Nähe“ (bis Android 12: „Standort“).
2. Die anderen scannen den Code **1. WLAN** und verbinden sich, danach den Code **2. Spiel**. Das Spiel öffnet sich im Browser.
3. Namen eingeben, **Beitreten**, los.

**Im selben WLAN, ohne Hotspot:** Tippe auf **Schon im selben WLAN**, oder in jedem Raum der Android-App auf **Einladen** und
**Im selben WLAN**. Die anderen scannen einen einzigen QR-Code und bekommen das Spiel direkt von deinem Handy. Ist das Internet
da, gilt zugleich der Raum-Code: Wer nicht bei euch ist, kommt mit ihm in denselben Raum. In Gast-WLANs dürfen sich Handys oft
nicht sehen, dann hilft nur der Hotspot.

Gut zu wissen:

- Manche Handys wollen ein WLAN ohne Internet wieder verlassen. Dann „trotzdem verbunden bleiben“ wählen, auf Android notfalls
  die mobilen Daten kurz ausschalten.
- Der Raum läuft auf dem Handy des Spielleiters. Legt er die App in den Hintergrund, wartet die Partie. Geht der Hotspot aus,
  bietet die App an, ihn wieder zu öffnen, und das Spiel geht weiter.
- Wie viele Geräte in einen Hotspot passen, bestimmt das Handy, oft sind es 8 bis 10. Für größere Runden ein normales WLAN nehmen.
- Bei Mitspielern im Browser kommt die Seite vom Handy des Spielleiters. Browser geben ihr deshalb keinen Schüttelsensor, gewürfelt
  wird per Knopf. Name, Spielarchiv und eigene Memes vom Spielen im Netz sind dort ebenfalls nicht da.
- Bekannte Meme-Vorlagen aus dem Netz fehlen ohne Internet.

## Wizard: was es kann

- **Echter Spieltisch:** Karten fächern sich auf, Stiche wandern zum Gewinner, Punkteblock wie auf Papier.
- **Alle Ausgaben:** Klassik, 20 Jahre, 25 Jahre, 30 Jahre, jeweils mit ihren Sonderkarten.
- **Wizard Extreme:** Vorhersage mit Chips, Rot ist Trumpf, Schwarzer Magier, Strafpunkte.
- **Hauskarten:** sechs eigene Zusatzkarten (Eisblock, Kobold, Schatztruhe, Elster, Schwur, Dirigent), einzeln
  zuschaltbar.
- **Computer in sechs Stufen:** Leicht, Mittel, Schwer, Experte, Ultra und Allwissend.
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

## Wizard: Regeln und Einstellungen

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

## Wizard: Computer-Spieler

Alle Stufen außer Allwissend spielen **fair**: Sie kennen nur, was ein Mensch an ihrem Platz auch weiß, also die eigene Hand,
die gespielten Karten, die Ansagen bzw. Chips und wer welche Farbe nicht bedienen konnte. Ein Test tauscht
die Karten der anderen aus und prüft, dass der Computer trotzdem genau gleich spielt.

| Stufe | So spielt sie |
|---|---|
| Leicht | macht absichtlich Fehler, gut für Einsteiger |
| Mittel | schätzt seine Hand ab und spielt nach festen Regeln |
| Schwer | merkt sich jede gespielte Karte und wer welche Farbe nicht mehr hat |
| Experte | spielt vor jedem Zug viele mögliche Kartenverteilungen bis zum Rundenende durch |
| Ultra | denkt bis zu 3 Sekunden nach: in Wizard mit gut sechsmal so viel Rechnung wie Experte, in Extreme mit einer gründlicheren Suche nach der besten Vorhersage |
| Allwissend | kennt die Karten aller Spieler und spielt die Runde damit durch. Nur der Spielleiter sieht die Stufe, bei den anderen steht nur „Computer“. |

Ultra rechnet in einem Web Worker, der Tisch bleibt also bedienbar. Seine Bedenkzeit läuft gleichzeitig mit der
üblichen kurzen Pause der Computer; in kleinen Runden merkt man sie kaum. Läuft bei einem Menschen die Zugzeit ab
und die Vertretung steht auf Ultra, spielt für diesen einen Zug Experte, weil der Zug sofort kommen muss.

**Wie stark ist Ultra?** Gemessen mit einem Doppel-Duell: Dieselben Kartenverteilungen werden einmal mit Ultra an
einem Platz und lauter Experten gespielt, einmal nur mit Experten. So zählt nur der Unterschied der Spielweise.

| Spiel | Ergebnis |
|---|---|
| Wizard Extreme | 2,7 ± 0,5 Strafpunkte weniger je Partie (40 Verteilungen × 4 Plätze). Ultra spielt die Karten wie Experte, sucht aber die Vorhersage gründlicher. |
| Wizard | kein messbarer Unterschied zu Experte: −1,4 ± 10,0 Punkte je Partie (40 Verteilungen × 4 Plätze), Trefferquote 63,0 % gegen 62,5 %. Einzelne Züge sind etwas besser (+0,6 ± 0,3 Punkte je Entscheidung im Entscheidungs-Duell), in ganzen Partien zeigt sich das aber nicht. |

**Allwissend** im selben Doppel-Duell: In Wizard holt die Stufe 121 ± 27 Punkte mehr je Partie als Experte
(8 Verteilungen × 4 Plätze), in Wizard Extreme 3,6 ± 0,9 Strafpunkte weniger (14 Verteilungen × 4 Plätze).

Experte ist in Wizard also schon nah an dem, was dieses Rechenverfahren hergibt. Deutlich stärker würde der
Computer erst mit einer anderen Methode, etwa einer Bewertung, die aus vielen Partien gegen sich selbst gelernt
wird. Ausprobiert und wieder verworfen, weil es gegen Experte nicht messbar half: die gedachten Kartenverteilungen nach
den Ansagen oder Chips der anderen gewichten, „Sequential Halving“ (Rechenzeit auf die besten Kandidaten
verteilen), die eigene Simulation ohne Blick in fremde Karten und in Extreme mehr Verteilungen beim Ausspielen.

## Fair Play und Datenschutz

- **Kein eigener Server.** Die Handys schicken sich ihre Züge über öffentliche MQTT-Broker (WebSocket).
  Alle Nachrichten sind mit einem Schlüssel aus dem Raum-Code verschlüsselt (PBKDF2 mit 600.000 Runden, AES-GCM);
  wer den Code nicht kennt, müsste ihn mit viel Rechenaufwand erraten. Karten blieben selbst dann verborgen.
- **Nur das Handy des Spielleiters kennt alle Karten.** Er mischt mit einem geheimen Startwert und prüft jeden Zug.
  Jedes andere Handy bekommt nur seine eigene Sicht: fremde Karten, Stapel und geheime Ansagen fehlen darin und
  lassen sich auch mit Entwicklerwerkzeugen nicht finden. Diese Sicht ist mit einem Schlüssel je Gerätepaar
  (ECDH) verschlüsselt, andere Mitspieler können sie also ebenfalls nicht lesen. Nach dem Spielende werden
  Startwert und Züge offengelegt, damit jeder die Partie im Archiv nachspielen und nachprüfen kann.
- **Unterschriften:** Jedes Gerät unterschreibt seine Nachrichten (ECDSA). Niemand kann im Namen eines anderen
  spielen, das Spiel starten oder Regeln ändern.
- **Die Folge davon:** Der Spielleiter selbst könnte mit Entwicklerwerkzeugen alle Karten finden. Und ist sein Handy
  weg oder die App im Hintergrund, pausiert die Partie, bis er zurück ist; ein Neuladen übersteht sie.
- **Ohne Internet** gilt derselbe Schutz. Der Vermittler auf dem Handy des Spielleiters sieht nur verschlüsselte Nachrichten. Die
  Seite selbst kommt dort allerdings unverschlüsselt (http) durchs WLAN: Wer im selben Hotspot Angriffswerkzeuge einsetzt, könnte
  sie unterwegs verändern. Mit den Entwicklerwerkzeugen des Browsers geht das nicht.
- **Grenzen:** Beim ersten Beitritt vertrauen die Geräte dem, was sie im Raum zuerst sehen. Den Raum-Code also nur an
  die Mitspieler geben.
- **Keine Werbung, keine Analyse, keine Konten.** Gespeichert wird nur lokal im Browser.

## Technik

- **Reines HTML, CSS und JavaScript** (ES-Module), ohne Build-Schritt und ohne Framework. Fremde
  Bibliotheken liegen in `vendor/`: MQTT, dazu fürs Spielen ohne Internet QR-Codes und Verschlüsselung in JavaScript.
- **Deterministische Spiel-Engine:** `src/engine.js` (Wizard) und `src/extreme.js` (Extreme) berechnen den
  Zustand aus Startwert, Regeln und Zügen. Sie laufen beim Spielleiter (`HostMatch` in
  `src/match.js`). Jeder Zug hat eine fortlaufende Nummer (Slot); die anderen Geräte bekommen je Zug nur die
  Änderungen ihrer Sicht (`src/view.js`) und holen Fehlendes selbst nach.
- **Computer-Züge** rechnet das Gerät des Spielleiters. Ultra und Allwissend rechnen in einem Web Worker, damit der Tisch flüssig bleibt; geht das nicht, in kleinen Stücken.
- **Mehrere Spiele:** Startbildschirm, Raum und Verbindung sind gemeinsam, jedes weitere Spiel ist ein eigenes Modul
  in `src/<spiel>/` (siehe [Schnittstelle](docs/spiele-schnittstelle.md)).
- **Sicherheitsregel (CSP)** in `index.html`: Die Seite führt nur eigene Scripts aus und spricht nur mit den
  eingetragenen Adressen.
- **Versionsstempel:** `tools/stamp.mjs` schreibt eine Import-Map mit `?v=` in `index.html`, damit nach einem
  Update alle Geräte frische Dateien laden. Haben Mitspieler eine ältere Fassung, zeigt der Warteraum einen
  Hinweis und der Start wartet, bis alle neu geladen haben.
- **Android-App:** `android/` ist ein kleines Gradle-Projekt mit einer WebView. Sie zeigt eine eigene Kopie der Seite und
  vergleicht sie bei jedem Start mit der veröffentlichten (`files.txt` mit Prüfsummen). Fürs Spielen ohne Internet öffnet sie einen
  Hotspot und startet einen kleinen Web- und Nachrichtenserver
  ([Beschreibung](docs/superpowers/specs/2026-12-24-offline-design.md)). Der Signierschlüssel liegt nicht im Repository.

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
| `?broker=ws://127.0.0.1:1884` | eigenen MQTT-Broker nehmen (nur auf `localhost` bzw. `127.0.0.1`) |
| `?ts=0.3` | Zugzeit verkürzt (nur zum Testen) |

Werkzeuge in `tools/`:

| Datei | Zweck |
|---|---|
| `stamp.mjs` | Versionsstempel vor jeder Auslieferung: `node tools/stamp.mjs` |
| `levels.mjs` | Turnier der Computer-Stufen gegeneinander (`--extreme`, `--house`) |
| `duel.mjs` | Doppel-Duell: ein Kandidat gegen lauter Experten auf denselben Kartenverteilungen |
| `decide.mjs` | Entscheidungs-Duell: vergleicht einzelne Züge mit dem Experten (wenig Streuung) |
| `browser.mjs` | zwei Handys im Browser mit lokalem Broker: Raum, Beitritt, Start, Bilder |
| `lan.mjs` | startet den Server der Android-App am Computer (braucht Java): `node tools/lan.mjs`, dann von einem Handy im selben WLAN öffnen |
| `lan-browser.mjs` | mehrere Handys im Browser ganz ohne Internet: Beitritt per QR-Code, Partie, Hotspot-Ausfall, Neustart der App; mit `WAY=wlan` im selben WLAN, einer per QR-Code und einer per Raum-Code |
| `solo.mjs` | baut eine Fassung nur gegen Computer, ohne Netz (`node tools/solo.mjs <Zielordner>`) |

**Ausliefern:** Tests grün, `node tools/stamp.mjs`, dann auf `main` pushen. GitHub Pages veröffentlicht den
Stand von `main`; die Android-App lädt ihn beim nächsten Start. Eine neue `zauberstich.apk` braucht es nur, wenn sich etwas in
`android/` ändert.

**Android-App bauen** (Java 17 und Android-SDK): `gradle -p android assembleProbe` baut eine Test-App, die neben der echten
installiert werden kann. `assembleRelease` baut die echte und braucht den Signierschlüssel.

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
  net.js              MQTT-Verbindung zu mehreren Brokern, Verschlüsselung, Unterschriften
  lanpool.js          Verbindung beim Spielen ohne Internet (statt der Broker)
  softcrypto.js       Verschlüsselung, wo der Browser keine anbietet (Seite über http)
  match.js, view.js   Partie beim Spielleiter und die Sicht jedes Platzes
  games.js            Liste der Spiele auf dem Startbildschirm
  clean.js            prüft und entschärft, was von anderen Geräten kommt
  bot.js, xbot.js     Stufe Mittel (Wizard, Extreme)
  ai/                 Stufen Leicht, Schwer, Experte, Ultra, Allwissend; Simulation; Worker
  tips.js             Tipps zu Regeln und Karten
  ranking.js          Rangliste am Spielende
  stats.js            Statistik aus dem Archiv
  archive.js          Spielarchiv
  ui/                 Oberfläche: Tisch, Blätter, Einstellungen, Kartenbilder (skins/)
tests/                Tests mit node:test
tools/                Werkzeuge (siehe oben)
android/              Android-Projekt (WebView, Hotspot, Server)
docs/superpowers/     Spezifikation und Umsetzungspläne aller Ausbaustufen
```

## Hinweis zu Wizard

Wizard ist ein Spiel von Ken Fisher, erschienen bei AMIGO. Zauberstich ist ein privates Fanprojekt ohne
Verbindung zu AMIGO und verwendet keine Original-Grafiken, Logos oder Texte der Spielschachtel. Die
Hauskarten sind eigene Erfindungen. Auch die übrigen Spiele verwenden eigene Zeichnungen und Texte (die Meme-Runde dazu freie Bilder) und haben keine
Verbindung zu den Verlagen ihrer Vorbilder.
