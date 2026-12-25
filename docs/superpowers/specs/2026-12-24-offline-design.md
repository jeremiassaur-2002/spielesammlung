# Ohne Internet spielen

Wunsch: Die Spiele sollen auch ohne Internet gehen, wenn alle beieinander sind. In der Gruppe gibt es Android-Handys und iPhones.
Entschieden: Den Raum öffnet offline immer ein Android-Handy.

## Weg

Die Android-App des Spielleiters öffnet einen Hotspot ohne Internet (`WifiManager.startLocalOnlyHotspot`) oder nutzt ein WLAN, das es
schon gibt. Sie startet einen kleinen Server, der die Spielseite ausliefert und Nachrichten verteilt. Alle anderen scannen zwei
QR-Codes (WLAN, dann Adresse mit Raum-Code) und spielen im Browser. Installieren müssen sie nichts.

Geprüft und verworfen:

| Weg | Warum nicht |
|---|---|
| Bluetooth im Browser | Ein Browser kann sich nur mit Geräten verbinden, sich aber nicht selbst anbieten. Safari kennt Web Bluetooth gar nicht. |
| Direkte Verbindung (WebRTC) mit QR-Codes | Jeder müsste den Code des Spielleiters scannen und der Spielleiter jeden zurück. Die Kamera verlangt eine gesicherte Seite, und Adressen im lokalen Netz verstecken Browser hinter mDNS-Namen. |
| iPhone öffnet den Raum | Eine Webseite darf dort weder Hotspot noch Server starten. |

## Bausteine

| Datei | Aufgabe |
|---|---|
| `android/…/LanHub.java` | Vermittler: Themen, Aufgehobenes, letzter Wille, wie ein MQTT-Broker |
| `android/…/LanServer.java` | HTTP und WebSocket auf Anschluss 8377 |
| `android/…/LanHost.java`, `LanAddress.java` | Hotspot, Adresse, Zustand für die Seite |
| `android/…/AppFiles.java` | Kopie der Seite in der App, Aktualisierung mit Prüfsummen aus `files.txt` |
| `src/lanpool.js` | Verbindung mit derselben Schnittstelle wie `BrokerPool` |
| `src/duopool.js` | Raum, der zugleich im Internet und im WLAN offen ist: Das Handy des Spielleiters reicht zwischen beiden weiter |
| `src/door.js` | gibt Mitspielern im WLAN den Schlüssel zum Raum |
| `src/softcrypto.js` | Ersatz für `crypto.subtle` |
| `src/ui/lan.js`, `src/ui/wach.js` | Knopf, QR-Codes, Hinweise; Bildschirm anlassen |

`room.js` merkt vom Ganzen fast nichts: `makePool` liefert die andere Verbindung, `keys` den Schlüssel zum Raum.

### Im selben WLAN

Ein Raum in der App läuft immer über `DuoPool`: zuerst nur im Internet, und sobald jemand unter „Einladen“ den Code für das WLAN sehen
will (oder über „Schon im selben WLAN“ startet), zugleich über den Server der App. So gelten QR-Code und Raum-Code für denselben Raum.
Anlass: Aus der Test-App führten Link und Code zur Live-Seite mit der alten Fassung. Beide Seiten waren verbunden, aber jeder leitete
einen eigenen leeren Raum und konnte nur Computer dazunehmen.

- `DuoPool` leitet nur weiter, es öffnet nichts. Jeder Text ist einmalig, daran erkennt es, was schon da war. Post an ein Gerät im WLAN
  bleibt im WLAN. Kommt ein Vermittler im Internet nach einer Störung mit Altem zurück, gilt der Stand im WLAN.
- Der Hotspot bleibt ohne Internet und verbraucht kein Datenvolumen.
- Der Schlüssel eines Raums entsteht absichtlich langsam aus dem Code. Ohne `crypto.subtle` würde das auf einem Handy viele Sekunden
  dauern. Deshalb hinterlegt der Spielleiter ihn verschlossen auf seinem Server (`door.js`), und nur er darf das (`owner` in
  `LanHub.java`). Nebenbei merkt ein Mitspieler so, wenn es seinen Code hier nicht gibt, statt allein in einem leeren Raum zu sitzen.
- Auch im Internet sagt der Warteraum nach ein paar Sekunden, wenn unter einem eingegebenen Code niemand ist.
- Die Test-App warnt vor Link und Code (`test` im Zustand), solange im Internet eine andere Fassung liegt.

Die Seite des Spielleiters läuft weiter unter `https://jeremiassaur-2002.github.io/spielesammlung/`, nur kommen die Dateien aus der App. So
bleiben Name, Archiv und Statistik dieselben. Mit dem Server spricht sie über die Brücke `ZstAndroid` (`lanState`, `lanStart`, `lanStop`,
`lanJoin`, `lanSend`; Antworten über `window.zstLanState` und `window.zstLanText`).

## Sicherheit

- Verschlüsselung, Unterschriften und Kartenschutz sind dieselben wie online, die Tests des Raums laufen auch mit `softcrypto.js`.
- Wer im WLAN ist und den Raum-Code nicht kennt, müsste ihn durchprobieren, um den hinterlegten Schlüssel zu öffnen (60.000 Runden je
  Versuch, im Internet 600.000).
- Der Server liefert nur Dateien aus `files.txt`, nimmt WebSockets nur von seiner eigenen Seite an und begrenzt Geräte, Längen und
  Aufgehobenes.
- Die Seite kommt über http. Wer im selben WLAN den Verkehr umleitet, könnte sie verändern. Ein Zertifikat, dem Handys ohne
  Einrichtung trauen, gibt es für lokale Adressen nicht.
- Die App lädt neue Fassungen nur über https von der eigenen Adresse und übernimmt sie nur vollständig und mit passenden Prüfsummen.
  Während ein Raum offen ist, bleibt sie bei der Fassung, mit der er begonnen hat.

## Abbrüche

| Was passiert | Folge |
|---|---|
| Mitspieler verliert das WLAN oder lädt neu | verbindet sich von selbst wieder, die Partie geht weiter |
| Hotspot geht aus | Die App sagt es und öffnet ihn auf Tippen neu, mit neuen Codes. Offene Seiten verbinden sich wieder, wenn die Adresse gleich bleibt. |
| Android beendet die App | Beim nächsten Start bietet sie an, den Raum wieder zu öffnen. Der Spielleiter hat alles Aufgehobene gespeichert (`keep` in `lanpool.js`). |
| Der neue Hotspot hat eine andere Adresse | Für den Browser ist das eine fremde Seite: Mitspieler kommen in den Raum, aber nicht zurück an ihren Platz in der laufenden Partie. |
| Spielleiter legt die App in den Hintergrund | Die Partie wartet, wie online. |

## Geprüft

Am Computer mit dem echten Server der App und mehreren Browsern über die Netzadresse, also ohne gesicherte Seite wie auf den Handys:
Beitritt über die gelesenen QR-Codes, ganze Partien, Neuladen, Hotspot-Ausfall, Neustart der App. Im selben WLAN mit einem Mitspieler per
QR-Code und einem per Raum-Code, auch über eine nachgebaute Verbindung mit Adressen aus 192.168.178.x.

Nur auf echten Handys zu prüfen: ob der Hotspot je Hersteller aufgeht, ob iPhones wach bleiben, ob Android-Handys mit
mobilen Daten im WLAN bleiben, wie viele Geräte in den Hotspot passen, und ob der Router Handys im selben WLAN zueinander lässt.
