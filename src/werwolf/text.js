// Alle Texte von Werwolf: Rollen, Erzähler, Aufforderungen, Rückblick und Regeln. Selbst geschrieben.
import { extrasOf, villagers, wolvesFor } from './config.js';
import { targetsOf } from './rules.js';

export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ROLLEN = {
  wolf: { name: 'Werwolf', war: 'war ein Werwolf', text: 'Nachts holst du mit den anderen Werwölfen jemanden aus dem Dorf. Am Tag tust du ganz harmlos.' },
  seherin: { name: 'Seherin', war: 'war die Seherin', text: 'Jede Nacht schaust du in ein Haus und erfährst, ob dort ein Werwolf wohnt.' },
  heiler: { name: 'Heiler', war: 'war der Heiler', text: 'Jede Nacht bewachst du ein Haus, auch dein eigenes. Dort kommen die Werwölfe nicht hinein. Zweimal hintereinander dasselbe Haus geht nicht.' },
  hexe: { name: 'Hexe', war: 'war die Hexe', text: 'Du hast zwei Tränke für das ganze Spiel. Der eine rettet, wen die Werwölfe holen wollen. Der andere vergiftet jemanden.' },
  jaeger: { name: 'Jäger', war: 'war der Jäger', text: 'Solange du lebst, bist du ein ganz normaler Nachbar. Stirbst du, nimmst du noch jemanden mit.' },
  amor: { name: 'Amor', war: 'war Amor', text: 'In der ersten Nacht verliebst du zwei Leute ineinander, wenn du willst auch dich selbst. Stirbt einer von beiden, stirbt auch der andere.' },
  dorf: { name: 'Dorfbewohner', war: 'gehörte einfach zum Dorf', text: 'Du hast keine besonderen Kräfte, nur Augen, Ohren und eine Stimme. Finde heraus, wer lügt.' },
  leiter: { name: 'Erzähler', war: 'hat erzählt', text: 'Du siehst alle Rollen und führst durch die Nacht. Verrate nichts.' },
};
export const roleText = (r, cfg) => (r === 'seherin' && cfg.blick === 'rolle' ? 'Jede Nacht schaust du in ein Haus und erfährst, wer dort wirklich wohnt.' : ROLLEN[r].text);
const ZIEL = { wolf: 'Ihr gewinnt, sobald ihr mindestens so viele seid wie die anderen.', leiter: '' };
export const goalText = (r) => ZIEL[r] ?? 'Das Dorf gewinnt, wenn kein Werwolf mehr lebt.';

const ORD = ['', 'Erste', 'Zweite', 'Dritte', 'Vierte', 'Fünfte', 'Sechste', 'Siebte', 'Achte', 'Neunte', 'Zehnte'];
export const ordNight = (n) => (ORD[n] ? `${ORD[n]} Nacht` : `${n}. Nacht`);
export const ordDay = (n) => (ORD[n] ? `${ORD[n]}r Tag` : `${n}. Tag`);
export const headline = (v) => {
  if (v.phase === 'rolle') return 'Das Dorf zieht ein';
  if (v.phase === 'ende') return 'Die Partie ist vorbei';
  if (v.phase === 'nacht' || v.phase === 'hexe') return ordNight(v.n);
  return v.phase === 'stich' ? 'Stichwahl' : ordDay(v.n);
};
export const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const und = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1]);
const nm = (v, i) => v.p[i].name;
const pickOf = (list, k) => list[k % list.length];
const stimmen = (n) => (n === 1 ? '1 Stimme' : `${n} Stimmen`);

