# Paket 5a: Computer-Stufen für Wizard – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vier Computer-Stufen (Leicht, Mittel, Schwer, Experte) für Wizard, je Computer im Warteraum wählbar, dazu die Stufe der Vertretung als Regel des Spielleiters.

**Architecture:** Die Stufe steckt im Spielzustand: Computer-Plätze tragen `players[i].lvl`, Menschen-Plätze nutzen `opts.standIn`. `game.botAction(s, seat)` liest `levelOf(s, seat)` und verteilt; die Aufrufer (Raum, Zugzeit, Tisch) bleiben unverändert. Neue Module unter `src/ai/`: Wissen eines Platzes (`know.js`), schnelle Simulation (`sim.js`), die Stufen Leicht, Schwer und Experte. Mittel ist `src/bot.js`, unverändert.

**Tech Stack:** Vanilla JS (ES-Module), `node --test`, Playwright mit lokalem Broker, Chrome-CPU-Drosselung über CDP.

**Spec:** `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md` (Abschnitte „Spielaufbau im Warteraum“ → Vertretung, „Computer-Spieler“)

## Global Constraints
- Stufen-Schlüssel `leicht | mittel | schwer | experte`, Namen „Leicht“, „Mittel“, „Schwer“, „Experte“. Fehlt oder ist eine Stufe ungültig: `mittel`.
- Kein Computer liest fremde Hände, die verdeckten Karten des Stapels oder geheime Ansagen anderer. In „Hellsehen“ Runde 1 liest er auch die eigene Karte nicht.
- Zufall nur über `src/rng.js` mit Seed aus dem Zustand (`s.seed`, `s.round`, `s.actionCount`, Platz). Die Stichprobenzahl hängt nur vom Zustand ab, nie von gemessener Zeit.
- Experte: Ziel unter 150 ms pro Zug auf einem Handy (gemessen in Chrome mit CPU-Drosselung 4×).
- Mittel bleibt Zug für Zug identisch zu heute (bestehende Bot-Tests bleiben grün).
- Neue Engine-Version `zst-2.2.0`; Archiv-Partien von `zst-2.0.0` und `zst-2.1.0` bleiben nachspielbar.
- Bei Wizard Extreme spielen in 5a alle Stufen wie Mittel; Warteraum und Regeln sagen das in einem Satz.
- Deutsch, Handy zuerst; keine Subagenten.

## Review Focus
1. Verdeckte Information: Tauscht man unbekannte Karten zwischen fremden Händen und Stapel (gleiche Größen, nichts Öffentliches verändert) oder ändert geheime Ansagen anderer, bleibt die Entscheidung von Schwer und Experte gleich. → Test in Task 6 und 7.
2. Sonderkarten in Simulation und Wissen: Vampir auf Werwolf, Bombe, Gestaltenwandler, Jongleur (Weitergeben), Hexe (Tausch), Wolke sofort/am Ende – jede Stufe liefert immer einen gültigen Zug. → Langlauf-Test in Task 8.
3. Varianten: Einfarbig (eigene Stapel je Platz), Maximus (alle 60 Karten verteilt), Hellsehen Runde 1 (eigene Karte unbekannt). → Tests in Task 3 und 8.
4. Rechenzeit im ungünstigsten Fall (Maximus zu dritt, 20 Handkarten; 6 Personen): Experte bleibt beschränkt. → Zeittest in Task 7, Drosselungsmessung in Task 10.
5. Alte Geräte: Computer-Einträge ohne `lvl` gelten als Mittel; Versionshinweis sperrt gemischte Räume. → Tests in Task 2 und 9.

---

### Task 1: Rundenprotokoll in der Engine, Version 2.2.0
**Files:** Modify `src/engine.js`, `src/game.js`; Test `tests/engine.test.js`, `tests/game.test.js`
**Produces:** `s.rlog` (neu je Runde, in `setup` geleert):
- `{ t:'trick', plays:[[seat, card, effK, effSuit|null], …] }` in `resolveTrick` (Reihenfolge wie gespielt)
- `{ t:'pass' }` nach dem Weitergeben (Jongleur); `{ t:'hexe', seat, give, take }`; `{ t:'wer', seat, card }` (Werwolf nimmt die Trumpfkarte, `card` darf `null` sein)
- `ENGINE_VERSION = 'zst-2.2.0'`; `REPLAYABLE = ['zst-2.0.0','zst-2.1.0','zst-2.2.0']`
- [ ] Tests: nach einem Stich genau ein `trick`-Eintrag mit Sitz/Karte/Wirkung aller Spieler; neue Runde → `rlog` leer; Werwolf-, Hexe- und Jongleur-Fall erzeugen ihre Einträge (mit `setupRound` und festen Händen); `game.REPLAYABLE` enthält alle drei Versionen.
- [ ] Commit.

