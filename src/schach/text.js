// Schach: alle Sätze. Ohne Browser, damit die Tests sie prüfen können.
// v ist die Sicht aus rules.js, dazu me (0, 1 oder null für Zuschauer), players [{ name }] und away. l ist der Verlauf dazu.
import { BAUER, SPRINGER, LAEUFER, TURM, DAME, KOENIG, WEISS, SCHWARZ, beuteOf, feldName, figurOf, istEnPassant, istRochade, nachOf, umOf, vonOf } from './brett.js';
import { farbeVon } from './rules.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const FIGUR = {
  [BAUER]: { name: 'Bauer', wen: 'Bauern', w: 0 }, [SPRINGER]: { name: 'Springer', wen: 'Springer', w: 0 }, [LAEUFER]: { name: 'Läufer', wen: 'Läufer', w: 0 },
  [TURM]: { name: 'Turm', wen: 'Turm', w: 0 }, [DAME]: { name: 'Dame', wen: 'Dame', w: 1 }, [KOENIG]: { name: 'König', wen: 'König', w: 0 },
};
const ein = (a) => (a === DAME ? 'eine' : 'einen');
const NUM = ['kein', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const num = (n) => NUM[n] || String(n);
const oder = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} oder ${a[a.length - 1]}`);
export const farbe = (f) => (f === WEISS ? 'Weiß' : 'Schwarz');
// 3 halbe Punkte sind 1½
export const punkte = (n) => (n === 1 ? '½' : `${n >> 1}${n % 2 ? '½' : ''}`);

// Was eine gewählte Figur kann. zuege: ihre erlaubten Züge
export function wahlText(l, von, zuege, zeigen = true) {
  const a = l.p.b[von] & 7; const { name, w } = FIGUR[a]; const er = w ? 'sie' : 'er'; const dein = w ? 'Deine' : 'Dein';
  const ziele = [...new Set(zuege.map(nachOf))];
  if (!zeigen) return { big: `${dein} ${name} auf ${feldName(von)}`, small: `Tipp auf das Feld, auf das ${er} ziehen soll.` };
  if (!ziele.length) return { big: `${dein} ${name} kann nicht ziehen.`, small: l.p.schach() ? 'Dein König steht im Schach.' : '' };
  const schlag = ziele.filter((f) => beuteOf(zuege.find((m) => nachOf(m) === f)));
  const beute = schlag.length === 1 ? beuteOf(zuege.find((m) => nachOf(m) === schlag[0])) : 0;
  const small = beute ? `Auf ${feldName(schlag[0])} schlägt ${er} ${ein(beute)} ${FIGUR[beute].wen}.`
    : schlag.length ? `${w ? 'Sie' : 'Er'} kann auf ${oder(schlag.map(feldName).sort())} schlagen.`
      : zuege.some(istRochade) ? 'Für die Rochade zieh ihn zwei Felder zur Seite.' : zuege.some(umOf) ? 'Er wird dort zu einer neuen Figur.' : 'Tipp auf ein Feld oder zieh die Figur dorthin.';
  return { big: `${dein} ${name} hat ${ziele.length === 1 ? 'ein Feld' : `${num(ziele.length)} Felder`}.`, small };
}
// Warum geht dieser Zug nicht?
export function warum(l, von, nach) {
  const { p } = l; const n = []; const zahl = p.zuege(n);
  if (n.slice(0, zahl).some((m) => vonOf(m) === von && nachOf(m) === nach)) return p.schach() ? 'Dein König steht im Schach. Das hilft ihm nicht.' : 'Dann stünde dein König im Schach.';
  const a = p.b[von] & 7;
  if (a === KOENIG && von >> 4 === nach >> 4 && Math.abs(von - nach) === 2) return 'Die Rochade geht hier nicht. Warum, steht in den Regeln.';
  return `So zieht ${a === DAME ? 'die' : 'der'} ${FIGUR[a].name} nicht.`;
}

const wer = (v, seat) => (seat === v.me ? 'Du' : v.players[seat].name);
const hat = (v, seat) => `${wer(v, seat)} ${seat === v.me ? 'hast' : 'hat'}`;
// Was der letzte Zug war, in Worten
export function neues(v, l) {
  const m = l.letzter;
  if (!m) return null;
  const seat = l.dran === WEISS ? 1 - v.weiss : v.weiss; const a = figurOf(m); const beute = beuteOf(m);
  if (umOf(m)) return `${hat(v, seat)} jetzt ${ein(umOf(m))} ${FIGUR[umOf(m)].wen} mehr.`;
  if (istRochade(m)) return `${hat(v, seat)} rochiert.`;
  if (istEnPassant(m)) return `${hat(v, seat)} im Vorbeigehen (en passant) einen Bauern geschlagen.`;
  if (beute) return `${hat(v, seat)} auf ${feldName(nachOf(m))} ${ein(beute)} ${FIGUR[beute].wen} geschlagen.`;
  return `${hat(v, seat)} ${a === DAME ? 'die' : 'den'} ${FIGUR[a].wen} nach ${feldName(nachOf(m))} gezogen.`;
}

export function schlussText(v) {
  const { art, sieger } = v.ende; const ich = sieger !== null && sieger === v.me; const verl = sieger === null ? null : 1 - sieger;
  const gewinnt = sieger === null ? '' : ich ? 'du gewinnst' : `${v.players[sieger].name} gewinnt`;
  switch (art) {
    case 'matt': return { big: `Matt, ${gewinnt}!`, small: verl === v.me ? 'Dein König kommt nicht mehr weg.' : 'Der König kommt nicht mehr weg.' };
    case 'zeit': return { big: `Zeit um, ${gewinnt}!`, small: `${hat(v, verl)} keine Zeit mehr.` };
    case 'aufgabe': return { big: verl === v.me ? 'Du hast aufgegeben' : `${v.players[verl].name} gibt auf`, small: `${gewinnt.charAt(0).toUpperCase()}${gewinnt.slice(1)} die Partie.` };
    case 'patt': return { big: 'Patt, also unentschieden', small: `${v.zuege.length % 2 ? 'Schwarz' : 'Weiß'} kann nicht mehr ziehen, steht aber nicht im Schach.` };
    case 'material': return { big: 'Unentschieden', small: 'Mit diesen Figuren kann niemand mehr mattsetzen.' };
    case 'dreimal': return { big: 'Unentschieden', small: 'Dieselbe Stellung stand zum dritten Mal da.' };
    case 'fuenfzig': return { big: 'Unentschieden', small: '50 Züge lang wurde nichts geschlagen und kein Bauer gezogen.' };
    case 'zeitremis': return { big: 'Unentschieden', small: 'Eine Uhr ist abgelaufen, aber der andere könnte nicht mehr mattsetzen.' };
    default: return { big: 'Unentschieden', small: 'Beide sind einverstanden.' };
  }
}

// Die zwei Zeilen unter dem Brett. wahl: { von, zuege } oder null
export function headline(v, l, wahl = null) {
  if (v.phase === 'end') return schlussText(v);
  const schach = l.p.schach();
  if (v.dran === v.me) {
    if (wahl) return wahlText(l, wahl.von, wahl.zuege, v.cfg.felder === 'an');
    if (schach) return { big: 'Schach! Du bist dran', small: 'Rette deinen König.' };
    return { big: 'Du bist dran', small: neues(v, l) || 'Du hast Weiß und fängst an.' };
  }
  const name = v.players[v.dran].name;
  return { big: `${name} ist dran`, small: schach ? `${name} steht im Schach.` : v.me !== null && v.angebot && v.angebot.seat === v.me ? 'Du hast Remis angeboten.' : neues(v, l) || (v.me === null ? 'Du schaust zu.' : v.bots[v.dran] ? 'Der Computer überlegt.' : `${name} hat Weiß und fängt an.`) };
}
// Eine offene Frage an mich, null wenn keine da ist
export function frageAnMich(v) {
  if (v.phase !== 'play' || v.me === null) return null;
  if (v.bitte && v.bitte.seat !== v.me) return { auf: 'zurueck', n: v.bitte.n, big: `${v.players[v.bitte.seat].name} möchte den Zug zurücknehmen`, small: 'Bist du einverstanden?', ja: 'Ja, gern', nein: 'Nein' };
  if (v.angebot && v.angebot.seat !== v.me) return { auf: 'remis', n: v.angebot.n, big: `${v.players[v.angebot.seat].name} bietet Remis an`, small: v.dran === v.me ? 'Remis heißt unentschieden. Ziehst du weiter, ist das ein Nein.' : 'Remis heißt unentschieden.', ja: 'Annehmen', nein: 'Ablehnen' };
  return null;
}

export const subline = (v) => `Partie ${v.runde}${v.uhr ? ` mit ${v.cfg.uhr} Minuten` : ''}`;
export const platzText = (v, seat) => `${farbe(farbeVon(v, seat))}${v.punkte[0] + v.punkte[1] ? `, ${punkte(v.punkte[seat])} ${v.punkte[seat] === 1 || v.punkte[seat] === 2 ? 'Punkt' : 'Punkte'}` : v.dran === seat ? (seat === v.me ? ', du bist dran' : ', ist dran') : ''}`;

export function feldText(l, f) {
  const p = l.p.b[f];
  return `${feldName(f)}, ${p ? `${p & 8 ? (FIGUR[p & 7].w ? 'schwarze' : 'schwarzer') : FIGUR[p & 7].w ? 'weiße' : 'weißer'} ${FIGUR[p & 7].name}` : 'leer'}`;
}
// Züge paarweise: ['1. e4 e5', '2. Sf3 …']
export const zugListe = (sans) => Array.from({ length: Math.ceil(sans.length / 2) }, (_, i) => `${i + 1}. ${sans[2 * i]}${sans[2 * i + 1] ? ` ${sans[2 * i + 1]}` : ''}`);
// Was jeder geschlagen hat, die wertvollsten zuerst, und um wie viele Bauern er vorn liegt
const WERT = { [BAUER]: 1, [SPRINGER]: 3, [LAEUFER]: 3, [TURM]: 5, [DAME]: 9 };
export function geschlagen(l, f) {
  const beute = l.zahlen.filter((m, i) => beuteOf(m) && (i % 2 ? SCHWARZ : WEISS) === f).map(beuteOf).sort((a, b) => WERT[b] - WERT[a] || b - a);
  const summe = (x) => { const z = l.p.zaehl(x); return Object.entries(WERT).reduce((n, [a, w]) => n + z[a] * w, 0); };
  return { figuren: beute.map((a) => a | (f ^ 8)), plus: Math.max(0, summe(f) - summe(f ^ 8)) };
}

// Zeilen über dem Brett, wenn jemand fehlt.
export function notices(v, lost = false) {
  if (lost) return [{ text: 'Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.' }];
  return [0, 1].flatMap((seat) => {
    if (!v.away[seat]) return [];
    if (seat === v.me) return [{ text: 'Gerade spielt ein Computer für dich.', act: 'back', label: 'Selbst weiterspielen' }];
    return [{ text: v.away[seat] === 'offline' ? `${v.players[seat].name} ist gerade nicht da. Dauert es länger, zieht ein Computer.` : `Für ${v.players[seat].name} spielt gerade ein Computer.` }];
  });
}

export function rulesHTML(cfg, bild) {
  const f = (a, name, text) => `<div class="rg">${bild(a)}<p><b>${name}</b> ${text}</p></div>`;
  return `<h3>So geht’s</h3>