// ---------- Was der Erzähler berichtet ----------
const NACHTS = [
  (n) => `${n} kommt heute nicht zum Frühstück.`,
  (n) => `Bei ${n} steht die Tür offen, und das Bett ist kalt.`,
  (n) => `Von ${n} fehlt jede Spur. Nur ein Pantoffel liegt noch im Hof.`,
  (n) => `Die Nachbarn klopfen bei ${n}. Niemand macht auf.`,
  (n) => `Vor dem Haus von ${n} sind tiefe Kratzer im Holz.`,
  (n) => `Die Suppe von ${n} steht noch auf dem Herd, seit gestern Abend.`,
];
const RUHIG = [
  'Alle sind noch da. Der Bäcker hat sogar zu viel gebacken.',
  'Eine ruhige Nacht. Nur ein Huhn fehlt, und das zählt nicht.',
  'Das ganze Dorf ist wohlauf und tut so, als hätte es gut geschlafen.',
  'Niemand fehlt. Trotzdem schaut sich keiner richtig in die Augen.',
];
const UNEINS = [
  'Das Dorf wird sich nicht einig. Heute muss niemand gehen.',
  'Viel geredet, nichts entschieden. Alle gehen schlafen, auch die Falschen.',
  'Die Versammlung endet ohne Ergebnis und mit kalten Füßen.',
];
// Ein Satz je Toter: { z, text, role }
export function newsLines(v) {
  return v.news.map(({ z, how }, i) => {
    const me = z === v.me; const n = nm(v, z);
    const text = how === 'nacht' ? (me ? 'Dich hat es heute Nacht erwischt.' : pickOf(NACHTS, v.spruch + i)(n))
      : how === 'dorf' ? (me ? 'Das Dorf hat gegen dich entschieden.' : `Das Dorf hat entschieden: ${n} muss gehen.`)
        : how === 'schuss' ? (me ? `${nm(v, v.schuetze)} nimmt dich mit.` : `${v.schuetze === v.me ? 'Du nimmst' : nm(v, v.schuetze) + ' nimmt'} ${n} mit.`)
          : me ? 'Dir bricht es das Herz: Deine große Liebe ist tot.' : `${n} stirbt vor Kummer. Die beiden waren ein Paar.`;
    const r = v.p[z].role;
    return { z, text, role: r && !me ? `${n} ${ROLLEN[r].war}.` : '' };
  });
}
export function reportTitle(v) {
  if (v.news.length) return '';
  if (v.kind === 'schuss') return 'Der Jäger lässt das Gewehr sinken.';
  return v.kind === 'urteil' ? pickOf(UNEINS, v.spruch) : pickOf(RUHIG, v.spruch);
}
export function voteLine(v) {
  const r = v.res;
  if (!r) return '';
  const top = r.c.map((c, i) => [i, c]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([i, c]) => `${i === v.me ? 'Du' : nm(v, i)} ${c}`);
  return [...top, ...(r.ab ? [`enthalten ${r.ab}`] : [])].join(', ');
}

// Offene Wahl: wer gegen wen gestimmt hat, die meisten Stimmen zuerst. [{ titel, wer }]
export function voteList(v) {
  const list = v.votes && v.cfg.wahl === 'offen' ? v.votes : v.phase === 'bericht' && v.kind === 'urteil' && v.res ? v.res.votes : null;
  if (!list) return [];
  const by = new Map();
  list.forEach((z, i) => { if (z !== null) by.set(z, [...(by.get(z) || []), i === v.me ? 'Du' : nm(v, i)]); });
  return [...by].sort((a, b) => (a[0] < 0) - (b[0] < 0) || b[1].length - a[1].length).map(([z, wer]) => ({ titel: `${z < 0 ? 'Enthalten' : z === v.me ? 'Gegen dich' : `Gegen ${nm(v, z)}`}: ${wer.length}`, wer: wer.join(', ') }));
}

