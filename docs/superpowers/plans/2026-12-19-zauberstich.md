# Zauberstich Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Online-Stichspiel nach Wizard-Regeln (30-Jahre-Edition, 9 Sonderkarten, Plus/minus Eins ab Runde 1) für Android (APK) und iPhone (GitHub Pages).

**Architecture:** Statische Web-App (ES-Module) auf GitHub Pages. Jedes Gerät führt eine reine, deterministische Engine aus (Zustand = Replay von Seed + Aktionsprotokoll). Aktionen laufen verschlüsselt über mehrere öffentliche MQTT-Broker (wss) gleichzeitig, als retained Nachrichten pro Slot. Die APK ist eine WebView-Hülle um die Pages-URL.

**Tech Stack:** Vanilla JS (ES2020-Module), SVG-Karten, WebAudio, mqtt.js (vendored), WebCrypto (AES-GCM), Node 22 Tests (`node --test`), aedes (lokaler Test-Broker), apktool + apksigner (APK).

**Spec:** `docs/superpowers/specs/2026-12-19-zauberstich-design.md`

## Global Constraints

- Regeln nach Anleitung 02601 (30 Jahre): 60 Karten + Drache, Fee, Werwolf, Jongleur (7½), Bombe, Wolke (9¾), Gestaltenwandler, Vampir, Hexe = 69 Karten.
- Rundenzahl: 3 → 20, 4 → 15, 5 → 12, 6 → 10.
- Wertung: richtig 20 + 10 × Stiche; falsch −10 × Abweichung.
- Plus/minus Eins ab Runde 1: Summe der Ansagen ≠ Kartenzahl; Geber sagt zuletzt an und wird eingeschränkt.
- Kein `Math.random`, `Math.pow`, `Math.exp`, `Math.log` in Engine/Bots (Determinismus über JS-Engines hinweg).
- Kein Original-Artwork, App-Name „Zauberstich“; UI komplett deutsch.
- Pages-URL: `https://jeremiassaur-2002.github.io/wizard/`.

## Review Focus

1. Zwei Geräte senden verschiedene Aktionen für denselben Slot (Rückkehr eines Spielers während der Computer für ihn spielt) → alle Geräte konvergieren (Rollback per Priorität).
2. Gerät kommt nach App-Wechsel zurück, verpasste Aktionen → Replay aus retained Nachrichten / Sync, gleicher Zustand.
3. Seltene Kartenkombis (Vampir kopiert Werwolf/Jongleur/Bombe, Hexe im letzten Stich, Drache+Fee+Bombe) → kein Absturz, Kartenerhaltung (immer 69 Karten verbucht).
4. 20 Handkarten (3 Spieler, letzte Runde) auf schmalem Handy → Hand bleibt bedienbar.
5. Ein öffentlicher Broker fällt aus → Spiel läuft über die anderen weiter.

---

### Task 1: Karten, Zufall, Engine

**Files:** Create `src/cards.js`, `src/rng.js`, `src/engine.js`; Test `tests/engine.test.js`

**Interfaces (produces):**
- `cards.js`: `DECK: string[]` (69 IDs: `r1..r13,b1..,g1..,y1..`, `Z1..Z4`, `N1..N4`, `DRA,FEE,WER,JON,BOM,WOL,GES,VAM,HEX`), `cardInfo(id) -> {id, type:'num'|'wiz'|'narr'|special, suit?, value?}`, `SUITS = ['b','r','g','y']`.
- `rng.js`: `makeRng(seed:uint32) -> () => uint32`, `shuffle(arr, rng) -> arr`, `hash32(...ints) -> uint32`.
- `engine.js`: `ENGINE_VERSION`, `createGame({seed, players:[{id,name,bot}]}) -> State`, `applyAction(state, action) -> State` (pure, wirft `RuleError`), `legal(state) -> {seat, kind, options}` (wer muss was tun), `slotFor(state, seat) -> number|null`, `roundsFor(n)`, `effectiveCard(play, state)`, `trickWinner(plays, trump)`.
- Aktionen: `{t:'trump', seat, suit|null}`, `{t:'bid', seat, n}`, `{t:'play', seat, card, suit?, mode?}`, `{t:'vtrump', seat, suit}`, `{t:'vcopy', seat, suit?, mode?}`, `{t:'pass', seat, card}`, `{t:'hexe', seat, give, take}`, `{t:'wolke', seat, d:+1|-1}`.

