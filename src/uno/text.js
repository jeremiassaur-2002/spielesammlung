// Uno: Sätze für das Geschehen am Tisch und die Regelblätter.
import { nameOf } from '../names.js';
import { COLOR_NAMES, SYMS, faceName, symOf, isWild, buildDeck } from './cards.js';
import { VARIANT_INFO, RULES, RULE_INFO, normalize } from './config.js';
import { cardSVG } from './art.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const colorName = (c) => (Object.hasOwn(COLOR_NAMES, c) ? COLOR_NAMES[c] : 'eine Farbe');
export const cards = (n) => (n === 1 ? '1 Karte' : n + ' Karten');

// Ein Ereignis als Satz. who(i) liefert „Du“ oder den Namen; Verben stehen in beiden Formen.
export function eventText(e, v) {
  const me = v.me;
  const nm = (i) => (v.players[i] ? v.players[i].name : 'Jemand');
  const S = (i, du, er) => (i === me ? 'Du ' + du : nm(i) + ' ' + er);
  const acc = (i) => (i === me ? 'dich' : nm(i));
  const dat = (i) => (i === me ? 'dir' : nm(i));
  switch (e.e) {
    case 'deal': return `Runde ${e.round}: Die Karten sind verteilt.`;
    case 'start': return `Los geht es mit ${faceName(e.f)}.`;
    case 'play': {
      let x = S(e.seat, e.jump ? 'wirfst dazwischen: ' : 'legst ', e.jump ? 'wirft dazwischen: ' : 'legt ') + faceName(e.f);
      if (e.color) x += (e.seat === me ? ' und wünschst dir ' : ' und wünscht sich ') + colorName(e.color);
      if (e.target !== undefined && ['whit', 'at2'].includes(symOf(e.f))) x += e.target === me ? '. Es trifft dich' : '. Es trifft ' + nm(e.target);
      return x + '.';
    }
    case 'all': return S(e.seat, 'legst', 'legt') + ` ${cards(e.n)} in ${colorName(e.color)} gleich mit ab.`;
    case 'draw':
      if (!e.n) return S(e.seat, 'ziehst nichts, der Stapel ist leer.', 'zieht nichts, der Stapel ist leer.');
      if (e.why === 'launch') return `Der Werfer spuckt ${cards(e.n)} aus. ` + S(e.seat, 'nimmst sie.', 'nimmt sie.');
      return S(e.seat, 'ziehst ', 'zieht ') + cards(e.n) + '.';
    case 'press': return e.n ? null : (e.by === e.to ? S(e.by, 'drückst', 'drückt') : S(e.by, 'drückst für ', 'drückt für ') + acc(e.to)) + ': Der Werfer bleibt still.';
    case 'skip': return S(e.seat, 'setzt aus.', 'setzt aus.');
    case 'rev': return 'Die Richtung dreht sich um.';
    case 'flip': return e.side ? 'Alles dreht sich auf die dunkle Seite.' : 'Zurück auf die helle Seite.';
    case 'swap': return e.seat === me || e.to === me ? `Du tauschst die Hand mit ${nm(e.seat === me ? e.to : e.seat)}.` : `${nm(e.seat)} tauscht die Hand mit ${nm(e.to)}.`;
    case 'rotate': return 'Alle geben ihre Hand in Spielrichtung weiter.';
    case 'gives': return null;
    case 'give': return S(e.seat, 'gibst ', 'gibt ') + dat(e.to) + ' ' + cards(e.n) + '.';
    case 'claim': return S(e.seat, 'behauptest: ', 'behauptet: ') + faceName(e.f) + '.';
    case 'believe': return S(e.seat, 'glaubst es.', 'glaubt es.');
    case 'reveal': return (e.truth ? `Stimmt, es war ${faceName(e.f)}. ` : `Gelogen, es war ${faceName(e.f)}. `) + (e.place ? S(e.by, 'hast', 'hat') + ` bei ${dat(e.seat)} aufgedeckt.` : S(e.by, 'hast', 'hat') + ' angezweifelt.');
    case 'doubt': return S(e.by, 'zweifelst', 'zweifelt') + ' den Joker an: ' + (e.truth ? 'Er war erlaubt.' : 'Er war geblufft.');
    case 'place': return null;
    case 'placed': return `Die verdeckten Karten gehen auf die Ablage. Weiter mit ${colorName(e.color)}.`;
    case 'teamfail': return S(e.seat, 'kannst nicht legen. ', 'kann nicht legen. ') + S(e.from, 'ziehst dafür 2 Karten.', 'zieht dafür 2 Karten.');
    case 'color': return S(e.seat, 'nennst ', 'nennt ') + colorName(e.color) + '.';
    case 'out': return S(e.seat, 'hast 25 Karten und bist raus.', 'hat 25 Karten und ist raus.');
    case 'uno': return S(e.seat, 'hast nur noch eine Karte: UNO!', 'hat nur noch eine Karte: UNO!');
    case 'caught': return S(e.by, 'erwischst ', 'erwischt ') + acc(e.seat) + ' ohne UNO.';
    case 'reshuffle': return 'Die Ablage wird neu gemischt.';
    case 'pass': return S(e.seat, 'behältst die Karte.', 'behält die Karte.');
    case 'end': return null;
    default: return null;
  }
}