// ---------- Aufforderung im unteren Feld ----------
// ui: { z: angetipptes Haus, y: zweites (Amor) oder Giftziel (Hexe), h: retten }, reiner Text, noch nicht maskiert.
// Knöpfe: { do, label, kind, off }
const COVER = 'Alle anderen tippen jetzt auch etwas an. So verrät sich keiner.';
export function panel(v, x, ui, boss) {
  const me = v.me; const up = me !== null && v.p[me].alive; const z = ui.z ?? -1; const y = ui.y ?? -1;
  const n = (i) => (i === me ? 'dir selbst' : nm(v, i)); const b = (act, label, kind = 'hot', off = false) => ({ act, label, kind, off });
  const out = { big: '', small: '', note: '', buttons: [], lines: [] };
  const ghost = me === null ? 'Du schaust zu.' : me === v.teller ? '' : 'Du bist ein Geist und schaust zu.';
  const fehlen = v.wait === 1 ? 'Einer fehlt noch.' : `${v.wait} fehlen noch.`;
  if (v.phase === 'rolle') {
    if (!up) return { ...out, big: me === v.teller && me !== null ? 'Alle lesen ihre Rolle.' : 'Die Rollen werden verteilt.', small: v.wait ? fehlen : 'Gleich wird es dunkel.' };
    return x.d ? { ...out, big: 'Merk dir deine Rolle.', small: v.wait ? `${fehlen} Dann wird es dunkel.` : 'Gleich wird es dunkel.' }
      : { ...out, big: 'Schau dir deine Rolle an.', small: 'Halte die Karte gedrückt. Pass auf, dass niemand mitliest.', buttons: [b('ready', 'Ich kenne meine Rolle', 'hot', !ui.seen)] };
  }
  if (v.phase === 'nacht' || v.phase === 'hexe') return night(v, x, ui, { out, up, z, y, n, b, ghost, fehlen });
  if (v.phase === 'bericht') {
    const lines = newsLines(v);
    return { ...out, big: reportTitle(v), lines, small: v.kind === 'urteil' ? voteLine(v) : '', buttons: boss ? [b('go', 'Weiter', 'plain')] : [], tools: voteList(v).length ? [b('votes', 'Wer gegen wen?', 'link')] : [] };
  }
  if (v.phase === 'schuss') {
    if (v.jaeger !== me) return { ...out, big: `${nm(v, v.jaeger)} war der Jäger.`, small: 'Er greift noch einmal zum Gewehr.' };
    return { ...out, big: 'Du bist der Jäger.', small: z >= 0 ? `Du nimmst ${nm(v, z)} mit.` : 'Tippe an, wen du mitnimmst.', buttons: [b('shoot', z >= 0 ? `${nm(v, z)} mitnehmen` : 'Haus antippen', 'hot', z < 0), b('noshoot', 'Niemanden', 'plain')] };
  }
  if (v.phase === 'tag' || v.phase === 'stich') {
    const mine = up ? v.votes[me] : null; const did = v.voted.filter(Boolean).length;
    out.note = `${did} von ${v.all} haben gestimmt`;
    out.big = v.phase === 'stich' ? `Gleichstand: ${und(v.tied.map((i) => (i === me ? 'du' : nm(v, i))))}.` : v.n === 1 || !v.res ? 'Wer ist ein Werwolf?' : 'Wer von euch lügt?';
    out.small = v.phase === 'stich' ? 'Stimmt noch einmal ab. Bleibt es gleich, muss niemand gehen.' : 'Redet miteinander und stimmt ab.';
    if (!up) out.small = [out.small, ghost].filter(Boolean).join(' ');
    else {
      const can = targetsOf(v, x);
      if (v.soon) out.small = 'Alle haben gestimmt. Gleich wird ausgezählt.';
      else if (mine !== null) out.small = `${mine < 0 ? 'Du enthältst dich' : `Deine Stimme: ${nm(v, mine)}`}. Du kannst dich noch umentscheiden.`;
      else if (!can.length) out.small = 'Du stehst zur Wahl und kannst dich nur enthalten.';
      out.buttons = [b('vote', z >= 0 ? `${nm(v, z)} anklagen` : 'Haus antippen', 'hot', z < 0 || z === mine), b('abstain', 'Enthalten', 'plain', mine === -1)];
    }
    out.tools = voteList(v).length ? [b('votes', 'Wer gegen wen?', 'link')] : [];
    if (boss) out.tools = [...out.tools, ...(v.phase === 'tag' && v.left !== null && !v.soon ? [b('more', 'Eine Minute länger', 'link')] : []), b('count', 'Jetzt auszählen', 'link')];
    return out;
  }
  return { ...out, ...endPanel(v), buttons: [b('log', 'Was ist passiert?', 'plain')], boss };
}

