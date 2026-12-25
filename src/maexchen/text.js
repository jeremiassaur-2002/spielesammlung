// Texte am Tisch. Namen kommen von anderen Handys: erst beim Einsetzen in HTML maskieren (esc).
import { nameOf } from '../names.js';
import { MIXED, PAIRS, TOP, beats, higher, lastClaim, valueOf } from './rules.js';

export const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const PAIR = ['', 'Einerpasch', 'Zweierpasch', 'Dreierpasch', 'Viererpasch', 'Fünferpasch', 'Sechserpasch'];
export const valueName = (v) => (v === TOP ? nameOf('maexchen') : v % 11 === 0 ? PAIR[v / 11] : String(v));
// 'die 54', 'den Viererpasch', im Akkusativ
const withArticle = (v) => `${v === TOP ? 'das' : v % 11 === 0 ? 'den' : 'die'} ${valueName(v)}`;
// '63', 'einen Viererpasch': was man hat oder ansagt
const oneOf = (v) => `${v === TOP ? 'ein ' : v % 11 === 0 ? 'einen ' : ''}${valueName(v)}`;
const nm = (v, i) => v.p[i].name;
export function nextOf(v, i) { do { i = (i + 1) % v.p.length; } while (!v.p[i].lives); return i; }
const lives = (n) => (n === 1 ? 'ein Leben' : 'zwei Leben');

// Nach dem Zweifeln (oder dem Glauben an die 21): [groß, klein]
export function verdict(v) {
  const r = v.res; const me = v.me;
  const gone = v.p[r.loser].lives === 0;
  const loss = `${r.loser === me ? 'Du verlierst' : nm(v, r.loser) + ' verliert'} ${gone && r.cost === 1 ? 'das letzte Leben' : lives(r.cost)}${gone ? (r.loser === me ? ' und bist raus' : ' und ist raus') : ''}.`;
  if (r.t === 'glaub') return [r.by === me ? 'Du glaubst es.' : `${nm(v, r.by)} glaubt es.`, `${loss} Was unter dem Becher liegt, ${me !== null && v.my ? 'weißt nur du' : 'bleibt geheim'}.`];
  const real = valueOf(r.dice); const who = r.who === me ? 'Du hast' : `${nm(v, r.who)} hat`;
  const kind = real === TOP ? 'Es ist|ein echtes ' : real % 11 === 0 ? 'Es ist|ein ' : 'Es sind|';
  const is = `${kind.replace('|', r.ok && real !== r.v ? ' sogar ' : ' ')}${valueName(real)}.`;
  return [r.ok ? `${who} die Wahrheit gesagt.` : `${who} gelogen!`, `${is} ${loss}`];
}

// Was im Feld unten steht: [groß, klein]
export function prompt(v) {
  const me = v.me; const c = lastClaim(v); const mine = me !== null && v.turn === me;
  if (v.phase === 'wurf') return mine ? [v.round === 1 ? 'Du beginnst' : 'Du beginnst die neue Runde', 'Würfle verdeckt. Nur du siehst, was fällt.'] : [`${nm(v, v.turn)} beginnt`, 'Zwei Würfel unter dem Becher, dann die erste Ansage.'];
  if (v.phase === 'sagen') {
    if (!mine) return [`${nm(v, v.turn)} schaut unter den Becher`, `Gleich kommt die ${c ? 'nächste' : 'erste'} Ansage.`];
    const has = valueOf(v.my); const next = nm(v, nextOf(v, me));
    if (beats(has, c ? c.v : null)) return [`Du hast ${oneOf(has)}.`, `Sag das an oder lüg. ${next} muss es dir glauben.`];
    const low = higher(c.v)[0];
    return [`Du hast ${oneOf(has)}, das reicht nicht.`, `${low === TOP ? `Jetzt hilft nur noch ${valueName(TOP)}` : `Sag mindestens ${oneOf(low)} an`}. ${next} muss es dir glauben.`];
  }
  if (v.phase === 'wahl') {
    const who = c.seat === me ? 'dir' : nm(v, c.seat);
    if (!mine) return [`Glaubt ${nm(v, v.turn)} ${c.seat === me ? 'dir' : 'das'}?`, c.seat === me && v.my ? `Du hast ${valueOf(v.my) === c.v ? 'wirklich' : 'in Wahrheit'} ${oneOf(valueOf(v.my))}.` : c.blind ? `${c.seat === me ? 'Du hast' : who + ' hat'} selbst nicht nachgesehen.` : 'Zweifeln oder selbst würfeln.'];
    if (v.my) return [`Glaubst du ${who} ${withArticle(c.v)}?`, `Es ist noch dein Wurf: ${valueName(valueOf(v.my))}.`];
    if (c.v === TOP) return [`${who} sagt ${valueName(TOP)}!`, v.p[me].lives === 1 ? 'Glauben kostet dein letztes Leben. Nachsehen ist deine einzige Chance.' : `Glauben kostet ein Leben. Nachsehen kostet zwei, wenn es stimmt. Wenn nicht, verliert ${who} ${lives(v.cfg.lie)}.`];
    return [`Glaubst du ${who} ${withArticle(c.v)}?`, c.blind ? `${who} hat selbst nicht nachgesehen. Wer glaubt, würfelt und muss mehr ansagen.` : 'Wer glaubt, würfelt selbst und muss mehr ansagen.'];
  }
  return ['', ''];
}
export const headline = (v) => (v.phase === 'ende' ? 'Die Partie ist vorbei' : v.phase === 'offen' ? `Runde ${v.round}` : v.turn === v.me ? 'Du bist dran' : `${nm(v, v.turn)} ist dran`);

export function rulesHTML(c) {
  const top = esc(nameOf('maexchen'));
  return `<h3>So geht es</h3>
<p>Du würfelst verdeckt mit zwei Würfeln. Der höhere zählt als Zehner: 4 und 3 sind 43.</p>
<p>Dann sagst du an, was du hast, oder du lügst. Es muss <b>mehr</b> sein als die Ansage vor dir.</p>
<p>Der Nächste glaubt dir und würfelt selbst, oder er sagt „Glaub ich nicht!“ und der Becher geht hoch. War es gelogen, verlierst du ein Leben. War es nicht gelogen, verliert er eins. Weniger ansagen, als du hast, ist keine Lüge.</p>
<p class="mx-order">${MIXED.map((x) => `<span>${x}</span>`).join('')}${PAIRS.map((x) => `<span class="mx-pr">${x}</span>`).join('')}<span class="mx-tp">${top}</span></p>
<p><b>${top}</b> ist 2 und 1 und schlägt alles. Wer es glaubt, verliert ein Leben, ohne nachzusehen. Wer es anzweifelt, verliert zwei, wenn es stimmt. Ist es gelogen, verliert der Lügner ${lives(c.lie)}.</p>
${c.blind ? '<p><b>Ungesehen weitergeben:</b> Statt zu würfeln, darfst du den Becher zulassen und einfach mehr ansagen.</p>' : ''}
<p>Wer ein Leben verloren hat, beginnt die nächste Runde. Jeder hat ${c.lives} Leben. Wer als Letzter noch eins hat, gewinnt.</p>`;
}
