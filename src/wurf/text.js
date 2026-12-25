// Noch ein Wurf: alle Sätze am Tisch.
import { shown, gain } from './engine.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const listOf = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
export const steps = (n) => (n === 1 ? '1 Stufe' : n + ' Stufen');
const lanes = (l) => (l.length === 2 && l[0] === l[1] ? 'zweimal auf ' + l[0] : 'auf ' + listOf(l));

// du/er: „Du würfelst“, „Anna würfelt“
const who = (v, i, du, er) => (i === v.me ? 'Du ' + du : v.players[i].name + ' ' + er);

export function eventText(e, v) {
  const w = (du, er) => who(v, e.seat, du, er);
  switch (e.e) {
    case 'roll': return w('würfelst ', 'würfelt ') + listOf(e.dice) + '.';
    case 'climb': return w('steigst ', 'steigt ') + lanes(e.lanes) + '.';
    case 'camp': return w('schlägst ein Lager auf und sicherst ', 'schlägt ein Lager auf und sichert ') + steps(e.n) + '.';
    case 'bust': return e.n ? w('rutschst ab und verlierst ', 'rutscht ab und verliert ') + steps(e.n) + '.' : e.seat === v.me ? 'Kein Paar passt, dein Zug ist vorbei.' : `Kein Paar passt, ${v.players[e.seat].name} setzt aus.`;
    case 'peak': return w('eroberst den Gipfel ', 'erobert den Gipfel ') + e.lane + '.';
    case 'win': return winText(v, e.seats);
    default: return '';
  }
}

export function winText(v, seats) {
  if (seats.length === 1) return who(v, seats[0], 'gewinnst!', 'gewinnt!');
  return listOf(seats.map((i) => (i === v.me ? 'du' : v.players[i].name))).replace(/^du/, 'Du') + (seats.includes(v.me) ? ' gewinnt gemeinsam!' : ' gewinnen gemeinsam!');
}

export function todoText(v) {
  const mine = v.turn === v.me;
  const name = v.players[v.turn].name;
  if (v.phase === 'end') return winText(v, v.winners);
  if (v.phase === 'bust') return eventText({ e: 'bust', seat: v.turn, n: gain(v) }, v);
  if (v.phase === 'start') return mine ? 'Du bist dran.' : name + ' ist dran.';
  if (v.sel === null) return mine ? 'Such dir ein Paar aus.' : name + ' sucht ein Paar aus.';
  const on = Object.keys(shown(v));
  if (mine) return on.length === 1 ? `Dein Kletterer steht auf ${on[0]}.` : `Deine Kletterer stehen auf ${listOf(on)}.`;
  return `${name} klettert auf ${listOf(on)}.`;
}

export function rulesHTML(cfg) {
  const n = { 2: 'zwei', 3: 'drei', 4: 'vier' }[cfg.peaks];
  return `<h3>So geht es</h3>
<p>Wer zuerst ${n} Gipfel erobert, gewinnt. Elf Wege führen den Berg hinauf, einer für jede Summe von 2 bis 12.</p>
<ol>
<li><b>Würfeln.</b> Du wirfst vier Würfel und teilst sie in zwei Paare. Jede Summe bringt einen Kletterer auf ihrem Weg eine Stufe höher.</li>
<li><b>Drei Kletterer.</b> Mehr als drei Wege kannst du in einem Zug nicht nehmen. Passen beide Paare, steigst du auf beiden. Passt nur eins, dann nur dort.</li>
<li><b>Weiter oder aufhören.</b> Nach jedem Wurf entscheidest du: weiter klettern oder ein Lager aufschlagen. Das Lager sichert deine Stufen, dann ist der Nächste dran.</li>
<li><b>Abrutschen.</b> Passt nach einem Wurf kein Paar mehr, rutschst du auf deine letzten Lager zurück, und dein Zug ist vorbei.</li>
<li><b>Gipfel.</b> Ein Gipfel gehört dir, sobald du oben ein Lager aufschlägst. Der Weg ist dann für alle zu, und die anderen verlieren ihre Lager dort.</li>
</ol>
<p>${cfg.jump ? 'Stufen, auf denen schon jemand lagert, werden übersprungen.' : 'Auf einer Stufe dürfen mehrere lagern.'} Sind alle Wege vergeben, gewinnen die meisten Gipfel.</p>
<p>Die Mitte kommt oft, hat aber lange Wege. 2 und 12 kommen selten, dafür reichen drei Stufen.</p>`;
}
