# Achtung die Kurve in der Spiele-App – Design

Stand: 2026-12-23. Grundlage: Antworten von Jeremias vom selben Tag, Entwurfsbild „entwurf-handy.png“.

## Zweck
Eines der vier Spiele der App. Jeder lenkt am eigenen Handy eine Linie, die Lücken lässt und nichts berühren
darf. Regeln, Farben und Powerups kommen aus seiner Fassung `jeremiassaur-2002/achtung-die-kurve_modified`
(Vorlage: Eigil Nikolajsen, <https://achtung.life>, MIT-Lizenz, siehe `src/kurve/LIZENZ-achtung.txt`).

## Von Jeremias festgelegt
- Nur online, ohne Computergegner.
- Links- und Rechts-Taste nehmen unten rund 20 % des Bildschirms ein.
- Nur der Spielleiter hat ganz oben „Home“ und „Weiter“.
- „Home“ bringt alle in den Warteraum, der Code bleibt, von dort startet man neu.
- Die Handys verbinden sich direkt. Die Lesart ist nicht ganz eindeutig, deshalb ist es ein Schalter in den
  Einstellungen des Spiels (`cfg.direct`).

## Eigene Festlegungen
- Hochformat, quadratisches Feld, Tasten in der eigenen Spielfarbe. Pfeiltasten und A/D gehen am Computer auch.
- „Weiter“ ist während der Runde „Pause“. „Home“ fragt mit einem zweiten Tippen nach.
- 2 bis 6 Spieler. Ziel: 10 Punkte je Gegner, mindestens 2 Punkte Vorsprung (wie in seiner Fassung).
- Alle 20 Powerups, einzeln oder ganz abschaltbar.
- Abweichungen von der Vorlage: 3 Sekunden Vorlauf je Runde; Startplätze mit Abstand zu Wand und Gegnern;
  Symbole etwas größer; nach „Platz tauschen“ eine halbe Sekunde Lücke; Tempo und Dicke höchstens vierfach;
  das Feld schrumpft in einer halben Sekunde statt schlagartig.

## Nicht-Ziele
Computergegner, KI-Modelle, mehrere Spieler an einem Gerät. Verdeckte Informationen gibt es in diesem Spiel nicht.

## Ansätze für das Zusammenspiel
1. *Ein Handy rechnet alles.* Einfach, aber jede Lenkung der anderen kommt um einen Hin- und Rückweg zu spät.
2. *Alle rechnen im Gleichtakt.* Alle warten auf das langsamste Handy.
3. *Gewählt: Jedes Handy rechnet die eigene Linie, das Handy des Spielleiters rechnet sie nach.* Die eigene
   Lenkung wirkt sofort. Der Spielleiter prüft jeden Schritt, führt Runden, Punkte und Powerups und gibt nur
   Geprüftes an die anderen weiter.

## Aufbau (`src/kurve/`)
| Datei | Aufgabe |
|---|---|
| `rules.js` | Maße, Powerups, Wirkungen, Schritt der eigenen Linie, Linienspeicher mit Berührungstest |
| `referee.js` | Schiedsrichter: Startplätze, Runden, Punkte, Powerups |
| `guard.js` | Prüfer beim Spielleiter: rechnet jede fremde Linie nach |
| `session.js` | Zustand eines Handys, Pakete bauen und verarbeiten, fremde Linien abspielen |
| `check.js` | Eingangskontrolle für alles, was andere Handys schicken |
| `link.js` | WebRTC-Verbindungen, Ersatzweg über den Raum |
| `icons.js` | Powerup-Symbole der Vorlage |
| `view.js`, `kurve.css` | Bildschirm, Zeichnen, Tasten |
| `settings.js` | Einstellungen im Warteraum |
| `probe.js` | Nur Testfassung ohne Netz (`ctx.solo`): drei simulierte Mitspieler. In der echten App nie aktiv. |
| `main.js` | Einstieg für die App (`mount`, `unmount`, `settings`) |

## Pakete
Die Verbindung ist ein Stern: Mitspieler reden nur mit dem Spielleiter, er schickt allen die geprüften Linien.
Verluste sind erlaubt. Jedes Paket nennt, wie weit man die Linie des Empfängers schon hat; der Absender schickt
alles danach noch einmal. Der Stand des Schiedsrichters (Runde, Punkte, Powerups, Wirkungen) geht als Ganzes
mit, bis der Empfänger ihn bestätigt hat. So heilt jeder Verlust von selbst, und ein neu geladenes Handy holt
alles nach. Fällt der Spielleiter aus, macht der nächste mit demselben Stand weiter.

„Spur löschen“ nennt je Spieler, bis zu welchem Punkt gelöscht wird, damit alle dasselbe Bild behalten.

## Sicherheit
Angenommen wird: Fremde kennen den Raum-Code nicht. Mitspieler kennen ihn und könnten mit Entwicklertools
beliebige Nachrichten schicken.

| Gefahr | Schutz |
|---|---|
| Fremder Text landet als HTML im Bildschirm | `check.js` baut jedes Paket neu auf, nur Zahlen in Grenzen und bekannte Powerups. Namen werden beim Anzeigen entschärft. |
| Gefälschter Spielstand | Mitspieler nehmen ihn nur vom Spielleiter an. Der Spielleiter speichert ihn selbst und liest ihn nach einem Neuladen vom eigenen Gerät. War er länger weg und wurde vertreten, müssen zwei Handys denselben neueren Stand melden. |
| Sich zum Spielleiter machen | Schiedsrichter bleibt das Gerät, das die Partie gestartet hat, solange es verbunden ist. |
| Umgebaute App fährt durch Linien, zu schnell, mit erfundenen Lücken … | Der Prüfer rechnet nach und stoppt sie, siehe unten. |
| Einem Mitspieler falsche Linien vorsetzen | Linien kommen nur vom Spielleiter, also geprüft und für alle gleich. Nach dem Ausscheiden wird nichts mehr angenommen. |
| Powerup aus der Ferne beanspruchen | Der Schiedsrichter prüft, ob die Linie dort war. |
| Handy überlasten (riesige Listen, Striche quer übers Feld) | Obergrenzen für Pakete, Listen, Rundendauer und Strichlänge; Angebote für neue Verbindungen werden gebremst. |
| Mitlesen der direkten Verbindung | WebRTC verschlüsselt immer (DTLS). Der Aufbau läuft über `sendTo`, nur für das Zielgerät lesbar. |
| IP-Adresse | Direkte Verbindungen bestehen nur mit dem Spielleiter. Er sieht die IP-Adressen der Mitspieler und sie seine; dazu die STUN-Server (Google, Cloudflare). Der Warteraum nennt die Verbindungsart, der Spielleiter kann auf „Über Vermittler“ stellen. |

## Der Prüfer (`guard.js`)
Jeder darf den Quelltext klonen und umbauen. Deshalb zählt nicht, was ein Handy behauptet, sondern was der
Spielleiter nachrechnet. Geprüft wird jeder gemeldete Schritt:

| Was | Wie |
|---|---|
| Tempo, Sprünge | Schrittlänge muss zu den Powerups passen, die gerade wirken können. |
| Lenkung | Drehung über 12 Schritte höchstens so groß wie erlaubt. |
| Liniendicke, Lücken | Lücken folgen aus einem Startwert je Runde (`S.sd`), den der Spielleiter vorgibt. Eine Lücke außer der Reihe gilt nicht, die Berührung zählt trotzdem. |
| Crash | Dieselben Fühler wie beim Fahrer, gegen alle Linien und die Wand. |
| Zeit | Höchstens 1 Sekunde voraus, höchstens 4 Sekunden zurück. |
| Powerups | Nur, wer nach dem Erscheinen wirklich dort war. „Platz tauschen“ muss ausgeführt werden. |

Wer auffällt, ist raus. Sein letzter gültiger Schritt steht im Spielstand (`S.dt`), alle Handys kürzen die Linie
dorthin. Der Grund (`S.why`) steht am Rundenende bei allen.

**Fair bei schlechter Leitung.** Im Zweifel gilt es für den Fahrer:
- Punkte sind auf Zehntel gerundet. Eine Berührung zählt nur, wenn sie auch mit dem größten Rundungsfehler sicher ist.
- Linien, die jünger als etwa 0,7 Sekunden sind, muss niemand gesehen haben. Bis 1,5 Sekunden gibt es einmal in
  20 Sekunden Nachsicht. Gemessen wird am üblichen Rückstand des Handys, nicht an dem, was es behauptet.
- Wirkungen dürfen bis 1,5 Sekunden später anfangen und 1 Sekunde nachlaufen.
- Einzelne unpassende Schritte kosten nichts, erst 30 davon.
- Nach einem Ruckler holt ein Handy die verlorene Zeit mit 10 % mehr Tempo auf.

Gemessen in `tests/kurve-guard.test.js` und mit einer größeren Reihe simulierter Runden (Verlust, Verzögerung bis
0,4 s, Aussetzer von 1 s, Ruckler von 0,7 s).

**Was offen bleibt**
- Das Handy des Spielleiters wird von niemandem geprüft. Wer es umbaut, kann alles bestimmen. Dagegen hilft nur
  ein eigener Server oder ein Spielleiter, dem alle vertrauen.
- Automatisches Lenken: Eine App, die selbst gut lenkt, hält alle Regeln ein und ist nicht zu unterscheiden.
- Die Nachsicht lässt sich ausnutzen: ganz frische Linien durchfahren (rund 0,7 Sekunden hinter einem Kopf),
  „Einfrieren“ und den Anfang schlechter Wirkungen mit angeblicher Verzögerung überspringen, „Umkehren“ von der
  App ausgleichen lassen, kommende Lücken anzeigen.
