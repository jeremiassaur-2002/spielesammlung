# Paket 8: Ultra-Computer, Tipps, zurück zum Tisch – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine fünfte Computer-Stufe „Ultra“ (fair, bis 3 s, Wizard und Extreme), Tipps im Warteraum und Menü, und
die automatische Rückkehr zum Tisch, wenn man frisch am Zug ist.

**Architecture:** Ultra ist ein Generator (`ultraGen`, `xUltraGen`), der in Stücken rechnet; `src/ai/think.js`
lässt ihn mit Frist laufen (im Web Worker `src/ai/worker.js` oder in Stücken im Vordergrund). `room.driveBots`
holt Ultra-Züge asynchron und veröffentlicht sie nach der längeren aus Bedenkzeit und Rechenzeit. Tipps sind ein
reines Modul (`src/tips.js`), die Oberfläche zeigt sie im Warteraum und als Blatt. `openSheet` merkt sich, ob ein
Blatt vom Spiel kommt (bleibt offen) oder vom Spieler (schließt bei frischem Zug über `table.notifyTurn`).

**Tech Stack:** Vanilla ES-Module, node:test, Playwright für Browser-Prüfungen.

**Spec:** `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md`, Abschnitt „Paket 8“.

## Global Constraints

- Fair: Ultra liest nie fremde Hände, den verdeckten Stapel oder geheime Ansagen (nur `knowledge`/`xKnowledge`,
  `publicBids`, öffentliches Protokoll).
- Denkzeit: höchstens 3 s je Zug im Spiel (harte Frist), im Test ohne Frist und deterministisch.
- Fester Rechenumfang für Ultra so gewählt, dass ein Zug in Node (Desktop) höchstens etwa 600 ms braucht
  (Handy ≈ 4–5× langsamer, bleibt unter 3 s).
- Eingebaut wird nur, was im Doppel-Duell (`tools/duel.mjs`) messbar hilft; Messwerte kommen in den Bericht.
- Tipps in eigenen Worten (keine Zitate), deutsch, Du-Form, je höchstens 2 kurze Sätze.
- Kein Bruch alter Partien: ENGINE_VERSION bleibt, Stufe `ultra` ist nur ein neuer Wert in `players[i].lvl` und
  `opts.standIn`; ältere Geräte sehen unbekannte Stufen als `mittel` (bestehendes `normalizeLevel`).

## Review Focus

- Ultra-Zug kommt an, nachdem sich der Zustand geändert hat (Spieler übernimmt, Runde vorbei): Zug wird verworfen,
  kein doppelter oder falscher Zug.
- Kein Web Worker (claude.ai-Fassung, alte Browser, Node-Tests): Ultra spielt trotzdem, in Stücken im Vordergrund.
- Frist läuft ab, bevor eine einzige Verteilung gerechnet ist: trotzdem ein gültiger Zug (Experte-Zug als Rückfall).
- Blatt wird geschlossen, während man darin tippt (Reaktionstext): Entwurf bleibt erhalten.
- Tipps für eine Regel-Kombination ohne passende Spezialtipps: immer noch mindestens die allgemeinen Tipps.

---

### Task 1: Stufe „Ultra“ in Stufenliste, Oberfläche und Verteilung

**Files:**
- Modify: `src/levels.js`, `src/game.js`, `src/ui/settings.js` (Vertretung `seg five`), `styles.css`
- Test: `tests/levels.test.js` (bestehend erweitern), `tests/config.test.js`

**Interfaces:**
- Produces: `LEVELS = ['leicht','mittel','schwer','experte','ultra']`, `LEVEL_NAMES.ultra = 'Ultra'`,
  `LEVEL_HINTS.ultra`; `botAction(s, seat)` ruft für `ultra` synchron `ultraAction` / `xUltraAction` (Tests, Rückfall).

- [ ] Test: `normalizeLevel('ultra') === 'ultra'`, `levelOf` für Computer mit `lvl:'ultra'`, Vertretung `ultra`
  übersteht `normalizeCfg`; Formular zeigt fünf Vertretungs-Knöpfe. RED, dann umsetzen, GREEN.
- [ ] Commit.

### Task 2: Ultra für Wizard