### Task 2: Stufen, Vertretung, Stufe im Zustand
**Files:** Create `src/levels.js`; Modify `src/config.js`, `src/engine.js`, `src/extreme.js`, `src/archive.js`; Test `tests/levels.test.js`, `tests/config.test.js`, `tests/archive.test.js`
**Produces:**
- `LEVELS = ['leicht','mittel','schwer','experte']`, `LEVEL_NAMES`, `LEVEL_HINTS` (je ein Satz für die Auswahl), `normalizeLevel(x)`, `levelOf(s, seat)` (Computer: `players[seat].lvl`, Mensch: `opts.standIn`).
- `DEFAULT_CFG.standIn = 'mittel'`; `normalizeCfg` übernimmt gültige Stufen; `cfgChips` endet bei beiden Spielarten vor der Personenzahl mit `Vertretung: <Name>`.
- `createGame` (Wizard und Extreme): Computer-Plätze bekommen `lvl` (normalisiert), Menschen keins. `makeEntry` behält `lvl` im Archiv-Kader.
- [ ] Tests: `normalizeLevel('x') === 'mittel'`; `levelOf` für Computer mit/ohne `lvl` und für Menschen; Default-Konfiguration enthält `standIn:'mittel'`; `normalizeCfg({standIn:'experte'}).standIn === 'experte'`, ungültig → `mittel`; Chips enthalten `Vertretung: Experte`; Archiv-Kader behält `lvl`.
- [ ] Commit.

### Task 3: Wissen eines Platzes
**Files:** Create `src/ai/know.js`; Test `tests/know.test.js`
**Consumes:** `s.rlog` (Task 1)
**Produces:** `knowledge(s, me)` → `{ me, n, own:string[], pools:string[][], voids:Set<string>[], known:Map<card,seat>, sizes:number[], deckSize }`
- `pools[p]`: Karten, die Platz `p` haben könnte. Normal: alle ungesehenen Karten (Ausgabe bzw. Maximus-Blatt minus eigene Hand, Stichstapel, Bombenstapel, Beiseite, Trumpfkarte, aktueller Stich, `done.cards`, minus `known`). Einfarbig: nur der eigene Stapel von `p`.
- `voids[p]`: Farben, die `p` nachweislich nicht hat (Zahlkarte einer anderen Farbe auf eine angespielte Farbe). Nach `pass` alle geleert, nach `hexe` der Tauscher.
- `known`: Werwolf-Trumpfkarte beim Halter, Hexe-Karte beim Tauscher, bis gespielt; nach `pass` geleert.
- Hellsehen Runde 1: `own = []` (eigene Karte zählt als unbekannt).
- [ ] Tests: Invariante in 50 Bot-Partien (alle Ausgaben, 3–6 Personen): Vereinigung der möglichen Karten = Karten in fremden Händen ∪ verdeckter Stapel; konstruierter Stich mit Abwurf → `voids`; Einfarbig: `pools[p]` nur Farbe von `p`; Werwolf → `known`.
- [ ] Commit.

### Task 4: Stichproben und Simulation
**Files:** Create `src/ai/sim.js`; Test `tests/sim.test.js`
**Consumes:** `knowledge` (Task 3); `trickWinner`, `effOf`, `leadSuit` aus `engine.js`
**Produces:**
- `sampleHands(k, rng)` → Hände aller Plätze (eigene fest) mit `sizes`, `voids`, `known`, `pools`; bei Widerspruch nach 20 Versuchen ohne `voids`.
- `simulate(world)` → `{ tricks:number[], wolke:number[] }`: spielt die Runde zu Ende; `world = { n, trump, trumpCard, rule, hands, bids, tricks, wolke, leader, plays, me?, first? }`. Regeln: bedienen, Bombe (Stich für niemand), Wolke (+1 beim Gewinner), Vampir kopiert die Trumpfkarte (Werwolf → Narr), Jongleur-Weitergeben und Hexe-Tausch werden übersprungen.
- Spielweise jedes Platzes mit offenem Blatt: braucht er Stiche, den schwächsten sicheren Gewinner, sonst den stärksten Gewinner, sonst die schwächste Karte; braucht er keine, die stärkste schon geschlagene Karte, sonst die schwächste, die ein Späterer schlagen kann, sonst Bombe, sonst die stärkste.
- `roundScore(bid, tricks, wolke)`: beste Wolke-Anpassung (jede Wolke genau ±1, Ansage nie unter 0), dann 20 + 10·Stiche oder −10·Abstand.
- [ ] Tests: gezogene Hände haben die richtigen Größen, enthalten keine sichtbare oder eigene Karte und halten `voids` ein; `simulate` mit offenen Karten: jede gespielte Karte ist regelkonform, Summe der Stiche = Stiche ohne Bombe; gleiche Eingabe → gleiches Ergebnis; `roundScore(2, 3, 1) === 50`, `roundScore(0, 1, 0) === -10`, `roundScore(0, 2, 1) === -10`.
- [ ] Commit.