- [ ] Tests: Deck 69 Karten; Austeilen; Trumpf je Kartentyp; Werwolf-Tausch; ±1 sperrt genau eine Zahl beim Geber (auch Runde 1); Bedienpflicht (Sonderkarten immer spielbar); Stichgewinner (Drache, Drache+Fee, erster Zauberer, Trumpf, Jongleur 7½, Wolke 9¾, nur Narren/Fee/Hexe); Bombe (niemand, Beinahe-Gewinner spielt aus); Wolke ±1 inkl. Bombe; Jongleur-Weitergabe (nicht im letzten Stich); Hexe-Tausch; Vampir-Kopien inkl. Werwolf-Fall; Wertung; Geberwechsel; Spielende.
- [ ] Engine implementieren bis Tests grün; Invariante „69 Karten verbucht“ nach jeder Aktion prüfbar (`countCards(state)`).
- [ ] Commit.

### Task 2: Computer-Spieler

**Files:** Create `src/bot.js`; Test `tests/bot.test.js`

**Interfaces:** Consumes Task 1. Produces `botAction(state, seat) -> Action` (deterministisch, nur Integer/Div/Vergleiche).

- [ ] Tests: 500 Zufallspartien (3–6 Spieler, nur Bots) laufen ohne Fehler zu Ende; Replay des Protokolls ergibt denselben Endzustand; Bots treffen ihre Ansage in einem nennenswerten Anteil (> 35 %).
- [ ] Heuristik: Ansage aus Kartenstärke; Spiel „gewinnen wenn nötig, sonst abwerfen“; alle Sonderkarten-Entscheidungen.
- [ ] Commit.

### Task 3: Online-Schicht

**Files:** Create `src/net.js` (Broker-Pool, Krypto), `src/room.js` (Lobby, Protokoll, Slots, Präsenz, Übernahme, Sync), `vendor/mqtt.min.js`; Test `tests/room.test.js` (aedes über ws, 4 Node-Clients)

**Interfaces:** `createRoomClient({code, deviceId, name, brokers}) -> RoomClient` mit `on('state'|'lobby'|'presence'|'error')`, `join()`, `addBot()`, `start()`, `act(action)`, `setTakeover(seat,on)`, `leave()`. Topics `zst1/<hash(code)>/...`, Payload AES-GCM (Schlüssel aus Code).

- [ ] Tests: komplette Partie mit 2 Menschen + 2 Bots über lokalen Broker, alle Clients gleicher Endzustand; Client trennt sich mitten im Spiel und holt per Replay auf; Konflikt im selben Slot konvergiert.
- [ ] Commit.

### Task 4: Oberfläche

**Files:** Create `index.html`, `src/ui/*.js`, `styles.css`, `manifest.webmanifest`, `icons/*`

- [ ] Start/Lobby/Tisch/Dialoge/Punkteblock/Ende; Animationen; Sounds; Wake-Lock; Teilen-Link `#CODE`.
- [ ] Sichtprüfung im Headless-Browser (3 und 6 Spieler, 20 Handkarten, Querformat).
- [ ] Commit + Push (Pages).

### Task 5: APK

**Files:** Create `android/` (apktool-Projekt, Smali-Activity, Icons), `android/build.sh`

- [ ] Build → zipalign → apksigner (v1–v3) → `apksigner verify` + androguard: nur eigene Klasse, nur INTERNET-Berechtigung.
- [ ] Commit (ohne Keystore).

### Task 6: Live-Test

- [ ] Pages-URL in mehreren Browser-Tabs: Raum erstellen, beitreten, Bots, eine Runde spielen.
- [ ] Übergabe: APK + Link + Kurzanleitung.
