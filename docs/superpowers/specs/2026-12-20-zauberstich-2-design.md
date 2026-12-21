# Zauberstich 2.0 – Design

Stand: 2026-12-20. Status: freigegeben am 2026-12-20 (Reihenfolge wie unten, APK über Weg A).

## Zweck
Zauberstich soll sich anfühlen wie die echte Runde am Tisch und alle Kartenspiel-Ausgaben von Wizard
abdecken. Die Ausgabe, die Regeln und die Sitzordnung wählt der Spielleiter. Dazu kommen ein Spielarchiv,
eine Zugzeit, mehrere Karten-Designs und ein zweiter Tisch-Look.

## Ziele
1. **Ausgaben** wählbar (Spielleiter):
   - Klassik (60 Karten, ohne Sonderkarten)
   - 20 Jahre (+ Drache, Fee, Bombe, Werwolf, Jongleur, Wolke)
   - 25 Jahre (+ Gestaltenwandler)
   - 30 Jahre (+ Vampir, Hexe)
   - **Wizard Extreme** als eigenes Spiel
2. **Ansage-Regeln:**
   - reihum mit ±1 ab Runde X
   - reihum ohne Einschränkung
   - verdeckt (alle gleichzeitig, Aufdecken sobald alle angesagt haben)
   - geheim (Aufdecken erst am Rundenende)
3. **Offizielle Varianten ohne Sonderkarten**, nur mit Klassik wählbar: Hellsehen, Einfarbig, Wizard Maximus.
4. **Wolke-Zeitpunkt** als Regel: „sofort nach dem Stich“ (Standard bei 30) oder „am Rundenende“ (Standard bei 20/25).
5. **Hexe:** genau ein Tausch gegen eine andere Karte, „Nichts tauschen“ entfällt.
6. **Zugzeit** (Spielleiter): aus, oder 15–120 s. Bei Ablauf gilt je nach Einstellung:
   - der Computer spielt den Zug, oder
   - es gibt Punktabzug (Punkte pro Verstoß einstellbar), und die Uhr startet neu.
7. **Sitzordnung** legt der Spielleiter im Warteraum fest (im Uhrzeigersinn, „Zufällig“ möglich).
8. **Spieltisch:**
   - größere Platz-Felder mit Punktestand
   - Ansage als gestrichelte Kartenfelder, die sich pro Stich mit einer Kartenrückseite füllen
   - deutlicher Geber
   - Austeilen vom Geber aus
   - Stich bleibt länger liegen, plus „Letzter Stich“
   - größere Trumpfkarte
   - deutliche Anzeige, wann der Computer spielt
9. **Spielarchiv** auf jedem Gerät: Punkteblock jeder beendeten Partie, Stiche Runde für Runde nachschauen.
10. **Looks pro Spieler** im Spiel umschaltbar:
    - Tisch: „Holz & Filz“ oder „Magisch bei Kerzenlicht“
    - Karten: „Passend zur Ausgabe“, Klassik, Porzellan (20), Silber (25), Perlmutt (30), Obsidian (Extreme),
      Figuren, Edeldruck
11. **Computer-Stufen** Leicht, Mittel, Schwer, Experte (Wizard und Wizard Extreme), je Computer einzeln wählbar.
12. **Android-APK** (WebView-Hülle, lädt die Seite; Spiel-Updates brauchen keine neue APK).

## Nicht-Ziele
- Keine Original-Kartenbilder, Logos oder Schachtel-Motive von Amigo. Alle Designs sind eigene Entwürfe.
  Die Ausgabe-Designs nehmen die Jubiläums-Materialien auf (20 = Porzellan, 25 = Silber, 30 = Perle).
- Kein Wizard Junior, kein Würfelspiel.
- Kein Server, kein Konto, kein geräteübergreifendes Archiv.
- Keine eigene Auswahl einzelner Sonderkarten (später leicht nachrüstbar).