**Files:**
- Create: `src/ai/ultra.js`; Modify: `src/ai/experte.js` (Hilfen exportieren)
- Test: `tests/ultra.test.js`

**Interfaces:**
- Produces: `ULTRA` (Optionen), `ultraGen(s, seat, o = ULTRA, ctx)` (Generator, `ctx.timeUp()`),
  `ultraAction(s, seat, o = ULTRA)`.

- [ ] Tests: gültiger Zug in jeder Phase (Ansage, Karte, Elster, Dirigent); fair (fremde Hände tauschen → gleicher
  Zug, auch mit gewichteten Verteilungen); deterministisch; `timeUp` sofort → gültiger Zug.
- [ ] Messen (Doppel-Duell, Ruling mit Zahlen): Gewichtung nach Ansagen an/aus, Rechenumfang; behalten, was hilft.
- [ ] Commit.

### Task 3: Ultra für Wizard Extreme

**Files:**
- Create: `src/ai/xultra.js`; Modify: `src/ai/xexperte.js` (Hilfen exportieren)
- Test: `tests/xultra.test.js`

**Interfaces:**
- Produces: `X_ULTRA`, `xUltraGen(s, seat, o, ctx)`, `xUltraAction(s, seat, o)`.

- [ ] Tests wie Task 2 (Vorhersage, Karte, Rückgabe; fair; deterministisch; Frist).
- [ ] Messen (Doppel-Duell `--extreme`), behalten, was hilft. Commit.

### Task 4: Rechnen im Hintergrund

**Files:**
- Create: `src/ai/think.js`, `src/ai/worker.js`; Modify: `src/room.js`, `tools/stamp.mjs` falls nötig
- Test: `tests/think.test.js`, `tests/room.test.js` (Ultra-Computer spielt eine Partie zu Ende)

**Interfaces:**
- Produces: `thinkGen(gen, { deadline, sliceMs })` → Promise des Zugs (Stücke per `setTimeout(0)`),
  `isSlow(s, seat)` (Platz spielt Ultra), `room.botDelay` gilt als Mindestwartezeit.

- [ ] Tests: `thinkGen` liefert dasselbe Ergebnis wie der synchrone Lauf; Frist 0 → gültiger Zug; Raum mit zwei
  Ultra-Computern spielt eine Partie ohne Fehler zu Ende, Zug nach Zustandswechsel wird verworfen.
- [ ] Commit.

### Task 5: Tipps

**Files:**
- Create: `src/tips.js`; Modify: `index.html` (Tipp-Kasten im Warteraum), `src/ui/app.js` (Kasten, Menüpunkt,
  Blatt), `styles.css`
- Test: `tests/tips.test.js`

**Interfaces:**
- Produces: `TIPS` (Liste `{ id, text, when(cfg) }`), `tipsFor(cfg)` → Texte, `tipsSheetHTML(text, i, total)`.

- [ ] Tests: Extreme bekommt keine Wizard-Sonderkarten-Tipps; 30 Jahre ohne Hauskarten bekommt Tipps zu Drache,
  Bombe …, aber keine zu Hauskarten; Klassik mit freier Ansage bekommt keinen ±1-Tipp; jede Kombination hat
  mindestens 6 Tipps; kein Tipp länger als 220 Zeichen.
- [ ] Commit.

### Task 6: Zurück zum Tisch

**Files:**
- Modify: `src/ui/app.js` (`openSheet(..., { keep })`, `returnToTable()`, Reaktions-Entwurf), `src/ui/table.js`
  (`notifyTurn` ruft `ui.returnToTable()`)
- Test: Browser-Prüfung (Punkteblock offen, Zug kommt → Blatt zu; Rundenabschluss bleibt; Entwurf bleibt)

- [ ] Umsetzen, im Browser prüfen. Commit.

### Task 7: Ausliefern

- [ ] Browser: zwei Handys, Ultra-Computer in Wizard und Extreme (Zeiten messen, Tisch bleibt bedienbar), Tipps,
  Rückkehr zum Tisch; claude.ai-Fassung ohne Worker.
- [ ] `npm test`, Selbst-Review, stamp, main vorspulen, pushen, Solo-Fassung bauen, Artefakt aktualisieren.
