// Alle Texte des Spiels. w(i) liefert den Namen eines Platzes, „Du“ ist immer der eigene.
import { nameOf } from '../names.js';
import { augen, isTrumpf, klasse, summe } from './spiel.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const GAME = nameOf('skat');
export const plus = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
export const listText = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
export const punkteText = (n) => `${n < 0 ? '−' + -n : n} ${Math.abs(n) === 1 ? 'Punkt' : 'Punkte'}`;

export const nenne = (v, roster) => (i) => (i === v.me ? 'du' : roster[i] ? String(roster[i].name) : '?');
const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// „Kreuz ist Trumpf“, „Grand Hand, Schneider angesagt“
export function spielText(sp, b) {
  if (!sp) return '';
  if (sp.art === 'ramsch') return `Ramsch, die ${b.bube(4)} sind Trumpf`;
  const extra = [sp.ouvert ? 'offen' : sp.schwarz ? 'schwarz angesagt' : sp.schneider ? 'Schneider angesagt' : ''].filter(Boolean);
  if (['grand', 'null'].includes(sp.art) || sp.hand) return [b.art(sp.art) + (sp.hand ? ' Hand' : ''), ...extra].join(', ');
  return `${b.art(sp.art)} ist Trumpf`;
}
export function untertitel(v, w, b) {
  if (v.phase === 'reizen') return `Spiel ${v.game} von ${v.total}${v.doppelt ? ', zählt doppelt' : ''}`;
  if (v.phase === 'aus') return 'Das Spiel ist vorbei';
  if (v.phase === 'ende' && v.res.art === 'passe') return 'Alle haben gepasst';
  if (v.solo === null) return spielText(v.sp, b);
  const wer = v.solo === v.me ? 'du spielst allein' : `${w(v.solo)} spielt allein`;
  return v.sp ? `${spielText(v.sp, b)}, ${wer}` : gross(wer);
}
// Zeile auf dem Schild eines Mitspielers.
export function schild(v, i, w) {
  if (!v.act.includes(i)) return 'setzt aus';
  if (v.phase === 'reizen') {
    const x = v.reiz.last[i];
    return x === 'passe' ? 'passt' : x === 'ja' ? `hält ${v.reiz.w}` : x ? `sagt ${x}` : v.act[0] === i ? 'Vorhand' : v.act[1] === i ? 'Mittelhand' : 'Hinterhand';
  }
  if (v.solo === null) return `${v.won[i]} ${v.won[i] === 1 ? 'Stich' : 'Stiche'}`;
  if (v.solo === i) return v.sp ? 'spielt allein' : `für ${v.reiz.w}`;
  if (!v.sp) return 'passt';
  const p = v.act.find((x) => x !== i && x !== v.solo);
  return `mit ${p === v.me ? 'dir' : w(p)}`;
}

// Auf schmalen Schildern ist nur Platz für ein kurzes Wort.
const KURZ = { 'spielt allein': 'allein', Vorhand: 'vorn', Mittelhand: 'Mitte', Hinterhand: 'hinten', 'Computer spielt': 'Computer' };
export const kurz = (t) => KURZ[t] || t;
// Hinweis über den eigenen Karten.
export function hinweis(v, w, b) {
  const dran = v.turn >= 0 && v.turn === v.me; const r = v.reiz;
  if (v.phase === 'reizen') {
    if (!dran) return `${gross(w(v.turn))} überlegt.`;
    if (r.am === 'hear') return `${gross(w(r.say))} sagt ${r.w}. Hältst du?`;
    return r.stufe === 2 ? 'Die anderen haben gepasst. Spielst du?' : r.w ? `Bisher ${r.w}. Reizt du weiter?` : `Reizt du ${w(r.hear)}?`;
  }
  if (v.phase === 'skat') return dran ? `Du spielst allein, gereizt ${r.w}.` : `${gross(w(v.solo))} spielt für ${r.w}.`;
  if (v.phase === 'druecken') return dran ? 'Leg zwei Karten weg und wähl dein Spiel.' : `${gross(w(v.solo))} drückt zwei Karten.`;
  if (v.phase === 'stich') return `Der Stich geht an ${v.last.w === v.me ? 'dich' : w(v.last.w)}.`;
  if (v.phase !== 'stiche') return '';
  if (!dran) return `${gross(w(v.turn))} ist dran.`;
  if (!v.trick.length) return 'Du kommst heraus.';
  if (v.legal.length < v.mine.length) return musst(v, b);
  const { art } = v.sp; const led = klasse(v.trick[0][1], art);
  if (klasse(v.legal[0], art) === led) return 'Du bist dran.';
  if (led === 't') return 'Du hast keinen Trumpf, leg irgendwas ab.';
  return `Du hast kein ${b.farbe(led)}, ${v.legal.some((c) => isTrumpf(c, art)) ? 'also darfst du stechen' : 'leg irgendwas ab'}.`;
}
const bedien = (v, b) => { const k = klasse(v.trick[0][1], v.sp.art); return k === 't' ? 'Trumpf' : b.farbe(k); };
export const musst = (v, b) => `Du musst ${bedien(v, b)} bedienen.`;

