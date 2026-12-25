// Budenbesitzer: alle Texte. Namen von Mitspielern sind fremder Text und gehen vor dem Einsetzen in HTML durch esc.
import { FIELDS, GROUPS, LOHN, LOTS, FARE, ZELT, SET, half, redeemCost, chainCost, tariff, members } from './plan.js';
import { CARDS } from './cards.js';

export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
export const taler = (n) => many(n, 'Taler', 'Taler');
export const nameAt = (v, i) => (v.players[i] ? v.players[i].name : '?');
// Satzanfang („Du“, „Anna“), Verb dazu und Empfänger („dir“, „Anna“)
const who = (v, i) => (i === v.me ? 'Du' : nameAt(v, i));
const dat = (v, i) => (i === v.me ? 'dir' : nameAt(v, i));
const verb = (v, i, you, they) => `${who(v, i)} ${i === v.me ? you : they}`;
const cap = (t) => t[0].toUpperCase() + t.slice(1);
export const lister = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}`);

// ---------- Felder ----------
export const quoted = (f) => (FIELDS[f].k === 'bude' ? `„${FIELDS[f].name}“` : FIELDS[f].k === 'halt' ? `die ${FIELDS[f].name}` : FIELDS[f].name);
// Kurz für enge Stellen: „Geisterbahn“ oder „Waldrand“
export const shortName = (f) => { const w = FIELDS[f].name.split(' '); return FIELDS[f].k === 'halt' ? w[w.length - 1] : w[0]; };
export const groupName = (g) => (g === 'halt' ? 'Festbahn' : GROUPS[g].name);
export const where = (f) => { const x = FIELDS[f]; return { kasse: 'am Kassenhäuschen', los: 'an der Losbude', spiegel: 'im Spiegellabyrinth', wiese: 'auf der Festwiese', ansage: 'bei einer Durchsage', halt: `an der ${x.name}`, bude: `bei „${x.name}“` }[x.k]; };
export const LEVELS = ['ohne Kette', '1 Lichterkette', '2 Lichterketten', '3 Lichterketten', 'Festzelt'];
const SPECIAL = {
  kasse: () => `Jedes Mal, wenn du vorwärts hier vorbeikommst oder landest, bekommst du ${LOHN} Taler Lohn.`,
  los: () => `Such dir eins von drei Losen aus. Eines ist der Hauptgewinn mit ${LOTS[2]} Talern, eines bringt ${LOTS[1]} Taler und eines ist eine Niete.`,
  spiegel: (c) => (c.mirror === 'aussetzen' ? 'Du findest den Ausgang nicht und setzt einmal aus.' : 'Du kommst verkehrt herum wieder heraus. Dein nächster Wurf geht rückwärts, und rückwärts gibt es keinen Lohn.'),
  wiese: (c) => (c.hat ? 'Hier steht der Spendenhut. Was alle an die Kasse zahlen müssen, kommt hinein, und wer hier landet, bekommt alles.' : 'Leg dich ins Gras. Hier passiert nichts.'),
  ansage: () => 'Du hörst eine Durchsage. Was sie bringt, weiß vorher niemand.',
};
export const fieldText = (f, cfg) => (SPECIAL[FIELDS[f].k] ? SPECIAL[FIELDS[f].k](cfg) : FIELDS[f].k === 'halt'
  ? `Wer hier landet, zahlt den Fahrpreis und darf danach zur nächsten Haltestelle mitfahren. Besitzt jemand eine Haltestelle, kostet die Fahrt ${FARE[1]}, bei zwei ${FARE[2]} und bei allen drei ${FARE[3]} Taler.`
  : `Eine Lichterkette kostet hier ${chainCost(f)} Taler, nach drei Ketten kostet auch das Festzelt ${chainCost(f)} Taler.`);

// ---------- Durchsagen ----------
export const CARD_TEXT = {
  finder: ['Ehrlich gefunden', `Im Gebüsch liegt ein Geldbeutel, und du gibst ihn ab. Du bekommst ${CARDS.finder.get} Taler Finderlohn.`],
  zeitung: ['Titelseite', `Die Zeitung bringt ein großes Foto von dir mit Zuckerwatte im Haar. Du bekommst ${CARDS.zeitung.get} Taler.`],
  muell: ['Wohin mit dem Müll?', `Gestern Abend ging es wild zu. Der Kehrdienst kostet dich ${CARDS.muell.pay} Taler.`],
  stempel: ['Ein Stempel fehlt', `Das Ordnungsamt vermisst deinen Antrag auf einen Antrag. Zahle ${CARDS.stempel.pay} Taler.`],
  strom: ['Stromrechnung', `Zahle ${CARDS.strom.perLevel} Taler für jede deiner Lichterketten. Ein Festzelt zählt wie vier.`],
  buchhaltung: ['Sauber gerechnet', `Deine Bücher stimmen auf den Taler genau. Du bekommst ${CARDS.buchhaltung.perStall} Taler für jede deiner Buden und Haltestellen.`],
  kapelle: ['Ein Lied für dich', `Die Blaskapelle spielt, alle klatschen mit. Jeder gibt dir ${CARDS.kapelle.fromAll} Taler.`],
  limo: ['Eine Runde Limo', `Heute lädst du ein. Zahle jedem ${CARDS.limo.toAll} Taler.`],
  pony: ['Ausgebüxtes Pony', 'Du sitzt noch drauf, und es trabt los. Ein Würfel entscheidet, wie weit.'],
  schilder: ['Verdrehte Schilder', 'Jemand hat die Wegweiser umgedreht. Du landest im Spiegellabyrinth.'],
  zaun: ['Loch im Zaun', 'Du schlüpfst durch und stehst plötzlich auf der Festwiese.'],
  glueck: ['Kribbeln in den Fingern', 'Du spürst, dass heute dein Tag ist, und läufst geradewegs zur Losbude.'],
  freikarte: ['Freikarte', 'Du bekommst eine Freikarte. Löse sie ein, wenn du irgendwo Eintritt zahlen müsstest.'],
  elektriker: ['Er schuldet dir was', 'Deine nächste Lichterkette hängt der Elektriker umsonst auf.'],
  pruefer: ['Kassenprüfung', `Wer gerade das meiste Bargeld hat, zahlt ${CARDS.pruefer.richest} Taler.`],
  orchester: ['Benefizkonzert', `Wer gerade das wenigste Bargeld hat, bekommt von jedem ${CARDS.orchester.poorest} Taler.`],
  regen: ['Regenschauer', 'Alle Buden kosten nur den halben Eintritt, bis du wieder dran bist.'],
  ausfall: ['Stromausfall', 'Keine Lichterkette und kein Festzelt zählt, bis du wieder dran bist.'],
  andrang: ['Riesenandrang', 'Alle Buden kosten den doppelten Eintritt, bis du wieder dran bist.'],
  motto: ['Mottotag', 'Eine Sorte wird ausgelost. Dort kostet der Eintritt das Doppelte, bis du wieder dran bist.'],
};
// Was gerade auf dem ganzen Jahrmarkt gilt
export const effectText = (e) => (e.k === 'motto' ? `Mottotag ${groupName(e.g)}: doppelter Eintritt` : { regen: 'Regen: halber Eintritt', ausfall: 'Stromausfall: keine Lichterkette zählt', andrang: 'Riesenandrang: doppelter Eintritt' }[e.k]);

// ---------- Handeln ----------
// Ein Paket in Worten: „Geisterbahn, Crêpes und 40 Taler“
export const bundle = (stalls, money) => lister([...stalls.map((f) => (FIELDS[f].k === 'halt' ? `Haltestelle ${shortName(f)}` : shortName(f))), ...(money ? [taler(money)] : [])]) || 'nichts';
// Welche Sorten nach dem Handel vollständig wären: { from: [Sorten], to: [Sorten] }
export function completes(v, o) {
  const own = v.own.slice(); for (const f of o.give) own[f] = o.to; for (const f of o.get) own[f] = o.from;
  const full = (p) => Object.keys(members).filter((g) => members[g].every((f) => own[f] === p) && !members[g].every((f) => v.own[f] === p));
  return { from: full(o.from), to: full(o.to) };
}

// ---------- Was passiert ist ----------
export const EVENTS = {
  start: (e, v) => `Der Jahrmarkt öffnet. ${verb(v, e.seat, 'beginnst', 'beginnt')}.`,
  turn: () => '',
  again: (e, v) => `Pasch! ${verb(v, e.seat, 'würfelst', 'würfelt')} noch einmal.`,
  roll: (e, v) => `${verb(v, e.seat, 'würfelst', 'würfelt')} ${e.dice[0] + e.dice[1]}${e.back ? ', und es geht rückwärts' : ''}.`,
  move: (e, v) => `${verb(v, e.seat, 'landest', 'landet')} ${where(e.to)}.`,
  jump: (e, v) => `${verb(v, e.seat, 'stehst', 'steht')} plötzlich ${where(e.to)}.`,
  get: (e, v) => ({
    kasse: `${verb(v, e.seat, 'kommst', 'kommt')} am Kassenhäuschen vorbei und ${e.seat === v.me ? 'bekommst' : 'bekommt'} ${taler(e.n)} Lohn.`,
    hut: `${verb(v, e.seat, 'findest', 'findet')} ${taler(e.n)} im Spendenhut.`,
    ansage: `${verb(v, e.seat, 'bekommst', 'bekommt')} ${taler(e.n)}.`,
    alle: `${verb(v, e.seat, 'bekommst', 'bekommt')} ${taler(e.n)} von den anderen.`,
    orchester: `Das Konzert bringt ${dat(v, e.seat)} ${taler(e.n)}.`,
    los: '',
  }[e.why] || ''),
  pay: (e, v) => ({
    eintritt: () => `${verb(v, e.seat, 'zahlst', 'zahlt')} ${dat(v, e.to)} ${taler(e.n)} Eintritt.`,
    fahrt: () => `${verb(v, e.seat, 'zahlst', 'zahlt')} ${dat(v, e.to)} ${taler(e.n)} für die Festbahn.`,
    ansage: () => `${verb(v, e.seat, 'zahlst', 'zahlt')} ${taler(e.n)}.`,
    strom: () => `${verb(v, e.seat, 'zahlst', 'zahlt')} ${taler(e.n)} für Strom.`,
    limo: () => `${verb(v, e.seat, 'gibst', 'gibt')} Limo für ${taler(e.n)} aus.`,
  }[e.why] || (() => ''))(),
  short: (e, v) => `${verb(v, e.seat, 'musst', 'muss')} ${taler(e.n)} zahlen und ${e.seat === v.me ? 'hast' : 'hat'} nicht genug.`,
  broke: (e, v) => `${verb(v, e.seat, 'bist', 'ist')} pleite und ${e.seat === v.me ? 'scheidest' : 'scheidet'} aus. ${e.to >= 0 ? `Die restlichen ${taler(e.n)} gehen an ${e.to === v.me ? 'dich' : nameAt(v, e.to)}, die` : 'Die'} Buden sind wieder frei.`,
  win: (e, v) => `${verb(v, e.seat, 'gewinnst', 'gewinnt')} die Partie.`,
  skip: (e, v) => `${verb(v, e.seat, 'irrst', 'irrt')} noch durchs Spiegellabyrinth und ${e.seat === v.me ? 'setzt' : 'setzt'} aus.`,
  calm: (e) => ({ regen: 'Der Regen hört auf.', ausfall: 'Der Strom ist wieder da.', andrang: 'Der Andrang lässt nach.', motto: 'Der Mottotag ist vorbei.' }[e.k] || ''),
  mirror: (e, v) => (e.slow ? `${verb(v, e.seat, 'verläufst dich und setzt', 'verläuft sich und setzt')} einmal aus.` : `${verb(v, e.seat, 'kommst', 'kommt')} verkehrt herum heraus. Der nächste Wurf geht rückwärts.`),
  rest: (e, v) => `${verb(v, e.seat, 'machst', 'macht')} Pause auf der Festwiese.`,
  card: (e, v) => `Durchsage für ${e.seat === v.me ? 'dich' : nameAt(v, e.seat)}: ${CARD_TEXT[e.card][0]}.`,
  pony: (e, v) => `Das Pony trabt mit ${dat(v, e.seat)} ${many(e.d, 'Feld', 'Felder')} weiter.`,
  ticket: (e, v) => `${verb(v, e.seat, 'steckst', 'steckt')} eine Freikarte ein.`,
  voucher: (e, v) => `${verb(v, e.seat, 'hast', 'hat')} beim Elektriker eine Lichterkette gut.`,
  taxed: (e, v) => `Die Kassenprüfung nimmt ${dat(v, e.seat)} ${taler(e.n)} ab.`,
  effect: (e) => (e.k === 'motto' ? `Mottotag! ${groupName(e.g)}: Der Eintritt kostet das Doppelte.` : { regen: 'Es regnet. Alle Buden kosten nur den halben Eintritt.', ausfall: 'Der Strom ist weg. Keine Lichterkette zählt.', andrang: 'Riesenandrang! Alle Buden kosten das Doppelte.' }[e.k]),
  auction: (e) => `${cap(quoted(e.f))} wird versteigert.`,
  bid: (e, v) => (e.n ? `${verb(v, e.seat, 'bietest', 'bietet')} ${taler(e.n)}.` : `${verb(v, e.seat, 'steigst', 'steigt')} aus.`),
  sold: (e, v) => (e.seat < 0 ? `Niemand will ${quoted(e.f)}. Sie bleibt frei.` : `${verb(v, e.seat, 'ersteigerst', 'ersteigert')} ${quoted(e.f)} für ${taler(e.n)}.`),
  offer: (e, v) => `${verb(v, e.seat, 'machst', 'macht')} ${dat(v, e.to)} ein Angebot.`,
  counter: (e, v) => `${verb(v, e.seat, 'machst', 'macht')} ${dat(v, e.to)} ein Gegenangebot.`,
  nodeal: (e, v) => (e.mine ? `${verb(v, e.seat, 'ziehst', 'zieht')} das Angebot zurück.` : `${verb(v, e.seat, 'lehnst', 'lehnt')} ab.`),
  deal: (e, v) => `${verb(v, e.seat, 'gibst', 'gibt')} ${dat(v, e.to)} ${bundle(e.give, e.gm)} und ${e.seat === v.me ? 'bekommst' : 'bekommt'} dafür ${bundle(e.get, e.rm)}.`,
  buy: (e, v) => `${verb(v, e.seat, 'kaufst', 'kauft')} ${quoted(e.f)} für ${taler(e.n)}.`,
  pass: (e, v) => `${verb(v, e.seat, 'lässt', 'lässt')} ${quoted(e.f)} stehen.`,
  free: (e, v) => `${verb(v, e.seat, 'zeigst', 'zeigt')} ${dat(v, e.to)} eine Freikarte und ${e.seat === v.me ? 'zahlst' : 'zahlt'} nichts.`,
  closed: (e, v) => `${cap(quoted(e.f))} ist verpfändet. ${verb(v, e.seat, 'zahlst', 'zahlt')} hier nichts.`,
  lot: (e, v) => `${verb(v, e.seat, 'ziehst', 'zieht')} ${e.lots[e.pick] === LOTS[2] ? `den Hauptgewinn: ${taler(LOTS[2])}!` : e.lots[e.pick] ? `einen Trostpreis: ${taler(e.lots[e.pick])}.` : 'eine Niete.'}`,
  ride: (e, v) => `${verb(v, e.seat, 'fährst', 'fährt')} mit der Festbahn weiter.`,
  build: (e, v) => `${e.l === ZELT ? `${verb(v, e.seat, 'stellst', 'stellt')} bei „${FIELDS[e.f].name}“ ein Festzelt auf.` : `${verb(v, e.seat, 'hängst', 'hängt')} bei „${FIELDS[e.f].name}“ die ${['erste', 'zweite', 'dritte'][e.l - 1]} Lichterkette auf.`}${e.n ? '' : ' Der Elektriker macht es umsonst.'}`,
  sell: (e, v) => `${verb(v, e.seat, 'baust', 'baut')} bei „${FIELDS[e.f].name}“ ${e.l === ZELT ? 'das Festzelt' : 'eine Lichterkette'} ab und ${e.seat === v.me ? 'bekommst' : 'bekommt'} ${taler(e.n)}.`,
  pawn: (e, v) => `${verb(v, e.seat, 'verpfändest', 'verpfändet')} ${quoted(e.f)} für ${taler(e.n)}.`,
  redeem: (e, v) => `${verb(v, e.seat, 'löst', 'löst')} ${quoted(e.f)} für ${taler(e.n)} wieder aus.`,
  late: () => 'Der Jahrmarkt schließt gleich. Diese Runde wird noch zu Ende gespielt.',
  evening: (e) => `Es wird voller: Der Eintritt kostet jetzt ${e.n} % mehr.`,
};
export const eventText = (e, v) => (Object.hasOwn(EVENTS, e.e) ? EVENTS[e.e](e, v) : '');

// ---------- Was gerade zu tun ist ----------
export function todoText(v) {
  const p = v.turn; const n = nameAt(v, p); const my = p === v.me; const f = v.pos[p]; const x = FIELDS[f];
  if (v.offer) { const { from, to } = v.offer; return to === v.me ? '' : from === v.me ? `${nameAt(v, to)} überlegt …` : `${nameAt(v, to)} überlegt, was ${from === v.me ? 'du bietest' : nameAt(v, from) + ' bietet'}.`; }
  switch (v.phase) {
    case 'roll': return my ? (v.back[p] ? 'Du bist dran, und es geht rückwärts.' : 'Du bist dran.') : `${n} ist dran.`;
    case 'buy': return my ? '' : `${n} überlegt: ${shortName(f)} für ${FIELDS[f].price} kaufen?`;
    case 'lots': return my ? 'Such dir ein Los aus.' : `${n} sucht sich ein Los aus.`;
    case 'card': return my ? '' : `${n} hört die Durchsage.`;
    case 'ticket': return my ? '' : `${n} überlegt, ob die Freikarte jetzt dran ist.`;
    case 'debt': return my ? '' : `${n} muss ${taler(v.debt.n)} zahlen und braucht noch ${taler(Math.max(0, v.debt.n - v.cash[p]))}.`;
    case 'ride': return my ? '' : `${n} steht ${where(f)}.`;
    case 'main': return my ? (v.again ? '' : 'Du kannst noch ausbauen und handeln.') : `${n} kann noch ausbauen und handeln.`;
    case 'auction': return v.auction.open ? (v.auction.turn === v.me ? 'Du bist beim Bieten dran.' : `${nameAt(v, v.auction.turn)} ist beim Bieten dran.`) : 'Alle bieten verdeckt.';
    default: return x ? '' : '';
  }
}

// ---------- Regeln ----------
export function rulesHTML(c) {
  const row = (g) => `<tr><td>${groupName(g)}</td><td>${FIELDS[members[g][0]].price} bis ${FIELDS[members[g][SET - 1]].price}</td><td>${GROUPS[g].chain}</td><td>${tariff(members[g][SET - 1])[ZELT]}</td></tr>`;
  const ex = members.geister[0];
  return `<h3>So geht’s</h3>
