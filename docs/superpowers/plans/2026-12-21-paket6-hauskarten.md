# Paket 6: Hauskarten, Trainer-Tipp, Statistik – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sechs zuschaltbare Hauskarten (Eisblock, Kobold, Schatztruhe, Elster, Schwur, Dirigent) mit Regeln, Computer-Spiel und Bildern in allen Designs; Trainer-Tipp per Spielleiter; Statistik aus dem Archiv.

**Architecture:** Hauskarten sind Sonderkarten mit eigener Wirkung (`eff.fx`). `trickWinner` kennt Eisblock/Kobold; `resolveTrick` kennt Schatztruhe, Elster, Dirigent, Schwur; zwei neue Phasen `elster` und `dirigent`. Die Simulation (`src/ai/sim.js`) spiegelt dieselben Regeln. Trainer-Tipp: reines Modul `src/ui/tip.js` über `experteAction`/`xExperteAction`. Statistik: reines Modul `src/stats.js`.

**Tech Stack:** Vanilla JS, `node --test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md` (Abschnitt „Paket 6“)

## Global Constraints
- Kartennamen und Werte genau: Eisblock (Narr-Wirkung), Kobold 6½ (val 26, Farbe wählbar), Schatztruhe 11⅞ (val 47.5, Farbe wählbar, Stich doppelt), Elster, Schwur, Dirigent (Narr-Wirkung).
- IDs `EIS, KOB, SCH, ELS, SWR, DIR`; Reihenfolge im Stapel fest. `cfg.house` ⊆ diese IDs, nur Wizard, Variante normal/hellsehen.
- Kobold-Stich: Zauberer/Drache/Fee wie immer; sonst niedrigster Trumpf, sonst niedrigste ausgespielte Farbe; Eisblock hebt Trumpf auf.
- Elster: Ausspielen bleibt beim Karten-Gewinner. Dirigent nicht nach dem letzten Stich. Schwur verdoppelt nur Ansage-Punkte.
- Trainer-Tipp zeigt nur den Vorschlag, nie fremde Information.
- Neue Engine-Version `zst-2.4.0`; ältere Archiv-Partien bleiben nachspielbar.
- Ohne Hauskarten verhält sich alles wie bisher (bestehende Tests bleiben grün, Mittel unverändert).
- Deutsch, Handy zuerst; eigene Motive; keine Subagenten.

## Review Focus
1. Elster mit Schatztruhe (zwei Stiche wechseln), mit Bombe (nichts zu nehmen), mit Wolke (gilt für den Nehmenden). → Task 2.
2. Kobold mit Trumpf, ohne Trumpf, mit Eisblock, mit Zauberer; Vampir als Kopie von Kobold/Schatztruhe/Elster. → Task 2.
3. Dirigent im letzten Stich (keine Wahl) und nach Bombe. → Task 2.
4. Computer aller Stufen in langen Partien mit allen Hauskarten ohne ungültigen Zug. → Task 3.
5. Trainer-Tipp nur für berechtigte Spieler; Tipp verrät nichts Verdecktes. → Task 6.

---

### Task 1: Karten, Einstellungen, Version
**Files:** `src/cards.js`, `src/config.js`, `src/engine.js`, `src/game.js`; Tests `tests/config.test.js`, `tests/engine.test.js`, `tests/game.test.js`
**Produces:** `HOUSE = ['EIS','KOB','SCH','ELS','SWR','DIR']`, `SPECIAL_NAMES` für alle sechs, `cardInfo` erkennt sie (`type` = id klein), `deckFor(edition, house = [])`; `DEFAULT_CFG.house = []`, `DEFAULT_CFG.trainer = { mode:'off', ids:[] }`; `normalizeCfg` (gültige Hauskarten in fester Reihenfolge, leer bei Extreme/Einfarbig/Maximus; trainer mode off|all|some, ids ≤ 6 Strings); `cfgChips` „Hauskarten: …“, „Trainer-Tipp: für alle | für N“; Stapel der Engine nutzt `opts.house`; `ENGINE_VERSION 'zst-2.4.0'`, `REPLAYABLE` erweitert.
- [ ] Tests: Normalisierung (Reihenfolge, Unbekanntes raus, Extreme/Einfarbig/Maximus leer); Stapel 69+k Karten, alle verschieden; Spiel mit Hauskarten teilt sie aus (`countCards` = 69+k); Chips; Version.

