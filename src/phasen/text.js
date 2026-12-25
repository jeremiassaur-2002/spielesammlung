// Texte am Tisch und die Regeln in einfachen Worten.
import { nameOf } from '../names.js';
import { cardName, isJoker, isSkip, isCard, numOf, COLOR_NAMES } from './cards.js';
import { TASK_NAMES } from './tasks.js';
import { normalize } from './config.js';

export const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const cards = (n) => (n === 1 ? '1 Karte' : `${n} Karten`);
export const taskName = (t) => TASK_NAMES[t];

export function meldText(m) {
  if (m.k === 'run') return `Reihe von ${m.from} bis ${m.from + m.cards.length - 1}`;
  return m.k === 'set' ? `${m.cards.length}-mal die ${m.num}` : `${cards(m.cards.length)} in ${COLOR_NAMES[m.color]}`;
}
// „5 5 5 und 7 8 9 Joker“
export const layText = (melds) => melds.map((m) => m.cards.map((c) => (isJoker(c) ? 'Joker' : m.k === 'color' ? numOf(c) : numOf(c))).join(' ')).join(' und ');

// Ein Satz je Ereignis, null = nicht erwähnen. Kommt aus einer geprüften Sicht (looksRight).
export function eventText(e, v) {
  const me = (i) => i === v.me;
  const nm = (i) => (v.players[i] ? v.players[i].name : 'Jemand');
  const du = (mine, other) => (me(e.seat) ? 'Du ' + mine : nm(e.seat) + ' ' + other);
  const c = isCard(e.card) ? cardName(e.card) : 'eine Karte';
  switch (e.e) {
    case 'deal': return `${du('teilst', 'teilt')} aus.`;
    case 'draw': return e.from === 'pile' ? `${du('nimmst', 'nimmt')} ${c} von der Ablage.` : `${du('ziehst', 'zieht')} vom Stapel.`;
    case 'lay': return `${du('legst', 'legt')} aus: ${taskName(e.task)}.`;
    case 'hit': return `${du('legst', 'legt')} ${c} bei ${me(e.at) ? 'dir' : e.at === e.seat ? 'sich' : nm(e.at)} an.`;
    case 'swap': return `${du('holst', 'holt')} sich für ${c} einen Joker.`.replace('Du holst sich', 'Du holst dir');
    case 'drop': return isCard(e.card) && isSkip(e.card) && e.to !== undefined && e.to !== null ? `${du('legst', 'legt')} „Aussetzen“ ab, das trifft ${me(e.to) ? 'dich' : nm(e.to)}.` : `${du('legst', 'legt')} ${c} ab.`;
    case 'skipped': return `${du('setzt', 'setzt')} aus.`;
    case 'mix': return 'Der Stapel war leer, die Ablage ist neu gemischt.';
    case 'out': return `${du('hast', 'hat')} alle Karten weg.`;
    default: return null;
  }
}

export function winText(v) {
  const names = v.winners.map((i) => (i === v.me ? 'Du' : v.players[i].name));
  if (names.length === 1) return v.winners[0] === v.me ? 'Du gewinnst!' : `${names[0]} gewinnt!`;
  return `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]} gewinnen!`;
}

export function rulesHTML(raw) {
  const cfg = normalize(raw);
  const li = (x) => `<li>${x}</li>`;
  const L = cfg.length; const word = { 10: 'zehn', 7: 'sieben', 5: 'fünf' }[L];
  const up = cfg.mode === 'stock';
  return `<h3>So geht ${esc(nameOf('phasen'))}</h3>
<p>${up ? `Schaff deine Aufgabe, dann steigst du ein Stockwerk höher. Wer zuerst ${L === 10 ? 'alle zehn' : word} Aufgaben geschafft hat, gewinnt.` : `Alle haben in jeder Runde dieselbe Aufgabe. Nach ${word} Runden gewinnt, wer die wenigsten Strafpunkte hat.`}</p>
<h4>Dein Zug</h4><ul>
${li('Zieh eine Karte, vom Stapel oder die oberste von der Ablage.')}
${li('Hast du alle Karten für deine Aufgabe, leg sie aus. Das geht einmal je Runde. Du darfst auch mehr Karten auslegen, als nötig sind.')}
${li('Hast du ausgelegt, darfst du passende Karten anlegen, bei dir und bei allen anderen.')}
${li('Leg zum Schluss eine Karte auf die Ablage. Wer keine Karte mehr hat, beendet die Runde, auch durch Anlegen.')}
</ul><h4>Die Aufgaben</h4>${up && cfg.order === 'frei' ? `<p>Du suchst dir aus, welche Aufgabe du auslegst. Jede zählt nur einmal, du brauchst ${L === 10 ? 'am Ende alle zehn' : word + ' davon'}.</p>` : ''}<ol>${TASK_NAMES.slice(0, up && cfg.order === 'frei' ? 10 : L).map(li).join('')}</ol>
<ul>${li('<b>Drilling, Vierling, Fünfling, Paar:</b> gleiche Zahlen, Farbe egal.')}
${li('<b>Reihe:</b> Zahlen hintereinander, Farbe egal. Nach der 12 geht es nicht mit der 1 weiter.')}
${li('Zwei Gruppen dürfen auch dieselbe Zahl haben.')}
</ul><h4>Besondere Karten</h4><ul>
${li(`<b>Joker (Schlüssel):</b> passt für jede Zahl und jede Farbe. In jeder Gruppe muss mindestens eine echte Karte liegen. ${cfg.swap ? 'Wer ausgelegt hat, darf einen ausgelegten Joker gegen die echte Karte tauschen.' : 'Ausgelegte Joker bleiben liegen.'}`)}
${li(`<b>Aussetzen (Aufzug):</b> Leg sie als letzte Karte deines Zugs ab. ${cfg.skip === 'wahl' ? 'Du suchst aus, wer seinen nächsten Zug verliert.' : 'Der Nächste verliert seinen Zug.'} Von der Ablage nehmen darf man sie nicht, und niemand muss zweimal hintereinander aussetzen.`)}
</ul><h4>Strafpunkte</h4><p>Am Ende der Runde zählt, was du noch auf der Hand hast: 1 bis 9 je 5 Punkte, 10 bis 12 je 10, Aussetzen 15, Joker 25. ${up ? `Schaffen mehrere die letzte Aufgabe in derselben Runde, gewinnt, wer weniger Strafpunkte hat.` : ''} Bei Gleichstand gewinnt, wer die Runde beendet hat.</p>${up ? '<p>Wer seine Aufgabe nicht schafft, versucht sie in der nächsten Runde noch einmal.</p>' : ''}`;
}