<p>Du ziehst über den Jahrmarkt, kaufst Buden und kassierst Eintritt von allen, die dort landen. ${c.end === 'zeit' ? `Nach ${c.minutes} Minuten wird die Runde noch zu Ende gespielt. Dann gewinnt, wer am meisten besitzt: Geld, Buden und Lichterketten zusammen.` : 'Es gewinnt, wer als Einziger nicht pleite ist. Ab Runde 30 steigt der Eintritt alle zehn Runden, damit es ein Ende findet.'}</p>
<h4>Dein Zug</h4>
<p>Würfle mit zwei Würfeln und geh so viele Felder weiter. Bei einem Pasch bist du danach noch einmal dran, höchstens zweimal hintereinander. Vor dem Würfeln und am Ende deines Zugs kannst du ausbauen und handeln.</p>
<h4>Buden kaufen</h4>
<p>Eine freie Bude kannst du zum angezeigten Preis kaufen. ${{ verdeckt: 'Willst du nicht, bieten alle einmal verdeckt. Das höchste Gebot bekommt sie, auch wenn es niedriger als der Preis ist. Bei gleichen Geboten zählt, wer als Nächstes dran wäre.', offen: 'Willst du nicht, wird sie versteigert: Reihum bietet ihr höher, bis alle anderen aussteigen.', aus: 'Willst du nicht, bleibt sie frei.' }[c.auction]}</p>
<h4>Eintritt</h4>
<p>Wer bei einer fremden Bude landet, zahlt Eintritt. Gehören jemandem alle drei Buden einer Sorte, kostet der Eintritt dort das Doppelte.</p>
<h4>Lichterketten und Festzelt</h4>
<p>Hast du alle drei Buden einer Sorte, kannst du ausbauen: bis zu drei Lichterketten je Bude, danach ein Festzelt. Du kannst jede Bude einzeln ausbauen.</p>
<table class="btb"><tr><th>Sorte</th><th>Preis</th><th>Kette</th><th>Zelt bringt</th></tr>${Object.keys(GROUPS).map(row).join('')}</table>
<h4>Festbahn</h4>
<p>${fieldText(members.halt[0], c)} Auf der Fahrt am Kassenhäuschen vorbei gibt es auch Lohn.</p>
<h4>Handeln</h4>
<p>In deinem Zug kannst du anderen Buden und Geld zum Tausch anbieten. Sie nehmen an, lehnen ab oder machen ein Gegenangebot. Hängen in einer Sorte Lichterketten, müssen die vorher ab.</p>
<h4>Wenn das Geld nicht reicht</h4>
<p>Du kannst Lichterketten zum halben Preis abbauen und Buden zum halben Preis verpfänden. Eine verpfändete Bude bringt keinen Eintritt, bis du sie wieder auslöst. „${FIELDS[ex].name}“ zum Beispiel bringt ${half(FIELDS[ex].price)} Taler, das Auslösen kostet ${redeemCost(ex)}. Reicht auch das nicht, bist du pleite und raus. Was übrig ist, bekommt, wem du etwas schuldest, und deine Buden sind wieder frei.</p>
<h4>Besondere Felder</h4>
<dl><dt>Kassenhäuschen</dt><dd>${SPECIAL.kasse()}</dd><dt>Losbude</dt><dd>${SPECIAL.los()}</dd><dt>Spiegellabyrinth</dt><dd>${SPECIAL.spiegel(c)}</dd><dt>Festwiese</dt><dd>${SPECIAL.wiese(c)}</dd><dt>Durchsage</dt><dd>${SPECIAL.ansage()}</dd></dl>
<h4>Fair gespielt</h4>
<p>Würfel, Lose und Durchsagen kommen vom Gerät des Spielleiters. Kein anderes Handy kann sie vorher sehen oder ändern${c.auction === 'verdeckt' ? ', und Gebote werden erst gezeigt, wenn alle geboten haben' : ''}. Geld, Buden und Schulden liegen für alle offen.</p>`;
}
