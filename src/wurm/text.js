// Alle Sätze am Tisch.
import { WORM, wormsIn, wormsOf, offers, sumOf, withFace, hasWorm, canRoll } from './rules.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const listOf = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
export const worms = (n) => (n === 1 ? '1 Wurm' : n + ' Würmer');
export const plates = (n) => (n === 0 ? 'kein Teller' : n + ' Teller');
export const faceName = (f, n = 1) => (f === WORM ? (n === 1 ? 'Wurm' : 'Würmer') : n === 1 ? ['', 'Eins', 'Zwei', 'Drei', 'Vier', 'Fünf'][f] : ['', 'Einsen', 'Zweien', 'Dreien', 'Vieren', 'Fünfen'][f]);

const who = (v, i, du, er) => (i === v.me ? 'Du ' + du : v.p[i].name + ' ' + er);
const whose = (v, i) => (i === v.me ? 'dir' : v.p[i].name);

export function eventText(e, v) {
  const w = (du, er) => who(v, e.seat, du, er);
  switch (e.e) {
    case 'weg': return `${w('legst', 'legt')} ${e.n === 1 ? `${e.face === WORM ? 'einen' : 'eine'} ${faceName(e.face)}` : `${e.n} ${faceName(e.face, 2)}`} beiseite.`;
    case 'nimm': return e.from === null ? `${w('nimmst', 'nimmt')} Teller ${e.plate} mit ${wormsIn(e.plate) === 1 ? '1 Wurm' : wormsIn(e.plate) + ' Würmern'}.` : `${w('klaust', 'klaut')} ${whose(v, e.from)} Teller ${e.plate}!`;
    case 'patzer': return bustText(e, v).join(' ');
    case 'ende': return winText(v, e.seats);
    default: return '';
  }
}

export function bustText({ seat, why, back, shut }, v) {
  const me = seat === v.me; const n = v.p[seat].name;
  const head = { doppelt: me ? 'Patzer! Nur Sorten, die du schon hast.' : `Patzer! ${n} hat alle Sorten schon.`, ohne: me ? 'Patzer! Dir fehlt ein Wurm.' : `Patzer! ${n} fehlt ein Wurm.`, wenig: me ? 'Patzer! Das reicht für keinen Teller.' : `Patzer! ${n} hat zu wenig für einen Teller.` }[why];
  const mine = me ? 'Deine' : 'Die';
  if (back === null) return [head, shut === null ? 'Verloren geht nichts.' : `Auf die ${shut} kommt eine Haube.`];
  if (back === shut) return [head, `${mine} ${back} geht zurück und bekommt gleich eine Haube.`];
  return [head, `${mine} ${back} geht zurück in die Kammer${shut === null ? '.' : `, auf die ${shut} kommt eine Haube.`}`];
}

export function winText(v, seats) {
  if (seats.length === 1) return who(v, seats[0], 'gewinnst!', 'gewinnt!');
  return listOf(seats.map((i) => (i === v.me ? 'du' : v.p[i].name))).replace(/^du/, 'Du') + (seats.includes(v.me) ? ' gewinnt gemeinsam!' : ' gewinnen gemeinsam!');
}

// Überschrift und kleine Zeile: was gerade ansteht.
export function sayText(v) {
  const mine = v.turn === v.me; const n = v.p[v.turn].name;
  if (v.phase === 'ende') return [winText(v, v.winners), ''];
  if (v.phase === 'patzer') return bustText({ seat: v.turn, ...v.res }, v);
  if (v.phase === 'start') return [mine ? 'Du bist dran.' : `${n} ist dran.`, ''];
  if (v.sel === null) return [mine ? 'Welche Sorte legst du beiseite?' : `${n} überlegt.`, mine ? 'Jede Sorte geht nur einmal im Zug.' : ''];
  const k = withFace(v, v.sel); const sum = sumOf(k); const off = offers(v, k); const more = canRoll(k);
  if (!mine) return [`${n} hat ${sum}.`, ''];
  if (off.length) return [`Du hast ${sum}.`, more ? 'Weiter oder nehmen?' : 'Weiter würfeln geht nicht mehr.'];
  if (!more) return [`Mit ${sum} ist hier Schluss.`, 'Nimm lieber eine andere Sorte.'];
  if (!hasWorm(k)) return [`Du hast ${sum}.`, 'Für einen Teller brauchst du noch einen Wurm.'];
  return [`Du hast ${sum}.`, 'Das reicht noch für keinen Teller.'];
}

// Knopf zum Nehmen oder Klauen: große und kleine Zeile. Der Name steht unten, weil er lang sein kann.
export const takeLabel = (o, v) => [`Die ${o.plate} ${o.from === null ? 'nehmen' : 'klauen'}`, worms(wormsIn(o.plate)) + (o.from === null ? '' : ' von ' + v.p[o.from].name)];

export function rulesHTML(cfg) {
  return `<h3>So geht es</h3>
<p>In der Vorratskammer stehen Teller von 21 bis 36. Je höher die Zahl, desto mehr Würmer liegen darauf, einer bis vier. Wer am Ende die meisten Würmer hat, gewinnt.</p>
<ol>
<li><b>Würfeln.</b> Du wirfst acht Würfel. Statt der Sechs gibt es einen Wurm, er zählt 5.</li>
<li><b>Beiseitelegen.</b> Such dir eine Sorte aus und leg alle Würfel davon weg. Jede Sorte geht nur einmal im Zug.</li>
<li><b>Weiter oder nehmen.</b> Mit den übrigen Würfeln darfst du weiterwürfeln. Oder du hörst auf und nimmst den Teller mit deiner Summe. Ist er weg, bekommst du den nächstkleineren aus der Kammer.</li>
<li><b>Ohne Wurm kein Teller.</b> Mindestens ein Wurm muss bei deinen Würfeln liegen.</li>
<li><b>Klauen.</b> Hast du genau die Zahl, die bei jemandem oben auf dem Stapel liegt, darfst du sie klauen. Was darunter liegt, ist sicher.</li>
<li><b>Patzer.</b> Zeigt ein Wurf nur Sorten, die du schon hast, oder reicht es am Ende für keinen Teller, war der Zug umsonst. ${cfg.shut === 'immer' ? 'Dein oberster Teller geht zurück, und der höchste offene in der Kammer bekommt eine Haube.' : 'Dein oberster Teller geht zurück, und der höchste andere in der Kammer bekommt eine Haube. Hast du noch keinen, passiert nichts.'}</li>
</ol>
<p>Teller unter einer Haube bekommt keiner mehr. Schluss ist, wenn in der Kammer kein offener Teller mehr steht. Bei gleich vielen Würmern zählt der höchste einzelne Teller.</p>`;
}
export const pileText = (p) => (p.pile.length ? `${plates(p.pile.length)}, ${worms(wormsOf(p))}` : 'kein Teller');
