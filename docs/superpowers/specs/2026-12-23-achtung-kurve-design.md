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
3. *Gewählt: Jedes Handy rechnet die eigene Linie* und schickt ihren Verlauf. Die eigene Lenkung wirkt sofort,
   man scheidet nur an Linien aus, die man sieht. Das Handy des Spielleiters ist Schiedsrichter: Runden, Punkte,
   Powerups und wer eins zuerst hatte.

## Aufbau (`src/kurve/`)
| Datei | Aufgabe |
|---|---|
| `rules.js` | Maße, Powerups, Wirkungen, Schritt der eigenen Linie, Linienspeicher mit Berührungstest |
| `referee.js` | Schiedsrichter: Startplätze, Runden, Punkte, Powerups |
| `session.js` | Zustand eines Handys, Pakete bauen und verarbeiten, fremde Linien abspielen |
| `check.js` | Eingangskontrolle für alles, was andere Handys schicken |
| `link.js` | WebRTC-Verbindungen, Ersatzweg über den Raum |
| `icons.js` | Powerup-Symbole der Vorlage |
| `view.js`, `kurve.css` | Bildschirm, Zeichnen, Tasten |
| `settings.js` | Einstellungen im Warteraum |
| `probe.js` | Nur Testfassung ohne Netz (`ctx.solo`): drei simulierte Mitspieler. In der echten App nie aktiv. |
| `main.js` | Einstieg für die App (`mount`, `unmount`, `settings`) |

## Pakete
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
| Gefälschter Spielstand | Angenommen wird er nur vom Spielleiter. Wer neu lädt oder die Leitung nach einem Ausfall zurückbekommt, darf ihn kurz von anderen holen. |
| Powerup aus der Ferne beanspruchen | Der Schiedsrichter prüft, ob die Linie dort war. |
| Handy überlasten (riesige Listen, Striche quer übers Feld) | Obergrenzen für Pakete, Listen, Rundendauer und Strichlänge; Angebote für neue Verbindungen werden gebremst. |
| Mitlesen der direkten Verbindung | WebRTC verschlüsselt immer (DTLS). Der Aufbau läuft über `sendTo`, nur für das Zielgerät lesbar. |
| IP-Adresse | Direkte Verbindungen zeigen Mitspielern und den STUN-Servern (Google, Cloudflare) die IP-Adresse. Der Warteraum nennt die Verbindungsart, der Spielleiter kann auf „Über Vermittler“ stellen. |

**Grenze:** Jedes Handy meldet die eigene Linie und den eigenen Crash. Wer die App umbaut, könnte also weiterfahren,
obwohl er eine Linie berührt hat. Das zu prüfen hieße, dass wieder ein Handy für alle rechnet (Ansatz 1).
