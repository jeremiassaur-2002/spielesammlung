# Paket 3: Looks – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tisch-Look „Magisch bei Kerzenlicht“ und sieben Karten-Designs, pro Spieler unter Menü → „Aussehen“ wählbar; „Passend zur Ausgabe“ wählt automatisch (Klassik → Klassik, 20 → Porzellan, 25 → Silber, 30 → Perlmutt, Extreme → Obsidian).

**Architecture:** Ein Design („Skin“) ist ein Modul unter `src/ui/skins/` mit gemeinsamen Bausteinen aus `skins/common.js` (Bildanordnung 1–10, große Karten 11–15, Eckzeichen, Farbsymbole inkl. Lila für Extreme, Sonderkarten-Motive mit umfärbbaren Teilen, Namensband). `cardart.js` behält seine Schnittstelle (`cardSVG(id)`, `backSVG()`), rendert mit dem aktuellen Skin, speichert Ergebnisse zwischen und hängt die gemeinsamen Verläufe/Muster je Skin einmal als verstecktes `<svg>` ins Dokument (IDs mit Skin-Kürzel). Der Tisch-Look ist eine Klasse am `<body>` mit CSS-Variablen; Funken und Leuchten erzeugt `table.js` nur im Kerzenlicht.

**Tech Stack:** SVG als Text, CSS, Node-Tests, Playwright-Kontaktbögen zur Sichtprüfung.

**Spec:** `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md` (Ziel 10, Abschnitt „Looks“)

## Global Constraints
- Eigene Motive, keine Nachbildung von Amigo-Grafiken oder -Logos.
- Eckzeichen in allen Designs groß und lesbar (Wert ≥ 20 Einheiten bei 100×140); Farben zusätzlich an der Form erkennbar.
- Keine Filter je Karte (Leistung): Verläufe/Muster nur über gemeinsame Defs.
- Auswahl wird lokal gespeichert (`look = { table, cards }`), Standard `{ table: 'holz', cards: 'auto' }`.
- `prefers-reduced-motion`: kein Flackern, keine Funken.

## Design-Notizen (Token je Design)
- **Klassik:** Papier #fdf9ee/#efe6cf, Rand #cfc3a6, Farben Blau #2b5da8, Rot #b8322a, Grün #2e7d4f, Gelb #c98f12, Lila #6b3fa0; Bilder wie Spielkarten.
- **Porzellan (20):** Glasur #fbfcff/#e9eef7, Kobalt #1d4f9c für Rahmen, Ranken und Sonderkarten (einfarbig gemalt), Bilder in Farbe mit Glanzpunkt; Rückseite Kachelmuster.
- **Silber (25):** Satin #f4f6f8/#d9dee5, Metallverlauf #ffffff/#9aa3ad/#eef1f4/#737c88, Bilder als Emaille mit Silberfassung; Sonderkarten Nachtblau #1b2a4a mit Silbermotiv; Rückseite Guilloché auf Nachtblau.
- **Perlmutt (30):** Perlglanz #fbf7f2 mit Rosa #f6e3ee und Türkis #e2f1f2, Roségold #f3d3c0/#b9826b, Bilder als facettierte Steine; Rückseite Petrol #0f3b40 mit Perlen.
- **Obsidian (Extreme):** Glas #17181c/#0b0c0f, leuchtende Farben Blau #4da3ff, Rot #ff5d5d, Grün #3ddc97, Gelb #ffcc4d, Lila #b38bff, Zahlen weiß; Rückseite schwarzer Stern.
- **Figuren:** Altpapier #f3ead6, Tusche #2a2118, Wappentier je Farbe (Blau Fisch, Rot Salamander, Grün Hirsch, Gelb Löwe, Lila Eule), Sonderkarten als Szenen im Scherenschnitt mit farbigem Himmel.
- **Edeldruck:** Baumwollpapier #faf5e8 mit Faserstruktur, Goldfolie #f7e7a1/#c9a227/#8c6d1f, tiefe Druckfarben, Sonderkarten mit Goldmotiv auf farbigem Medaillon; Rückseite Bordeaux mit Gold-Damast.
- **Kerzenlicht-Tisch:** Samt #2a1638/#120a1c, Ebenholz #1a1009, Kerzenschein #ffb35c, Messing #e0b050; Lichtkegel flackern leicht, Vignette.

## Review Focus
1. Kleine Karten (Hand ~60 px, Stich ~45 px): Wert und Farbe sofort erkennbar in jedem Design.
2. Gleiche IDs aus verschiedenen Designs im selben Dokument (Wechsel im Spiel): keine falschen Verläufe.
3. Wechsel des Designs während einer Partie: alle sichtbaren Karten werden neu gezeichnet.
4. Dunkle Designs (Obsidian) auf dunklem Tisch (Kerzenlicht): Karten heben sich ab.
5. Leistung: 60+ Karten im DOM (Maximus-Hand + Tisch) ohne Ruckeln.

---

### Task 1: Skin-System + Klassik (mit Bildern 1–10)
**Files:** Create `src/ui/skins/common.js`, `src/ui/skins/klassik.js`, `tests/skins.test.js`, `tools-cards.html` (Kontaktbogen, nicht im Repo); Modify `src/ui/cardart.js`
**Produces:** `SKIN_IDS`, `setSkin(id)`, `getSkin()`, `resolveSkin(choice, cfg)`, `cardSVG(id, skinId?)`, `backSVG(skinId?)`, `skinDefsHTML(skinId)`.
- [ ] Tests: jede Karte aller Ausgaben + Rückseite rendert für jeden registrierten Skin ohne `undefined`/`NaN`; jede `url(#…)` verweist auf eine ID aus den Defs des Skins; IDs eines Skins tragen sein Kürzel; `resolveSkin('auto', {edition:'j25'}) === 'silber'`.
- [ ] Kontaktbogen ansehen, nachbessern, Commit.

### Task 2: Porzellan, Silber, Perlmutt
### Task 3: Obsidian, Edeldruck
### Task 4: Figuren (Wappentiere und Sonderkarten-Szenen)
Je Task: Skin-Modul, in Tests registriert, Kontaktbogen groß und klein ansehen, nachbessern, Commit.

### Task 5: Tisch „Magisch bei Kerzenlicht“
**Files:** Modify `styles.css`, `src/ui/table.js`, `index.html`
- [ ] `body.theme-kerze`: Samt, Ebenholz, Lichtkegel (CSS-Animation), Vignette, Platz-Felder warm; Sonderkarten beim Ausspielen mit Leuchten; Funken bei Zauberer/Drache (DOM-Partikel, nur ohne reduzierte Bewegung).
- [ ] Screenshots Hoch/Quer, Commit.

### Task 6: Menü „Aussehen“
**Files:** Modify `src/ui/app.js`, `styles.css`
- [ ] Blatt mit Tisch (2) und Karten (8 inkl. „Passend zur Ausgabe“) mit Vorschau-Karten; Speichern in `look`; sofort neu zeichnen (Tisch, Hand, Warteraum-Fächer); Auto folgt der Ausgabe der laufenden Partie bzw. des Warteraums.
- [ ] Commit.

### Task 7: Prüfen und ausliefern
- [ ] `npm test`; Kontaktbögen aller Designs; Partie mit Designwechsel; Kerzenlicht Hoch/Quer; Stempel, Merge, Push, live prüfen.