export const winnerText = (v) => {
  const w = v.winners || [];
  const names = w.map((i) => v.players[i].name);
  if (w.includes(v.me)) return w.length > 1 ? `Du und ${names.filter((_, k) => w[k] !== v.me).join(' und ')} gewinnt` : 'Du gewinnst';
  return names.join(' und ') + (w.length > 1 ? ' gewinnen' : ' gewinnt');
};

const INTRO = {
  klassik: ['Lege eine Karte, die in Farbe, Zahl oder Zeichen passt. Joker passen immer.', 'Kannst du nicht, ziehst du eine Karte. Passt sie, darfst du sie gleich legen.', 'Wer zuerst keine Karten mehr hat, gewinnt die Runde.'],
  flip: ['Gespielt wird wie klassisch, aber jede Karte hat zwei Seiten. Los geht es auf der hellen.', 'Liegt eine Flip-Karte, dreht sich alles um: Ablage, Stapel und alle Hände. Die dunkle Seite hat andere Farben und härtere Strafen.', 'Unten links auf deinen Karten siehst du klein, was auf der anderen Seite steht.', 'Von den anderen siehst du die Seite, die gerade nicht im Spiel ist. Merk sie dir: Nach einem Flip spielen sie damit. Tipp auf einen Mitspieler, um seine Karten groß zu sehen.'],
  extreme: ['Hier wird nicht gezogen, sondern gedrückt: Kannst du nicht legen, drückst du auf den Kartenwerfer. Mal kommt nichts, mal ein ganzer Schwung.', 'Danach ist der Nächste dran.', 'Mattel nennt nicht, wie oft der Werfer Karten ausspuckt. Hier passiert in gut der Hälfte der Fälle nichts, sonst kommen 1 bis 6 Karten.'],
  nomercy: ['Wie klassisch, aber ohne Gnade: mehr Ziehkarten, Stapeln erlaubt, und wer 25 Karten hat, ist raus.', 'Kannst du nicht legen, ziehst du, bis etwas passt.', 'Es gewinnt, wer zuerst keine Karten mehr hat oder als Letzter übrig ist.'],
  teams: ['Immer zwei spielen zusammen, dein Partner sitzt gegenüber. Ihr gewinnt, wenn ihr beide keine Karten mehr habt.', 'Vor dem ersten Zug gibt jeder seinem Partner eine Karte.', 'Karten mit zwei Pfeilen unten links: Danach tauscht ihr je eine Karte.', 'Ist einer von euch fertig, gibt der andere ihm die Hälfte seiner Karten ab (abgerundet). Mit einer letzten Karte spielt der andere allein weiter.'],
  liar: ['Karten mit der Maske unten links sind Lügenkarten. Du legst sie verdeckt und sagst, was es ist. Das darf gelogen sein, wenn sie nicht passt.', 'Der Nächste glaubt dir oder deckt auf, und auch alle anderen dürfen aufdecken, bis er entschieden hat.', 'Gelogen: Du nimmst die Karte zurück und ziehst 1 dazu. Wahr: Wer gezweifelt hat, zieht 1 Karte.', 'Karten ohne Maske legst du offen.'],
  wild: ['Jede Karte ist ein Joker. Du kannst also immer legen, und Farben gibt es nicht.', 'Es kommt nur darauf an, wen du triffst.', 'Wer zuerst keine Karten mehr hat, gewinnt.'],
};

// Alle besonderen Karten einer Version mit Bild und Kurzregel.
export function rulesHTML(rawCfg) {
  const cfg = normalize(rawCfg);
  const v = cfg.variant;
  const deck = buildDeck(v, 1);
  const list = (faces, side) => {
    const seen = new Set(); const out = [];
    for (const f of faces) {
      const y = symOf(f);
      if (/^\d$/.test(y) && !(cfg.seven0 && (y === '7' || y === '0'))) continue;
      if (seen.has(y)) continue;
      seen.add(y);
      const name = /^\d$/.test(y) ? y : SYMS[y].name;
      const text = y === '7' ? 'Du tauschst deine Hand mit jemandem, den du bestimmst.' : y === '0' ? 'Alle geben ihre Hand in Spielrichtung weiter.' : SYMS[y].text;
      out.push(`<li><span class="rc">${cardSVG(isWild(f) ? f : (side ? 'v' : 'r') + ':' + y, { side })}</span><span><b>${esc(name)}</b>${esc(text)}</span></li>`);
    }
    return `<ul class="rcards">${out.join('')}</ul>`;
  };
  const rules = [...Object.keys(RULES[v]), 'uno'].map((k) => `<li class="${cfg[k] ? 'on' : 'off'}"><b>${esc(RULE_INFO[k].name)}: ${cfg[k] ? 'an' : 'aus'}</b>${esc(RULE_INFO[k].on)}</li>`).join('');
  const len = cfg.length === 'punkte' ? `<p>Der Gewinner einer Runde bekommt Punkte für alles, was die anderen noch auf der Hand haben. Gespielt wird bis ${cfg.target}.</p>` : '';
  return `<h3>${esc(nameOf('uno'))} ${esc(VARIANT_INFO[v].name)}</h3>${INTRO[v].map((p) => `<p>${esc(p)}</p>`).join('')}${len}`
    + `<h4>Hausregeln in dieser Partie</h4><ul class="rlist">${rules}</ul>`
    + `<h4>${v === 'flip' ? 'Helle Seite' : 'Besondere Karten'}</h4>${list(deck.faces, 0)}`
    + (deck.dark ? `<h4>Dunkle Seite</h4>${list(deck.dark, 1)}` : '');
}
