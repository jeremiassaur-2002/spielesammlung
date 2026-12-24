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
| `src/softcrypto.js` | Ersatz für `crypto.subtle` |
| `src/ui/lan.js`, `src/ui/wach.js` | Knopf, QR-Codes, Hinweise; Bildschirm anlassen |

`room.js` merkt vom Ganzen fast nichts: `makePool` liefert die andere Verbindung, `rounds` eine schnellere Ableitung aus dem Raum-Code.

Die Seite des Spielleiters läuft weiter unter `https://jeremiassaur-2002.github.io/wizard/`, nur kommen die Dateien aus der App. So
bleiben Name, Archiv und Statistik dieselben. Mit dem Server spricht sie über die Brücke `ZstAndroid` (`lanState`, `lanStart`, `lanStop`,
`lanJoin`, `lanSend`; Antworten über `window.zstLanState` und `window.zstLanText`).

## Sicherheit

- Verschlüsselung, Unterschriften und Kartenschutz sind dieselben wie online, die Tests des Raums laufen auch mit `softcrypto.js`.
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
Beitritt über die gelesenen QR-Codes, ganze Partien, Neuladen, Hotspot-Ausfall, Neustart der App.

Nur auf echten Handys zu prüfen: ob der Hotspot je Hersteller aufgeht, ob iPhones wach bleiben, ob Android-Handys mit
mobilen Daten im WLAN bleiben, wie viele Geräte in den Hotspot passen.
