// Alle Texte des Spiels. name(i) liefert überall den Namen eines Platzes.
import { nameOf } from '../names.js';
import { cardName } from '../deck.js';
import { base, trumpSuit } from './cards.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const GAME = nameOf('doppelkopf');
export const card = (c) => cardName(base(c));
export const listText = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
export const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const WORDS = ['keine', 'eine', 'zwei', 'drei', 'vier'];
export const cardsText = (n) => (n === 1 ? 'eine Karte' : `${WORDS[n] || n} Karten`);
export const pointsText = (n) => (Math.abs(n) === 1 ? `${signed(n)} Punkt` : `${signed(n)} Punkte`);
export const signed = (n) => (n < 0 ? '−' + -n : String(n));
export const plus = (n) => (n > 0 ? '+' + n : signed(n));
// Bens, Klaus’
export const whose = (n) => (/[sßxz]$/i.test(n) ? n + '’' : n + 's');
const ORD = ['', 'erster', 'zweiter', 'dritter', 'vierter', 'fünfter', 'sechster', 'siebter', 'achter', 'neunter', 'zehnter', 'elfter', 'zwölfter'];
export const trickText = (n) => `${ORD[n]} Stich`;

export const PARTY = { re: 'Re', ko: 'Kontra' };
const LEVEL = ['', 'keine 90', 'keine 60', 'keine 30', 'schwarz'];
export const levelText = (l, p) => (l ? LEVEL[l] : PARTY[p]);
// Was auf dem Schild eines Platzes steht, der bis Stufe l angesagt hat: 'Re, keine 60'
export const callText = (l, p) => (l ? `${PARTY[p]}, ${LEVEL[l]}` : PARTY[p]);
export const LEVEL_HINT = ['Das Spiel zählt zwei Punkte mehr.', 'Die anderen bleiben unter 90 Augen.', 'Die anderen bleiben unter 60 Augen.', 'Die anderen bleiben unter 30 Augen.', 'Die anderen bekommen keinen Stich.'];

const SUIT = { k: 'Kreuz', p: 'Pik', h: 'Herz', r: 'Karo' };
export const SOLO = { D: 'Damensolo', B: 'Bubensolo', k: 'Kreuzsolo', p: 'Piksolo', h: 'Herzsolo', r: 'Karosolo', o: 'Solo ohne Trumpf' };
export const SOLO_SHORT = { D: 'Damen', B: 'Buben', k: 'Kreuz', p: 'Pik', h: 'Herz', r: 'Karo', o: 'Ohne Trumpf' };
export const soloHint = (m) => (m === 'D' ? 'Nur die acht Damen sind Trumpf.' : m === 'B' ? 'Nur die acht Buben sind Trumpf.' : m === 'o' ? 'Es gibt keinen Trumpf.' : m === 'r' ? 'Trumpf ist wie im normalen Spiel.' : `${SUIT[m]} ist Trumpf statt Karo. Herz-10, Damen und Buben bleiben Trumpf.`);
// Dasselbe ganz kurz, für die Zeile über der Hand.
const soloShort = (m) => (SUIT[m] && m !== 'r' ? `${SUIT[m]} ist Trumpf statt Karo.` : soloHint(m));
export const suitText = (c, mode) => (c === 't' ? 'Trumpf' : `${SUIT[c]}${trumpSuit(mode) && c === 'h' ? ' (ohne die 10)' : ''}`);