## Rahmen (unverändert gültig)
- Gastgeberlos: Zustand = f(Seed, Konfiguration, Aktionsprotokoll), MQTT über mehrere öffentliche Broker.
- Engine rein und deterministisch, nur Ganzzahl-Mathematik, eigener PRNG.
- Alle Geräte einer Partie brauchen dieselbe Engine-Version. Neue Version: `zst-2.0.0`.
- Deutsch, Handy zuerst, GitHub Pages, Tests mit `node --test` und Playwright.

## Ansätze
**Regeln.**
- *Gewählt:* eine Wizard-Engine mit Konfiguration (Ausgabe, Ansage-Regel, Variante, Wolke-Zeitpunkt).
  Wizard Extreme wird ein eigenes Engine-Modul mit derselben Schnittstelle (`createGame`, `legal`,
  `slotFor`, `applyAction`, Ereignisse, `history`).
- *Verworfen:*
  - eine Engine-Kopie pro Ausgabe (dreifacher Code, Regelfehler wandern auseinander)
  - eine allgemeine Stichspiel-Regelsprache (viel Aufwand für zwei Spiele)

**Zugzeit.**
- *Gewählt:* Zeitüberschreitung wird als Teil des Zuges verbucht. Im Modus „Computer spielt“ sendet ein
  Gerät den Computerzug für den Platz, zuerst das eigene Gerät, sonst das steuernde. Es nutzt dabei den
  Slot des Platzes, und bei Gleichstand gewinnt wie bisher die Aktion des eigenen Geräts. Im Modus
  „Punktabzug“ zählt das eigene Gerät die abgelaufenen Zeitfenster und hängt sie als `late` an seinen Zug.
- *Verworfen:* Strafen als eigene Einträge im Aktionsprotokoll. Sie würden die vorab vergebenen Slots in
  gleichzeitigen Phasen (Jongleur, verdeckte Ansage) verschieben und das Protokoll blockieren.

**Karten-Designs.**
- *Gewählt:* ein SVG-Generator mit gemeinsamem Kartenaufbau und Design-Parametern (Papier, Rahmen, Ecken,
  Farbsymbole, Motive, Rückseite). Ergebnis wird pro Design und Karte zwischengespeichert.
- *Verworfen:* fertige Bilddateien (7 Designs × 77 Karten, große Downloads, unscharf beim Zoomen).

**Archiv.**
- *Gewählt:* lokal im Browser-Speicher jedes Geräts (Seed, Konfiguration, Protokoll, Punkteblock).
- *Verworfen:* Cloud-Archiv (bräuchte Server oder Konto).

## Spielaufbau im Warteraum (Spielleiter bearbeitet, alle sehen es)
- Einstellungen liegen als gehaltene Nachricht `cfg` im Raum. Die Sitzordnung liegt als `seat`
  (Liste der IDs). Der Start übernimmt beides in die Start-Nachricht.
- Felder:
  - **Spiel:** Wizard | Wizard Extreme. Extreme nur bei 3–5 Personen.
  - **Ausgabe:** Klassik | 20 Jahre | 25 Jahre | 30 Jahre (Standard: 30).
  - **Ansagen:** Reihum mit ±1 ab Runde [1…max] | Reihum frei | Verdeckt (alle gleichzeitig) |
    Geheim (Aufdecken am Rundenende). Standard: ±1 ab Runde 1.
  - **Variante** (nur Klassik): Normal | Hellsehen | Einfarbig (3–4 Personen) | Wizard Maximus.
  - **Wolke** (nur wenn im Spiel): sofort nach dem Stich | am Rundenende.
  - **Zugzeit:** aus | 15 | 30 | 45 | 60 | 90 | 120 s. Dazu: Computer spielt | Punktabzug [5…50, Standard 10].
  - **Extreme:** Rundenzahl Standard (3 → 6, 4 → 4, 5 → 5) oder 8/10 bei 4–5 Personen. Grundwert des
    Schwarzen Magiers 4 oder 5.
  - **Vertretung:** Leicht | Mittel | Schwer | Experte, Standard Mittel. So spielt der Computer für jemanden,
    der die Verbindung verliert oder dessen Zugzeit abläuft (gilt für beide Spiele).
