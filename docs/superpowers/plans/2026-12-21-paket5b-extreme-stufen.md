# Paket 5b: Computer-Stufen für Wizard Extreme – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Leicht, Schwer und Experte auch für Wizard Extreme (Mittel = bisheriger `xbot.js`), dieselbe Auswahl wie bei Wizard, ohne den Hinweis „vorerst wie Mittel“.

**Architecture:** Wie 5a, aber mit eigener Simulation für Extreme: `src/ai/xknow.js` (Wissen: ungesehene Karten = fremde Hände, Fehlfarben aus `s.played` rekonstruiert), `src/ai/xsim.js` (Verteilen, Runde mit offenen Karten und Chips zu Ende spielen, Strafpunkte). Stufen in `src/ai/xleicht.js`, `src/ai/xschwer.js`, `src/ai/xexperte.js`; `game.botAction` verteilt für Extreme nach `levelOf`.

**Tech Stack:** Vanilla JS (ES-Module), `node --test`, Playwright, CDP-CPU-Drosselung.

**Spec:** `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md` (Abschnitt „Computer-Spieler“)

## Global Constraints
- Alle Regeln aus 5a gelten weiter: kein Lesen fremder Hände; Zufall nur über Seeds aus dem Zustand; feste Stichprobenzahlen; Ziel unter 150 ms pro Zug bei 4× gedrosselter CPU (95 %).
- Extreme-Regeln unverändert. In Extreme sind alle Karten verteilt: ungesehen = alle Karten minus eigene Hand minus gespielte.
- Chips, Vorrat und Magier sind öffentlich und dürfen gelesen werden.
- Neue Engine-Version `zst-2.3.0` (Verhalten der Extreme-Computer ändert sich); `REPLAYABLE` erweitert.
- Bewertung einer Simulation: die eigenen Strafpunkte der Runde (Magier: Grundwert minus schwarze Chips der anderen, mindestens 0).
- Deutsch, Handy zuerst; keine Subagenten.

## Review Focus
1. Nehmen bei leerer Farbe (Weiß als Ausgleich) in Experte-Kandidaten: nur gültige Vorhersagen. → Langlauf in Task 3.
2. Magier: Experte nimmt ihn nur, wenn er sich in der Simulation lohnt; Schwer/Experte als Magier spielen gültig. → Tests Task 3.
3. Rückgabe-Wahl („Welchen Chip gibst du zurück?“) per Simulation, nie ungültig. → Task 3.
4. Fehlfarben-Rekonstruktion aus `s.played` auch nach Runden mit Magier und Stichen ohne Rückgabe. → Invariante Task 1.
5. Rechenzeit bei 5 Personen (75 Karten in der ersten Simulation). → Zeittest Task 3, Drosselung Task 6.

---

### Task 1: Wissen und Simulation für Extreme
**Files:** Create `src/ai/xknow.js`, `src/ai/xsim.js`; Test `tests/xsim.test.js`
**Produces:**
- `xKnowledge(s, me)` → `{ me, n, own, unseen, voids:Set[], sizes }`; Fehlfarben: wer eine andere Farbe als die angespielte legt, hat sie nicht (Stiche aus `s.played` in Gruppen zu n, Erster = `(dealer+1)%n`, danach Stichgewinner).
- `xSample(K, rng)` → Hände aller Plätze (eigene fest, Größen und Fehlfarben eingehalten; nach 20 Fehlversuchen ohne Fehlfarben).
- `xSimulate(w)` mit `w = { n, hands, chips, black, magician, leader, plays, first?, trace? }` → `{ chips, won }`. Spielweise mit offenem Blatt: Stich gewinnen nur mit passendem Chip (angespielte Farbe, Rot beim Stechen, Weiß); sonst verlieren (höchste Verliererkarte, Rot möglichst behalten); beim Ausspielen sichere passende Gewinner zuerst, sonst die niedrigste Karte einer Farbe ohne eigene Chips. Magier vermeidet Stiche. Rückgabe: erste Möglichkeit der Engine. Kein passender Chip → Schwarz, solange `black > 0`.
- `xPenalty(chips, magician, base, seat)` → Strafpunkte dieses Platzes (über `roundPoints`).
- [ ] Tests: Invariante in 30 Partien (3–5 Personen): fremde Karten ⊆ ungesehen, keine fremde Karte in einer Fehlfarbe; Stichproben mit richtigen Größen, ohne eigene/gespielte Karten; Spur der Simulation mit echten Händen in der Engine nachgespielt (jede Karte erlaubt, gleiche Stichgewinner; Chips am Ende gleich, wenn die Engine dieselbe Rückgabe wählt); gleiche Eingabe → gleiches Ergebnis.
- [ ] Commit.