// Wer spielt mit wem? Ein bis zwei Sätze aus Sicht eines Platzes.
export function sideText(v, name) {
  const { me } = v; const others = v.play.filter((i) => i !== me);
  if (!v.mine) return v.solo !== null ? `${name(v.solo)} spielt allein gegen die anderen.` : sidesText(v, name);
  const mine = v.party[me];
  if (v.kind === 'solo') return v.solo === me ? `Du spielst allein. ${soloShort(v.mode)}` : `${name(v.solo)} spielt allein gegen euch drei. ${soloShort(v.mode)}`;
  if (v.open) return v.bride === me ? 'Hochzeit: Wer in den ersten drei Stichen als Erster einen anderen Stich holt, spielt mit dir.' : `${name(v.bride)} hat beide Kreuz-Damen. Wer von euch zuerst einen Stich holt, spielt mit.`;
  if (v.solo === me) return v.kind === 'hochzeit' ? 'Keiner hat dir einen Stich abgenommen, du spielst allein.' : 'Du hast beide Kreuz-Damen und spielst allein. Das weiß noch keiner.';
  if (v.solo !== null) return `${name(v.solo)} spielt allein gegen euch drei.`;
  const mates = others.filter((i) => v.party[i] === mine);
  if (mates.length) return `Du spielst mit ${name(mates[0])}.`;
  const foe = others.find((i) => v.party[i] && v.party[i] !== mine);
  if (mine === 're') return `Du hast eine Kreuz-Dame. ${foe === undefined ? 'Wer die andere hat, spielt mit dir.' : `${name(foe)} gehört zu den anderen.`}`;
  return foe === undefined ? 'Du hast keine Kreuz-Dame. Dein Partner auch nicht.' : `${name(foe)} hat eine Kreuz-Dame und spielt gegen dich.`;
}
// Für Zuschauer: was offen am Tisch liegt.
function sidesText(v, name) {
  const re = v.play.filter((i) => v.party[i] === 're').map(name);
  return re.length === 2 ? `${listText(re)} spielen zusammen.` : re.length ? `${re[0]} gehört zu Re.` : 'Noch weiß keiner, wer mit wem spielt.';
}

// Kurze Meldung auf dem Tisch. Der Fuchs wird nur gemeldet, nicht bewertet: Ob er beim Gegner landet, bleibt offen.
export function newsText(e, v, name) {
  if (e.seat === undefined) return '';
  const I = e.seat === v.me; const who = I ? 'Du' : name(e.seat);
  switch (e.t) {
    case 'ansage': return `${who}: ${levelText(e.l, e.p)}!`;
    case 'solo': return `${who} ${I ? 'spielst' : 'spielt'} ein ${SOLO[e.m]}`;
    case 'hochzeit': return `${who} ${I ? 'heiratest' : 'heiratet'}`;
    case 'armut': return `Armut bei ${I ? 'dir' : who}`;
    case 'nimmt': return `${who} ${I ? 'nimmst' : 'nimmt'} die Armut`;
    case 'nimmtnicht': return `${who} ${I ? 'lehnst' : 'lehnt'} ab`;
    case 'niemand': return 'Keiner will, neue Karten';
    case 'zurueck': return `Zurück gehen ${cardsText(e.k)}, davon ${WORDS[e.tr] || e.tr} Trumpf`;
    case 'partner': return `${who} ${I ? 'spielst' : 'spielt'} mit ${e.to === v.me ? 'dir' : name(e.to)}`;
    case 'allein': return `${who} ${I ? 'spielst' : 'spielt'} allein`;
    case 'schwein': return 'Schweinchen!';
    case 'fuchs': return I ? 'Dein Fuchs!' : `${whose(who)} Fuchs!`;
    case 'doko': return `Stich mit ${e.k} Augen!`;
    default: return '';
  }
}
// Die neueste Meldung, solange höchstens eine Karte danach gelegt wurde.
export function lastNews(v, name) {
  let laid = 0;
  for (let i = v.evs.length - 1; i >= 0; i--) {
    const e = v.evs[i];
    if (e.t === 'leg' && ++laid > 1) return '';
    const t = newsText(e, v, name);
    if (t) return t;
  }
  return '';
}

