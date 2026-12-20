# Paket 1: Spieltisch & Bedienung – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Größere, lesbare Platz-Felder mit Punktestand und Ansage-Kartenfeldern, deutlicher Geber mit Austeilen vom Geber, längere Stichanzeige mit „Letzter Stich“, größere Trumpfkarte, Computer-Hinweise, Sitzordnung durch den Spielleiter, Versionsprüfung im Warteraum und zuverlässiges Neuladen nach Updates.

**Architecture:** Reine, testbare Helfer (`src/seating.js`, `src/ui/seatview.js`) liefern Daten für die Darstellung; `Table` und `app.js` rendern sie. Die Sitzordnung ist eine gehaltene Raum-Nachricht `seat`, die `RoomClient.lobby` sortiert; `startGame` übernimmt die Reihenfolge als Roster. Eine Import-Map mit Versionsstempel sorgt dafür, dass nach einem Update alle Module frisch geladen werden.

**Tech Stack:** Vanilla JS-Module, CSS, Node 22 `node --test`, aedes/ws (lokaler Broker), Playwright mit `/usr/bin/google-chrome`.

**Spec:** `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md` (Abschnitte „Spieltisch“, „Spielaufbau im Warteraum“ → Sitzordnung, Versionsprüfung)

## Global Constraints
- Engine bleibt unverändert (`ENGINE_VERSION = 'zst-1.0.0'`), keine Regeländerung in diesem Paket.
- Alle Texte deutsch; Seat-Felder auch bei 6 Personen auf 360×740 (hoch) und 844×390 (quer) ohne Überlappung.
- Stich bleibt 2200 ms liegen, mit Bombe 2600 ms. Austeilen gesamt ≤ 2600 ms. Trumpfkarte ≈ 1,45 × Stapelkartenbreite.
- Ab 15 angesagten Stichen Leiste statt Felder; Felder ab 11 schmaler.
- `prefers-reduced-motion`: keine Flüge, nur Einblenden.
- Bestehende 40 Tests bleiben grün.

## Review Focus
1. Sitzordnung mit Einträgen von Spielern, die gegangen sind, oder ohne neu Hinzugekommene: Warteraum und Roster enthalten jeden anwesenden Spieler genau einmal.
2. 6 Personen auf kleinem Hochformat und im Querformat: Platz-Felder überlappen weder einander noch Stapel, Stichplätze oder Hand.
3. Ansage ≥ 15 und mehr Stiche als angesagt: Platz-Feld läuft nicht über.
4. Viele aufgestaute Zustände (Schnelllauf, App im Hintergrund): Austeil- und Stich-Animationen werden übersprungen, Zustand stimmt am Ende.
5. Alte Clients (zwischengespeicherte 1.0-Dateien) im selben Raum: unbekannte Nachricht `seat` darf nichts kaputt machen.

---

### Task 1: Versionsstempel und Import-Map (frisches Laden nach Updates)

**Files:**
- Create: `tools/stamp.mjs`, `tests/stamp.test.js`
- Modify: `index.html`, `package.json` (Script `stamp`)

**Interfaces:**
- Produces: `stampHtml(html: string, files: string[], v: string) → string` (exportiert aus `tools/stamp.mjs`); CLI `node tools/stamp.mjs` schreibt `index.html` neu.

- [ ] Test: `stampHtml` erzeugt `<script type="importmap">` mit einem Eintrag je Datei (`"./src/x.js": "./src/x.js?v=<v>"`), ersetzt `styles.css?v=…` und `app.js?v=…` durch `?v=<v>`, ist idempotent (zweimal angewendet = einmal).
- [ ] Run `node --test tests/stamp.test.js` → FAIL (Modul fehlt).
- [ ] Implementieren: v = erste 10 Hex des SHA-256 über alle `src/**/*.js`, `styles.css`; Import-Map zwischen Markern `<!--stamp-->…<!--/stamp-->` vor dem ersten `<script>`.
- [ ] Run → PASS; `node tools/stamp.mjs` ausführen, `index.html` prüfen.
- [ ] Commit.

### Task 2: Sitzordnung