- **Sitzordnung:** Liste mit ↑/↓ und „Zufällig“. Erklärtext: „Im Uhrzeigersinn, wie ihr am Tisch sitzt“.
- **Versionsprüfung:** Haben nicht alle dieselbe Version, erscheint ein Hinweis mit Namen und „Neu laden“,
  und Starten ist gesperrt.

## Regeln Wizard (Engine)
- **Kartensatz je Ausgabe:** 60 Grundkarten, dazu die Sonderkarten der Ausgabe.
- **Rundenzahl:**
  - 60 / Personen (Sonderkarten ändern sie nicht)
  - Maximus: 5 Runden
  - Einfarbig: 12 Runden
- **Kein Trumpf**, wenn nach dem Geben keine Karte übrig ist (Klassik, letzte Runde).
- **±1:** Der Letzte der Runde (Geber) darf ab Runde X nicht so ansagen, dass die Summe gleich der Kartenzahl
  ist. Bei verdeckt/geheim gibt es kein ±1.
- **Verdeckt/geheim:**
  - Alle sagen gleichzeitig an, jeder Platz hat seinen vorab vergebenen Slot (wie beim Jongleur).
  - Die Oberfläche zeigt fremde Ansagen erst, wenn alle angesagt haben (verdeckt) bzw. am Rundenende (geheim).
- **Hellsehen:** Nur Runde 1. Die eigene Karte bleibt verdeckt, die der anderen sind sichtbar. Man spielt
  die eigene Karte blind.
- **Einfarbig** (3–4 Personen):
  - Jeder Platz hat einen eigenen Stapel: 13 Karten seiner Farbe + 1 Zauberer + 1 Narr. Bei 3 Personen
    bleibt eine Farbe draußen.
  - Runde r: jeder zieht r+3 Karten aus seinem gemischten Stapel.
  - Kein Trumpf, kein Bedienen.
  - Stichgewinn: erster Zauberer, sonst höchster Wert (bei Gleichstand die zuerst gespielte), sonst erster Narr.
- **Maximus:** Jede Runde werden alle 60 Karten gegeben. Trumpf je Runde: Blau, Rot, Grün, Gelb, keiner.
- **Wolke „sofort“:**
  - Direkt nach dem Stich wählt der Gewinner +1/−1 (−1 nur bei Ansage > 0). Alle sehen die neue Ansage.
  - Liegt eine Bombe im Stich, gibt es keine Änderung.
  - Reihenfolge nach dem Stich: Wolke, Jongleur, Hexe.
- **Hexe:** Man legt genau eine Handkarte hinein und nimmt eine andere Karte als die gelegte und als die
  Hexe. Ohne Handkarten entfällt der Tausch.
- **Zwei Drachen** (Vampir kopiert Drache): Der zuerst gespielte gewinnt, wie bisher.
- **Punktabzug durch Zugzeit:**
  - Aktionen dürfen `late` (0…99) tragen. Abzug = `late` × eingestellte Punkte.
  - Er wird in der Rundenwertung als eigene Spalte geführt (`pen`) und vom Rundenergebnis abgezogen.
- **Version:** Eine gespeicherte Partie einer älteren Engine-Version wird nicht fortgesetzt. Es erscheint
  „Diese Partie lief mit einer älteren Version“, und es geht zurück in den Warteraum.

## Regeln Wizard Extreme (eigenes Modul)
- **Spieler:** 3–5.
- **Karten:**
  - 5 Farben: Gelb, Blau, Lila, Grün, Rot. Rot ist immer Trumpf.
  - Werte 1…K: K = 9 bei 3, 12 bei 4, 15 bei 5 Personen.
  - Jeder bekommt 15 Karten, alle werden gegeben.
- **Runden:** 3 → 6, 4 → 4, 5 → 5. Wahlweise 8/10 bei 4–5 Personen, dann ab der Hälfte Grundwert 5.
- **Ablauf:** Geber wechselt im Uhrzeigersinn. Links vom Geber beginnt die Vorhersage und spielt den ersten
  Stich aus.