// ---------- Abrechnung ----------
export function itemText(x, r, name) {
  const [k, p, l] = x.k.split('-');
  const low = Object.keys(PARTY).find((q) => r.augen[q] < 90);
  switch (k) {
    case 'gewonnen': return `${PARTY[x.p]} gewinnt`;
    case 'unter90': case 'unter60': case 'unter30': return `${PARTY[low]} bleibt unter ${k.slice(5)} Augen`;
    case 'schwarz': return `${PARTY[r.tricks.re ? 'ko' : 're']} bekommt keinen Stich`;
    case 'an': return `${PARTY[p]} angesagt`;
    case 'ab': return `${PARTY[p]} hat „${LEVEL[l]}“ abgesagt`;
    case 'gegen': return `${PARTY[x.p]} holt ${150 - 30 * p} Augen gegen „${LEVEL[p]}“`;
    case 'alte': return 'Gegen die Kreuz-Damen gewonnen';
    case 'fuchs': return `${name(x.to)} fängt ${x.seat === undefined ? 'einen Fuchs' : 'den Fuchs von ' + name(x.seat)}`;
    case 'doko': return `Stich mit 40 Augen oder mehr für ${name(x.to)}`;
    case 'karlchen': return `Karlchen holt den letzten Stich für ${name(x.to)}`;
    default: return k;
  }
}
// Überschrift und Satz am Ende eines Spiels.
export function resultText(v, name) {
  const r = v.result; const me = v.me; const by = { re: v.play.filter((i) => r.re.includes(i)), ko: v.play.filter((i) => !r.re.includes(i)) };
  const mine = v.mine ? (r.re.includes(me) ? 're' : 'ko') : null;
  const who = (p) => upper(listText([...by[p].filter((i) => i !== me).map(name), ...(by[p].includes(me) ? ['du'] : [])]));
  const head = !r.win ? 'Keiner gewinnt!' : mine ? (mine === r.win ? 'Gewonnen!' : 'Verloren!') : `${PARTY[r.win]} gewinnt!`;
  const first = r.win === 'ko' ? 'ko' : 're'; const second = first === 're' ? 'ko' : 're';
  return { head, text: [first, second].map((p) => `${PARTY[p]}: ${who(p)}, ${r.augen[p]} Augen`) };
}
export function sumText(r, name) {
  const n = Math.abs(r.value) * r.factor; const p = r.value < 0 ? 'ko' : 're'; const twice = r.factor > 1 ? ' (Bockrunde, doppelt)' : '';
  if (!n) return 'Niemand bekommt Punkte';
  const points = n === 1 ? '1 Punkt' : `${n} Punkte`;
  return `${points} für jeden bei ${PARTY[p]}${twice}${r.solo === null ? '' : `, für ${name(r.solo)} zählt es dreifach`}`;
}
export const BOCK = { gleich: 'Es steht 120 zu 120', solo: 'Das Solo ging verloren', ansage: 'Wer angesagt hat, hat verloren' };
export function finalText(points, me, name) {
  const max = Math.max(...points);
  const win = points.map((x, i) => (x === max ? i : -1)).filter((i) => i >= 0);
  if (win.length === points.length) return 'Unentschieden!';
  const I = win.includes(me);
  const names = upper(listText([...win.filter((i) => i !== me).map(name), ...(I ? ['du'] : [])]));
  return `${names} ${I ? (win.length > 1 ? 'gewinnt' : 'gewinnst') : win.length > 1 ? 'gewinnen' : 'gewinnt'}!`;
}