### Task 5: Leicht
**Files:** Create `src/ai/leicht.js`; Modify `src/bot.js` (Exporte: `chooseBid`, `handEstimate`, `mittelAction = botAction`); Test `tests/leicht.test.js`
**Produces:** `leichtAction(s, seat)`: Ansage wie Mittel, mit 45 % Wahrscheinlichkeit ±1 (im erlaubten Bereich, nie die verbotene Zahl); im Spiel mit 35 % eine zufällige erlaubte Karte samt zufälliger Angabe, sonst Mittel; alles andere wie Mittel. Seed `hash32(s.seed, s.round, s.actionCount, seat, 0x1ee7)`.
- [ ] Tests: 100 Partien ohne ungültigen Zug; gleiche Eingabe → gleicher Zug; in 300 Ansagen weichen 25–65 % von Mittel ab.
- [ ] Commit.

### Task 6: Schwer
**Files:** Create `src/ai/schwer.js`; Test `tests/schwer.test.js`
**Consumes:** `knowledge` (Task 3); Mittel-Hilfen aus `bot.js`
**Produces:** `schwerAction(s, seat)`: Ansage wie Mittel; beim Spielen je Kandidat (Karte × Angabe) Gewinnchance aus dem Wissen: schon geschlagen → 0; sonst Anteil, mit dem kein späterer Spieler eine schlagende Karte hält (`voids` beachtet). Braucht er Stiche: schwächster sicherer Gewinner, sonst höchste Chance (unter 0,2 und nicht letzter → schwächste Karte abwerfen). Braucht er keine: stärkste schon geschlagene Karte, sonst niedrigste Chance (Gleichstand: stärkere Karte). Andere Phasen wie Mittel.
- [ ] Tests: braucht keinen Stich, sitzt an zweiter Stelle mit Blau 5 und Blau 12 auf Blau 3 → spielt Blau 5 (Mittel spielt Blau 12); braucht einen Stich, hält Zauberer und den höchsten verbliebenen Trumpf → spielt den Trumpf; alle Späteren haben die angespielte Farbe nachweislich nicht und Trumpf ist weg → hohe Karte gilt als sicher; Entscheidung bleibt gleich, wenn unbekannte Karten zwischen fremden Händen getauscht werden.
- [ ] Commit.

### Task 7: Experte
**Files:** Create `src/ai/experte.js`; Test `tests/experte.test.js`
**Consumes:** `knowledge`, `sampleHands`, `simulate`, `roundScore`; `chooseBid`, `handEstimate` aus `bot.js`
**Produces:** `experteAction(s, seat)`:
- Spielen: Kandidaten = erlaubte Karten × Angaben (Jongleur/Wolke 4 Farben, Gestaltenwandler 2, Vampir je nach Trumpfkarte). Ein Kandidat → sofort. Sonst `K = clamp(floor(BUDGET_PLAY / (C · R)), 8, 48)` Welten (R = Karten in allen Händen), dieselben Welten für alle Kandidaten; Wert = mittlerer eigener Rundenwert; Gleichstand → Reihenfolge von Mittel.
- Ansagen: Kandidaten `[est−2 … est+2]` im erlaubten Bereich ohne verbotene Zahl (`est` = Mittel-Schätzung); `K = clamp(floor(BUDGET_BID / (C · R)), 8, 48)`; spätere oder verdeckte Ansagen anderer schätzt Mittel auf der gezogenen Hand. Hellsehen Runde 1 → wie Mittel.
- Unbekannte Ansagen anderer (geheim, während der Runde): `Stiche + Mittel-Schätzung der gezogenen Hand`.
- Andere Phasen wie Mittel. Seed `hash32(s.seed, s.round, s.actionCount, seat, 0xe7e7)`.
- [ ] Tests: 20 Partien (3–6 Personen, alle Ausgaben) ohne ungültigen Zug; gleiche Eingabe → gleicher Zug; Entscheidung unabhängig von fremden Händen und geheimen Ansagen; braucht keinen Stich und ist letzter mit einer gewinnenden und einer verlierenden Karte → verliert; Zeit: 95 % der Entscheidungen in 10 Partien unter 60 ms in Node, keine über 250 ms.
- [ ] Commit.

