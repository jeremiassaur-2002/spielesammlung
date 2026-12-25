// Mühle: alle Sätze. Ohne Browser, damit die Tests sie prüfen können.
// v ist die Sicht aus rules.js, dazu me (0, 1 oder null für Zuschauer), players [{ name }] und away.
import { LONG, count, inMill, jumps, takeable, targets } from './brett.js';
import { TIPS_PER_ROUND } from './rules.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const GRAIN = ['Weizen', 'Roggen'];
const RING = ['Außen', 'Mitte', 'Innen'];
const SIDE = ['oben links', 'oben', 'oben rechts', 'rechts', 'unten rechts', 'unten', 'unten links', 'links'];
export const spotName = (c) => `${RING[Math.floor(c / 8)]} ${SIDE[c % 8]}`;
export const cellLabel = (v, c) => `${spotName(c)}, ${v.cells[c] === null ? 'frei' : `${GRAIN[v.cells[c]]}brötchen${inMill(v.cells, c) ? ' in einer Mühle' : ''}`}`;

const TIP = {
  muehle: ['Hier geht eine Mühle zu!', 'Der Tipp zeigt dir den Zug.'],
  sperren: ['Hier musst du sperren!', 'Sonst schließt der andere dort eine Mühle.'],
  nimm: ['Nimm das markierte weg', 'Das tut dem anderen am meisten weh.'],
  gut: ['Der markierte Zug ist gut', 'So stehst du am besten.'],
};

function ending(v, name) {
  if (v.winner === null) return { big: 'Unentschieden', small: v.why === 'dreimal' ? 'Dreimal lag alles genau gleich.' : `${LONG / 2} Züge lang hat keiner eine Mühle geschlossen.` };
  const lost = 1 - v.winner; const you = lost === v.me;
  const who = you ? 'Du' : name(lost);
  const small = { steine: `${who} ${you ? 'hast' : 'hat'} nur noch zwei Brötchen.`, fest: `${who} ${you ? 'kannst' : 'kann'} kein Brötchen mehr bewegen.`, auf: `${who} ${you ? 'hast' : 'hat'} aufgegeben.` }[v.why];
  return { big: v.winner === v.me ? 'Du gewinnst!' : `${name(v.winner)} gewinnt`, small };
}

// Was der letzte Zug gebracht hat, aus Sicht des Lesers.
function news(v, name) {
  const l = v.last;
  if (!l || !l.took.length) return '';
  const n = l.took.length === 1 ? 'ein Brötchen' : 'zwei Brötchen';
  if (l.seat === v.me) return `Du hast ${n} weggenommen.`;
  return v.me === null ? `${name(l.seat)} hat ${n} weggenommen.` : `${name(l.seat)} hat dir ${n} weggenommen.`;
}

// Die zwei Zeilen unter dem Stein. sel: gewählter Punkt, pick: Stein zum Wegnehmen.
export function headline(v, { sel = null, pick = null } = {}) {
  const name = (seat) => v.players[seat].name;
  if (v.phase === 'end') return ending(v, name);
  const foe = 1 - v.turn;
  if (v.take) {
    const all = v.last.took.length ? 'Noch eins!' : v.last.mills.length > 1 ? 'Zwei Mühlen auf einmal!' : 'Mühle!';
    if (v.turn !== v.me) return { big: all === 'Noch eins!' ? 'Mühle!' : all, small: `${name(v.turn)} nimmt ${v.me === null ? name(foe) : 'dir'} ${v.take > 1 ? 'zwei' : 'ein'} Brötchen weg.` };
    if (v.hint && v.hint.why && pick === v.hint.at) return { big: TIP.nimm[0], small: TIP.nimm[1] };
    const free = takeable(v.cells, foe).some((c) => !inMill(v.cells, c));
    return { big: all, small: free ? `Nimm ${name(foe)} ${v.take > 1 ? 'zwei' : 'ein'} Brötchen weg.` : `Bei ${name(foe)} liegen alle in Mühlen, nimm irgendeins.` };
  }
  if (v.turn !== v.me) return { big: `${name(v.turn)} ist dran`, small: news(v, name) || (v.me === null ? 'Du schaust zu.' : v.hint ? `${name(v.turn)} hat sich einen Tipp geholt.` : v.bots[v.turn] ? 'Der Computer überlegt.' : '') };
  if (v.hint && v.hint.why) return { big: TIP[v.hint.why][0], small: TIP[v.hint.why][1] };
  const big = 'Du bist dran';
  if (v.hand[v.me]) return { big, small: news(v, name) || `Leg ${v.hand[v.me] === 1 ? 'dein letztes' : 'ein'} Brötchen auf einen freien Punkt.` };
  if (sel !== null) return { big, small: targets(v, v.me, sel).length ? (jumps(v, v.me) ? 'Spring auf einen freien Punkt.' : 'Tipp auf einen gelben Punkt.') : 'Das Brötchen ist eingesperrt, nimm ein anderes.' };
  return { big, small: jumps(v, v.me) ? 'Du hast noch drei Brötchen und darfst springen.' : news(v, name) || 'Schieb ein Brötchen zum nächsten Punkt.' };
}

