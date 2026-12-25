// Alle Texte. Namen kommen von anderen Handys: Wer einen Text in HTML einsetzt, maskiert ihn mit esc.
import { AREAS, ZONES } from './plan.js';
import { needOf, progress, tasksFor, PAIR } from './auftrag.js';
import { HAND, HELP, SWAP, START_MAX, HOLD } from './engine.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
export const flags = (n) => `${n} Fähnchen`;
export const areaName = (a) => (AREAS[a] ? AREAS[a].name : '?');
// Die Namen im Satz: „den Nil“, „vom Nil“, „am Nil“, je Gebiet in der Reihenfolge von plan.js
const CASES = [
  ['den Yukon', 'vom Yukon', 'am Yukon'], ['die Hudsonbucht', 'von der Hudsonbucht', 'an der Hudsonbucht'], ['das Nordmeer', 'vom Nordmeer', 'am Nordmeer'], ['das Beringmeer', 'vom Beringmeer', 'am Beringmeer'],
  ['die Rocky Mountains', 'aus den Rocky Mountains', 'in den Rocky Mountains'], ['den Mississippi', 'vom Mississippi', 'am Mississippi'], ['die Appalachen', 'aus den Appalachen', 'in den Appalachen'], ['Mexiko', 'aus Mexiko', 'in Mexiko'],
  ['die Karibik', 'aus der Karibik', 'in der Karibik'], ['den Amazonas', 'vom Amazonas', 'am Amazonas'], ['die Anden', 'aus den Anden', 'in den Anden'], ['die Pampa', 'aus der Pampa', 'in der Pampa'],
  ['die Biskaya', 'von der Biskaya', 'an der Biskaya'], ['die Nordsee', 'von der Nordsee', 'an der Nordsee'], ['die Ostsee', 'von der Ostsee', 'an der Ostsee'], ['die Donau', 'von der Donau', 'an der Donau'],
  ['den Atlas', 'vom Atlas', 'am Atlas'], ['den Nil', 'vom Nil', 'am Nil'], ['den Euphrat', 'vom Euphrat', 'am Euphrat'], ['Arabien', 'aus Arabien', 'in Arabien'],
  ['den Sahel', 'aus dem Sahel', 'im Sahel'], ['den Kongo', 'vom Kongo', 'am Kongo'], ['den Kilimandscharo', 'vom Kilimandscharo', 'am Kilimandscharo'], ['die Kalahari', 'aus der Kalahari', 'in der Kalahari'],
  ['die Wolga', 'von der Wolga', 'an der Wolga'], ['die Taiga', 'aus der Taiga', 'in der Taiga'], ['den Baikal', 'vom Baikal', 'am Baikal'], ['die Seidenstraße', 'von der Seidenstraße', 'an der Seidenstraße'],
  ['die Gobi', 'aus der Gobi', 'in der Gobi'], ['den Jangtse', 'vom Jangtse', 'am Jangtse'], ['den Fuji', 'vom Fuji', 'am Fuji'], ['den Ganges', 'vom Ganges', 'am Ganges'],
  ['den Mekong', 'vom Mekong', 'am Mekong'], ['die Sundainseln', 'von den Sundainseln', 'auf den Sundainseln'], ['das Outback', 'aus dem Outback', 'im Outback'], ['die Südsee', 'aus der Südsee', 'in der Südsee'],
];
const word = (k) => (a) => (CASES[a] ? CASES[a][k] : '?');
export const the = word(0); export const off = word(1); export const near = word(2); // den Nil, vom Nil, am Nil
export const nameAt = (v, i) => (i < 0 ? 'Niemand' : v.players[i] ? v.players[i].name : '?');
const NUM = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn'];

// ---------- Aufträge ----------
export const TASK_TEXT = {
  stroeme: ['Große Ströme', (n) => `Halte ${NUM[n]} der zehn Flussgebiete.`],
  gipfel: ['Gipfelstürmer', (n) => (n === 6 ? 'Halte alle sechs Berggebiete.' : `Halte ${NUM[n]} der sechs Berggebiete.`)],
  aequator: ['Rund um den Äquator', (n) => (n === 6 ? 'Halte alle sechs Gebiete am Äquator.' : `Halte ${NUM[n]} der sechs Gebiete am Äquator.`)],
  norden: ['Nordlicht', (n) => (n === 9 ? 'Halte die neun nördlichsten Gebiete.' : `Halte ${NUM[n]} der neun nördlichsten Gebiete.`)],
  sueden: ['Kreuz des Südens', (n) => (n === 8 ? 'Halte die acht südlichsten Gebiete.' : `Halte ${NUM[n]} der acht südlichsten Gebiete.`)],
  reise: ['Weltreise', (n) => `Halte in ${NUM[n]} Zonen je ${NUM[PAIR]} Gebiete.`],
  kapitaen: ['Kapitän', (n) => `Halte beide Enden von ${NUM[n]} Schifflinien.`],
  landweg: ['Landweg', () => 'Halte eine Kette über Land von Kalahari bis Fuji oder Beringmeer.', 'Verbinde Kalahari mit Fuji oder Beringmeer.'],
};
export const taskName = (id) => TASK_TEXT[id][0];
export const taskText = (id, n) => TASK_TEXT[id][1](id === 'landweg' ? 0 : needOf(id, n));
export const taskShort = (id, n) => TASK_TEXT[id][2] || taskText(id, n); // eine Zeile für die Auftragskarte
export const taskState = (v, seat) => { const p = progress(v.own, seat, v.task[seat], v.n); return `${p.n} von ${p.of}`; };