function night(v, x, ui, { out, up, z, y, n, b, ghost, fehlen }) {
  const hour = v.phase === 'hexe'; const r = x.r;
  if (!up) return { ...out, big: hour ? 'Die Hexe ist wach.' : 'Das Dorf schläft.', small: [ghost, v.wait ? fehlen : 'Gleich wird es hell.'].filter(Boolean).join(' '), note: '' };
  const ready = (label, off = z < 0) => [b('done', label, 'hot', off)];
  const seen = r === 'seherin' && x.seen.length ? x.seen[x.seen.length - 1] : null;
  const vision = seen ? (seen[1] === 1 ? `Bei ${nm(v, seen[0])} wohnt ein Werwolf!` : seen[1] === 0 ? `Bei ${nm(v, seen[0])} wohnt kein Werwolf.` : `${nm(v, seen[0])} ist: ${ROLLEN[seen[1]].name}.`) : '';
  if (x.d && !(r === 'wolf' && !hour && x.u)) {
    const wait = v.wait ? fehlen : 'Gleich geht es weiter.';
    if (vision && x.neu) return { ...out, big: vision, small: `Behalte es für dich oder nutze es klug. ${wait}`, note: '' };
    return { ...out, big: hour ? 'Du schläfst weiter.' : r === 'wolf' ? (z >= 0 ? `Ihr holt ${nm(v, z)}.` : 'Heute Nacht holt ihr niemanden.') : 'Fertig für heute Nacht.', small: wait };
  }
  if (hour) {
    if (r !== 'hexe') return { ...out, big: 'Die Hexe ist wach.', small: `${vision && x.neu ? vision : 'Du schläfst.'} Tippe irgendein Haus an.`, note: 'Es passiert nichts, aber so fällt die Hexe nicht auf.', buttons: ready('Weiterschlafen') };
    const o = x.opfer; const can = targetsOf(v, x); const row = [];
    if (x.trank.heil && o >= 0) row.push(b('heal', ui.h ? `${o === v.me ? 'Du wirst' : nm(v, o) + ' wird'} gerettet` : `${o === v.me ? 'Dich' : nm(v, o)} retten`, ui.h ? 'on' : 'plain'));
    if (x.trank.gift) row.push(b('poison', y >= 0 ? `Gift für ${nm(v, y)}` : z >= 0 && can.includes(z) ? `${nm(v, z)} vergiften` : 'Vergiften', y >= 0 ? 'on' : 'plain', y < 0 && (z < 0 || (ui.h && z === o))));
    const leer = !x.trank.heil && !x.trank.gift;
    return { ...out, big: o < 0 ? 'Die Werwölfe holen heute niemanden.' : o === v.me ? 'Die Werwölfe wollen dich holen!' : `Die Werwölfe wollen ${nm(v, o)} holen.`, small: leer ? 'Deine Tränke sind leer. Tippe trotzdem ein Haus an, damit du nicht auffällst.' : 'Willst du etwas tun? Tippe auf jeden Fall ein Haus an.', row, buttons: ready(ui.h || y >= 0 ? 'So machen' : 'Nichts tun', z < 0) };
  }
  if (r === 'wolf') {
    const pals = x.m.filter((i) => v.p[i].alive); const o = (x.o || []).filter((q) => q[1] >= 0);
    const wir = pals.length ? `Du und ${und(pals.map((i) => nm(v, i)))} seid die Werwölfe.` : x.m.length ? 'Du bist der letzte Werwolf.' : 'Du bist der einzige Werwolf.';
    const tipp = o.map((q) => `${nm(v, q[0])} tippt ${q[1] === z ? 'auch ' : ''}auf ${nm(v, q[1])}.`).join(' ');
    return { ...out, big: x.u && x.d ? 'Einigt euch auf ein Haus.' : 'Wen holt ihr heute Nacht?', small: [wir, tipp].filter(Boolean).join(' '), note: COVER, buttons: ready(z >= 0 ? `${nm(v, z)} holen` : 'Haus antippen', z < 0 || (x.d && x.u && z === ui.sent)) };
  }
  if (r === 'seherin') return { ...out, big: 'In welches Haus schaust du?', small: v.cfg.blick === 'rolle' ? 'Du erfährst, wer dort wirklich wohnt.' : 'Du erfährst, ob dort ein Werwolf wohnt.', note: COVER, buttons: ready(z >= 0 ? `Bei ${nm(v, z)} nachsehen` : 'Haus antippen') };
  if (r === 'heiler') return { ...out, big: 'Wen bewachst du heute Nacht?', small: x.last >= 0 && v.p[x.last].alive ? `Letzte Nacht warst du bei ${n(x.last)}, heute geht das nicht.` : 'Dort kommen die Werwölfe nicht hinein.', note: COVER, buttons: ready(z === v.me ? 'Mein Haus bewachen' : z >= 0 ? `${nm(v, z)} bewachen` : 'Haus antippen') };
  if (r === 'amor' && v.n === 1) {
    const name = (i) => (i === v.me ? 'Du' : nm(v, i));
    return { ...out, big: 'Wer verliebt sich?', small: y >= 0 ? `${name(z)} und ${name(y)} werden ein Paar.` : z >= 0 ? `${name(z)} und wer noch?` : 'Tippe zwei Häuser an, wenn du willst auch dein eigenes.', note: COVER, buttons: ready(y >= 0 ? 'Verlieben' : 'Zwei Häuser antippen', y < 0) };
  }
  return { ...out, big: 'Wen hast du im Verdacht?', small: 'Tippe ein Haus an. Das sieht niemand.', note: 'Am Ende zeigt sich, wer die beste Spürnase hat.', buttons: ready(z >= 0 ? `${nm(v, z)} im Auge behalten` : 'Haus antippen') };
}