- **Vorrat:** Rot 5, Gelb/Blau/Lila/Grün je 3, Weiß 4, Schwarz 6.
- **Vorhersage** (reihum, offen): Entweder Chips nehmen (beliebige Mischung, 0 erlaubt, ein Chip pro
  vorhergesagtem Stich der Farbe) oder den Schwarzen Magier (nur einer pro Runde).
  - Ist eine Farbe im Vorrat leer, nimmt man den Chip einem Mitspieler nach Wahl. Der bekommt dafür einen
    weißen Chip aus dem Vorrat.
  - Ist kein weißer Chip mehr da, ist die Farbe nicht mehr erhältlich (eigene Festlegung, die Anleitung
    schweigt).
- **Stich:**
  - Farbe bedienen, wenn möglich, sonst beliebig.
  - Es gewinnt die höchste rote Karte, sonst die höchste der ausgespielten Farbe.
- **Chip-Rückgabe** sofort nach dem Stich:
  - Zurückgegeben wird ein Chip der ausgespielten Farbe, bei Rot ein roter. Wurde eine andere Farbe mit Rot
    gestochen, rot oder die ausgespielte Farbe.
  - Weiß zählt für jeden Stich. Gibt es mehrere Möglichkeiten, wählt der Gewinner.
  - Hat er keinen passenden Chip, nimmt er Schwarz (höchstens 6 pro Runde, danach nichts).
  - Der Schwarze Magier gibt nie etwas zurück und nimmt für gewonnene Stiche keine schwarzen Chips
    (laut Anleitung: Er legt sie beiseite und spielt den nächsten Stich aus).
- **Rundenwertung** (Strafpunkte):
  - Farbchip 2, Schwarz 3, Weiß 4.
  - Schwarzer Magier: Grundwert minus Anzahl der schwarzen Chips der anderen, mindestens 0.
- **Ende:** Wenigste Strafpunkte gewinnt. Bei Gleichstand gewinnen alle Gleichplatzierten.

## Zugzeit (Ablauf im Netz)
- Die Uhr läuft pro wartendem Platz ab dem Moment, in dem ein Gerät sieht, dass der Platz dran ist.
  In gleichzeitigen Phasen hat jeder wartende Platz seine eigene Uhr.
- **„Computer spielt“:**
  - Bei Ablauf sendet das eigene Gerät (wenn offen) den Computerzug mit `auto: true` in seinen Slot.
  - Ist der Spieler offline oder im Hintergrund, macht das das steuernde Gerät.
  - Hinweis: „Zeit abgelaufen – Computer spielt für Name“.
- **„Punktabzug“:**
  - Das eigene Gerät zählt die abgelaufenen Fenster und schickt sie als `late` mit dem Zug.
  - Andere Geräte zeigen die laufenden Verstöße an.
  - Ist der Spieler offline oder im Hintergrund, spielt bei Ablauf der Computer für ihn (mit `late: 1`).
  - Nach 3 Verstößen in Folge spielt ebenfalls der Computer, damit das Spiel nicht hängen bleibt
    (eigene Festlegung).
- Computer-Plätze und vertretene Plätze haben keine Uhr.
- Bei Wizard Extreme gibt es Strafpunkte statt Abzug (Standard 2 pro Verstoß).

## Spieltisch
- **Platz-Feld** (größer, gut lesbar): Avatar, Name, Punktestand (laufender Zug-Abzug klein daneben),
  Badges „Geber“ und „Computer“ bzw. „Computer für Name“.
- **Ansage als Kartenfelder:**
  - Ansage N = N gestrichelte Felder. Jeder Stich füllt eines mit einer Kartenrückseite.
  - Mehr Stiche als angesagt: Rückseite mit rotem Rand außerhalb der Felder.
  - Ansage 0 zeigt „0“.
  - Kleine Zahl „2/4“ daneben. Ab 11 Feldern werden sie schmaler, ab 15 gibt es eine Leiste.
  - Verdeckt: „hat angesagt“. Geheim: nur gemachte Stiche.