**Files:**
- Create: `src/seating.js`, `tests/seating.test.js`
- Modify: `src/room.js` (Nachricht `seat`, `setSeatOrder`, `lobby`), `src/ui/app.js` (Warteraum), `styles.css`, `tests/room.test.js`

**Interfaces:**
- Produces: `orderEntries(entries: {id, joinTs}[], order: string[] | null) → entries` (zuerst in `order`-Reihenfolge, Rest nach `joinTs`, dann `id`; unbekannte IDs in `order` ignoriert, keine Dubletten). `shuffled(ids: string[], rnd: () => number) → string[]`. `moved(ids, id, dir: -1|1) → string[]`.
- Produces: `RoomClient.setSeatOrder(ids: string[]) → boolean` (nur Spielleiter; gehaltene Nachricht `{k:'seat', order, by, ts}`, neueste `ts` gewinnt); `RoomClient.lobby` liefert sortiert nach Sitzordnung.

- [ ] Tests (`seating.test.js`): Reihenfolge laut `order`; Neue hinten nach `joinTs`; Gegangene ignoriert; `moved` an Rändern unverändert; `shuffled` ist Permutation.
- [ ] Test (`room.test.js`): Spielleiter A setzt Reihenfolge [Bot, B, A]; B sieht dieselbe `lobby`-Reihenfolge; `startGame` → Roster-Reihenfolge = [Bot, B, A].
- [ ] Run → FAIL. Implementieren. Run → PASS.
- [ ] Warteraum: Liste in Sitzordnung mit Platznummer; Spielleiter: ↑/↓ je Zeile, Knopf „Zufällig“; Hinweis „Sitzordnung im Uhrzeigersinn, so wie ihr am Tisch sitzt.“
- [ ] Commit.

### Task 3: Versionsprüfung im Warteraum

**Files:**
- Modify: `src/seating.js` (`versionMismatch`), `tests/seating.test.js`, `src/ui/app.js`, `styles.css`

**Interfaces:**
- Produces: `versionMismatch(entries: {name, bot, online, v}[], mine: string) → string[]` (Namen anwesender Menschen mit `v` ≠ `mine`; ohne `v` zählt nicht).

- [ ] Test → FAIL → implementieren → PASS.
- [ ] Banner im Warteraum: „Nicht alle haben dieselbe Version: Name, Name. Bitte die App neu laden.“ + Knopf „Neu laden“; Start-Knopf gesperrt.
- [ ] Commit.

### Task 4: Darstellungs-Helfer für Plätze

**Files:**
- Create: `src/ui/seatview.js`, `tests/seatview.test.js`

**Interfaces:**
- Produces: `slotModel(bid: number|null, tricks: number, o?: {hidden?: boolean, secret?: boolean}) → {kind: 'none'|'hidden'|'secret'|'zero'|'slots'|'bar', filled: number, empty: number, over: number, label: string}`.
  - `null` → `none`, label `–`; `hidden` → `hidden`, label `angesagt`; `secret` → `secret`, `filled = tricks`, label `${tricks}`.
  - `0` → `zero`, `over = tricks`, label `${tricks}/0`.
  - `1…14` → `slots`, `filled = min(t,b)`, `empty = b − filled`, `over = max(0, t − b)`, label `${t}/${b}`.
  - `≥ 15` → `bar` mit denselben Zahlen.
- Produces: `dealSequence(dealer: number, n: number, each: number) → number[]` (Länge `n·each`, beginnt bei `(dealer+1)%n`, reihum).
- Produces: `seatAnchors(n: number, portrait: boolean) → {x: number, y: number}[]` (Prozent, Index = relativer Platz 1…n−1, im Uhrzeigersinn von links nach rechts) und `boxesOverlap(anchors, w, h, bw, bh) → boolean`.

- [ ] Tests: alle `slotModel`-Fälle oben; `dealSequence(2, 4, 2)` = `[3,0,1,2,3,0,1,2]`; für n = 3…6, Hoch 360×600 und Quer 844×330 (Filzfläche ohne Hand), Feldgröße 96×92 bzw. 112×64: `boxesOverlap === false` und alle Felder innerhalb der Fläche.
- [ ] Run → FAIL → implementieren (Anker je n von Hand abgestimmt, Ellipse als Rückfall) → PASS.
- [ ] Commit.