// ---------- Ende ----------
export const didWin = (v, i) => (v.win === 'liebe' ? !!v.couple && v.couple.includes(i) : v.win === 'wolf' ? v.p[i].role === 'wolf' : v.win === 'dorf' ? !['wolf', 'leiter'].includes(v.p[i].role) : false);
function endPanel(v) {
  const big = { dorf: 'Das Dorf gewinnt!', wolf: 'Die Werwölfe gewinnen!', liebe: 'Das Liebespaar gewinnt!', niemand: 'Niemand ist mehr da.' }[v.win];
  const why = { dorf: 'Kein Werwolf ist mehr übrig.', wolf: 'Das Dorf kann sich nicht mehr wehren.', liebe: 'Wolf und Mensch ziehen zusammen fort.', niemand: 'Nur der Wind geht noch durch die Gassen.' }[v.win];
  const mine = v.me === null || v.p[v.me].role === 'leiter' || v.win === 'niemand' ? '' : didWin(v, v.me) ? 'Du hast gewonnen.' : 'Du hast verloren.';
  return { big, small: [why, mine].filter(Boolean).join(' '), note: noseLine(v) };
}
export function noseLine(v) {
  const max = Math.max(0, ...v.spur);
  const top = v.spur.map((n, i) => [n, i]).filter((x) => x[0] === max);
  if (!max || top.length > 3) return '';
  const who = top.map((x) => (x[1] === v.me ? 'du' : nm(v, x[1])));
  return `Beste Spürnase: ${und(who)}, ${max} Mal richtig gelegen.`.replace(': du', ': Du');
}
// Rückblick: [{ titel, zeilen }]
export function chronicle(v) {
  const by = (r) => { const i = v.p.findIndex((p) => p.role === r); return i < 0 ? '' : nm(v, i); }; const out = [];
  let look = 0;
  for (const e of v.log) {
    const z = [];
    if (e.t === 'nacht') {
      if (e.paar) z.push(`Amor (${by('amor')}) hat ${nm(v, e.paar[0])} und ${nm(v, e.paar[1])} verliebt.`);
      z.push(e.opfer >= 0 ? `Die Werwölfe wollten ${nm(v, e.opfer)} holen.` : 'Die Werwölfe haben niemanden geholt.');
      if (e.schild >= 0) z.push(`Der Heiler (${by('heiler')}) bewachte ${e.schild === e.opfer ? 'genau dieses Haus' : nm(v, e.schild)}.`);
      if (e.blick >= 0) { const s = v.seen[look++]; z.push(`Die Seherin (${by('seherin')}) schaute bei ${nm(v, e.blick)} nach${s && (s[1] === 1 || s[1] === 'wolf') ? ' und fand einen Werwolf' : ''}.`); }
      if (e.heil) z.push(`Die Hexe (${by('hexe')}) hat ${nm(v, e.opfer)} gerettet.`);
      if (e.gift >= 0) z.push(`Die Hexe (${by('hexe')}) hat ${nm(v, e.gift)} vergiftet.`);
      z.push(e.tot.length ? `Gestorben: ${und(e.tot.map((i) => nm(v, i)))}.` : 'Niemand ist gestorben.');
      out.push({ titel: ordNight(e.n), zeilen: z });
    } else if (e.t === 'tag') {
      const satz = e.gleich ? 'Gleichstand, es gab eine Stichwahl.' : e.z >= 0 ? `${nm(v, e.z)} musste mit ${stimmen(e.c[e.z])} gehen.${e.tot.length > 1 ? ` ${und(e.tot.slice(1).map((i) => nm(v, i)))} starb vor Kummer.` : ''}` : 'Niemand musste gehen.';
      const titel = ordDay(e.n); const vor = out[out.length - 1];
      if (vor && vor.titel === titel) vor.zeilen.push(satz); else out.push({ titel, zeilen: [satz] });
    } else out.push({ titel: 'Der Jäger', zeilen: [e.z >= 0 ? `${nm(v, e.von)} hat ${nm(v, e.z)} mitgenommen.` : `${nm(v, e.von)} hat nicht geschossen.`] });
  }
  return out;
}