// ---------- Regeln ----------
export function rulesHTML(c, n = 4) {
  const li = (l) => `<ul>${l.filter(Boolean).map((t) => `<li>${t}</li>`).join('')}</ul>`;
  const size = c.nines ? 12 : 10; const at = (l) => size - 1 - l;
  return `<h3>${esc(GAME)}</h3>
<p>Zwei spielen gegen zwei, aber am Anfang weiß niemand, wer zusammengehört. Jede Karte gibt es zweimal. Wer eine Kreuz-Dame hat, gehört zu <b>Re</b>, die anderen beiden sind <b>Kontra</b>. Die App verrät das erst, wenn es am Tisch klar ist.</p>
<h4>Trumpf</h4>
<p>Von oben nach unten: ${c.pigs ? 'Schweinchen, ' : ''}Herz-10, die Damen, die Buben (jeweils Kreuz, Pik, Herz, Karo), dann Karo-Ass, Karo-10, Karo-König${c.nines ? ' und Karo-9' : ''}. Alles andere ist Fehlfarbe: Ass, 10, König${c.nines ? ', 9' : ''}.</p>
<h4>Stiche</h4>
${li([
    'Bediene, was zuerst liegt: Trumpf oder die Farbe. Wer nicht kann, legt, was er will.',
    `Der höchste Trumpf gewinnt, sonst die höchste Karte der Farbe. Bei zwei gleichen zählt die erste.${c.second ? ' Nur die zweite Herz-10 schlägt die erste.' : ''}`,
    `Augen: Ass 11, Zehn 10, König 4, Dame 3, Bube 2${c.nines ? ', Neun 0' : ''}. Zusammen sind es 240.`,
    'Re braucht 121 Augen, Kontra reichen 120. Hat nur Kontra angesagt, ist es umgekehrt.',
  ])}
<h4>Vor dem Spiel</h4>
${li([
    '<b>Hochzeit:</b> Du hast beide Kreuz-Damen. Wer von den anderen in den ersten drei Stichen zuerst einen Stich holt, wird dein Partner. Schafft es keiner, spielst du allein.',
    'Sagst du mit beiden Kreuz-Damen nichts, spielst du heimlich allein gegen die drei.',
    c.solos && '<b>Solo:</b> Du spielst allein gegen die drei und suchst dir aus, was Trumpf ist. Für dich zählt es dreifach.',
    c.armut && '<b>Armut:</b> Du hast höchstens drei Trümpfe. Du legst sie verdeckt hin. Wer sie nimmt, gibt dir gleich viele Karten zurück und spielt mit dir. Will sie keiner, wird neu gegeben.',
    c.solos || c.armut ? `Wollen mehrere etwas Besonderes, geht ${[c.solos && 'Solo', c.armut && 'Armut'].filter(Boolean).join(' vor ')} vor Hochzeit.` : '',
  ])}
<h4>Ansagen</h4>
${li([
    `Mit „Re“ oder „Kontra“ wird das Spiel zwei Punkte teurer. Das geht, solange du noch ${at(0)} Karten hast.`,
    `Danach könnt ihr absagen: keine 90 (${at(1)} Karten), keine 60 (${at(2)}), keine 30 (${at(3)}), schwarz (${at(4)}). Schafft ihr das nicht, habt ihr verloren.`,
    'Haben die anderen angesagt, darfst du noch mit einer Karte weniger antworten.',
    'Wer ansagt, zeigt damit, zu wem er gehört. Bei einer Hochzeit geht es erst, wenn der Partner feststeht.',
  ])}
<h4>Punkte</h4>
${li([
    'Gewonnen: 1. Die anderen unter 90, unter 60, unter 30, ohne Stich: je 1 mehr.',
    'Re oder Kontra angesagt: je 2. Jede Absage: 1, egal von welcher Seite.',
    'Wer gegen „keine 90“ sogar 120 Augen holt: 1. Genauso 90 gegen „keine 60“, 60 gegen „keine 30“ und 30 gegen „schwarz“.',
    'Kontra gewinnt gegen die beiden Kreuz-Damen: 1.',
    c.fuchs && `<b>Fuchs:</b> Du holst ein Karo-Ass der anderen: 1.${c.pigs ? ' Nicht, wenn Schweinchen im Spiel sind.' : ''}`,
    c.doko && 'Ein Stich mit 40 Augen oder mehr: 1.',
    c.karlchen && '<b>Karlchen:</b> Ein Kreuz-Bube holt den letzten Stich: 1.',
    c.fuchs || c.doko || c.karlchen ? 'Diese Sonderpunkte gibt es nicht, wenn einer allein spielt.' : '',
  ])}
<p>Die Gewinner bekommen die Punkte, den Verlierern werden sie abgezogen.</p>
${c.pigs ? '<h4>Schweinchen</h4><p>Hat einer beide Karo-Asse, sind sie die höchsten Trümpfe. Die anderen sehen das, sobald er das erste legt.</p>' : ''}
${c.bock ? '<h4>Bockrunden</h4><p>Nach 120 zu 120, einem verlorenen Solo oder einem verlorenen Re oder Kontra zählen die nächsten vier Spiele doppelt.</p>' : ''}
${n > 4 ? '<h4>Mehr als vier am Tisch</h4><p>Es spielen immer die vier Plätze nach dem Geber. Die anderen setzen aus, und mit jedem Spiel rückt es einen Platz weiter.</p>' : ''}`;
}