- **Geber:**
  - Messing-Plakette „Geber“ am Platz.
  - Beim Austeilen liegt der Stapel beim Geber. Die Karten fliegen einzeln reihum ab links vom Geber
    (gesamt ≤ 2,6 s). Danach wandert der Stapel in die Mitte, und die Trumpfkarte wird aufgedeckt.
- **Trumpfkarte:** etwa 1,4× Kartengröße mit Beschriftung.
- **Stich:**
  - Er bleibt 2,2 s liegen (mit Bombe 2,6 s), Gewinnerkarte hervorgehoben, Text „Name gewinnt“.
  - Dann wandern die Karten verdeckt zum Gewinner.
  - Knopf „Letzter Stich“ zeigt den vorigen Stich mit Namen.
- **Extreme:** Statt Kartenfeldern zeigt der Platz seine Chips als farbige Marken (zurückgegebene
  verschwinden, schwarze kommen dazu). Der Schwarze Magier steht als Figur am Platz. Der Vorrat liegt in
  der Mitte.
- **Weniger Bewegung:** Bei „reduzierte Bewegung“ entfallen Flüge; stattdessen wird kurz eingeblendet.

## Spielarchiv
- Beim Spielende speichert jedes Gerät: ID, Datum, Konfiguration, Namen, Computer-Plätze, eigener Platz,
  Seed, Protokoll, Engine-Version, Punkteblock-Zeilen, Endstand, Sieger.
- Es werden höchstens 100 Partien behalten; bei Speichermangel fallen die ältesten weg. Das Spiel stürzt
  dabei nie ab.
- Startbildschirm → „Spielarchiv“:
  - Liste (neueste oben)
  - Detail mit Punkteblock und Rangliste
  - je Runde „Stiche ansehen“: Karten pro Stich, Gewinner markiert, per Nachspielen der Engine; nur bei
    gleicher Engine-Version, sonst nur der Punkteblock
  - Einzelne Partie löschen

## Looks
- **Tisch „Magisch bei Kerzenlicht“:**
  - dunkles Holz, tiefer Samt, warme Kerzenlicht-Kegel mit leichtem Flackern, Vignette
  - Sonderkarten leuchten beim Ausspielen, Funken bei Zauberer und Drache
  - Ohne Bewegung, wenn reduziert gewünscht
- **Karten-Designs** (alle Karten inkl. Extreme-Farben 1–15 und Rückseite):
  - Klassik: helles Papier, klare Symbole
  - Porzellan: weißer Grund, kobaltblaue Ornamente, glasierte Farbsymbole
  - Silber: gravierter Silberrahmen, emaillierte Farbsymbole
  - Perlmutt: schimmernder Grund, Edelstein-Symbole
  - Obsidian: dunkler Grund, leuchtende Farben, helle Zahlen
  - Figuren: Tarot-artige Bildkarten, Wappentier je Farbe, Szenen für jede Sonderkarte
  - Edeldruck: Baumwollpapier-Struktur, Goldprägung, Glanz auf Sonderkarten
- „Passend zur Ausgabe“: Klassik → Klassik, 20 → Porzellan, 25 → Silber, 30 → Perlmutt, Extreme → Obsidian.
- **Auswahl:** pro Spieler unter Menü → „Aussehen“, gespeichert auf dem Gerät.
- **Lesbarkeit:** Eckzahlen bleiben in allen Designs groß. Farben sind auch an der Form erkennbar.

## Computer-Spieler
Vier Stufen, in Wizard und Wizard Extreme. Kein Computer sieht fremde Hände.
- **Leicht:** „Mittel“ mit absichtlichen Fehlern: Ansage öfter ±1 daneben, ab und zu eine beliebige erlaubte Karte.
  Der Zufall kommt aus einem Seed des Zustands, damit Tests reproduzierbar sind.
- **Mittel:** der bisherige Computer (Wizard: bot.js, Extreme: xbot.js), unverändert.
- **Schwer:** merkt sich alle gespielten Karten der Runde und wer welche Farbe nicht mehr bedienen kann.
  Er spielt danach gezielter (sichere Gewinner sparsam, sicher verlierende Karten zum Abwerfen). Seine Ansage
  prüft er mit einer kurzen Simulation (höchstens 12 Verteilungen), damit er zwischen Mittel und Experte liegt.
