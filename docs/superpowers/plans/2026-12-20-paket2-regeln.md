# Paket 2: Regeln, Ausgaben, Zugzeit, Archiv – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Spielleiter wählt Ausgabe (Klassik/20/25/30), Ansage-Regel (±1 ab Runde X, frei, verdeckt, geheim), Variante (Hellsehen, Einfarbig, Maximus), Wolke-Zeitpunkt und Zugzeit (Computer oder Punktabzug); die Hexe tauscht genau einmal; jedes Gerät speichert beendete Partien im Spielarchiv.

**Architecture:** Eine reine Konfiguration (`src/config.js`, `normalizeCfg`) wird vom Warteraum als gehaltene Nachricht `cfg` verteilt, in die Start-Nachricht übernommen und von der Engine (`createGame` → `s.opts`) ausgewertet. Gleichzeitige Ansagen nutzen vorab vergebene Slots wie der Jongleur. Zeitüberschreitung steckt im Zug (`late`, `auto`); das eigene Gerät zählt, das steuernde Gerät springt nur für Abwesende ein. Das Archiv (`src/archive.js`) speichert Seed, Konfiguration und Protokoll und spielt Stiche per Engine nach.

**Tech Stack:** Vanilla JS-Module, Node 22 `node --test`, aedes/ws, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md` (Ziele 1–9, „Regeln Wizard“, „Zugzeit“, „Spielarchiv“, „Spielaufbau im Warteraum“)

## Global Constraints
- `ENGINE_VERSION = 'zst-2.0.0'`; Engine bleibt rein, deterministisch, Ganzzahl.
- Standard-Konfiguration: `{ game:'wizard', edition:'j30', bid:'pm1', pm1From:1, variant:'normal', wolke:'trick', timer:{ sec:0, mode:'auto', pen:10 } }`; Wolke-Standard je Ausgabe: j30 → `trick`, j20/j25 → `end`.
- Varianten ≠ `normal` nur mit `klassik`; Einfarbig nur 3–4 Personen; bei verdeckt/geheim kein ±1.
- Zugzeit-Werte: 0, 15, 30, 45, 60, 90, 120 s; Abzug 5…50 (Schritt 5); nach 3 Überschreitungen in einem Zug spielt der Computer.
- Archiv höchstens 100 Partien; Speicherfehler dürfen das Spiel nie stören.
- Alle bisherigen Tests bleiben grün (angepasst, wo sich Regeln bewusst ändern).

## Review Focus
1. Verdeckte/geheime Ansage mit einem langsamen Spieler: andere Ansagen dürfen in der Oberfläche nicht vorher sichtbar sein; das Protokoll darf nicht hängen.
2. Zeitüberschreitung genau dann, wenn der Spieler selbst spielt: es zählt der eigene Zug (Vorrang), kein doppelter Abzug.
3. Klassik, letzte Runde ohne übrige Karte: kein Trumpf, keine Ausnahme.
4. Einfarbig mit 3 Personen (eine Farbe bleibt draußen) und gleich hohe Werte verschiedener Farben im Stich.
5. Gespeicherte 1.0-Partie nach dem Update: kein Absturz, verständlicher Hinweis, zurück in den Warteraum.

---

### Task 1: Konfiguration
**Files:** Create `src/config.js`, `tests/config.test.js`; Modify `src/cards.js` (`deckFor`)
**Produces:** `DEFAULT_CFG`; `normalizeCfg(raw, n?) → cfg` (füllt Standards, erzwingt Grenzen; `n` optional für Einfarbig/pm1From); `cfgProblems(cfg, n) → string[]` (z. B. „Einfarbig geht nur mit 3 oder 4 Personen“); `cfgChips(cfg) → string[]`; `EDITIONS` (Name, Sonderkarten); `deckFor(edition) → string[]` (Klassik 60, j20 66, j25 67, j30 69).
- [ ] Tests: Standards; Wolke-Standard je Ausgabe; Variante bei j30 → `normal`; `bid:'hidden'` ignoriert pm1From; Zeitwerte auf erlaubte Stufen; `cfgProblems` für Einfarbig mit 5; `deckFor`-Größen und Sonderkarten.
- [ ] FAIL → implementieren → PASS → Commit.

### Task 2: Engine – Ausgaben, Rundenzahl, ±1 ab Runde X, frei
**Files:** Modify `src/engine.js`, `tests/engine.test.js`
**Consumes:** `normalizeCfg`, `deckFor`.
**Produces:** `createGame({seed, players, options})` mit `s.opts = normalizeCfg(options, n)`, `s.handSize`, `numRoundsFor(cfg, n)`; `countCards(s)` = Kartenzahl der Ausgabe.
- [ ] Tests: Klassik hat 60 Karten und in der letzten Runde (n=4, Runde 15) keinen Trumpf; j20-Partie enthält keinen Vampir/Hexe; ±1 erst ab `pm1From` (Runde 2: in Runde 1 erlaubt, in Runde 2 verboten); `bid:'free'` nie verboten; `ENGINE_VERSION === 'zst-2.0.0'`; bisherige Tests mit `options` angepasst (Wolke-Test mit `wolke:'end'`).
- [ ] FAIL → implementieren → PASS → Commit.

### Task 3: Engine – gleichzeitige Ansage (verdeckt/geheim)
**Files:** Modify `src/engine.js`, `tests/engine.test.js`
**Produces:** in Phase `bid` bei `hidden`/`secret`: `legal(s).multi` = noch offene Plätze in Ansage-Reihenfolge, `bid.forbidden = null`; `slotFor` vergibt je Platz einen eigenen Slot (wie Jongleur); Ereignis `{e:'bidsOpen'}` wenn alle angesagt haben. Für `pass` liefert `legal` ebenfalls `multi`.
- [ ] Tests: 4 Spieler verdeckt – Slots `actionCount+0…3` in Reihenfolge links vom Geber; Ansagen in Slot-Reihenfolge angewandt; kein Verbot; danach Phase `play` und Ereignis `bidsOpen`.
- [ ] FAIL → implementieren → PASS → Commit.

### Task 4: Engine – Wolke sofort, Hexe genau ein Tausch
**Files:** Modify `src/engine.js`, `tests/engine.test.js`
- [ ] Tests: `wolke:'trick'` → nach dem Stich Phase `wolke` für den Gewinner vor Jongleur/Hexe, Ansage sofort geändert, am Rundenende keine weitere Wolke-Phase; mit Bombe keine; `wolke:'end'` wie bisher. Hexe: `take === give` → RuleError; genommene Karte ≠ Hexe; bisheriger Test „Nichts tauschen“ ersetzt.
- [ ] FAIL → implementieren → PASS → Commit.

### Task 5: Engine – Varianten Maximus, Einfarbig, Hellsehen
**Files:** Modify `src/engine.js`, `tests/engine.test.js`
**Produces:** `trickWinner(plays, trumpSuit, rule?)` (rule `'einfarbig'`); `s.blind` (Hellsehen, Runde 1).
- [ ] Tests: Maximus – 5 Runden, jede Runde alle 60 Karten, Trumpf b,r,g,y,keiner, keine Trumpfkarte; Einfarbig – 12 Runden, Runde r: r+3 Karten je Platz nur aus eigener Farbe + Z/N des Platzes, bei 3 Personen keine gelben Karten; Bedienen frei; Gewinner: erster Zauberer, sonst höchster Wert (Gleichstand: zuerst gespielt), sonst erster Narr; Hellsehen – `s.blind` nur in Runde 1.
- [ ] FAIL → implementieren → PASS → Commit.

### Task 6: Engine – Zeitstrafen im Zug
**Files:** Modify `src/engine.js`, `tests/engine.test.js`
**Produces:** Aktion darf `late` (0…99) und `auto` tragen; `s.pen[seat]` je Runde; Verlaufszeile `pen`, `penPts`; Abzug = `late`-Summe × `timer.pen` nur bei `timer.mode === 'penalty'`.
- [ ] Tests: zwei Züge mit `late:1` und `late:2` → Rundenabzug 30 bei pen 10; im Modus `auto` kein Abzug; `late:-1` → RuleError.
- [ ] FAIL → implementieren → PASS → Commit.

### Task 7: Computer-Spieler für alle Regeln
**Files:** Modify `src/bot.js`, `tests/bot.test.js`
- [ ] Tests: je 40 Partien für jede Kombination (j20/j25/j30 × pm1/free/hidden/secret, Klassik × normal/hellsehen/einfarbig/maximus, wolke trick/end) laufen ohne Fehler durch; Hexe-Tausch nimmt immer eine andere Karte; verdeckte Ansage hängt nicht von fremden Ansagen ab (gleiche Hand + andere fremde Ansagen → gleiche eigene Ansage); Hellsehen-Ansage Runde 1 hängt nicht von der eigenen Karte ab.
- [ ] FAIL → implementieren → PASS → Commit.

### Task 8: Raum – Konfiguration, Start, Zugzeit für Abwesende
**Files:** Modify `src/room.js`, `tests/room.test.js`
**Produces:** `RoomClient.cfg` (normalisiert), `setCfg(cfg) → boolean` (nur Spielleiter, gehaltene Nachricht `cfg`), Start-Nachricht mit `cfg`; `startGame()` gibt `false` zurück, wenn `cfgProblems` nicht leer ist (Grund in `room.startProblem`); gleichzeitige Phasen (`multi`) in `driveBots`; Zeitüberschreitung für abwesende Menschen: steuerndes Gerät spielt nach `sec + 3 s` den Computerzug mit `auto:true` (und `late:1` bei Punktabzug).
- [ ] Tests (lokaler Broker): `cfg` des Spielleiters erreicht B und landet in `game.state.opts`; Partie mit `bid:'hidden'`, 2 Menschen + 2 Computer endet bei beiden gleich; Zeitlimit 1 s (Test-Option `timerScale`), B schließt die App → A spielt für B nach Ablauf, Zug trägt `auto:true`.
- [ ] FAIL → implementieren → PASS → Commit.

### Task 9: Oberfläche – Regeln einstellen, Ansagen, Hellsehen, Zugzeit, Hinweise
**Files:** Modify `src/ui/app.js`, `src/ui/table.js`, `index.html`, `styles.css`
- [ ] Warteraum: Regel-Chips aus `cfgChips`; Spielleiter: Blatt „Regeln einstellen“ (Ausgabe, Ansagen + „ab Runde“, Variante nur bei Klassik, Wolke nur wenn enthalten, Zugzeit + Art + Abzug); letzte Einstellung wird lokal gemerkt; Startproblem als Hinweis.
- [ ] Ansage-Panel: verdeckt/geheim ohne Summe und ±1-Hinweis, Erklärung; Warten auf mehrere Spieler; Platz-Felder `hidden`/`secret`; Wolke-Toast ohne Zahl bei geheim.
- [ ] Hellsehen Runde 1: eigene Karte verdeckt (Antippen spielt sie, kein Vorschau-Halten), Karten der anderen offen über ihren Feldern.
- [ ] Wolke sofort: Panel-Text; Hexe-Panel ohne „Nichts tauschen“.
- [ ] Zugzeit: Ablaufbalken an der eigenen Leiste und am Platz der Wartenden; Ablauf → Computerzug (`auto:true`) bzw. Abzug (`late` mitsenden, Hinweis „Zeit abgelaufen: −10 Punkte“), nach 3 → Computerzug; Punktabzug klein am Platz.
- [ ] Regeln-Blatt passend zur laufenden Konfiguration; Versionshinweis für ältere Partien („zurück in den Warteraum“).
- [ ] Commit.

### Task 10: Spielarchiv
**Files:** Create `src/archive.js`, `tests/archive.test.js`; Modify `src/ui/app.js`, `index.html`, `styles.css`
**Produces:** `makeEntry({gameId, seed, cfg, roster, mySeat, log, state, ts}) → entry`; `addEntry(list, entry, max=100) → list` (neueste zuerst, ohne Dubletten); `tricksOf(entry) → [{round, tricks:[{plays, winner, bomb}]}]` (Nachspielen; `null` bei anderer Engine-Version).
- [ ] Tests: Eintrag enthält Punkteblock, Endstand, Sieger (auch geteilt); `addEntry` kürzt auf 100 und ersetzt gleiche ID; `tricksOf` liefert je Runde so viele Stiche wie Karten, Gewinner wie im Spiel.
- [ ] Oberfläche: Speichern bei Spielende (einmal je Partie, Speicherfehler → älteste Hälfte verwerfen, erneut versuchen, sonst still); Start: „Spielarchiv“; Liste; Detail mit Rangliste, Punkteblock, „Stiche ansehen“ je Runde; Löschen.
- [ ] Commit.

### Task 11: Prüfen und ausliefern
- [ ] `npm test` grün; Bot-Partien aller Kombinationen.
- [ ] UI-Durchläufe (lokaler Broker): verdeckt, geheim, Hellsehen, Einfarbig, Maximus, Zugzeit (Computer und Abzug), Archiv-Ansicht; Screenshots prüfen.
- [ ] `node tools/stamp.mjs`, Merge nach `main`, Push, live prüfen.
