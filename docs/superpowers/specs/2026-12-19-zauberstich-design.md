# Zauberstich – Design (genehmigt am 2026-12-19)

## Zweck
Online-Stichspiel nach den Regeln von Wizard, 30-Jahre-Edition (Amigo 02601), für eine Freundesgruppe:
jeder spielt am eigenen Handy (Android per APK, iPhone per Web-App über GitHub Pages).

## Ziele
- Online-Mehrspieler 3–6 Personen per Raum-Code/Link, Android und iPhone gemischt.
- Regeln exakt nach Anleitung, alle 9 Sonderkarten (Drache, Fee, Werwolf, Jongleur, Bombe, Wolke,
  Gestaltenwandler, Vampir, Hexe), Variante „Plus/minus Eins“ ab Runde 1.
- Namen eingeben, automatisches Mischen/Geben, automatische Wertung, Punkteblock.
- Look „echter Spieltisch“: Holz/Filz, eigene Karten im Papier-Look, Animationen, Geräusche.
- Wiedereinstieg nach App-Wechsel/Netzverlust ohne Spielabbruch.

## Nicht-Ziele
- Kein Einzelspieler-Modus als eigener Menüpunkt, kein Handy-Weitergeben.
- Keine Original-Kartenbilder, kein Original-Logo, nicht der Name „Wizard“ als App-Name.
- Kein eigener bezahlter Server.

## Ansätze (betrachtet)
- A: Eigener Cloudflare-Server (Durable Objects) – stabil, aber Konto-Einrichtung nötig.
- B: Öffentliche MQTT-Broker + GitHub Pages – schnell startklar. **Gewählt** („so schnell wie möglich“).
- Verworfen: WebRTC (scheitert oft zwischen Mobilfunknetzen), claude.ai-Artifact (CSP blockiert WebSockets).

## Architektur (B, ohne Gastgeber)
- Jedes Gerät führt dieselbe deterministische Engine aus: Zustand = f(Seed, Aktionsprotokoll).
- Aktionen werden über MQTT (wss) an mehrere öffentliche Broker gleichzeitig gesendet und dedupliziert.
- Jede Aktion gehört genau einem Spieler (bzw. einem Bot-Platz); gleichzeitige Phasen (Jongleur-Weitergabe)
  sind reihenfolgeunabhängig.
- Wiedereinstieg: Aktionen liegen als „retained“ Nachrichten beim Broker + Sync-Anfrage an andere Geräte.
- Raum-Code bestimmt Topic (gehasht) und Schlüssel (AES-GCM) – Fremde am Broker sehen nur Datensalat.
- Versionsprüfung beim Beitreten (alle müssen dieselbe Engine-Version haben).
- Bekannter Kompromiss: Jedes Gerät kennt intern alle Karten (nur über Entwicklerwerkzeuge einsehbar).

## Computer-Spieler (Annahme, Nutzer hat offen gelassen)
- Im Warteraum als Lückenfüller hinzufügbar.
- Ist ein Mensch offline, kann jeder per Knopf den Computer für ihn spielen lassen, bis er zurück ist.
- Deterministisch (gleicher Zug auf jedem Gerät), ein Online-Gerät sendet den Zug.

## Auslieferung
- Web: GitHub Pages `https://jeremiassaur-2002.github.io/wizard/` (öffentliches Repo).
- Android: signierte APK (WebView), lädt die Pages-Seite → Updates ohne Neuinstallation.
- iPhone: Safari → „Zum Home-Bildschirm“ (Manifest, Vollbild, Wake-Lock).

## Dem Bauenden überlassen
- Konkrete Broker-Liste, Topic-Schema, Bot-Heuristiken, Animationsdetails, Kartengestaltung.