<p>Wer den König des anderen so angreift, dass er nicht mehr entkommt, gewinnt. Das heißt Matt.</p>
${f(BAUER, 'Bauer:', 'ein Feld geradeaus, vom Startfeld auch zwei. Er schlägt schräg nach vorn.')}
${f(SPRINGER, 'Springer:', 'zwei Felder gerade und eins zur Seite. Er darf über andere springen.')}
${f(LAEUFER, 'Läufer:', 'schräg, so weit er will.')}
${f(TURM, 'Turm:', 'gerade, so weit er will.')}
${f(DAME, 'Dame:', 'gerade und schräg, so weit sie will.')}
${f(KOENIG, 'König:', 'ein Feld in jede Richtung, aber nie auf ein bedrohtes Feld.')}
<h4>Schach</h4><p>Ist dein König angegriffen, musst du ihn sofort retten: wegziehen, etwas dazwischenstellen oder den Angreifer schlagen.</p>
<h4>Rochade</h4><p>Zieh den König zwei Felder zur Seite, der Turm springt auf die andere Seite neben ihn. Das geht nur, wenn beide noch nie gezogen haben, zwischen ihnen alles leer ist und der König nicht im Schach steht, nicht über ein bedrohtes Feld muss und nicht auf einem landet.</p>
<h4>En passant</h4><p>Zieht ein Bauer zwei Felder vor und landet direkt neben deinem Bauern, darfst du ihn schlagen, als wäre er nur ein Feld gezogen. Aber nur sofort im nächsten Zug.</p>
<h4>Umwandlung</h4><p>Kommt dein Bauer ganz hinten an, wird er zu Dame, Turm, Läufer oder Springer.</p>
<h4>Unentschieden (Remis)</h4><p>Remis ist es, wenn jemand nicht ziehen kann, ohne im Schach zu stehen (Patt), wenn dieselbe Stellung zum dritten Mal dasteht, wenn 50 Züge lang nichts geschlagen und kein Bauer gezogen wurde, wenn niemand mehr mattsetzen kann oder wenn ihr euch einigt.</p>
${cfg.uhr === 'aus' ? '' : `<h4>Uhr</h4><p>Jeder hat ${cfg.uhr} Minuten für alle seine Züge. Die Uhr läuft ab dem ersten Zug von Weiß. Ist deine Zeit um, verlierst du, außer der andere könnte gar nicht mehr mattsetzen. Sperrt der Spielleiter sein Handy, steht sie still.</p>`}
<h4>Bedienen</h4><p>Tipp eine Figur an und dann das Feld, oder zieh sie mit dem Finger dorthin.</p>
<h4>Nächste Partie</h4><p>Wer in der ersten Partie Weiß hat, wird ausgelost. Danach wechselt ihr euch ab. Ein Sieg gibt einen Punkt, ein Remis jedem einen halben.</p>`;
}
