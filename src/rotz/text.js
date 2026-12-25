// Alle Texte außerhalb der Karten. Der Name des Spiels kommt aus der Namensdatei.
import { nameOf } from '../names.js';
import { AGES, KINDS, KLAU, TRAITS, TRAIT_NAMES, TROST, TWISTS, URKUNDE, cardOf, eventOf } from './karten.js';
import { HAND, worth, sum } from './grund.js';

export const GAME = nameOf('rotz');
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const plus = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
export const num = (n) => (n < 0 ? '−' + -n : String(n));
export const points = (n) => (Math.abs(n) === 1 ? `${num(n)} Punkt` : `${num(n)} Punkte`);
export const listText = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
export const ageText = (a) => `Mit ${AGES[a]} Jahren`;

// Trennstellen für lange Wörter, damit sie auf die schmalen Karten passen.
const SPLIT = 'Arsch|geige Augen|braue ausnahms|weise Auto|schlüssel Baby|sitter beschul|digt Block|flöte Dino|kostüm Disku|tiert einge|schlafen Eltern|abend Entschul|digt Fahrrad|klingel Familien|fest Fern|bedienung Franzö|sisch frei|willig Fußball|spiel Gegenteil|tag geschlos|senem Harfen|musik Haus|aufgaben Kack|lieder Kartoffel|salat Kinder|arzt Klatsch|tante Kommen|tiert Laut|sprecher Metal-|Geschrei Mit|bewohner Mittags|schlaf Mittel|alter Mittel|finger Mitter|nacht Müll|raus|tragen Pups|gesicht Sand|kasten scheiß|egal Scheiß|schuhe Schimpf|wörtern Schimpf|wort Schlag|zeug Schnar|chen Schnarch|video Schub|laden Schul|leiter Schul|mikrofon Schul|ranzen Schweige|minute Skate|board Spül|maschine Stink|stiefel Super|markt Taschen|tuch telefo|nieren Telefo|niert Trauer|rede Treppen|haus Triller|pfeife Über|zeugung Unter|schreibt Unter|schrift verdamm|ten Verstecken|spielen Verwei|gert Voll|pfosten Wäsche|korb Wohn|zimmer Zimmer|laut|stärke Zimmer|palme Un|ordnung Alpha|bet Fuß|boden Nach|barn Nach|barin Schlüs|sel Ver|mieter Dick|kopf Bade|wanne Brok|koli Schne|cken Sau|stall Dach|boden Bau|klötze Anfän|ger Pfar|rer'.split(' ');
const RE = new RegExp(SPLIT.map((x) => x.replaceAll('|', '')).sort((a, b) => b.length - a.length).join('|'), 'gi');
const PARTS = new Map(SPLIT.map((x) => [x.replaceAll('|', '').toLowerCase(), x.split('|').map((p) => p.length)]));
export const shy = (s) => s.replace(RE, (w) => { let i = 0; return PARTS.get(w.toLowerCase()).map((n) => { i += n; return w.slice(i - n, i); }).join('\u00ad'); });

// Zahl oder Wort oben auf der Karte, unten steht die Art.
export function face(id, event) {
  const c = cardOf(id);
  if (c.kind === 'streich') return { head: plus(event ? worth(c, event) : c.v), foot: TRAIT_NAMES[c.t] };
  if (c.kind === 'brav') return { head: plus(event ? worth(c, event) : c.v), foot: TRAIT_NAMES[c.t] };
  if (c.kind === 'klau') return { head: `Klau ${KLAU}`, foot: TRAIT_NAMES[c.t] };
  return { head: KINDS[c.kind].name, foot: { noe: 'Abwehr', selber: 'Abwehr', petze: 'Aktion', mit: 'Aktion', frei: '2 Karten' }[c.kind] };
}
// [Überschrift, Erklärung] zur gewählten Karte. Kurz genug für eine Zeile auf dem Handy.
export function hint(id) {
  const c = cardOf(id);
  switch (c.kind) {
    case 'streich': return ['Wer stellt das an?', 'Du kannst oben auch ein anderes Kind antippen.'];
    case 'brav': return ['Welches Kind trifft es?', 'Tippe es oben an.'];
    case 'petze': return ['Wen verpetzt du?', 'Sein letzter Streich zählt dann nicht mehr.'];
    case 'mit': return ['Wer macht es vor?', 'Es zählt der letzte Streich dieses Kindes.'];
    case 'klau': return ['Wen beklaust du?', `Dein Kind bekommt ${KLAU} Punkte ${TRAIT_NAMES[c.t]} von ihm.`];
    case 'frei': return [`${KINDS.frei.name}!`, 'Danach spielst du sofort zwei Karten.'];
    default: return ['Heb sie auf.', 'Damit wehrst du dich, wenn dich jemand ärgert.'];
  }
}
export function eventRules(id) {
  const e = eventOf(id);
  return [`Am Ende bekommt das Kind mit ${MOST[e.t]} eine Urkunde und ${URKUNDE} Punkte.`, TWISTS[e.twist](e.t)];
}
const MOST = { k: 'dem meisten Krach', c: 'dem größten Chaos', f: 'der größten Frechheit', t: 'dem größten Trotz' };