- **Experte:** spielt vor jeder Entscheidung viele mögliche Verteilungen der unbekannten Karten durch, passend zu
  allem Bekannten (gespielte Karten, nicht bedienbare Farben), und wählt die Ansage bzw. Karte mit dem besten
  Durchschnitt.
  - Feste Stichprobenzahl je Entscheidung, aus dem Zustand berechnet (nicht aus der gemessenen Zeit).
  - Ziel: unter 150 ms pro Zug auf einem Handy, gemessen mit gedrosselter CPU.
- **Auswahl im Warteraum:** „+ Computer“ fragt nach der Stufe. Die Stufe steht neben dem Namen; der Spielleiter
  ändert sie durch Antippen. Am Tisch steht sie unter dem Namen.
- **Vertretungen** für abwesende Spieler und bei abgelaufener Zugzeit spielen die Stufe, die der Spielleiter unter
  „Vertretung“ einstellt (Standard Mittel).
- **Nachweis:** In einer Simulation mit vertauschten Plätzen schlägt jede Stufe die darunter im Schnitt deutlich.
- Auslieferung in zwei Teilen: zuerst die Stufen für Wizard (5a), danach für Wizard Extreme (5b).
- **Extreme:** Leicht = Mittel mit Fehlern; Schwer = Vorhersage per kurzer Simulation (höchstens 8 Verteilungen),
  Spiel wie Mittel mit Fehlfarben; Experte = Vorhersage, Karte und Rückgabe per Simulation.

## Auslieferung (Reihenfolge, jedes Paket geht nach grünen Tests live)
0. APK (sobald der Bauweg entschieden ist)
1. Spieltisch & Bedienung (Abschnitt Spieltisch, Sitzordnung, Versionsprüfung)
2. Regeln, Ausgaben, Varianten, Zugzeit, Archiv
3. Looks (Kerzenlicht + 7 Karten-Designs)
4. Wizard Extreme
5. Computer-Stufen (5a Wizard, 5b Wizard Extreme)

## Dem Bauenden überlassen
Konkrete Farbwerte und Formen der Designs, Animationskurven, genaue Bot-Gewichte, Layout-Feinheiten der
Panels, Speicherformat-Details des Archivs, Texte der Regelseite (eigene Worte).

## Paket 6: Hauskarten, Trainer-Tipp, Statistik (2026-12-21)
Eigene Erfindungen, zuschaltbar; ohne Zuschalten bleibt alles nach Anleitung.

### Hauskarten
- Wählbar unter „Regeln einstellen → Hauskarten“, **jede einzeln**, in allen Ausgaben (Klassik, 20, 25, 30 Jahre),
  bei Variante Normal und Hellsehen (nicht Einfarbig, nicht Maximus), nicht bei Wizard Extreme. Standard: keine.
- Sie kommen zusätzlich in den Stapel; die Rundenzahl bleibt 60 / Personen.
- **Eisblock** (zählt wie ein Narr): In diesem Stich gibt es keinen Trumpf.
- **Kobold** (6½, Farbe wählt, wer ihn legt): Verkehrte Welt in diesem Stich. Zauberer und Drache (mit Fee) gewinnen
  wie immer. Sonst gewinnt der **niedrigste Trumpf**, wenn Trumpf im Stich liegt, sonst die niedrigste Karte der
  ausgespielten Farbe. Mit Eisblock im selben Stich zählt kein Trumpf.
- **Schatztruhe** (11⅞, Farbe wählt, wer sie legt): Der Stich zählt doppelt (zwei Stiche für den, der ihn bekommt).
  Mit Bombe bekommt ihn niemand.
- **Elster** (zählt wie ein Narr): Holt ein anderer den Stich, entscheidet die Elster gleich danach, ob sie ihn
  nimmt (er zählt dann für sie, auch doppelt bei Schatztruhe) oder lässt. **Ausspielen** wird trotzdem der, der den
  Stich mit Karten gewonnen hat. Eine Wolke im Stich gilt für den, der den Stich am Ende hat.