### Task 8: Verteilung nach Stufe und Staffelung
**Files:** Modify `src/game.js`; Create `tools/levels.mjs`; Test `tests/game.test.js`, `tests/levels.test.js`
**Produces:** `game.botAction(s, seat)`: Wizard → `{leicht, mittel, schwer, experte}[levelOf(s, seat)]`; Extreme → `xBotAction` (alle Stufen, 5a). `tools/levels.mjs [deals] [n]`: Turnier mit je einer Stufe pro Platz, alle Plätze rotiert, gleiche Karten; gibt Mittelwert je Stufe, Trefferquote und gepaarte Differenzen mit Standardfehler aus.
- [ ] Tests: Verteilung (Computer mit `lvl:'experte'` → gleicher Zug wie `experteAction`; Mensch mit `standIn:'leicht'` → `leichtAction`); Langlauf: 60 Partien gemischter Stufen über alle Ausgaben, Varianten und Wolke-Modi ohne ungültigen Zug; Staffelung klein (feste Seeds, unter 60 s): Mittel > Leicht und Experte > Mittel im Schnitt.
- [ ] Turnier laufen lassen (≥ 150 Deals × 4 Rotationen, 4 Personen). Erwartet: Leicht < Mittel < Schwer < Experte, jede Differenz > 2 Standardfehler. Sonst Gewichte von Schwer/Experte nachstellen und erneut messen. Ergebnis ins Ledger.
- [ ] Commit.

### Task 9: Raum, Warteraum, Regeln, Tisch
**Files:** Modify `src/room.js`, `src/ui/app.js`, `src/ui/settings.js`, `src/ui/table.js`, `styles.css`, `index.html`; Create `src/ui/levelview.js`; Test `tests/room.test.js`, `tests/levelview.test.js`, `tests/config.test.js`
**Produces:**
- `room.addBot(lvl='mittel')`, `room.setBotLevel(id, lvl)` (nur Spielleiter, nur Computer), `lobby`-Einträge mit `lvl` (Computer), Start-Kader mit `lvl`.
- `levelview.js`: `levelChipHTML(lvl, id|null)` (Knopf nur mit `id`), `levelSheetHTML(title, cur, extreme)` (vier Knöpfe mit Name und `LEVEL_HINTS`, bei Extreme der Satz „Bei Wizard Extreme spielen vorerst alle Stufen wie Mittel.“).
- Warteraum: „+ Computer“ öffnet die Auswahl „Neuer Computer“; Computer-Zeilen zeigen „Computer · <Stufe>“, für den Spielleiter als Knopf, der die Auswahl „Stufe für <Name>“ öffnet.
- Regeln einstellen: Abschnitt „Vertretung“ (vier Stufen) mit Hinweis „So spielt der Computer für jemanden, der die Verbindung verliert oder dessen Zugzeit abläuft.“; `applyCfgInput('standIn', v)`.
- Tisch: Unterzeile „Computer · <Stufe>“ für Computer und vertretene Plätze.
- [ ] Tests: `addBot('experte')` → Warteraum-Eintrag `lvl:'experte'`; `setBotLevel` ändert ihn, Nicht-Spielleiter nicht; Start-Kader trägt `lvl`; altes Computer-Retain ohne `lvl` → `mittel`; Formular hat „Vertretung“ bei beiden Spielarten; `applyCfgInput(c,'standIn','schwer').standIn === 'schwer'`; levelview-HTML enthält alle vier Namen und markiert die aktuelle Stufe.
- [ ] Commit.

### Task 10: Im Browser prüfen
**Files:** keine Produktionsdateien (Skripte unter `/tmp`)
- [ ] Playwright mit lokalem Broker: Raum anlegen, „+ Computer“ → Experte, zweiten Computer Leicht, Stufe eines Computers per Antippen ändern, „Vertretung: Schwer“ einstellen, Spiel starten, 3 Runden laufen lassen; keine Konsolenfehler; Bildschirmfoto Warteraum + Tisch.
- [ ] CPU-Drosselung 4× (CDP `Emulation.setCPUThrottlingRate`): Experte-Entscheidungen in einer 4er-Partie messen (`performance.now()` um `experteAction` im Seitenkontext). Erwartet: 95 % unter 150 ms. Sonst `BUDGET_*` senken, Task 8 Turnier erneut prüfen.

## Abschluss
- `npm test` grün; `node tools/stamp.mjs`; Merge nach `main`, Push; Live-Prüfung im Cloud-Browser (Warteraum zeigt Stufen, ein Spiel mit Experte startet).
