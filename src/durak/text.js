// Durak: Texte am Tisch und die Regeln in einfachen Worten.
import { nameOf } from '../names.js';
import { FOOL } from './config.js';
import { cardName, SUIT_NAMES, rankOf, rankName, suitOf, isCard } from './cards.js';

export const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const FOOL_HTML = esc(FOOL);
export const cards = (n) => (n === 1 ? '1 Karte' : `${n} Karten`);
// „die Herz-Acht“, „den Karo-Buben“, „das Pik-Ass“
export function theCard(id) {
  const r = rankOf(id); const s = SUIT_NAMES[suitOf(id)];
  if (r === 11) return `den ${s}-Buben`;
  if (r === 13) return `den ${s}-König`;
  if (r === 14) return `das ${s}-Ass`;
  return `die ${s}-${rankName(r)}`;
}
export const listCards = (ids) => { const t = ids.map(cardName); return t.length > 1 ? `${t.slice(0, -1).join(', ')} und ${t[t.length - 1]}` : t[0] || ''; };

// Ein Satz je Ereignis, null = nicht erwähnen. Kommt aus einer geprüften Sicht (looksRight).
export function eventText(e, v) {
  const me = (i) => i === v.me;
  const nm = (i) => (v.players[i] ? v.players[i].name : 'Jemand');
  const du = (i, mine, other) => (me(i) ? 'Du ' + mine : nm(i) + ' ' + other);
  const ids = Array.isArray(e.cards) ? e.cards : [];
  switch (e.e) {
    case 'deal': return `Runde ${e.round}: ${SUIT_NAMES[suitOf(e.up)]} ist Trumpf.`;
    case 'start': return isCard(e.card) ? `${me(e.seat) ? 'Du hast' : nm(e.seat) + ' hat'} mit ${cardName(e.card)} den niedrigsten Trumpf und ${me(e.seat) ? 'beginnst' : 'beginnt'}.` : du(e.seat, 'beginnst.', 'beginnt.');
    case 'lay': return e.first ? `${du(e.seat, 'greifst', 'greift')} ${me(e.to) ? 'dich' : nm(e.to)} mit ${listCards(ids)} an.` : `${du(e.seat, 'legst', 'legt')} ${listCards(ids)} nach.`;
    case 'beat': return `${du(e.seat, 'schlägst', 'schlägt')} ${cardName(e.on)} mit ${cardName(e.card)}.`;
    case 'shift': return `${du(e.seat, 'schiebst', 'schiebt')} mit ${listCards(ids)} an ${me(e.to) ? 'dich' : nm(e.to)} weiter.`;
    case 'take': return du(e.seat, 'nimmst auf.', 'nimmt auf.');
    case 'took': return `${du(e.seat, 'nimmst', 'nimmt')} ${cards(ids.length)}.`;
    case 'beaten': return `${du(e.seat, 'hast', 'hat')} alles geschlagen.`;
    case 'draw': return isCard(e.up) ? `${du(e.seat, 'ziehst', 'zieht')} den offenen Trumpf. Der Stapel ist leer.` : null;
    case 'swap': return `${du(e.seat, 'tauschst', 'tauscht')} ${cardName(e.low)} gegen ${cardName(e.card)}.`;
    case 'out': return du(e.seat, 'bist alle Karten los!', 'ist alle Karten los.');
    case 'end': return endText(v, e.seat);
    default: return null;
  }
}
export function endText(v, durak) {
  if (durak === null || durak === undefined) return `Unentschieden, niemand ist der ${FOOL}.`;
  return durak === v.me ? `Du bist der ${FOOL}!` : `${v.players[durak].name} ist der ${FOOL}!`;
}