// Was mal aus dem Kind wird, nach seiner stärksten Eigenschaft.
const JOBS = {
  h: { k: ['testet später Laubbläser', 'wird Marktschreier', 'dirigiert Baustellen'], c: ['plant später Flughäfen', 'leitet ein Fundbüro', 'wird Zauberkünstler ohne Zauberei'], f: ['moderiert später eine Talkshow', 'schreibt gemeine Restaurantkritiken', 'wird Klassensprecher auf Lebenszeit'], t: ['sitzt später am Schalter und hat gerade Pause', 'züchtet Esel', 'wird Schiedsrichter'], lieb: ['bügelt später freiwillig', 'wird Bibliothekar', 'sortiert beruflich Büroklammern'] },
  d: { k: ['brüllt später auf dem Fischmarkt', 'verkauft Tröten an fremde Omas', 'wird Sänger. Leider.'], c: ['wird Messie mit Gewerbeschein', 'leitet ein Dixi-Klo-Imperium', 'renoviert Bäder. Alle undicht.'], f: ['beleidigt später Leute gegen Geld', 'schreibt Beschwerdebriefe mit Schimpfwörtern', 'wird Chefin von allen. Leider auch von euch.'], t: ['verklagt später alle Nachbarn', 'wird Türsteher vorm eigenen Zimmer', 'kommt nie wieder zum Abwasch'], lieb: ['wird Streber und erbt trotzdem nichts', 'ruft jeden Sonntag an. Verdammt.', 'arbeitet beim Finanzamt. Gern.'] },
};
// Ein Beruf je Kind, möglichst jeder nur einmal.
export function jobsOf(kids, cfg) {
  const used = new Set();
  return kids.map((k, i) => {
    const hs = [...(cfg.h ? ['h'] : []), ...(cfg.d ? ['d'] : [])];
    const m = Math.max(...k.v);
    const t = sum(k) <= 0 || m <= 0 ? 'lieb' : TRAITS[k.v.indexOf(m)];
    const list = hs.flatMap((h) => JOBS[h][t]);
    const at = (k.look * 5 + i) % list.length;
    const x = list.map((_, j) => list[(at + j) % list.length]).find((y) => !used.has(y)) || list[at];
    used.add(x);
    return x;
  });
}

export function rulesHTML(cfg) {
  const li = (l) => `<ul>${l.map((t) => `<li>${t}</li>`).join('')}</ul>`;
  const k = (id, text) => `<b>${esc(KINDS[id].name)}</b> ${text}`;
  return `<h3>${esc(GAME)}</h3>
<p>Jeder zieht ein Kind groß, vom Kindergarten bis zur Pubertät. Wer am Ende das nervigste Kind hat, gewinnt.</p>
<h4>Dein Zug</h4>
${li([`Du hast ${HAND} Karten und spielst eine davon. Danach ziehst du nach.`, 'Karten mit Plus sind Streiche. Die gibst du deinem eigenen Kind.', 'Karten mit Minus sind brav. Die gibst du den anderen.', 'Passt dir nichts, tauschst du alle Karten. Das kostet den Zug.'])}
<h4>Besondere Karten</h4>
${li([k('noe', 'wehrt eine Karte gegen dein Kind ab.'), k('selber', 'schickt die Karte zurück. Der andere darf sich auch wehren.'), k('petze', 'streicht den letzten Streich eines anderen Kindes.'), k('mit', 'macht den letzten Streich eines anderen Kindes nach.'), k('klau', `nimmt einem anderen Kind ${KLAU} Punkte weg.`), k('frei', 'heißt: Spiel sofort zwei weitere Karten.')])}
<h4>Vier Alter</h4>
<p>Die Kinder sind erst ${AGES[0]}, dann ${AGES[1]}, ${AGES[2]} und ${AGES[3]} Jahre alt, jeweils ${cfg.rounds} Runden lang. In jedem Alter passiert etwas, das eine Regel ändert. Danach verfallen alle Karten, und ihr bekommt neue.</p>
<h4>Urkunden</h4>
<p>In jedem Alter geht es um eine andere Eigenschaft. Wer davon am Ende am meisten hat, bekommt eine Urkunde und ${URKUNDE} Punkte, bei Gleichstand jeder. Bei manchen Ereignissen gibt es für das bravste Kind ${TROST} Trostpunkte.</p>`;
}