- **Schwur** (zählt wie ein Narr): Wer ihn spielt, bekommt in dieser Runde doppelte Punkte, im Plus wie im Minus.
  Strafpunkte der Zugzeit werden nicht verdoppelt.
- **Dirigent** (zählt wie ein Narr): Nach dem Stich bestimmt er, wer den nächsten Stich ausspielt (auch nach einer
  Bombe; nicht nach dem letzten Stich der Runde).
- Als Trumpfkarte aufgedeckt: Eisblock, Elster, Schwur, Dirigent → kein Trumpf; Kobold, Schatztruhe → der Geber
  wählt Trumpf. Der Vampir kopiert eine Hauskarte mit ihrer Wirkung.
- Reihenfolge nach einem Stich: Elster → Wolke (sofort) → Jongleur → Hexe → Dirigent.
- Mehrere gleiche Wirkungen in einem Stich (Karte und Vampir-Kopie): Elster und Dirigent zählen nur beim ersten.
- Alle Computer-Stufen spielen die Hauskarten; Bilder in allen 7 Kartendesigns; Regeltexte und Karteninfo.

### Trainer-Tipp
- Spielleiter: „Regeln einstellen → Trainer-Tipp“: Aus | Für alle | Für einzelne (Menschen im Raum ankreuzen).
- Wer ihn hat, sieht bei jeder eigenen Entscheidung einen Knopf „Tipp“. Er zeigt **nur den Vorschlag** des Experten
  (z. B. „2 ansagen“, die Karte wird markiert), in Wizard und Extreme. Berechnet auf dem eigenen Gerät nur aus dem,
  was dieser Spieler sehen darf.

### Statistik
- Neuer Punkt „Statistik“ auf der Startseite, aus dem Spielarchiv dieses Geräts (bis 100 Partien).
- Je Spieler (Menschen nach Gerät, Computer nach Stufe): Partien, Siege, Wizard: Trefferquote, Ø Punkte pro Partie
  und Runde, Ansage eher zu hoch oder zu tief; Extreme: Ø Strafpunkte, Magier-Anteil. „Du“ zuerst.

## Paket 7: Reaktionen und Rangliste (2026-12-21)
Antworten: Emojis + freier Text; Computer reagieren nicht; Rangliste nur dieser Partie, ausführlicher;
„Aus“ heißt: man sieht keine und sendet keine.

### Reaktionen
- Am Tisch ein Knopf „Reagieren“ (Sprechblase) in der Kopfleiste. Er öffnet ein Blatt mit 16 Emojis und einem
  Textfeld (höchstens 80 Zeichen) für eine eigene Nachricht, dazu die letzten Nachrichten.
- Ein Emoji wird beim Antippen sofort geschickt, Text mit „Senden“. Die Nachricht erscheint bei allen, die
  Reaktionen anhaben, als Sprechblase am Platz des Absenders (beim Absender über der eigenen Leiste),
  Emojis groß und kurz, Text etwas länger.
- Jeder schaltet Reaktionen auf seinem Gerät an oder aus (im Blatt und im Menü, Standard: an). Aus: kein Knopf,
  keine Sprechblasen, kein Senden.
- Nur Spieler mit Platz in der laufenden Partie senden; Nachrichten anderer Partien oder Unbekannter werden
  verworfen. Höchstens eine Nachricht pro 1,2 s beim Absender, beim Empfang höchstens 6 je 10 s pro Absender.
  Steuer- und Richtungszeichen werden entfernt, Text wird nie als HTML eingesetzt.
- Nachrichten gehören nicht zum Spielprotokoll (verschlüsselt wie alles im Raum, nicht gespeichert).
- Ohne Server (Fassung auf claude.ai) gibt es keine Reaktionen.

### Rangliste am Spielende
- Statt des einfachen Podests: Tabelle mit Platz (gleiche Punkte, gleicher Platz), Spieler, Punkte,
  Treffer (x von y) und bester Runde; bei Extreme Strafpunkte, Runden ohne Strafpunkte und Stiche.
