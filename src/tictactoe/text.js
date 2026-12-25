// Tic Tac Toe: alle Sätze und kleinen Bausteine. Ohne Browser, damit die Tests sie prüfen können.
// v ist hier die Sicht aus rules.js, dazu me (0, 1 oder null für Zuschauer) und players [{ name }].
import { PENS, TIPS_PER_ROUND, legalCells } from './rules.js';
import { isBig, openField } from './board.js';
import { icon, tallySVG, pencil, ICON } from './art.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PLACE = ['oben links', 'oben in der Mitte', 'oben rechts', 'links in der Mitte', 'in der Mitte', 'rechts in der Mitte', 'unten links', 'unten in der Mitte', 'unten rechts'];
const LABEL = ['oben links', 'oben Mitte', 'oben rechts', 'Mitte links', 'Mitte', 'Mitte rechts', 'unten links', 'unten Mitte', 'unten rechts'];
const SIGN = ['Kreuz', 'Kreis'];

const HINT = {
  sieg: ['Hier gewinnst du!', 'Der Tipp zeigt dir das Kästchen.'],
  feld: ['Hol dir dieses Feld!', 'Das markierte Kästchen macht die drei voll.'],
  sperren: ['Hier musst du sperren!', 'Sonst macht der andere dort drei voll.'],
  gut: ['Nimm das markierte Kästchen', 'Dort stehst du am besten.'],
};

function ending(v, name) {
  const big = isBig(v);
  const n = (x) => (big ? v.fields.filter((f) => f === x).length : 0);
  if (v.winner === null) return { big: 'Unentschieden', small: big && v.cfg.voll === 'mehr' ? 'Ihr habt gleich viele Felder.' : big ? 'Keiner hat drei Felder in einer Reihe.' : 'Keiner hat drei in einer Reihe.' };
  const small = v.line.length ? (big ? 'Drei Felder in einer Reihe.' : 'Drei in einer Reihe.') : `Mit ${n(v.winner)} zu ${n(1 - v.winner)} Feldern.`;
  return { big: v.winner === v.me ? 'Du gewinnst!' : `${name(v.winner)} gewinnt`, small };
}

// Die zwei Zeilen unter dem Spielfeld.
export function headline(v) {
  const name = (seat) => v.players[seat].name;
  if (v.phase === 'end') return ending(v, name);
  const big = isBig(v);
  if (v.turn === v.me) {
    if (v.hint && v.hint.why) return { big: HINT[v.hint.why][0], small: HINT[v.hint.why][1] };
    const other = name(1 - v.me);
    if (!v.count) return { big: 'Du bist dran', small: 'Fang an, wo du willst.' };
    if (big) return { big: 'Du bist dran', small: v.target === null ? 'Freie Wahl: Du darfst in jedes offene Feld.' : `${other} hat dich ins gelbe Feld geschickt.` };
    return { big: 'Du bist dran', small: `${other} hat ${PLACE[v.last.i]} gemalt.` };
  }
  const small = v.me === null ? 'Du schaust zu.'
    : v.hint ? `${name(v.turn)} hat sich einen Tipp geholt.`
      : v.bots[v.turn] ? 'Der Computer überlegt.'
        : big && v.count ? (v.target === null ? `${name(v.turn)} hat freie Wahl.` : `Du hast ${name(v.turn)} ins gelbe Feld geschickt.`) : '';
  return { big: `${name(v.turn)} ist dran`, small };
}

// Warum ein Kästchen gerade nicht geht, sonst null.
export function refusal(v, i) {
  if (legalCells(v).includes(i)) return null;
  if (v.cells[i] !== null) return 'Das Kästchen ist schon besetzt.';
  if (isBig(v) && !openField(v, Math.floor(i / 9))) return 'Dieses Feld ist schon entschieden.';
  return v.phase === 'play' ? 'Du musst ins gelbe Feld.' : 'Die Runde ist vorbei.';
}

export function cellLabel(v, i) {
  const what = v.cells[i] === null ? 'leer' : SIGN[v.cells[i]];
  return isBig(v) ? `Feld ${LABEL[Math.floor(i / 9)]}, Kästchen ${LABEL[i % 9]}, ${what}` : `${LABEL[i]}, ${what}`;
}

