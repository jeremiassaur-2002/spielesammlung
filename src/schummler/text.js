// Alle Texte des Spiels.
import { nameOf } from '../names.js';
import { rankName, cardName } from '../deck.js';
import { ranksOf } from './config.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const GAME = nameOf('schummler');
const WORDS = ['keine', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn'];
export const word = (n) => WORDS[n] || String(n);
export const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const cardsText = (n) => (n === 1 ? 'eine Karte' : `${n} Karten`);
export const countText = (n) => (n === 1 ? '1 Karte' : `${n} Karten`);
const ONE = { 2: 'eine Zwei', 3: 'eine Drei', 4: 'eine Vier', 5: 'eine Fünf', 6: 'eine Sechs', 7: 'eine Sieben', 8: 'eine Acht', 9: 'eine Neun', 10: 'eine Zehn', B: 'ein Bube', D: 'eine Dame', K: 'ein König', A: 'ein Ass' };
export const plural = (r) => rankName(r, 2);
// Ansage im ersten Fall: 'zwei Siebenen', 'ein Bube'. Mit acc im vierten: 'einen Buben'.
export const claim = (k, r, acc = false) => (k > 1 ? `${word(k)} ${plural(r)}` : acc && r === 'B' ? 'einen Buben' : acc && r === 'K' ? 'einen König' : ONE[r]);
export const listText = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
export const namesOf = (cards) => listText(cards.map(cardName));
export const caughtText = (n) => (n ? `${n}-mal erwischt` : 'nie erwischt');
// Siege (Erster gewinnt) oder Striche (bis zum Letzten)
export const pointsText = (n, end) => (end === 'erster' ? (n === 1 ? '1 Sieg' : `${n} Siege`) : n === 1 ? '1 Strich' : `${n} Striche`);

// Was zuletzt Offenes passiert ist. name(i) liefert den Namen eines Platzes. Gelegte Karten stehen in der Sprechblase.
export function eventText(e, v, name) {
  const I = e.seat === v.me; const who = I ? 'Du' : name(e.seat);
  switch (e.t) {
    case 'vier': return `${who} ${I ? 'legst' : 'legt'} alle vier ${plural(e.rank)} offen weg.`;
    case 'fertig': return `${who} ${I ? 'bist' : 'ist'} alle Karten los.`;
    case 'nimm': return `${who} ${I ? 'nimmst' : 'nimmt'} den Stapel, ${cardsText(e.k)}.`;
    default: return '';
  }
}

// Überschrift am Ende der Partie. Bei Strichen gewinnen oft viele auf einmal, dann steht dort, wer am häufigsten übrig blieb.
export function finalText(points, end, me, name) {
  const max = Math.max(...points); const min = Math.min(...points);
  if (max === min) return 'Unentschieden!';
  const at = (n) => points.map((x, i) => (x === n ? i : -1)).filter((i) => i >= 0);
  const win = at(end === 'erster' ? max : min); const many = end !== 'erster' && win.length > 2;
  const who = many ? at(max) : win; const I = who.includes(me); const more = who.length > 1;
  const names = upper(listText([...who.filter((i) => i !== me).map(name), ...(I ? ['du'] : [])]));
  const verb = (du, er, ihr, sie) => (I ? (more ? ihr : du) : more ? sie : er);
  return many ? `${names} ${verb('hast', 'hat', 'habt', 'haben')} die meisten Striche!` : `${names} ${verb('gewinnst', 'gewinnt', 'gewinnt', 'gewinnen')}!`;
}

export function rulesHTML(cfg, deck) {
  const any = cfg.doubt === 'jeder'; const first = cfg.end === 'erster';
  const li = (l) => `<ul>${l.filter(Boolean).map((t) => `<li>${t}</li>`).join('')}</ul>`;
  return `<h3>${esc(GAME)}</h3>
<p>Werde deine Karten los, egal wie. ${first ? 'Wer zuerst keine mehr hat, gewinnt die Runde.' : 'Wer als Letzter noch Karten hat, bekommt einen Strich.'}</p>
<h4>Legen</h4>
${li([
    'Wer beginnt, legt eine bis vier Karten verdeckt und sagt an, was es ist, zum Beispiel „zwei Siebenen“.',
    'Alle nach ihm legen ebenfalls eine bis vier Karten und bleiben bei diesem Wert, bis jemand zweifelt.',
    'Lügen ist erlaubt. Schieben oder Aussetzen geht nicht.',
  ])}
<h4>Zweifeln</h4>
${li([
    any ? 'Jeder darf zweifeln. Wer zuerst tippt, zählt. Nach jedem Legen ist dafür kurz Zeit, danach darf der Nächste weiterlegen.' : 'Zweifeln darf nur, wer als Nächster dran ist. Wer selbst legt, glaubt dem Vorigen.',
    'Aufgedeckt werden nur die zuletzt gelegten Karten. Ist auch nur eine falsch, war es gelogen.',
    'Gelogen: Der Lügner nimmt den ganzen Stapel, und seine Nase wächst. Der Zweifler beginnt neu.',
    'Ehrlich: Der Zweifler nimmt den Stapel und setzt aus. Der Nächste beginnt neu.',
  ])}
${cfg.four ? '<h4>Vier Gleiche</h4><p>Wer alle vier Karten eines Werts auf der Hand hat, legt sie offen weg. Das macht die App von selbst. Diesen Wert kann in der Runde niemand mehr ansagen.</p>' : ''}
<h4>Die letzten Karten</h4>
<p>Fertig ist man erst, wenn der Nächste die Ansage glaubt oder wenn sie stimmt.${first ? ' In der nächsten Runde beginnt, wer am meisten Karten übrig hatte.' : ' In der nächsten Runde beginnt, wer übrig geblieben ist.'}</p>
<p>Gespielt wird mit ${deck} Karten, von der ${ranksOf(deck)[0]} bis zum Ass, jeden Wert gibt es viermal.</p>`;
}