// ---------- Erzähler ----------
// Was der Erzähler vorliest, wenn der Spielleiter nicht mitspielt.
export function readAloud(v) {
  if (v.phase === 'rolle') return 'Willkommen im Dorf. Seht euch eure Rolle an und behaltet sie für euch.';
  if (v.phase === 'nacht') return v.n === 1 ? 'Die Laternen gehen aus, das Dorf schläft ein. Doch hinter manchen Fenstern leuchten zwei gelbe Augen. Tippt jetzt alle auf euer Handy.' : 'Wieder wird es dunkel. Schlaft gut, wenn ihr könnt. Tippt jetzt alle auf euer Handy.';
  if (v.phase === 'hexe') return 'In einer Küche brennt noch Licht: Die Hexe rührt in ihrem Kessel. Tippt noch einmal alle auf euer Handy.';
  if (v.phase === 'tag') return 'Das Dorf trifft sich auf dem Platz. Redet miteinander und stimmt ab.';
  return '';
}

// ---------- Regeln ----------
export function rulesHTML(cfg, inRoom) {
  const n = villagers(cfg, inRoom); const w = wolvesFor(cfg, n);
  const p = (t) => `<p>${t}</p>`;
  return `<h3>So geht es</h3>${p(`Im Dorf ${w === 1 ? 'lebt ein heimlicher Werwolf' : `leben ${w} heimliche Werwölfe`}. Jeder bekommt eine Rolle, die nur er selbst kennt.`)}
${p('<b>Nachts</b> holen die Werwölfe jemanden. Besondere Rollen handeln heimlich. Alle tippen etwas an, damit sich niemand verrät.')}
${p(`<b>Am Tag</b> redet ihr miteinander und stimmt ab, wer gehen muss. ${cfg.wahl === 'offen' ? 'Jeder sieht, wer gegen wen stimmt.' : 'Die Wahl ist geheim, am Ende seht ihr nur die Zahlen.'} Bei Gleichstand gibt es eine Stichwahl. Enthalten sich mehr, als gegen jemanden stimmen, muss niemand gehen.`)}
${p(`<b>Tote</b> ${cfg.zeigen ? 'zeigen ihre Rolle' : 'verraten ihre Rolle nicht'} und stimmen nicht mehr mit ab. ${cfg.tote === 'alles' ? 'Sie sehen alle Rollen, dürfen aber nichts sagen.' : 'Sie sehen nur, was alle sehen.'}`)}
${p(`<b>Ende:</b> Das Dorf gewinnt, wenn kein Werwolf mehr lebt. Die Werwölfe gewinnen, sobald sie mindestens so viele sind wie die anderen.${cfg.amor ? ' Sind ein Werwolf und jemand aus dem Dorf verliebt, gewinnen die beiden nur zusammen, als letzte Überlebende.' : ''}`)}
<h3>Rollen in dieser Partie</h3>${['wolf', ...extrasOf(cfg), 'dorf'].map((r) => p(`<b>${ROLLEN[r].name}:</b> ${esc(roleText(r, cfg))}`)).join('')}`;
}
