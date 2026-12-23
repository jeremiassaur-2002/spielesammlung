# Meme-Runde Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Partyspiel nach dem Vorbild von „What Do You Meme?“ für 3 bis 15 Handys in der bestehenden App.

**Architecture:** Das Handy des Spielleiters führt den Spielstand (`engine.js` rein, `host.js` mit Netz) und schickt allen
den öffentlichen Stand, jedem einzeln seine Hand. Die anderen (`client.js`) schicken Wünsche, bis sie bestätigt sind.
Bilder laufen getrennt in Stücken (`bilder.js`).

**Tech Stack:** ES-Module ohne Build, `node --test`, Playwright mit lokalem aedes-Broker.

**Spec:** `docs/superpowers/specs/2026-12-23-meme-runde-design.md`

## Global Constraints
- Nur `src/meme/` und `tests/meme*.test.js`; gemeinsam nur der Eintrag `meme` in `src/games.js` (min 3, max 15, bots false).
- CSS nur unter `.g-meme`. Versionsstempel nicht einchecken. Keine neuen Abhängigkeiten.
- Bedienung Deutsch. Keine Original-Texte oder -Fotos, keine bekannten Meme-Vorlagen im Repository.
- 7 Handkarten. Eigene Bilder: höchstens 1000 px, Ziel 100 KB, neu gezeichnet (keine Metadaten).
- Imgflip: nur `https://i.imgflip.com/…`, Link zu imgflip.com am Bild.

## Review Focus
- Jemand legt, während sein Netz kurz weg ist: Der Wunsch kommt später an oder wird sichtbar abgelehnt (Task 3).
- 15 Spieler, nur ein Stapel: Karten gehen nicht aus, Ablage wird neu gemischt (Task 2).
- Getippter Spruch leer, überlang, mit HTML oder nur Emojis: gekürzt, nie als HTML gezeigt (Task 2, 6).
- Der Richter sperrt sein Handy beim Vorlesen: Runde geht nach der Wartezeit per Abstimmung weiter (Task 2, 3).
- Hochgeladen wird HEIC, ein riesiges Foto oder gar kein Bild: verständliche Meldung statt Absturz (Task 4).

---

### Task 1: Einstellungen und Sprüche
**Files:** Create `src/meme/config.js`, `src/meme/sprueche.js`, `src/meme/stapel/{de-harmlos,de-derb,en-harmlos,en-derb}.js`; Test `tests/meme-config.test.js`
**Produces:**
- `normalize(cfg) -> {sieger:'richter'|'reihum'|'abstimmung', stapel:{dh,dd,eh,ed}, tippen:'aus'|'j2'|'j5'|'immer'|'nur', bilder:{eigene,frei,imgflip}, ziel:3|5|7|10, zeit:0|60|90|120, tausch:boolean}`
- `chips(cfg) -> string[]`, `problems(cfg, n) -> string[]`, `jokerZahl(cfg) -> 0|2|5|Infinity`
- `karten(cfg) -> id[]` (id wie `dh12`), `spruch(id) -> string|null`

- [ ] Test: Vorgaben laut Spec; Unsinn (`null`, falsche Typen) ergibt Vorgaben; `problems` meldet fehlenden Stapel, fehlende Bildquelle, <3 und >15 Spieler; bei `nur` ist kein Stapel nötig.
- [ ] Test: Jeder Stapel hat mindestens 150 Sprüche, keine Doppelten (auch nicht stapelübergreifend), jeder 3 bis 110 Zeichen.
- [ ] Umsetzen, `node --test tests/meme-config.test.js` grün, Commit.

### Task 2: Engine
**Files:** Create `src/meme/engine.js`; Test `tests/meme-engine.test.js`
**Produces:** `rnd` ist eine Funktion wie `Math.random`.
- `neu({players:[{id,name}], cfg, karten, rnd}) -> S`
- `tu(S, by, a, {rnd, host}) -> S` wirft `Error(grund)`; ändert S nie. Aktionen `a.t`: `bild{bild}`, `anderes`, `lege{card}|{text}`, `tausch`, `zeig`, `wahl{key}`, `stimme{key}`, `weiter`, `ohne` (nur Spielleiter: Phase ohne Fehlende abschließen)
- `weg(S, id, fort:boolean, {rnd}) -> S`
- `sicht(S) -> öffentlicher Stand`, `hand(S, id) -> {karten, joker, mein:{key,text}|null}`
- `retten(sicht, meldungen:{id:{karten,joker,mein}}, {karten, rnd}) -> S`
- Phasen: `bild`, `legen`, `lesen`, `wahl`, `ergebnis`, `ende`. `S.richter === null` heißt Abstimmung in dieser Runde.
- `bildOk(bild) -> bild|null` (`{src:'frei',id}`, `{src:'imgflip',id,url,name}`, `{src:'eigen',id,von}`)