### Task 5: Platz-Felder, eigene Leiste, Geber, Computer-Hinweis

**Files:**
- Modify: `src/ui/table.js` (`renderSeats`, `renderMyBar`, `seatPos` nutzt `seatAnchors`), `styles.css`

**Interfaces:**
- Consumes: `slotModel`, `seatAnchors` (Task 4).

- [ ] Platz-Feld (Gegner): Avatar, Name, Punktestand groß (`st.scores`), Messing-Plakette „Geber“, Badge „Computer“ (Bot) bzw. „Computer für Name“ (Vertretung), „offline“, Kartenzahl klein; Ansage-Zeile aus `slotModel` (gestrichelte Felder, gefüllte als Mini-Rückseite, Überstiche rot umrandet, Leiste ab 15, Zahl „2/4“ daneben).
- [ ] Eigene Leiste: gleiche Bausteine, größer (Punkte, Felder, Geber, „Computer spielt für dich“ bei Vertretung).
- [ ] Hinweis-Toasts bei Wechsel einer Vertretung: „Computer spielt jetzt für Name“ / „Name spielt wieder selbst“.
- [ ] Neu gefülltes Feld bekommt kurze „Plopp“-Animation.
- [ ] Commit.

### Task 6: Stapel, Trumpfkarte, Austeilen vom Geber

**Files:**
- Modify: `src/ui/table.js` (`renderDeck`, `animateDeal`, `showFrame`), `styles.css`

**Interfaces:**
- Consumes: `dealSequence` (Task 4).

- [ ] Trumpfkarte ≈ 1,45 × Stapelbreite mit Beschriftung „Trumpf: Farbe“ / „Kein Trumpf“ / „Trumpf wird gewählt“; Farbmarke bleibt bei abweichender Wahl.
- [ ] Austeilen: Stapel erscheint am Geberplatz, Karten fliegen einzeln in `dealSequence`-Reihenfolge (Abstand `min(110, 2200/gesamt)` ms, Flug 340 ms), Stapel gleitet zurück, Trumpfkarte dreht sich um (rotateY). Bei reduzierter Bewegung: nur Einblenden.
- [ ] Commit.

### Task 7: Stichanzeige und „Letzter Stich“

**Files:**
- Modify: `src/ui/table.js` (`showFrame`, `animateCollect`, Speicher `lastTrickShown`), `src/ui/app.js` (Blatt „Letzter Stich“, Menüpunkt), `index.html` (Knopf in der Kopfzeile), `styles.css`

**Interfaces:**
- Produces: `Table.lastTrickShown: {round, plays, winner, bomb} | null`; `ui.lastTrick()` öffnet das Blatt.

- [ ] Fertiger Stich bleibt 2200 ms (Bombe 2600 ms), Gewinnerkarte leuchtet, Banner „Name gewinnt den Stich“ bzw. „Bombe – den Stich bekommt niemand“; danach fliegen die Karten zur Ansage-Zeile des Gewinners.
- [ ] Knopf „Letzter Stich“ (Kopfzeile, nur aktiv wenn vorhanden) und Menüpunkt: Blatt mit Karten in Spielreihenfolge, Namen, Wirkung („als Rot“), Gewinner markiert.
- [ ] Commit.

### Task 8: Prüfen und ausliefern

- [ ] `npm test` → alle grün.
- [ ] Screenshots (Playwright, Harness `tools-layout.html`): n = 3…6 hoch 390×844 und 360×740, quer 844×390; Runde 20 mit Ansage 15; ansehen und Überlappungen beheben.
- [ ] Durchlauf mit lokalem Broker (2 Menschen + 2 Computer) ohne Seitenfehler; Austeilen, Stich, Letzter Stich, Sitzordnung im Bild prüfen.
- [ ] `node tools/stamp.mjs`, Merge nach `main`, Push; live in Chrome prüfen (Version im Warteraum, Laden ohne Fehler).
