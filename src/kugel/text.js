// Kugelschieber: alle Sätze. Ohne Browser, damit die Tests sie prüfen können.
// v ist die Sicht aus rules.js, dazu me (0, 1 oder null für Zuschauer), players [{ name }] und away.
import { CELLS, GOALS, QUIET, WARN, shove, untilBreak } from './scholle.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NUM = ['keine', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const num = (n) => NUM[n] || String(n);
const up = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const ANIMAL = [
  { one: 'Pinguin', many: 'Pinguine', a: 'ein Pinguin', an: 'einen Pinguin', the: 'Der Pinguin', last: 'Der hintere' },
  { one: 'Walross', many: 'Walrosse', a: 'ein Walross', an: 'ein Walross', the: 'Das Walross', last: 'Das hintere' },
];
const some = (n, seat) => (n === 1 ? ANIMAL[seat].a : `${num(n)} ${ANIMAL[seat].many}`);
const them = (n, seat) => (n === 1 ? ANIMAL[seat].an : `${num(n)} ${ANIMAL[seat].many}`);

const AGAIN = 'Tipp auf „Schubsen“ oder noch einmal auf den Pfeil.';
export function preview(v, seat, { group, dir }) {
  const res = shove(v.cells, v.size, seat, group, dir);
  const n = group.length; const foe = 1 - seat;
  const big = up(res.pushed ? `${some(n, seat)} schieben ${them(res.pushed, foe)}.` : `${some(n, seat)} ${n === 1 ? 'rutscht' : 'rutschen'} weiter.`);
  return { big, small: res.fell >= 0 ? `${res.pushed === 1 ? ANIMAL[foe].the : ANIMAL[foe].last} fällt ins Wasser.` : AGAIN };
}

function news(v, name) {
  const l = v.last;
  if (!l) return null;
  if (v.broke) return `Der Rand ist abgebrochen. ${v.broke.length ? `${v.broke.length === 1 ? 'Eine Kugel ging' : `${up(num(v.broke.length))} Kugeln gingen`} baden.` : 'Zum Glück stand dort keiner.'}`;
  if (l.seat === v.turn) return `${name(1 - v.turn)} ${1 - v.turn === v.me ? 'kannst' : 'kann'} nicht ziehen und setzt aus.`;
  const has = `${name(l.seat)} ${l.seat === v.me ? 'hast' : 'hat'}`;
  if (l.fell) return `${has} ${ANIMAL[1 - l.seat].an} ins Wasser geschubst.`;
  if (l.pushed) return `${has} ${them(l.pushed, 1 - l.seat)} geschoben.`;
  return null;
}

// Die zwei Zeilen unter der Scholle. sel ist die Wahl aus wahl.js.
export function headline(v, sel = null) {
  const name = (seat) => (seat === v.me ? 'Du' : v.players[seat].name);
  if (v.phase === 'end') {
    if (v.winner === null) return { big: 'Unentschieden', small: 'Auf beiden Seiten sind gleich viele baden gegangen.' };
    const n = v.out[v.winner];
    return { big: v.winner === v.me ? 'Du gewinnst!' : `${name(v.winner)} gewinnt`, small: `${up(some(n, 1 - v.winner))} ${n === 1 ? 'ist' : 'sind'} baden gegangen.` };
  }
  if (v.turn === v.me) {
    if (sel && sel.dir !== null) return preview(v, v.me, sel);
    if (sel && sel.why) return { big: 'So geht es nicht', small: sel.why };
    const n = sel ? sel.group.length : 0;
    if (n) return { big: `${up(some(n, v.me))} gewählt`, small: n === 1 ? 'Tipp auf einen Pfeil oder nimm noch welche dazu.' : 'Tipp auf einen Pfeil oder zieh sie dorthin.' };
    return { big: 'Du bist dran', small: news(v, name) || `Wische über ein bis drei ${ANIMAL[v.me].many}.` };
  }
  return { big: `${name(v.turn)} ist dran`, small: news(v, name) || (v.me === null ? 'Du schaust zu.' : v.bots[v.turn] ? 'Der Computer überlegt.' : '') };
}

// Zeile unter dem Namen des Spiels. hot: Der Rand bricht bald.
export function subline(v) {
  const left = untilBreak(v);
  if (left !== null && left <= WARN) return { text: left === 1 ? 'Nach dem nächsten Zug bricht der Rand' : `Noch ${left} Züge, dann bricht der Rand`, hot: true };
  return { text: `Runde ${v.round}, ${num(GOALS[v.cfg.ziel])} im Wasser gewinnen`, hot: false };
}

export function cellLabel(v, c, flip) {
  const [q, r] = CELLS[flip ? CELLS.length - 1 - c : c];
  const x = v.cells[c];
  return `Reihe ${r + 5}, Platz ${q - Math.max(-4, -4 - r) + 1}, ${x === null ? 'frei' : ANIMAL[x].one}`;
}

// Zeilen über der Scholle, wenn jemand fehlt.
export function notices(v, lost = false) {
  if (lost) return [{ text: 'Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.' }];
  return [0, 1].flatMap((seat) => {
    if (!v.away[seat]) return [];
    if (seat === v.me) return [{ text: 'Gerade spielt ein Computer für dich.', act: 'back', label: 'Selbst weiterspielen' }];
    return [{ text: v.away[seat] === 'offline' ? `${v.players[seat].name} ist gerade nicht da. Solange spielt ein Computer.` : `Für ${v.players[seat].name} spielt gerade ein Computer.` }];
  });
}

export function rulesHTML(cfg) {
  const goal = num(GOALS[cfg.ziel]);
  return `<h3>So geht’s</h3>
<p>Pinguine und Walrosse streiten sich um eine Eisscholle. Wer zuerst ${goal} vom anderen ins Wasser schubst, gewinnt die Runde.</p>
<h4>Ein Zug</h4><p>Du bewegst eine, zwei oder drei deiner Kugeln, die in einer Reihe direkt nebeneinander liegen. Alle rutschen zusammen ein Feld weiter, längs oder seitwärts.</p>
<h4>Schieben</h4><p>Längs darfst du den anderen vor dir herschieben, wenn deine Reihe länger ist: zwei schieben eine, drei schieben bis zu zwei. Dahinter muss ein freies Feld liegen oder das Wasser. Seitwärts geht es nur auf freie Felder.</p>
<h4>Bedienen</h4><p>Wische über deine Kugeln oder tipp sie an. Tipp dann auf einen Pfeil und auf „Schubsen“. Du kannst die Kugeln auch gleich in die Richtung ziehen.</p>
${cfg.rand === 'bricht' ? `<h4>Der Rand bricht</h4><p>Fällt ${QUIET} Züge lang niemand ins Wasser, bricht der äußere Ring der Scholle ab. Wer dann dort steht, geht baden, und das zählt für den anderen. In den letzten ${WARN} Zügen davor siehst du Risse.</p>` : ''}
<h4>Nächste Runde</h4><p>Wer in der ersten Runde anfängt, wird ausgelost. Danach wechselt ihr euch ab.</p>`;
}