- Darunter Auszeichnungen: Wizard 🎯 Treffsicher, 🔥 Längste Serie (ab 2), 💎 Beste Runde, 🃏 Stichsammler,
  🦁 Mutigste Ansage (höchste getroffene Ansage, ab 2); Extreme 🧼 Saubere Weste, 🃏 Stichsammler,
  🧙 Bester Magier. Gleichstand: alle Namen.
- Dieselbe Rangliste in der Ansicht einer Partie im Spielarchiv.

## Paket 8: Ultra-Computer, Tipps, zurück zum Tisch (2026-12-21)
Antworten: Ultra ist fair (sieht nur, was ein Mensch an seinem Platz sieht); Denkzeit bis zu 3 Sekunden;
Ultra gibt es in Wizard und in Wizard Extreme.

### Ultra
- Fünfte Stufe „Ultra“ nach Experte, wählbar für jeden Computer und als Vertretung, in beiden Spielen.
- Fair wie alle Stufen: gelesen werden nur die eigene Hand, offene Karten, das öffentliche Rundenprotokoll und
  Ansagen bzw. Chips, die dieser Platz kennt. Ein Test tauscht die fremden Hände und verlangt denselben Zug.
- Rechenweise wie Experte (viele mögliche Verteilungen der fremden Karten zu Ende spielen). Fester
  Rechenumfang, damit Ultra im Test immer gleich spielt; im Spiel zusätzlich eine harte Obergrenze von
  3 Sekunden je Zug (dann zählt das bis dahin Gerechnete).
- Eingebaut wird nur, was im Duell gegen Experten messbar hilft (`tools/duel.mjs` ganze Partien,
  `tools/decide.mjs` einzelne Entscheidungen). Ergebnis der Messungen (Stand 2026-12-21):
  - Wizard: gut sechsmal so viele Verteilungen wie Experte. Einzelne Züge leicht besser (+0,6 ± 0,3 Punkte je
    Entscheidung), in ganzen Partien kein messbarer Vorsprung (−1,4 ± 10,0 Punkte je Partie, 40 Verteilungen).
  - Extreme: Vorhersage mit Nachsuche (Nachbarn der besten Vorhersage werden auch geprüft), Karten wie Experte:
    2,7 ± 0,5 Strafpunkte weniger je Partie.
  - Verworfen, weil nicht besser: Gewichtung der Verteilungen nach Ansagen bzw. Chips, Sequential Halving,
    Simulation ohne Blick in fremde Karten, mehr Verteilungen beim Ausspielen in Extreme.
- Ultra rechnet im Hintergrund (Web Worker), damit der Tisch bedienbar bleibt. Geht kein Worker (z. B. in der
  Fassung auf claude.ai), rechnet er in kleinen Stücken im Vordergrund. Die Wartezeit eines Ultra-Zugs ist die
  längere aus der üblichen Bedenkzeit und der Rechenzeit, nicht die Summe.
- Der Trainer-Tipp bleibt beim Experten.

### Tipps
- Kurze Tipps auf Deutsch in eigenen Worten: allgemeine Wizard-Tipps, je Sonderkarte und Hauskarte, Extreme.
  Gezeigt werden nur Tipps, die zu den Regeln der Partie passen (Karten im Spiel, Ansage-Regel, Spielart).
- Warteraum: ein Tipp unter den Regeln, Knopf „Nächster Tipp“. Am Tisch: Menüpunkt „Tipps“ mit demselben Blatt.

### Zurück zum Tisch
- Wird man frisch am Zug (neue eigene Entscheidung), schließt sich ein selbst geöffnetes Blatt (Menü,
  Punkteblock, letzter Stich, Regeln, Aussehen, Karteninfo, Reaktionen, Verlassen-Frage, Tipps) und man sieht den
  Tisch. Rundenabschluss, Spielende und Versions-Hinweise bleiben offen.
- Ein angefangener Reaktionstext geht dabei nicht verloren.