// ---------- Karten ----------
export const CARD_TEXT = {
  hilfe: ['Hilfslieferung', `${HELP} Fähnchen sofort auf eins deiner Gebiete.`, 'Tippe auf dein Gebiet.'],
  ueber: ['Überläufer', `Bis zu ${NUM[SWAP]} Fähnchen aus einem Nachbargebiet laufen zu dir über.`, 'Tippe auf ein fremdes Gebiet neben deinem.'],
  ballon: ['Heißluftballon', 'Greif in diesem Zug von einem deiner Gebiete ein beliebiges anderes auf der Welt an.', 'Tippe zuerst auf dein Gebiet, dann auf das Ziel.'],
  nebel: ['Dichter Nebel', 'Bis zu deinem nächsten Zug kann ein Gebiet nicht angegriffen werden und selbst nicht angreifen.', 'Tippe auf ein Gebiet.'],
  wind: ['Rückenwind', 'Bis zum Ende deines Zugs gewinnst du beim Angreifen jeden Gleichstand.', ''],
  wagen: ['Umzugswagen', 'Verschieb sofort Fähnchen zwischen zwei deiner Gebiete, egal wo sie liegen.', 'Tippe zuerst auf das Gebiet, aus dem sie kommen, dann auf das Ziel.'],
};

// ---------- Was gerade passiert ist ----------
export function eventText(e, v) {
  const me = (i) => i === v.me && i !== null;
  const N = (i) => nameAt(v, i);
  const has = (i) => (me(i) ? 'Du hast' : `${N(i)} hat`);
  switch (e.e) {
    case 'neu': return me(e.seat) ? 'Neue Partie. Du fängst an.' : `Neue Partie. ${N(e.seat)} fängt an.`;
    case 'los': return 'Alle Fähnchen stehen, es geht los.';
    case 'zug': return `${me(e.seat) ? 'Du bekommst' : N(e.seat) + ' bekommt'} ${flags(e.n)}${e.zones.length ? `, auch für ${e.zones.map((z) => ZONES[z].name).join(' und ')}` : ''}.`;
    case 'setzt': return `${has(e.seat)} Fähnchen verteilt: ${e.put.map(([a, n]) => `${n} ${near(a)}`).join(', ')}.`;
    case 'greift': return me(e.seat) ? `Du greifst ${the(e.to)} an.` : `${N(e.seat)} greift ${the(e.to)} an.`;
    case 'wurf': return `${me(e.seat) ? 'Du' : N(e.seat)}, ${off(e.from)}, gegen ${me(e.foe) ? 'dich' : N(e.foe)}, ${near(e.to)}${e.n > 1 ? `, ${e.n} Würfe` : ''}: ${lossText(e, v)}`;
    case 'erobert': return `${has(e.seat)} ${the(e.a)} erobert.`;
    case 'zieht nach': return `${me(e.seat) ? 'Du ziehst' : N(e.seat) + ' zieht'} mit ${flags(e.n)} nach.`;
    case 'umzug': return `${has(e.seat)} ${flags(e.n)} verschoben: ${areaName(e.from)} nach ${areaName(e.to)}.`;
    case 'raus': return me(e.seat) ? 'Du hast kein Gebiet mehr und bist raus.' : `${N(e.seat)} ist raus.${e.n ? ` ${me(e.by) ? 'Du bekommst' : N(e.by) + ' bekommt'} ${many(e.n, 'Karte', 'Karten')}.` : ''}`;
    case 'zieht': return e.card ? `Neue Karte: ${CARD_TEXT[e.card][0]}.` : `${has(e.seat)} eine Karte gezogen.`;
    case 'voll': return me(e.seat) ? `Du hast schon ${HAND} Karten, mehr gibt es nicht.` : '';
    case 'karte': return `${me(e.seat) ? 'Du spielst' : N(e.seat) + ' spielt'} „${CARD_TEXT[e.card][0]}“${CARD_END[e.card](e)}.`;
    case 'haelt': return `${has(e.seat)} den Auftrag „${taskName(e.task)}“ geschafft und ${me(e.seat) ? 'musst' : 'muss'} ihn jetzt eine Runde lang halten.`;
    case 'verpasst': return `${has(e.seat)} den Auftrag „${taskName(e.task)}“ wieder verloren.`;
    default: return '';
  }
}
const CARD_END = {
  hilfe: (e) => ` ${near(e.a)}`, nebel: (e) => ` ${near(e.a)}`, wind: () => '',
  ballon: (e) => ` ${off(e.from)} und kann jetzt ${the(e.to)} angreifen`,
  ueber: (e) => `: ${flags(e.n)} ${off(e.from)} ${e.n === 1 ? 'läuft' : 'laufen'} über`,
  wagen: (e) => `: ${flags(e.n)} von ${areaName(e.from)} nach ${areaName(e.to)}`,
};
// „Anna verliert zwei Fähnchen, du verlierst eins.“
export function lossText(e, v) {
  const lose = (i, n) => `${i === v.me && i !== null ? 'du verlierst' : `${nameAt(v, i)} verliert`} ${n > 10 ? n : NUM[n]}`;
  const up = (t) => t[0].toUpperCase() + t.slice(1);
  const [i, n, k, m] = e.y ? [e.foe, e.y, e.seat, e.x] : [e.seat, e.x, e.foe, 0];
  return `${up(lose(i, n))} Fähnchen${m ? `, ${lose(k, m)}${m === 1 ? 's' : ''}` : ''}.`;
}
export function winText(v) {
  const w = v.winners;
  if (w.length > 1) return `Unentschieden: ${w.map((i) => (i === v.me ? 'du' : nameAt(v, i))).join(' und ')}`;
  return w[0] === v.me ? 'Du hast gewonnen!' : `${nameAt(v, w[0])} hat gewonnen`;
}
export function whyText(v) {
  const i = v.winners[0];
  if (v.why === 'auftrag') return `Auftrag „${taskName(v.task[i])}“ geschafft.`;
  if (v.why === 'runden') return `Nach ${v.cfg.runden} Runden zählen die Gebiete.`;
  return 'Alle anderen sind raus.';
}

