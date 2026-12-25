// Alle Texte des Spiels.
import { nameOf } from '../names.js';
import { cardSVG } from '../ui/karten.js';
import { describe } from './eval.js';
import { BLINDS } from './config.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const GAME = nameOf('poker');
export const listText = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
export const plus = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
export const chipsText = (n) => `${n} Chips`;

// Wurde mit diesem Einsatz die Runde eröffnet (setzt 40) oder erhöht (erhöht auf 80)?
export function opened(v, seat) {
  let i = v.acts.length - 1;
  while (i >= 0 && !(v.acts[i][0] === seat && v.acts[i][1] === 'hoch')) i--;
  return i >= 0 && v.acts[i][3] > 0 && !v.acts.slice(0, i).some((a) => a[1] === 'hoch' && a[3] === v.acts[i][3]);
}
// Was ein Platz zuletzt getan hat, für das Schild.
export function actText(v, i) {
  if (v.folded[i]) return v.dealt[i] ? 'gepasst' : '';
  const l = v.last[i];
  if (!l) return v.street === 0 && v.phase === 'spiel' ? (i === v.big ? 'großer Einsatz' : i === v.small ? 'kleiner Einsatz' : '') : '';
  if (l.all) return 'setzt alles';
  return l.t === 'schieb' ? 'schiebt' : l.t === 'mit' ? 'geht mit' : opened(v, i) ? `setzt ${l.to}` : `erhöht auf ${l.to}`;
}

export const short = (v) => v.cfg.deck === 36;
export const handOf = (v, cards) => describe([...cards, ...v.board], short(v));

// Ausgang der Hand: [Zeile, Zeile, …]. name(i) liefert den Namen eines Platzes.
export function resultLines(v, name) {
  const { pots, fold } = v.res; const you = (i) => i === v.me;
  const who = (list) => listText(list.map((i) => (you(i) ? 'du' : name(i))).sort((a, b) => (b === 'du') - (a === 'du')));
  const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const verb = (list, one, two, many) => (list.length > 1 ? (list.some(you) ? two : many) : you(list[0]) ? one[0] : one[1]);
  const same = pots.every((p) => p.win.join() === pots[0].win.join());
  if (same) {
    const w = pots[0].win; const sum = pots.reduce((a, p) => a + p.amount, 0);
    const first = w.length > 1 ? `${up(who(w))} ${verb(w, [], 'teilt', 'teilen')} ${sum}` : `${up(who(w))} ${verb(w, ['gewinnst', 'gewinnt'])} ${sum}`;
    return [first, fold ? 'Alle anderen haben gepasst.' : v.shown[w[0]] ? `mit ${withText(v, w[0])}` : ''];
  }
  return pots.map((p, k) => `${k ? (pots.length > 2 ? `Nebentopf ${k}` : 'Nebentopf') : 'Haupttopf'} ${p.amount}: ${who(p.win)}`);
}
const withText = (v, i) => { const t = handOf(v, v.shown[i]).text; return t.startsWith('Höchste Karte') ? t.replace('Höchste', 'höchster') : t; };

const EXAMPLES = [
  ['Royal Flush', '10 bis Ass in einer Farbe', 'h10 hB hD hK hA'], ['Straight Flush', 'fünf in Folge in einer Farbe', 'p6 p7 p8 p9 p10'], ['Vierling', 'vier gleiche', 'h9 p9 k9 r9 hK'],
  ['Full House', 'drei gleiche und zwei gleiche', 'hD pD kD r7 h7'], ['Flush', 'fünf in einer Farbe', 'r6 r8 r10 rB rA'], ['Straße', 'fünf in Folge', 'h7 k8 p9 r10 hB'],
  ['Drilling', 'drei gleiche', 'h8 p8 k8 rK h6'], ['Zwei Paare', '', 'hK pK k7 r7 h9'], ['Paar', '', 'h10 p10 kA r8 h6'], ['Höchste Karte', '', 'hA pB k9 r8 h6'],
];
export function rulesHTML(cfg) {
  const li = (l) => `<ul>${l.filter(Boolean).map((t) => `<li>${t}</li>`).join('')}</ul>`;
  const ex = EXAMPLES.slice(); if (cfg.deck === 36) [ex[3], ex[4]] = [ex[4], ex[3]];
  return `<h3>${esc(GAME)}</h3>
<p>Jeder hat zwei eigene Karten, in der Mitte kommen fünf für alle dazu. Das beste Blatt aus fünf Karten gewinnt den Topf. Gespielt wird nur mit Spielchips.</p>
<h4>Eine Hand</h4>
${li([
    `Links vom Geber (D) setzt einer den kleinen, der Nächste den großen Pflichteinsatz${cfg.step ? `. Am Anfang ${BLINDS[0].join(' und ')}, alle ${cfg.step} Hände mehr` : `: ${BLINDS[0].join(' und ')}`}.`,
    'Gesetzt wird viermal: nach den eigenen Karten, nach den ersten drei in der Mitte, nach der vierten und nach der fünften.',
    '<b>Passen:</b> Karten weg, dein Einsatz bleibt im Topf. <b>Mitgehen:</b> so viel setzen wie der Höchste. <b>Schieben:</b> nichts setzen, wenn niemand gesetzt hat. <b>Erhöhen:</b> mindestens so viel mehr wie beim letzten Mal.',
    'Bleibt nur einer übrig, gewinnt er, ohne seine Karten zu zeigen.',
    'Wer nicht genug hat, setzt alles und spielt nur um den Teil, den er mitgegangen ist. Um den Rest geht es im Nebentopf.',
    'Bei gleichem Blatt wird geteilt. Die Farbe entscheidet nie.',
  ])}
<h4>Ende</h4>
<p>${cfg.end ? `Nach ${cfg.end} Minuten wird die Hand fertig gespielt, dann gewinnt, wer die meisten Chips hat.` : 'Wer alle Chips hat, gewinnt.'} ${cfg.buy ? `Wer nichts mehr hat, darf ${cfg.buy === 1 ? 'einmal' : cfg.buy + '-mal'} neue ${cfg.stack} Chips holen.${cfg.end ? ' Sie werden am Ende abgezogen.' : ''}` : 'Wer nichts mehr hat, ist raus.'}</p>
<h4>Was schlägt was? Oben ist am stärksten.</h4>
<ol class="pk-ex">${ex.map(([n, d, c]) => `<li><span><b>${n}</b>${d ? `<small>${d}</small>` : ''}</span><i>${c.split(' ').map(cardSVG).join('')}</i></li>`).join('')}</ol>
${cfg.deck === 36 ? '<p>Ihr spielt ohne 2 bis 5. Deshalb schlägt ein Flush das Full House, und die kleinste Straße ist Ass, 6, 7, 8, 9.</p>' : '<p>Das Ass zählt bei der Straße auch als 1: Ass, 2, 3, 4, 5.</p>'}`;
}