- [ ] Tests Ablauf: 7 Karten je Spieler; Richter kann nicht legen; Karte tauschen bis alle gelegt haben; danach `lesen` mit gemischten Sprüchen; `wahl` erst, wenn alle gezeigt; Sieger bekommt Bild, ist nach `weiter` Richter; Hände wieder 7; Ende bei `ziel`.
- [ ] Tests Varianten: `reihum`; `abstimmung` (kein eigener Spruch, Gleichstand gibt beiden das Bild, Bildwähler ist Sieger); `tippen` aus/j2/immer/nur; `tausch` kostet ein Bild.
- [ ] Tests Schutz: `JSON.stringify(sicht(S))` enthält in keiner Phase Karten-ids fremder Hände, Stapel oder vor `ergebnis` eine Zuordnung Spruch zu Spieler.
- [ ] Tests Ausfall: Fehlender hält `legen` nicht auf; Richter weg in `bild` und in `lesen`; `ohne` mit null Sprüchen führt zurück zu `bild`; `retten` ergibt gleiche Hände, keine doppelte Karte; 15 Spieler mit einem Stapel über 40 Runden.
- [ ] Tests Eingaben: Text leer abgelehnt, auf 110 Zeichen gekürzt, Steuerzeichen raus; fremde Karte, falsche Phase, fremde Bildadresse abgelehnt.
- [ ] Umsetzen, grün, Commit.

### Task 3: Spielleiter und Mitspieler über das Netz
**Files:** Create `src/meme/host.js`, `src/meme/client.js`; Test `tests/meme-netz.test.js` (Raum-Attrappe mit Verlust, Verzögerung, `sendTo`)
**Consumes:** Task 2; vom Raum `sendGame`, `sendTo`, `on('game')`, `isOnline`.
**Produces:** `new Client({room, me, gameId, getHost, zeiten})` mit `stand`, `hand`, `on('update'|'nein', fn)`, `tu(a)`, `close()`; `new Host({room, me, gameId, roster, cfg, speicher, rnd, zeiten})` mit `start()`, `close()`.
- Nachrichten: `stand`, `hand`, `puls`, `frag`, `tu`, `ok`, `nein`, `melde`, `meldung`. Ordnung nach `(ep, n)`.

- [ ] Tests: ganze Partie mit 5 Attrappen bei 25 % Verlust; doppelter Wunsch wirkt einmal; Neuladen eines Spielers; Neuladen des Spielleiters aus `speicher`; Wechsel des Spielleiters mit `retten`; Rückkehr des alten Spielleiters verdrängt den neuen nicht; `hand` geht nur per `sendTo`.
- [ ] Umsetzen, grün, Commit.

### Task 4: Bilder
**Files:** Create `src/meme/bilder.js`, `src/meme/frei.js`, `src/meme/bilder/*`; Test `tests/meme-bilder.test.js`
**Produces:** `zerlege(b64) -> teile[]`, `class Sammler`, `class Bilder({room, me, getHost, db})` mit `url(bild) -> Promise<string>`, `teilen(bild)`, `eigene()`, `hochladen(file)`, `loeschen(id)`, `vorschlaege(cfg, pool, n)`; `FREI = [{id,datei,titel,urheber,lizenz,quelle}]`

- [ ] Tests: Stücke in beliebiger Reihenfolge, doppelt, verloren mit Nachfordern; Obergrenze der Stückzahl; Vorschläge mischen die eingeschalteten Quellen, wiederholen gespielte Bilder erst, wenn nichts anderes übrig ist.
- [ ] Test: Jede Datei in `FREI` liegt vor, ist unter 130 KB und hat Lizenz (gemeinfrei oder CC0) und Quelle.
- [ ] Umsetzen, freie Bilder holen und Lizenz je Datei prüfen, grün, Commit.

### Task 5: Oberfläche
**Files:** Create `src/meme/view.js`, `src/meme/settings.js`, `src/meme/meme.css`, `src/meme/main.js`; Test `tests/meme-view.test.js`
**Consumes:** Tasks 1 bis 4. **Produces:** `export default {mount, unmount, settings}`.
- [ ] Test: Sprüche und Namen werden als Text ausgegeben (`<img onerror>` bleibt Text); jede Phase liefert für Richter, Mitspieler, Zuschauer und Spielleiter den richtigen Hinweis und Knopf.
- [ ] Umsetzen nach Skill `frontend-design`, grün, Commit.

### Task 6: Einbau und Partie im Browser
**Files:** Modify `src/games.js` (nur Eintrag `meme`), `README.md` (Abschnitt Meme-Runde)
- [ ] Auf den Zweig des Wizard-Threads aufsetzen.
- [ ] Playwright: 4 Handys spielen eine Partie über einen lokalen Broker (Richter, Upload, Joker, Neuladen, Spielleiter weg, Zurück in den Warteraum), dazu Abstimmung und 15 Spieler. Bildschirmfotos ansehen (360 und 412 px breit, Querformat).
- [ ] `npm test` grün, Pull Request.