// ---------- Regeln ----------
export function rulesHTML(v) {
  const c = v.cfg; const task = c.ziel === 'auftrag';
  return `<h3>So geht’s</h3>
<p>${task ? `Jeder hat einen <b>geheimen Auftrag</b>. Wer ihn schafft, muss ihn eine Runde lang halten: Gilt er zu Beginn deines nächsten Zugs immer noch, hast du gewonnen. Sobald du ihn geschafft hast, sehen ihn alle und können dich aufhalten. Ab Runde ${HOLD[c.sieg] + 1} zählt er sofort. Es gewinnt auch, wer als Letzter übrig ist.` : 'Wer als Letzter noch Gebiete hat, gewinnt.'}${c.runden ? ` Ist nach ${c.runden} Runden niemand so weit, gewinnt, wer die meisten Gebiete hat.` : ''}</p>
<h4>Dein Zug</h4>
<ol><li><b>Verteilen.</b> Für je drei Gebiete bekommst du ein Fähnchen, mindestens aber drei. Eine ganze Zone bringt extra.</li>
<li><b>Angreifen,</b> so oft du willst. Von einem Gebiet mit mindestens zwei Fähnchen gegen einen Nachbarn. Gepunktete Schifflinien verbinden auch.</li>
<li><b>Verschieben.</b> Einmal am Ende, über zusammenhängende eigene Gebiete.</li></ol>
<h4>Würfeln</h4>
<p>Der Angreifer würfelt mit bis zu drei Würfeln, der Verteidiger mit bis zu zwei. Ein Fähnchen bleibt immer stehen und kämpft nicht mit. Verglichen wird der höchste mit dem höchsten, dann der zweithöchste mit dem zweithöchsten. Der kleinere verliert ein Fähnchen, bei Gleichstand der Angreifer.</p>
<p>„Durchwürfeln“ macht so lange weiter, bis das Gebiet erobert ist oder du keine drei Würfel mehr hast.${c.abwehr === 'selbst' ? ' Gegen Menschen geht das nicht, sie würfeln ihre Abwehr selbst.' : ''}</p>
${v.n === 2 ? '<h4>Zu zweit</h4><p>Zwölf Gebiete gehören niemandem. Dort stehen graue Fähnchen, die sich nur verteidigen.</p>' : ''}
${c.start === 'selbst' ? `<h4>Aufstellung</h4><p>Die Gebiete werden zufällig verteilt. Dann stellen alle gleichzeitig und verdeckt ihre Fähnchen auf, höchstens ${START_MAX} auf ein Gebiet.${v.n < 4 ? ' Wer später drankommt, hat zum Ausgleich etwas mehr davon.' : ''}</p>` : ''}
<h4>Zonen</h4><p>${ZONES.map((z) => `${z.name} <b>+${z.bonus}</b>`).join(', ')}</p>
${c.karten ? `<h4>Aktionskarten</h4><p>Hast du in deinem Zug etwas erobert, ziehst du am Ende eine Karte, bis du ${HAND} hast. Spielen kannst du sie beim Verteilen und Angreifen, so viele du willst. Wer jemanden aus dem Spiel wirft, bekommt dessen Karten.</p>${Object.values(CARD_TEXT).map(([n, t]) => `<p><b>${n}.</b> ${t}</p>`).join('')}` : ''}
${task ? `<h4>Alle Aufträge</h4>${tasksFor(v.n).map((id) => `<p><b>${taskName(id)}.</b> ${taskText(id, v.n)}</p>`).join('')}` : ''}
<h4>Karte bewegen</h4><p>Mit einem Finger verschieben, mit zweien vergrößern. Ein Tipp auf die kleine Weltkarte springt dorthin.</p>`;
}