const STUFE = { mit: (n) => `mit ${n}`, ohne: (n) => `ohne ${n}`, spiel: () => 'Spiel', hand: () => 'Hand', schneider: () => 'Schneider', schneiderAn: () => 'angesagt', schwarz: () => 'schwarz', schwarzAn: () => 'angesagt', ouvert: () => 'offen' };
// „mit 2, Spiel 3, Schneider 4“
export function rechnung(st) { let s = 0; return st.map(([k, n], i) => { s += n; return i ? `${STUFE[k](n)} ${s}` : STUFE[k](n); }).join(', '); }

// Ausgang eines Spiels: { kopf, zeilen }
export function ergebnis(v, w, b) {
  const r = v.res; const du = (i) => i === v.me;
  if (r.art === 'passe') return { kopf: 'Eingepasst', zeilen: ['Keiner wollte spielen. Der Nächste gibt.'] };
  const mal = r.mal > 1 ? `Zählt ${r.mal}-fach${[r.kontra === 1 ? 'Kontra' : r.kontra === 2 ? 'Kontra und Re' : '', r.doppelt ? 'Bock' : ''].filter(Boolean).map((x, i) => (i ? ' und ' : ': ') + x).join('')}.` : '';
  if (r.art === 'ramsch') {
    if (r.durch !== null) return { kopf: `${gross(w(r.durch))} ${du(r.durch) ? 'machst' : 'macht'} alle Stiche!`, zeilen: ['Durchmarsch bringt 120 Punkte.', mal].filter(Boolean) };
    const l = r.verlierer; const max = r.pts[l[0]];
    return { kopf: `${gross(listText(l.map(w)))} ${l.length > 1 ? 'verlieren' : du(l[0]) ? 'verlierst' : 'verliert'}`, zeilen: [`Die meisten Augen: ${max}`, r.jungfern.length ? `${gross(listText(r.jungfern.map(w)))} ${du(r.jungfern[0]) && r.jungfern.length === 1 ? 'hast' : r.jungfern.length > 1 ? 'haben' : 'hat'} keinen Stich, das zählt doppelt.` : '', mal].filter(Boolean) };
  }
  const kopf = `${gross(w(r.solo))} ${r.won ? (du(r.solo) ? 'gewinnst' : 'gewinnt') : du(r.solo) ? 'verlierst' : 'verliert'}`;
  const name = b.art(r.art) + (r.sp.hand ? ' Hand' : '') + (r.sp.ouvert ? ' offen' : '');
  const z = [];
  if (r.art === 'null') { z.push(r.won ? 'Kein einziger Stich' : 'Ein Stich ist einer zu viel', `${name} zählt ${r.wert}`); } else {
    z.push(r.warum === 'schwarz' ? 'Schwarz angesagt, aber ein Stich ging weg' : `${r.augen} zu ${120 - r.augen} Augen${r.warum === 'schneider' ? ', für Schneider fehlen Augen' : ''}`);
    if (r.ueber) z.push(`Überreizt: Das Spiel zählt nur ${r.stufen.reduce((a, x) => a + x[1], 0) * r.grund}, gereizt waren ${r.reiz}`, `${name}: ${r.faktor} × ${r.grund} = ${r.wert}`);
    else z.push(rechnung(r.stufen), `${name}: ${r.faktor} × ${r.grund} = ${r.wert}`);
  }
  if (!r.won) z.push('Verloren zählt doppelt.');
  if (mal) z.push(mal);
  if (r.bock) z.push(`${{ sechzig: '60 zu 60', grand: 'Grand Hand gewonnen', re: 'Kontra und Re' }[r.bock]}: Die nächsten ${v.n} Spiele zählen doppelt.`);
  return { kopf, zeilen: z };
}
// „Kontra, zählt doppelt“ während des Spiels
export function faktorText(v) {
  const x = (v.doppelt ? 2 : 1) * 2 ** v.kontra;
  if (x < 2) return '';
  return `${listText([v.kontra ? 'Kontra' : '', v.kontra > 1 ? 'Re' : '', v.doppelt ? 'Bock' : ''].filter(Boolean))}: zählt ${{ 2: 'doppelt', 4: 'vierfach', 8: 'achtfach' }[x]}`;
}
export const STELLE = ['Vorhand', 'Mittelhand', 'Hinterhand'];
// Balken mit den Augen: links, rechts, Stand, Ziel (null: keiner)
export function stand(v, w) {
  if (!v.pts || !['stiche', 'stich'].includes(v.phase)) return null;
  const { solo, sp, me } = v; const mit = me !== null && v.act.includes(me);
  if (solo === null) return mit ? { l: `Deine Augen: ${v.pts[me]}`, r: 'Wenig ist gut', x: v.pts[me], ziel: 0 } : null;
  const a = v.pts[solo] + (v.skat ? summe(v.skat) : 0); const g = v.act.reduce((x, i) => x + (i === solo ? 0 : v.pts[i]), 0);
  if (me === solo) return { l: `Deine Augen${v.skat ? ' mit Skat' : ''}: ${a}`, r: sp.schwarz ? 'Du brauchst alle Stiche' : `${sp.schneider ? 90 : 61} zum Sieg`, x: a, ziel: sp.schwarz ? 120 : sp.schneider ? 90 : 61 };
  if (mit) return { l: `Eure Augen: ${g}`, r: sp.schwarz ? 'Ein Stich reicht' : `${sp.schneider ? 31 : 60} zum Sieg`, x: g, ziel: sp.schwarz ? 0 : sp.schneider ? 31 : 60 };
  return { l: `${w(solo)}: ${a} Augen`, r: `Gegner: ${g}`, x: a, ziel: 61 };
}
export const imStich = (t) => t.reduce((a, [, c]) => a + augen(c), 0);

