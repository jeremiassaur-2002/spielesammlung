# Paket 4: Wizard Extreme – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wizard Extreme als zweites Spiel: Spielleiter wählt „Wizard Extreme“, 3–5 Personen spielen mit Chips statt Ansagen, Strafpunkte, Computer-Spieler, Zugzeit, Archiv.

**Architecture:** Eigenes reines Regelmodul `src/extreme.js` mit derselben Schnittstelle wie `src/engine.js` (`createGame`, `legal`, `slotFor`, `applyAction`, Ereignisse, `history`). `src/game.js` verteilt nach Spielart (`s.kind === 'extreme'`) und wird von Raum, Archiv und Tisch benutzt. Computer: `src/xbot.js`. Oberfläche: HTML-Bausteine in `src/ui/xview.js`, kleine Weichen in `table.js`/`app.js`/`settings.js`.

**Tech Stack:** Vanilla JS (ES-Module), `node --test`, Playwright mit lokalem Broker.

**Spec:** `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md` (Abschnitte „Spielaufbau im Warteraum“, „Regeln Wizard Extreme“, „Zugzeit“, „Spieltisch“ → Extreme, „Computer-Spieler“)

## Global Constraints
- Extreme nur mit 3–5 Personen; Farben Gelb `y`, Blau `b`, Lila `p`, Grün `g`, Rot `r` (Rot immer Trumpf); Werte 1…K mit K = 9 / 12 / 15 bei 3 / 4 / 5 Personen; jeder bekommt 15 Karten.
- Runden: 3 → 6, 4 → 4, 5 → 5; „Lange Partie“ (nur 4–5 Personen) verdoppelt: 8 / 10, ab der zweiten Hälfte Magier-Grundwert 5.
- Vorrat je Runde: Rot 5, Gelb/Blau/Lila/Grün je 3, Weiß 4, Schwarz 6.
- Wertung: Farbchip 2, Schwarz 3, Weiß 4; Magier: Grundwert (4 oder 5) minus schwarze Chips der anderen, mindestens 0. Wenigste Strafpunkte gewinnt, Gleichstand: alle gewinnen.
- Zugzeit im Modus Punktabzug: bei Extreme Strafpunkte, Standard 2 je Verstoß (Bereich 1…10).
- Wizard-Regeln bleiben unverändert; Archiv-Partien der Version `zst-2.0.0` lassen sich weiter nachspielen. Neue Engine-Version `zst-2.1.0` (alte Geräte bekommen den Versionshinweis).
- Eigene Festlegung: Ist eine Farbe leer und kein weißer Chip mehr da, ist die Farbe nicht erhältlich.
- Deutsch, Handy zuerst; keine Subagenten.

## Review Focus
1. Leere Farbe beim Vorhersagen: nehmen nur von Mitspielern, die die Farbe haben; Weiß als Ausgleich; ohne Weiß keine Wahl – die Oberfläche bietet nichts Unmögliches an.
2. Gewinner mit mehreren passenden Chips (ausgespielte Farbe, Rot, Weiß) wählt; Computer und Zeitablauf wählen gültig; der Magier gibt nie etwas zurück.
3. Schwarzer Vorrat leer (6 pro Runde): dann passiert nichts, kein Absturz.
4. Altes Gerät (2.0.0) im Extreme-Raum: Versionshinweis sperrt den Start; Archiv-Partien von 2.0.0 bleiben nachspielbar.
5. 5 Personen: 15 Handkarten, Werte bis 15 in allen Designs; „weniger ist besser“ überall (Siegerliste, Archiv-Sieger, Punkteblock).

---

### Task 1: Karten und Einstellungen
**Files:** Modify `src/cards.js`, `src/config.js`, `src/ui/settings.js`; Test `tests/config.test.js`, `tests/skins.test.js`
**Produces:**
- `X_SUITS = ['y','b','p','g','r']`, `SUIT_NAMES.p = 'Lila'`, `xMaxValue(n)` (9/12/15), `xDeck(n)` (Kartenliste), `cardInfo('p12')` → `{ type:'num', suit:'p', value:12 }`.
- `DEFAULT_CFG` + `game:'wizard'|'extreme'`, `xLong:false`, `xBase:4`; `normalizeCfg` (Extreme: Strafpunkte 1…10, Standard 2; `xLong` nur ab 4 Personen, wenn `n` bekannt); `numRoundsFor` für Extreme; `cfgProblems` (Extreme nur 3–5); `cfgChips` für Extreme.
- `cfgFormHTML`/`applyCfgInput`: Abschnitt „Spiel“ (Wizard | Wizard Extreme); bei Extreme statt Ausgabe/Ansagen/Variante/Wolke: „Länge“ (Standard | Lang, Hinweis „nur 4–5 Personen“) und „Schwarzer Magier“ (4 | 5); Strafpunkte-Stepper ±1. Spielwechsel setzt `timer.pen` auf den Standard der Spielart.
- [ ] Tests: `xDeck(3/4/5).length` = 45/60/75, alle verschieden; `normalizeCfg({game:'extreme'})` → `xLong:false, xBase:4, timer.pen:2`; `normalizeCfg({game:'extreme', xLong:true}, 3).xLong === false`; `numRoundsFor` 6/4/5 und lang 8/10; `cfgProblems(extreme, 6)` meldet „nur mit 3 bis 5 Personen“; Formular zeigt bei Extreme kein „Ausgabe“; Skin-Test rendert alle Extreme-Karten (5 Farben × 1…15) in jedem Design.
- [ ] Commit.

