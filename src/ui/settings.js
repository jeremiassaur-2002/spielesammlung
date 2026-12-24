// Einstellungen (Blatt „Regeln einstellen“) und Regeltexte passend zur Konfiguration.
import { EDITIONS, TIMER_STEPS, normalizeCfg, numRoundsFor } from '../config.js';
import { EDITION_SPECIALS, HOUSE, SPECIAL_NAMES } from '../cards.js';
import { LEVELS, LEVEL_NAMES } from '../levels.js';
import { nameOf } from '../names.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const opt = (k, v, cur, title, sub = '') => `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" data-k="${k}" data-v="${v}" aria-pressed="${String(cur) === String(v)}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
// Schalter für Mehrfachwahl (an/aus).
const tog = (k, v, on, title, sub = '') => `<button type="button" class="${on ? 'on' : ''}" data-k="${k}" data-v="${v}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;

// Kurzregeln der Hauskarten (Schalter in „Regeln einstellen“).
export const HOUSE_SHORT = {
  EIS: 'Wie ein Narr. In diesem Stich zählt kein Trumpf.',
  KOB: '6½, Farbe wählst du. Im Stich gewinnt die niedrigste Karte.',
  SCH: '11⅞, Farbe wählst du. Der Stich zählt doppelt.',
  ELS: 'Wie ein Narr. Du darfst einen fremden Stich nehmen.',
  SWR: 'Wie ein Narr. Wer ihn spielt, bekommt doppelte Punkte.',
  DIR: 'Wie ein Narr. Du bestimmst, wer als Nächstes ausspielt.',
};

function houseHTML(c) {
  if (c.variant !== 'normal' && c.variant !== 'hellsehen') return '';
  return `<section><h4>Hauskarten</h4><p class="hint">Eigene Zusatzkarten, nicht aus der Anleitung. Jede kommt einzeln dazu.</p><div class="opts">${HOUSE.map((id) => tog('house', id, c.house.includes(id), SPECIAL_NAMES[id], HOUSE_SHORT[id])).join('')}</div></section>`;
}

// ctx.humans: Menschen im Raum ({ id, name }) für den Trainer-Tipp „Für einzelne“.
export function cfgFormHTML(c, ctx = {}) {
  const sp = (e) => EDITION_SPECIALS[e].length;
  const hasWolke = EDITION_SPECIALS[c.edition].includes('WOL');
  let h = '<h3>Regeln einstellen</h3><div class="cfg">';
  h += `<section><h4>Spiel</h4><div class="seg two">${opt('game', 'wizard', c.game, nameOf('wizard'), '3–6 Personen')}${opt('game', 'extreme', c.game, nameOf('wizard') + ' Extreme', '3–5 Personen, mit Chips')}</div></section>`;
  if (c.game === 'extreme') return h + xFormHTML(c) + timerHTML(c) + standInHTML(c) + trainerHTML(c, ctx.humans) + CLOSE;
  h += `<section><h4>Ausgabe</h4><div class="seg four">${['klassik', 'j20', 'j25', 'j30'].map((e) => opt('edition', e, c.edition, EDITIONS[e].name, e === 'klassik' ? 'ohne Sonderkarten' : sp(e) + ' Sonderkarten')).join('')}</div></section>`;
  h += '<section><h4>Ansagen</h4><div class="opts">';
  h += opt('bid', 'pm1', c.bid, 'Reihum mit ±1-Regel', 'Die Summe aller Ansagen darf nicht genau aufgehen. Der Geber sagt zuletzt an und wird eingeschränkt.');
  if (c.bid === 'pm1') h += `<label class="inline">gilt ab Runde <select data-k="pm1From">${Array.from({ length: 20 }, (_, i) => `<option value="${i + 1}" ${c.pm1From === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>`;
  h += opt('bid', 'free', c.bid, 'Reihum ohne Einschränkung', 'Jeder darf ansagen, was er will.');
  h += opt('bid', 'hidden', c.bid, 'Verdeckt: alle gleichzeitig', 'Alle wählen gleichzeitig. Aufgedeckt wird, sobald alle angesagt haben.');
  h += opt('bid', 'secret', c.bid, 'Geheim', 'Alle wählen gleichzeitig. Aufgedeckt wird erst am Ende der Runde.');
  h += '</div></section>';
  if (c.edition === 'klassik') {
    h += '<section><h4>Variante</h4><div class="opts">';
    h += opt('variant', 'normal', c.variant, 'Normal');
    h += opt('variant', 'hellsehen', c.variant, 'Hellsehen', 'In Runde 1 siehst du die Karten der anderen, aber nicht deine eigene.');
    h += opt('variant', 'einfarbig', c.variant, 'Einfarbig', 'Nur 3–4 Personen. Jeder spielt eine eigene Farbe mit Zauberer und Narr, ohne Trumpf, 12 Runden ab 4 Karten.');
    h += opt('variant', 'maximus', c.variant, nameOf('wizard') + ' Maximus', '5 Runden, jede mit allen 60 Karten. Trumpf: Blau, Rot, Grün, Gelb, dann keiner.');
    h += '</div></section>';
  }
  if (hasWolke) h += `<section><h4>Wolke</h4><div class="seg two">${opt('wolke', 'trick', c.wolke, 'Sofort nach dem Stich')}${opt('wolke', 'end', c.wolke, 'Am Rundenende')}</div></section>`;
  return h + houseHTML(c) + timerHTML(c) + standInHTML(c) + trainerHTML(c, ctx.humans) + CLOSE;
}

function standInHTML(c) {
  return `<section><h4>Vertretung</h4><div class="seg five">${LEVELS.map((l) => opt('standIn', l, c.standIn, LEVEL_NAMES[l])).join('')}</div>`
    + '<p class="hint">So spielt der Computer für jemanden, der die Verbindung verliert oder dessen Zugzeit abläuft.</p></section>';
}

function trainerHTML(c, humans = []) {
  const t = c.trainer;
  let h = `<section><h4>Trainer-Tipp</h4><div class="seg three">${opt('trainer.mode', 'off', t.mode, 'Aus')}${opt('trainer.mode', 'all', t.mode, 'Für alle')}${opt('trainer.mode', 'some', t.mode, 'Für einzelne')}</div>`;
  if (t.mode === 'some') {
    h += humans.length
      ? `<div class="opts">${humans.map((p) => tog('trainer.id', esc(p.id), t.ids.includes(p.id), esc(p.name))).join('')}</div>`
      : '<p class="hint">Noch niemand im Raum.</p>';
  }
  return h + '<p class="hint">Wer ihn hat, bekommt bei jedem eigenen Zug auf Knopfdruck den Vorschlag des Computers (Stufe Experte).</p></section>';
}

const CLOSE = '</div><div class="choice"><button type="button" data-close>Abbrechen</button><button type="button" id="cfgSave">Übernehmen</button></div>';

function xFormHTML(c) {
  return `<section><h4>Länge</h4><div class="seg two">${opt('xLong', false, c.xLong, 'Normal', '3 → 6, 4 → 4, 5 → 5 Runden')}${opt('xLong', true, c.xLong, 'Lang', 'nur 4–5 Personen: 8 bzw. 10 Runden')}</div></section>`
    + `<section><h4>Schwarzer Magier</h4><div class="seg two">${opt('xBase', 4, c.xBase, 'Grundwert 4', 'Standard')}${opt('xBase', 5, c.xBase, 'Grundwert 5', 'zu dritt üblich')}</div><p class="hint">Wer den Magier nimmt, sagt nichts vorher und stört die anderen. Am Rundenende: Grundwert minus die schwarzen Chips der anderen, mindestens 0.</p></section>`;
}

function timerHTML(c) {
  const x = c.game === 'extreme';
  const step = x ? 1 : 5;
  let h = `<section><h4>Zugzeit</h4><div class="seg seven">${TIMER_STEPS.map((s) => opt('timer.sec', s, c.timer.sec, s ? s + ' s' : 'Aus')).join('')}</div>`;
  if (c.timer.sec) {
    h += `<div class="seg two">${opt('timer.mode', 'auto', c.timer.mode, 'Dann spielt der Computer')}${opt('timer.mode', 'penalty', c.timer.mode, x ? 'Strafpunkte' : 'Punktabzug')}</div>`;
    if (c.timer.mode === 'penalty') h += `<div class="stepper"><button type="button" data-k="timer.pen" data-v="-${step}" aria-label="weniger">−</button><span><b>${c.timer.pen}</b> ${x ? 'Strafpunkte' : 'Punkte'} je Überschreitung</span><button type="button" data-k="timer.pen" data-v="+${step}" aria-label="mehr">+</button></div><p class="hint">Nach 3 Überschreitungen in einem Zug spielt der Computer.</p>`;
  }
  return h + '</section>';
}

// Ein Klick im Formular: neue (normalisierte) Konfiguration.
export function applyCfgInput(c, k, v) {
  const d = JSON.parse(JSON.stringify(c));
  if (k === 'timer.sec') d.timer.sec = Number(v);
  else if (k === 'timer.mode') d.timer.mode = v;
  else if (k === 'timer.pen') d.timer.pen = d.timer.pen + Number(v);
  else if (k === 'pm1From') d.pm1From = Number(v);
  else if (k === 'edition') { d.edition = v; delete d.wolke; }
  else if (k === 'game') { d.game = v; d.timer.pen = v === 'extreme' ? 2 : 10; }
  else if (k === 'xLong') d.xLong = v === true || v === 'true';
  else if (k === 'xBase') d.xBase = Number(v);
  else if (k === 'trainer.mode') d.trainer = { ...d.trainer, mode: v };
  else if (k === 'trainer.id') { const set = new Set(d.trainer.ids); if (set.has(v)) set.delete(v); else set.add(v); d.trainer = { ...d.trainer, ids: [...set] }; }
  else if (k === 'house') { const set = new Set(d.house || []); if (set.has(v)) set.delete(v); else set.add(v); d.house = [...set]; }
  else d[k] = v;
  return normalizeCfg(d);
}

export function specialText(id, cfg) {
  const T = {
    DRA: 'Drache: Höchste Karte im Spiel, schlägt sogar jeden Zauberer. Nur wenn die Fee im selben Stich liegt, gewinnt die Fee.',
    FEE: 'Fee: Noch niedriger als ein Narr. Liegt aber der Drache im selben Stich, gewinnt die Fee.',
    WER: 'Werwolf: Wer ihn bekommt, tauscht ihn vor den Ansagen gegen die Trumpfkarte und bestimmt Trumpf oder „kein Trumpf“.',
    JON: 'Jongleur: Zählt 7½ in einer Farbe, die du beim Ausspielen wählst. Nach dem Stich gibt jeder eine Karte nach links (nicht im letzten Stich der Runde).',
    BOM: 'Bombe: Den Stich bekommt niemand, er zählt für keine Ansage. Wer ihn sonst bekommen hätte, spielt als Nächstes aus.',
    WOL: cfg && cfg.wolke === 'trick'
      ? 'Wolke: Zählt 9¾ in einer Farbe, die du beim Ausspielen wählst. Wer den Stich gewinnt, ändert sofort seine Ansage um 1 nach oben oder unten. Liegt eine Bombe im Stich, passiert nichts.'
      : 'Wolke: Zählt 9¾ in einer Farbe, die du beim Ausspielen wählst. Wer den Stich gewinnt, ändert am Rundenende seine Ansage um 1 nach oben oder unten. Liegt eine Bombe im Stich, passiert nichts.',
    GES: 'Gestaltenwandler: Du sagst beim Ausspielen, ob er als Zauberer oder als Narr zählt.',
    VAM: 'Vampir: Wird zu einer Kopie der Trumpfkarte, mit allen ihren Effekten. Liegt dort der Werwolf, wird sofort eine neue Trumpfkarte aufgedeckt, die ab diesem Stich gilt.',
    HEX: 'Hexe: Niedrigste Karte. Nach dem Stich legst du genau eine Handkarte in den Stich und nimmst dir dafür eine andere Karte daraus (nicht die Hexe).',
    EIS: 'Eisblock (Hauskarte): Zählt wie ein Narr. In diesem Stich zählt kein Trumpf: Es gewinnt der erste Zauberer, sonst die höchste Karte der angespielten Farbe.',
    KOB: 'Kobold (Hauskarte): Zählt 6½ in einer Farbe, die du beim Ausspielen wählst. In diesem Stich gewinnt die niedrigste Karte: Liegt Trumpf darin, der niedrigste Trumpf, sonst die niedrigste der angespielten Farbe. Zauberer und Drache gewinnen wie immer.',
    SCH: 'Schatztruhe (Hauskarte): Zählt 11⅞ in einer Farbe, die du beim Ausspielen wählst. Der Stich zählt doppelt: Wer ihn bekommt, hat zwei Stiche. Deshalb darf man einen Stich mehr ansagen, als man Karten hat.',
    ELS: 'Elster (Hauskarte): Zählt wie ein Narr. Gewinnt ein anderer den Stich, darfst du ihn dir nehmen oder liegen lassen. Ausspielen wird trotzdem, wer ihn mit seinen Karten gewonnen hat. Bei einer Bombe gibt es nichts zu nehmen.',
    SWR: 'Schwur (Hauskarte): Zählt wie ein Narr. Wer ihn spielt, bekommt in dieser Runde doppelte Punkte, im Plus wie im Minus. Der Abzug für die Zugzeit wird nicht verdoppelt.',
    DIR: 'Dirigent (Hauskarte): Zählt wie ein Narr. Nach dem Stich bestimmst du, wer den nächsten Stich ausspielt (nicht nach dem letzten Stich der Runde).',
  };
  return T[id];
}

const BID_TEXT = {
  pm1: (c) => `Ansagen reihum, links vom Geber beginnend. ±1-Regel${c.pm1From > 1 ? ' ab Runde ' + c.pm1From : ''}: Die Summe aller Ansagen darf nicht genau der Kartenzahl entsprechen; der Geber sagt zuletzt an und wird eingeschränkt.`,
  free: () => 'Ansagen reihum, links vom Geber beginnend. Jeder darf ansagen, was er will.',
  hidden: () => 'Alle sagen gleichzeitig an, ohne die anderen zu sehen. Aufgedeckt wird, sobald alle angesagt haben.',
  secret: () => 'Alle sagen gleichzeitig an. Die Ansagen bleiben geheim und werden erst am Ende der Runde aufgedeckt.',
};

// Regeltext als HTML. cardEl liefert eine Kartengrafik (aus table.js), damit hier kein DOM-Code nötig ist.
function xRulesHTML(c) {
  const t = c.timer;
  return `<div class="rules"><h3>${esc(nameOf('wizard'))} Extreme</h3><p class="hint">3–5 Personen, ${c.xLong ? 'lange Partie' : 'normale Länge'}, Schwarzer Magier ${c.xBase}</p>
    <p>Ziel: am Ende die wenigsten Strafpunkte. Du sagst vorher, wie viele Stiche du machst und in welcher Farbe.</p>
    <h4>Karten und Runden</h4><ul><li>Fünf Farben: Gelb, Blau, Lila, Grün und Rot. Rot ist immer Trumpf.</li>
    <li>Zu dritt Werte 1–9, zu viert 1–12, zu fünft 1–15. Jeder bekommt 15 Karten, alle Karten werden gegeben.</li>
    <li>Runden: zu dritt 6, zu viert 4, zu fünft 5${c.xLong ? '; lange Partie zu viert 8 und zu fünft 10, ab der Hälfte zählt der Magier 5' : ''}.</li></ul>
    <h4>Vorhersage</h4><ul><li>Reihum ab links vom Geber nimmt jeder Chips aus dem Vorrat: einen Chip pro Stich, den er in dieser Farbe machen will. Keine Chips zu nehmen ist erlaubt.</li>
    <li>Vorrat: Rot 5, Gelb, Blau, Lila und Grün je 3, dazu 4 weiße und 6 schwarze Chips.</li>
    <li>Ist eine Farbe leer, nimmst du den Chip einem Mitspieler weg. Er bekommt dafür einen weißen Chip. Sind keine weißen mehr da, ist die Farbe nicht mehr erhältlich.</li>
    <li>Statt Chips kann einer den Schwarzen Magier nehmen. Er sagt nichts vorher, bekommt für Stiche keine Strafchips und versucht, den anderen ungewollte Stiche zuzuschieben.</li></ul>
    <h4>Stiche</h4><ul><li>Wer links vom Geber sitzt, spielt aus, danach der Gewinner des letzten Stichs. Die angespielte Farbe musst du bedienen, wenn du kannst.</li>
    <li>Den Stich gewinnt die höchste rote Karte, sonst die höchste der angespielten Farbe.</li>
    <li>Der Gewinner gibt einen passenden Chip zurück: die angespielte Farbe; hat er mit Rot gestochen, Rot oder die angespielte Farbe; Weiß passt immer. Hat er keinen passenden Chip, nimmt er einen schwarzen (höchstens 6 pro Runde).</li></ul>
    <h4>Strafpunkte am Rundenende</h4><p>Jeder übrige Farbchip 2, schwarzer 3, weißer 4. Der Magier bekommt seinen Grundwert minus die schwarzen Chips der anderen, mindestens 0.</p>
    ${t.sec ? `<h4>Zugzeit</h4><p>Für jeden Zug hast du ${t.sec} Sekunden. ${t.mode === 'auto' ? 'Danach spielt der Computer diesen Zug für dich.' : `Danach gibt es ${t.pen} Strafpunkte dazu und die Zeit beginnt von vorn. Nach 3 Überschreitungen in einem Zug spielt der Computer.`}</p>` : ''}
    <p class="hint">Tipp: Halte eine Karte gedrückt, um ihre Regel zu sehen.</p></div>`;
}

export function rulesHTML(cfg, cardEl) {
  const c = normalizeCfg(cfg);
  if (c.game === 'extreme') return xRulesHTML(c);
  const specials = EDITION_SPECIALS[c.edition];
  const rounds = [3, 4, 5, 6].map((n) => `${n} Spielern ${numRoundsFor(c, n)}`);
  let h = `<div class="rules"><h3>So wird gespielt</h3><p class="hint">${esc(EDITIONS[c.edition].name)}${c.variant !== 'normal' ? ', Variante ' + { hellsehen: 'Hellsehen', einfarbig: 'Einfarbig', maximus: nameOf('wizard') + ' Maximus' }[c.variant] : ''}</p>
    <p>Ziel: In jeder Runde genau so viele Stiche machen, wie du vorher ansagst.</p><h4>Ablauf einer Runde</h4><ul>`;
  if (c.variant === 'maximus') {
    h += '<li>Es gibt 5 Runden. In jeder Runde werden alle 60 Karten verteilt.</li><li>Trumpf ist fest: Runde 1 Blau, Runde 2 Rot, Runde 3 Grün, Runde 4 Gelb, Runde 5 kein Trumpf.</li>';
  } else if (c.variant === 'einfarbig') {
    h += '<li>Nur für 3 oder 4 Personen. Jeder hat einen eigenen Stapel: eine Farbe von 1 bis 13 plus einen Zauberer und einen Narren. Bei 3 Personen bleibt eine Farbe draußen.</li><li>Runde 1: jeder zieht 4 Karten, jede Runde eine mehr, insgesamt 12 Runden.</li><li>Kein Trumpf, kein Bedienen: Jeder darf jede Karte spielen.</li>';
  } else {
    h += `<li>Runde 1: jeder 1 Karte, Runde 2: 2 Karten, und so weiter. Bei ${rounds.slice(0, 3).join(', bei ')} und bei ${rounds[3]} Runden.</li>`;
    const hc = c.house.filter((id) => id === 'KOB' || id === 'SCH').map((id) => SPECIAL_NAMES[id]);
    const hn = c.house.filter((id) => id !== 'KOB' && id !== 'SCH').map((id) => SPECIAL_NAMES[id]);
    const houseTrump = (hc.length ? ` ${hc.join(' oder ')}: Der Geber wählt.` : '') + (hn.length ? ` ${hn.join(', ')}: kein Trumpf.` : '');
    h += `<li>Die nächste Karte vom Stapel bestimmt Trumpf. ${specials.length ? 'Zauberer, Drache, Werwolf, Jongleur, Wolke, Gestaltenwandler oder Vampir: Der Geber wählt die Farbe. Narr, Fee, Bombe oder Hexe: kein Trumpf.' : 'Zauberer: Der Geber wählt die Farbe. Narr: kein Trumpf.'}${houseTrump} Ist keine Karte mehr übrig, gibt es keinen Trumpf.</li>`;
    if (c.variant === 'hellsehen') h += '<li>Hellsehen: In Runde 1 hältst du deine Karte „an die Stirn“. Du siehst die Karten der anderen, aber nicht deine eigene, und spielst sie blind.</li>';
  }
  h += `<li>${BID_TEXT[c.bid](c)}</li>`;
  h += c.variant === 'einfarbig'
    ? '<li>Wer links vom Geber sitzt, spielt aus.</li></ul><h4>Wer gewinnt den Stich?</h4><ul><li>Der erste Zauberer, sonst der höchste Wert, egal welche Farbe. Bei gleichem Wert gewinnt die zuerst gespielte Karte.</li><li>Liegen nur Narren im Stich, gewinnt der erste Narr.</li></ul>'
    : `<li>Wer links vom Geber sitzt, spielt aus. Die angespielte Farbe musst du bedienen, wenn du kannst. Zauberer, Narren${specials.length ? ' und alle Sonderkarten' : ''} darfst du immer spielen.</li></ul><h4>Wer gewinnt den Stich?</h4><ul><li>Der erste Zauberer, sonst der höchste Trumpf, sonst die höchste Karte der angespielten Farbe.</li><li>Wird ein Narr ausgespielt, bestimmt die nächste Zahlenkarte die Farbe. Liegen nur Narren im Stich, gewinnt der erste.</li></ul>`;
  h += '<h4>Punkte</h4><p>Richtig angesagt: 20 Punkte plus 10 pro Stich. Daneben: 10 Punkte Abzug pro Stich Abweichung.</p>';
  if (c.timer.sec) h += `<h4>Zugzeit</h4><p>Für jeden Zug hast du ${c.timer.sec} Sekunden. ${c.timer.mode === 'auto' ? 'Danach spielt der Computer diesen Zug für dich.' : `Danach gibt es ${c.timer.pen} Punkte Abzug und die Zeit beginnt von vorn. Nach 3 Überschreitungen in einem Zug spielt der Computer.`} Wer nicht in der App ist, wird nach Ablauf vom Computer vertreten.</p>`;
  if (specials.length) h += `<h4>Sonderkarten</h4>${specials.map((id) => `<div class="sp">${cardEl(id)}<p>${esc(specialText(id, c))}</p></div>`).join('')}`;
  if (c.house.length) h += `<h4>Hauskarten</h4><p class="hint">Eigene Zusatzkarten, nicht aus der Anleitung.</p>${c.house.map((id) => `<div class="sp">${cardEl(id)}<p>${esc(specialText(id, c))}</p></div>`).join('')}`;
  h += '<p class="hint">Tipp: Halte eine Karte gedrückt, um ihre Regel zu sehen.</p></div>';
  return h;
}
