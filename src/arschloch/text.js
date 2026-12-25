// Alle Texte des Spiels. Der Titel des Letzten ist der Name des Spiels und kommt aus der Namensdatei.
import { nameOf } from '../names.js';
import { rankOf, cardName, rankName } from '../deck.js';
import { titleOf, POINTS } from './grund.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const GAME = nameOf('arschloch');
export const TITLES = { koenig: 'König', vize: 'Vizekönig', buerger: 'Bürger', vizeletzter: /arsch/i.test(GAME) ? 'Vizearsch' : 'Vorletzter', letzter: GAME };
export const titleText = (p, n) => TITLES[titleOf(p, n)];

const WORDS = ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn'];
export const word = (n) => WORDS[n] || String(n);
export const cardsText = (n) => (n === 1 ? 'eine Karte' : `${n} Karten`);
const ONE = { 2: 'eine Zwei', 3: 'eine Drei', 4: 'eine Vier', 5: 'eine Fünf', 6: 'eine Sechs', 7: 'eine Sieben', 8: 'eine Acht', 9: 'eine Neun', 10: 'eine Zehn', B: 'einen Buben', D: 'eine Dame', K: 'einen König', A: 'ein Ass' };
// ['h9', 'k9'] → 'zwei Neunen'
export const setText = (cards) => (cards.length === 1 ? ONE[rankOf(cards[0])] : `${word(cards.length)} ${rankName(rankOf(cards[0]), cards.length)}`);
export const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const listText = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
export const namesOf = (cards) => listText(cards.map(cardName));
export const plus = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
export const pointsText = (n) => (n === 1 ? '1 Punkt' : `${n < 0 ? '−' + -n : n} Punkte`);

// Was zuletzt passiert ist. name(i) liefert den Namen eines Platzes, me den eigenen Platz.
export function eventText(e, v, name) {
  const I = e.seat === v.me; const who = I ? 'Du' : name(e.seat);
  switch (e.t) {
    case 'leg': return `${who} ${I ? 'hast' : 'hat'} ${e.bomb ? 'eine Bombe geworfen: ' : ''}${setText(e.cards)}${e.bomb ? '.' : ' gelegt.'}`;
    case 'pass': return `${who} ${I ? 'hast' : 'hat'} gepasst.`;
    case 'aussetzen': return `${who} setzt aus.`;
    case 'fertig': return `${who} ${I ? 'bist' : 'ist'} fertig: ${titleText(e.p, v.n)}.`;
    case 'stich': return `${who} ${I ? 'holst' : 'holt'} den Stich.`;
    case 'gib': return `${who} ${I ? 'gibst' : 'gibt'} ${e.to === v.me ? 'dir' : name(e.to)} ${e.k === 1 ? 'eine Karte' : word(e.k) + ' Karten'}.`;
    default: return '';
  }
}

export function rulesHTML(cfg, deck) {
  const two = cfg.two && deck === 52;
  const low = deck === 32 ? '7' : two ? '3' : '2';
  const T = Object.fromEntries(Object.entries(TITLES).map(([k, t]) => [k, esc(t)]));
  const li = (l) => `<ul>${l.map((t) => `<li>${t}</li>`).join('')}</ul>`;
  return `<h3>${esc(GAME)}</h3>
<p>Werde deine Karten los. Wer zuerst fertig ist, wird ${T.koenig}, wer übrig bleibt, wird ${T.letzter}.</p>
<h4>So geht ein Stich</h4>
${li([
    'Wer herauskommt, legt eine bis vier gleiche Karten, zum Beispiel zwei Neunen.',
    `Reihum legt jeder genau so viele, aber ${cfg.equal ? 'höhere oder gleich hohe. Bei gleich hohen setzt der Nächste aus.' : 'höhere, oder er passt.'}`,
    cfg.again ? 'Wer gepasst hat, darf später im selben Stich wieder einsteigen.' : 'Wer gepasst hat, ist raus, bis der Stich vorbei ist.',
    'Passen alle, holt der Letzte den Stich und kommt wieder heraus. Ist er schon fertig, macht das der Nächste nach ihm.',
    `Rangfolge: ${low} ist am niedrigsten, dann aufwärts bis ${two ? 'zum Ass, und die 2 schlägt auch das Ass' : 'zum Ass'}. Farben zählen nicht.`,
  ])}
<h4>Bombe</h4>
<p>Vier gleiche Karten schlagen alles. Nur eine höhere Bombe ist stärker. Werfen darf sie nur, wer dran ist.</p>
<h4>Kartentausch</h4>
<p>Vor jeder neuen Runde gibt der Letzte dem König seine zwei besten Karten und bekommt zwei beliebige zurück. Ab vier Spielern tauschen der Vorletzte und der Vizekönig genauso eine Karte. Danach kommt ${cfg.start === 'koenig' ? 'der König' : 'der Letzte'} heraus. In der ersten Runde beginnt, wer die Karo-${low} hat.</p>
<h4>Titel und Punkte je Runde</h4>
<p>${['koenig', 'vize', 'buerger', 'vizeletzter', 'letzter'].map((k) => `${T[k]} ${plus(POINTS[k])}`).join(', ')}. Zu dritt gibt es nur ${T.koenig}, ${T.buerger} und ${T.letzter}.</p>`;
}