### Task 2: Regel-Engine Extreme
**Files:** Create `src/extreme.js`, `tests/extreme.test.js`; Modify `src/engine.js` (`ENGINE_VERSION = 'zst-2.1.0'`)
**Produces:** `createGame`, `legal`, `slotFor`, `applyAction`, `xTrickWinner(plays)`, `returnOptions(chips, led, winCard)`, `SUPPLY`, `CHIP_COLORS`, `chipPoints(chips)`, `baseFor(s)`.
- Zustand: `kind:'extreme'`, `v`, `seed`, `players`, `opts`, `numRounds`, `round`, `dealer`, `phase` (`predict`|`play`|`return`|`over`), `maxValue`, `hands`, `supply`, `chips[]` (`{y,b,p,g,r,w,k}`), `magician` (Platz oder null), `predicted[]`, `turn`, `trick {leader, plays}`, `won[]`, `pending` (Rückgabe-Wahl), `pen[]`, `history`, `scores`, `actionCount`, `events`.
- Aktionen: `{t:'predict', seat, take:{…}, steal:[[farbe, von], …]}` oder `{t:'predict', seat, magician:true}`; `{t:'play', seat, card}`; `{t:'return', seat, chip}`; jeweils optional `late`.
- Ereignisse: `deal`, `predict`, `play`, `trick {plays, winner, led, ret, black, none, choose}`, `return`, `roundEnd`, `gameOver`, `late`.
- Verlaufszeile: `{round, dealer, magician, base, chips, won, pen, penPts, points, totals}`.
- [ ] Tests (je ein `test`): Aufbau 3/4/5 Personen; Vorhersage reihum ab links vom Geber; Magier nur einmal und ohne Chips; Nehmen bei leerer Farbe (Opfer muss haben, bekommt Weiß, ohne Weiß Fehler „nicht mehr erhältlich“, nicht erlaubt solange Vorrat da); Bedienpflicht; Stichgewinner (höchste rote, sonst höchste ausgespielte); Rückgabe automatisch bei einer Möglichkeit, Wahl bei mehreren (`legal.options`), Schwarz ohne passende Chips, nichts bei leerem Schwarz-Vorrat; Gewinner spielt aus; Magier-Inhaber bekommt Schwarz; Rundenwertung inkl. Magier (min 0) und Zeitstrafe; Rundenwechsel (Vorrat zurück, Geber weiter); Spielende mit Gleichstand; Lange Partie: Grundwert 5 ab der zweiten Hälfte; `late`-Prüfung; Determinismus.
- [ ] Commit.

### Task 3: Verteilung nach Spielart und Computer
**Files:** Create `src/game.js`, `src/xbot.js`, `tests/xbot.test.js`, `tests/game.test.js`; Modify `src/room.js`, `src/archive.js`, `src/ui/table.js` (Importe), `tests/archive.test.js`
**Consumes:** Task 2. **Produces:** `game.js`: `createGame`, `legal`, `slotFor`, `applyAction`, `botAction`, `isExtreme`, `ENGINE_VERSION`, `REPLAYABLE`; `xbot.js`: `xBotAction(s, seat)`.
- Computer „Normal“: Vorhersage aus Handstärke je Farbe (hohe Karten, Länge, Rot als Trumpf bei Fehlfarben), Magier nur bei sehr schwacher Hand; Spiel: gewinnen wollen, wenn ein passender Chip offen ist, sonst unter dem Stich bleiben; Rückgabe: Farbe vor Rot vor Weiß.
- [ ] Tests: Dispatch nach `options.game`; 20 Partien je 3/4/5 Computer laufen fehlerfrei durch; Computer schneidet besser ab als „nie Chips nehmen“ (Mittel der Strafpunkte); Archiv: Extreme-Sieger = wenigste Punkte, `tricksOf` für Extreme und für Wizard-Einträge mit `v:'zst-2.0.0'`.
- [ ] Commit.

### Task 4: Oberfläche
**Files:** Create `src/ui/xview.js`, `tests/xview.test.js`; Modify `src/ui/table.js`, `src/ui/app.js`, `src/ui/settings.js` (`rulesHTML`), `styles.css`
- Platz: Chips als farbige Marken (Schwarz/Weiß deutlich), Magier-Figur, Strafpunkte „weniger ist besser“; Mitte: Vorrat (Chips mit Anzahl, Magier, solange frei); Vorhersage-Blatt (− / + je Farbe, bei leerer Farbe Auswahl „von wem“ nur mit Weiß-Vorrat, Magier-Knopf, „Vorhersage abgeben“); Rückgabe-Blatt; Statuszeilen und Hinweise für Vorhersage, Nehmen, Rückgabe, Schwarz; Trumpf-Anzeige „Rot (immer)“; kein Stapel; Rundenübersicht, Punkteblock, Siegerliste aufsteigend; Regeln für Extreme; Karteninfo.
- [ ] Tests (xview): Chips-Markup zählt richtig; Vorhersage-Blatt bietet „+“ nur, wenn Vorrat oder erlaubtes Nehmen; Rückgabe-Blatt zeigt genau `options`.
- [ ] Sichtprüfung: Screenshots 3 und 5 Personen hoch/quer, Kerzenlicht und Holz. Commit.

### Task 5: Prüfen und ausliefern
- [ ] `npm test`; Playwright: Extreme-Raum mit 2 Computern, Vorhersage mit Nehmen, eine Runde bis zur Übersicht; ganze Partie mit Zeitablauf (`?ts=0.1`); Archiv-Eintrag ansehen.
- [ ] Stempel, Merge, Push, live prüfen.