### Task 2: Leicht (Extreme)
**Files:** Create `src/ai/xleicht.js`; Test `tests/xlevels.test.js`
**Produces:** `xLeichtAction(s, seat)`: Vorhersage wie Mittel, mit 45 % ein Chip mehr oder weniger in einer zufälligen Farbe (nur wenn gültig); Spielen mit 35 % eine zufällige erlaubte Karte; Rückgabe zufällig. Seed `hash32(s.seed, s.round, s.actionCount, seat, 0x1ee8)`.
- [ ] Tests: 30 Partien (3–5 Personen) ohne ungültigen Zug; gleiche Lage → gleicher Zug; weicht in 20–70 % der Vorhersagen von Mittel ab.
- [ ] Commit.

### Task 3: Experte (Extreme)
**Files:** Create `src/ai/xexperte.js`; Modify `src/xbot.js` (Export `wantsFor(s, seat, hand)` → `{ want, cost }`, `MAGICIAN_COST`, `xMittelAction = xBotAction`); Test `tests/xlevels.test.js`
**Produces:** `xExperteAction(s, seat)`:
- Vorhersage: Kandidaten = Mittel-Vorhersage, je Farbe ±1 (bei leerem Vorrat über Nehmen, nur wenn erlaubt), Magier (wenn frei), nichts. Je Welt sagen spätere Spieler wie Mittel auf ihrer gezogenen Hand voraus (Vorrat wird verbraucht, Magier nach Mittel-Regel). Dann ganze Runde simulieren; Minimum der mittleren eigenen Strafpunkte.
- Spielen und Rückgabe: jede Möglichkeit in denselben Welten simulieren; Minimum.
- Welten: `clamp(floor(BUDGET / (C · R)), 8, 40)` mit `BUDGET_PLAY = 9000`, `BUDGET_PREDICT = 8000`; Gleichstand → Mittel.
- [ ] Tests: 12 Partien (3–5 Personen, je ein Experte) ohne ungültigen Zug; gleiche Lage → gleicher Zug; Entscheidung unabhängig von fremden Händen; Zeit in Node: 95 % unter 60 ms, keine über 250 ms.
- [ ] Commit.

### Task 4: Schwer (Extreme)
**Files:** Create `src/ai/xschwer.js`; Test `tests/xlevels.test.js`
**Produces:** `xSchwerAction(s, seat)`: Vorhersage per Simulation mit höchstens 8 Welten (dieselbe Funktion wie Experte); Spielen nach Messung (Task 5): Mittel-Spielweise oder Simulation mit höchstens 6 Welten.
- [ ] Tests: 20 Partien ohne ungültigen Zug; unabhängig von fremden Händen; gleiche Lage → gleicher Zug.
- [ ] Commit.

### Task 5: Verteilung, Version, Staffelung
**Files:** Modify `src/game.js`, `src/engine.js` (Version), `tools/levels.mjs` (`--extreme`); Test `tests/levels.test.js`, `tests/game.test.js`, `tests/engine.test.js`
**Produces:** `game.botAction` für Extreme nach Stufe; `ENGINE_VERSION = 'zst-2.3.0'`, `REPLAYABLE` + `zst-2.3.0`.
- [ ] Tests: Verteilung je Stufe bei Extreme (Computer und Vertretung); Staffelung klein mit festen Seeds: Mittel besser als Leicht, Experte besser als Mittel (weniger Strafpunkte).
- [ ] Turnier `node tools/levels.mjs 120 0 --extreme` (4 Personen, alle Stufen, Rotationen): erwartet Leicht > Mittel > Schwer > Experte (Strafpunkte), jede Differenz > 2 Standardfehler. Sonst nachstellen. Ergebnis ins Ledger.
- [ ] Commit.

### Task 6: Oberfläche ohne „vorerst“, Prüfung im Browser
**Files:** Modify `src/ui/levelview.js`, `src/ui/settings.js`, `src/ui/table.js`, `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md`; Test `tests/levelview.test.js`, `tests/config.test.js`
- Hinweis „Bei Wizard Extreme spielen vorerst alle Stufen wie Mittel.“ entfällt überall; am Tisch steht auch bei Extreme die Stufe im Band.
- [ ] Tests: Auswahlblatt und Regeln enthalten bei Extreme kein „vorerst“.
- [ ] Playwright: Extreme-Raum mit Experte und Leicht, eine Runde; Bänder zeigen die Stufen; keine Konsolenfehler. Drosselung 4×: Experte-Zeiten (Vorhersage, Karte) messen, erwartet 95 % unter 150 ms.
- [ ] Commit.

## Abschluss
- `npm test` grün; `node tools/stamp.mjs`; Merge nach `main`, Push; Live-Prüfung.