### Task 2: Regeln der Hauskarten in der Engine
**Files:** `src/engine.js`; Test `tests/house.test.js`
**Produces:** `effOf`: EIS/ELS/SWR/DIR → `{k:'narr', fx}`; KOB → `{k:'num', suit, val:26, fx:'kob'}`; SCH → `{k:'num', suit, val:47.5, fx:'sch'}`. `copyNeed` KOB/SCH → 'suit'. `trumpRule` wie Spezifikation. `trickWinner` mit Eisblock/Kobold. `resolveTrick`: Zahl 2 bei Schatztruhe; Elster-Phase `{ phase:'elster', seat, from, count }`, Aktion `{t:'elster', seat, take}`; Dirigent-Phase `{ phase:'dirigent', seat, lead:[…] }`, Aktion `{t:'dirigent', seat, lead}`; `s.oath[]` (Schwur), `scoreRound` verdoppelt; Ereignisse `trick` (+`double`, `eis`, `kob`), `elster`, `dirigent`, `oath`; `history[].oath`.
- [ ] Tests je Karte mit festen Händen (setupRound): Eisblock schlägt Trumpf aus; Kobold mit/ohne Trumpf, mit Eisblock, gegen Zauberer; Schatztruhe zählt 2, mit Bombe 0; Elster nehmen/lassen, Ausspielen beim Gewinner, mit Schatztruhe 2 Stiche, Wolke beim Nehmenden, Bombe → keine Elster-Phase, Elster selbst Gewinner → keine Phase; Dirigent wählt Ausspieler, nach Bombe auch, im letzten Stich nicht; Schwur +/−; Vampir kopiert Kobold/Elster; Trumpfkarte Eisblock → kein Trumpf, Kobold → Geber wählt; zufällige Partien mit allen Hauskarten über `anyAction` laufen durch.

### Task 3: Computer spielen Hauskarten
**Files:** `src/bot.js`, `src/ai/sim.js`, `src/ai/know.js`, `src/ai/experte.js`, `src/ai/schwer.js`; Tests `tests/bot.test.js`, `tests/sim.test.js`, `tests/levels.test.js`
**Produces:** Mittel: Schätzwerte (Schatztruhe doppelt, Elster als halber Stich), Phasen `elster` (nehmen, wenn noch Stiche fehlen) und `dirigent` (sich selbst, wenn noch Stiche fehlen, sonst den Gewinner); `sim.winnerOf`/`needOf`/`simulate` mit Eisblock, Kobold, Schatztruhe, Elster, Dirigent, Schwur (`simulate` liefert auch `oath`); Experte entscheidet Elster/Dirigent per Simulation; `knowledge` kennt Hauskarten im Stapel.
- [ ] Tests: `winnerOf` = `trickWinner` in 20 000 Zufallsstichen inkl. Hauskarten; Simulationsspur mit echten Händen in der Engine gültig (mit Hauskarten); Langlauf 40 Partien gemischter Stufen mit allen Hauskarten; Wissens-Invariante mit Hauskarten.

### Task 4: Bilder der Hauskarten in allen Designs
**Files:** `src/ui/skins/common.js` (+ Motive, Namen, Eckzeichen), alle sieben Designs; Test `tests/skins.test.js`
- [ ] Tests: jede Hauskarte rendert in jedem Design ein gültiges SVG mit Namen; Kontaktbogen ansehen.

### Task 5: Oberfläche der Hauskarten
**Files:** `src/ui/settings.js`, `src/ui/table.js`, `src/ui/app.js`; Test `tests/config.test.js`
- Regeln einstellen: Abschnitt „Hauskarten“ (sechs Schalter mit Kurzregel), Regeltexte, Karteninfo; Tisch: Farbwahl Kobold/Schatztruhe, Wirkungs-Etikett („als Rot“), Elster-/Dirigent-Panel, Statuszeilen, Hinweise; Rundenübersicht zeigt „Schwur ×2“.
- [ ] Tests: Formular zeigt „Hauskarten“ nur bei Wizard normal/hellsehen; `applyCfgInput(c,'house','KOB')` schaltet um; `specialText` für alle sechs.

### Task 6: Trainer-Tipp
**Files:** Create `src/ui/tip.js`; Modify `src/ui/settings.js`, `src/ui/app.js`, `src/ui/table.js`, `styles.css`, `index.html`; Test `tests/tip.test.js`, `tests/config.test.js`
**Produces:** `tipAllowed(cfg, deviceId)`, `tipFor(st, seat)` → `{ text, card?, bid?, … }` aus `experteAction`/`xExperteAction`; Einstellungen „Trainer-Tipp“ (Aus | Für alle | Für einzelne + Namen der Menschen im Raum).
- [ ] Tests: erlaubt/nicht erlaubt je Modus; Texte für Ansage, Karte (mit Farbe), Trumpf, Elster, Dirigent, Wolke, Extreme-Vorhersage/Karte/Rückgabe; Tipp unabhängig von fremden Händen.

### Task 7: Statistik
**Files:** Create `src/stats.js`; Modify `src/ui/app.js`, `index.html`, `styles.css`; Test `tests/stats.test.js`
**Produces:** `computeStats(archive, myId)` → `{ wizard: rows[], extreme: rows[] }` (Zeile: key, name, me, bot, lvl, games, wins, rounds, hits, over, under, points, best / penalty, magician); Blatt „Statistik“ von der Startseite.
- [ ] Tests mit erzeugten Archiv-Einträgen: Zahlen stimmen, Computer nach Stufe zusammengefasst, „Du“ zuerst.

### Task 8: Prüfen im Browser, ausliefern
- [ ] Playwright: Raum mit allen Hauskarten und Trainer-Tipp, 3 Runden (Tipp-Knopf, Panels), Statistik-Blatt; Kontaktbogen der Karten; keine Konsolenfehler.
- [ ] `npm test`, Stempel, Merge nach `main`, Push; Fassung auf claude.ai neu bauen.
