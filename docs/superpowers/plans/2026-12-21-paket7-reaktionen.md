# Paket 7: Reaktionen und Rangliste – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Spieler schicken Emojis und kurze Texte, die bei allen als Sprechblase erscheinen (pro Gerät abschaltbar); am Spielende eine ausführliche Rangliste mit Auszeichnungen.

**Architecture:** Reines Modul `src/say.js` (Reinigen, Begrenzen, Emoji-Liste); `RoomClient.say()` sendet `{k:'say'}` über den Raum-Kanal (nicht im Spielprotokoll), `handle` prüft und meldet `say`. Oberfläche: Knopf in der Kopfleiste, Blatt mit Emojis/Text/Verlauf, Sprechblasen-Ebene über dem Tisch. Reines Modul `src/ranking.js` für Plätze, Werte und Auszeichnungen.

**Tech Stack:** Vanilla JS, `node --test`, aedes (lokaler Broker in Tests), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-zauberstich-2-design.md` (Abschnitt „Paket 7“)

## Global Constraints
- Text höchstens 80 Zeichen, Steuer-/Richtungszeichen raus, nie als HTML einsetzen.
- Absender höchstens 1 Nachricht je 1,2 s; Empfang höchstens 6 je 10 s pro Absender.
- Nur Spieler mit Platz in der laufenden Partie; andere Partie-ID oder fremdes Gerät → verwerfen.
- Aus (pro Gerät, Standard an): kein Knopf, keine Blasen, kein Senden. Ohne Server: keine Reaktionen.
- Computer reagieren nicht.
- Rangliste: gleicher Stand = gleicher Platz (1, 1, 3); Wizard mehr Punkte besser, Extreme weniger.

## Review Focus
1. Spam/Flut: viele Nachrichten in kurzer Zeit → begrenzt, Tisch bleibt bedienbar. → Task 1.
2. Böswilliger Text (HTML, sehr lang, Richtungszeichen) → harmlos angezeigt. → Task 1/3.
3. Mehrere Broker liefern dieselbe Nachricht doppelt → nur eine Blase. → Task 2.
4. Gleichstand in Rangliste und Auszeichnungen. → Task 4.
5. Extreme-Partie im Archiv → Rangliste mit Strafpunkten. → Task 4.

---

### Task 1: `src/say.js`
**Produces:** `EMOJIS` (16), `cleanSay(txt) → string|null`, `class SayLimiter { constructor(max, windowMs); allow(id, now) → bool }`, `SEND_GAP_MS = 1200`.
- [ ] Tests: Reinigung (trim, Leerraum zusammenfassen, Steuer-/Richtungszeichen weg, 80 Zeichen nach Code-Punkten, leer → null, Nicht-Text → null); Begrenzer (6 je 10 s, je Absender getrennt, Fenster rollt).

### Task 2: Raum
**Files:** `src/room.js`; Test `tests/room.test.js`
**Produces:** `room.say(txt) → true|'wait'|false`, Ereignis `say` `{ id, seat, txt, mine }`.
- [ ] Test mit lokalem Broker: A schickt „😂“ und einen Text → B bekommt je genau ein `say` mit Platz von A; A bekommt `mine`; vor dem Start und ohne Platz `false`; zweite Nachricht innerhalb 1,2 s → `'wait'`; Nachricht mit fremder Partie-ID wird verworfen.

### Task 3: Oberfläche Reaktionen
**Files:** `index.html`, `src/ui/app.js`, `src/ui/table.js`, `styles.css`; Test `tests/say.test.js` (HTML-Bausteine)
- [ ] `sayFormHTML(log, names)` (Emojis, Textfeld, Verlauf, Ausschalten), Blasen-Ebene, Menüpunkt „Reaktionen: an/aus“, Speicher `say` pro Profil; Knopf nur mit Platz, Server und „an“.

### Task 4: Rangliste
**Files:** Create `src/ranking.js`; Modify `src/ui/app.js` (Spielende, Archiv), `styles.css`; Test `tests/ranking.test.js`
**Produces:** `ranking({ kind, names, history, totals }) → { rows, awards }`, `rankingHTML(r, me)`.
- [ ] Tests: Plätze mit Gleichstand, Werte je Spieler (Wizard/Extreme), Auszeichnungen inkl. Gleichstand und Schwellen, HTML mit „du“.

### Task 5: Prüfen und ausliefern
- [ ] Playwright: zwei Handys, Emoji + Text + Flut, Ausschalten beim einen, Rangliste am Ende (kurze Partie), keine Konsolenfehler; `npm test`; Stempel; `main` pushen; Fassung auf claude.ai neu bauen.
