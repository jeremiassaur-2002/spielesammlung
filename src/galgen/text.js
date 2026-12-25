// Texte am Tisch. Namen und Hinweise kommen von anderen Handys: erst beim Einsetzen in HTML maskieren (esc).
import { LOESUNG } from './rules.js';

export const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nm = (v, i) => v.p[i].name;
export const genitiv = (n) => (/[sßxz]$/i.test(n) ? `${n}’` : `${n}s`);
export const listNames = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}` : a[0] || '');

// Zeile unter dem Titel
export function headline(v) {
  if (v.phase === 'ende') return 'Die Partie ist vorbei';
  if (v.phase === 'wort') return `Wort ${v.nr} von ${v.total}`;
  if (v.von === null) return `Gesucht: ${v.tipp}`;
  const w = v.von === v.me ? 'Dein Wort' : `${genitiv(nm(v, v.von))} Wort`;
  return v.tipp ? `${w}, ${v.tipp}` : w;
}
const MAL = ['', '', 'zweimal', 'dreimal', 'viermal'];
export function lastText(v) {
  const l = v.last;
  if (!l) return '';
  const who = l.seat === v.me ? 'Du' : nm(v, l.seat);
  if (l.w) return l.n ? '' : `${who}: ${l.w} ist falsch`;
  return l.n ? `${who}: ${l.b} ${l.n === 1 ? 'stimmt' : `kommt ${MAL[l.n] || l.n + '-mal'} vor`}` : `${who}: ${l.b} kommt nicht vor`;
}
export function turnText(v) {
  if (v.turn === null) return '';
  const n = nm(v, v.turn);
  if (v.phase === 'wort') return `${n} denkt sich ein Wort aus …`;
  return v.von === v.me && v.me !== null ? `${n} rät dein Wort …` : `${n} rät …`;
}
export function verdict(v) {
  const { by } = v.res; const kaputt = v.cfg.bild === 'schneemann' ? 'Der Schneemann ist geschmolzen.' : 'Das Männchen hängt.';
  if (by !== null) return [`${by === v.me ? 'Du hast' : nm(v, by) + ' hat'} es gelöst!`, ''];
  if (v.von === null) return ['Keiner hat es erraten', kaputt];
  return v.von === v.me ? ['Keiner hat dein Wort erraten!', `${kaputt} Du bekommst ${LOESUNG} Punkte.`] : ['Keiner hat es erraten', `${kaputt} ${nm(v, v.von)} bekommt ${LOESUNG} Punkte.`];
}
export const points = (n) => (n === 1 ? '1 Punkt' : `${n} Punkte`);

export function rulesHTML(c) {
  const schnee = c.bild === 'schneemann';
  return `<h3>So geht es</h3>
<p>${c.quelle === 'computer' ? 'Der Computer nimmt ein Wort aus seiner Liste, ihr ratet alle.' : 'Reihum denkt sich einer ein Wort aus, die anderen raten.'} Ihr seht nur, wie viele Buchstaben es hat, und den Hinweis dazu.</p>
<p><b>Raten:</b> Wer dran ist, tippt einen Buchstaben an. Stimmt er, wird er überall im Wort aufgedeckt. ${c.weiter === 'nochmal' ? 'Du rätst dann gleich weiter, erst bei einem Fehler kommt der Nächste.' : 'Danach kommt der Nächste dran.'}</p>
<p><b>Ganzes Wort:</b> Du darfst auch sofort das ganze Wort sagen. Ist es falsch, zählt das als ein Fehler.</p>
<p><b>Fehler:</b> ${schnee ? 'Bei jedem Fehler schmilzt der Schneemann ein Stück.' : 'Bei jedem Fehler wächst die Zeichnung.'} Nach ${c.fehler} Fehlern ist das Wort verloren.</p>
<p><b>Punkte:</b> Jeder richtige Buchstabe bringt 1 Punkt. Wer das Wort löst, bekommt ${LOESUNG}, egal ob mit dem letzten Buchstaben oder dem ganzen Wort.${c.quelle === 'computer' ? '' : ` Errät es keiner, bekommt ${LOESUNG} Punkte, wer es sich ausgedacht hat.`}</p>
<p>Ä, Ö, Ü und ß sind eigene Buchstaben.${c.zeit ? ` Für jeden Zug hast du ${c.zeit} Sekunden, danach rät ein Computer für dich.` : ''}</p>`;
}