// Zeile unter dem Namen des Spiels. hot: Bald ist es unentschieden.
export function subline(v) {
  const rest = Math.ceil((LONG - v.quiet) / 2);
  if (v.phase === 'play' && rest <= 10) return { text: rest === 1 ? 'Nächster Zug ohne Mühle: unentschieden' : `Noch ${rest} Züge bis unentschieden`, hot: true };
  return { text: v.round === 1 ? 'Weizen gegen Roggen' : `Runde ${v.round}, Weizen gegen Roggen`, hot: false };
}
export function stock(v, seat) {
  const n = v.hand[seat]; const on = count(v.cells, seat);
  return n ? `${GRAIN[seat]}, noch ${n} im Korb` : `${GRAIN[seat]}, noch ${on}`;
}

// Warum ein Tipp aufs Brett gerade nichts bringt, sonst null.
export function refusal(v, c, sel = null) {
  const x = v.cells[c]; const me = v.me; const foe = v.players[1 - me].name;
  if (v.take) return x === 1 - me ? (takeable(v.cells, 1 - me).includes(c) ? null : 'Das liegt in einer Mühle und ist geschützt.') : `Nimm ${foe} erst ein Brötchen weg.`;
  if (v.hand[me]) return x === null ? null : 'Der Punkt ist besetzt. Erst wenn der Korb leer ist, wird gezogen.';
  if (x === me) return null;
  if (sel === null) return x === null ? 'Tipp zuerst auf eins deiner Brötchen.' : `Das gehört ${foe}.`;
  return targets(v, me, sel).includes(c) ? null : x === null ? 'Du darfst nur bis zum nächsten Punkt.' : 'Der Punkt ist besetzt.';
}

export const tipLabel = ({ tips, me }) => (!tips || me === null ? 'Tipp' : tips[me] ? `Tipp, noch ${tips[me]}` : 'Kein Tipp mehr');

// Zeilen über dem Stein, wenn jemand fehlt.
export function notices(v, lost = false) {
  if (lost) return [{ text: 'Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.' }];
  return [0, 1].flatMap((seat) => {
    if (!v.away[seat]) return [];
    if (seat === v.me) return [{ text: 'Gerade spielt ein Computer für dich.', act: 'back', label: 'Selbst weiterspielen' }];
    return [{ text: v.away[seat] === 'offline' ? `${v.players[seat].name} ist gerade nicht da. Solange spielt ein Computer.` : `Für ${v.players[seat].name} spielt gerade ein Computer.` }];
  });
}

export function rulesHTML(cfg) {
  const tips = { aus: '', drei: `Jede Runde hast du ${TIPS_PER_ROUND} Tipps.`, immer: 'Tipps kannst du dir so oft holen, wie du willst.' }[cfg.tipps];
  return `<h3>So geht’s</h3>
<p>Drei Brötchen nebeneinander auf einer Linie sind eine Mühle. Wer eine schließt, nimmt dem anderen ein Brötchen weg. Hat einer nur noch zwei oder kann keins mehr bewegen, hat er verloren.</p>
<h4>Erst legen</h4><p>Jeder hat neun Brötchen im Korb. Ihr legt abwechselnd eins auf einen freien Punkt.</p>
<h4>Dann ziehen</h4><p>Ist dein Korb leer, schiebst du ein Brötchen auf einer Linie zum nächsten freien Punkt. Du kannst es antippen oder mit dem Finger ziehen. ${cfg.springen === 'ja' ? 'Hast du nur noch drei, darfst du auf jeden freien Punkt springen.' : 'Springen gibt es in dieser Partie nicht, auch nicht mit nur noch drei.'}</p>
<h4>Wegnehmen</h4><p>Brötchen in einer Mühle sind geschützt. Nur wenn der andere sonst keine hat, darfst du auch dort eins nehmen. Schließt du mit einem Zug zwei Mühlen, nimmst du ${cfg.doppel === 'zwei' ? 'zwei' : 'trotzdem nur eins'} weg. Eine Mühle darfst du öffnen und später wieder schließen, das zählt jedes Mal.</p>
<h4>Unentschieden</h4><p>Wenn dreimal alles genau gleich liegt oder ${LONG / 2} Züge lang keiner eine Mühle schließt.</p>
${tips ? `<h4>Tipps</h4><p>${tips} Der andere sieht, dass du einen nimmst, aber nicht welchen.</p>` : ''}
<h4>Nächste Runde</h4><p>Wer in der ersten Runde anfängt, wird ausgelost. Danach wechselt ihr euch ab.</p>`;
}