export function rulesHTML(cfg, size) {
  const li = (x) => `<li>${x}</li>`;
  const low = { 24: 'Neun', 36: 'Sechs', 52: 'Zwei' }[cfg.deck];
  const begin = { links: `Danach beginnt immer der Spieler links vom letzten ${FOOL_HTML}.`, durak: `Danach wird immer der letzte ${FOOL_HTML} zuerst angegriffen.`, trumpf: 'So beginnt auch jede weitere Runde.' }[cfg.start];
  return `<h3>So geht ${esc(nameOf('durak'))}</h3>
<p>Werde deine Karten los. Wer am Ende als Einziger noch welche hat, ist der ${FOOL_HTML}, also der Dumme.</p>
<h4>Angreifen und schlagen</h4><ul>
${li('Wer angreift, legt seinem linken Nachbarn eine Karte hin, auf Wunsch auch mehrere mit gleichem Wert.')}
${li('Der Nachbar schlägt jede Karte einzeln: mit einer höheren in derselben Farbe oder mit Trumpf. Trumpf schlägt nur ein höherer Trumpf.')}
${li(cfg.others ? 'Der Angreifer und alle anderen dürfen nachlegen, aber nur Werte, die schon auf dem Tisch liegen.' : 'Der Angreifer darf nachlegen, aber nur Werte, die schon auf dem Tisch liegen.')}
${li('Es liegen höchstens sechs Angriffskarten, und nie mehr, als der Angegriffene zu Beginn auf der Hand hatte.')}
${cfg.shift ? li('<b>Weiterschieben:</b> Solange noch nichts geschlagen ist, darf man eine Karte mit gleichem Wert dazulegen. Dann muss der Nächste alles schlagen, wenn er genug Karten hat.') : ''}
</ul><h4>Danach</h4><ul>
${li('Alles geschlagen? Die Karten sind aus dem Spiel, und der Verteidiger greift als Nächster an.')}
${li('Nicht alles geschlagen? Er nimmt alle Karten vom Tisch auf und setzt mit dem Angreifen einmal aus.')}
${li(`Dann ziehen alle vom Stapel nach, bis sie wieder ${cards(size)} haben. Der Angreifer zieht zuerst, der Verteidiger zuletzt.`)}
</ul><h4>Karten und Trumpf</h4><ul>
${li(`Ihr spielt mit ${cfg.deck} Karten, von der ${low} bis zum Ass. Die offene Karte unter dem Stapel zeigt den Trumpf und wird als Letzte gezogen.`)}
${cfg.swap ? li(`<b>Tauschen:</b> Wer die Trumpf-${low} gezogen hat, darf sie gegen den offenen Trumpf tauschen, solange der Stapel noch liegt.`) : ''}
${li(`In der ersten Runde beginnt, wer den niedrigsten Trumpf hat. ${begin}`)}
${li('Werden die letzten Spieler gleichzeitig fertig, ist es unentschieden.')}
${cfg.until ? li(`Die Partie ist vorbei, sobald jemand ${cfg.until}-mal ${FOOL_HTML} war.`) : ''}
</ul>`;
}

// Was gerade zu tun ist: große Zeile und kleine Zeile. on: die offene Karte, um die es gerade geht.
export function taskText(v, on = null) {
  const nm = (i) => v.players[i].name;
  const L = v.legal || {};
  const T = (big, small = '') => ({ big, small });
  if (v.stage === 'end') return T(endText(v, v.result && v.result.durak));
  const mine = v.me !== null;
  if (mine && v.players[v.me].out) return T('Du bist alle Karten los!', `Die anderen spielen noch aus, wer der ${FOOL} ist.`);
  const def = v.def === v.me; const att = v.att === v.me;
  if (v.stage === 'lead') {
    if (att) return T(`Greif ${nm(v.def)} an!`, 'Eine Karte, oder mehrere mit gleichem Wert.');
    return T(`${nm(v.att)} ist dran.`, `Greift gleich ${def ? 'dich' : nm(v.def)} an.`);
  }
  if (v.stage === 'beat') {
    const open = v.table.filter((p) => p.d === null).map((p) => p.a);
    if (!def) return T(`${nm(v.def)} verteidigt sich.`, L.lay && L.lay.length ? 'Du kannst schon nachlegen.' : '');
    const a = open.includes(on) ? on : open[0];
    const shift = L.shift && L.shift.length ? ' Oder schieb weiter.' : '';
    const big = `Schlag ${theCard(a)}!`;
    if (!L.beat || !L.beat[a] || !L.beat[a].length) return T(big, shift ? 'Keine Karte passt.' + shift : 'Keine Karte passt, du musst aufnehmen.');
    const s = suitOf(a);
    return T(big, `Höheres ${SUIT_NAMES[s]}${s === v.trump ? '' : ' oder ' + SUIT_NAMES[v.trump]}.${shift || (open.length > 1 ? ` ${open.length} sind offen.` : '')}`);
  }
  const more = v.taking ? `Gibst du ${nm(v.def)} noch etwas mit?` : 'Willst du nachlegen?';
  const calm = v.taking ? `${def ? 'Du nimmst' : nm(v.def) + ' nimmt'} auf.` : `${def ? 'Du hast' : nm(v.def) + ' hat'} alles geschlagen.`;
  if (!def && L.act && L.lay.length) return T(more, 'Nur Werte, die schon auf dem Tisch liegen.');
  if (!def && mine && v.done) return T('Du bist fertig.', v.cfg.others ? 'Vielleicht legt noch jemand nach.' : '');
  if (def) return T(calm, v.taking ? 'Vielleicht bekommst du noch etwas dazu.' : 'Vielleicht legt noch jemand nach.');
  return T(calm, L.act ? 'Du kannst nichts nachlegen.' : '');
}