export const tipLabel = ({ tips, me }) => (!tips || me === null ? 'Tipp' : tips[me] ? `Tipp, noch ${tips[me]}` : 'Kein Tipp mehr');

// Zeilen über dem Spielfeld, wenn jemand fehlt.
export function notices(v, { away = [], lost = false } = {}) {
  if (lost) return [{ text: 'Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.' }];
  return [0, 1].flatMap((seat) => {
    if (!away[seat]) return [];
    if (seat === v.me) return [{ text: 'Gerade spielt ein Computer für dich.', act: 'back', label: 'Selbst weiterspielen' }];
    return [{ text: away[seat] === 'offline' ? `${v.players[seat].name} ist gerade nicht da. Solange spielt ein Computer.` : `Für ${v.players[seat].name} spielt gerade ein Computer.` }];
  });
}

// Name und Strichliste eines Spielers. Auf den eigenen Namen tippt man, um den Stift zu wechseln.
export function plateHTML(v, seat) {
  const mine = seat === v.me;
  const tag = mine ? 'button' : 'div';
  const n = v.score[seat];
  return `<${tag} class="pl p${seat}${v.turn === seat ? ' on' : ''}"${mine ? ' type="button" data-ui="pens"' : ''}><span class="nm">${icon(seat)}<b>${mine ? 'Du' : esc(v.players[seat].name)}</b>${mine ? `<i>${ICON.pen}</i>` : ''}</span>${tallySVG(n)}<span class="sr">${n} ${n === 1 ? 'Sieg' : 'Siege'}${mine ? ', Farbe ' + PENS[v.pens[seat]][1] + ' ändern' : ''}</span></${tag}>`;
}

export function pensHTML(v) {
  return `<div class="pens">${PENS.map(([c, name], i) => {
    const on = v.pens[v.me] === i; const theirs = v.pens[1 - v.me] === i; const taken = theirs && !v.bots[1 - v.me];
    const who = on ? 'Du' : theirs ? v.players[1 - v.me].name : '';
    return `<button type="button" data-pen="${i}" class="${on ? 'on' : taken ? 'taken' : ''}" aria-pressed="${on}" aria-label="${name}${who ? ', ' + esc(who) : ''}"${taken ? ' disabled' : ''}>${pencil(c)}<span>${esc(who)}</span></button>`;
  }).join('')}</div>`;
}

export function rulesHTML(cfg) {
  const big = cfg.fassung === 'gross';
  const tips = { aus: '', drei: `Jede Runde hast du ${TIPS_PER_ROUND} Tipps.`, immer: 'Tipps kannst du dir so oft holen, wie du willst.' }[cfg.tipps];
  return `<h3>So geht’s</h3>
${big ? `<p>Neun kleine Felder liegen in einem großen. Wer in einem kleinen Feld drei in einer Reihe hat, dem gehört es. Wer drei kleine Felder in einer Reihe hat, gewinnt die Runde.</p>
<h4>Wohin du darfst</h4><p>Das Kästchen, in das du malst, schickt den anderen ins gleich gelegene Feld. Malst du oben rechts, muss er ins Feld oben rechts. Das Feld ist gelb markiert. Ist es schon entschieden, hat er freie Wahl.</p>
<h4>Wenn alles voll ist</h4><p>Ein volles Feld ohne Reihe gehört keinem. Hat am Ende niemand drei Felder in einer Reihe, ${cfg.voll === 'mehr' ? 'gewinnt, wer mehr Felder hat' : 'ist es unentschieden'}.</p>`
    : '<p>Ihr malt abwechselnd Kreuz und Kreis in ein freies Kästchen. Wer zuerst drei in einer Reihe hat, gewinnt die Runde: waagerecht, senkrecht oder schräg. Ist alles voll, ist es unentschieden.</p>'}
<h4>Malen</h4><p>Tipp ein Kästchen an. Du kannst den Finger auch liegen lassen und verschieben, gemalt wird erst beim Loslassen.</p>
${tips ? `<h4>Tipps</h4><p>${tips} Der andere sieht, dass du einen nimmst, aber nicht welchen.</p>` : ''}
<h4>Nächste Runde</h4><p>Wer in der ersten Runde anfängt, wird ausgelost. Danach wechselt ihr euch ab. Die Striche unter den Namen zählen die Siege.</p>`;
}