export function rulesHTML(cfg, b) {
  const [k, p, h, r] = ['k', 'p', 'h', 'r'].map(b.farbe); const B = b.bube(4); const D = b.de ? 'Ober' : 'Dame';
  return `<h3>So geht es</h3>
<p>Drei spielen: einer allein, die anderen zwei gemeinsam gegen ihn. Sitzen mehr am Tisch, setzt reihum aus, wer gibt.</p>
<h4>Reizen</h4><p>Wer am höchsten reizt, spielt allein. Dein Blatt reicht so weit: Grundwert mal (Spitzen plus 1).</p>
<ul><li>Grundwerte: ${r} 9, ${h} 10, ${p} 11, ${k} 12, Grand 24.</li><li>Spitzen: Hast du den ${k}-${B}, zählt, wie viele der höchsten Trümpfe du ohne Lücke hast. Hast du ihn nicht, zählt, wie viele dir von oben fehlen.</li><li>Null zählt fest 23, aus der Hand 35, offen 46, beides 59.</li><li>Achtung: Fehlen dir hohe ${B} und einer davon liegt im Skat, zählt dein Spiel weniger als gedacht. Zählt es weniger als gereizt, hast du verloren.</li></ul>
<h4>Karten</h4><ul><li>Augen: Ass 11, 10 zählt 10, König 4, ${D} 3, ${b.bube(1)} 2, der Rest 0. Zusammen sind es 120.</li><li>Reihenfolge: Ass, 10, König, ${D}, 9, 8, 7. Die ${B} sind immer Trumpf: ${k}, ${p}, ${h}, ${r}.</li><li>Grand: Nur die ${B} sind Trumpf.</li><li>Null: Kein Trumpf, die 10 liegt zwischen 9 und ${b.bube(1)}. Wer allein spielt, darf keinen Stich machen.</li><li>Du musst die Farbe oder den Trumpf bedienen, der zuerst lag.</li></ul>
<h4>Gewinnen</h4><ul><li>Wer allein spielt, braucht 61 Augen. Der Skat zählt für ihn.</li><li>Bleiben die Verlierer bei höchstens 30 Augen (Schneider) oder ohne Stich (schwarz), steigt der Wert je um einen Grundwert. Ebenso für Hand, für jede Ansage und für offene Karten.</li><li>Verloren zählt doppelt minus.</li>${cfg.zaehl === 'turnier' ? '<li>Turnierzählung: gewonnen 50 dazu, verloren 50 weniger. Verliert der Alleinspieler, bekommt jeder andere 40 Punkte, ab vier Leuten 30.</li>' : ''}</ul>
${cfg.ramsch ? `<h4>Ramsch</h4><p>Passen alle, spielt jeder für sich, nur die ${B} sind Trumpf. Wer die meisten Augen hat, bekommt sie als Minus. Den Skat nimmt der letzte Stich. Bleibt jemand ohne Stich, zählt es doppelt. Alle Stiche bringen 120 Punkte.</p>` : ''}
${cfg.kontra ? '<h4>Kontra und Re</h4><p>Wer gegen den Alleinspieler spielt, kann bis zu seiner ersten Karte Kontra sagen, dann zählt das Spiel doppelt. Der Alleinspieler kann bis zu seiner nächsten Karte Re sagen, dann vierfach.</p>' : ''}
${cfg.bock ? '<h4>Bock</h4><p>Nach 60 zu 60, einem gewonnenen Grand Hand oder einem Re zählt eine ganze Runde doppelt.</p>' : ''}`;
}
